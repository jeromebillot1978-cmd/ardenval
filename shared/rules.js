/**
 * ============================================================================
 *  ARDENVAL — Règles et formules partagées (serveur + navigateur)
 * ============================================================================
 *  Fonctions PURES (aucun effet de bord) qui calculent coûts, durées,
 *  productions, capacités et puissance militaire à partir de l'état d'un
 *  royaume. Le serveur reste l'autorité : le navigateur n'utilise ces
 *  fonctions que pour l'affichage et l'animation des compteurs.
 * ============================================================================
 */
import {
  RESOURCES, BUILDINGS, UNITS, UNIT_UPGRADE, ENEMY_UNITS, GAME,
} from './gameData.js';

/** Multiplie chaque ressource d'un objet de coût et arrondit. */
export function scaleCost(base, factor) {
  const out = {};
  for (const r of RESOURCES) out[r] = Math.round((base[r] || 0) * factor);
  return out;
}

/** Coût pour amener un bâtiment au niveau `level` (level ≥ 1). */
export function buildingCost(id, level) {
  const b = BUILDINGS[id];
  return scaleCost(b.baseCost, Math.pow(b.costFactor, level - 1));
}

/** Durée (secondes) de construction du niveau `level`. */
export function buildingTime(id, level) {
  const b = BUILDINGS[id];
  return Math.round(b.baseTime * Math.pow(b.timeFactor, level - 1));
}

/**
 * Niveau maximum autorisé pour un bâtiment : les autres bâtiments peuvent
 * dépasser l'Hôtel de ville d'un niveau au plus.
 */
export function maxAllowedLevel(state, id) {
  const max = BUILDINGS[id].maxLevel;
  return id === 'townhall' ? max : Math.min(max, (state.buildings.townhall || 1) + 1);
}

/** Production par minute d'un bâtiment producteur à un niveau donné. */
export function buildingRate(id, level) {
  const b = BUILDINGS[id];
  if (!b.produces || level <= 0) return 0;
  return b.baseRate * level * Math.pow(1.12, level - 1);
}

/** Capacité de stockage de chaque ressource (dépend de l'hôtel de ville). */
export function storageCap(state) {
  const th = state.buildings.townhall || 1;
  return Math.round(1200 * Math.pow(1.5, th - 1));
}

/** Population maximale (habitants + soldats). */
export function popCap(state) {
  const b = state.buildings;
  return 20 + 15 * (b.townhall || 0) + 5 * (b.farm || 0) + (state.bonuses?.pop || 0);
}

/** Nombre total de soldats. */
export function armyCount(army) {
  return Object.values(army || {}).reduce((s, n) => s + n, 0);
}

/** Population actuelle (habitants + soldats). */
export function population(state) {
  return Math.floor(state.villagers) + armyCount(state.army);
}

/** Nombre de constructions simultanées autorisées. */
export function buildSlots(state) {
  return (state.buildings.townhall || 1) >= 5 ? 2 : 1;
}

/** Efficacité du marché (part de la valeur conservée lors d'un échange). */
export function marketEfficiency(state) {
  const lvl = state.buildings.market || 0;
  return lvl <= 0 ? 0 : Math.min(0.95, 0.5 + 0.05 * lvl);
}

/** Défense supplémentaire apportée par le mur (ex. 0.3 = +30 %). */
export function wallBonus(state) {
  return 0.10 * (state.buildings.wall || 0);
}

/**
 * Productions nettes par minute, détaillées.
 * Retourne { wood, stone, food, gold, detail } où detail explique le calcul.
 */
export function productionRates(state) {
  const b = state.buildings;
  const bonus = 1 + (state.bonuses?.prod || 0);       // villages annexés
  const goldBonus = 1 + (state.bonuses?.gold || 0);   // villages alliés
  const villagers = Math.floor(state.villagers);

  const wood  = buildingRate('sawmill', b.sawmill) * bonus;
  const stone = buildingRate('quarry', b.quarry) * bonus;
  const foodProd = buildingRate('farm', b.farm) * bonus;

  // Impôt : l'hôtel de ville et chaque habitant rapportent de l'or.
  const tax = (2 * (b.townhall || 0) + villagers * 0.15) * goldBonus;
  const trade = buildingRate('market', b.market) * goldBonus;

  // Consommation : habitants (0,1/min) + entretien des troupes.
  const villagerFood = villagers * 0.1;
  let upkeep = 0;
  for (const [u, n] of Object.entries(state.army || {})) upkeep += (UNITS[u]?.upkeep || 0) * n;

  return {
    wood, stone,
    food: foodProd - villagerFood - upkeep,
    gold: tax + trade,
    detail: { foodProd, villagerFood, upkeep, tax, trade },
  };
}

/** Statistiques d'une unité du joueur selon son niveau d'amélioration. */
export function unitStats(unitId, upgradeLevel = 0) {
  const u = UNITS[unitId];
  const m = 1 + UNIT_UPGRADE.bonusPerLevel * upgradeLevel;
  return { atk: u.atk * m, def: u.def * m, hp: u.hp * m, ranged: u.ranged };
}

/** Coût d'amélioration d'une unité vers le niveau `level`. */
export function unitUpgradeCost(level) {
  return scaleCost(UNIT_UPGRADE.baseCost, Math.pow(UNIT_UPGRADE.costFactor, level - 1));
}

/** Puissance d'une pile d'unités (indicateur synthétique). */
export function stackPower(stats, count) {
  return count * (stats.atk + stats.def) * Math.sqrt(stats.hp / 10);
}

/** Puissance militaire totale du joueur. */
export function armyPower(state) {
  let p = 0;
  for (const [u, n] of Object.entries(state.army || {})) {
    if (!n) continue;
    p += stackPower(unitStats(u, state.unitLevels?.[u] || 0), n);
  }
  return Math.round(p);
}

/** Puissance d'une armée ennemie { brigand: 10, ... }. */
export function enemyPower(army, mult = 1) {
  let p = 0;
  for (const [u, n] of Object.entries(army)) {
    const s = ENEMY_UNITS[u];
    p += stackPower({ atk: s.atk * mult, def: s.def * mult, hp: s.hp * mult }, n);
  }
  return Math.round(p);
}

/** Score de classement. */
export function computeScore(state) {
  const levels = Object.values(state.buildings).reduce((s, l) => s + l, 0);
  const st = state.stats || {};
  return Math.round(
    levels * 100 +
    armyPower(state) * 0.5 +
    (st.battlesWon || 0) * 60 +
    (st.tilesExplored || 0) * 15 +
    (state.achievements?.length || 0) * 250 +
    Math.floor(state.villagers) * 5,
  );
}

/** Vrai si le joueur peut payer `cost`. */
export function canAfford(resources, cost) {
  return RESOURCES.every((r) => (resources[r] || 0) >= (cost[r] || 0));
}

/** Formate une durée en "1 h 02 min", "3 min 05 s", "12 s". */
export function formatDuration(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (m) return `${m} min ${String(s).padStart(2, '0')} s`;
  return `${s} s`;
}

/** Distance de Chebyshev entre une case et le château (centre). */
export function distanceFromCastle(x, y) {
  const c = Math.floor(GAME.mapSize / 2);
  return Math.max(Math.abs(x - c), Math.abs(y - c));
}

/** Coût d'exploration d'une case selon sa distance. */
export function exploreCost(x, y) {
  const d = distanceFromCastle(x, y);
  return { wood: 0, stone: 0, food: 15 + 10 * d, gold: 5 * d };
}

/** Milice défendant un village neutre (utilisé par le serveur et l'affichage). */
export function villageArmy(level) {
  return { militia: 8 * level, crossbow: 2 * level };
}
