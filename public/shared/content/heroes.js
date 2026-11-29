/**
 * ============================================================================
 *  ARDENVAL — Héros : classes, compétences, talents, objets, apparence
 * ============================================================================
 *  Compétences = capacités de combat (server/services/combat.js) :
 *   rally   : +15 % d'attaque de tout le camp pendant la Charge
 *   sniper  : le héros tire aussi pendant la Volée (×1,5)
 *   heal    : soigne chaque manche 6 % des blessures de chaque pile alliée
 *   breath  : dégâts de zone (boule de feu) · pierce : ignore 50 % de l'armure
 *   multi   : frappe deux fois · reflect : renvoie 15 % des coups de mêlée
 *   fear    : −20 % d'attaque ennemie 3 manches · lifedrain · regen
 * ============================================================================
 */
export const HERO_CLASSES = {
  knight:     { name: 'Chevalier',       icon: '🛡️', mult: { atk: 1.0, def: 1.15, hp: 1.15 }, desc: 'Robuste meneur d’hommes.' },
  ranger:     { name: 'Archère',         icon: '🏹', mult: { atk: 1.25, def: 0.9, hp: 0.9 }, desc: 'Tire avant la mêlée, perce les armures.' },
  battlemage: { name: 'Mage de bataille', icon: '🔥', mult: { atk: 1.35, def: 0.8, hp: 0.85 }, desc: 'Boules de feu et siphons de vie.' },
  paladin:    { name: 'Paladin',         icon: '✨', mult: { atk: 0.95, def: 1.2, hp: 1.25 }, desc: 'Soigne et protège ses troupes.' },
};

/** Compétences débloquées selon le niveau du héros. */
export const SKILLS = {
  knight: [
    { level: 1, ability: 'rally', name: 'Cri de ralliement', icon: '📯', desc: '+15 % d’attaque pour toute l’armée pendant la Charge.' },
    { level: 20, ability: 'reflect', name: 'Riposte', icon: '🪞', desc: 'Renvoie 15 % des coups de mêlée reçus.' },
    { level: 45, ability: 'fear', name: 'Présence terrifiante', icon: '😱', desc: '−20 % d’attaque ennemie pendant 3 manches.' },
  ],
  ranger: [
    { level: 1, ability: 'sniper', name: 'Tir d’ouverture', icon: '🎯', desc: 'Tire pendant la Volée avec +50 % de dégâts.' },
    { level: 20, ability: 'pierce', name: 'Flèche perforante', icon: '🏹', desc: 'Ignore la moitié de l’armure.' },
    { level: 45, ability: 'multi', name: 'Double tir', icon: '✌️', desc: 'Frappe deux fois par manche.' },
  ],
  battlemage: [
    { level: 1, ability: 'breath', name: 'Boule de feu', icon: '🔥', desc: 'Dégâts de zone sur toutes les piles ennemies.' },
    { level: 20, ability: 'lifedrain', name: 'Siphon', icon: '🩸', desc: 'Se soigne de la moitié des dégâts infligés.' },
    { level: 45, ability: 'multi', name: 'Tempête arcanique', icon: '🌩️', desc: 'Frappe deux fois par manche.' },
  ],
  paladin: [
    { level: 1, ability: 'heal', name: 'Bénédiction', icon: '💖', desc: 'Soigne vos troupes à chaque manche.' },
    { level: 20, ability: 'regen', name: 'Foi inébranlable', icon: '🙏', desc: 'Régénère 8 % de sa vie à chaque manche.' },
    { level: 45, ability: 'reflect', name: 'Bouclier sacré', icon: '🔰', desc: 'Renvoie 15 % des coups de mêlée reçus.' },
  ],
};

/** Talents : 1 point par niveau du héros. Le palier n d'une branche exige 4×n points dans cette branche. */
export const TALENT_BRANCHES = {
  command:  { name: 'Commandement', icon: '🎖️' },
  combat:   { name: 'Prouesse',     icon: '⚔️' },
  steward:  { name: 'Intendance',   icon: '📜' },
};
export const TALENTS = {
  t_command:   { branch: 'command', tier: 0, max: 5, name: 'Meneur d’hommes',    icon: '🎺', mods: { atk: 0.02 }, desc: '+2 % d’attaque de l’armée par rang.' },
  t_discipline:{ branch: 'command', tier: 1, max: 5, name: 'Discipline',         icon: '🛡️', mods: { def: 0.02 }, desc: '+2 % de défense de l’armée par rang.' },
  t_supply:    { branch: 'command', tier: 2, max: 5, name: 'Ravitaillement',     icon: '🍖', mods: { upkeep: -0.04, hp: 0.01 }, desc: '−4 % d’entretien et +1 % de pv par rang.' },
  t_banner:    { branch: 'command', tier: 3, max: 5, name: 'Étendard sacré',     icon: '🚩', mods: { hp: 0.03 }, desc: '+3 % de pv de l’armée par rang.' },
  t_warlord:   { branch: 'command', tier: 4, max: 5, name: 'Seigneur de guerre', icon: '👑', mods: { atk: 0.03, def: 0.02 }, desc: '+3 % atk et +2 % déf de l’armée par rang.' },
  t_blade:     { branch: 'combat', tier: 0, max: 5, name: 'Lame affûtée',        icon: '🗡️', mods: { heroAtk: 0.06 }, desc: '+6 % d’attaque du héros par rang.' },
  t_bulwark:   { branch: 'combat', tier: 1, max: 5, name: 'Rempart vivant',      icon: '🧱', mods: { heroDef: 0.06 }, desc: '+6 % de défense du héros par rang.' },
  t_vigor:     { branch: 'combat', tier: 2, max: 5, name: 'Vigueur',             icon: '❤️', mods: { heroHp: 0.08 }, desc: '+8 % de vie du héros par rang.' },
  t_veteran:   { branch: 'combat', tier: 3, max: 5, name: 'Vétéran',             icon: '🎖️', mods: { heroXp: 0.06, heroAtk: 0.03 }, desc: '+6 % d’XP et +3 % d’atk du héros par rang.' },
  t_legend:    { branch: 'combat', tier: 4, max: 5, name: 'Légende vivante',     icon: '🌟', mods: { heroAtk: 0.05, heroDef: 0.05, heroHp: 0.05 }, desc: '+5 % atk/déf/pv du héros par rang.' },
  t_steward:   { branch: 'steward', tier: 0, max: 5, name: 'Bon gestionnaire',  icon: '⚖️', mods: { prod: 0.02 }, desc: '+2 % de toutes les productions par rang.' },
  t_pathfinder:{ branch: 'steward', tier: 1, max: 5, name: 'Pisteur',            icon: '🧭', mods: { explore: -0.04 }, desc: 'Exploration 4 % moins chère par rang.' },
  t_haggler:   { branch: 'steward', tier: 2, max: 5, name: 'Marchandage',        icon: '🤝', mods: { market: 0.04, gold: 0.02 }, desc: '−4 % de commission et +2 % d’or par rang.' },
  t_scholar:   { branch: 'steward', tier: 3, max: 5, name: 'Mécène des savants', icon: '📚', mods: { researchTime: -0.04, riddle: 0.05 }, desc: '−4 % de durée de recherche, +5 % aux énigmes par rang.' },
  t_fortune:   { branch: 'steward', tier: 4, max: 5, name: 'Bonne fortune',      icon: '🍀', mods: { loot: 0.05, crystal: 0.03 }, desc: '+5 % de butin et +3 % de cristal par rang.' },
};

/** Emplacements d'équipement. */
export const ITEM_SLOTS = {
  weapon: { name: 'Arme', icon: '⚔️', main: 'heroAtk' },
  helmet: { name: 'Casque', icon: '⛑️', main: 'heroDef' },
  armor:  { name: 'Armure', icon: '🥋', main: 'heroHp' },
  shield: { name: 'Bouclier', icon: '🛡️', main: 'heroDef' },
  amulet: { name: 'Amulette', icon: '📿', main: 'heroAtk' },
  artefact: { name: 'Artefact', icon: '🗝️', main: null },
};

/** Raretés : nombre d'affixes, multiplicateur de puissance, poids de tirage. */
export const RARITIES = {
  common:    { name: 'Commun',     color: '#b8b0a2', affixes: 0, power: 1.0, weight: 60, salvage: 2 },
  rare:      { name: 'Rare',       color: '#5aa0ff', affixes: 1, power: 1.3, weight: 28, salvage: 6 },
  epic:      { name: 'Épique',     color: '#b36bff', affixes: 2, power: 1.7, weight: 10, salvage: 18 },
  legendary: { name: 'Légendaire', color: '#ff9d2e', affixes: 3, power: 2.3, weight: 2, salvage: 60 },
  artefact:  { name: 'Artefact',   color: '#ff4d5e', affixes: 0, power: 3.0, weight: 0, salvage: 200 },
};

/** Modèles d'objets par emplacement (le nom final dépend de la rareté). */
export const ITEM_BASES = {
  weapon: [
    { name: 'Épée longue', icon: '🗡️' }, { name: 'Hache de guerre', icon: '🪓' }, { name: 'Arc composite', icon: '🏹' },
    { name: 'Bâton runique', icon: '🪄' }, { name: 'Masse d’armes', icon: '🔨' }, { name: 'Lance de joute', icon: '🔱' },
  ],
  helmet: [{ name: 'Heaume', icon: '⛑️' }, { name: 'Capuche de rôdeur', icon: '🧢' }, { name: 'Couronne de fer', icon: '👑' }, { name: 'Bassinet', icon: '🪖' }],
  armor: [{ name: 'Cotte de mailles', icon: '🥋' }, { name: 'Harnois', icon: '🛡️' }, { name: 'Robe enchantée', icon: '👘' }, { name: 'Brigandine', icon: '🧥' }],
  shield: [{ name: 'Écu', icon: '🛡️' }, { name: 'Pavois', icon: '🚪' }, { name: 'Rondache', icon: '⭕' }, { name: 'Bouclier-tour', icon: '🏰' }],
  amulet: [{ name: 'Amulette', icon: '📿' }, { name: 'Talisman', icon: '🧿' }, { name: 'Sceau', icon: '💍' }, { name: 'Médaillon', icon: '🏅' }],
};
export const RARITY_PREFIX = {
  common: ['', ''], rare: ['', ' de qualité'], epic: ['', ' des braves'], legendary: ['', ' légendaire'],
};
export const LEGENDARY_NAMES = ['Aube-Sanglante', 'Brise-Brume', 'Cœur-de-Chêne', 'Lumière d’Ardence', 'Croc-de-Givre', 'Voix-du-Tonnerre', 'Dernier-Rempart', 'Étoile-du-Soir'];

/** Affixes possibles (valeur par point de puissance). */
export const AFFIXES = {
  atk: { name: 'Attaque de l’armée', pct: true, per: 0.006 },
  def: { name: 'Défense de l’armée', pct: true, per: 0.006 },
  hp: { name: 'Vie de l’armée', pct: true, per: 0.006 },
  prod: { name: 'Production', pct: true, per: 0.005 },
  gold: { name: 'Or', pct: true, per: 0.008 },
  loot: { name: 'Butin', pct: true, per: 0.01 },
  explore: { name: 'Coût d’exploration', pct: true, per: -0.008 },
  heroXp: { name: 'XP du héros', pct: true, per: 0.01 },
  atk_cavalry: { name: 'Attaque cavalerie', pct: true, per: 0.01 },
  atk_ranged: { name: 'Attaque tireurs', pct: true, per: 0.01 },
  atk_infantry: { name: 'Attaque infanterie', pct: true, per: 0.01 },
  atk_magic: { name: 'Attaque mages', pct: true, per: 0.01 },
  crystal: { name: 'Cristal', pct: true, per: 0.008 },
};

/** Artefacts : objets uniques des boss mondiaux, de la citadelle et des secrets. */
export const ARTEFACTS = {
  ar_sunblade:  { name: 'Lame du Soleil Levant', icon: '🌅', mods: { atk: 0.12, heroAtk: 0.30 }, desc: '+12 % atk armée, +30 % atk héros.' },
  ar_mistcrown: { name: 'Couronne des Brumes',   icon: '🌫️', mods: { prod: 0.15, crystal: 0.15 }, desc: '+15 % de production et de cristal.' },
  ar_titanheart:{ name: 'Cœur de Titan',         icon: '💗', mods: { hp: 0.15, heroHp: 0.40 }, desc: '+15 % pv armée, +40 % pv héros.' },
  ar_stormhorn: { name: 'Cor de la Tempête',     icon: '📯', mods: { atk_cavalry: 0.25, atk: 0.05 }, desc: '+25 % atk cavalerie, +5 % atk armée.' },
  ar_oracle:    { name: 'Œil de l’Oracle',       icon: '🔮', mods: { riddle: 1, heroXp: 0.25, researchTime: -0.15 }, desc: 'Énigmes ×2, +25 % XP héros, recherches −15 %.' },
  ar_aegis:     { name: 'Égide des Anciens',     icon: '🔰', mods: { def: 0.15, heroDef: 0.35 }, desc: '+15 % déf armée, +35 % déf héros.' },
  ar_hoard:     { name: 'Trésor du Roi-Dragon',  icon: '🐉', mods: { gold: 0.25, loot: 0.25 }, desc: '+25 % d’or et de butin.' },
  ar_worldtree: { name: 'Graine de l’Arbre-Monde', icon: '🌳', mods: { food: 0.25, wood: 0.25, pop: 60 }, desc: '+25 % bois et nourriture, +60 population.' },
};

/** Options d'apparence (portrait du héros). */
export const APPEARANCE = {
  skin: ['#f1c7a5', '#d9a07a', '#b07850', '#7a4e32', '#ffdcbf'],
  hair: ['#2b1d14', '#5a3a1e', '#a0642c', '#d8b46a', '#c9c9c9', '#7a1f1f'],
  hairStyle: ['court', 'long', 'tresse', 'chauve', 'queue'],
  beard: ['aucune', 'courte', 'longue', 'moustache'],
  cape: ['#8b1e24', '#1f3f8b', '#1f6b3a', '#5b2a86', '#c79a2b', '#222831'],
  armor: ['#9aa3ad', '#c9a24a', '#5c6670', '#e6e6e6', '#6b4a2b'],
  emblem: ['🦁', '🐺', '🦅', '🐉', '🌹', '⚜️', '🌙', '☀️'],
};

/** Noms des aventuriers proposés à la taverne. */
export const TAVERN_NAMES = [
  'Dame Ysolde', 'Ser Garamond', 'Maëlis la Rousse', 'Oswin Main-de-Fer', 'Liriel des Saules', 'Frère Anselme', 'Bertrand le Hardi',
  'Aénor Flèche-d’Argent', 'Hugues de Valcourt', 'Ombeline', 'Tancrède', 'Mélisende', 'Gauvain de Brume', 'Isaure', 'Roland le Jeune',
];
