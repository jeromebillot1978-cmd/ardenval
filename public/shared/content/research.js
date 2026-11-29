/**
 * ============================================================================
 *  ARDENVAL — Arbre de recherche (Académie)
 * ============================================================================
 *  32 technologies en 4 branches. Chaque niveau applique `mods` (cumulés).
 *  Clés de bonus : voir rules.bonuses() — prod, wood, stone, food, iron, gold,
 *  crystal, atk, def, hp, atk_<classe>, def_<classe>, hp_<classe>, pop,
 *  storage, buildTime, researchTime, recruitCost, upkeep, explore, market,
 *  riddle, heroXp, loot, siege, unlock_<id>.
 *  Coût du niveau n : baseCost × costFactor^(n−1) ; durée : time × 1,35^(n−1).
 * ============================================================================
 */
export const RESEARCH_BRANCHES = {
  economy:  { name: 'Économie',    icon: '🌾', color: '#d9b44a' },
  military: { name: 'Militaire',   icon: '⚔️', color: '#c0503c' },
  explore:  { name: 'Exploration', icon: '🧭', color: '#4f8fc0' },
  arcane:   { name: 'Arcanes',     icon: '🔮', color: '#9b6be0' },
};

const T = (id, branch, name, icon, maxLevel, academy, prereq, mods, desc, baseCost, time, costFactor = 1.6) =>
  ({ id, branch, name, icon, maxLevel, academy, prereq, mods, desc, baseCost, time, costFactor });

const LIST = [
  // ----------------------------------------------------------------- Économie
  T('r_axes', 'economy', 'Haches d’acier', '🪓', 10, 1, [], { wood: 0.05 }, '+5 % de bois par niveau.', { wood: 120, stone: 60, gold: 60 }, 60),
  T('r_tools', 'economy', 'Outils de carrier', '⛏️', 10, 1, [], { stone: 0.05 }, '+5 % de pierre par niveau.', { wood: 80, stone: 120, gold: 60 }, 60),
  T('r_rotation', 'economy', 'Assolement triennal', '🌱', 10, 2, ['r_axes'], { food: 0.06 }, '+6 % de nourriture par niveau.', { wood: 150, food: 120, gold: 80 }, 90),
  T('r_smelting', 'economy', 'Hauts fourneaux', '🔥', 10, 3, ['r_tools'], { iron: 0.06 }, '+6 % de fer par niveau.', { wood: 200, stone: 200, iron: 60, gold: 120 }, 120),
  T('r_guilds', 'economy', 'Guildes marchandes', '💰', 10, 3, ['r_rotation'], { gold: 0.05, market: 0.04 }, '+5 % d’or et −4 % de commission par niveau.', { wood: 200, stone: 150, gold: 200 }, 120),
  T('r_granary', 'economy', 'Greniers fortifiés', '🏚️', 10, 4, ['r_rotation', 'r_tools'], { storage: 0.10 }, '+10 % de capacité des entrepôts par niveau.', { wood: 300, stone: 300, gold: 150 }, 150),
  T('r_masonry', 'economy', 'Maçonnerie avancée', '🧱', 10, 5, ['r_granary'], { buildTime: -0.04 }, '−4 % de durée de construction par niveau.', { wood: 400, stone: 500, iron: 80, gold: 250 }, 180),
  T('r_census', 'economy', 'Recensement', '📋', 10, 6, ['r_guilds'], { pop: 10, gold: 0.02 }, '+10 population max et +2 % d’or par niveau.', { wood: 300, food: 400, gold: 300 }, 180),
  T('r_crystals', 'economy', 'Taille des cristaux', '💠', 10, 8, ['r_smelting'], { crystal: 0.08 }, '+8 % de cristal par niveau.', { stone: 600, iron: 200, gold: 400, crystal: 20 }, 300),
  T('r_prosperity', 'economy', 'Âge d’or', '👑', 5, 15, ['r_masonry', 'r_census', 'r_crystals'], { prod: 0.05 }, '+5 % de TOUTES les productions par niveau.', { wood: 3000, stone: 3000, iron: 800, gold: 2500, crystal: 120 }, 900, 1.8),

  // ---------------------------------------------------------------- Militaire
  T('r_drill', 'military', 'Exercice militaire', '🥁', 10, 1, [], { atk_infantry: 0.04, def_infantry: 0.04 }, '+4 % atk/déf de l’infanterie par niveau.', { wood: 100, food: 150, gold: 80 }, 60),
  T('r_fletching', 'military', 'Empennage', '🏹', 10, 2, ['r_drill'], { atk_ranged: 0.05 }, '+5 % d’attaque des tireurs par niveau.', { wood: 220, food: 80, gold: 100 }, 90),
  T('r_stirrups', 'military', 'Étriers', '🐎', 10, 3, ['r_drill'], { atk_cavalry: 0.05, hp_cavalry: 0.03 }, '+5 % atk et +3 % pv de la cavalerie par niveau.', { wood: 120, food: 200, iron: 60, gold: 150 }, 120),
  T('r_chainmail', 'military', 'Cottes de mailles', '🛡️', 10, 3, ['r_drill'], { def: 0.03 }, '+3 % de défense pour toute l’armée par niveau.', { stone: 150, iron: 120, gold: 150 }, 120),
  T('r_logistics', 'military', 'Intendance', '📦', 10, 4, ['r_chainmail'], { upkeep: -0.05, recruitCost: -0.03 }, '−5 % d’entretien et −3 % de coût de recrutement par niveau.', { wood: 300, food: 400, gold: 200 }, 150),
  T('r_tactics', 'military', 'Traité de tactique', '📖', 10, 5, ['r_fletching', 'r_stirrups'], { atk: 0.03 }, '+3 % d’attaque pour toute l’armée par niveau.', { wood: 300, iron: 150, gold: 300 }, 180),
  T('r_siegecraft', 'military', 'Poliorcétique', '🪨', 10, 6, ['r_tactics'], { siege: 0.08 }, 'Chaque niveau rend vos sièges 8 % plus efficaces contre les remparts.', { wood: 500, stone: 300, iron: 200, gold: 300 }, 240),
  T('r_fortify', 'military', 'Fortifications', '🏰', 10, 6, ['r_chainmail'], { hp: 0.03, wallDef: 0.02 }, '+3 % de pv de l’armée et +2 % d’efficacité du rempart par niveau.', { stone: 700, iron: 150, gold: 250 }, 240),
  T('r_paladin', 'military', 'Ordre des Paladins', '⚜️', 1, 12, ['r_tactics', 'r_fortify'], { unlock_paladin: 1 }, 'Débloque le Paladin d’Ardence (unité légendaire).', { food: 3000, iron: 1500, gold: 5000, crystal: 150 }, 1800),
  T('r_griffin', 'military', 'Aire des griffons', '🦅', 1, 15, ['r_paladin', 'r_stirrups'], { unlock_griffin: 1 }, 'Débloque le Chevaucheur de griffon (unité légendaire).', { food: 6000, iron: 2500, gold: 9000, crystal: 300 }, 2700),

  // -------------------------------------------------------------- Exploration
  T('r_scouts', 'explore', 'Éclaireurs', '🧭', 10, 1, [], { explore: -0.05 }, 'Exploration 5 % moins chère par niveau.', { food: 150, gold: 60 }, 60),
  T('r_cartography', 'explore', 'Cartographie', '🗺️', 5, 2, ['r_scouts'], { explore: -0.04, loot: 0.03 }, '−4 % de coût d’exploration et +3 % de butin par niveau.', { wood: 200, food: 150, gold: 120 }, 120),
  T('r_roads', 'explore', 'Routes pavées', '🛣️', 10, 3, ['r_scouts'], { marchSpeed: 0.06, wood: 0.02 }, 'Caravanes et armées 6 % plus rapides, +2 % de bois par niveau.', { stone: 400, gold: 150 }, 150),
  T('r_plunder', 'explore', 'Droit de butin', '💰', 10, 4, ['r_cartography'], { loot: 0.06 }, '+6 % de butin de combat par niveau.', { food: 300, iron: 100, gold: 300 }, 180),
  T('r_diplomacy', 'explore', 'Diplomatie', '🕊️', 5, 4, ['r_roads'], { gold: 0.03, market: 0.05 }, '+3 % d’or et −5 % de commission par niveau.', { food: 400, gold: 400 }, 200),
  T('r_lore', 'explore', 'Érudition', '📚', 10, 5, ['r_cartography'], { riddle: 0.10 }, '+10 % de récompense aux énigmes par niveau.', { wood: 300, gold: 300 }, 180),
  T('r_secrets', 'explore', 'Œil des brumes', '👁️', 1, 8, ['r_lore'], { secrets: 1 }, 'Révèle sur la carte explorée les lieux secrets (et leur emplacement à proximité).', { gold: 2000, crystal: 60 }, 900),
  T('r_trailblazer', 'explore', 'Pionniers', '🏕️', 5, 10, ['r_plunder', 'r_diplomacy'], { heroXp: 0.08, explore: -0.03 }, '+8 % d’XP du héros et −3 % de coût d’exploration par niveau.', { food: 1500, gold: 1500, crystal: 40 }, 600),

  // ------------------------------------------------------------------ Arcanes
  T('r_alchemy', 'arcane', 'Alchimie', '⚗️', 10, 6, ['r_crystals'], { crystal: 0.05, researchTime: -0.03 }, '+5 % de cristal et −3 % de durée de recherche par niveau.', { stone: 300, gold: 400, crystal: 15 }, 240),
  T('r_runes', 'arcane', 'Runes de puissance', 'ᚱ', 10, 8, ['r_alchemy'], { atk_magic: 0.06, def_magic: 0.04 }, '+6 % atk et +4 % déf des mages par niveau.', { gold: 600, crystal: 30 }, 300),
  T('r_wards', 'arcane', 'Glyphes protecteurs', '🔰', 10, 10, ['r_runes'], { def: 0.02, hp: 0.02 }, '+2 % déf et pv de l’armée par niveau.', { stone: 800, gold: 800, crystal: 40 }, 400),
  T('r_archmage', 'arcane', 'Archimagie', '🌌', 5, 18, ['r_wards', 'r_prosperity'], { atk: 0.04, heroXp: 0.10, crystal: 0.05 }, '+4 % atk, +10 % XP héros et +5 % de cristal par niveau.', { gold: 8000, crystal: 400 }, 1800, 1.8),
];

export const RESEARCH = Object.fromEntries(LIST.map((t) => [t.id, t]));
export const RESEARCH_ORDER = LIST.map((t) => t.id);
