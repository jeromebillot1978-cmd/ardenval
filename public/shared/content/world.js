/**
 * ============================================================================
 *  ARDENVAL — Monde partagé : territoires disputés et titans (boss mondiaux)
 * ============================================================================
 *  Les 24 provinces des « Terres disputées » sont COMMUNES à tous les joueurs.
 *  Une alliance qui tient une province donne son bonus à tous ses membres.
 * ============================================================================
 */
const P = (id, name, icon, level, bonus, desc, x, y) => ({ id, name, icon, level, bonus, desc, x, y });
export const PROVINCES = [
  P('p01', 'Val-Doré', '🌾', 10, { food: 0.04 }, 'Greniers du nord.', 1, 0),
  P('p02', 'Bois-Sombre', '🌲', 12, { wood: 0.04 }, 'Forêt de chênes millénaires.', 2, 0),
  P('p03', 'Roc-Gris', '⛰️', 14, { stone: 0.04 }, 'Carrières à ciel ouvert.', 3, 0),
  P('p04', 'Port-Lune', '⚓', 16, { gold: 0.04 }, 'Port marchand animé.', 4, 0),
  P('p05', 'Marches de Fer', '🔩', 20, { iron: 0.05 }, 'Mines de fer profondes.', 0, 1),
  P('p06', 'Gué-aux-Saules', '🌉', 22, { food: 0.04, wood: 0.02 }, 'Terres fertiles du fleuve.', 1, 1),
  P('p07', 'Haute-Garde', '🏰', 25, { def: 0.03 }, 'Forteresse de la frontière.', 2, 1),
  P('p08', 'Champs-Ardents', '🔥', 28, { atk: 0.03 }, 'Plaine des anciennes batailles.', 3, 1),
  P('p09', 'Cristallière', '💠', 32, { crystal: 0.06 }, 'Grottes de cristal chantant.', 4, 1),
  P('p10', 'Lande des Corbeaux', '🐦‍⬛', 35, { loot: 0.05 }, 'Repaire de pillards.', 5, 1),
  P('p11', 'Sylve d’Argent', '🍃', 38, { wood: 0.05, heroXp: 0.03 }, 'Bois sacré des druides.', 0, 2),
  P('p12', 'Cité des Guildes', '⚖️', 42, { gold: 0.06, market: 0.05 }, 'Capitale du commerce.', 1, 2),
  P('p13', 'Cœur d’Ardenval', '👑', 60, { prod: 0.05, atk: 0.02 }, 'La province centrale, convoitée de tous.', 2, 2),
  P('p14', 'Tours Arcaniques', '🔮', 48, { crystal: 0.05, researchTime: -0.05 }, 'Académies des mages.', 3, 2),
  P('p15', 'Monts Tonnerre', '⚡', 50, { iron: 0.05, stone: 0.03 }, 'Forges des nains d’autrefois.', 4, 2),
  P('p16', 'Désert de Sel', '🏜️', 52, { gold: 0.04, explore: -0.05 }, 'Routes caravanières.', 5, 2),
  P('p17', 'Marais Brumeux', '🌫️', 55, { hp: 0.03 }, 'Les brumes y protègent les troupes.', 0, 3),
  P('p18', 'Pic du Griffon', '🦅', 58, { atk_cavalry: 0.06 }, 'Aire des griffons sauvages.', 1, 3),
  P('p19', 'Abbaye Blanche', '⛪', 64, { heroXp: 0.06, riddle: 0.10 }, 'Bibliothèque des moines.', 2, 3),
  P('p20', 'Faille Écarlate', '🌋', 70, { atk: 0.04, crystal: 0.03 }, 'Terre volcanique et riche.', 3, 3),
  P('p21', 'Glacier Éternel', '❄️', 76, { def: 0.04, hp: 0.02 }, 'Bastion des géants de givre.', 4, 3),
  P('p22', 'Nécropole', '💀', 82, { loot: 0.06, atk_magic: 0.06 }, 'Cité des rois morts.', 5, 3),
  P('p23', 'Trône des Vents', '🌪️', 88, { prod: 0.04, marchSpeed: 0.1 }, 'Sommet balayé par les tempêtes.', 2, 4),
  P('p24', 'Citadelle Perdue', '🗝️', 95, { prod: 0.06, atk: 0.04, def: 0.04 }, 'Forteresse des premiers rois.', 3, 4),
];

/** Titans : un boss mondial à la fois, vie partagée par tous les joueurs. */
export const WORLD_BOSSES = [
  { id: 'colossus', name: 'Colosse de Granit', icon: '🗿', abilities: ['armor', 'regen'] },
  { id: 'kraken', name: 'Kraken des Brumes', icon: '🐙', abilities: ['multi', 'fear'] },
  { id: 'phoenix', name: 'Phénix Écarlate', icon: '🔥', abilities: ['breath', 'regen'] },
  { id: 'lichking', name: 'Roi-Liche', icon: '☠️', abilities: ['summon', 'lifedrain'] },
  { id: 'behemoth', name: 'Béhémoth', icon: '🦣', abilities: ['enrage', 'reflect'] },
  { id: 'stormdragon', name: 'Dragon des Tempêtes', icon: '🐉', abilities: ['breath', 'fear', 'multi'] },
];
