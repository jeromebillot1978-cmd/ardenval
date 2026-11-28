/**
 * ============================================================================
 *  Persistance des royaumes (chargement → mise à jour → action → sauvegarde)
 * ============================================================================
 *  withKingdom() est le point d'entrée unique de toute modification :
 *   1. charge l'état depuis SQLite,
 *   2. rattrape le temps écoulé (engine.update),
 *   3. exécute l'action demandée,
 *   4. vérifie quêtes et succès,
 *   5. sauvegarde (transaction) puis émet notifications et rapports.
 *  node:sqlite étant synchrone, chaque appel est atomique : pas de
 *  conflit possible entre deux requêtes simultanées d'un même joueur.
 * ============================================================================
 */
import { q, transaction } from '../db.js';
import { computeScore } from '../../shared/rules.js';
import { update } from './engine.js';
import { checkAchievements, checkMainQuestReady } from './quests.js';
import { publicState } from './view.js';
import { notify, push } from './notifier.js';
import { GameError } from '../utils/errors.js';

/** Contexte d'exécution : collecte notifications et rapports. */
function makeCtx() {
  const ctx = { notes: [], reports: [] };
  ctx.notify = (type, title, message) => ctx.notes.push({ type, title, message });
  ctx.report = (kind, title, data) => ctx.reports.push({ kind, title, data });
  return ctx;
}

/** Charge l'état brut d'un royaume. */
export function loadState(playerId) {
  const row = q.kingdomByPlayer.get(playerId);
  if (!row) throw new GameError('Royaume introuvable.', 404);
  return JSON.parse(row.state);
}

/** Sauvegarde l'état brut d'un royaume (et son score indexé). */
export function saveState(playerId, state, now = Date.now()) {
  q.saveKingdom.run(JSON.stringify(state), computeScore(state), now, playerId);
}

/**
 * Exécute `action(state, ctx, now)` sur le royaume d'un joueur.
 * @returns { state: vue publique, result: valeur renvoyée par l'action, events: nb de notifications }
 */
export function withKingdom(playerId, action = null) {
  const now = Date.now();
  const ctx = makeCtx();
  let state;
  let result = null;

  transaction(() => {
    state = loadState(playerId);
    update(state, now, ctx, playerId);
    if (action) result = action(state, ctx, now);
    checkMainQuestReady(state, ctx);
    checkAchievements(state, ctx);
    saveState(playerId, state, now);
    for (const r of ctx.reports) {
      q.insertReport.run(playerId, r.kind, r.title, JSON.stringify(r.data), now);
    }
    if (ctx.reports.length) q.pruneReports.run(playerId, playerId);
  });

  // Après validation de la transaction : diffusion en temps réel.
  for (const n of ctx.notes) notify(playerId, n.type, n.title, n.message);
  if (ctx.reports.length) push(playerId, 'report', { count: ctx.reports.length });

  return { state: publicState(state, now), result, events: ctx.notes.length };
}
