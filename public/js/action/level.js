/**
 * ============================================================================
 *  Génération procédurale des niveaux d'action (vue de côté)
 * ============================================================================
 *  Grille de tuiles de 16 px, 17 rangées (une seule hauteur d'écran), longueur
 *  variable selon le lieu :
 *    ruines 4 écrans · donjon 8 · château ennemi 7 · repaire de boss 2.
 *  Tuiles : 0 vide · 1 pierre · 2 pics · 3 corniche (traversable par dessous)
 *  Le sol monte et descend, avec fosses à pics, corniches, piliers, chandelles
 *  à briser et monstres choisis dans le bestiaire du lieu.
 * ============================================================================
 */
export const T = 16;
export const ROWS = 17;
export const EMPTY = 0, SOLID = 1, SPIKE = 2, LEDGE = 3;

/** Générateur aléatoire déterministe. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Archétype de comportement pour chaque ennemi du bestiaire. */
export const ARCHETYPE = {
  brigand: 'soldier', cutthroat: 'soldier', mercenary: 'soldier', militia: 'soldier', royalguard: 'soldier', berserker: 'soldier', ghoul: 'soldier',
  crossbow: 'caster', elitearcher: 'caster', cultist: 'caster', swampwitch: 'caster',
  wolf: 'wolf', bear: 'brute', troll: 'brute', golem: 'brute', warlord: 'brute',
  spider: 'spider', skeleton: 'skeleton', wraith: 'ghost', raider: 'knight', blackknight: 'knight',
};

const SCREENS = { ruins: 4, dungeon: 8, enemy: 7, boss: 2, catacombs: 4, tutorial: 1.4 };

export function generateLevel(run) {
  if (run.kind === 'tutorial') return tutorialLevel(run);
  const r = rng(run.seed);
  const kind = run.kind;
  const cols = SCREENS[kind] * 30;
  const grid = new Uint8Array(ROWS * cols);
  const set = (c, row, v) => { if (c >= 0 && c < cols && row >= 0 && row < ROWS) grid[row * cols + c] = v; };
  const ceiling = kind !== 'ruins';
  const ground = new Array(cols).fill(13);
  const spawns = [];
  const candles = [];
  const pick = (arr) => arr[Math.floor(r() * arr.length)];

  // Sol : segments de hauteur variable et fosses à pics.
  const arenaStart = kind === 'boss' ? 30 : cols;
  let h = 13;
  let c = 0;
  while (c < cols) {
    const safe = c < 8 || c > cols - 12 || c >= arenaStart - 2;
    if (!safe && r() < 0.22) {
      const w = 2 + Math.floor(r() * 2);
      for (let k = 0; k < w && c < cols; k++, c++) ground[c] = 99; // fosse
      continue;
    }
    const len = 5 + Math.floor(r() * 9);
    if (!safe) h = Math.max(10, Math.min(14, h + pick([-2, -1, 0, 0, 1, 2])));
    else if (c >= arenaStart - 2 || c > cols - 12) h = 13;
    for (let k = 0; k < len && c < cols; k++, c++) ground[c] = c >= arenaStart ? 13 : h;
  }
  for (let x = 0; x < cols; x++) {
    if (ground[x] === 99) { set(x, ROWS - 1, SPIKE); continue; }
    for (let y = ground[x]; y < ROWS; y++) set(x, y, SOLID);
  }
  if (ceiling) for (let x = 0; x < cols; x++) { set(x, 0, SOLID); set(x, 1, SOLID); if (r() < 0.15) set(x, 2, SOLID); }
  // Murs aux extrémités
  // Murs aux extrémités (celui de droite juste derrière la porte de sortie)
  for (let y = 0; y < ROWS; y++) { set(0, y, SOLID); set(cols - 1, y, SOLID); if (kind !== 'boss') set(cols - 2, y, SOLID); }

  const groundAt = (x) => (ground[x] === 99 ? null : ground[x]);
  const flatRun = (x, w) => { const g = groundAt(x); if (g === null) return false; for (let k = 0; k < w; k++) if (groundAt(x + k) !== g) return false; return true; };

  // Corniches, piliers et petits pics, hors zones de départ / arrivée / arène.
  for (let x = 10; x < Math.min(arenaStart, cols) - 14; x += 4 + Math.floor(r() * 5)) {
    const g = groundAt(x);
    if (g === null) continue;
    const roll = r();
    if (roll < 0.35 && flatRun(x, 4)) {
      const w = 3 + Math.floor(r() * 3);
      for (let k = 0; k < w; k++) set(x + k, g - 3, LEDGE);
      if (r() < 0.6) candles.push({ x: (x + 1) * T + 4, y: (g - 3) * T - 14 });
      if (g - 6 > 2 && r() < 0.4) for (let k = 1; k < w + 1; k++) set(x + k, g - 6, LEDGE);
    } else if (roll < 0.5 && flatRun(x, 2)) {
      set(x, g - 1, SOLID); if (r() < 0.5) set(x, g - 2, SOLID);
    } else if (roll < 0.6 && flatRun(x, 3)) {
      set(x + 1, g - 1, SPIKE);
    }
  }
  // Chandelles au sol
  for (let x = 6; x < cols - 6; x += 5 + Math.floor(r() * 6)) {
    const g = groundAt(x);
    if (g !== null && grid[(g - 1) * cols + x] === EMPTY) candles.push({ x: x * T + 4, y: (g - 1) * T + 2 - 12 });
  }

  // Monstres
  const roster = run.roster.length ? run.roster : ['brigand'];
  const end = Math.min(arenaStart, cols) - 12;
  for (let x = 16; x < end; x += 8 + Math.floor(r() * 8)) {
    const id = pick(roster);
    const type = ARCHETYPE[id] || 'soldier';
    if (type === 'spider' && !ceiling) continue;
    const g = groundAt(x) ?? groundAt(x + 1) ?? 13;
    if (type === 'spider') spawns.push({ id, type, x: x * T, y: 3 * T, anchorY: 3 * T });
    else spawns.push({ id, type, x: x * T, y: (g - 2) * T });
    // Chauves-souris : faune des lieux sombres
    if (r() < (kind === 'ruins' ? 0.25 : 0.4)) spawns.push({ id: 'bat', type: 'bat', x: (x + 4) * T, y: (g - 6) * T });
  }

  const level = {
    kind, cols, rows: ROWS, grid, ground, spawns, candles, theme: kind === 'ruins' ? 'ruins' : kind === 'catacombs' ? 'dungeon' : kind === 'enemy' ? 'castle' : kind === 'boss' ? 'lair' : 'dungeon',
    start: { x: 2 * T, y: (ground[2] - 2) * T },
    exit: { x: (cols - 4) * T, y: (ground[cols - 4] - 3) * T, locked: kind === 'enemy' },
    arena: kind === 'boss' ? { x0: arenaStart * T, x1: cols * T, closeCol: arenaStart, triggerX: (arenaStart + 4) * T } : null,
    seed: run.seed,
  };
  // Château ennemi : le champion garde la salle du trône.
  if (kind === 'enemy') spawns.push({ id: 'warlord', type: 'champion', x: (cols - 12) * T, y: (ground[cols - 12] - 3) * T });
  if (kind === 'boss') level.exit = null;
  return level;
}

/**
 * Arène du tutoriel : sol plat, aucun piège, trois brigands, porte scellée
 * jusqu'à leur défaite. Se termine en 20 à 40 secondes.
 */
function tutorialLevel(run) {
  const cols = 42;
  const grid = new Uint8Array(ROWS * cols);
  const ground = new Array(cols).fill(13);
  for (let x = 0; x < cols; x++) for (let y = 13; y < ROWS; y++) grid[y * cols + x] = SOLID;
  for (let y = 0; y < ROWS; y++) { grid[y * cols] = SOLID; grid[y * cols + cols - 1] = SOLID; grid[y * cols + cols - 2] = SOLID; }
  const spawns = [14, 21, 28].map((c) => ({ id: 'brigand', type: 'soldier', x: c * T, y: 11 * T }));
  const candles = [6, 17, 25, 33].map((c) => ({ x: c * T + 4, y: 12 * T - 10 }));
  return {
    kind: 'tutorial', cols, rows: ROWS, grid, ground, spawns, candles, theme: 'ruins',
    start: { x: 3 * T, y: 11 * T }, exit: { x: (cols - 5) * T, y: 10 * T, locked: true }, arena: null, seed: run.seed, tutorial: true,
  };
}
