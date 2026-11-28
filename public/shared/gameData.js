/**
 * ============================================================================
 *  ARDENVAL — Données de jeu partagées (serveur + navigateur)
 * ============================================================================
 *  Ce fichier est un module ES importé à la fois par Node.js (serveur) et par
 *  le navigateur (servi dans /shared). Il ne contient QUE des données
 *  statiques : bâtiments, unités, ennemis, quêtes, succès, événements.
 *
 *  Toutes les durées sont en secondes et toutes les productions sont
 *  exprimées PAR MINUTE, pour que le jeu soit dynamique dès la première partie.
 * ============================================================================
 */

/** Liste ordonnée des ressources du royaume. */
export const RESOURCES = ['wood', 'stone', 'food', 'gold'];

/** Métadonnées d'affichage des ressources. */
export const RESOURCE_INFO = {
  wood:  { name: 'Bois',       icon: '🪵', color: '#b5793c' },
  stone: { name: 'Pierre',     icon: '🪨', color: '#9aa3ad' },
  food:  { name: 'Nourriture', icon: '🌾', color: '#d9b44a' },
  gold:  { name: 'Or',         icon: '🪙', color: '#f2c94c' },
};

/** Valeur relative des ressources (utilisée par le marché). */
export const RESOURCE_VALUE = { wood: 1, stone: 1.25, food: 0.8, gold: 3 };

/**
 * Bâtiments.
 *  - baseCost    : coût pour passer au niveau 1
 *  - costFactor  : multiplicateur de coût par niveau
 *  - baseTime    : durée de construction du niveau 1 (secondes)
 *  - timeFactor  : multiplicateur de durée par niveau
 *  - produces    : ressource produite (bâtiments de production)
 *  - baseRate    : production par minute au niveau 1
 */
export const BUILDINGS = {
  townhall: {
    name: 'Hôtel de ville', icon: '🏰', maxLevel: 10,
    desc: 'Cœur du royaume. Augmente la population maximale, la capacité des entrepôts et l’impôt en or. Les autres bâtiments ne peuvent pas dépasser son niveau de plus d’un niveau.',
    baseCost: { wood: 150, stone: 120, food: 0, gold: 60 }, costFactor: 1.62,
    baseTime: 25, timeFactor: 1.42,
  },
  sawmill: {
    name: 'Scierie', icon: '🪚', maxLevel: 10, produces: 'wood', baseRate: 12,
    desc: 'Les bûcherons abattent les chênes des forêts voisines. Produit du bois.',
    baseCost: { wood: 40, stone: 30, food: 20, gold: 10 }, costFactor: 1.5,
    baseTime: 10, timeFactor: 1.38,
  },
  quarry: {
    name: 'Carrière', icon: '⛏️', maxLevel: 10, produces: 'stone', baseRate: 9,
    desc: 'Taille de blocs de pierre dans les collines. Produit de la pierre.',
    baseCost: { wood: 60, stone: 20, food: 25, gold: 15 }, costFactor: 1.5,
    baseTime: 12, timeFactor: 1.38,
  },
  farm: {
    name: 'Ferme', icon: '🌾', maxLevel: 10, produces: 'food', baseRate: 15,
    desc: 'Champs de blé et pâturages. Produit de la nourriture et accueille quelques familles (+5 population par niveau).',
    baseCost: { wood: 45, stone: 25, food: 0, gold: 10 }, costFactor: 1.48,
    baseTime: 10, timeFactor: 1.36,
  },
  barracks: {
    name: 'Caserne', icon: '⚔️', maxLevel: 10,
    desc: 'Entraîne les soldats. Débloque : Paysans (niv. 1), Archers (niv. 2), Épéistes (niv. 3), Chevaliers (niv. 5). Son niveau limite l’amélioration des unités.',
    baseCost: { wood: 120, stone: 90, food: 50, gold: 40 }, costFactor: 1.55,
    baseTime: 20, timeFactor: 1.4,
  },
  market: {
    name: 'Marché', icon: '⚖️', maxLevel: 10, produces: 'gold', baseRate: 4,
    desc: 'Les marchands paient patente : produit de l’or. Permet d’échanger des ressources ; chaque niveau améliore le taux de change.',
    baseCost: { wood: 100, stone: 80, food: 40, gold: 0 }, costFactor: 1.55,
    baseTime: 18, timeFactor: 1.4,
  },
  wall: {
    name: 'Mur d’enceinte', icon: '🧱', maxLevel: 10,
    desc: 'Fortifications du royaume. Chaque niveau donne +10 % de défense et de vie à vos troupes quand vous êtes attaqué.',
    baseCost: { wood: 60, stone: 150, food: 0, gold: 30 }, costFactor: 1.55,
    baseTime: 18, timeFactor: 1.4,
  },
};

/** Ordre d'affichage des bâtiments. */
export const BUILDING_ORDER = ['townhall', 'sawmill', 'quarry', 'farm', 'barracks', 'market', 'wall'];

/**
 * Unités du joueur.
 *  - atk / def / hp : statistiques de base
 *  - ranged         : tire une volée avant la mêlée
 *  - upkeep         : consommation de nourriture par minute et par unité
 *  - barracks       : niveau de caserne requis
 */
export const UNITS = {
  peasant: {
    name: 'Paysan', icon: '🧑‍🌾', atk: 3, def: 2, hp: 10, ranged: false, upkeep: 0.1, barracks: 1,
    cost: { wood: 0, stone: 0, food: 20, gold: 5 },
    desc: 'Fourche et courage. Peu coûteux, utile en masse.',
  },
  archer: {
    name: 'Archer', icon: '🏹', atk: 7, def: 3, hp: 8, ranged: true, upkeep: 0.15, barracks: 2,
    cost: { wood: 30, stone: 0, food: 20, gold: 15 },
    desc: 'Tire une volée avant le corps-à-corps. Fragile.',
  },
  swordsman: {
    name: 'Épéiste', icon: '🗡️', atk: 9, def: 8, hp: 18, ranged: false, upkeep: 0.2, barracks: 3,
    cost: { wood: 10, stone: 20, food: 30, gold: 30 },
    desc: 'Infanterie solide, bon équilibre attaque/défense.',
  },
  knight: {
    name: 'Chevalier', icon: '🐎', atk: 18, def: 14, hp: 34, ranged: false, upkeep: 0.4, barracks: 5,
    cost: { wood: 0, stone: 30, food: 60, gold: 90 },
    desc: 'Cavalerie lourde. Puissant mais coûteux à entretenir.',
  },
};
export const UNIT_ORDER = ['peasant', 'archer', 'swordsman', 'knight'];

/** Améliorations d'unités (forge de la caserne). Bonus : +10 % atk/def/pv par niveau. */
export const UNIT_UPGRADE = {
  maxLevel: 10,
  bonusPerLevel: 0.10,
  baseCost: { wood: 60, stone: 60, food: 0, gold: 80 },
  costFactor: 1.7,
};

/** Unités ennemies (camps, ruines, raids). */
export const ENEMY_UNITS = {
  brigand:   { name: 'Brigand',            icon: '🥷', atk: 4,  def: 2,  hp: 10, ranged: false },
  crossbow:  { name: 'Arbalétrier renégat', icon: '🎯', atk: 7,  def: 3,  hp: 9,  ranged: true  },
  mercenary: { name: 'Mercenaire',         icon: '🪓', atk: 10, def: 8,  hp: 19, ranged: false },
  warlord:   { name: 'Seigneur de guerre', icon: '👹', atk: 22, def: 16, hp: 44, ranged: false },
  wraith:    { name: 'Spectre des ruines', icon: '👻', atk: 8,  def: 6,  hp: 14, ranged: false },
  militia:   { name: 'Milice villageoise', icon: '🛡️', atk: 5,  def: 5,  hp: 12, ranged: false },
};

/** Types de cases de la carte. */
export const TILE_TYPES = {
  castle:   { name: 'Votre château',   icon: '🏰', color: '#6b4f2a' },
  plains:   { name: 'Plaine',          icon: '',   color: '#7c9a4a' },
  forest:   { name: 'Forêt',           icon: '🌲', color: '#3f6b3a' },
  hills:    { name: 'Collines',        icon: '⛰️', color: '#8d7b52' },
  mountain: { name: 'Montagnes',       icon: '🏔️', color: '#6d6f75' },
  lake:     { name: 'Lac',             icon: '💧', color: '#3b6f9a' },
  village:  { name: 'Village neutre',  icon: '🏘️', color: '#a07a44' },
  ruins:    { name: 'Ruines',          icon: '🏚️', color: '#6a5d55' },
  camp:     { name: 'Camp ennemi',     icon: '⛺', color: '#8a3b2f' },
  resource: { name: 'Gisement',        icon: '💎', color: '#5d7f6a' },
};

/**
 * Quêtes principales (enchaînées).
 * type : condition évaluée par server/services/quests.js
 */
export const MAIN_QUESTS = [
  { id: 'q1',  title: 'Les premières fondations', desc: 'Améliorez la Scierie au niveau 2.', type: 'building', target: 'sawmill', value: 2, reward: { wood: 100, stone: 60 } },
  { id: 'q2',  title: 'Pierre sur pierre',        desc: 'Construisez la Carrière.',          type: 'building', target: 'quarry', value: 1, reward: { stone: 120, gold: 40 } },
  { id: 'q3',  title: 'Greniers pleins',          desc: 'Améliorez la Ferme au niveau 3.',   type: 'building', target: 'farm', value: 3, reward: { food: 200, gold: 50 } },
  { id: 'q4',  title: 'L’autorité du seigneur',   desc: 'Améliorez l’Hôtel de ville au niveau 2.', type: 'building', target: 'townhall', value: 2, reward: { wood: 150, stone: 150, gold: 80 } },
  { id: 'q5',  title: 'Une garde pour le royaume', desc: 'Construisez la Caserne.',          type: 'building', target: 'barracks', value: 1, reward: { food: 150, gold: 100 } },
  { id: 'q6',  title: 'Lever la milice',          desc: 'Possédez 10 Paysans dans votre armée.', type: 'units', target: 'peasant', value: 10, reward: { food: 150, gold: 80 } },
  { id: 'q7',  title: 'Au-delà des murs',         desc: 'Explorez 6 cases de la carte.',      type: 'stat', target: 'tilesExplored', value: 6, reward: { food: 200, gold: 120 } },
  { id: 'q8',  title: 'Premier sang',             desc: 'Remportez une bataille.',            type: 'stat', target: 'battlesWon', value: 1, reward: { gold: 200, wood: 150 } },
  { id: 'q9',  title: 'Commerce florissant',      desc: 'Construisez le Marché.',             type: 'building', target: 'market', value: 1, reward: { gold: 150, stone: 100 } },
  { id: 'q10', title: 'Remparts de pierre',       desc: 'Améliorez le Mur d’enceinte au niveau 2.', type: 'building', target: 'wall', value: 2, reward: { stone: 250, gold: 150 } },
  { id: 'q11', title: 'Les archers du roi',       desc: 'Possédez 15 Archers.',               type: 'units', target: 'archer', value: 15, reward: { wood: 300, gold: 200 } },
  { id: 'q12', title: 'Une cité qui prospère',    desc: 'Améliorez l’Hôtel de ville au niveau 4.', type: 'building', target: 'townhall', value: 4, reward: { wood: 400, stone: 400, food: 300, gold: 300 } },
  { id: 'q13', title: 'Nettoyer les terres',      desc: 'Détruisez 3 camps ennemis.',         type: 'stat', target: 'campsDestroyed', value: 3, reward: { gold: 500, food: 300 } },
  { id: 'q14', title: 'Le jeu des alliances',     desc: 'Ralliez ou annexez 2 villages.',     type: 'stat', target: 'villages', value: 2, reward: { gold: 600, stone: 300 } },
  { id: 'q15', title: 'L’ordre de chevalerie',    desc: 'Possédez 5 Chevaliers.',             type: 'units', target: 'knight', value: 5, reward: { gold: 800, food: 500 } },
  { id: 'q16', title: 'Capitale légendaire',      desc: 'Améliorez l’Hôtel de ville au niveau 8.', type: 'building', target: 'townhall', value: 8, reward: { wood: 2000, stone: 2000, food: 2000, gold: 2000 } },
];

/** Modèles de quêtes quotidiennes (3 tirées au sort par jour et par joueur). */
export const DAILY_QUEST_POOL = [
  { id: 'd_upgrade',  title: 'Chantiers du jour',     desc: 'Lancez {n} améliorations de bâtiments.', counter: 'upgrades',          n: 3, reward: { wood: 200, stone: 150 } },
  { id: 'd_recruit',  title: 'Sergent recruteur',     desc: 'Recrutez {n} soldats.',                   counter: 'unitsRecruited',    n: 15, reward: { food: 250, gold: 100 } },
  { id: 'd_explore',  title: 'Cartographe royal',     desc: 'Explorez {n} cases.',                     counter: 'tilesExplored',     n: 3, reward: { gold: 150, food: 150 } },
  { id: 'd_battle',   title: 'Gloire au combat',      desc: 'Remportez {n} batailles.',                counter: 'battlesWon',        n: 2, reward: { gold: 250 } },
  { id: 'd_collect',  title: 'Récolte sauvage',       desc: 'Collectez {n} gisements sur la carte.',   counter: 'resourcesCollected', n: 2, reward: { wood: 150, stone: 150, food: 150 } },
  { id: 'd_trade',    title: 'Jour de foire',         desc: 'Réalisez {n} échanges au marché.',        counter: 'trades',            n: 2, reward: { gold: 200 } },
  { id: 'd_villager', title: 'Terre d’accueil',       desc: 'Accueillez {n} nouveaux habitants.',      counter: 'villagersRecruited', n: 10, reward: { food: 300 } },
];

/** Succès à débloquer. */
export const ACHIEVEMENTS = [
  { id: 'a_build10',   title: 'Bâtisseur',            desc: 'Terminer 10 améliorations.',      icon: '🔨', stat: 'upgradesDone',      value: 10,   reward: { gold: 150 } },
  { id: 'a_build40',   title: 'Grand architecte',     desc: 'Terminer 40 améliorations.',      icon: '📐', stat: 'upgradesDone',      value: 40,   reward: { gold: 600 } },
  { id: 'a_explore10', title: 'Explorateur',          desc: 'Explorer 10 cases.',              icon: '🧭', stat: 'tilesExplored',     value: 10,   reward: { food: 200 } },
  { id: 'a_explore50', title: 'Cartographe',          desc: 'Explorer 50 cases.',              icon: '🗺️', stat: 'tilesExplored',     value: 50,   reward: { gold: 500 } },
  { id: 'a_win1',      title: 'Baptême du feu',       desc: 'Remporter une bataille.',         icon: '⚔️', stat: 'battlesWon',        value: 1,    reward: { gold: 100 } },
  { id: 'a_win15',     title: 'Conquérant',           desc: 'Remporter 15 batailles.',         icon: '👑', stat: 'battlesWon',        value: 15,   reward: { gold: 800 } },
  { id: 'a_camps5',    title: 'Fléau des brigands',   desc: 'Détruire 5 camps ennemis.',       icon: '🔥', stat: 'campsDestroyed',    value: 5,    reward: { gold: 500 } },
  { id: 'a_village3',  title: 'Diplomate',            desc: 'Rallier ou annexer 3 villages.',  icon: '🤝', stat: 'villages',          value: 3,    reward: { gold: 400 } },
  { id: 'a_trade10',   title: 'Négociant',            desc: 'Réaliser 10 échanges.',           icon: '⚖️', stat: 'trades',            value: 10,   reward: { gold: 300 } },
  { id: 'a_raid3',     title: 'Rempart inébranlable', desc: 'Repousser 3 raids.',              icon: '🛡️', stat: 'raidsRepelled',     value: 3,    reward: { stone: 600 } },
  { id: 'a_ruins5',    title: 'Pilleur de ruines',    desc: 'Fouiller 5 ruines.',              icon: '🏚️', stat: 'ruinsSearched',     value: 5,    reward: { gold: 300 } },
  { id: 'a_army100',   title: 'Grande armée',         desc: 'Recruter 100 soldats au total.',  icon: '🎖️', stat: 'unitsRecruited',    value: 100,  reward: { food: 800 } },
  { id: 'a_knight',    title: 'Adoubement',           desc: 'Recruter votre premier chevalier.', icon: '🐎', stat: 'knightsRecruited', value: 1,    reward: { gold: 200 } },
  { id: 'a_collect10', title: 'Prospecteur',          desc: 'Collecter 10 gisements.',         icon: '💎', stat: 'resourcesCollected', value: 10,  reward: { stone: 300 } },
];

/** Événements aléatoires (le moteur choisit selon le poids). */
export const RANDOM_EVENTS = [
  { id: 'harvest',  weight: 12, title: 'Récolte abondante',    icon: '🌾' },
  { id: 'fire',     weight: 6,  title: 'Incendie à la scierie', icon: '🔥' },
  { id: 'goldvein', weight: 8,  title: 'Filon d’or',           icon: '🪙' },
  { id: 'merchant', weight: 10, title: 'Marchand ambulant',    icon: '🐫' },
  { id: 'migrants', weight: 10, title: 'Familles de migrants', icon: '🧳' },
  { id: 'rats',     weight: 6,  title: 'Invasion de rats',     icon: '🐀' },
  { id: 'masons',   weight: 8,  title: 'Guilde des maçons',    icon: '🪨' },
  { id: 'raid',     weight: 9,  title: 'Éclaireurs ennemis',   icon: '🚩' },
];

/** Constantes générales du jeu. */
export const GAME = {
  mapSize: 15,                 // carte 15 × 15
  startExploreRadius: 1,       // cases visibles autour du château au départ
  maxOfflineSeconds: 8 * 3600, // production hors-ligne plafonnée à 8 h
  eventMeanSeconds: 240,       // un événement aléatoire toutes les ~4 min en moyenne
  raidWarningSeconds: 120,     // délai entre l'alerte et l'arrivée d'un raid
  raidGraceSeconds: 600,       // pas de raid pendant les 10 premières minutes
  villagerGrowthSeconds: 30,   // +1 habitant toutes les 30 s si la nourriture est positive
  villagerCost: { food: 15, gold: 0 },
  resourceRespawnSeconds: 600, // un gisement se régénère en 10 min
  startResources: { wood: 300, stone: 200, food: 300, gold: 150 },
  startBuildings: { townhall: 1, sawmill: 1, quarry: 0, farm: 1, barracks: 0, market: 0, wall: 0 },
  startVillagers: 8,
};
