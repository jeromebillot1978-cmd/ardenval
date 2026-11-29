/**
 * Lieux secrets : 8 par monde, placés de façon déterministe (graine dérivée)
 * sur des cases sans lieu d'intérêt. Invisibles sans la recherche « Œil des brumes ».
 */
import { GAME } from '../../public/shared/gameData.js';
import { tileLevel, distanceFromCastle } from '../../public/shared/rules.js';
import { mulberry32 } from '../utils/rng.js';
import { getWorld, xy } from './worldgen.js';

const KINDS = [
  { kind: 'shrine', name: 'Sanctuaire oublié' },
  { kind: 'grove', name: 'Bosquet enchanté' },
  { kind: 'library', name: 'Bibliothèque engloutie' },
  { kind: 'hermit', name: 'Grotte de l’ermite' },
];
const cache = new Map();

export function getSecrets(seed) {
  if (cache.has(seed)) return cache.get(seed);
  const world = getWorld(seed);
  const rand = mulberry32((seed ^ 0x5ec2e7) >>> 0);
  const N = GAME.mapSize;
  const out = new Map();
  let guard = 0;
  while (out.size < 8 && guard++ < 5000) {
    const i = Math.floor(rand() * N * N);
    const [x, y] = xy(i);
    const d = distanceFromCastle(x, y);
    if (d < 4 || world.poi.has(i) || out.has(i) || 'lr'.includes(world.terrain[i])) continue;
    const k = KINDS[out.size % KINDS.length];
    out.set(i, { ...k, lvl: tileLevel(x, y) });
  }
  if (cache.size > 200) cache.clear();
  cache.set(seed, out);
  return out;
}
