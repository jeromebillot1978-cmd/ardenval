/**
 * ============================================================================
 *  Données de démonstration
 * ============================================================================
 *  - Compte « demo » / « demo123 » : royaume déjà développé pour tester
 *    toutes les fonctionnalités immédiatement.
 *  - 12 royaumes rivaux (bots) pour peupler le classement. Ils progressent
 *    tout seuls (evolveBots, appelé à l'ouverture du classement).
 *
 *  Créées automatiquement au premier démarrage si la base est vide.
 *  Lancement manuel : npm run seed  (n'écrase pas les comptes existants)
 * ============================================================================
 */
import { pathToFileURL } from 'node:url';
import { tx, initDb, closeDb } from './db.js';
import * as repo from './repo.js';
import { createPlayer } from './services/accounts.js';
import { loadState, saveState } from './services/kingdomStore.js';
import { BUILDING_ORDER, BUILDINGS } from '../public/shared/gameData.js';
import { idx } from './services/map.js';

const BOTS = [
  ['Aldric', 'Baronnie de Valcreux'], ['Ysolde', 'Comté des Brumes'], ['Gauvain', 'Marche de Roncefer'],
  ['Mahaut', 'Duché d’Orvalie'], ['Thibaud', 'Seigneurie du Haut-Givre'], ['Bérangère', 'Terres de Montaigu'],
  ['Enguerrand', 'Fief de Corbelune'], ['Aliénor', 'Principauté d’Ambreval'], ['Tancrède', 'Vicomté de Pierrefeu'],
  ['Isabeau', 'Domaine des Saules'], ['Godefroy', 'Bastion de Noirlac'], ['Clémence', 'Royaume de Ventclair'],
];

/** Crée le compte de démonstration. */
async function seedDemoAccount(db) {
  if (await repo.playerByName(db, 'demo')) return;
  const { id } = await createPlayer(db, { username: 'demo', password: 'demo123', kingdomName: 'Royaume d’Ardenval' });
  const s = await loadState(db, id);
  Object.assign(s.buildings, { townhall: 4, sawmill: 4, quarry: 3, farm: 4, barracks: 3, market: 2, wall: 2 });
  Object.assign(s.resources, { wood: 1800, stone: 1500, food: 1600, gold: 1200 });
  Object.assign(s.army, { peasant: 25, archer: 18, swordsman: 10, knight: 0 });
  Object.assign(s.unitLevels, { peasant: 1, archer: 1, swordsman: 0, knight: 0 });
  s.villagers = 30;
  s.mainQuestIndex = 6; // quêtes 1 à 6 accomplies
  s.stats = { upgrades: 17, upgradesDone: 17, unitsRecruited: 53, villagersRecruited: 20, tilesExplored: 0 };
  // Révèle une zone de rayon 2 autour du château.
  const c = Math.floor(s.map.size / 2);
  for (let y = c - 2; y <= c + 2; y++) for (let x = c - 2; x <= c + 2; x++) {
    if (!s.map.explored[idx(x, y)]) { s.map.explored[idx(x, y)] = 1; s.stats.tilesExplored++; }
  }
  await saveState(db, id, s);
}

/** Crée les royaumes rivaux. */
async function seedBots(db) {
  for (const [i, [username, kingdomName]] of BOTS.entries()) {
    if (await repo.playerByName(db, username)) continue;
    const { id } = await createPlayer(db, { username, isBot: true, kingdomName });
    const s = await loadState(db, id);
    const lvl = 1 + Math.floor((BOTS.length - i) / 2.2);
    for (const b of BUILDING_ORDER) s.buildings[b] = Math.max(1, Math.min(BUILDINGS[b].maxLevel, lvl + Math.floor(Math.random() * 3) - 1));
    s.buildings.townhall = Math.max(...BUILDING_ORDER.filter((b) => b !== 'townhall').map((b) => s.buildings[b]));
    Object.assign(s.army, { peasant: 10 * lvl, archer: 6 * lvl, swordsman: 3 * lvl, knight: lvl > 4 ? lvl : 0 });
    s.villagers = 15 + lvl * 8;
    s.stats = { battlesWon: lvl * 3, tilesExplored: lvl * 5 };
    await saveState(db, id, s);
  }
}

/** Remplit la base de démonstration. */
export function seedDemo() {
  return tx(async (db) => {
    await seedDemoAccount(db);
    await seedBots(db);
  });
}

/**
 * Fait progresser les royaumes rivaux : une amélioration par tranche de
 * 3 minutes écoulées (5 au maximum par appel). Sans minuteur, donc
 * compatible avec un hébergement serverless.
 */
export function evolveBots(now = Date.now()) {
  return tx(async (db) => {
    const stored = await repo.getMeta(db, 'botsEvolvedAt');
    if (!stored) { await repo.setMeta(db, 'botsEvolvedAt', now); return; }
    const last = Number(stored);
    const steps = Math.min(5, Math.floor((now - last) / 180000));
    if (steps <= 0) return;
    const bots = await repo.botIds(db);
    for (let k = 0; k < steps && bots.length; k++) {
      const id = bots[Math.floor(Math.random() * bots.length)].id;
      const s = await loadState(db, id);
      const b = BUILDING_ORDER[Math.floor(Math.random() * BUILDING_ORDER.length)];
      if (b === 'townhall' || s.buildings[b] <= s.buildings.townhall) {
        s.buildings[b] = Math.min(BUILDINGS[b].maxLevel, s.buildings[b] + 1);
      }
      s.army.archer += 3;
      s.stats.battlesWon = (s.stats.battlesWon || 0) + (Math.random() < 0.5 ? 1 : 0);
      await saveState(db, id, s);
    }
    // Si l'écart est énorme (longue absence), on repart de maintenant.
    await repo.setMeta(db, 'botsEvolvedAt', steps === 5 ? now : last + steps * 180000);
  });
}

let readyPromise = null;
/** Prépare la base (tables + données de démo si vide). Une fois par démarrage. */
export function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      await initDb();
      const empty = await tx(async (db) => (await repo.countKingdoms(db)) === 0);
      if (empty) await seedDemo();
    })().catch((e) => { readyPromise = null; throw e; });
  }
  return readyPromise;
}

// Exécution directe : npm run seed
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await initDb();
  await seedDemo();
  console.log('✔ Données de démonstration prêtes (compte « demo » / « demo123 »).');
  await closeDb();
}
