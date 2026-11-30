/**
 * ============================================================================
 *  Moteur de jeu : simulation du temps et actions du joueur
 * ============================================================================
 *  Calcul « paresseux » : à chaque requête, update() rattrape le temps écoulé
 *  (production, chantiers, croissance, famine, caravanes, bonus temporaires,
 *  événements, raids). Exact, économe, fonctionne hors-ligne (plafond 8 h).
 *
 *  Les actions lèvent une GameError si une règle n'est pas respectée ;
 *  `ctx` collecte notifications et rapports, enregistrés avec la sauvegarde.
 * ============================================================================
 */
import {
  GAME, RESOURCES, BUILDINGS, UNITS, UNIT_UPGRADE, RESOURCE_INFO, RESOURCE_VALUE, UNIT_ORDER, RELICS, HERO, BOSSES, ENEMIES,
} from '../../public/shared/gameData.js';
import {
  buildingCost, buildingTime, productionRates, storageCap, crystalCap, popCap, population, buildSlots,
  canAfford, unitUpgradeCost, exploreCost, formatDuration, maxAllowedLevel, distanceFromCastle, mapCenter, bonuses,
  buildingUnlocked, unitLock, unitCost, enemyPower, seasonOf, heroStats, tileLevel,
} from '../../public/shared/rules.js';
import { GameError, assert } from '../utils/errors.js';
import { assertCleanName } from '../utils/profanity.js';
import { getWorld, idx, xy, inBounds, makeArmy, enemyTargetPower } from './worldgen.js';
import { simulateBattle, simulateGauntlet, playerSide, enemySide, bossSide, applyLosses } from './combat.js';
import { scheduleNextEvent, triggerRandomEvent, resolveRaid } from './events.js';
import { bump, ensureDaily, rollDaily, grant, rewardText, addXp, chronicle } from './quests.js';
import { openRiddle, answerRiddle } from './riddles.js';
import { newHero, upgradeHero, addHeroXp, maybeDropItem, makeArtefact, giveItem, tavernView } from './heroes.js';
import { tickResearch } from './research.js';
import { tickWarbands } from './warbands.js';
import { getSecrets } from './secrets.js';
import { ensureOnboarding, tickLogin, rememberDefeat } from './retention.js';
import { tickExploration, beforeExplore, afterExplore } from './exploration.js';
import { tickRoyal } from './royal.js';

/* -------------------------------------------------------------------------- */
/*  Création et migration                                                      */
/* -------------------------------------------------------------------------- */
function freshMap(seed) {
  const N = GAME.mapSize;
  const c = mapCenter();
  const explored = new Array(N * N).fill(0);
  for (let y = c - 3; y <= c + 3; y++) for (let x = c - 3; x <= c + 3; x++) explored[idx(x, y)] = 1;
  return { seed, explored, known: [], tiles: {} };
}

/** État initial d'un royaume. */
export function createKingdom(playerId, name, seed, now = Date.now()) {
  const state = {
    version: GAME.version,
    name, createdAt: now, lastUpdate: now,
    level: 1, xp: 0,
    resources: { ...GAME.startResources },
    buildings: { ...GAME.startBuildings },
    queue: [],
    villagers: GAME.startVillagers, villagerAcc: 0,
    army: Object.fromEntries(UNIT_ORDER.map((u) => [u, 0])),
    unitLevels: Object.fromEntries(UNIT_ORDER.map((u) => [u, 0])),
    hero: newHero(HERO.defaultName, 'knight', 1),
    heroRoster: [], inventory: [], tavern: null,
    research: {}, researchQueue: null,
    warbands: [], nextWarbandAt: now + 20 * 60000,
    feats: [], chronicle: [{ at: now, icon: '🏰', text: `Fondation du royaume « ${name} ».` }],
    pvp: { shieldUntil: now + GAME.newPlayerShieldSeconds * 1000, wins: 0, losses: 0 },
    deliveriesSeen: 0,
    bonuses: { prod: 0, gold: 0, pop: 0 },
    income: { wood: 0, stone: 0, food: 0, iron: 0, gold: 0, crystal: 0 },
    relics: [], titles: [], buffs: [], caravans: [],
    map: freshMap(seed),
    stats: { level: 1 }, daily: null,
    mainQuestIndex: 0, mainQuestNotified: null, sideClaimed: [],
    achievements: [], riddlesSeen: [],
    nextEventAt: now + 90000, pendingRaid: null, merchantOffer: null,
    tutorialDone: false,
  };
  rollDaily(state, playerId, now);
  return state;
}

/**
 * Migration des sauvegardes de la version 1 : on conserve bâtiments,
 * ressources, armée, statistiques et succès ; on attribue un niveau selon
 * la progression et on offre la nouvelle grande carte.
 */
export function migrate(state, playerId, now) {
  if ((state.version || 1) >= GAME.version) return state;
  if ((state.version || 1) < 2) migrateV2(state, playerId, now);
  if (state.version < 3) migrateV3(state, now);
  return state;
}

/**
 * v2 → v3 : fer et cristal, nouveaux bâtiments et unités, recherche, héros
 * complet (le héros garde son nom et prend le niveau du royaume), inventaire.
 */
function migrateV3(state, now) {
  for (const r of ['iron', 'crystal']) {
    state.resources[r] = state.resources[r] || 0;
    state.income[r] = state.income[r] || 0;
  }
  for (const [b, l] of Object.entries(GAME.startBuildings)) if (state.buildings[b] === undefined) state.buildings[b] = l;
  for (const u of UNIT_ORDER) {
    if (state.army[u] === undefined) state.army[u] = 0;
    if (state.unitLevels[u] === undefined) state.unitLevels[u] = 0;
  }
  upgradeHero(state.hero, state.level || 1);
  Object.assign(state, {
    version: 3,
    heroRoster: state.heroRoster || [], inventory: state.inventory || [], tavern: null,
    research: state.research || {}, researchQueue: null,
    warbands: [], nextWarbandAt: now + 15 * 60000,
    feats: state.feats || [], chronicle: state.chronicle || [{ at: state.createdAt || now, icon: '🏰', text: `Fondation du royaume « ${state.name} ».` }],
    pvp: state.pvp || { shieldUntil: now + GAME.newPlayerShieldSeconds * 1000, wins: 0, losses: 0 },
  });
  chronicle(state, '📯', 'Ardenval entre dans un nouvel âge : fer, cristal, Académie, héros légendaires et alliances.', now);
}

function migrateV2(state, playerId, now) {
  const seed = (state.map?.seed || playerId * 7919) >>> 0;
  const levels = Object.values(state.buildings).reduce((s, l) => s + l, 0);
  Object.assign(state, {
    version: 2,
    level: Math.max(1, Math.min(20, Math.floor(levels / 2.5))), xp: 0,
    hero: { name: HERO.defaultName, woundedUntil: 0 },
    income: { wood: 0, stone: 0, food: 0, gold: 0 },
    relics: [], titles: [], buffs: [], caravans: [], sideClaimed: [], riddlesSeen: [],
    map: freshMap(seed),
    mainQuestIndex: Math.min(state.mainQuestIndex || 0, 6),
    mainQuestNotified: null,
  });
  state.stats.level = state.level;
  ensureDaily(state, playerId, now);
  if (state.daily && !state.daily.claimed) state.daily.claimed = [];
}

/* -------------------------------------------------------------------------- */
/*  Simulation du temps                                                        */
/* -------------------------------------------------------------------------- */
function advance(state, sec, ctx, at) {
  if (sec <= 0) return;
  const rates = productionRates(state, at);
  const cap = storageCap(state, at);
  const r = state.resources;
  for (const res of ['wood', 'stone', 'iron', 'gold', 'crystal']) {
    const c = res === 'crystal' ? crystalCap(state, at) : cap;
    const next = (r[res] || 0) + (rates[res] * sec) / 60;
    r[res] = Math.max(r[res] || 0, Math.min(c, next));
  }
  const nextFood = r.food + (rates.food * sec) / 60;
  if (nextFood >= 0) r.food = rates.food > 0 ? Math.max(r.food, Math.min(cap, nextFood)) : nextFood;
  else { r.food = 0; starve(state, -nextFood, ctx); }

  const pc = popCap(state, at);
  if (r.food > 0 && rates.food > 0 && population(state) < pc) {
    state.villagerAcc += sec / GAME.villagerGrowthSeconds;
    const born = Math.min(Math.floor(state.villagerAcc), pc - population(state));
    if (born > 0) { state.villagers += born; state.villagerAcc -= born; }
  } else state.villagerAcc = 0;
}

function starve(state, deficit, ctx) {
  let toLose = Math.ceil(deficit / 6);
  const lost = {};
  for (const u of UNIT_ORDER) {
    if (toLose <= 0) break;
    const n = Math.min(state.army[u], toLose);
    if (n > 0) { state.army[u] -= n; toLose -= n; lost[u] = n; }
  }
  if (toLose > 0 && state.villagers > 1) {
    const n = Math.min(Math.floor(state.villagers) - 1, toLose);
    state.villagers -= n;
    lost.villagers = n;
  }
  if (Object.keys(lost).length) {
    const txt = Object.entries(lost).map(([k, n]) => `${n} ${k === 'villagers' ? 'habitants' : `${UNITS[k].name.toLowerCase()}s`}`).join(', ');
    ctx.notify('danger', '🍞 Famine !', `Faute de nourriture, ${txt} ont quitté le royaume. Améliorez vos fermes ou démobilisez des troupes.`);
  }
}

function completeBuild(state, item, ctx) {
  state.buildings[item.building] = item.level;
  state.stats.upgradesDone = (state.stats.upgradesDone || 0) + 1;
  addXp(state, Math.round(8 * Math.pow(item.level, 1.3)), ctx);
  if (item.level === 1 || item.level % 10 === 0) chronicle(state, BUILDINGS[item.building].icon, `${BUILDINGS[item.building].name} ${item.level === 1 ? 'est bâti' : `atteint le niveau ${item.level}`}.`, item.end);
  ctx.notify('success', 'Construction terminée', `${BUILDINGS[item.building].icon} ${BUILDINGS[item.building].name} atteint le niveau ${item.level}.`);
}

/** Rattrape tout le temps écoulé jusqu'à `now`. */
export function update(state, now, ctx, playerId) {
  migrate(state, playerId, now);
  let t = Math.max(state.lastUpdate, now - GAME.maxOfflineSeconds * 1000);
  state.queue.sort((a, b) => a.end - b.end);
  while (state.queue.length && state.queue[0].end <= now) {
    const item = state.queue.shift();
    const at = Math.max(t, item.end);
    advance(state, (at - t) / 1000, ctx, at);
    t = at;
    completeBuild(state, item, ctx);
  }
  advance(state, (now - t) / 1000, ctx, now);

  tickResearch(state, now, ctx);
  ensureOnboarding(state, now);
  tickLogin(state, now);
  tavernView(state, now); // renouvelle les aventuriers de la taverne (avant la sauvegarde)
  respawnCamps(state, now);
  tickWarbands(state, now, ctx);
  tickExploration(state, now, ctx);
  tickRoyal(state, now, ctx);
  // Statistiques des hauts faits
  state.stats.maxGold = Math.max(state.stats.maxGold || 0, Math.floor(state.resources.gold));
  const season = seasonOf(now);
  state.seasonsSeen = state.seasonsSeen || [];
  if (!state.seasonsSeen.includes(season)) { state.seasonsSeen.push(season); state.stats.seasonsSeen = state.seasonsSeen.length; }

  // Caravanes arrivées
  for (const c of state.caravans.filter((x) => x.arrive <= now)) {
    state.resources[c.get] += c.getQty;
    ctx.notify('success', '🐪 Caravane de retour', `Votre caravane revient de ${c.to} avec ${c.getQty} ${RESOURCE_INFO[c.get].name.toLowerCase()}.`);
  }
  state.caravans = state.caravans.filter((x) => x.arrive > now);
  state.buffs = (state.buffs || []).filter((b) => b.until > now);

  if (state.pendingRaid && now >= state.pendingRaid.at) resolveRaid(state, now, ctx);
  if (state.merchantOffer && now >= state.merchantOffer.expires) state.merchantOffer = null;
  if (now >= state.nextEventAt) {
    triggerRandomEvent(state, now, ctx);
    scheduleNextEvent(state, now);
  }
  ensureDaily(state, playerId, now);
  state.lastUpdate = now;
}

/* -------------------------------------------------------------------------- */
/*  Outils                                                                     */
/* -------------------------------------------------------------------------- */
function pay(state, cost) {
  if (!canAfford(state.resources, cost)) {
    const missing = RESOURCES.filter((r) => state.resources[r] < (cost[r] || 0))
      .map((r) => `${Math.ceil(cost[r] - state.resources[r])} ${RESOURCE_INFO[r].name.toLowerCase()}`);
    throw new GameError(`Ressources insuffisantes (il manque ${missing.join(', ')}).`);
  }
  for (const r of RESOURCES) state.resources[r] -= cost[r] || 0;
}
const intIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const scale = (level, mult = 1) => Math.pow(1.13, level - 1) * mult;
/** Butin type, mis à l'échelle du niveau. */
export const lootFor = (level, mult) => ({
  wood: Math.round(120 * scale(level, mult)), stone: Math.round(90 * scale(level, mult)),
  food: Math.round(100 * scale(level, mult)), gold: Math.round(60 * scale(level, mult)),
});
export const battleXp = (level, mult = 1) => Math.round((15 + level * 12) * mult);

/* -------------------------------------------------------------------------- */
/*  Bâtiments                                                                  */
/* -------------------------------------------------------------------------- */
export function startBuild(state, id, now, ctx) {
  const b = BUILDINGS[id];
  assert(b, 'Bâtiment inconnu.');
  assert(!state.queue.some((q) => q.building === id), `${b.name} est déjà en chantier.`);
  assert(state.queue.length < buildSlots(state), buildSlots(state) > 1
    ? 'Tous vos chantiers sont occupés.'
    : 'Un chantier est déjà en cours (2 chantiers simultanés à l’Hôtel de ville niv. 5).');
  const level = (state.buildings[id] || 0) + 1;
  assert(buildingUnlocked(state, id), `${b.name} : Hôtel de ville niveau ${b.unlock?.townhall} requis.`);
  assert(level <= b.maxLevel, `${b.name} est déjà au niveau maximum.`);
  if (id === 'townhall') {
    assert(level <= maxAllowedLevel(state, id), `Votre royaume doit gagner en renommée (niveau ${Math.ceil((level - 2) / 0.4)} requis).`);
  } else {
    assert(level <= maxAllowedLevel(state, id), `Améliorez d’abord l’Hôtel de ville (niveau ${level - 1} requis).`);
  }
  pay(state, buildingCost(id, level));
  const duration = buildingTime(id, level, state, now);
  state.queue.push({ building: id, level, start: now, end: now + duration * 1000 });
  bump(state, 'upgrades');
  ctx.notify('info', 'Chantier lancé', `${b.icon} ${b.name} niveau ${level} — fin dans ${formatDuration(duration)}.`);
}

export function cancelBuild(state, id, ctx) {
  const i = state.queue.findIndex((q) => q.building === id);
  assert(i >= 0, 'Aucun chantier à annuler pour ce bâtiment.');
  const [item] = state.queue.splice(i, 1);
  const cost = buildingCost(id, item.level);
  for (const r of RESOURCES) state.resources[r] += Math.floor(cost[r] * 0.8);
  ctx.notify('info', 'Chantier annulé', `${BUILDINGS[id].name} : 80 % des ressources remboursées.`);
}

/* -------------------------------------------------------------------------- */
/*  Population, armée, héros                                                   */
/* -------------------------------------------------------------------------- */
export function recruitVillagers(state, count, now) {
  assert(intIn(count, 1, 1000), 'Nombre d’habitants invalide.');
  assert(population(state) + count <= popCap(state, now), `Population maximale atteinte (${popCap(state, now)}). Améliorez l’Hôtel de ville ou la Ferme.`);
  pay(state, { food: GAME.villagerCost.food * count, gold: GAME.villagerCost.gold * count });
  state.villagers += count;
  bump(state, 'villagersRecruited', count);
}

export function recruitUnits(state, unitId, count, ctx, now = Date.now()) {
  const u = UNITS[unitId];
  assert(u, 'Unité inconnue.');
  assert(intIn(count, 1, 1000), 'Nombre de soldats invalide.');
  const lock = unitLock(state, unitId);
  assert(!lock, lock);
  assert(Math.floor(state.villagers) >= count + 1, 'Pas assez d’habitants à former (il faut garder au moins 1 habitant).');
  const unit = unitCost(unitId, bonuses(state, now));
  const cost = {};
  for (const r of RESOURCES) cost[r] = (unit[r] || 0) * count;
  pay(state, cost);
  state.villagers -= count;
  state.army[unitId] = (state.army[unitId] || 0) + count;
  bump(state, 'unitsRecruited', count);
  if (unitId === 'knight') bump(state, 'knightsRecruited', count);
  if (unitId === 'mage') bump(state, 'magesRecruited', count);
  if (u.legendary) {
    if (!state.stats.legendaryRecruited) chronicle(state, u.icon, `Les premiers ${u.name}s rejoignent l’armée du royaume.`, now);
    bump(state, 'legendaryRecruited', count);
  }
  ctx.notify('success', 'Recrutement', `${count} ${u.name.toLowerCase()}${count > 1 ? 's' : ''} rejoignent votre armée.`);
}

export function dismissUnits(state, unitId, count) {
  assert(UNITS[unitId], 'Unité inconnue.');
  assert(intIn(count, 1, 100000) && state.army[unitId] >= count, 'Effectif insuffisant.');
  state.army[unitId] -= count;
  state.villagers += count;
}

export function upgradeUnit(state, unitId, ctx) {
  const u = UNITS[unitId];
  assert(u, 'Unité inconnue.');
  assert(!unitLock(state, unitId), 'Unité non débloquée.');
  const level = (state.unitLevels[unitId] || 0) + 1;
  assert(level <= UNIT_UPGRADE.maxLevel, 'Niveau maximum atteint.');
  assert(level <= (state.buildings[u.trainBy] || 0), `Améliorez le bâtiment ${BUILDINGS[u.trainBy].name} (niveau ${level} requis).`);
  pay(state, unitUpgradeCost(level));
  state.unitLevels[unitId] = level;
  ctx.notify('success', 'Forge', `${u.icon} ${u.name} : entraînement niveau ${level} (+${Math.round(level * UNIT_UPGRADE.bonusPerLevel * 100)} % atk/déf/pv).`);
}

export function renameHero(state, name) {
  const n = String(name || '').trim().slice(0, 24);
  assert(n.length >= 2, 'Nom trop court.');
  assertCleanName(n, GameError);
  state.hero.name = n;
}

/* -------------------------------------------------------------------------- */
/*  Offre du marchand ambulant                                                 */
/* -------------------------------------------------------------------------- */
export function acceptMerchant(state, now, ctx) {
  const o = state.merchantOffer;
  assert(o && now < o.expires, 'Le marchand est reparti.');
  pay(state, { [o.give]: o.giveAmount });
  state.resources[o.get] += o.getAmount;
  state.merchantOffer = null;
  bump(state, 'trades');
  ctx.notify('success', '🐫 Marché conclu', `Vous recevez ${o.getAmount} ${RESOURCE_INFO[o.get].name.toLowerCase()}.`);
}

/* -------------------------------------------------------------------------- */
/*  Carte : exploration                                                        */
/* -------------------------------------------------------------------------- */
const N = GAME.mapSize;
/** Vrai si la case touche (8 directions) une case explorée. */
export function isFrontier(map, x, y) {
  if (map.explored[idx(x, y)]) return false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if ((dx || dy) && inBounds(x + dx, y + dy) && map.explored[idx(x + dx, y + dy)]) return true;
  }
  return false;
}
/** État dynamique d'une case (créé à la demande). */
const tileState = (state, i) => (state.map.tiles[i] || (state.map.tiles[i] = {}));

export function explore(state, x, y, now, ctx) {
  const world = getWorld(state.map.seed);
  assert(Number.isInteger(x) && Number.isInteger(y) && inBounds(x, y), 'Case hors de la carte.');
  const i = idx(x, y);
  assert(!state.map.explored[i], 'Case déjà explorée.');
  assert(isFrontier(state.map, x, y), 'Vos éclaireurs ne peuvent explorer que les cases voisines des terres connues.');
  beforeExplore(state, now);
  pay(state, exploreCost(x, y, world.terrain[i], state, now));
  state.map.explored[i] = 1;
  state.map.known = state.map.known.filter((k) => k !== i);
  bump(state, 'tilesExplored');
  const p = world.poi.get(i);
  addXp(state, 4 + Math.round((p?.lvl || 1) * 0.6), ctx);
  const extra = afterExplore(state, x, y, now, ctx, p && p.t !== 'castle' ? p.t : null);
  if (!p) return { found: null, ...extra };

  // Trésor : récompense immédiate.
  if (p.t === 'treasure') {
    const loot = lootFor(p.lvl, 1.6);
    grant(state, loot, ctx);
    tileState(state, i).done = true;
    bump(state, 'treasuresFound');
    ctx.notify('event', '💰 Trésor caché !', `Vos éclaireurs déterrent un coffre : ${rewardText(loot)}.`);
    return { found: 'treasure', loot, ...extra };
  }
  const labels = { village: 'un village neutre', ruins: 'des ruines', camp: `un camp de brigands (niv. ${p.lvl})`, mine: 'une mine gardée',
    dungeon: `un donjon : ${p.name}`, enemy: `un château ennemi : ${p.name}`, ally: `un royaume ami : ${p.name}`,
    boss: `le repaire de ${p.boss?.name}`, riddle: 'une Pierre des énigmes', resource: 'un gisement' };
  if (labels[p.t]) ctx.notify(p.t === 'boss' ? 'danger' : 'info', '🧭 Découverte', `Vos éclaireurs ont trouvé ${labels[p.t]} en (${x + 1}, ${y + 1}).`);
  return { found: p.t, ...extra };
}

/* -------------------------------------------------------------------------- */
/*  Carte : combats et interactions                                            */
/* -------------------------------------------------------------------------- */
/** Valide les troupes envoyées : { army: { peasant: 3, ... }, hero: true }. */
export function takeArmy(state, req, now) {
  const sent = {};
  let total = 0;
  for (const u of UNIT_ORDER) {
    const have = state.army[u] || 0;
    const n = req?.army && req.army[u] !== undefined ? Number(req.army[u]) : have;
    assert(Number.isInteger(n) && n >= 0 && n <= have, `Effectif invalide pour ${UNITS[u].name}.`);
    if (n > 0) { sent[u] = n; total += n; }
  }
  const hero = req?.hero !== false && !(state.hero.woundedUntil > now);
  assert(total > 0 || hero, 'Envoyez au moins une unité ou votre héros.');
  return { sent, hero };
}

/**
 * Brèche d'un siège : part du rempart ennemi neutralisée (0 → 1) par les
 * catapultes (1 point chacune) et les mages (0,15), selon la Poliorcétique.
 */
export function siegeBreach(sent, wallLevel, bo) {
  const pts = ((sent.catapult || 0) + (sent.mage || 0) * 0.15) * (1 + (bo.siege || 0));
  return Math.max(0, Math.min(1, pts / (wallLevel * 1.5 + 2)));
}

/**
 * Combat contre des ennemis classiques ; applique les pertes et la blessure du héros.
 * `siege` : { wallLevel } pour un assaut de château (rempart à percer).
 */
export function fight(state, req, defenders, now, siege = null) {
  const { sent, hero } = takeArmy(state, req, now);
  let siegeInfo = null;
  if (siege) {
    const wall = 0.08 * siege.wallLevel;
    const breach = siegeBreach(sent, siege.wallLevel, bonuses(state, now));
    const eff = wall * (1 - breach);
    for (const d of defenders) { d.def *= 1 + eff; d.hp *= 1 + eff; }
    siegeInfo = { wallLevel: siege.wallLevel, wall: Math.round(wall * 100), breach: Math.round(breach * 100), effective: Math.round(eff * 100) };
  }
  const enemyPow = defenders.reduce((p, d) => p + Math.sqrt(d.atk * d.hp * (1 + d.def / 10)) * d.count, 0);
  const result = simulateBattle(playerSide(sent, state, { hero, now }), defenders);
  if (siegeInfo) result.siege = siegeInfo;
  applyLosses(state.army, result.attacker.losses);
  if (result.heroFell) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
  bump(state, result.winner === 'attacker' ? 'battlesWon' : 'battlesLost');
  if (result.winner === 'attacker') battleFeats(state, result, enemyPow, now);
  return result;
}

/** Statistiques des hauts faits liés aux batailles. */
function battleFeats(state, result, enemyPow, now) {
  const h = new Date(now).getHours();
  if (h < 5) bump(state, 'nightWins');
  const lost = Object.entries(result.attacker.losses).filter(([k]) => k !== 'hero').reduce((s, [, n]) => s + n, 0);
  if (lost === 0 && enemyPow > 0) bump(state, 'flawlessWins');
  if (enemyPow > 2 * Math.max(1, result.attacker.powerBefore)) bump(state, 'underdogWins');
}

/** Restes d'une armée ennemie après une défaite du joueur (le lieu reste affaibli). */
function leftovers(result) {
  const out = {};
  for (const [k, n] of Object.entries(result.defender.remaining)) if (n > 0 && !k.startsWith('boss:')) out[k] = n;
  return out;
}

export function victory(state, ctx, { loot, xp, title, message, report, result, x, y, level = 1, itemChance = 0.12 }) {
  const now = Date.now();
  const lb = 1 + (bonuses(state, now).loot || 0);
  for (const r of RESOURCES) if (loot[r]) loot[r] = Math.round(loot[r] * lb);
  grant(state, loot, ctx);
  result.loot = loot;
  result.xp = xp;
  addXp(state, xp, ctx);
  addHeroXp(state, xp, ctx, now);
  const item = maybeDropItem(state, level, itemChance, ctx, now);
  if (item) result.item = { name: item.name, icon: item.icon, rarity: item.rarity };
  ctx.notify('battle', `🏆 ${title}`, `${message} Butin : ${rewardText(loot)}.`);
  ctx.report('battle', report, { ...result, perspective: 'attacker', location: { x, y } });
}
export function defeat(state, ctx, { title, message, report, result, x, y }) {
  rememberDefeat(state, result.totalLosses || result.attacker?.losses, Date.now());
  addHeroXp(state, Math.round((result.xp || 20) * 0.3), ctx);
  ctx.notify('danger', `💀 ${title}`, message + (result.heroFell ? ' Votre héros est blessé (3 min de repos).' : ''));
  ctx.report('battle', report, { ...result, perspective: 'attacker', location: { x, y } });
}

/**
 * Action sur une case explorée.
 * collect · attack · ally · annex · search · embassy · route · caravan · riddle-open · riddle-answer
 */
export function mapAction(state, x, y, action, payload, now, ctx) {
  const world = getWorld(state.map.seed);
  assert(Number.isInteger(x) && Number.isInteger(y) && inBounds(x, y), 'Case hors de la carte.');
  const i = idx(x, y);
  assert(state.map.explored[i], 'Explorez d’abord cette case.');
  const p = world.poi.get(i);
  assert(p, 'Il n’y a rien à faire ici.');
  const ts = tileState(state, i);
  if (action === 'action-start' || action === 'action-end') return actionMode(state, p, ts, i, action, payload, now, ctx, x, y);

  switch (`${p.t}:${action}`) {
    /* ---------------- Gisement */
    case 'resource:collect': {
      assert(now - (ts.at || 0) >= GAME.resourceRespawnSeconds * 1000, 'Le gisement se régénère encore.');
      state.resources[p.res] += p.amt;
      ts.at = now;
      bump(state, 'resourcesCollected');
      addXp(state, 3 + p.lvl, ctx);
      return { message: `+${p.amt} ${RESOURCE_INFO[p.res].name.toLowerCase()} collectés.` };
    }

    /* ---------------- Camp de brigands */
    case 'camp:attack': {
      assert(!ts.done, 'Ce camp a déjà été détruit.');
      const lvl = ts.lvl || p.lvl;
      const result = fight(state, payload, enemySide(ts.army || p.army), now);
      const ctxInfo = { result, x, y, level: lvl, report: `${result.winner === 'attacker' ? 'Victoire' : 'Défaite'} — camp de brigands niv. ${lvl}` };
      if (result.winner === 'attacker') {
        ts.done = true; delete ts.army;
        ts.respawnAt = now + GAME.campRespawnSeconds * 1000;
        bump(state, 'campsDestroyed');
        victory(state, ctx, { ...ctxInfo, loot: lootFor(lvl, 1), xp: battleXp(lvl), title: 'Victoire !', message: `Le camp (niv. ${lvl}) est rasé. D’autres brigands s’y installeront dans 45 min.` });
      } else {
        ts.army = leftovers(result);
        defeat(state, ctx, { ...ctxInfo, title: 'Défaite', message: 'Vos troupes ont reculé, mais le camp est affaibli.' });
      }
      return { battle: result };
    }

    /* ---------------- Mine gardée */
    case 'mine:attack': {
      assert(!ts.owned, 'Cette mine vous appartient déjà.');
      const result = fight(state, payload, enemySide(ts.army || p.army), now);
      const ctxInfo = { result, x, y, level: p.lvl, report: `${result.winner === 'attacker' ? 'Mine conquise' : 'Échec'} — mine niv. ${p.lvl}` };
      if (result.winner === 'attacker') {
        ts.owned = true; ts.done = true; delete ts.army;
        state.income[p.res] = Math.round(((state.income[p.res] || 0) + p.rate) * 10) / 10;
        bump(state, 'minesTaken');
        victory(state, ctx, { ...ctxInfo, loot: lootFor(p.lvl, 0.5), xp: battleXp(p.lvl), title: 'Mine conquise !',
          message: `Elle produira désormais +${p.rate} ${RESOURCE_INFO[p.res].name.toLowerCase()}/min.` });
      } else {
        ts.army = leftovers(result);
        defeat(state, ctx, { ...ctxInfo, title: 'Échec', message: 'Les gardiens de la mine vous repoussent.' });
      }
      return { battle: result };
    }

    /* ---------------- Donjon : 3 salles d'affilée */
    case 'dungeon:attack': {
      assert(!ts.done, 'Ce donjon a déjà été nettoyé.');
      const start = ts.floor || 0;
      const { sent, hero } = takeArmy(state, payload, now);
      const side = playerSide(sent, state, { hero, now });
      const floors = p.floors.slice(start);
      const results = simulateGauntlet(side, floors);
      // Pertes totales = effectifs envoyés − survivants.
      const losses = {};
      for (const s of side) if (s.id !== 'hero') losses[s.id] = (sent[s.id] || 0) - s.count;
      applyLosses(state.army, losses);
      const heroFell = results.some((r) => r.heroFell);
      if (heroFell) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
      const cleared = results.filter((r) => r.winner === 'attacker').length;
      ts.floor = start + cleared;
      const summaryResult = { gauntlet: results, winner: ts.floor >= 3 ? 'attacker' : 'defender', heroFell, totalLosses: losses, floorsCleared: ts.floor };
      bump(state, ts.floor >= 3 ? 'battlesWon' : 'battlesLost');
      if (ts.floor >= 3) {
        ts.done = true;
        bump(state, 'dungeonsCleared');
        const loot = lootFor(p.lvl, 3);
        const candidates = Object.keys(RELICS).filter((r) => !state.relics.includes(r) && !['crown', 'compass', 'scales'].includes(r));
        if (Math.random() < 0.25 && candidates.length) loot.relic = candidates[Math.floor(Math.random() * candidates.length)];
        victory(state, ctx, { result: summaryResult, x, y, loot, level: p.lvl, itemChance: 0.6, xp: battleXp(p.lvl, 3), title: `${p.name} nettoyé !`, message: 'Les trois salles sont vaincues.',
          report: `Donjon nettoyé — ${p.name} (niv. ${p.lvl})` });
      } else {
        addXp(state, battleXp(p.lvl, 0.6) * cleared, ctx);
        defeat(state, ctx, { result: summaryResult, x, y, title: 'Retraite du donjon',
          message: `Salles vaincues : ${ts.floor}/3. Vous pourrez reprendre à la salle ${ts.floor + 1}.`,
          report: `Donjon — ${p.name} : salle ${ts.floor + 1} non franchie` });
      }
      return { battle: summaryResult };
    }

    /* ---------------- Château ennemi */
    case 'enemy:attack': {
      assert(!ts.done, 'Ce château est déjà votre vassal.');
      const result = fight(state, payload, enemySide(ts.army || p.army), now, { wallLevel: castleWall(p.lvl) });
      const ctxInfo = { result, x, y, level: p.lvl, itemChance: 0.45, report: `${result.winner === 'attacker' ? 'Siège victorieux' : 'Assaut repoussé'} — ${p.name}` };
      if (result.winner === 'attacker') {
        ts.done = true; delete ts.army;
        state.income.gold = Math.round(((state.income.gold || 0) + p.tribute) * 10) / 10;
        bump(state, 'castlesConquered');
        chronicle(state, '🏯', `Le château de ${p.name} tombe après un siège et devient vassal.`, now);
        victory(state, ctx, { ...ctxInfo, loot: lootFor(p.lvl, 4), xp: battleXp(p.lvl, 3), title: `${p.name} soumis !`,
          message: `Le seigneur vaincu devient votre vassal : +${p.tribute} or/min de tribut.` });
      } else {
        ts.army = leftovers(result);
        defeat(state, ctx, { ...ctxInfo, title: 'Assaut repoussé', message: `La garnison de ${p.name} tient bon.` });
      }
      return { battle: result };
    }

    /* ---------------- Boss */
    case 'boss:attack': {
      assert(!ts.done, 'Ce boss a déjà été vaincu.');
      const { sent, hero } = takeArmy(state, payload, now);
      const result = simulateBattle(playerSide(sent, state, { hero, now }), bossSide(p.boss, ts.escort || p.army, ts.bossWounds || 0));
      applyLosses(state.army, result.attacker.losses);
      if (result.heroFell) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
      const ctxInfo = { result, x, y, level: p.lvl, itemChance: 1, report: `${result.winner === 'attacker' ? 'Boss vaincu' : 'Défaite'} — ${p.boss.name} (niv. ${p.lvl})` };
      if (result.winner === 'attacker') {
        ts.done = true;
        bump(state, 'battlesWon');
        bump(state, 'bossesKilled');
        bump(state, `boss_${p.boss.id}`);
        const loot = { ...lootFor(p.lvl, 6), relic: BOSSES[p.boss.id].relic };
        chronicle(state, p.boss.icon, `${state.hero.name} et l’armée terrassent ${p.boss.name}.`, now);
        victory(state, ctx, { ...ctxInfo, loot, xp: battleXp(p.lvl, 6), title: `${p.boss.name} terrassé !`, message: 'Les bardes chanteront cet exploit.' });
      } else {
        bump(state, 'battlesLost');
        ts.bossWounds = result.bossWounds;
        ts.escort = leftovers(result);
        defeat(state, ctx, { ...ctxInfo, title: `${p.boss.name} triomphe`, message: 'La créature reste blessée : ses blessures ne guériront pas de sitôt.' });
      }
      return { battle: result };
    }

    /* ---------------- Ruines */
    case 'ruins:search': {
      assert(!ts.done, 'Ces ruines ont déjà été fouillées.');
      pay(state, { food: Math.round(25 * scale(p.lvl, 0.6)), gold: Math.round(8 * scale(p.lvl, 0.6)) });
      ts.done = true;
      bump(state, 'ruinsSearched');
      const roll = Math.random();
      if (roll < 0.55) {
        const loot = lootFor(p.lvl, 1.2);
        grant(state, loot, ctx);
        addXp(state, battleXp(p.lvl, 0.4), ctx);
        ctx.notify('event', '💰 Trésor !', `Vous trouvez un coffre oublié : ${rewardText(loot)}.`);
        return { message: `Trésor découvert : ${rewardText(loot)}.`, loot };
      }
      if (roll < 0.85) {
        const army = Object.fromEntries(UNIT_ORDER.filter((u) => state.army[u] > 0).map((u) => [u, state.army[u]]));
        if (!Object.keys(army).length && state.hero.woundedUntil > now) {
          ctx.notify('danger', '👻 Embuscade', 'Des créatures surgissent ! Sans escorte, vos fouilleurs s’enfuient les mains vides.');
          return { message: 'Embuscade : fuite sans butin.' };
        }
        const result = fight(state, { army, hero: true }, enemySide(makeArmy(p.lvl, 'ruins', enemyTargetPower(p.lvl) * 0.7)), now);
        const ctxInfo = { result, x, y, level: p.lvl, itemChance: 0.35, report: `Embuscade dans les ruines — ${result.winner === 'attacker' ? 'victoire' : 'défaite'}` };
        if (result.winner === 'attacker') victory(state, ctx, { ...ctxInfo, loot: lootFor(p.lvl, 2), xp: battleXp(p.lvl), title: 'Embuscade déjouée', message: 'Votre escorte triomphe et rapporte le trésor.' });
        else defeat(state, ctx, { ...ctxInfo, title: 'Embuscade', message: 'Les créatures ont mis votre escorte en déroute.' });
        return { battle: result };
      }
      ctx.notify('info', '🏚️ Ruines vides', 'Les pilleurs sont passés avant vous…');
      return { message: 'Les ruines étaient vides.' };
    }

    /* ---------------- Village neutre */
    case 'village:ally': {
      assert(!ts.done, 'Ce village vous a déjà rejoint.');
      pay(state, { gold: Math.round(120 * scale(p.lvl, 0.7)), food: Math.round(80 * scale(p.lvl, 0.7)) });
      ts.done = 'allied';
      state.bonuses.gold = Math.round((state.bonuses.gold + 0.04) * 100) / 100;
      state.bonuses.pop += 5 + Math.floor(p.lvl / 5);
      bump(state, 'villages');
      addXp(state, battleXp(p.lvl, 0.8), ctx);
      ctx.notify('success', '🤝 Alliance scellée', `Le village vous rejoint : +4 % d’or et +${5 + Math.floor(p.lvl / 5)} population max.`);
      return { message: 'Alliance conclue.' };
    }
    case 'village:annex': {
      assert(!ts.done, 'Ce village vous a déjà rejoint.');
      const result = fight(state, payload, enemySide(ts.army || p.army), now);
      const ctxInfo = { result, x, y, level: p.lvl, report: `${result.winner === 'attacker' ? 'Annexion' : 'Échec'} — village niv. ${p.lvl}` };
      if (result.winner === 'attacker') {
        ts.done = 'annexed'; delete ts.army;
        state.bonuses.prod = Math.round((state.bonuses.prod + 0.03) * 100) / 100;
        bump(state, 'villages');
        victory(state, ctx, { ...ctxInfo, loot: lootFor(p.lvl, 0.8), xp: battleXp(p.lvl), title: 'Village annexé', message: '+3 % de production de toutes les ressources.' });
      } else {
        ts.army = leftovers(result);
        defeat(state, ctx, { ...ctxInfo, title: 'Annexion ratée', message: 'La milice villageoise a repoussé vos troupes.' });
      }
      return { battle: result };
    }

    /* ---------------- Royaume allié : diplomatie et commerce */
    case 'ally:embassy': {
      assert(!ts.relation, 'Une ambassade existe déjà.');
      pay(state, { gold: Math.round(200 + 40 * p.lvl), food: 150 });
      ts.relation = 1;
      bump(state, 'alliesMade');
      addXp(state, battleXp(p.lvl, 1), ctx);
      ctx.notify('success', '🛡️ Alliance', `${p.name} accepte votre ambassade. Routes commerciales et caravanes sont désormais possibles.`);
      return { message: 'Ambassade ouverte.' };
    }
    case 'ally:route': {
      assert(ts.relation, 'Ouvrez d’abord une ambassade.');
      assert(!ts.route, 'La route commerciale existe déjà.');
      pay(state, { wood: 400 + 60 * p.lvl, stone: 400 + 60 * p.lvl });
      ts.route = true;
      const spec = Math.round((2 + p.lvl * 0.6) * 10) / 10, gold = Math.round((1 + p.lvl * 0.3) * 10) / 10;
      state.income[p.spec] = Math.round(((state.income[p.spec] || 0) + spec) * 10) / 10;
      state.income.gold = Math.round(((state.income.gold || 0) + gold) * 10) / 10;
      bump(state, 'trades');
      ctx.notify('success', '🛣️ Route commerciale', `${p.name} vous livrera +${spec} ${RESOURCE_INFO[p.spec].name.toLowerCase()}/min et +${gold} or/min.`);
      return { message: 'Route ouverte.' };
    }
    case 'ally:caravan': {
      assert(ts.relation, 'Ouvrez d’abord une ambassade.');
      const give = String(payload?.give || '');
      const qty = Number(payload?.qty);
      assert(RESOURCES.includes(give) && give !== p.spec, 'Ressource invalide pour cette caravane.');
      assert(intIn(qty, 50, 1e7), 'Quantité invalide (minimum 50).');
      assert(state.caravans.length < 3, 'Trois caravanes sont déjà sur les routes.');
      pay(state, { [give]: qty });
      const getQty = Math.floor(qty * (RESOURCE_VALUE[give] / RESOURCE_VALUE[p.spec]) * 1.15);
      const travel = 20 * distanceFromCastle(x, y);
      state.caravans.push({ to: p.name, give, qty, get: p.spec, getQty, arrive: now + travel * 1000 });
      bump(state, 'trades');
      ctx.notify('info', '🐪 Caravane partie', `Retour dans ${formatDuration(travel)} avec ${getQty} ${RESOURCE_INFO[p.spec].name.toLowerCase()}.`);
      return { message: 'Caravane en route.' };
    }

    /* ---------------- Énigmes */
    case 'riddle:riddle-open': return { quiz: openRiddle(state, ts, p) };
    case 'riddle:riddle-answer': return { answer: answerRiddle(state, ts, p, String(payload?.answer || ''), ctx, now) };

    default: throw new GameError('Action impossible ici.');
  }
}

/* -------------------------------------------------------------------------- */
/*  Mode action (niveaux de plateforme joués par le héros)                     */
/* -------------------------------------------------------------------------- */
/**
 * Lieux jouables en action et durée minimale d'une partie valide (secondes).
 * Le niveau est joué dans le navigateur ; le serveur ouvre une « session »
 * à usage unique puis valide le résultat (durée plausible, une seule fois).
 */
export const ACTION_PLACES = {
  ruins:   { min: 10, name: 'Ruines' },
  dungeon: { min: 25, name: 'Donjon' },
  enemy:   { min: 25, name: 'Château ennemi' },
  boss:    { min: 12, name: 'Repaire' },
  castle:  { min: 10, name: 'Catacombes du château' },
};
/** Catacombes du château : rejouables, récompensées au plus toutes les 10 minutes. */
const CATACOMB_COOLDOWN = 10 * 60 * 1000;

/** Ennemis possibles d'un niveau d'action (selon le lieu et le niveau). */
function actionRoster(p) {
  const where = p.t === 'boss' || p.t === 'castle' ? 'dungeon' : p.t;
  const ids = Object.entries(ENEMIES).filter(([, e]) => e.where.includes(where) && p.lvl >= e.lvl[0] - 4 && p.lvl <= e.lvl[1] + 4).map(([id]) => id);
  return ids.length ? ids : ['brigand', 'skeleton', 'wolf'];
}

function actionMode(state, p, ts, i, action, payload, now, ctx, x, y) {
  const place = ACTION_PLACES[p.t];
  assert(place, 'Ce lieu ne se joue pas en mode action.');
  assert(!ts.done, 'Ce lieu est déjà conquis.');
  // Les catacombes suivent le niveau du royaume.
  if (p.t === 'castle') p = { ...p, lvl: Math.max(1, state.level), name: place.name };

  if (action === 'action-start') {
    assert(!(state.hero.woundedUntil > now), `Votre héros est blessé : encore ${formatDuration((state.hero.woundedUntil - now) / 1000)} de repos.`);
    if (p.t === 'ruins' && !ts.paid) {
      pay(state, { food: Math.round(25 * scale(p.lvl, 0.6)), gold: Math.round(8 * scale(p.lvl, 0.6)) });
      ts.paid = true;
    }
    const bo = bonuses(state, now);
    ts.run = { id: Math.random().toString(36).slice(2, 12), at: now };
    return {
      run: {
        id: ts.run.id, kind: p.t === 'castle' ? 'catacombs' : p.t, lvl: p.lvl, seed: (state.map.seed ^ (i * 2654435761) ^ (state.stats.actionRuns || 0) * 97) >>> 0,
        name: p.name || p.boss?.name || place.name,
        hero: {
          name: state.hero.name, level: state.hero.level || state.level, cls: state.hero.cls, appearance: state.hero.appearance,
          atk: (bo.atk || 0) + (bo.heroAtk || 0), def: (bo.def || 0) + (bo.heroDef || 0), hp: (bo.hp || 0) + (bo.heroHp || 0),
        },
        roster: actionRoster(p),
        boss: p.t === 'boss' ? { id: p.boss.id, name: p.boss.name, abilities: p.boss.abilities, minion: BOSSES[p.boss.id].minion, wounds: (ts.bossWounds || 0) / p.boss.hp } : null,
      },
    };
  }

  // ---- action-end : validation du résultat
  assert(ts.run && payload?.runId === ts.run.id, 'Partie inconnue ou déjà terminée.');
  const seconds = (now - ts.run.at) / 1000;
  delete ts.run;
  state.stats.actionRuns = (state.stats.actionRuns || 0) + 1;
  const won = payload.won === true;
  assert(!won || seconds >= place.min, 'Partie trop courte pour être validée.');
  const time = Math.round(seconds);
  const kills = Math.max(0, Math.min(500, Math.floor(Number(payload.kills) || 0)));

  if (!won) {
    if (!payload.retreat) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
    bump(state, 'battlesLost');
    if (p.t === 'boss' && Number(payload.bossDamage) > 0) {
      // Les blessures infligées au boss restent (au plus 60 % de sa vie).
      ts.bossWounds = Math.min(p.boss.hp * 0.6, (ts.bossWounds || 0) + p.boss.hp * Math.min(0.6, Number(payload.bossDamage)));
    }
    ctx.notify('danger', payload.retreat ? '🏳️ Retraite' : '💀 Votre héros est tombé',
      payload.retreat ? `${state.hero.name} quitte les lieux sans dommage.` : `${state.hero.name} est blessé : 3 minutes de repos avant la prochaine expédition.`);
    ctx.report('action', `Mode action — ${payload.retreat ? 'retraite' : 'défaite'} (${place.name} niv. ${p.lvl})`, { mode: 'action', winner: 'defender', perspective: 'attacker', time, kills, kind: p.t, name: p.name || p.boss?.name || place.name });
    return { won: false };
  }

  const coins = Math.max(0, Math.min(Math.floor(Number(payload.gold) || 0), Math.round(60 * scale(p.lvl, 0.6))));
  if (p.t === 'castle') {
    bump(state, 'actionWins');
    const ready = now - (ts.lastReward || 0) >= CATACOMB_COOLDOWN;
    const result = { mode: 'action', winner: 'attacker', perspective: 'attacker', time, kills, coins, kind: 'catacombs', name: place.name };
    if (!ready) {
      const wait = formatDuration((CATACOMB_COOLDOWN - (now - ts.lastReward)) / 1000);
      ctx.notify('info', '🕯️ Catacombes nettoyées', `Bel entraînement ! Prochaine récompense des catacombes dans ${wait}.`);
      ctx.report('action', 'Mode action — Catacombes (entraînement)', result);
      return { won: true, loot: { gold: 0 }, xp: 0, training: true, wait };
    }
    ts.lastReward = now;
    const loot = lootFor(p.lvl, 0.5);
    loot.gold += coins;
    victory(state, ctx, { result, x, y, loot, level: p.lvl, itemChance: 0.15, xp: battleXp(p.lvl, 0.6), title: 'Catacombes nettoyées !', message: 'Les profondeurs du château sont sûres… pour un temps.', report: 'Mode action — Catacombes du château' });
    return { won: true, loot, xp: battleXp(p.lvl, 0.6) };
  }
  let loot, xp, title, message;
  ts.done = true;
  bump(state, 'battlesWon');
  bump(state, 'actionWins');
  if (p.t === 'ruins') {
    bump(state, 'ruinsSearched');
    loot = lootFor(p.lvl, 1.5); xp = battleXp(p.lvl, 1.2);
    title = 'Ruines explorées !'; message = 'Le trésor des ruines est à vous.';
  } else if (p.t === 'dungeon') {
    ts.floor = 3;
    bump(state, 'dungeonsCleared');
    loot = lootFor(p.lvl, 3.3); xp = battleXp(p.lvl, 3.3);
    const candidates = Object.keys(RELICS).filter((r) => !state.relics.includes(r) && !['crown', 'compass', 'scales'].includes(r));
    if (Math.random() < 0.3 && candidates.length) loot.relic = candidates[Math.floor(Math.random() * candidates.length)];
    title = `${p.name} nettoyé !`; message = 'Vous ressortez des profondeurs couvert de gloire.';
  } else if (p.t === 'enemy') {
    state.income.gold = Math.round(((state.income.gold || 0) + p.tribute) * 10) / 10;
    bump(state, 'castlesConquered');
    loot = lootFor(p.lvl, 4.4); xp = battleXp(p.lvl, 3.3);
    title = `${p.name} soumis !`; message = `Le seigneur vaincu devient votre vassal : +${p.tribute} or/min.`;
  } else {
    bump(state, 'bossesKilled');
    bump(state, `boss_${p.boss.id}`);
    loot = { ...lootFor(p.lvl, 6.6), relic: BOSSES[p.boss.id].relic }; xp = battleXp(p.lvl, 6.6);
    title = `${p.boss.name} terrassé !`; message = 'Votre héros a vaincu seul la créature légendaire.';
  }
  loot.gold += coins;
  const result = { mode: 'action', winner: 'attacker', perspective: 'attacker', time, kills, coins, kind: p.t, name: p.name || p.boss?.name || place.name };
  victory(state, ctx, { result, x, y, loot, xp, title, message, level: p.lvl, itemChance: p.t === 'boss' ? 1 : p.t === 'ruins' ? 0.4 : 0.6, report: `Mode action — ${title}` });
  return { won: true, loot, xp };
}

/* -------------------------------------------------------------------------- */
/*  Réapparition des camps (contenu infini jusqu'au niveau 100)                */
/* -------------------------------------------------------------------------- */
/** Niveau du rempart d'un château ennemi de niveau L. */
export const castleWall = (L) => Math.max(1, Math.round(L / 4));

function respawnCamps(state, now) {
  const world = getWorld(state.map.seed);
  for (const [k, ts] of Object.entries(state.map.tiles)) {
    if (!ts.respawnAt || ts.respawnAt > now) continue;
    const p = world.poi.get(Number(k));
    if (!p || p.t !== 'camp') { delete ts.respawnAt; continue; }
    const lvl = Math.min(GAME.maxLevel, Math.max(p.lvl, (state.level || 1) - 2));
    Object.assign(ts, { done: false, lvl, army: makeArmy(lvl, 'camp', enemyTargetPower(lvl)) });
    delete ts.respawnAt;
  }
}

/* -------------------------------------------------------------------------- */
/*  Lieux secrets                                                              */
/* -------------------------------------------------------------------------- */
export function discoverSecret(state, x, y, now, ctx) {
  assert((bonuses(state, now).secrets || 0) > 0, 'Il faut la recherche « Œil des brumes » pour percer ce secret.');
  const i = idx(x, y);
  assert(state.map.explored[i], 'Explorez d’abord cette case.');
  const sec = getSecrets(state.map.seed).get(i);
  assert(sec, 'Il n’y a pas de secret ici.');
  const ts = tileState(state, i);
  assert(!ts.secret, 'Ce secret a déjà été percé.');
  ts.secret = true;
  bump(state, 'secretsFound');
  addXp(state, battleXp(sec.lvl, 1.5), ctx);
  let message;
  switch (sec.kind) {
    case 'shrine': {
      const owned = new Set([...(state.inventory || []), ...Object.values(state.hero.equip || {})].filter((it) => it.artefact).map((it) => it.artefact));
      const ids = ['ar_worldtree', 'ar_oracle', 'ar_stormhorn'].filter((a) => !owned.has(a));
      if (ids.length && Math.random() < 0.5) {
        const it = giveItem(state, makeArtefact(ids[0], state.level), ctx);
        message = it ? `Le sanctuaire vous confie un artefact : ${it.name} !` : 'Le sanctuaire brille… mais votre inventaire est plein.';
      } else {
        const c = 40 + sec.lvl * 4;
        state.resources.crystal += c;
        message = `Le sanctuaire déverse ${c} cristaux à vos pieds.`;
      }
      break;
    }
    case 'grove':
      state.bonuses.prod = Math.round((state.bonuses.prod + 0.02) * 100) / 100;
      message = 'Le bosquet enchanté bénit vos terres : +2 % de production pour toujours.';
      break;
    case 'library': {
      if (state.researchQueue) { state.researchQueue.end = now; message = 'Les grimoires achèvent instantanément votre recherche en cours.'; }
      else { const c = 30 + sec.lvl * 3; state.resources.crystal += c; message = `Vous revendez des grimoires : +${c} cristal.`; }
      break;
    }
    default: // ermite
      state.hero.points += 1;
      addHeroXp(state, 200 + sec.lvl * 40, ctx, now);
      message = `L’ermite enseigne à ${state.hero.name} : +1 point de talent et de l’expérience.`;
  }
  chronicle(state, '✨', `Découverte d’un lieu secret : ${sec.name}.`, now);
  ctx.notify('event', `✨ ${sec.name}`, message);
  return { message };
}

export { xy, N, tileState };

/* -------------------------------------------------------------------------- */
/*  Interception d'une bande errante                                           */
/* -------------------------------------------------------------------------- */
export function attackWarband(state, id, payload, now, ctx) {
  const wb = (state.warbands || []).find((w) => w.id === id);
  assert(wb, 'Cette bande a disparu.');
  assert(state.map.explored[idx(wb.x, wb.y)], 'La bande se cache dans le brouillard : explorez sa case pour l’intercepter.');
  const result = fight(state, payload, enemySide(wb.army), now);
  const info = { result, x: wb.x, y: wb.y, level: wb.lvl, itemChance: 0.25, report: `${result.winner === 'attacker' ? 'Interception réussie' : 'Interception ratée'} — ${wb.name} (niv. ${wb.lvl})` };
  if (result.winner === 'attacker') {
    state.warbands = state.warbands.filter((w) => w !== wb);
    bump(state, 'warbandsDefeated');
    victory(state, ctx, { ...info, loot: lootFor(wb.lvl, 1.3), xp: battleXp(wb.lvl, 1.2), title: 'Bande dispersée !', message: `${wb.name} ne menacera plus vos terres.` });
  } else {
    const rest = {};
    for (const [k, n] of Object.entries(result.defender.remaining)) if (n > 0) rest[k] = n;
    wb.army = rest;
    defeat(state, ctx, { ...info, title: 'Interception ratée', message: `${wb.name} poursuit sa marche, affaiblie.` });
  }
  return { battle: result };
}

/* -------------------------------------------------------------------------- */
/*  Citadelle des Brumes : boss de fin de jeu (niveau 80+), une fois par semaine */
/* -------------------------------------------------------------------------- */
export const CITADEL_COOLDOWN = 7 * 24 * 3600 * 1000;
export function citadelInfo(state, now) {
  const L = Math.min(100, Math.max(GAME.citadelLevel, state.level || 1) + 10);
  const target = enemyTargetPower(L);
  const sovereign = { id: 'sovereign', name: 'Le Souverain des Brumes', icon: '🌫️', atk: Math.round(10 * Math.pow(L, 1.1)), def: Math.round(1.2 * Math.pow(L, 0.75)), hp: Math.round(95 * Math.pow(L, 1.2)), abilities: ['breath', 'fear', 'regen', 'summon', 'lifedrain'] };
  return {
    unlocked: (state.level || 1) >= GAME.citadelLevel, level: L, power: Math.round(target * 2.6),
    readyIn: Math.max(0, Math.ceil(((state.citadelAt || 0) + CITADEL_COOLDOWN - now) / 1000)),
    phases: ['Remparts de brume', 'Garde spectrale', 'Trône du Souverain'], sovereign, target,
  };
}
export function attackCitadel(state, payload, now, ctx) {
  const info = citadelInfo(state, now);
  assert(info.unlocked, `La Citadelle des Brumes n’apparaît qu’au niveau ${GAME.citadelLevel}.`);
  assert(info.readyIn <= 0, `Les brumes se reforment : prochain assaut dans ${formatDuration(info.readyIn)}.`);
  const { sent, hero } = takeArmy(state, payload, now);
  state.citadelAt = now;
  const side = playerSide(sent, state, { hero, now });
  const floors = [makeArmy(info.level, 'enemy', info.target * 0.8), makeArmy(info.level, 'dungeon', info.target * 0.9)];
  const results = simulateGauntlet(side, floors);
  let final = null;
  if (results.every((r) => r.winner === 'attacker')) {
    final = simulateBattle(side, bossSide(info.sovereign, makeArmy(info.level, 'dungeon', info.target * 0.3)));
    final.floor = 3;
    results.push(final);
  }
  const losses = {};
  for (const s of side) if (s.id !== 'hero') losses[s.id] = (sent[s.id] || 0) - s.count;
  applyLosses(state.army, losses);
  const heroFell = results.some((r) => r.heroFell);
  if (heroFell) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
  const won = final?.winner === 'attacker';
  const summary = { gauntlet: results, winner: won ? 'attacker' : 'defender', heroFell, totalLosses: losses, floorsCleared: results.filter((r) => r.winner === 'attacker').length, citadel: true };
  bump(state, won ? 'battlesWon' : 'battlesLost');
  if (won) {
    bump(state, 'citadelWins');
    const owned = new Set([...(state.inventory || []), ...Object.values(state.hero.equip || {})].filter((it) => it.artefact).map((it) => it.artefact));
    const ids = ['ar_mistcrown', 'ar_sunblade', 'ar_titanheart', 'ar_aegis', 'ar_hoard'].filter((a) => !owned.has(a));
    if (ids.length) giveItem(state, makeArtefact(ids[0], info.level), ctx);
    chronicle(state, '🌫️', `${state.hero.name} renverse le Souverain des Brumes : les brumes se lèvent sur Ardenval.`, now);
    victory(state, ctx, { result: summary, x: mapCenter(), y: mapCenter(), loot: { ...lootFor(info.level, 12), crystal: 400 }, level: info.level, itemChance: 1, xp: battleXp(info.level, 12),
      title: 'Le Souverain des Brumes est tombé !', message: 'Un artefact légendaire rejoint votre trésor.', report: 'Citadelle des Brumes — victoire' });
  } else {
    defeat(state, ctx, { result: summary, x: mapCenter(), y: mapCenter(), title: 'La Citadelle résiste', message: `Phases franchies : ${summary.floorsCleared}/3. Revenez dans une semaine, plus fort.`, report: 'Citadelle des Brumes — défaite' });
  }
  return { battle: summary };
}
