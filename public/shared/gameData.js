/**
 * ============================================================================
 *  ARDENVAL — Données de jeu partagées (serveur + navigateur)
 * ============================================================================
 *  Données STATIQUES uniquement : bâtiments, unités, héros, terrains, lieux
 *  de la carte, reliques, succès et constantes. Le contenu narratif
 *  (ennemis, boss, quêtes, événements) est dans ./content/.
 *
 *  Durées en secondes, productions PAR MINUTE.
 * ============================================================================
 */
export { ENEMIES, BOSSES } from './content/enemies.js';
export { MAIN_QUESTS, SIDE_QUESTS, DAILY_QUEST_POOL } from './content/quests.js';
export { RANDOM_EVENTS } from './content/events.js';

/** Ressources du royaume. */
export const RESOURCES = ['wood', 'stone', 'food', 'gold'];

export const RESOURCE_INFO = {
  wood:  { name: 'Bois',       icon: '🪵', color: '#b5793c' },
  stone: { name: 'Pierre',     icon: '🪨', color: '#9aa3ad' },
  food:  { name: 'Nourriture', icon: '🌾', color: '#d9b44a' },
  gold:  { name: 'Or',         icon: '🪙', color: '#f2c94c' },
};

/** Prix de référence au marché, en or pour 100 unités (l'or n'a pas de prix). */
export const MARKET_BASE = { wood: 30, stone: 38, food: 24 };
/** Valeur relative (caravanes vers les royaumes alliés). */
export const RESOURCE_VALUE = { wood: 1, stone: 1.25, food: 0.8, gold: 3.3 };

/* -------------------------------------------------------------------------- */
/*  Bâtiments (20 niveaux)                                                     */
/* -------------------------------------------------------------------------- */
export const BUILDINGS = {
  townhall: {
    name: 'Hôtel de ville', icon: '🏰', maxLevel: 20,
    desc: 'Cœur du royaume : population, entrepôts et impôt. Son niveau maximal dépend du niveau du royaume ; les autres bâtiments ne peuvent le dépasser que d’un niveau.',
    baseCost: { wood: 150, stone: 120, food: 0, gold: 60 }, costFactor: 1.5, baseTime: 25, timeFactor: 1.27,
  },
  sawmill: {
    name: 'Scierie', icon: '🪚', maxLevel: 20, produces: 'wood', baseRate: 12,
    desc: 'Les bûcherons abattent les chênes des forêts voisines. Produit du bois.',
    baseCost: { wood: 40, stone: 30, food: 20, gold: 10 }, costFactor: 1.42, baseTime: 10, timeFactor: 1.26,
  },
  quarry: {
    name: 'Carrière', icon: '⛏️', maxLevel: 20, produces: 'stone', baseRate: 9,
    desc: 'Taille de blocs de pierre dans les collines. Produit de la pierre.',
    baseCost: { wood: 60, stone: 20, food: 25, gold: 15 }, costFactor: 1.42, baseTime: 12, timeFactor: 1.26,
  },
  farm: {
    name: 'Ferme', icon: '🌾', maxLevel: 20, produces: 'food', baseRate: 15,
    desc: 'Champs de blé et pâturages. Produit de la nourriture et loge des familles (+5 population par niveau).',
    baseCost: { wood: 45, stone: 25, food: 0, gold: 10 }, costFactor: 1.41, baseTime: 10, timeFactor: 1.25,
  },
  barracks: {
    name: 'Caserne', icon: '⚔️', maxLevel: 20,
    desc: 'Entraîne les soldats : Paysans (niv. 1), Archers (niv. 2), Guerriers (niv. 3), Cavaliers (niv. 5). Son niveau limite la forge.',
    baseCost: { wood: 120, stone: 90, food: 50, gold: 40 }, costFactor: 1.46, baseTime: 20, timeFactor: 1.27,
  },
  market: {
    name: 'Marché', icon: '⚖️', maxLevel: 20, produces: 'gold', baseRate: 4,
    desc: 'Les marchands paient patente : produit de l’or. Permet d’acheter et de vendre ; chaque niveau réduit la commission.',
    baseCost: { wood: 100, stone: 80, food: 40, gold: 0 }, costFactor: 1.46, baseTime: 18, timeFactor: 1.27,
  },
  wall: {
    name: 'Mur d’enceinte', icon: '🧱', maxLevel: 20,
    desc: 'Fortifications. Chaque niveau donne +8 % de défense et de vie à vos troupes quand vous êtes attaqué.',
    baseCost: { wood: 60, stone: 150, food: 0, gold: 30 }, costFactor: 1.46, baseTime: 18, timeFactor: 1.27,
  },
};
export const BUILDING_ORDER = ['townhall', 'sawmill', 'quarry', 'farm', 'barracks', 'market', 'wall'];

/* -------------------------------------------------------------------------- */
/*  Armée                                                                      */
/* -------------------------------------------------------------------------- */
/**
 * Classes et triangle tactique :
 *   cavalerie ▶ archers (×1,5) · archers ▶ infanterie (×1,25) · infanterie ▶ cavalerie (×1,35)
 */
export const UNIT_CLASSES = {
  infantry: { name: 'Infanterie', icon: '🛡️' },
  ranged:   { name: 'Tireurs',    icon: '🏹' },
  cavalry:  { name: 'Cavalerie',  icon: '🐎' },
  hero:     { name: 'Héros',      icon: '⭐' },
  beast:    { name: 'Bête',       icon: '🐾' },
  undead:   { name: 'Mort-vivant', icon: '💀' },
  boss:     { name: 'Boss',       icon: '👑' },
};
export const COUNTERS = { cavalry: { ranged: 1.5 }, ranged: { infantry: 1.25, beast: 1.15 }, infantry: { cavalry: 1.35 }, hero: { boss: 1.25 } };

export const UNITS = {
  peasant: {
    name: 'Paysan', icon: '🧑‍🌾', cls: 'infantry', atk: 3, def: 2, hp: 10, upkeep: 0.1, barracks: 1,
    cost: { wood: 0, stone: 0, food: 20, gold: 5 }, desc: 'Fourche et courage. Peu coûteux, utile en masse pour encaisser.',
  },
  archer: {
    name: 'Archer', icon: '🏹', cls: 'ranged', atk: 7, def: 3, hp: 8, upkeep: 0.15, barracks: 2,
    cost: { wood: 30, stone: 0, food: 20, gold: 15 }, desc: 'Tire une volée avant la mêlée. Efficace contre l’infanterie, vulnérable à la cavalerie.',
  },
  swordsman: {
    name: 'Guerrier', icon: '🗡️', cls: 'infantry', atk: 9, def: 8, hp: 18, upkeep: 0.2, barracks: 3,
    cost: { wood: 10, stone: 20, food: 30, gold: 30 }, desc: 'Infanterie lourde à lance et épée. Brise les charges de cavalerie.',
  },
  knight: {
    name: 'Cavalier', icon: '🐎', cls: 'cavalry', atk: 18, def: 14, hp: 34, upkeep: 0.4, barracks: 5,
    cost: { wood: 0, stone: 30, food: 60, gold: 90 }, desc: 'Charge dévastatrice au premier assaut. Écrase les archers.',
  },
};
export const UNIT_ORDER = ['peasant', 'archer', 'swordsman', 'knight'];

/** Forge : +8 % atk/déf/pv par niveau, jusqu'au niveau 20 (limité par la caserne). */
export const UNIT_UPGRADE = {
  maxLevel: 20, bonusPerLevel: 0.08,
  baseCost: { wood: 60, stone: 60, food: 0, gold: 80 }, costFactor: 1.45,
};

/** Le héros : un champion unique dont la force suit le niveau du royaume. */
export const HERO = {
  icon: '🦸', cls: 'hero', defaultName: 'Ser Aldwin',
  base: { atk: 12, def: 9, hp: 70 }, perLevel: { atk: 3, def: 2.5, hp: 20 },
  /** Aura de commandement : bonus d'attaque de toute l'armée selon le niveau. */
  auras: [{ level: 1, atk: 0.05 }, { level: 10, atk: 0.10 }, { level: 20, atk: 0.15 }, { level: 30, atk: 0.20 }, { level: 40, atk: 0.25 }, { level: 50, atk: 0.30 }],
  woundSeconds: 180,
};

/* -------------------------------------------------------------------------- */
/*  Carte du monde                                                             */
/* -------------------------------------------------------------------------- */
/** Terrains (code 1 lettre utilisé pour transmettre la carte). */
export const TERRAINS = {
  p: { name: 'Plaine',    color: '#7c9a4a', explore: 1.0, flavor: 'Des prairies ondulantes où paissent des chevaux sauvages.' },
  f: { name: 'Forêt',     color: '#3f6b3a', explore: 1.2, flavor: 'Une forêt dense de chênes et de pins.' },
  h: { name: 'Collines',  color: '#8d7b52', explore: 1.3, flavor: 'Des collines rocailleuses balayées par le vent.' },
  m: { name: 'Montagnes', color: '#6d6f75', explore: 2.0, flavor: 'Des pics escarpés : l’exploration y coûte cher.' },
  l: { name: 'Lac',       color: '#3b6f9a', explore: 1.5, flavor: 'Un lac aux eaux sombres et paisibles.' },
  r: { name: 'Rivière',   color: '#4f8fc0', explore: 1.2, flavor: 'Une rivière vive qui serpente vers les lacs.' },
  d: { name: 'Désert',    color: '#d2b26a', explore: 1.6, flavor: 'Des dunes brûlantes : les éclaireurs y consomment plus de vivres.' },
};

/** Lieux d'intérêt de la carte. */
export const POI_TYPES = {
  castle:   { name: 'Votre château',       icon: '🏰' },
  village:  { name: 'Village neutre',      icon: '🏘️', desc: 'Ralliez-le par la diplomatie ou annexez-le par les armes.' },
  ruins:    { name: 'Ruines',              icon: '🏚️', desc: 'Des vestiges anciens : trésor ou embuscade ?' },
  mine:     { name: 'Mine',                icon: '⛏️', desc: 'Prenez-la à ses gardiens : elle produira pour vous en continu.' },
  resource: { name: 'Gisement',            icon: '💎', desc: 'Des ressources à ramasser, qui se régénèrent.' },
  dungeon:  { name: 'Donjon',              icon: '🕳️', desc: 'Trois salles de monstres à vaincre d’affilée. Butin rare.' },
  camp:     { name: 'Camp de brigands',    icon: '⛺', desc: 'Des brigands rançonnent la région.' },
  enemy:    { name: 'Château ennemi',      icon: '🏯', desc: 'Un seigneur hostile. Vaincu, il devient votre vassal et paie tribut.' },
  ally:     { name: 'Royaume allié',       icon: '🛡️', desc: 'Un royaume ami : ambassade, routes commerciales et caravanes.' },
  boss:     { name: 'Repaire de boss',     icon: '🐉', desc: 'Une créature légendaire. Extrêmement dangereuse.' },
  riddle:   { name: 'Pierre des énigmes',  icon: '❓', desc: 'Un gardien pose une question. Bonne réponse : récompense.' },
  treasure: { name: 'Trésor caché',        icon: '💰', desc: 'Un coffre enfoui.' },
};

/* -------------------------------------------------------------------------- */
/*  Reliques (récompenses uniques, bonus permanents)                           */
/* -------------------------------------------------------------------------- */
export const RELICS = {
  banner:    { name: 'Bannière d’Ardence',     icon: '🚩', desc: '+10 % d’attaque pour toute l’armée.', bonus: { atk: 0.10 } },
  shield:    { name: 'Égide du Gardien',       icon: '🛡️', desc: '+10 % de défense pour toute l’armée.', bonus: { def: 0.10 } },
  chalice:   { name: 'Calice de vie',          icon: '🏆', desc: '+12 % de points de vie pour toute l’armée.', bonus: { hp: 0.12 } },
  plough:    { name: 'Charrue d’argent',       icon: '🌱', desc: '+15 % de production de nourriture.', bonus: { food: 0.15 } },
  axe:       { name: 'Hache du bûcheron-roi',  icon: '🌲', desc: '+15 % de production de bois.', bonus: { wood: 0.15 } },
  chisel:    { name: 'Ciseau du maître-maçon', icon: '🔨', desc: '+15 % de production de pierre.', bonus: { stone: 0.15 } },
  ledger:    { name: 'Grand livre des guildes', icon: '📒', desc: '+15 % de production d’or.', bonus: { gold: 0.15 } },
  compass:   { name: 'Boussole des brumes',    icon: '🧭', desc: 'Exploration 25 % moins chère.', bonus: { explore: -0.25 } },
  scales:    { name: 'Balance d’équité',       icon: '⚖️', desc: 'Commission du marché réduite de moitié.', bonus: { market: 0.5 } },
  owl:       { name: 'Chouette de sagesse',    icon: '🦉', desc: '+50 % de récompense aux énigmes.', bonus: { riddle: 0.5 } },
  crown:     { name: 'Couronne d’Ardence',     icon: '👑', desc: '+10 % à toutes les productions et +5 % atk/déf.', bonus: { prod: 0.10, atk: 0.05, def: 0.05 } },
  horn:      { name: 'Cor des cimes',          icon: '📯', desc: '+30 population maximale.', bonus: { pop: 30 } },
  dragonscale: { name: 'Écaille de dragon',    icon: '🐲', desc: '+15 % de défense et +10 % de vie.', bonus: { def: 0.15, hp: 0.10 } },
};

/* -------------------------------------------------------------------------- */
/*  Succès                                                                     */
/* -------------------------------------------------------------------------- */
export const ACHIEVEMENTS = [
  { id: 'a_build10',   title: 'Bâtisseur',            desc: 'Terminer 10 améliorations.',      icon: '🔨', stat: 'upgradesDone',       value: 10,  reward: { gold: 150 } },
  { id: 'a_build60',   title: 'Grand architecte',     desc: 'Terminer 60 améliorations.',      icon: '📐', stat: 'upgradesDone',       value: 60,  reward: { gold: 1500 } },
  { id: 'a_explore10', title: 'Explorateur',          desc: 'Explorer 10 cases.',              icon: '🧭', stat: 'tilesExplored',      value: 10,  reward: { food: 200 } },
  { id: 'a_explore200', title: 'Cartographe',         desc: 'Explorer 200 cases.',             icon: '🗺️', stat: 'tilesExplored',      value: 200, reward: { gold: 2000 } },
  { id: 'a_win1',      title: 'Baptême du feu',       desc: 'Remporter une bataille.',         icon: '⚔️', stat: 'battlesWon',         value: 1,   reward: { gold: 100 } },
  { id: 'a_win25',     title: 'Conquérant',           desc: 'Remporter 25 batailles.',         icon: '👑', stat: 'battlesWon',         value: 25,  reward: { gold: 1500 } },
  { id: 'a_camps5',    title: 'Fléau des brigands',   desc: 'Détruire 5 camps de brigands.',   icon: '🔥', stat: 'campsDestroyed',     value: 5,   reward: { gold: 500 } },
  { id: 'a_village3',  title: 'Diplomate',            desc: 'Rallier ou annexer 3 villages.',  icon: '🤝', stat: 'villages',           value: 3,   reward: { gold: 400 } },
  { id: 'a_trade10',   title: 'Négociant',            desc: 'Réaliser 10 transactions.',       icon: '⚖️', stat: 'trades',             value: 10,  reward: { gold: 300 } },
  { id: 'a_raid3',     title: 'Rempart inébranlable', desc: 'Repousser 3 raids.',              icon: '🛡️', stat: 'raidsRepelled',      value: 3,   reward: { stone: 600 } },
  { id: 'a_ruins5',    title: 'Pilleur de ruines',    desc: 'Fouiller 5 ruines.',              icon: '🏚️', stat: 'ruinsSearched',      value: 5,   reward: { gold: 300 } },
  { id: 'a_army100',   title: 'Grande armée',         desc: 'Recruter 100 soldats au total.',  icon: '🎖️', stat: 'unitsRecruited',     value: 100, reward: { food: 800 } },
  { id: 'a_knight',    title: 'Adoubement',           desc: 'Recruter votre premier cavalier.', icon: '🐎', stat: 'knightsRecruited',  value: 1,   reward: { gold: 200 } },
  { id: 'a_collect10', title: 'Prospecteur',          desc: 'Collecter 10 gisements.',         icon: '💎', stat: 'resourcesCollected', value: 10,  reward: { stone: 300 } },
  { id: 'a_riddle10',  title: 'Érudit',               desc: 'Résoudre 10 énigmes.',            icon: '📚', stat: 'riddlesSolved',      value: 10,  reward: { gold: 600 } },
  { id: 'a_boss1',     title: 'Tueur de légendes',    desc: 'Vaincre un boss.',                icon: '🐉', stat: 'bossesKilled',       value: 1,   reward: { gold: 1000 } },
  { id: 'a_boss5',     title: 'Fléau des monstres',   desc: 'Vaincre 5 boss.',                 icon: '☠️', stat: 'bossesKilled',       value: 5,   reward: { gold: 5000 } },
  { id: 'a_dungeon3',  title: 'Plongeur des abîmes',  desc: 'Nettoyer 3 donjons.',             icon: '🕳️', stat: 'dungeonsCleared',    value: 3,   reward: { gold: 1500 } },
  { id: 'a_castle1',   title: 'Suzerain',             desc: 'Soumettre un château ennemi.',    icon: '🏯', stat: 'castlesConquered',   value: 1,   reward: { gold: 2000 } },
  { id: 'a_mine3',     title: 'Baron des mines',      desc: 'Posséder 3 mines.',               icon: '⛏️', stat: 'minesTaken',         value: 3,   reward: { stone: 1500 } },
  { id: 'a_lvl25',     title: 'Seigneur reconnu',     desc: 'Atteindre le niveau 25.',         icon: '🎖️', stat: 'level',              value: 25,  reward: { gold: 5000 } },
  { id: 'a_lvl50',     title: 'Souverain légendaire', desc: 'Atteindre le niveau 50.',         icon: '🌟', stat: 'level',              value: 50,  reward: { gold: 50000 } },
];

/* -------------------------------------------------------------------------- */
/*  Constantes générales                                                       */
/* -------------------------------------------------------------------------- */
export const GAME = {
  version: 2,
  mapSize: 41,                 // carte 41 × 41, château au centre
  maxLevel: 50,                // niveau maximal du royaume
  maxOfflineSeconds: 8 * 3600, // production hors-ligne plafonnée à 8 h
  eventMeanSeconds: 210,       // un événement aléatoire toutes les ~3,5 min
  raidWarningSeconds: 120,     // délai entre l'alerte et l'arrivée d'un raid
  raidGraceSeconds: 600,       // pas de raid pendant les 10 premières minutes
  villagerGrowthSeconds: 30,   // +1 habitant toutes les 30 s si nourriture positive
  villagerCost: { food: 15, gold: 0 },
  resourceRespawnSeconds: 600, // un gisement se régénère en 10 min
  startResources: { wood: 300, stone: 200, food: 300, gold: 150 },
  startBuildings: { townhall: 1, sawmill: 1, quarry: 0, farm: 1, barracks: 0, market: 0, wall: 0 },
  startVillagers: 8,
};
