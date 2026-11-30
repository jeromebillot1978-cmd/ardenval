/**
 * Point d'accès unique aux illustrations : icônes, portraits, images canvas.
 */
import { UNITS } from '/shared/gameData.js';
import { iconSVG, iconDataURL, hasIcon } from './icons.js';
import { creatureSVG, creatureDataURL, hasCreature } from './creatures.js';

export { iconSVG, creatureSVG };

/** Identifiant de portrait d'une créature (ennemi, boss, titan ou Souverain). */
function creatureKey(id) {
  if (hasCreature(id)) return id;
  const t = String(id).replace('boss:', 'titan:');
  if (hasCreature(t)) return t;
  return null;
}

/** Portrait d'une pile de combat : unité du joueur, ennemi, boss ou titan. */
export function stackArt(id, size = 30, fallback = '') {
  if (UNITS[id]) return iconSVG('unit', id, size);
  const k = creatureKey(id);
  if (k) return creatureSVG(k, size);
  return fallback ? `<span class="emoji-ico" style="font-size:${Math.round(size * 0.7)}px">${fallback}</span>` : '';
}
export const resIcon = (r, size = 22) => iconSVG('resource', r, size);
export const buildingIcon = (id, size = 56, cls = 'medal-svg') => iconSVG('building', id, size, cls);
export const unitIcon = (id, size = 56, cls = 'medal-svg') => iconSVG('unit', id, size, cls);

/* -------------------------- Images pour le canvas ------------------------ */
const images = new Map();
let onReady = null;
/** Fonction appelée quand une image vient de finir de charger (pour redessiner). */
export function onArtReady(fn) { onReady = fn; }
/** Image d'une icône de lieu / ressource / créature, ou null si pas encore prête. */
export function artImage(kind, id) {
  const key = `${kind}:${id}`;
  let e = images.get(key);
  if (!e) {
    let url = null;
    if (kind === 'creature') { const k = creatureKey(id); if (k) url = creatureDataURL(k); }
    else if (hasIcon(id)) url = iconDataURL(kind, id);
    if (!url) { images.set(key, { img: null, ok: false }); return null; }
    const img = new Image();
    e = { img, ok: false };
    img.onload = () => { e.ok = true; onReady?.(); };
    img.src = url;
    images.set(key, e);
  }
  return e.ok ? e.img : null;
}
