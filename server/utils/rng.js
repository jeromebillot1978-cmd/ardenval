/**
 * Générateurs aléatoires.
 *  - mulberry32 : générateur déterministe à graine (carte reproductible)
 *  - helpers    : entier aléatoire, choix pondéré, variation
 */

/** Générateur pseudo-aléatoire déterministe (retourne une fonction () => [0,1[). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Transforme une chaîne en graine numérique (hash FNV-1a). */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Entier aléatoire dans [min, max]. */
export function randInt(min, max, rand = Math.random) {
  return Math.floor(rand() * (max - min + 1)) + min;
}

/** Choix pondéré dans une liste d'objets ayant une propriété `weight`. */
export function weightedPick(list, rand = Math.random) {
  const total = list.reduce((s, x) => s + x.weight, 0);
  let r = rand() * total;
  for (const item of list) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return list[list.length - 1];
}

/** Variation aléatoire autour de 1 (ex. spread 0.15 → [0.85, 1.15]). */
export function jitter(spread = 0.15, rand = Math.random) {
  return 1 - spread + rand() * spread * 2;
}
