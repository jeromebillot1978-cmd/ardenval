/**
 * ============================================================================
 *  Carte du monde : génération procédurale et brouillard de guerre
 * ============================================================================
 *  La carte (15 × 15) est générée à partir d'une graine propre à chaque
 *  joueur. Chaque case est un petit objet :
 *    { t: type, lvl?: niveau, res?: ressource, amt?: quantité,
 *      army?: armée ennemie, done?: déjà traitée, at?: dernière collecte }
 *  Le tableau `explored` (0/1) mémorise les cases découvertes.
 * ============================================================================
 */
import { GAME } from '../../public/shared/gameData.js';
import { distanceFromCastle, villageArmy } from '../../public/shared/rules.js';
import { mulberry32, randInt, weightedPick } from '../utils/rng.js';

const N = GAME.mapSize;
const C = Math.floor(N / 2);

/** Index linéaire d'une case. */
export const idx = (x, y) => y * N + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

/** Composition d'un camp ennemi selon son niveau (1 à 5). */
export function campArmy(level, rand = Math.random) {
  const v = (n) => Math.max(1, Math.round(n * (0.8 + rand() * 0.4)));
  switch (level) {
    case 1: return { brigand: v(7) };
    case 2: return { brigand: v(12), crossbow: v(4) };
    case 3: return { brigand: v(16), crossbow: v(8), mercenary: v(4) };
    case 4: return { crossbow: v(14), mercenary: v(12), warlord: 1 };
    default: return { brigand: v(20), crossbow: v(20), mercenary: v(20), warlord: v(3) };
  }
}

/** Milice d'un village : définie dans les règles partagées. */
export { villageArmy };

/** Quantité d'un gisement selon le type et la distance. */
function resourceAmount(res, dist, rand) {
  const base = { wood: 220, stone: 180, food: 240, gold: 70 }[res];
  return Math.round(base * (1 + dist * 0.25) * (0.8 + rand() * 0.4));
}

/** Génère la carte complète d'un joueur. */
export function generateMap(seed) {
  const rand = mulberry32(seed);
  const tiles = new Array(N * N);

  // 1) Terrain de base
  const terrain = [
    { t: 'plains', weight: 38 }, { t: 'forest', weight: 30 }, { t: 'hills', weight: 16 },
    { t: 'mountain', weight: 9 }, { t: 'lake', weight: 7 },
  ];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) tiles[idx(x, y)] = { t: weightedPick(terrain, rand).t };
  }
  tiles[idx(C, C)] = { t: 'castle' };

  // 2) Placement des lieux spéciaux sur des cases libres
  const free = (minDist, maxDist = N) => {
    for (let tries = 0; tries < 500; tries++) {
      const x = randInt(0, N - 1, rand), y = randInt(0, N - 1, rand);
      const d = distanceFromCastle(x, y);
      const tile = tiles[idx(x, y)];
      if (d >= minDist && d <= maxDist && !['castle', 'village', 'ruins', 'camp', 'resource'].includes(tile.t)) return { x, y, d };
    }
    return null;
  };
  const place = (count, minDist, maxDist, make) => {
    for (let i = 0; i < count; i++) {
      const p = free(minDist, maxDist);
      if (p) tiles[idx(p.x, p.y)] = make(p.d);
    }
  };

  const resPick = [{ r: 'wood', weight: 3 }, { r: 'stone', weight: 3 }, { r: 'food', weight: 3 }, { r: 'gold', weight: 1.5 }];
  const makeResource = (d) => {
    const res = weightedPick(resPick, rand).r;
    return { t: 'resource', res, amt: resourceAmount(res, d, rand), at: 0 };
  };
  const makeCamp = (d) => {
    const lvl = Math.min(5, Math.max(1, Math.ceil(d / 1.4)));
    return { t: 'camp', lvl, army: campArmy(lvl, rand) };
  };

  // Garanties pour bien démarrer : un gisement et un petit camp proches.
  place(2, 1, 2, makeResource);
  place(1, 2, 2, () => ({ t: 'camp', lvl: 1, army: campArmy(1, rand) }));
  // Le reste de la carte
  place(12, 2, N, makeResource);
  place(10, 3, N, makeCamp);
  place(5, 2, N, (d) => ({ t: 'village', lvl: Math.min(3, Math.max(1, Math.ceil(d / 2.5))) }));
  place(6, 2, N, (d) => ({ t: 'ruins', lvl: Math.min(3, Math.max(1, Math.ceil(d / 2.5))) }));

  // 3) Brouillard : seules les cases proches du château sont visibles
  const explored = new Array(N * N).fill(0);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (distanceFromCastle(x, y) <= GAME.startExploreRadius) explored[idx(x, y)] = 1;
    }
  }
  return { seed, size: N, tiles, explored };
}

/** Vrai si la case touche (8 directions) une case déjà explorée. */
export function isFrontier(map, x, y) {
  if (map.explored[idx(x, y)]) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && inBounds(x + dx, y + dy) && map.explored[idx(x + dx, y + dy)]) return true;
    }
  }
  return false;
}

/** Vrai si un gisement est de nouveau disponible. */
export function resourceReady(tile, now) {
  return now - (tile.at || 0) >= GAME.resourceRespawnSeconds * 1000;
}

/**
 * Vue publique de la carte envoyée au navigateur : les cases inexplorées
 * sont masquées (on indique seulement si elles sont explorables).
 */
export function publicMap(map, now) {
  const tiles = map.tiles.map((tile, i) => {
    const x = i % N, y = Math.floor(i / N);
    if (!map.explored[i]) return { hidden: true, frontier: isFrontier(map, x, y) };
    const out = { ...tile };
    if (tile.t === 'resource') {
      out.ready = resourceReady(tile, now);
      out.readyIn = out.ready ? 0 : Math.ceil((GAME.resourceRespawnSeconds * 1000 - (now - tile.at)) / 1000);
    }
    return out;
  });
  return { size: N, tiles };
}
