/**
 * ============================================================================
 *  Données de démonstration
 * ============================================================================
 *  - Compte « demo » / « demo123 » : royaume déjà développé pour tester
 *    toutes les fonctionnalités immédiatement.
 *  - 12 royaumes rivaux (bots) pour peupler le classement. Ils progressent
 *    lentement tout seuls (evolveBots) pour que le classement reste vivant.
 *
 *  Lancement manuel : npm run seed  (n'écrase pas les comptes existants)
 * ============================================================================
 */
import { pathToFileURL } from 'node:url';
import { q } from './db.js';
import { createPlayer } from './services/accounts.js';
import { loadState, saveState } from './services/kingdomStore.js';
import { BUILDING_ORDER, BUILDINGS } from '../shared/gameData.js';
import { idx } from './services/map.js';

const BOTS = [
  ['Aldric', 'Baronnie de Valcreux'], ['Ysolde', 'Comté des Brumes'], ['Gauvain', 'Marche de Roncefer'],
  ['Mahaut', 'Duché d’Orvalie'], ['Thibaud', 'Seigneurie du Haut-Givre'], ['Bérangère', 'Terres de Montaigu'],
  ['Enguerrand', 'Fief de Corbelune'], ['Aliénor', 'Principauté d’Ambreval'], ['Tancrède', 'Vicomté de Pierrefeu'],
  ['Isabeau', 'Domaine des Saules'], ['Godefroy', 'Bastion de Noirlac'], ['Clémence', 'Royaume de Ventclair'],
];

/** Crée le compte de démonstration. */
function seedDemoAccount() {
  if (q.playerByName.get('demo')) return;
  const { id } = createPlayer({ username: 'demo', password: 'demo123', kingdomName: 'Royaume d’Ardenval' });
  const s = loadState(id);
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
  saveState(id, s);
}

/** Crée les royaumes rivaux. */
function seedBots() {
  BOTS.forEach(([username, kingdomName], i) => {
    if (q.playerByName.get(username)) return;
    const { id } = createPlayer({ username, isBot: true, kingdomName });
    const s = loadState(id);
    const lvl = 1 + Math.floor((BOTS.length - i) / 2.2);
    for (const b of BUILDING_ORDER) s.buildings[b] = Math.max(1, Math.min(BUILDINGS[b].maxLevel, lvl + Math.floor(Math.random() * 3) - 1));
    s.buildings.townhall = Math.max(...BUILDING_ORDER.filter((b) => b !== 'townhall').map((b) => s.buildings[b]));
    Object.assign(s.army, { peasant: 10 * lvl, archer: 6 * lvl, swordsman: 3 * lvl, knight: lvl > 4 ? lvl : 0 });
    s.villagers = 15 + lvl * 8;
    s.stats = { battlesWon: lvl * 3, tilesExplored: lvl * 5 };
    s.achievements = [];
    saveState(id, s);
  });
}

/** Remplit la base de démonstration. */
export function seedDemo() {
  seedDemoAccount();
  seedBots();
}

/** Fait progresser un royaume rival au hasard (appelé périodiquement). */
export function evolveBots() {
  const bots = q.leaderboard.all(1000).filter((r) => r.is_bot);
  if (!bots.length) return;
  const bot = bots[Math.floor(Math.random() * bots.length)];
  const s = loadState(bot.player_id);
  const b = BUILDING_ORDER[Math.floor(Math.random() * BUILDING_ORDER.length)];
  if (b === 'townhall' || s.buildings[b] < s.buildings.townhall) {
    s.buildings[b] = Math.min(BUILDINGS[b].maxLevel, s.buildings[b] + 1);
  }
  s.army.archer += 3;
  s.stats.battlesWon = (s.stats.battlesWon || 0) + (Math.random() < 0.5 ? 1 : 0);
  s.lastUpdate = Date.now();
  saveState(bot.player_id, s);
}

// Exécution directe : npm run seed
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDemo();
  console.log('✔ Données de démonstration prêtes (compte « demo » / « demo123 »).');
}
