/**
 * ============================================================================
 *  ARDENVAL — Règles et formules partagées (serveur + navigateur)
 * ============================================================================
 *  Fonctions PURES : coûts, durées, productions, bonus, progression 1→50,
 *  puissance militaire et difficulté de la carte. Le serveur reste
 *  l'autorité ; le navigateur s'en sert pour l'affichage.
 * ============================================================================
 */
import { reputationTier, SPECIAL_BUILDINGS } from './content/kingdomEvents.js';
import {
  RESOURCES, BUILDINGS, UNITS, UNIT_UPGRADE, HERO, RELICS, GAME, TERRAINS, ENEMIES, RESEARCH,
  TALENTS, HERO_CLASSES, SKILLS, ARTEFACTS, SEASONS, WORLD_EVENTS,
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
/** XP nécessaire au héros pour passer du niveau L à L+1. */
export const heroXpToNext = (level) => Math.round(80 * Math.pow(level, 1.35));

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
/* ------------------------------ Saisons ----------------------------------- */
/** Saison réelle (hémisphère nord) : printemps mars-mai, été juin-août… */
export function seasonOf(now = Date.now()) {
  const m = new Date(now).getUTCMonth();
  return m >= 2 && m <= 4 ? 'spring' : m >= 5 && m <= 7 ? 'summer' : m >= 8 && m <= 10 ? 'autumn' : 'winter';
}
/** Événement mondial de la semaine (identique pour tous les joueurs). */
export function worldEventOf(now = Date.now()) {
  const week = Math.floor((now / 86400000 + 3) / 7); // semaines depuis le 1er janvier 1970 (lundi)
  const ev = WORLD_EVENTS[week % WORLD_EVENTS.length];
  const endsAt = ((week + 1) * 7 - 3) * 86400000;
  return { ...ev, endsAt };
}

/** Rang d'un talent du héros actif. */
const talentRank = (hero, id) => hero?.talents?.[id] || 0;

/**
 * Additionne tous les modificateurs actifs : reliques, bonus temporaires,
 * villages, recherche, talents et équipement du héros actif, artefacts,
 * saison, événement mondial, alliance et territoires (state.allianceBonus).
 */
export function bonuses(state, now = Date.now()) {
  const b = {
    prod: 0, wood: 0, stone: 0, food: 0, iron: 0, gold: 0, crystal: 0, atk: 0, def: 0, hp: 0, pop: 0, explore: 0, market: 0, riddle: 0,
    storage: 0, buildTime: 0, researchTime: 0, recruitCost: 0, upkeep: 0, heroXp: 0, loot: 0, siege: 0, wallDef: 0, marchSpeed: 0,
    heroAtk: 0, heroDef: 0, heroHp: 0, secrets: 0,
  };
  const add = (mods, k = 1) => { for (const [key, v] of Object.entries(mods || {})) b[key] = (b[key] || 0) + v * k; };
  for (const id of state.relics || []) add(RELICS[id]?.bonus);
  for (const buff of state.buffs || []) if (buff.until > now) add(buff.mods);
  const v = state.bonuses || {};
  add({ prod: v.prod || 0, gold: v.gold || 0, pop: v.pop || 0 });
  for (const [id, lvl] of Object.entries(state.research || {})) if (RESEARCH[id] && lvl > 0) add(RESEARCH[id].mods, lvl);
  const hero = state.hero;
  if (hero) {
    for (const id of Object.keys(hero.talents || {})) if (TALENTS[id]) add(TALENTS[id].mods, talentRank(hero, id));
    for (const item of Object.values(hero.equip || {})) {
      if (!item) continue;
      add(item.mods);
      if (item.artefact && ARTEFACTS[item.artefact]) add(ARTEFACTS[item.artefact].mods);
    }
  }
  add(SEASONS[seasonOf(now)].mods);
  add(worldEventOf(now).mods);
  add(state.allianceBonus);
  // Réputation royale et bâtiments spéciaux (événements du royaume)
  if (state.royal) {
    add(reputationTier(state.royal.rep || 0).mods);
    for (const id of state.royal.buildings || []) add(SPECIAL_BUILDINGS[id]?.mods);
  }
  return b;
}

/* -------------------------------------------------------------------------- */
/*  Bâtiments                                                                  */
/* -------------------------------------------------------------------------- */
export function buildingCost(id, level) {
  const b = BUILDINGS[id];
  return scaleCost(b.baseCost, Math.pow(b.costFactor, level - 1));
}
export function buildingTime(id, level, state = null, now = Date.now()) {
  const b = BUILDINGS[id];
  const mult = state ? Math.max(0.3, 1 + bonuses(state, now).buildTime) : 1;
  const t = Math.max(3, Math.round(b.baseTime * Math.pow(b.timeFactor, level - 1) * mult));
  // Début de partie rapide : les 3 premiers niveaux se construisent en quelques secondes.
  // Niveaux 1-2 : 2 s (le tutoriel ne fait pas attendre), niveau 3 : 11 s au plus.
  return level <= 2 ? Math.min(t, 2) : level <= 3 ? Math.min(t, 2 + 3 * level) : t;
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
/** Le bâtiment est-il débloqué (niveau d'Hôtel de ville requis) ? */
export function buildingUnlocked(state, id) {
  const u = BUILDINGS[id]?.unlock;
  return !u || Object.entries(u).every(([k, l]) => (state.buildings[k] || 0) >= l);
}
export function storageCap(state, now = Date.now()) {
  return Math.round(1200 * Math.pow(1.5, (state.buildings.townhall || 1) - 1) * (1 + bonuses(state, now).storage));
}
/** Le cristal, rare, a un entrepôt dix fois plus petit. */
export const crystalCap = (state, now) => Math.round(storageCap(state, now) / 10);
export function popCap(state, now) {
  const b = state.buildings;
  return 20 + 15 * (b.townhall || 0) + 5 * (b.farm || 0) + 12 * (b.houses || 0) + Math.round(bonuses(state, now).pop);
}
export const armyCount = (army) => Object.values(army || {}).reduce((s, n) => s + n, 0);
export const population = (state) => Math.floor(state.villagers) + armyCount(state.army);
export const buildSlots = (state) => ((state.buildings.townhall || 1) >= 15 ? 3 : (state.buildings.townhall || 1) >= 5 ? 2 : 1);
export const wallBonus = (state, now = Date.now()) => 0.08 * (state.buildings.wall || 0) * (1 + bonuses(state, now).wallDef);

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
  const iron = buildingRate('ironmine', b.ironmine || 0) * mult('iron') + (inc.iron || 0);
  const crystal = buildingRate('crystalmine', b.crystalmine || 0) * mult('crystal') + (inc.crystal || 0);
  const foodProd = buildingRate('farm', b.farm) * mult('food') + (inc.food || 0);
  const tax = (2 * (b.townhall || 0) + villagers * 0.15) * (1 + 0.03 * (b.houses || 0)) * mult('gold');
  const trade = buildingRate('market', b.market) * mult('gold') + (inc.gold || 0);
  const villagerFood = villagers * 0.1;
  let upkeep = 0;
  for (const [u, n] of Object.entries(state.army || {})) upkeep += (UNITS[u]?.upkeep || 0) * n;
  upkeep *= Math.max(0.3, 1 + bo.upkeep);

  return {
    wood, stone, iron, crystal, food: foodProd - villagerFood - upkeep, gold: tax + trade,
    detail: { foodProd, villagerFood, upkeep, tax, trade, income: inc },
  };
}

/* -------------------------------------------------------------------------- */
/*  Armée et héros                                                             */
/* -------------------------------------------------------------------------- */
export function unitStats(unitId, upgradeLevel = 0, bo = null) {
  const u = UNITS[unitId];
  const m = 1 + UNIT_UPGRADE.bonusPerLevel * upgradeLevel;
  const k = (stat) => 1 + (bo?.[stat] || 0) + (bo?.[`${stat}_${u.cls}`] || 0);
  return { atk: u.atk * m * k('atk'), def: u.def * m * k('def'), hp: u.hp * m * k('hp'), cls: u.cls };
}
export function unitUpgradeCost(level) {
  return scaleCost(UNIT_UPGRADE.baseCost, Math.pow(UNIT_UPGRADE.costFactor, level - 1));
}
/** Coût de recrutement d'une unité (réduit par la recherche). */
export function unitCost(unitId, bo = null) {
  const m = Math.max(0.5, 1 + (bo?.recruitCost || 0));
  const out = {};
  for (const r of RESOURCES) out[r] = Math.round((UNITS[unitId].cost[r] || 0) * m);
  return out;
}
/** L'unité est-elle disponible (bâtiment et recherche) ? Retourne un message d'erreur ou null. */
export function unitLock(state, unitId) {
  const u = UNITS[unitId];
  for (const [b, l] of Object.entries(u.req || {})) if ((state.buildings[b] || 0) < l) return `${BUILDINGS[b].name} niveau ${l} requis.`;
  if (u.research && !(state.research?.[u.research] > 0)) return `Recherche « ${RESEARCH[u.research].name} » requise.`;
  return null;
}

/** Niveau du héros (compatibilité : avant la v3, il suivait le niveau du royaume). */
export const heroLevel = (state) => state.hero?.level || state.level || 1;

/**
 * Statistiques du héros. Accepte soit un niveau (ancien appel), soit l'objet
 * héros complet (classe, talents et équipement via `bo`).
 */
export function heroStats(hero, bo = null) {
  const level = typeof hero === 'number' ? hero : (hero?.level || 1);
  const cls = typeof hero === 'object' ? HERO_CLASSES[hero.cls] : null;
  const cm = cls?.mult || { atk: 1, def: 1, hp: 1 };
  return {
    atk: (HERO.base.atk + HERO.perLevel.atk * (level - 1)) * cm.atk * (1 + (bo?.atk || 0) + (bo?.heroAtk || 0)),
    def: (HERO.base.def + HERO.perLevel.def * (level - 1)) * cm.def * (1 + (bo?.def || 0) + (bo?.heroDef || 0)),
    hp: (HERO.base.hp + HERO.perLevel.hp * (level - 1)) * cm.hp * (1 + (bo?.hp || 0) + (bo?.heroHp || 0)),
    cls: 'hero',
  };
}
/** Compétences actives du héros (capacités de combat débloquées par niveau). */
export function heroSkills(hero) {
  return (SKILLS[hero?.cls] || []).filter((s) => (hero.level || 1) >= s.level);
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
  p *= 1 + heroAura(heroLevel(state));
  p += stackPower(heroStats(state.hero?.level ? state.hero : heroLevel(state), bo), 1);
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
/* ------------------------------ Recherche --------------------------------- */
export function researchCost(id, level) {
  const t = RESEARCH[id];
  return scaleCost(t.baseCost, Math.pow(t.costFactor, level - 1));
}
export function researchTime(id, level, state = null, now = Date.now()) {
  const t = RESEARCH[id];
  const acad = state?.buildings?.academy || 0;
  const mult = Math.max(0.25, 1 - 0.03 * acad + (state ? bonuses(state, now).researchTime : 0));
  return Math.max(10, Math.round(t.time * Math.pow(1.35, level - 1) * mult));
}
/** Raison pour laquelle une recherche est impossible (ou null). */
export function researchLock(state, id) {
  const t = RESEARCH[id];
  if (!t) return 'Technologie inconnue.';
  const lvl = state.research?.[id] || 0;
  if (lvl >= t.maxLevel) return 'Niveau maximum atteint.';
  if ((state.buildings.academy || 0) < t.academy) return `Académie niveau ${t.academy} requise.`;
  for (const p of t.prereq) if (!(state.research?.[p] > 0)) return `Prérequis : ${RESEARCH[p].name}.`;
  return null;
}

export function exploreCost(x, y, terrain, state, now) {
  const d = distanceFromCastle(x, y);
  // Découverte rapide : les terres proches (distance ≤ 5) coûtent deux fois moins cher.
  const near = d <= 5 ? 0.5 : 1;
  const m = near * (TERRAINS[terrain]?.explore || 1) * Math.max(0.2, 1 + (state ? bonuses(state, now).explore : 0));
  return { wood: 0, stone: 0, food: Math.round((12 + 6 * d) * m), gold: Math.round(3 * d * m) };
}

/* -------------------------------------------------------------------------- */
/*  Score                                                                      */
/* -------------------------------------------------------------------------- */
export function computeScore(state) {
  const levels = Object.values(state.buildings).reduce((s, l) => s + l, 0);
  const research = Object.values(state.research || {}).reduce((s, l) => s + l, 0);
  const st = state.stats || {};
  return Math.round(
    (state.level || 1) * 400 + levels * 100 + research * 150 + (state.hero?.level || 0) * 120 + (st.pvpWins || 0) * 200 + armyPower(state) * 0.3 +
    (st.battlesWon || 0) * 60 + (st.tilesExplored || 0) * 10 + (st.bossesKilled || 0) * 1500 +
    (state.achievements?.length || 0) * 250 + (state.relics?.length || 0) * 800 + Math.floor(state.villagers) * 5,
  );
}
