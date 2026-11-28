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
  buildingCost, buildingTime, productionRates, storageCap, popCap, population, buildSlots,
  canAfford, unitUpgradeCost, exploreCost, formatDuration, maxAllowedLevel, distanceFromCastle, mapCenter, bonuses,
} from '../../public/shared/rules.js';
import { GameError, assert } from '../utils/errors.js';
import { getWorld, idx, xy, inBounds, makeArmy, enemyTargetPower } from './worldgen.js';
import { simulateBattle, simulateGauntlet, playerSide, enemySide, bossSide, applyLosses } from './combat.js';
import { scheduleNextEvent, triggerRandomEvent, resolveRaid } from './events.js';
import { bump, ensureDaily, rollDaily, grant, rewardText, addXp } from './quests.js';
import { openRiddle, answerRiddle } from './riddles.js';

/* -------------------------------------------------------------------------- */
/*  Création et migration                                                      */
/* -------------------------------------------------------------------------- */
function freshMap(seed) {
  const N = GAME.mapSize;
  const c = mapCenter();
  const explored = new Array(N * N).fill(0);
  for (let y = c - 2; y <= c + 2; y++) for (let x = c - 2; x <= c + 2; x++) explored[idx(x, y)] = 1;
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
    hero: { name: HERO.defaultName, woundedUntil: 0 },
    bonuses: { prod: 0, gold: 0, pop: 0 },
    income: { wood: 0, stone: 0, food: 0, gold: 0 },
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
  if (state.version >= GAME.version) return state;
  const seed = (state.map?.seed || playerId * 7919) >>> 0;
  const levels = Object.values(state.buildings).reduce((s, l) => s + l, 0);
  Object.assign(state, {
    version: GAME.version,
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
  return state;
}

/* -------------------------------------------------------------------------- */
/*  Simulation du temps                                                        */
/* -------------------------------------------------------------------------- */
function advance(state, sec, ctx, at) {
  if (sec <= 0) return;
  const rates = productionRates(state, at);
  const cap = storageCap(state);
  const r = state.resources;
  for (const res of ['wood', 'stone', 'gold']) {
    const next = r[res] + (rates[res] * sec) / 60;
    r[res] = Math.max(r[res], Math.min(cap, next));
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
const lootFor = (level, mult) => ({
  wood: Math.round(120 * scale(level, mult)), stone: Math.round(90 * scale(level, mult)),
  food: Math.round(100 * scale(level, mult)), gold: Math.round(60 * scale(level, mult)),
});
const battleXp = (level, mult = 1) => Math.round((15 + level * 12) * mult);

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
  const level = state.buildings[id] + 1;
  assert(level <= b.maxLevel, `${b.name} est déjà au niveau maximum.`);
  if (id === 'townhall') {
    assert(level <= maxAllowedLevel(state, id), `Votre royaume doit gagner en renommée (niveau ${Math.ceil((level - 2) / 0.4)} requis).`);
  } else {
    assert(level <= maxAllowedLevel(state, id), `Améliorez d’abord l’Hôtel de ville (niveau ${level - 1} requis).`);
  }
  pay(state, buildingCost(id, level));
  const duration = buildingTime(id, level);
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

export function recruitUnits(state, unitId, count, ctx) {
  const u = UNITS[unitId];
  assert(u, 'Unité inconnue.');
  assert(intIn(count, 1, 1000), 'Nombre de soldats invalide.');
  assert(state.buildings.barracks >= u.barracks, `Caserne niveau ${u.barracks} requise pour les ${u.name.toLowerCase()}s.`);
  assert(Math.floor(state.villagers) >= count + 1, 'Pas assez d’habitants à former (il faut garder au moins 1 habitant).');
  const cost = {};
  for (const r of RESOURCES) cost[r] = (u.cost[r] || 0) * count;
  pay(state, cost);
  state.villagers -= count;
  state.army[unitId] += count;
  bump(state, 'unitsRecruited', count);
  if (unitId === 'knight') bump(state, 'knightsRecruited', count);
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
  assert(state.buildings.barracks >= u.barracks, 'Unité non débloquée.');
  const level = state.unitLevels[unitId] + 1;
  assert(level <= UNIT_UPGRADE.maxLevel, 'Niveau maximum atteint.');
  assert(level <= state.buildings.barracks, `Améliorez la Caserne (niveau ${level} requis).`);
  pay(state, unitUpgradeCost(level));
  state.unitLevels[unitId] = level;
  ctx.notify('success', 'Forge', `${u.icon} ${u.name} : entraînement niveau ${level} (+${Math.round(level * UNIT_UPGRADE.bonusPerLevel * 100)} % atk/déf/pv).`);
}

export function renameHero(state, name) {
  const n = String(name || '').trim().slice(0, 24);
  assert(n.length >= 2, 'Nom trop court.');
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
  pay(state, exploreCost(x, y, world.terrain[i], state, now));
  state.map.explored[i] = 1;
  state.map.known = state.map.known.filter((k) => k !== i);
  bump(state, 'tilesExplored');
  const p = world.poi.get(i);
  addXp(state, 4 + Math.round((p?.lvl || 1) * 0.6), ctx);
  if (!p) return { found: null };

  // Trésor : récompense immédiate.
  if (p.t === 'treasure') {
    const loot = lootFor(p.lvl, 1.6);
    grant(state, loot, ctx);
    tileState(state, i).done = true;
    bump(state, 'treasuresFound');
    ctx.notify('event', '💰 Trésor caché !', `Vos éclaireurs déterrent un coffre : ${rewardText(loot)}.`);
    return { found: 'treasure', loot };
  }
  const labels = { village: 'un village neutre', ruins: 'des ruines', camp: `un camp de brigands (niv. ${p.lvl})`, mine: 'une mine gardée',
    dungeon: `un donjon : ${p.name}`, enemy: `un château ennemi : ${p.name}`, ally: `un royaume ami : ${p.name}`,
    boss: `le repaire de ${p.boss?.name}`, riddle: 'une Pierre des énigmes', resource: 'un gisement' };
  if (labels[p.t]) ctx.notify(p.t === 'boss' ? 'danger' : 'info', '🧭 Découverte', `Vos éclaireurs ont trouvé ${labels[p.t]} en (${x + 1}, ${y + 1}).`);
  return { found: p.t };
}

/* -------------------------------------------------------------------------- */
/*  Carte : combats et interactions                                            */
/* -------------------------------------------------------------------------- */
/** Valide les troupes envoyées : { army: { peasant: 3, ... }, hero: true }. */
function takeArmy(state, req, now) {
  const sent = {};
  let total = 0;
  for (const u of UNIT_ORDER) {
    const n = req?.army && req.army[u] !== undefined ? Number(req.army[u]) : state.army[u];
    assert(Number.isInteger(n) && n >= 0 && n <= state.army[u], `Effectif invalide pour ${UNITS[u].name}.`);
    if (n > 0) { sent[u] = n; total += n; }
  }
  const hero = req?.hero !== false && !(state.hero.woundedUntil > now);
  assert(total > 0 || hero, 'Envoyez au moins une unité ou votre héros.');
  return { sent, hero };
}

/** Combat contre des ennemis classiques ; applique les pertes et la blessure du héros. */
function fight(state, req, defenders, now) {
  const { sent, hero } = takeArmy(state, req, now);
  const result = simulateBattle(playerSide(sent, state, { hero, now }), defenders);
  applyLosses(state.army, result.attacker.losses);
  if (result.heroFell) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
  bump(state, result.winner === 'attacker' ? 'battlesWon' : 'battlesLost');
  return result;
}

/** Restes d'une armée ennemie après une défaite du joueur (le lieu reste affaibli). */
function leftovers(result) {
  const out = {};
  for (const [k, n] of Object.entries(result.defender.remaining)) if (n > 0 && !k.startsWith('boss:')) out[k] = n;
  return out;
}

function victory(state, ctx, { loot, xp, title, message, report, result, x, y }) {
  grant(state, loot, ctx);
  result.loot = loot;
  result.xp = xp;
  addXp(state, xp, ctx);
  ctx.notify('battle', `🏆 ${title}`, `${message} Butin : ${rewardText(loot)}.`);
  ctx.report('battle', report, { ...result, perspective: 'attacker', location: { x, y } });
}
function defeat(state, ctx, { title, message, report, result, x, y }) {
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
      const result = fight(state, payload, enemySide(ts.army || p.army), now);
      const ctxInfo = { result, x, y, report: `${result.winner === 'attacker' ? 'Victoire' : 'Défaite'} — camp de brigands niv. ${p.lvl}` };
      if (result.winner === 'attacker') {
        ts.done = true; delete ts.army;
        bump(state, 'campsDestroyed');
        victory(state, ctx, { ...ctxInfo, loot: lootFor(p.lvl, 1), xp: battleXp(p.lvl), title: 'Victoire !', message: `Le camp (niv. ${p.lvl}) est rasé.` });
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
      const ctxInfo = { result, x, y, report: `${result.winner === 'attacker' ? 'Mine conquise' : 'Échec'} — mine niv. ${p.lvl}` };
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
        victory(state, ctx, { result: summaryResult, x, y, loot, xp: battleXp(p.lvl, 3), title: `${p.name} nettoyé !`, message: 'Les trois salles sont vaincues.',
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
      const result = fight(state, payload, enemySide(ts.army || p.army), now);
      const ctxInfo = { result, x, y, report: `${result.winner === 'attacker' ? 'Château soumis' : 'Assaut repoussé'} — ${p.name}` };
      if (result.winner === 'attacker') {
        ts.done = true; delete ts.army;
        state.income.gold = Math.round(((state.income.gold || 0) + p.tribute) * 10) / 10;
        bump(state, 'castlesConquered');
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
      const ctxInfo = { result, x, y, report: `${result.winner === 'attacker' ? 'Boss vaincu' : 'Défaite'} — ${p.boss.name} (niv. ${p.lvl})` };
      if (result.winner === 'attacker') {
        ts.done = true;
        bump(state, 'battlesWon');
        bump(state, 'bossesKilled');
        bump(state, `boss_${p.boss.id}`);
        const loot = { ...lootFor(p.lvl, 6), relic: BOSSES[p.boss.id].relic };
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
        const ctxInfo = { result, x, y, report: `Embuscade dans les ruines — ${result.winner === 'attacker' ? 'victoire' : 'défaite'}` };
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
      const ctxInfo = { result, x, y, report: `${result.winner === 'attacker' ? 'Annexion' : 'Échec'} — village niv. ${p.lvl}` };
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
        hero: { name: state.hero.name, level: state.level, atk: bo.atk || 0, def: bo.def || 0, hp: bo.hp || 0 },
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
    victory(state, ctx, { result, x, y, loot, xp: battleXp(p.lvl, 0.6), title: 'Catacombes nettoyées !', message: 'Les profondeurs du château sont sûres… pour un temps.', report: 'Mode action — Catacombes du château' });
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
  victory(state, ctx, { result, x, y, loot, xp, title, message, report: `Mode action — ${title}` });
  return { won: true, loot, xp };
}

export { xy, N };
