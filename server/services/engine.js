/**
 * ============================================================================
 *  Moteur de jeu : simulation du temps et actions du joueur
 * ============================================================================
 *  Principe « calcul paresseux » : on ne fait pas tourner une boucle par
 *  joueur. À chaque requête, update() rattrape le temps écoulé depuis la
 *  dernière mise à jour (production, constructions terminées, croissance,
 *  famine, événements, raids). C'est exact, économe et ça fonctionne aussi
 *  hors-ligne (plafonné à 8 h).
 *
 *  Les actions (construire, recruter, explorer…) modifient l'état et lèvent
 *  une GameError en cas de règle non respectée. `ctx` collecte les
 *  notifications et rapports, enregistrés après la sauvegarde.
 * ============================================================================
 */
import {
  GAME, RESOURCES, BUILDINGS, UNITS, UNIT_UPGRADE, RESOURCE_VALUE, RESOURCE_INFO, UNIT_ORDER,
} from '../../public/shared/gameData.js';
import {
  buildingCost, buildingTime, productionRates, storageCap, popCap, population, buildSlots,
  canAfford, marketEfficiency, unitUpgradeCost, exploreCost, formatDuration, maxAllowedLevel,
} from '../../public/shared/rules.js';
import { GameError, assert } from '../utils/errors.js';
import { generateMap, idx, inBounds, isFrontier, resourceReady, villageArmy } from './map.js';
import { simulateBattle, playerSide, enemySide, applyLosses } from './combat.js';
import { scheduleNextEvent, triggerRandomEvent, resolveRaid } from './events.js';
import { bump, ensureDaily, rollDaily, grant, rewardText } from './quests.js';

/* -------------------------------------------------------------------------- */
/*  Création                                                                   */
/* -------------------------------------------------------------------------- */

/** Crée l'état initial d'un royaume. */
export function createKingdom(playerId, name, seed, now = Date.now()) {
  const state = {
    version: 1,
    name,
    createdAt: now,
    lastUpdate: now,
    resources: { ...GAME.startResources },
    buildings: { ...GAME.startBuildings },
    queue: [],
    villagers: GAME.startVillagers,
    villagerAcc: 0,
    army: Object.fromEntries(UNIT_ORDER.map((u) => [u, 0])),
    unitLevels: Object.fromEntries(UNIT_ORDER.map((u) => [u, 0])),
    bonuses: { prod: 0, gold: 0, pop: 0 },
    map: generateMap(seed),
    stats: {},
    daily: null,
    mainQuestIndex: 0,
    mainQuestNotified: null,
    achievements: [],
    nextEventAt: 0,
    pendingRaid: null,
    merchantOffer: null,
    tutorialDone: false,
  };
  rollDaily(state, playerId, now);
  scheduleNextEvent(state, now);
  state.nextEventAt = now + 90000; // premier événement après 90 s
  return state;
}

/* -------------------------------------------------------------------------- */
/*  Simulation du temps                                                        */
/* -------------------------------------------------------------------------- */

/** Fait avancer production, consommation et croissance de `sec` secondes. */
function advance(state, sec, ctx) {
  if (sec <= 0) return;
  const rates = productionRates(state);
  const cap = storageCap(state);
  const r = state.resources;

  // Bois, pierre, or : plafonnés par l'entrepôt (on ne retire jamais un surplus existant).
  for (const res of ['wood', 'stone', 'gold']) {
    const next = r[res] + (rates[res] * sec) / 60;
    r[res] = Math.max(r[res], Math.min(cap, next));
  }

  // Nourriture : peut manquer → désertion.
  const nextFood = r.food + (rates.food * sec) / 60;
  if (nextFood >= 0) {
    r.food = rates.food > 0 ? Math.max(r.food, Math.min(cap, nextFood)) : nextFood;
  } else {
    r.food = 0;
    starve(state, -nextFood, ctx);
  }

  // Croissance naturelle de la population.
  if (r.food > 0 && rates.food > 0 && population(state) < popCap(state)) {
    state.villagerAcc += sec / GAME.villagerGrowthSeconds;
    const born = Math.min(Math.floor(state.villagerAcc), popCap(state) - population(state));
    if (born > 0) { state.villagers += born; state.villagerAcc -= born; }
  } else {
    state.villagerAcc = 0;
  }
}

/** Famine : les soldats désertent (les moins chers d'abord), puis les habitants partent. */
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
    const txt = Object.entries(lost).map(([k, n]) => `${n} ${k === 'villagers' ? 'habitants' : UNITS[k].name.toLowerCase() + 's'}`).join(', ');
    ctx.notify('danger', '🍞 Famine !', `Faute de nourriture, ${txt} ont quitté le royaume. Améliorez vos fermes ou démobilisez des troupes.`);
  }
}

/** Termine une construction. */
function completeBuild(state, item, ctx) {
  state.buildings[item.building] = item.level;
  state.stats.upgradesDone = (state.stats.upgradesDone || 0) + 1;
  ctx.notify('success', 'Construction terminée', `${BUILDINGS[item.building].icon} ${BUILDINGS[item.building].name} atteint le niveau ${item.level}.`);
}

/**
 * Rattrape tout le temps écoulé jusqu'à `now`.
 * Les constructions sont terminées dans l'ordre chronologique, pour que la
 * production change exactement au bon moment.
 */
export function update(state, now, ctx, playerId) {
  let t = Math.max(state.lastUpdate, now - GAME.maxOfflineSeconds * 1000);
  state.queue.sort((a, b) => a.end - b.end);
  while (state.queue.length && state.queue[0].end <= now) {
    const item = state.queue.shift();
    const at = Math.max(t, item.end);
    advance(state, (at - t) / 1000, ctx);
    t = at;
    completeBuild(state, item, ctx);
  }
  advance(state, (now - t) / 1000, ctx);

  // Raid arrivé ?
  if (state.pendingRaid && now >= state.pendingRaid.at) resolveRaid(state, now, ctx);
  // Offre du marchand expirée ?
  if (state.merchantOffer && now >= state.merchantOffer.expires) state.merchantOffer = null;
  // Événement aléatoire (un seul rattrapé au maximum).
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

/** Débite un coût après vérification. */
function pay(state, cost) {
  if (!canAfford(state.resources, cost)) {
    const missing = RESOURCES.filter((r) => state.resources[r] < (cost[r] || 0))
      .map((r) => `${Math.ceil(cost[r] - state.resources[r])} ${RESOURCE_INFO[r].name.toLowerCase()}`);
    throw new GameError(`Ressources insuffisantes (il manque ${missing.join(', ')}).`);
  }
  for (const r of RESOURCES) state.resources[r] -= cost[r] || 0;
}

const intIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/* -------------------------------------------------------------------------- */
/*  Bâtiments                                                                  */
/* -------------------------------------------------------------------------- */

/** Lance la construction / l'amélioration d'un bâtiment. */
export function startBuild(state, id, now, ctx) {
  const b = BUILDINGS[id];
  assert(b, 'Bâtiment inconnu.');
  assert(!state.queue.some((q) => q.building === id), `${b.name} est déjà en chantier.`);
  assert(state.queue.length < buildSlots(state), buildSlots(state) > 1
    ? 'Tous vos chantiers sont occupés.'
    : 'Un chantier est déjà en cours (2 chantiers simultanés à l’Hôtel de ville niv. 5).');
  const level = state.buildings[id] + 1;
  assert(level <= b.maxLevel, `${b.name} est déjà au niveau maximum.`);
  assert(level <= maxAllowedLevel(state, id), `Améliorez d’abord l’Hôtel de ville (niveau ${level - 1} requis).`);
  pay(state, buildingCost(id, level));
  const duration = buildingTime(id, level);
  state.queue.push({ building: id, level, start: now, end: now + duration * 1000 });
  bump(state, 'upgrades');
  ctx.notify('info', 'Chantier lancé', `${b.icon} ${b.name} niveau ${level} — fin dans ${formatDuration(duration)}.`);
}

/** Annule un chantier (remboursement de 80 %). */
export function cancelBuild(state, id, ctx) {
  const i = state.queue.findIndex((q) => q.building === id);
  assert(i >= 0, 'Aucun chantier à annuler pour ce bâtiment.');
  const [item] = state.queue.splice(i, 1);
  const cost = buildingCost(id, item.level);
  for (const r of RESOURCES) state.resources[r] += Math.floor(cost[r] * 0.8);
  ctx.notify('info', 'Chantier annulé', `${BUILDINGS[id].name} : 80 % des ressources ont été remboursées.`);
}

/* -------------------------------------------------------------------------- */
/*  Population et armée                                                        */
/* -------------------------------------------------------------------------- */

/** Accueille de nouveaux habitants (coûte de la nourriture). */
export function recruitVillagers(state, count) {
  assert(intIn(count, 1, 500), 'Nombre d’habitants invalide.');
  assert(population(state) + count <= popCap(state), `Population maximale atteinte (${popCap(state)}). Améliorez l’Hôtel de ville ou la Ferme.`);
  pay(state, { food: GAME.villagerCost.food * count, gold: GAME.villagerCost.gold * count });
  state.villagers += count;
  bump(state, 'villagersRecruited', count);
}

/** Recrute des soldats : chaque soldat est formé à partir d'un habitant. */
export function recruitUnits(state, unitId, count, ctx) {
  const u = UNITS[unitId];
  assert(u, 'Unité inconnue.');
  assert(intIn(count, 1, 500), 'Nombre de soldats invalide.');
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

/** Démobilise des soldats : ils redeviennent habitants (aucun remboursement). */
export function dismissUnits(state, unitId, count) {
  assert(UNITS[unitId], 'Unité inconnue.');
  assert(intIn(count, 1, 100000) && state.army[unitId] >= count, 'Effectif insuffisant.');
  state.army[unitId] -= count;
  state.villagers += count;
}

/** Améliore une unité (forge de la caserne). */
export function upgradeUnit(state, unitId, ctx) {
  const u = UNITS[unitId];
  assert(u, 'Unité inconnue.');
  assert(state.buildings.barracks >= u.barracks, 'Unité non débloquée.');
  const level = state.unitLevels[unitId] + 1;
  assert(level <= UNIT_UPGRADE.maxLevel, 'Niveau maximum atteint.');
  assert(level <= state.buildings.barracks, `Améliorez la Caserne (niveau ${level} requis).`);
  pay(state, unitUpgradeCost(level));
  state.unitLevels[unitId] = level;
  ctx.notify('success', 'Forge', `${u.icon} ${u.name} : entraînement niveau ${level} (+${level * 10} % atk/déf/pv).`);
}

/* -------------------------------------------------------------------------- */
/*  Commerce                                                                   */
/* -------------------------------------------------------------------------- */

/** Échange au marché : valeur relative × efficacité du marché. */
export function trade(state, from, to, amount) {
  assert(state.buildings.market >= 1, 'Construisez un Marché pour commercer.');
  assert(RESOURCES.includes(from) && RESOURCES.includes(to) && from !== to, 'Échange invalide.');
  assert(intIn(amount, 10, 1e7), 'Quantité invalide (minimum 10).');
  assert(state.resources[from] >= amount, 'Vous n’avez pas assez de cette ressource.');
  const received = Math.floor(amount * (RESOURCE_VALUE[from] / RESOURCE_VALUE[to]) * marketEfficiency(state));
  assert(received >= 1, 'Quantité trop faible pour cet échange.');
  state.resources[from] -= amount;
  state.resources[to] += received;
  bump(state, 'trades');
  return { received };
}

/** Accepte l'offre exceptionnelle du marchand ambulant. */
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
/*  Carte                                                                      */
/* -------------------------------------------------------------------------- */

/** Explore une case adjacente à la zone connue. */
export function explore(state, x, y, ctx) {
  const map = state.map;
  assert(Number.isInteger(x) && Number.isInteger(y) && inBounds(x, y), 'Case hors de la carte.');
  assert(!map.explored[idx(x, y)], 'Case déjà explorée.');
  assert(isFrontier(map, x, y), 'Vos éclaireurs ne peuvent explorer que les cases voisines des terres connues.');
  pay(state, exploreCost(x, y));
  map.explored[idx(x, y)] = 1;
  bump(state, 'tilesExplored');
  const tile = map.tiles[idx(x, y)];
  const names = { village: 'un village neutre', ruins: 'des ruines', camp: `un camp ennemi (niveau ${tile.lvl})`, resource: 'un gisement' };
  if (names[tile.t]) ctx.notify('info', '🧭 Découverte', `Vos éclaireurs ont trouvé ${names[tile.t]} en (${x + 1}, ${y + 1}).`);
  return tile;
}

/** Valide et prélève l'armée envoyée par le joueur. */
function takeArmy(state, requested) {
  const sent = {};
  let total = 0;
  for (const u of UNIT_ORDER) {
    const n = requested && requested[u] !== undefined ? Number(requested[u]) : state.army[u];
    assert(Number.isInteger(n) && n >= 0 && n <= state.army[u], `Effectif invalide pour ${UNITS[u].name}.`);
    if (n > 0) { sent[u] = n; total += n; }
  }
  assert(total > 0, 'Envoyez au moins une unité.');
  return sent;
}

/** Butin de victoire selon le niveau. */
function lootFor(level, kind) {
  const m = Math.pow(level, 1.5);
  if (kind === 'camp') return { wood: Math.round(120 * m), stone: Math.round(90 * m), food: Math.round(100 * m), gold: Math.round(80 * m) };
  return { wood: 0, stone: Math.round(60 * m), food: 0, gold: Math.round(120 * m) };
}

/** Lance un combat sur la carte et applique les conséquences communes. */
function fight(state, sent, enemyArmy, title, ctx) {
  const result = simulateBattle(playerSide(sent, state.unitLevels), enemySide(enemyArmy));
  applyLosses(state.army, result.attacker.losses);
  bump(state, result.winner === 'attacker' ? 'battlesWon' : 'battlesLost');
  return result;
}

/**
 * Action sur une case explorée.
 * actions : collect | attack | ally | annex | search
 */
export function mapAction(state, x, y, action, armyRequest, now, ctx) {
  const map = state.map;
  assert(Number.isInteger(x) && Number.isInteger(y) && inBounds(x, y), 'Case hors de la carte.');
  assert(map.explored[idx(x, y)], 'Explorez d’abord cette case.');
  const tile = map.tiles[idx(x, y)];

  // --- Gisement ---------------------------------------------------------
  if (action === 'collect') {
    assert(tile.t === 'resource', 'Rien à collecter ici.');
    assert(resourceReady(tile, now), 'Le gisement se régénère encore.');
    state.resources[tile.res] += tile.amt;
    tile.at = now;
    bump(state, 'resourcesCollected');
    return { message: `+${tile.amt} ${RESOURCE_INFO[tile.res].name.toLowerCase()} collectés.` };
  }

  // --- Camp ennemi -----------------------------------------------------
  if (action === 'attack') {
    assert(tile.t === 'camp' && !tile.done, 'Aucun camp à attaquer ici.');
    const sent = takeArmy(state, armyRequest);
    const result = fight(state, sent, tile.army, `Camp niveau ${tile.lvl}`, ctx);
    if (result.winner === 'attacker') {
      const loot = lootFor(tile.lvl, 'camp');
      grant(state, loot);
      result.loot = loot;
      tile.done = true;
      delete tile.army;
      bump(state, 'campsDestroyed');
      ctx.notify('battle', '🏆 Victoire !', `Le camp niveau ${tile.lvl} est détruit. Butin : ${rewardText(loot)}.`);
    } else {
      tile.army = result.defender.remaining; // le camp reste affaibli
      for (const k of Object.keys(tile.army)) if (!tile.army[k]) delete tile.army[k];
      ctx.notify('danger', '💀 Défaite', `Vos troupes ont reculé devant le camp niveau ${tile.lvl}. L’ennemi a toutefois subi des pertes.`);
    }
    ctx.report('battle', `${result.winner === 'attacker' ? 'Victoire' : 'Défaite'} — camp ennemi niv. ${tile.lvl}`, { ...result, perspective: 'attacker', location: { x, y } });
    return { battle: result };
  }

  // --- Village neutre : alliance pacifique --------------------------------
  if (action === 'ally') {
    assert(tile.t === 'village' && !tile.done, 'Aucun village à rallier ici.');
    pay(state, { gold: 150 * tile.lvl, food: 100 * tile.lvl });
    tile.done = 'allied';
    state.bonuses.gold += 0.06 * tile.lvl;
    state.bonuses.pop += 5 * tile.lvl;
    bump(state, 'villages');
    ctx.notify('success', '🤝 Alliance scellée', `Le village vous rejoint : +${6 * tile.lvl} % d’or et +${5 * tile.lvl} population max.`);
    return { message: 'Alliance conclue.' };
  }

  // --- Village neutre : annexion par la force -----------------------------
  if (action === 'annex') {
    assert(tile.t === 'village' && !tile.done, 'Aucun village à annexer ici.');
    const sent = takeArmy(state, armyRequest);
    const result = fight(state, sent, villageArmy(tile.lvl), 'Village', ctx);
    if (result.winner === 'attacker') {
      tile.done = 'annexed';
      state.bonuses.prod += 0.04 * tile.lvl;
      const loot = { gold: 100 * tile.lvl, food: 150 * tile.lvl };
      grant(state, loot);
      result.loot = loot;
      bump(state, 'villages');
      ctx.notify('battle', '🏳️ Village annexé', `+${4 * tile.lvl} % de production de bois, pierre et nourriture. Butin : ${rewardText(loot)}.`);
    } else {
      ctx.notify('danger', '💀 Annexion ratée', 'La milice villageoise a repoussé vos troupes.');
    }
    ctx.report('battle', `${result.winner === 'attacker' ? 'Annexion' : 'Échec'} — village niv. ${tile.lvl}`, { ...result, perspective: 'attacker', location: { x, y } });
    return { battle: result };
  }

  // --- Ruines : fouille ---------------------------------------------------
  if (action === 'search') {
    assert(tile.t === 'ruins' && !tile.done, 'Ces ruines ont déjà été fouillées.');
    pay(state, { food: 30 * tile.lvl, gold: 10 * tile.lvl });
    tile.done = true;
    bump(state, 'ruinsSearched');
    const roll = Math.random();
    if (roll < 0.55) {
      const loot = lootFor(tile.lvl, 'ruins');
      grant(state, loot);
      ctx.notify('event', '💰 Trésor !', `Vous trouvez un coffre oublié : ${rewardText(loot)}.`);
      return { message: `Trésor découvert : ${rewardText(loot)}.`, loot };
    }
    if (roll < 0.85) {
      const wraiths = { wraith: 4 * tile.lvl };
      const army = Object.fromEntries(UNIT_ORDER.filter((u) => state.army[u] > 0).map((u) => [u, state.army[u]]));
      if (!Object.keys(army).length) {
        ctx.notify('danger', '👻 Embuscade', 'Des spectres surgissent ! Sans escorte, vos fouilleurs s’enfuient les mains vides.');
        return { message: 'Embuscade : fuite sans butin.' };
      }
      const result = fight(state, army, wraiths, 'Ruines', ctx);
      if (result.winner === 'attacker') {
        const loot = lootFor(tile.lvl + 1, 'ruins');
        grant(state, loot);
        result.loot = loot;
        ctx.notify('battle', '👻 Spectres vaincus', `Votre escorte triomphe et rapporte : ${rewardText(loot)}.`);
      } else {
        ctx.notify('danger', '👻 Embuscade', 'Les spectres ont mis votre escorte en déroute.');
      }
      ctx.report('battle', `Embuscade dans les ruines — ${result.winner === 'attacker' ? 'victoire' : 'défaite'}`, { ...result, perspective: 'attacker', location: { x, y } });
      return { battle: result };
    }
    ctx.notify('info', '🏚️ Ruines vides', 'Les pilleurs sont passés avant vous…');
    return { message: 'Les ruines étaient vides.' };
  }

  throw new GameError('Action inconnue.');
}
