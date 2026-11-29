/**
 * ============================================================================
 *  Bestiaire d'Ardenval : 20 ennemis + milice villageoise, et 10 boss
 * ============================================================================
 *  - cls      : classe (triangle tactique et bonus de dégâts)
 *  - atk/def/hp : statistiques de base d'une unité
 *  - lvl      : tranche de niveaux où l'ennemi apparaît [min, max]
 *  - where    : lieux où on le rencontre
 *  Les effectifs sont calculés par le serveur pour atteindre la puissance
 *  visée selon le niveau de la case (voir rules.enemyTargetPower).
 * ============================================================================
 */
export const ENEMIES = {
  brigand:     { name: 'Brigand',              icon: '🥷', cls: 'infantry', atk: 4,  def: 2,  hp: 10, lvl: [1, 12],  where: ['camp', 'raid', 'ruins', 'mine'] },
  cutthroat:   { name: 'Coupe-jarret',         icon: '🔪', cls: 'infantry', atk: 6,  def: 3,  hp: 11, lvl: [1, 16],  where: ['camp', 'raid', 'mine'] },
  crossbow:    { name: 'Arbalétrier renégat',  icon: '🎯', cls: 'ranged',   atk: 7,  def: 3,  hp: 9,  lvl: [2, 18],  where: ['camp', 'raid', 'mine', 'enemy'] },
  wolf:        { name: 'Loup des brumes',      icon: '🐺', cls: 'beast',    atk: 6,  def: 2,  hp: 12, lvl: [1, 14],  where: ['ruins', 'dungeon', 'mine'] },
  bear:        { name: 'Ours des cavernes',    icon: '🐻', cls: 'beast',    atk: 12, def: 6,  hp: 32, lvl: [6, 22],  where: ['dungeon', 'mine'] },
  spider:      { name: 'Araignée géante',      icon: '🕷️', cls: 'beast',    atk: 10, def: 5,  hp: 20, lvl: [8, 24],  where: ['dungeon', 'ruins'] },
  skeleton:    { name: 'Squelette',            icon: '💀', cls: 'undead',   atk: 7,  def: 6,  hp: 14, lvl: [4, 25],  where: ['ruins', 'dungeon'] },
  wraith:      { name: 'Spectre des ruines',   icon: '👻', cls: 'undead',   atk: 9,  def: 7,  hp: 16, lvl: [5, 28],  where: ['ruins', 'dungeon'] },
  ghoul:       { name: 'Goule',                icon: '🧟', cls: 'undead',   atk: 13, def: 7,  hp: 26, lvl: [12, 32], where: ['dungeon', 'ruins'] },
  mercenary:   { name: 'Mercenaire',           icon: '🪓', cls: 'infantry', atk: 10, def: 8,  hp: 19, lvl: [6, 26],  where: ['camp', 'raid', 'enemy', 'mine'] },
  berserker:   { name: 'Berserker',            icon: '😡', cls: 'infantry', atk: 17, def: 5,  hp: 26, lvl: [12, 34], where: ['camp', 'raid'] },
  raider:      { name: 'Pillard monté',        icon: '🏇', cls: 'cavalry',  atk: 14, def: 9,  hp: 28, lvl: [8, 30],  where: ['camp', 'raid'] },
  cultist:     { name: 'Cultiste des brumes',  icon: '🧙', cls: 'ranged',   atk: 12, def: 5,  hp: 16, lvl: [14, 36], where: ['dungeon', 'ruins', 'camp'] },
  swampwitch:  { name: 'Sorcière des marais',  icon: '🧹', cls: 'ranged',   atk: 18, def: 6,  hp: 18, lvl: [20, 42], where: ['dungeon', 'camp'] },
  troll:       { name: 'Troll des collines',   icon: '👹', cls: 'beast',    atk: 22, def: 12, hp: 60, lvl: [20, 44], where: ['dungeon', 'mine', 'camp'] },
  golem:       { name: 'Golem de pierre',      icon: '🗿', cls: 'beast',    atk: 16, def: 26, hp: 70, lvl: [24, 50], where: ['dungeon', 'mine'] },
  blackknight: { name: 'Chevalier noir',       icon: '🖤', cls: 'cavalry',  atk: 26, def: 20, hp: 55, lvl: [26, 50], where: ['enemy', 'camp', 'raid'] },
  elitearcher: { name: 'Archer d’élite',       icon: '🏹', cls: 'ranged',   atk: 22, def: 10, hp: 24, lvl: [20, 50], where: ['enemy', 'raid'] },
  royalguard:  { name: 'Garde royal',          icon: '💂', cls: 'infantry', atk: 24, def: 24, hp: 50, lvl: [18, 50], where: ['enemy'] },
  warlord:     { name: 'Seigneur de guerre',   icon: '⚔️', cls: 'infantry', atk: 34, def: 24, hp: 80, lvl: [18, 50], where: ['camp', 'enemy', 'raid'] },
  mistknight:  { name: 'Chevalier des brumes', icon: '🌫️', cls: 'cavalry',  atk: 40, def: 30, hp: 90,  lvl: [45, 100], where: ['enemy', 'camp', 'raid'] },
  wyvern:      { name: 'Wyverne',              icon: '🐲', cls: 'beast',    atk: 48, def: 22, hp: 110, lvl: [50, 100], where: ['dungeon', 'camp', 'mine', 'raid'] },
  lich:        { name: 'Liche',                icon: '☠️', cls: 'undead',   atk: 55, def: 25, hp: 80,  lvl: [50, 100], where: ['dungeon', 'ruins'] },
  frostgiant:  { name: 'Géant de givre',       icon: '🧊', cls: 'beast',    atk: 60, def: 40, hp: 180, lvl: [55, 100], where: ['dungeon', 'mine', 'camp'] },
  mistdemon:   { name: 'Démon des brumes',     icon: '👿', cls: 'undead',   atk: 70, def: 35, hp: 140, lvl: [60, 100], where: ['dungeon', 'ruins', 'enemy', 'raid'] },
  runeguard:   { name: 'Garde runique',        icon: '🗿', cls: 'infantry', atk: 45, def: 50, hp: 130, lvl: [45, 100], where: ['enemy', 'camp'] },
  stormarcher: { name: 'Archer de la tempête', icon: '⚡', cls: 'ranged',   atk: 50, def: 20, hp: 60,  lvl: [45, 100], where: ['enemy', 'raid', 'camp'] },
  militia:     { name: 'Milice villageoise',   icon: '🛡️', cls: 'infantry', atk: 5,  def: 5,  hp: 12, lvl: [1, 50],  where: ['village'] },
};

/** Capacités spéciales des boss (appliquées par le moteur de combat). */
export const ABILITIES = {
  summon:    { name: 'Invocation',    desc: 'Fait apparaître des renforts toutes les 2 manches.' },
  lifedrain: { name: 'Drain de vie',  desc: 'Récupère la moitié des dégâts qu’il inflige.' },
  breath:    { name: 'Souffle',       desc: 'Frappe toutes vos troupes à la fois (dégâts de zone).' },
  armor:     { name: 'Carapace',      desc: 'Subit 50 % de dégâts en moins des tireurs.' },
  regen:     { name: 'Régénération',  desc: 'Récupère 8 % de sa vie maximale à chaque manche.' },
  multi:     { name: 'Assauts multiples', desc: 'Frappe deux fois par manche.' },
  pierce:    { name: 'Perce-armure',  desc: 'Ignore la moitié de votre défense.' },
  enrage:    { name: 'Fureur',        desc: 'Sous 50 % de vie, son attaque augmente de 60 %.' },
  fear:      { name: 'Terreur',       desc: 'Vos troupes perdent 20 % d’attaque pendant 3 manches.' },
  reflect:   { name: 'Renvoi',        desc: 'Renvoie 15 % des dégâts de mêlée reçus.' },
};

/**
 * Boss : une créature unique (escortée) dont les statistiques sont mises à
 * l'échelle de son niveau. `terrain` : terrains préférés pour son repaire.
 */
export const BOSSES = {
  lich:     { name: 'Morvaen, le Roi-Liche',      icon: '☠️', atk: 60, def: 45, hp: 1400, abilities: ['summon', 'lifedrain'], minion: 'skeleton', minLvl: 12, terrain: ['h', 'p'], relic: 'chalice', lore: 'Un roi déchu qui refuse la mort et lève les ossements des anciens.' },
  dragon:   { name: 'Ignaroth, Dragon de cendre', icon: '🐉', atk: 90, def: 60, hp: 2200, abilities: ['breath', 'armor'],     minion: null,       minLvl: 30, terrain: ['m'],      relic: 'dragonscale', lore: 'Ses ailes obscurcissent le ciel ; son souffle fond la pierre.' },
  hydra:    { name: 'L’Hydre des marais',         icon: '🐍', atk: 55, def: 40, hp: 2000, abilities: ['regen', 'multi'],      minion: null,       minLvl: 16, terrain: ['r', 'l', 'f'], relic: 'plough', lore: 'Pour chaque tête tranchée, la bête semble plus vivace.' },
  giant:    { name: 'Gorvak, Géant des cimes',    icon: '🗻', atk: 80, def: 50, hp: 2600, abilities: ['pierce', 'enrage'],    minion: null,       minLvl: 22, terrain: ['m', 'h'], relic: 'horn', lore: 'Il lance des rochers comme d’autres lancent des cailloux.' },
  wolflord: { name: 'Fenrak, Seigneur-loup',      icon: '🐺', atk: 50, def: 35, hp: 1200, abilities: ['summon', 'multi'],     minion: 'wolf',     minLvl: 10, terrain: ['f'],      relic: 'axe', lore: 'Le hurlement de la meute précède toujours son arrivée.' },
  spiderqueen: { name: 'Arachnéa, Reine araignée', icon: '🕸️', atk: 55, def: 38, hp: 1300, abilities: ['summon', 'fear'],    minion: 'spider',   minLvl: 14, terrain: ['f', 'h'], relic: 'shield', lore: 'Ses toiles recouvrent des villages entiers.' },
  colossus: { name: 'Le Golem ancestral',         icon: '🗿', atk: 55, def: 90, hp: 2800, abilities: ['armor', 'reflect'],    minion: null,       minLvl: 26, terrain: ['d', 'h'], relic: 'chisel', lore: 'Un gardien de pierre bâti par une civilisation oubliée.' },
  headless: { name: 'Le Chevalier sans tête',     icon: '🎃', atk: 75, def: 50, hp: 1700, abilities: ['fear', 'pierce'],      minion: 'blackknight', minLvl: 20, terrain: ['p', 'h'], relic: 'banner', lore: 'Il chevauche les nuits de brume à la recherche de sa tête.' },
  witch:    { name: 'Ysmeria, Sorcière des brumes', icon: '🔮', atk: 70, def: 35, hp: 1500, abilities: ['lifedrain', 'breath'], minion: 'cultist',  minLvl: 24, terrain: ['f', 'd'], relic: 'owl', lore: 'C’est elle, dit-on, qui a fait se lever la Brume sur Ardenval.' },
  kraken:   { name: 'Le Kraken du lac noir',      icon: '🦑', atk: 65, def: 45, hp: 2400, abilities: ['multi', 'regen'],      minion: null,       minLvl: 18, terrain: ['l'],      relic: 'ledger', lore: 'Des tentacules surgissent des eaux et engloutissent les barques.' },
};
