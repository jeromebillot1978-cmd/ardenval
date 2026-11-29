/**
 * ============================================================================
 *  Persistance des royaumes (chargement → mise à jour → action → sauvegarde)
 * ============================================================================
 *  withKingdom() est le point d'entrée unique de toute modification :
 *   1. charge l'état et VERROUILLE la ligne (SELECT … FOR UPDATE),
 *   2. rattrape le temps écoulé (engine.update),
 *   3. exécute l'action demandée,
 *   4. vérifie quêtes et succès,
 *   5. sauvegarde l'état, les rapports et les notifications,
 *  le tout dans UNE transaction : une action refusée ne modifie rien, et deux
 *  requêtes simultanées d'un même joueur s'exécutent l'une après l'autre.
 * ============================================================================
 */
import { tx } from '../db.js';
import * as repo from '../repo.js';
import { computeScore } from '../../public/shared/rules.js';
import { update } from './engine.js';
import { checkAchievements, checkMainQuestReady } from './quests.js';
import { publicState } from './view.js';
import { GameError } from '../utils/errors.js';
import { applyDeliveries, refreshAlliance } from './multiplayer.js';
import { markActive } from './analytics.js';
import { ensureOnboarding } from './retention.js';

/** Contexte d'exécution : collecte notifications et rapports. */
function makeCtx() {
  const ctx = { notes: [], reports: [] };
  ctx.notify = (type, title, message) => ctx.notes.push({ type, title, message });
  ctx.report = (kind, title, data) => ctx.reports.push({ kind, title, data });
  return ctx;
}

/** Charge l'état brut d'un royaume (avec verrou). */
export async function loadState(db, playerId) {
  const row = await repo.kingdomForUpdate(db, playerId);
  if (!row) throw new GameError('Royaume introuvable.', 404);
  return JSON.parse(row.state);
}

/** Sauvegarde l'état brut d'un royaume (et son score indexé). */
export function saveState(db, playerId, state, now = Date.now()) {
  return repo.saveKingdom(db, playerId, JSON.stringify(state), computeScore(state), now);
}

/**
 * Exécute `action(state, ctx, now, db)` sur le royaume d'un joueur.
 * @returns { state: vue publique, result: valeur renvoyée par l'action }
 */
export async function withKingdom(playerId, action = null) {
  const now = Date.now();
  const ctx = makeCtx();
  return tx(async (db) => {
    const state = await loadState(db, playerId);
    update(state, now, ctx, playerId);
    await applyDeliveries(db, playerId, state, ctx);
    await refreshAlliance(db, playerId, state, now);
    await markActive(db, playerId, state, now);
    const result = action ? await action(state, ctx, now, db) : null;
    ensureOnboarding(state, now); // valide aussitôt une étape du tutoriel accomplie par l'action
    checkMainQuestReady(state, ctx, now);
    checkAchievements(state, ctx);
    await saveState(db, playerId, state, now);
    for (const r of ctx.reports) await repo.insertReport(db, playerId, r.kind, r.title, JSON.stringify(r.data), now);
    for (const n of ctx.notes) await repo.insertNotif(db, playerId, n.type, n.title, n.message, now);
    // Ménage occasionnel des historiques.
    if (ctx.reports.length) await repo.pruneReports(db, playerId);
    if (ctx.notes.length && Math.random() < 0.1) await repo.pruneNotifs(db, playerId);
    return { state: publicState(state, now), result };
  });
}
