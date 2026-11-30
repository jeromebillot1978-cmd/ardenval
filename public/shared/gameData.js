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
export { RESEARCH, RESEARCH_BRANCHES, RESEARCH_ORDER } from './content/research.js';
export { PROVINCES, WORLD_BOSSES } from './content/world.js';
export { HERO_CLASSES, TALENTS, TALENT_BRANCHES, SKILLS, ITEM_SLOTS, RARITIES, ITEM_BASES, ARTEFACTS, APPEARANCE, TAVERN_NAMES, AFFIXES, LEGENDARY_NAMES, RARITY_PREFIX } from './content/heroes.js';

/** Ressources du royaume. */
export const RESOURCES = ['wood', 'stone', 'food', 'iron', 'gold', 'crystal'];

export const RESOURCE_INFO = {
  wood:  { name: 'Bois',       icon: '🪵', color: '#b5793c' },
  stone: { name: 'Pierre',     icon: '🪨', color: '#9aa3ad' },
  food:  { name: 'Nourriture', icon: '🌾', color: '#d9b44a' },
  iron:  { name: 'Fer',        icon: '🔩', color: '#8fa3b8' },
  gold:  { name: 'Or',         icon: '🪙', color: '#f2c94c' },
  crystal: { name: 'Cristal',  icon: '💠', color: '#7fd8ff' },
};

/** Prix de référence au marché, en or pour 100 unités (l'or n'a pas de prix). */
export const MARKET_BASE = { wood: 30, stone: 38, food: 24, iron: 60, crystal: 280 };
/** Valeur relative (caravanes vers les royaumes alliés). */
export const RESOURCE_VALUE = { wood: 1, stone: 1.25, food: 0.8, iron: 2, gold: 3.3, crystal: 9 };

/* -------------------------------------------------------------------------- */
/*  Bâtiments (30 niveaux)                                                     */
/* -------------------------------------------------------------------------- */
export const BUILDINGS = {
  townhall: {
    name: 'Hôtel de ville', icon: '🏰', maxLevel: 30,
    desc: 'Cœur du royaume : population, entrepôts et impôt. Son niveau maximal dépend du niveau du royaume ; les autres bâtiments ne peuvent le dépasser que d’un niveau.',
    baseCost: { wood: 150, stone: 120, food: 0, gold: 60 }, costFactor: 1.5, baseTime: 25, timeFactor: 1.27,
  },
  sawmill: {
    name: 'Scierie', icon: '🪚', maxLevel: 30, produces: 'wood', baseRate: 12,
    desc: 'Les bûcherons abattent les chênes des forêts voisines. Produit du bois.',
    baseCost: { wood: 40, stone: 30, food: 20, gold: 10 }, costFactor: 1.42, baseTime: 10, timeFactor: 1.26,
  },
  quarry: {
    name: 'Carrière', icon: '⛏️', maxLevel: 30, produces: 'stone', baseRate: 9,
    desc: 'Taille de blocs de pierre dans les collines. Produit de la pierre.',
    baseCost: { wood: 60, stone: 20, food: 25, gold: 15 }, costFactor: 1.42, baseTime: 12, timeFactor: 1.26,
  },
  farm: {
    name: 'Ferme', icon: '🌾', maxLevel: 30, produces: 'food', baseRate: 15,
    desc: 'Champs de blé et pâturages. Produit de la nourriture et loge des familles (+5 population par niveau).',
    baseCost: { wood: 45, stone: 25, food: 0, gold: 10 }, costFactor: 1.41, baseTime: 10, timeFactor: 1.25,
  },
  barracks: {
    name: 'Caserne', icon: '⚔️', maxLevel: 30,
    desc: 'Entraîne les soldats : Paysans et Archers (1), Guerriers (2), Lanciers (3), Cavaliers (4), Paladins (12), Griffons (15). Son niveau limite l’entraînement des unités.',
    baseCost: { wood: 120, stone: 90, food: 50, gold: 40 }, costFactor: 1.46, baseTime: 20, timeFactor: 1.27,
  },
  market: {
    name: 'Marché', icon: '⚖️', maxLevel: 30, produces: 'gold', baseRate: 4,
    desc: 'Les marchands paient patente : produit de l’or. Permet d’acheter et de vendre ; chaque niveau réduit la commission.',
    baseCost: { wood: 100, stone: 80, food: 40, gold: 0 }, costFactor: 1.46, baseTime: 18, timeFactor: 1.27,
  },
  wall: {
    name: 'Mur d’enceinte', icon: '🧱', maxLevel: 30,
    desc: 'Fortifications. Chaque niveau donne +8 % de défense et de vie à vos troupes quand vous êtes attaqué.',
    baseCost: { wood: 60, stone: 150, food: 0, gold: 30 }, costFactor: 1.46, baseTime: 18, timeFactor: 1.27,
  },
  ironmine: {
    name: 'Mine de fer', icon: '🔩', maxLevel: 30, produces: 'iron', baseRate: 6, unlock: { townhall: 3 },
    desc: 'Galeries creusées dans la montagne. Produit du fer pour les armes, les lanciers et la cavalerie.',
    baseCost: { wood: 90, stone: 70, food: 40, gold: 30 }, costFactor: 1.43, baseTime: 16, timeFactor: 1.26,
  },
  crystalmine: {
    name: 'Mine de cristal', icon: '💠', maxLevel: 30, produces: 'crystal', baseRate: 1.2, unlock: { townhall: 6 },
    desc: 'Filons de cristal des brumes, ressource rare des mages, de la recherche avancée et des objets légendaires.',
    baseCost: { wood: 200, stone: 260, food: 80, iron: 80, gold: 120 }, costFactor: 1.45, baseTime: 40, timeFactor: 1.27,
  },
  houses: {
    name: 'Quartier d’habitations', icon: '🏘️', maxLevel: 30, unlock: { townhall: 2 },
    desc: 'Maisons à colombages : +12 population maximale par niveau et +3 % d’impôt par niveau.',
    baseCost: { wood: 80, stone: 40, food: 30, gold: 10 }, costFactor: 1.42, baseTime: 12, timeFactor: 1.25,
  },
  academy: {
    name: 'Académie', icon: '📜', maxLevel: 30, unlock: { townhall: 3 },
    desc: 'Les savants y mènent les recherches de l’arbre technologique. Son niveau débloque les technologies avancées et accélère les recherches (−3 %/niv.).',
    baseCost: { wood: 160, stone: 140, food: 60, gold: 90 }, costFactor: 1.46, baseTime: 30, timeFactor: 1.27,
  },
  forge: {
    name: 'Forge', icon: '⚒️', maxLevel: 30, unlock: { townhall: 4 },
    desc: 'Le forgeron fabrique et recycle l’équipement des héros. Chaque niveau améliore les chances d’objets rares.',
    baseCost: { wood: 120, stone: 160, iron: 60, gold: 80 }, costFactor: 1.46, baseTime: 26, timeFactor: 1.27,
  },
  tavern: {
    name: 'Taverne', icon: '🍺', maxLevel: 30, unlock: { townhall: 4 },
    desc: 'Les aventuriers s’y retrouvent : recrutez de nouveaux héros (1 place au niv. 1, 2 au niv. 5, 3 au niv. 10, 4 au niv. 15).',
    baseCost: { wood: 140, stone: 90, food: 120, gold: 70 }, costFactor: 1.45, baseTime: 24, timeFactor: 1.27,
  },
  magetower: {
    name: 'Tour des mages', icon: '🔮', maxLevel: 30, unlock: { townhall: 7 },
    desc: 'Forme les mages de bataille (perce-armure, foudroient l’infanterie). Son niveau limite leur entraînement.',
    baseCost: { wood: 180, stone: 300, iron: 60, gold: 160, crystal: 30 }, costFactor: 1.47, baseTime: 45, timeFactor: 1.27,
  },
  workshop: {
    name: 'Atelier de siège', icon: '🛠️', maxLevel: 30, unlock: { townhall: 6 },
    desc: 'Construit les catapultes qui ouvrent des brèches dans les remparts ennemis. Son niveau limite leur entraînement.',
    baseCost: { wood: 300, stone: 160, iron: 120, gold: 120 }, costFactor: 1.46, baseTime: 40, timeFactor: 1.27,
  },
};
export const BUILDING_ORDER = ['townhall', 'houses', 'sawmill', 'quarry', 'farm', 'ironmine', 'crystalmine', 'market', 'barracks', 'wall', 'academy', 'forge', 'tavern', 'magetower', 'workshop'];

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
  magic:    { name: 'Mages',      icon: '🔮' },
  siege:    { name: 'Siège',      icon: '🪨' },
  hero:     { name: 'Héros',      icon: '⭐' },
  beast:    { name: 'Bête',       icon: '🐾' },
  undead:   { name: 'Mort-vivant', icon: '💀' },
  boss:     { name: 'Boss',       icon: '👑' },
};
export const COUNTERS = {
  cavalry: { ranged: 1.5, magic: 1.5, siege: 1.6 },
  ranged: { infantry: 1.25, beast: 1.15 },
  infantry: { cavalry: 1.35, siege: 1.3 },
  magic: { infantry: 1.25, undead: 1.35, boss: 1.1 },
  hero: { boss: 1.25 },
};

/**
 * Unités du joueur. `req` : bâtiments requis (niveau), `research` : technologie requise,
 * `trainBy` : bâtiment dont le niveau plafonne l'entraînement (forge d'unités).
 * `abilities` : capacités de combat (voir server/services/combat.js).
 */
export const UNITS = {
  peasant: {
    name: 'Paysan', icon: '🧑‍🌾', cls: 'infantry', atk: 3, def: 2, hp: 10, upkeep: 0.1, req: { barracks: 1 }, trainBy: 'barracks',
    cost: { food: 20, gold: 5 }, desc: 'Fourche et courage. Peu coûteux, utile en masse pour encaisser.',
  },
  archer: {
    name: 'Archer', icon: '🏹', cls: 'ranged', atk: 7, def: 3, hp: 8, upkeep: 0.15, req: { barracks: 1 }, trainBy: 'barracks',
    cost: { wood: 30, food: 20, gold: 15 }, desc: 'Tire une volée avant la mêlée. Efficace contre l’infanterie, vulnérable à la cavalerie.',
  },
  swordsman: {
    name: 'Guerrier', icon: '🗡️', cls: 'infantry', atk: 9, def: 8, hp: 18, upkeep: 0.2, req: { barracks: 2 }, trainBy: 'barracks',
    cost: { wood: 10, stone: 20, food: 30, iron: 5, gold: 30 }, desc: 'Infanterie lourde à épée et bouclier. Solide face à tout.',
  },
  spearman: {
    name: 'Lancier', icon: '🔱', cls: 'infantry', atk: 8, def: 10, hp: 20, upkeep: 0.2, req: { barracks: 3 }, trainBy: 'barracks', abilities: ['lance'],
    cost: { wood: 30, food: 30, iron: 15, gold: 25 }, desc: 'Mur de piques : +60 % de dégâts contre la cavalerie (en plus du triangle).',
  },
  knight: {
    name: 'Cavalier', icon: '🐎', cls: 'cavalry', atk: 18, def: 14, hp: 34, upkeep: 0.4, req: { barracks: 4 }, trainBy: 'barracks',
    cost: { stone: 30, food: 60, iron: 25, gold: 90 }, desc: 'Charge dévastatrice au premier assaut. Écrase archers, mages et engins.',
  },
  mage: {
    name: 'Mage de bataille', icon: '🧙', cls: 'magic', atk: 22, def: 5, hp: 16, upkeep: 0.35, req: { magetower: 1 }, trainBy: 'magetower', abilities: ['pierce'],
    cost: { food: 40, gold: 70, crystal: 6 }, desc: 'Lance des éclairs dès la Volée et ignore la moitié de l’armure. Fragile au corps à corps.',
  },
  catapult: {
    name: 'Catapulte', icon: '🪨', cls: 'siege', atk: 30, def: 6, hp: 40, upkeep: 0.5, req: { workshop: 1 }, trainBy: 'workshop', abilities: ['siege'],
    cost: { wood: 160, stone: 60, iron: 40, gold: 60 }, desc: 'Engin de siège : tire pendant la Volée et ouvre des brèches (chaque catapulte réduit le rempart ennemi).',
  },
  paladin: {
    name: 'Paladin d’Ardence', icon: '⚜️', cls: 'infantry', atk: 34, def: 30, hp: 90, upkeep: 1.2, req: { barracks: 12 }, research: 'r_paladin', trainBy: 'barracks', legendary: true, abilities: ['heal', 'reflect'],
    cost: { food: 150, iron: 90, gold: 300, crystal: 25 }, desc: 'Unité légendaire. Soigne ses alliés à chaque manche et renvoie une partie des coups.',
  },
  griffin: {
    name: 'Chevaucheur de griffon', icon: '🦅', cls: 'cavalry', atk: 60, def: 20, hp: 110, upkeep: 1.6, req: { barracks: 15 }, research: 'r_griffin', trainBy: 'barracks', legendary: true, abilities: ['multi'],
    cost: { food: 260, iron: 80, gold: 480, crystal: 45 }, desc: 'Unité légendaire volante : frappe deux fois par manche.',
  },
};
export const UNIT_ORDER = ['peasant', 'archer', 'swordsman', 'spearman', 'knight', 'mage', 'catapult', 'paladin', 'griffin'];

/** Entraînement : +8 % atk/déf/pv par niveau, jusqu'au niveau 30 (limité par le bâtiment formateur). */
export const UNIT_UPGRADE = {
  maxLevel: 30, bonusPerLevel: 0.08,
  baseCost: { wood: 60, stone: 60, food: 0, gold: 80 }, costFactor: 1.45,
};

/** Le héros : champion du royaume (niveau, classe, talents et équipement : content/heroes.js). */
export const HERO = {
  icon: '🦸', cls: 'hero', defaultName: 'Ser Aldwin', maxLevel: 100,
  base: { atk: 12, def: 9, hp: 70 }, perLevel: { atk: 3, def: 2.5, hp: 20 },
  /** Aura de commandement : bonus d'attaque de toute l'armée selon le niveau du héros. */
  auras: [{ level: 1, atk: 0.05 }, { level: 10, atk: 0.10 }, { level: 20, atk: 0.15 }, { level: 30, atk: 0.20 }, { level: 40, atk: 0.25 }, { level: 50, atk: 0.30 }, { level: 70, atk: 0.35 }, { level: 90, atk: 0.40 }],
  woundSeconds: 180,
  inventorySize: 40,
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
  secret:   { name: 'Lieu étrange',        icon: '✨', desc: 'Un secret des brumes : sanctuaire, bosquet, bibliothèque ou ermite.' },
  citadel:  { name: 'Citadelle des Brumes', icon: '🌫️', desc: 'Repaire du Souverain des Brumes, boss de fin de jeu (niveau 80 requis).' },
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
  { id: 'a_lvl75',     title: 'Monarque des brumes',  desc: 'Atteindre le niveau 75.',         icon: '🌠', stat: 'level',              value: 75,  reward: { gold: 150000, crystal: 500 } },
  { id: 'a_lvl100',    title: 'Immortel',             desc: 'Atteindre le niveau 100.',        icon: '♾️', stat: 'level',              value: 100, reward: { gold: 500000, crystal: 2000 } },
  { id: 'a_research10', title: 'Savant',              desc: 'Terminer 10 recherches.',         icon: '📜', stat: 'researchDone',       value: 10,  reward: { crystal: 60 } },
  { id: 'a_research50', title: 'Grand maître du savoir', desc: 'Terminer 50 niveaux de recherche.', icon: '🎓', stat: 'researchDone',  value: 50,  reward: { crystal: 400 } },
  { id: 'a_items10',   title: 'Collectionneur',       desc: 'Obtenir 10 objets.',              icon: '🎒', stat: 'itemsFound',         value: 10,  reward: { iron: 500 } },
  { id: 'a_legend1',   title: 'Arme de légende',      desc: 'Obtenir un objet légendaire.',    icon: '🌟', stat: 'legendaryFound',     value: 1,   reward: { crystal: 150 } },
  { id: 'a_heroes3',   title: 'Compagnie d’aventuriers', desc: 'Recruter 3 héros à la taverne.', icon: '🍺', stat: 'heroesRecruited', value: 3,   reward: { gold: 3000 } },
  { id: 'a_mage50',    title: 'Cercle des arcanes',   desc: 'Recruter 50 mages.',              icon: '🧙', stat: 'magesRecruited',     value: 50,  reward: { crystal: 120 } },
  { id: 'a_legendary', title: 'Troupes d’élite',      desc: 'Recruter une unité légendaire.',  icon: '⚜️', stat: 'legendaryRecruited', value: 1,   reward: { crystal: 100 } },
  { id: 'a_siege3',    title: 'Briseur de murailles', desc: 'Réussir 3 sièges de châteaux.',   icon: '🏯', stat: 'castlesConquered',   value: 3,   reward: { iron: 2000 } },
  { id: 'a_warband10', title: 'Gardien des marches',  desc: 'Intercepter 10 bandes errantes.', icon: '🛡️', stat: 'warbandsDefeated',   value: 10,  reward: { gold: 4000 } },
  { id: 'a_pvp1',      title: 'Premier sang',         desc: 'Vaincre un autre joueur.',        icon: '🩸', stat: 'pvpWins',            value: 1,   reward: { gold: 1500 } },
  { id: 'a_pvp25',     title: 'Seigneur de guerre',   desc: 'Vaincre 25 fois d’autres joueurs.', icon: '🏴', stat: 'pvpWins',          value: 25,  reward: { crystal: 300 } },
  { id: 'a_alliance',  title: 'Frères d’armes',       desc: 'Rejoindre ou fonder une alliance.', icon: '🤝', stat: 'allianceJoined',   value: 1,   reward: { gold: 800 } },
  { id: 'a_worldboss', title: 'Fléau des titans',     desc: 'Frapper 10 fois le boss mondial.', icon: '🐲', stat: 'worldBossHits',     value: 10,  reward: { crystal: 200 } },
  { id: 'a_secrets5',  title: 'Chercheur de mystères', desc: 'Découvrir 5 lieux secrets.',     icon: '✨', stat: 'secretsFound',       value: 5,   reward: { crystal: 150 } },
  { id: 'a_rboss1',    title: 'Premier trophée',      desc: 'Vaincre un boss de région.',      icon: '👹', stat: 'regionBossesKilled', value: 1,   reward: { gold: 500, crystal: 10 } },
  { id: 'a_rboss6',    title: 'Fléau des six régions', desc: 'Vaincre les 6 boss de région.',  icon: '👑', stat: 'regionBossesUnique', value: 6,   reward: { crystal: 800 } },
  { id: 'a_landmark5', title: 'Chasseur de légendes', desc: 'Découvrir 5 lieux uniques.',      icon: '🏛️', stat: 'landmarksFound',     value: 5,   reward: { gold: 1200 } },
  { id: 'a_landmark25', title: 'Pilleur de merveilles', desc: 'Accomplir 25 lieux uniques.',   icon: '🗿', stat: 'landmarksCleared',   value: 25,  reward: { crystal: 250 } },
  { id: 'a_events10',  title: 'Homme de décision',    desc: 'Résoudre 10 événements de carte.', icon: '🎲', stat: 'mapEventsResolved', value: 10,  reward: { gold: 1500 } },
  { id: 'a_events50',  title: 'Maître du destin',     desc: 'Résoudre 50 événements de carte.', icon: '🔮', stat: 'mapEventsResolved', value: 50,  reward: { crystal: 300 } },
  { id: 'a_regions2',  title: 'Conquérant de régions', desc: 'Découvrir 2 nouvelles régions.',           icon: '🧭', stat: 'regionsDiscovered',  value: 2,   reward: { gold: 2000 } },
  { id: 'a_regionsdone', title: 'Unificateur',        desc: 'Conquérir entièrement 3 régions.', icon: '🏅', stat: 'regionsCompleted',  value: 3,   reward: { crystal: 600 } },
  { id: 'a_map25',     title: 'Arpenteur',            desc: 'Explorer 25 % de la carte.',      icon: '🗺️', stat: 'explorePct',         value: 25,  reward: { crystal: 60 } },
  { id: 'a_map100',    title: 'Le monde entier',      desc: 'Explorer 100 % de la carte.',     icon: '🌍', stat: 'explorePct',         value: 100, reward: { crystal: 2000 } },
  { id: 'a_daily7',    title: 'Chasseur nomade',      desc: 'Vaincre 7 boss voyageurs.',       icon: '🐲', stat: 'dailyBossesKilled',  value: 7,   reward: { crystal: 200 } },
  { id: 'a_treasure30', title: 'Nez pour l’or',       desc: 'Trouver 30 trésors du jour.',     icon: '💰', stat: 'dailyTreasures',     value: 30,  reward: { gold: 6000 } },
  { id: 'a_legendplace', title: 'Entré dans la légende', desc: 'Accomplir un lieu légendaire.', icon: '🌟', stat: 'legendaryLandmarks', value: 1,   reward: { crystal: 500 } },
  { id: 'a_secretev',  title: 'Témoin de l’impossible', desc: 'Vivre une rencontre secrète.',  icon: '🦄', stat: 'secretEvents',       value: 1,   reward: { crystal: 120 } },
  { id: 'a_decide10',  title: 'Le roi a parlé',       desc: 'Prendre 10 décisions royales.',   icon: '📜', stat: 'royalDecisions',     value: 10,  reward: { gold: 1000 } },
  { id: 'a_decide100', title: 'Souverain avisé',      desc: 'Prendre 100 décisions royales.',  icon: '⚖️', stat: 'royalDecisions',     value: 100, reward: { crystal: 400 } },
  { id: 'a_chain1',    title: 'Conteur',              desc: 'Achever une histoire en chapitres.', icon: '📖', stat: 'chainsCompleted', value: 1,   reward: { crystal: 80 } },
  { id: 'a_chain5',    title: 'Le royaume des légendes', desc: 'Achever 5 histoires en chapitres.', icon: '📚', stat: 'chainsCompleted', value: 5, reward: { crystal: 500 } },
  { id: 'a_consequence', title: 'Le temps révèle tout', desc: 'Vivre 5 conséquences cachées.', icon: '🔮', stat: 'royalConsequences', value: 5,   reward: { gold: 2000 } },
  { id: 'a_legendev',  title: 'Instant de légende',   desc: 'Vivre un événement légendaire.',  icon: '🌟', stat: 'legendaryEvents',    value: 1,   reward: { crystal: 300 } },
  { id: 'a_replegend', title: 'Roi de légende',       desc: 'Atteindre la réputation Légendaire.', icon: '🌟', stat: 'repLegendary',   value: 1,   reward: { crystal: 500 } },
  { id: 'a_reptyrant', title: 'Main de fer',          desc: 'Être considéré comme Tyrannique.', icon: '⛓️', stat: 'repTyrant',         value: 1,   reward: { gold: 5000 } },
  { id: 'a_special3',  title: 'Merveilles du royaume', desc: 'Bâtir 3 bâtiments spéciaux.',    icon: '🏛️', stat: 'specialBuildings',   value: 3,   reward: { crystal: 250 } },
  { id: 'a_citadel',   title: 'Fin des brumes',       desc: 'Vaincre le Souverain des Brumes.', icon: '🌫️', stat: 'citadelWins',      value: 1,   reward: { gold: 1000000, crystal: 5000 } },
];

/**
 * Hauts faits : succès SECRETS (titre caché tant qu'ils ne sont pas obtenus).
 * Ils se vérifient comme les succès mais rapportent un titre honorifique.
 */
export const FEATS = [
  { id: 'f_nightowl',  title: 'Oiseau de nuit',        desc: 'Remporter une bataille entre minuit et 5 h.', icon: '🦉', stat: 'nightWins', value: 1, reward: { crystal: 40 } },
  { id: 'f_flawless',  title: 'Victoire parfaite',      desc: 'Gagner une bataille sans aucune perte face à un ennemi de votre niveau.', icon: '💎', stat: 'flawlessWins', value: 1, reward: { gold: 2000 } },
  { id: 'f_david',     title: 'David contre Goliath',   desc: 'Vaincre un ennemi deux fois plus puissant.', icon: '🪨', stat: 'underdogWins', value: 1, reward: { crystal: 80 } },
  { id: 'f_scholar',   title: 'Puits de science',       desc: 'Répondre juste à 10 questions difficiles.', icon: '🧠', stat: 'hardRiddles', value: 10, reward: { crystal: 120 } },
  { id: 'f_hoarder',   title: 'Dragon d’or',            desc: 'Posséder 1 000 000 d’or.', icon: '🐉', stat: 'maxGold', value: 1000000, reward: { crystal: 300 } },
  { id: 'f_allboss',   title: 'Bestiaire complet',      desc: 'Vaincre les 10 boss du monde.', icon: '📕', stat: 'bossesKilled', value: 10, reward: { crystal: 500 } },
  { id: 'f_explorer',  title: 'Bout du monde',          desc: 'Explorer toute la carte (1 681 cases).', icon: '🌍', stat: 'tilesExplored', value: 1650, reward: { crystal: 600 } },
  { id: 'f_seasons',   title: 'Quatre saisons',         desc: 'Jouer pendant les quatre saisons.', icon: '🍂', stat: 'seasonsSeen', value: 4, reward: { crystal: 200 } },
  { id: 'f_generous',  title: 'Mécène',                 desc: 'Donner 100 000 ressources à vos alliés.', icon: '🎁', stat: 'donated', value: 100000, reward: { gold: 20000 } },
  { id: 'f_merchant',  title: 'Prince marchand',        desc: 'Vendre 25 lots à l’hôtel des ventes.', icon: '🏦', stat: 'auctionsSold', value: 25, reward: { crystal: 150 } },
  { id: 'f_artefact',  title: 'Gardien des artefacts',  desc: 'Posséder 3 artefacts.', icon: '🗝️', stat: 'artefactsFound', value: 3, reward: { crystal: 400 } },
  { id: 'f_hero100',   title: 'Héros éternel',          desc: 'Porter un héros au niveau 100.', icon: '🦸', stat: 'heroMaxLevel', value: 100, reward: { crystal: 1000 } },
];

/* -------------------------------------------------------------------------- */
/*  Saisons (calendrier réel) et événements mondiaux (un par semaine)          */
/* -------------------------------------------------------------------------- */
export const SEASONS = {
  spring: { name: 'Printemps', icon: '🌸', mods: { food: 0.10, wood: 0.05 }, desc: '+10 % de nourriture, +5 % de bois. Les champs reverdissent.' },
  summer: { name: 'Été',       icon: '☀️', mods: { gold: 0.08, explore: -0.10 }, desc: '+8 % d’or, exploration 10 % moins chère.' },
  autumn: { name: 'Automne',   icon: '🍂', mods: { wood: 0.10, food: 0.05, loot: 0.05 }, desc: '+10 % de bois, +5 % de nourriture et de butin.' },
  winter: { name: 'Hiver',     icon: '❄️', mods: { food: -0.10, def: 0.05, crystal: 0.10 }, desc: '−10 % de nourriture, +5 % de défense, +10 % de cristal.' },
};
export const WORLD_EVENTS = [
  { id: 'fair',    name: 'Grande foire d’Ardenval', icon: '🎪', mods: { market: 0.5, gold: 0.05 }, desc: 'Commission du marché divisée par deux, +5 % d’or.' },
  { id: 'bloodmoon', name: 'Lune de sang',          icon: '🌕', mods: { atk: 0.10, loot: 0.10 }, desc: '+10 % d’attaque et de butin. Les monstres sortent.' },
  { id: 'scholars', name: 'Concile des savants',    icon: '📜', mods: { researchTime: -0.20, riddle: 0.25 }, desc: 'Recherches 20 % plus rapides, +25 % aux énigmes.' },
  { id: 'harvest', name: 'Grande moisson',          icon: '🌾', mods: { food: 0.20, pop: 20 }, desc: '+20 % de nourriture et +20 population.' },
  { id: 'crystalrush', name: 'Ruée vers le cristal', icon: '💠', mods: { crystal: 0.25, iron: 0.10 }, desc: '+25 % de cristal, +10 % de fer.' },
  { id: 'builders', name: 'Fête des bâtisseurs',    icon: '🏗️', mods: { buildTime: -0.20, stone: 0.10 }, desc: 'Constructions 20 % plus rapides, +10 % de pierre.' },
];

/* -------------------------------------------------------------------------- */
/*  Constantes générales                                                       */
/* -------------------------------------------------------------------------- */
export const GAME = {
  version: 3,
  mapSize: 41,                 // carte 41 × 41, château au centre
  maxLevel: 100,               // niveau maximal du royaume
  maxOfflineSeconds: 8 * 3600, // production hors-ligne plafonnée à 8 h
  eventMeanSeconds: 210,       // un événement aléatoire toutes les ~3,5 min
  raidWarningSeconds: 120,     // délai entre l'alerte et l'arrivée d'un raid
  raidGraceSeconds: 1800,      // pas de raid pendant les 30 premières minutes
  villagerGrowthSeconds: 30,   // +1 habitant toutes les 30 s si nourriture positive
  villagerCost: { food: 15, gold: 0 },
  resourceRespawnSeconds: 600, // un gisement se régénère en 10 min
  startResources: { wood: 600, stone: 450, food: 600, iron: 50, gold: 350, crystal: 0 },
  startBuildings: { townhall: 1, sawmill: 1, quarry: 0, farm: 1, barracks: 1, market: 0, wall: 0, ironmine: 0, crystalmine: 0, houses: 0, academy: 0, forge: 0, tavern: 0, magetower: 0, workshop: 0 },
  campRespawnSeconds: 45 * 60, // un camp détruit renaît 45 min plus tard, adapté à votre niveau
  warbandSpawnSeconds: 8 * 60, // une bande errante peut apparaître toutes les ~8 min (niv. 5+)
  warbandStepSeconds: 90,      // une bande avance d'une case toutes les 90 s
  pvpShieldSeconds: 3600,      // bouclier d'1 h après avoir été attaqué
  newPlayerShieldSeconds: 48 * 3600,
  citadelLevel: 80,
  // Accès anticipé au multijoueur (début de partie rapide)
  allianceLevel: 3, titanLevel: 5, pvpLevel: 6,
  freeChestSeconds: 4 * 3600,  // coffre gratuit toutes les 4 h
  adChestSeconds: 30 * 60,     // coffre bonus (vidéo) toutes les 30 min
  /** Plafonds quotidiens des récompenses vidéo (publicités récompensées uniquement). */
  adCaps: { double: 10, chest: 6, speedup: 8, revive: 5, key: 3, boost: 4, scouts: 4 },
  startVillagers: 8,
};
