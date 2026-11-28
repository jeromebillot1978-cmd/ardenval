/**
 * ============================================================================
 *  Génération procédurale du monde (41 × 41 cases)
 * ============================================================================
 *  Algorithme :
 *   1. Deux cartes de « bruit de valeur » lissé multi-octaves : altitude et
 *      humidité. Altitude basse → lacs ; haute → collines puis montagnes ;
 *      sinon l'humidité décide : désert (sec), plaine, forêt (humide).
 *   2. Rivières : depuis des sources en altitude, on descend vers la case
 *      voisine la plus basse jusqu'à un lac ou au bord de la carte.
 *   3. Lieux d'intérêt placés selon la distance au château : plus on
 *      s'éloigne, plus le niveau (1 → 50) et les récompenses augmentent.
 *   4. Les armées ennemies sont calculées pour viser une puissance donnée
 *      (rules.expectedPower) : la difficulté suit la progression du joueur.
 *
 *  Le monde est entièrement DÉTERMINISTE (même graine → même monde) : il
 *  n'est pas stocké en base. Seul l'état modifié des cases (explorées,
 *  vaincues, possédées…) est sauvegardé dans state.map.
 * ============================================================================
 */
import { GAME, ENEMIES, BOSSES, TERRAINS } from '../../public/shared/gameData.js';
import { distanceFromCastle, tileLevel, expectedPower, stackPower, mapCenter } from '../../public/shared/rules.js';
import { mulberry32, randInt, weightedPick } from '../utils/rng.js';

const N = GAME.mapSize;
const C = mapCenter();
export const idx = (x, y) => y * N + x;
export const xy = (i) => [i % N, Math.floor(i / N)];
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

/* -------------------------------------------------------------------------- */
/*  Bruit de valeur lissé                                                      */
/* -------------------------------------------------------------------------- */
function valueNoise(rand, size, cell) {
  const g = Math.ceil(size / cell) + 2;
  const grid = Array.from({ length: g * g }, () => rand());
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = x / cell, gy = y / cell;
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const tx = smooth(gx - x0), ty = smooth(gy - y0);
    const v = (i, j) => grid[(j % g) * g + (i % g)];
    const a = v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx;
    const b = v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx;
    return a * (1 - ty) + b * ty;
  };
}
function fractal(rand, size) {
  const octaves = [valueNoise(rand, size, 12), valueNoise(rand, size, 6), valueNoise(rand, size, 3)];
  const w = [0.6, 0.28, 0.12];
  return (x, y) => octaves.reduce((s, f, i) => s + f(x, y) * w[i], 0);
}

/* -------------------------------------------------------------------------- */
/*  Armées ennemies                                                            */
/* -------------------------------------------------------------------------- */
/** Puissance visée pour un lieu de niveau L (avant multiplicateur du lieu). */
export const enemyTargetPower = (level) => Math.round(0.45 * expectedPower(level));

/**
 * Compose une armée ennemie qui vise `target` de puissance, avec 1 à 3
 * types d'ennemis adaptés au lieu (`where`) et au niveau.
 */
export function makeArmy(level, where, target, rand = Math.random) {
  let cands = Object.entries(ENEMIES).filter(([, e]) => e.where.includes(where) && level >= e.lvl[0] && level <= e.lvl[1]);
  if (!cands.length) cands = Object.entries(ENEMIES).filter(([, e]) => e.where.includes(where));
  // Les ennemis « de haut niveau » sont privilégiés quand on avance.
  const pool = cands.map(([id, e]) => ({ id, e, weight: 1 + e.lvl[0] / 4 }));
  const k = Math.min(pool.length, level < 4 ? 1 : level < 12 ? 2 : 3);
  const picked = [];
  while (picked.length < k) {
    const p = weightedPick(pool.filter((x) => !picked.includes(x)), rand);
    picked.push(p);
  }
  const weights = picked.map(() => 0.5 + rand());
  const total = weights.reduce((s, w) => s + w, 0);
  const army = {};
  picked.forEach((p, i) => {
    const unit = stackPower(p.e, 1);
    army[p.id] = Math.max(1, Math.round((target * weights[i] / total) / unit));
  });
  return army;
}

/** Puissance d'un boss par rapport à un camp du même niveau. */
export const BOSS_POWER = Number(process.env.BOSS_POWER) || 1.0;

/** Boss mis à l'échelle de son niveau : retourne { id, lvl, atk, def, hp, ... } et son escorte. */
export function makeBoss(id, level, rand = Math.random) {
  const b = BOSSES[id];
  const target = enemyTargetPower(level) * BOSS_POWER;
  const basePow = stackPower(b, 1);
  const m = Math.pow((target * 0.78) / basePow, 2 / 3);
  const boss = { id, lvl: level, name: b.name, icon: b.icon, atk: Math.round(b.atk * m), def: Math.round(b.def * m), hp: Math.round(b.hp * m), abilities: b.abilities };
  const escort = b.minion ? { [b.minion]: Math.max(2, Math.round((target * 0.22) / stackPower(ENEMIES[b.minion], 1))) } : {};
  return { boss, escort, rand };
}

/* -------------------------------------------------------------------------- */
/*  Noms                                                                       */
/* -------------------------------------------------------------------------- */
const ALLY_NAMES = ['Royaume de Valombre', 'Principauté de Sablerive', 'Duché de Hautepierre', 'Comté de Brisevent', 'Marche d’Argentlac', 'Baronnie de Clairbois'];
const ENEMY_NAMES = ['Forteresse de Noirval', 'Bastion de Corvane', 'Citadelle de Morteroche', 'Donjon de Grisfer', 'Château de Malbruine', 'Tour de Sombrelande', 'Fort de Cendrecoeur', 'Hold de Ronceverte', 'Rempart de Ferlune', 'Castel de Vargaz'];
const DUNGEON_NAMES = ['Crypte des Oubliés', 'Gouffre de Morne', 'Catacombes d’Ysel', 'Antre des Murmures', 'Puits sans fond', 'Mine engloutie', 'Caveau du roi sans nom', 'Grotte aux échos', 'Labyrinthe de basalte', 'Sanctuaire profané', 'Tanière de l’ombre', 'Abîme de verre'];

/* -------------------------------------------------------------------------- */
/*  Génération                                                                 */
/* -------------------------------------------------------------------------- */
const cache = new Map();

/** Monde complet (mis en cache par graine). */
export function getWorld(seed) {
  let w = cache.get(seed);
  if (!w) {
    w = generateWorld(seed);
    cache.set(seed, w);
    if (cache.size > 200) cache.delete(cache.keys().next().value);
  }
  return w;
}

export function generateWorld(seed) {
  const rand = mulberry32(seed);
  const elev = fractal(rand, N), moist = fractal(rand, N);
  const terrain = new Array(N * N);
  const height = new Array(N * N);

  // 1) Terrain — seuils par percentiles pour des proportions stables d'une
  //    graine à l'autre (~9 % lacs, ~13 % collines, ~8 % montagnes).
  const E = [], M = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { E.push(elev(x, y)); M.push(moist(x, y)); }
  const pct = (arr, q) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(q * (s.length - 1))]; };
  const eLake = pct(E, 0.09), eHill = pct(E, 0.79), eMount = pct(E, 0.92);
  const mDry = pct(M, 0.14), mWet = pct(M, 0.62);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = idx(x, y);
      const d = distanceFromCastle(x, y);
      const e = E[i], m = M[i];
      height[i] = e;
      let t;
      if (e < eLake) t = 'l';
      else if (e > eMount) t = 'm';
      else if (e > eHill) t = 'h';
      else if (m < mDry) t = 'd';
      else if (m > mWet) t = 'f';
      else t = 'p';
      // Le château est entouré de terres accueillantes.
      if (d <= 2 && (t === 'l' || t === 'm' || t === 'd')) t = d === 0 || m <= mWet ? 'p' : 'f';
      terrain[i] = t;
    }
  }

  // 2) Rivières
  const sources = [];
  for (let i = 0; i < N * N; i++) if (terrain[i] === 'm' || terrain[i] === 'h') sources.push(i);
  for (let r = 0; r < 5 && sources.length; r++) {
    let cur = sources[Math.floor(rand() * sources.length)];
    for (let steps = 0; steps < 60; steps++) {
      const [x, y] = xy(cur);
      let best = null;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!inBounds(x + dx, y + dy)) { best = null; steps = 99; break; }
        const j = idx(x + dx, y + dy);
        if (terrain[j] === 'r') continue;
        if (best === null || height[j] < height[best]) best = j;
      }
      if (best === null) break;
      if (terrain[best] === 'l') break;
      if (height[best] > height[cur] + 0.02) { if (distanceFromCastle(x, y) > 0) terrain[cur] = 'l'; break; }
      if (distanceFromCastle(...xy(best)) > 0) terrain[best] = 'r';
      height[best] = Math.min(height[best], height[cur] - 0.001);
      cur = best;
    }
  }

  // 3) Lieux d'intérêt
  const poi = new Map();
  poi.set(idx(C, C), { t: 'castle', lvl: 1 });
  const free = (minD, maxD, terrains = null) => {
    for (let tries = 0; tries < 800; tries++) {
      const x = randInt(0, N - 1, rand), y = randInt(0, N - 1, rand);
      const d = distanceFromCastle(x, y);
      const i = idx(x, y);
      if (d < minD || d > maxD || poi.has(i)) continue;
      if (terrains ? !terrains.includes(terrain[i]) : terrain[i] === 'l') continue;
      return { x, y, d, i, lvl: tileLevel(x, y) };
    }
    return null;
  };
  const place = (count, minD, maxD, make, terrains) => {
    for (let k = 0; k < count; k++) {
      const p = free(minD, maxD, terrains);
      if (p) poi.set(p.i, make(p));
    }
  };

  const resPick = [{ r: 'wood', weight: 3 }, { r: 'stone', weight: 3 }, { r: 'food', weight: 3 }, { r: 'gold', weight: 1.5 }];
  const resAmount = (res, lvl) => Math.round({ wood: 160, stone: 130, food: 170, gold: 55 }[res] * Math.pow(1.11, lvl - 1) * (0.8 + rand() * 0.4));

  const mk = {
    resource: (p) => { const res = weightedPick(resPick, rand).r; return { t: 'resource', lvl: p.lvl, res, amt: resAmount(res, p.lvl) }; },
    camp: (p) => ({ t: 'camp', lvl: p.lvl, army: makeArmy(p.lvl, 'camp', enemyTargetPower(p.lvl), rand) }),
    ruins: (p) => ({ t: 'ruins', lvl: p.lvl }),
    village: (p) => ({ t: 'village', lvl: p.lvl, army: { militia: Math.max(6, Math.round((enemyTargetPower(p.lvl) * 0.7) / stackPower(ENEMIES.militia, 1))) } }),
    mine: (p) => {
      const res = weightedPick([{ r: 'stone', weight: 4 }, { r: 'gold', weight: 2 }, { r: 'wood', weight: 2 }, { r: 'food', weight: 2 }], rand).r;
      const rate = Math.round((3 + p.lvl * 1.4) * { stone: 1, gold: 0.5, wood: 1.2, food: 1.2 }[res] * 10) / 10;
      return { t: 'mine', lvl: p.lvl, res, rate, army: makeArmy(p.lvl, 'mine', enemyTargetPower(p.lvl) * 0.9, rand) };
    },
    dungeon: (p) => ({
      t: 'dungeon', lvl: p.lvl, name: DUNGEON_NAMES[Math.floor(rand() * DUNGEON_NAMES.length)],
      floors: [0.55, 0.7, 0.9].map((f) => makeArmy(p.lvl, 'dungeon', enemyTargetPower(p.lvl) * f, rand)),
    }),
    enemy: (p) => ({
      t: 'enemy', lvl: p.lvl, name: ENEMY_NAMES[Math.floor(rand() * ENEMY_NAMES.length)],
      army: makeArmy(p.lvl, 'enemy', enemyTargetPower(p.lvl) * 1.4, rand), tribute: Math.round(6 + p.lvl * 2.2),
    }),
    ally: (p) => ({ t: 'ally', lvl: p.lvl, name: ALLY_NAMES[Math.floor(rand() * ALLY_NAMES.length)], spec: ['wood', 'stone', 'food'][Math.floor(rand() * 3)] }),
    riddle: (p) => ({ t: 'riddle', lvl: p.lvl, diff: p.lvl < 12 ? 1 : p.lvl < 28 ? 2 : 3 }),
    treasure: (p) => ({ t: 'treasure', lvl: p.lvl }),
  };

  // Départ garanti : de quoi jouer tout de suite autour du château.
  place(2, 1, 2, mk.resource);
  place(1, 2, 2, (p) => ({ t: 'camp', lvl: 1, army: { brigand: 5 } }));
  place(1, 2, 3, mk.riddle);
  place(1, 3, 4, mk.village);
  place(1, 3, 5, mk.mine);
  // Reste du monde.
  place(64, 2, N, mk.resource);
  place(52, 3, N, mk.camp);
  place(28, 2, N, mk.ruins);
  place(20, 4, N, mk.village);
  place(24, 4, N, mk.mine, ['h', 'm', 'f', 'p', 'd']);
  place(12, 5, N, mk.dungeon, ['h', 'm', 'f', 'd']);
  place(8, 9, N, mk.enemy, ['p', 'h', 'f', 'd']);
  place(4, 5, 12, mk.ally, ['p', 'f', 'h']);
  place(44, 2, N, mk.riddle);
  place(20, 3, N, mk.treasure);
  // Boss : un repaire par boss, assez loin pour respecter son niveau minimal.
  for (const [id, b] of Object.entries(BOSSES)) {
    const minD = Math.ceil((b.minLvl - 1) / 2.5) + 1;
    const p = free(minD, minD + 4, b.terrain) || free(minD, minD + 6);
    if (p) {
      const lvl = Math.max(b.minLvl, p.lvl);
      const { boss, escort } = makeBoss(id, lvl, rand);
      poi.set(p.i, { t: 'boss', lvl, boss, army: escort });
    }
  }
  return { seed, size: N, terrain: terrain.join(''), poi };
}

/** Terrain d'une case. */
export const terrainAt = (world, i) => world.terrain[i];
export { TERRAINS };
