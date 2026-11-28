/**
 * ============================================================================
 *  ARDENVAL — Règles et formules partagées (serveur + navigateur)
 * ============================================================================
 *  Fonctions PURES : coûts, durées, productions, bonus, progression 1→50,
 *  puissance militaire et difficulté de la carte. Le serveur reste
 *  l'autorité ; le navigateur s'en sert pour l'affichage.
 * ============================================================================
 */
import {
  RESOURCES, BUILDINGS, UNITS, UNIT_UPGRADE, HERO, RELICS, GAME, TERRAINS, ENEMIES,
} from './gameData.js';

/* -------------------------------------------------------------------------- */
/*  Outils                                                                     */
/* -------------------------------------------------------------------------- */
export function scaleCost(base, factor) {
  const out = {};
  for (const r of RESOURCES) out[r] = Math.round((base[r] || 0) * factor);
  return out;
}
export function canAfford(resources, cost) {
  return RESOURCES.every((r) => (resources[r] || 0) >= (cost[r] || 0));
}
export function formatDuration(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (m) return `${m} min ${String(s).padStart(2, '0')} s`;
  return `${s} s`;
}

/* -------------------------------------------------------------------------- */
/*  Progression du royaume (niveaux 1 → 50)                                    */
/* -------------------------------------------------------------------------- */
/** XP nécessaire pour passer du niveau L au niveau L+1. */
export const xpToNext = (level) => Math.round(60 * Math.pow(level, 1.3));
/** XP cumulée pour atteindre le niveau L. */
export function xpForLevel(level) {
  let t = 0;
  for (let l = 1; l < level; l++) t += xpToNext(l);
  return t;
}
/** Niveau maximal de l'Hôtel de ville selon le niveau du royaume. */
export const maxTownhall = (level) => Math.min(BUILDINGS.townhall.maxLevel, 2 + Math.floor(level * 0.4));

/**
 * Puissance militaire « attendue » d'un joueur de niveau L qui progresse
 * normalement : référence de l'équilibrage des ennemis.
 */
export const expectedPower = (level) => Math.round(17 * Math.pow(level, 1.7));

/** Table de progression (affichée dans le jeu et utilisée pour l'équilibrage). */
export function progressionTable() {
  return Array.from({ length: GAME.maxLevel }, (_, i) => {
    const L = i + 1;
    return { level: L, xpToNext: L < GAME.maxLevel ? xpToNext(L) : 0, totalXp: xpForLevel(L), maxTownhall: maxTownhall(L), expectedPower: expectedPower(L) };
  });
}

/* -------------------------------------------------------------------------- */
/*  Bonus cumulés (reliques, festivals, villages, catastrophes)                */
/* -------------------------------------------------------------------------- */
/**
 * Additionne tous les modificateurs actifs.
 * Clés : prod, wood, stone, food, gold, atk, def, hp, pop, explore, market, riddle
 */
export function bonuses(state, now = Date.now()) {
  const b = { prod: 0, wood: 0, stone: 0, food: 0, gold: 0, atk: 0, def: 0, hp: 0, pop: 0, explore: 0, market: 0, riddle: 0 };
  const add = (mods) => { for (const [k, v] of Object.entries(mods || {})) b[k] = (b[k] || 0) + v; };
  for (const id of state.relics || []) add(RELICS[id]?.bonus);
  for (const buff of state.buffs || []) if (buff.until > now) add(buff.mods);
  const v = state.bonuses || {};
  add({ prod: v.prod || 0, gold: v.gold || 0, pop: v.pop || 0 });
  return b;
}

/* -------------------------------------------------------------------------- */
/*  Bâtiments                                                                  */
/* -------------------------------------------------------------------------- */
export function buildingCost(id, level) {
  const b = BUILDINGS[id];
  return scaleCost(b.baseCost, Math.pow(b.costFactor, level - 1));
}
export function buildingTime(id, level) {
  const b = BUILDINGS[id];
  return Math.round(b.baseTime * Math.pow(b.timeFactor, level - 1));
}
export function buildingRate(id, level) {
  const b = BUILDINGS[id];
  if (!b.produces || level <= 0) return 0;
  return b.baseRate * level * Math.pow(1.12, level - 1);
}
/** Niveau maximum autorisé pour un bâtiment. */
export function maxAllowedLevel(state, id) {
  if (id === 'townhall') return maxTownhall(state.level || 1);
  return Math.min(BUILDINGS[id].maxLevel, (state.buildings.townhall || 1) + 1);
}
export function storageCap(state) {
  return Math.round(1200 * Math.pow(1.5, (state.buildings.townhall || 1) - 1));
}
export function popCap(state, now) {
  const b = state.buildings;
  return 20 + 15 * (b.townhall || 0) + 5 * (b.farm || 0) + Math.round(bonuses(state, now).pop);
}
export const armyCount = (army) => Object.values(army || {}).reduce((s, n) => s + n, 0);
export const population = (state) => Math.floor(state.villagers) + armyCount(state.army);
export const buildSlots = (state) => ((state.buildings.townhall || 1) >= 5 ? 2 : 1);
export const wallBonus = (state) => 0.08 * (state.buildings.wall || 0);

/** Commission du marché (part perdue à l'achat et à la vente). */
export function marketFee(state, now) {
  const lvl = state.buildings.market || 0;
  const base = Math.max(0.04, 0.2 - 0.008 * lvl);
  return base * (1 - Math.min(0.9, bonuses(state, now).market));
}

/**
 * Productions nettes par minute, détaillées.
 * Revenus fixes (mines, vassaux, routes commerciales) : state.income.
 */
export function productionRates(state, now = Date.now()) {
  const b = state.buildings;
  const bo = bonuses(state, now);
  const inc = state.income || {};
  const villagers = Math.floor(state.villagers);
  const mult = (r) => Math.max(0, 1 + bo.prod + (bo[r] || 0));

  const wood = buildingRate('sawmill', b.sawmill) * mult('wood') + (inc.wood || 0);
  const stone = buildingRate('quarry', b.quarry) * mult('stone') + (inc.stone || 0);
  const foodProd = buildingRate('farm', b.farm) * mult('food') + (inc.food || 0);
  const tax = (2 * (b.townhall || 0) + villagers * 0.15) * mult('gold');
  const trade = buildingRate('market', b.market) * mult('gold') + (inc.gold || 0);
  const villagerFood = villagers * 0.1;
  let upkeep = 0;
  for (const [u, n] of Object.entries(state.army || {})) upkeep += (UNITS[u]?.upkeep || 0) * n;

  return {
    wood, stone, food: foodProd - villagerFood - upkeep, gold: tax + trade,
    detail: { foodProd, villagerFood, upkeep, tax, trade, income: inc },
  };
}

/* -------------------------------------------------------------------------- */
/*  Armée et héros                                                             */
/* -------------------------------------------------------------------------- */
export function unitStats(unitId, upgradeLevel = 0, bo = null) {
  const u = UNITS[unitId];
  const m = 1 + UNIT_UPGRADE.bonusPerLevel * upgradeLevel;
  return {
    atk: u.atk * m * (1 + (bo?.atk || 0)), def: u.def * m * (1 + (bo?.def || 0)),
    hp: u.hp * m * (1 + (bo?.hp || 0)), cls: u.cls,
  };
}
export function unitUpgradeCost(level) {
  return scaleCost(UNIT_UPGRADE.baseCost, Math.pow(UNIT_UPGRADE.costFactor, level - 1));
}
/** Statistiques du héros au niveau du royaume. */
export function heroStats(level, bo = null) {
  return {
    atk: (HERO.base.atk + HERO.perLevel.atk * (level - 1)) * (1 + (bo?.atk || 0)),
    def: (HERO.base.def + HERO.perLevel.def * (level - 1)) * (1 + (bo?.def || 0)),
    hp: (HERO.base.hp + HERO.perLevel.hp * (level - 1)) * (1 + (bo?.hp || 0)),
    cls: 'hero',
  };
}
/** Aura du héros : bonus d'attaque de l'armée. */
export function heroAura(level) {
  let a = 0;
  for (const x of HERO.auras) if (level >= x.level) a = x.atk;
  return a;
}
/**
 * Puissance d'une pile : effectif × √(attaque × vie effective), où la vie
 * effective tient compte de la défense (× (1 + déf/10), comme en combat).
 * Avec cette mesure, deux armées de même puissance s'équilibrent (loi de
 * Lanchester) : un rapport de forces de 1,8 coûte ~15 % de pertes au vainqueur.
 */
export function stackPower(stats, count) {
  return count * Math.sqrt(stats.atk * stats.hp * (1 + stats.def / 10));
}
/** Puissance militaire totale (héros et bonus compris). */
export function armyPower(state, now) {
  const bo = bonuses(state, now);
  let p = 0;
  for (const [u, n] of Object.entries(state.army || {})) {
    if (n) p += stackPower(unitStats(u, state.unitLevels?.[u] || 0, bo), n);
  }
  p *= 1 + heroAura(state.level || 1);
  p += stackPower(heroStats(state.level || 1, bo), 1);
  return Math.round(p);
}
/** Puissance d'une armée ennemie { brigand: 10, ... }. */
export function enemyPower(army) {
  let p = 0;
  for (const [u, n] of Object.entries(army || {})) {
    const s = ENEMIES[u];
    if (s) p += stackPower(s, n);
  }
  return Math.round(p);
}

/* -------------------------------------------------------------------------- */
/*  Carte                                                                      */
/* -------------------------------------------------------------------------- */
export const mapCenter = () => Math.floor(GAME.mapSize / 2);
export function distanceFromCastle(x, y) {
  const c = mapCenter();
  return Math.max(Math.abs(x - c), Math.abs(y - c));
}
/** Niveau de danger d'une case (1 au centre → 50 aux confins). */
export function tileLevel(x, y) {
  const d = distanceFromCastle(x, y);
  return Math.max(1, Math.min(GAME.maxLevel, Math.round(1 + (d - 1) * 2.5)));
}
/** Coût d'exploration selon la distance et le terrain. */
export function exploreCost(x, y, terrain, state, now) {
  const d = distanceFromCastle(x, y);
  const m = (TERRAINS[terrain]?.explore || 1) * Math.max(0.2, 1 + (state ? bonuses(state, now).explore : 0));
  return { wood: 0, stone: 0, food: Math.round((12 + 6 * d) * m), gold: Math.round(3 * d * m) };
}

/* -------------------------------------------------------------------------- */
/*  Score                                                                      */
/* -------------------------------------------------------------------------- */
export function computeScore(state) {
  const levels = Object.values(state.buildings).reduce((s, l) => s + l, 0);
  const st = state.stats || {};
  return Math.round(
    (state.level || 1) * 400 + levels * 100 + armyPower(state) * 0.3 +
    (st.battlesWon || 0) * 60 + (st.tilesExplored || 0) * 10 + (st.bossesKilled || 0) * 1500 +
    (state.achievements?.length || 0) * 250 + (state.relics?.length || 0) * 800 + Math.floor(state.villagers) * 5,
  );
}
