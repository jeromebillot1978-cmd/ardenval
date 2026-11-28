/**
 * ============================================================================
 *  Dessin du mode action (tout est dessiné au code : aucune image externe)
 * ============================================================================
 *  Décors gothiques en parallaxe, tuiles pré-rendues, héros, 10 archétypes de
 *  monstres et 10 boss originaux. Style « pixel » : coordonnées entières et
 *  lissage désactivé.
 * ============================================================================
 */
import { T, ROWS, SOLID, SPIKE, LEDGE, rng } from './level.js';

const THEMES = {
  dungeon: { sky: ['#0c0818', '#1d1233'], wall: '#2a2140', brick: '#4a4258', brick2: '#3e374c', top: '#6a6080', accent: '#7a5cc0' },
  ruins:   { sky: ['#1a1230', '#4a2c4a'], wall: '#2c2630', brick: '#5e5648', brick2: '#4f483c', top: '#6f8a4a', accent: '#c08a4a' },
  castle:  { sky: ['#140a12', '#3a1424'], wall: '#2e1c22', brick: '#544046', brick2: '#463538', top: '#7a6066', accent: '#c0392b' },
  lair:    { sky: ['#12060a', '#3a0e14'], wall: '#2a1216', brick: '#4a2a2e', brick2: '#3c2226', top: '#6a3a3e', accent: '#e0622c' },
};
export const theme = (level) => THEMES[level.theme];

const px = (v) => Math.round(v);
function rect(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(px(x), px(y), px(w), px(h)); }

/* --------------------------------- Décor --------------------------------- */
/** Pré-rend les tuiles du niveau dans un canvas hors écran (dessin unique). */
export function renderTiles(level) {
  const th = theme(level);
  const cv = document.createElement('canvas');
  cv.width = level.cols * T; cv.height = ROWS * T;
  const c = cv.getContext('2d');
  const r = rng(level.seed + 7);
  const at = (x, y) => (x < 0 || y < 0 || x >= level.cols || y >= ROWS ? SOLID : level.grid[y * level.cols + x]);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < level.cols; x++) {
      const v = at(x, y), X = x * T, Y = y * T;
      if (v === SOLID) {
        rect(c, X, Y, T, T, (x + y) % 3 ? th.brick : th.brick2);
        c.fillStyle = 'rgba(0,0,0,.35)';
        c.fillRect(X, Y + 7, T, 1); c.fillRect(X, Y + 15, T, 1);
        c.fillRect(X + ((y % 2) ? 4 : 11), Y, 1, 7); c.fillRect(X + ((y % 2) ? 12 : 3), Y + 8, 1, 7);
        if (r() < 0.12) { c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(X + 2, Y + 2, 5, 3); }
        if (at(x, y - 1) !== SOLID) {
          rect(c, X, Y, T, 2, th.top);
          if (level.theme === 'ruins' && r() < 0.5) rect(c, X + r() * 10, Y - 2, 3 + r() * 5, 3, '#5d7a3a');
        }
        if (at(x, y + 1) !== SOLID && y < ROWS - 1) rect(c, X, Y + T - 2, T, 2, 'rgba(0,0,0,.4)');
      } else if (v === LEDGE) {
        rect(c, X, Y, T, 5, th.top); rect(c, X, Y + 5, T, 2, th.brick2);
        if (x % 2) rect(c, X + 6, Y + 7, 4, 5, th.brick2);
      } else if (v === SPIKE) {
        c.fillStyle = '#b9c0cc';
        for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(X + k * 4, Y + T); c.lineTo(X + k * 4 + 2, Y + 5); c.lineTo(X + k * 4 + 4, Y + T); c.fill(); }
        c.fillStyle = '#7a1830'; c.fillRect(X, Y + T - 2, T, 2);
      }
    }
  }
  return cv;
}

/** Fond en parallaxe : ciel, lune, silhouettes de tours, arches et vitraux. */
export function drawBackground(c, level, camX, t, W, H) {
  const th = theme(level);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // Lune et étoiles (ruines : ciel ouvert)
  c.fillStyle = '#e8e2c8'; c.beginPath(); c.arc(W - 70 - camX * 0.02, 52, 22, 0, Math.PI * 2); c.fill();
  c.fillStyle = th.sky[0]; c.beginPath(); c.arc(W - 62 - camX * 0.02, 46, 20, 0, Math.PI * 2); c.fill();
  for (let k = 0; k < 30; k++) { const sx = ((k * 97 - camX * 0.05) % W + W) % W; rect(c, sx, (k * 37) % 120, 1, 1, k % 5 ? '#8a80a8' : '#fff'); }
  // Tours lointaines
  for (let k = 0; k < 14; k++) {
    c.fillStyle = 'rgba(10,6,20,.85)';
    const bx = k * 90 - (camX * 0.2) % 90, bh = 70 + ((k * 53) % 60);
    c.fillRect(px(bx), H - bh - 40, 34, bh + 40);
    c.beginPath(); c.moveTo(bx - 4, H - bh - 40); c.lineTo(bx + 17, H - bh - 70); c.lineTo(bx + 38, H - bh - 40); c.fill();
    if (k % 3 === 0) { rect(c, bx + 14, H - bh - 20, 5, 8, 'rgba(255,190,90,.5)'); }
  }
  // Arches intérieures avec vitraux (sauf ruines : murs effondrés)
  const off = (camX * 0.5) % 120;
  for (let k = -1; k < 6; k++) {
    const ax = k * 120 - off;
    c.fillStyle = th.wall;
    if (level.theme === 'ruins') { if (k % 2) c.fillRect(px(ax), 80 + (k % 3) * 20, 24, H); continue; }
    c.fillRect(px(ax), 30, 22, H);
    c.fillRect(px(ax + 22), 30, 98, 24);
    c.fillStyle = th.sky[1];
    c.beginPath(); c.moveTo(ax + 50, 150); c.lineTo(ax + 50, 90); c.quadraticCurveTo(ax + 71, 60, ax + 92, 90); c.lineTo(ax + 92, 150); c.fill();
    const hues = [th.accent, '#2f5fa8', '#c9a640'];
    for (let p = 0; p < 3; p++) { c.fillStyle = hues[(p + k + 3) % 3]; c.globalAlpha = 0.55; c.fillRect(px(ax + 54 + p * 12), 95, 10, 50); }
    c.globalAlpha = 1;
    c.fillStyle = th.wall; c.fillRect(px(ax + 70), 85, 2, 65); c.fillRect(px(ax + 50), 118, 42, 2);
    // Torche
    const fl = Math.sin(t * 0.3 + k) * 2;
    rect(c, ax + 9, 120, 4, 12, '#5a3d22');
    c.fillStyle = '#ffb347'; c.beginPath(); c.ellipse(ax + 11, 116 + fl * 0.3, 4, 7 + fl, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,170,70,.08)'; c.beginPath(); c.arc(ax + 11, 118, 34, 0, Math.PI * 2); c.fill();
  }
}

/* -------------------------------- Héros ---------------------------------- */
export function drawHero(c, h, t) {
  if (h.invuln > 0 && Math.floor(t / 3) % 2) return; // clignote quand il est touché
  const x = px(h.x), y = px(h.y), f = h.facing;
  const run = h.onGround && Math.abs(h.vx) > 0.3 ? Math.sin(t * 0.45) : 0;
  c.save();
  c.translate(x + h.w / 2, y);
  c.scale(f, 1);
  // Cape
  c.fillStyle = '#7a1830';
  c.beginPath(); c.moveTo(-3, 6); c.lineTo(-9 - Math.sin(t * 0.25) * 2 - Math.abs(h.vx), 22); c.lineTo(-1, 21); c.fill();
  // Jambes
  rect(c, -4 + run * 2, 15, 3, 9, '#2b2a3a'); rect(c, 1 - run * 2, 15, 3, 9, '#2b2a3a');
  // Corps (armure + tabard)
  rect(c, -5, 6, 10, 10, '#9aa4b8'); rect(c, -2, 7, 4, 9, '#a5203a'); rect(c, -1, 9, 2, 3, '#e3b54a');
  // Tête (heaume)
  rect(c, -4, -1, 8, 8, '#b8c0d0'); rect(c, -1, 2, 5, 1, '#1a1420'); rect(c, -1, -3, 2, 3, '#a5203a');
  // Bras + épée
  if (h.attack > 0) {
    const p = 1 - h.attack / h.attackMax;
    c.strokeStyle = '#f6e7b0'; c.lineWidth = 3; c.globalAlpha = 0.9;
    c.beginPath(); c.arc(6, 10, 16, -1.6 + p * 2.6, -0.6 + p * 2.6); c.stroke();
    c.globalAlpha = 0.35; c.lineWidth = 7; c.beginPath(); c.arc(6, 10, 14, -1.6 + p * 2.2, -0.4 + p * 2.2); c.stroke();
    c.globalAlpha = 1;
    rect(c, 4, 8, 6, 3, '#9aa4b8');
  } else {
    rect(c, 4, 8, 3, 6, '#9aa4b8'); rect(c, 6, 4, 2, 12, '#d8dde8'); rect(c, 5, 12, 4, 1, '#e3b54a');
  }
  c.restore();
}

/* ------------------------------- Monstres -------------------------------- */
const TINT = {
  brigand: '#6b4a2a', cutthroat: '#4a3a3a', mercenary: '#5a5a6a', militia: '#6a6a4a', royalguard: '#2f4f8f', berserker: '#8f2f2f', ghoul: '#5a7a5a',
  crossbow: '#6b4a2a', elitearcher: '#3f6f3f', cultist: '#4a2a6a', swampwitch: '#3f6a3a',
  bear: '#5a3a22', troll: '#4a6a3a', golem: '#7a7a7a', warlord: '#3a3040', raider: '#5a3a22', blackknight: '#1a1a22',
};
function eyes(c, x, y, color = '#ff3b3b') { rect(c, x, y, 2, 2, color); rect(c, x + 4, y, 2, 2, color); }

export function drawEnemy(c, e, t) {
  const x = px(e.x), y = px(e.y), tint = TINT[e.id] || '#5a4a5a';
  c.save();
  if (e.flash > 0) c.filter = 'brightness(2.2)';
  c.translate(x + e.w / 2, y);
  c.scale(e.dir < 0 ? -1 : 1, 1);
  const step = Math.sin(t * 0.3 + e.x) * 1.5;
  switch (e.type) {
    case 'soldier':
      rect(c, -4 + step, 15, 3, 8, '#2a2228'); rect(c, 1 - step, 15, 3, 8, '#2a2228');
      rect(c, -5, 5, 10, 11, tint); rect(c, -4, -2, 8, 8, '#c9a98a'); rect(c, -5, -3, 10, 3, tint);
      eyes(c, -2, 1); rect(c, 5, 6, 2, 10, '#bfc5d0'); rect(c, 4, 4, 4, 3, '#8a8f99');
      break;
    case 'skeleton':
      rect(c, -3 + step, 15, 2, 8, '#e8e2d0'); rect(c, 1 - step, 15, 2, 8, '#e8e2d0');
      rect(c, -1, 5, 2, 10, '#e8e2d0'); for (let k = 0; k < 3; k++) rect(c, -4, 6 + k * 3, 8, 1, '#e8e2d0');
      rect(c, -4, -3, 8, 8, '#f0ead8'); eyes(c, -2, 0, '#2a1a1a'); rect(c, -1, 4, 3, 1, '#2a1a1a');
      break;
    case 'bat': {
      const flap = Math.sin(t * 0.6 + e.x) * 5;
      c.fillStyle = '#3a2048';
      c.beginPath(); c.moveTo(0, 4); c.lineTo(-11, flap); c.lineTo(-6, 6); c.lineTo(0, 6); c.lineTo(6, 6); c.lineTo(11, flap); c.fill();
      rect(c, -3, 2, 6, 6, '#2a1638'); eyes(c, -2, 4, '#ff4040');
      break;
    }
    case 'caster':
      c.fillStyle = tint; c.beginPath(); c.moveTo(-6, 24); c.lineTo(0, -2); c.lineTo(6, 24); c.fill();
      c.fillStyle = '#1a1020'; c.beginPath(); c.arc(0, 3, 4, 0, Math.PI * 2); c.fill(); eyes(c, -2, 2, '#ffd27a');
      c.fillStyle = e.id === 'crossbow' || e.id === 'elitearcher' ? '#8a6a3a' : (e.id === 'cultist' ? '#c07af0' : '#8af07a');
      c.globalAlpha = 0.6 + Math.sin(t * 0.2) * 0.3; c.beginPath(); c.arc(8, 11, 3, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
      break;
    case 'wolf':
      rect(c, -10, 6, 18, 8, '#6a6a72'); rect(c, 6, 2, 8, 7, '#7a7a82'); rect(c, 7, 0, 2, 3, '#6a6a72'); rect(c, 11, 0, 2, 3, '#6a6a72');
      rect(c, 12, 4, 2, 1, '#ffd27a'); rect(c, -14, 6 - step, 5, 2, '#6a6a72');
      rect(c, -8 + step, 13, 2, 6, '#55555c'); rect(c, -3 - step, 13, 2, 6, '#55555c'); rect(c, 2 + step, 13, 2, 6, '#55555c'); rect(c, 6 - step, 13, 2, 6, '#55555c');
      break;
    case 'brute':
      rect(c, -8 + step, 24, 6, 8, '#2a2228'); rect(c, 2 - step, 24, 6, 8, '#2a2228');
      rect(c, -11, 6, 22, 19, tint); rect(c, -7, -4, 14, 11, e.id === 'golem' ? '#8a8a8a' : tint);
      rect(c, -15, 8, 5, 14, tint); rect(c, 10, 8, 5, 14, tint);
      eyes(c, -3, 0, e.id === 'golem' ? '#7af0ff' : '#ff3b3b');
      if (e.id === 'warlord') { rect(c, -7, -7, 14, 3, '#e3b54a'); rect(c, 14, -2, 3, 26, '#d8dde8'); }
      break;
    case 'spider':
      c.strokeStyle = 'rgba(220,220,220,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -(e.y - e.anchorY) - 2); c.lineTo(0, 0); c.stroke();
      c.strokeStyle = '#1a1a1a'; c.lineWidth = 2;
      for (let k = 0; k < 4; k++) { const a = Math.sin(t * 0.4 + k) * 2; c.beginPath(); c.moveTo(0, 6); c.lineTo(-10, 2 + k * 3 + a); c.moveTo(0, 6); c.lineTo(10, 2 + k * 3 - a); c.stroke(); }
      c.fillStyle = '#1a1a1a'; c.beginPath(); c.arc(0, 6, 6, 0, Math.PI * 2); c.fill(); eyes(c, -3, 4);
      break;
    case 'ghost':
      c.globalAlpha = 0.65 + Math.sin(t * 0.15) * 0.15;
      c.fillStyle = '#d8e0f0'; c.beginPath(); c.arc(0, 6, 8, Math.PI, 0); c.lineTo(8, 20);
      for (let k = 3; k >= -4; k--) c.lineTo(k * 2, 20 + ((k + Math.floor(t / 6)) % 2 ? 3 : 0));
      c.fill(); eyes(c, -3, 4, '#1a1a40'); c.globalAlpha = 1;
      break;
    case 'knight':
      rect(c, -4 + step, 16, 3, 8, '#111'); rect(c, 1 - step, 16, 3, 8, '#111');
      rect(c, -6, 4, 12, 13, tint); rect(c, -5, -4, 10, 9, '#2a2a36'); rect(c, -2, 0, 6, 1, '#ff3b3b');
      rect(c, -9, 6, 4, 12, '#3a3a4a'); rect(c, 4, 8, 16, 2, '#bfc5d0');
      if (e.windup > 0) { c.globalAlpha = 0.5; rect(c, -10, -6, 20, 30, '#ff3b3b'); c.globalAlpha = 1; }
      break;
    case 'champion':
      rect(c, -9 + step, 30, 7, 10, '#1a1420'); rect(c, 2 - step, 30, 7, 10, '#1a1420');
      rect(c, -13, 8, 26, 23, '#3a3040'); rect(c, -9, -4, 18, 13, '#4a4256'); rect(c, -9, -8, 18, 4, '#e3b54a');
      rect(c, -5, 1, 12, 2, '#ff3b3b'); rect(c, 13, -10, 4, 44, '#d8dde8'); rect(c, 10, 22, 10, 3, '#e3b54a');
      rect(c, -18, 10, 6, 18, '#5a2a2a');
      break;
    default: rect(c, -6, 0, 12, 20, tint);
  }
  c.restore();
  // Barre de vie
  if (e.hp < e.maxHp && e.type !== 'bat') {
    rect(c, x, y - 6, e.w, 2, '#2a0a0a'); rect(c, x, y - 6, e.w * Math.max(0, e.hp / e.maxHp), 2, '#e04040');
  }
}

/* --------------------------------- Boss ---------------------------------- */
export function drawBoss(c, b, t) {
  const x = px(b.x), y = px(b.y), w = b.w, h = b.h;
  c.save();
  if (b.flash > 0) c.filter = 'brightness(2)';
  c.translate(x + w / 2, y);
  c.scale(b.dir < 0 ? -1 : 1, 1);
  const s = Math.sin(t * 0.08);
  const eye = b.enraged ? '#ff2020' : '#ffd27a';
  switch (b.id) {
    case 'lich':
      c.fillStyle = '#2a1840'; c.beginPath(); c.moveTo(-w / 2, h); c.lineTo(0, 10); c.lineTo(w / 2, h); c.fill();
      c.fillStyle = '#efe8d8'; c.beginPath(); c.arc(0, 16, 12, 0, Math.PI * 2); c.fill();
      eyes(c, -5, 13, '#7af0ff'); rect(c, -12, 2, 24, 4, '#e3b54a'); for (let k = -10; k <= 10; k += 5) rect(c, k, -2, 2, 5, '#e3b54a');
      rect(c, 16, 0, 3, h - 6, '#5a3d22'); c.fillStyle = '#7af0ff'; c.globalAlpha = 0.7 + s * 0.3; c.beginPath(); c.arc(17, 0, 6, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
      break;
    case 'dragon': {
      const wing = s * 12;
      c.fillStyle = '#4a1a14'; c.beginPath(); c.moveTo(-10, 20); c.lineTo(-40, -10 + wing); c.lineTo(-20, 30); c.fill();
      c.fillStyle = '#7a2a1c'; c.beginPath(); c.ellipse(-5, 40, 30, 18, 0, 0, Math.PI * 2); c.fill();
      rect(c, 14, 14, 10, 24, '#7a2a1c'); rect(c, 18, 4, 22, 14, '#8a3220'); rect(c, 36, 12, 8, 4, '#2a0a0a');
      rect(c, 26, 7, 3, 3, eye); rect(c, 20, 0, 3, 5, '#d9c08a');
      c.fillStyle = '#7a2a1c'; c.beginPath(); c.moveTo(-30, 40); c.lineTo(-55, 55 + wing * 0.3); c.lineTo(-28, 50); c.fill();
      rect(c, -20, 52, 8, 12, '#5a1a10'); rect(c, 8, 52, 8, 12, '#5a1a10');
      break;
    }
    case 'hydra':
      c.fillStyle = '#2f5a3a'; c.beginPath(); c.ellipse(0, h - 16, w / 2, 18, 0, Math.PI, 0); c.fill(); rect(c, -w / 2, h - 16, w, 16, '#2f5a3a');
      for (let k = -1; k <= 1; k++) {
        const sway = Math.sin(t * 0.1 + k * 2) * 8;
        c.strokeStyle = '#3f7a4a'; c.lineWidth = 7; c.beginPath(); c.moveTo(k * 12, h - 24); c.quadraticCurveTo(k * 20 + sway, h / 2, k * 14 + sway, 12 + Math.abs(k) * 8); c.stroke();
        rect(c, k * 14 + sway - 6, 6 + Math.abs(k) * 8, 14, 9, '#4f8a5a'); rect(c, k * 14 + sway + 3, 8 + Math.abs(k) * 8, 2, 2, eye);
      }
      break;
    case 'giant':
      rect(c, -14, h - 22, 11, 22, '#4a3a2a'); rect(c, 3, h - 22, 11, 22, '#4a3a2a');
      rect(c, -20, 18, 40, 36, '#7a6a52'); rect(c, -12, 0, 24, 20, '#c9a98a'); eyes(c, -5, 7, eye);
      rect(c, -28, 20 + s * 3, 9, 30, '#c9a98a'); rect(c, 19, 20 - s * 3, 9, 30, '#c9a98a'); rect(c, 22, 44, 8, 26, '#5a3d22');
      break;
    case 'wolflord':
      rect(c, -26, 18, 44, 22, '#3a3a44'); rect(c, 14, 8, 20, 18, '#4a4a54'); rect(c, 16, 2, 5, 8, '#3a3a44'); rect(c, 27, 2, 5, 8, '#3a3a44');
      rect(c, 28, 14, 3, 3, eye); rect(c, 30, 21, 6, 3, '#eee');
      for (let k = 0; k < 4; k++) rect(c, -22 + k * 11 + Math.sin(t * 0.3 + k) * 2, 38, 5, 12, '#2a2a34');
      rect(c, -36, 16 + s * 3, 12, 5, '#3a3a44');
      break;
    case 'spiderqueen':
      c.strokeStyle = '#1a0a1a'; c.lineWidth = 4;
      for (let k = 0; k < 4; k++) { const a = Math.sin(t * 0.25 + k) * 4; c.beginPath(); c.moveTo(0, 30); c.lineTo(-34, 14 + k * 10 + a); c.lineTo(-40, 50); c.moveTo(0, 30); c.lineTo(34, 14 + k * 10 - a); c.lineTo(40, 50); c.stroke(); }
      c.fillStyle = '#2a0a2a'; c.beginPath(); c.ellipse(-8, 32, 20, 16, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3a1240'; c.beginPath(); c.arc(14, 26, 11, 0, Math.PI * 2); c.fill();
      eyes(c, 10, 22, '#ff3b3b'); rect(c, 7, 13, 14, 3, '#e3b54a'); rect(c, 9, 10, 2, 3, '#e3b54a'); rect(c, 14, 9, 2, 4, '#e3b54a'); rect(c, 19, 10, 2, 3, '#e3b54a');
      c.fillStyle = '#c0392b'; c.fillRect(-14, 28, 10, 6);
      break;
    case 'colossus':
      rect(c, -16, h - 18, 12, 18, '#6a6a6a'); rect(c, 4, h - 18, 12, 18, '#6a6a6a');
      rect(c, -22, 18, 44, 34, '#808080'); rect(c, -12, 0, 24, 20, '#909090'); rect(c, -30, 22, 9, 26, '#757575'); rect(c, 21, 22, 9, 26, '#757575');
      c.globalAlpha = 0.6 + s * 0.4; rect(c, -6, 8, 12, 3, '#7af0ff'); rect(c, -2, 26, 4, 16, '#7af0ff'); rect(c, -10, 32, 20, 3, '#7af0ff'); c.globalAlpha = 1;
      if (b.shield > 0) { c.strokeStyle = 'rgba(122,240,255,.8)'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, h / 2, w / 2 + 8, h / 2 + 6, 0, 0, Math.PI * 2); c.stroke(); }
      break;
    case 'headless':
      rect(c, -30, 30, 50, 18, '#1a1a1a'); rect(c, 16, 22, 16, 12, '#1a1a1a'); rect(c, 28, 26, 3, 3, '#ff6020');
      for (let k = 0; k < 4; k++) rect(c, -26 + k * 13, 46, 5, 14 + Math.sin(t * 0.35 + k) * 2, '#111');
      rect(c, -8, 4, 16, 28, '#2a2a36'); rect(c, -10, 2, 20, 4, '#4a4a56');
      c.fillStyle = '#ff7a20'; c.globalAlpha = 0.8; c.beginPath(); c.ellipse(0, -2 + s * 2, 5, 9, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
      rect(c, 6, 14, 34, 3, '#bfc5d0');
      break;
    case 'witch':
      c.fillStyle = '#1f3a2a'; c.beginPath(); c.moveTo(-18, h - 6 + s * 4); c.lineTo(0, 14); c.lineTo(18, h - 6 - s * 4); c.fill();
      c.fillStyle = '#c9e0b0'; c.beginPath(); c.arc(0, 16, 8, 0, Math.PI * 2); c.fill(); eyes(c, -4, 14, '#8af07a');
      c.fillStyle = '#1a1a1a'; c.beginPath(); c.moveTo(-14, 10); c.lineTo(4, -18); c.lineTo(14, 10); c.fill();
      for (let k = 0; k < 3; k++) { const a = t * 0.08 + k * 2.1; c.fillStyle = '#8af07a'; c.globalAlpha = 0.8; c.beginPath(); c.arc(Math.cos(a) * 26, 30 + Math.sin(a) * 14, 4, 0, Math.PI * 2); c.fill(); }
      c.globalAlpha = 1;
      break;
    case 'kraken':
      c.fillStyle = '#20406a'; c.fillRect(-w / 2 - 30, h - 10, w + 60, 12);
      for (let k = -2; k <= 2; k++) {
        const sw = Math.sin(t * 0.12 + k) * 10;
        c.strokeStyle = '#7a3a6a'; c.lineWidth = 6; c.beginPath(); c.moveTo(k * 12, h - 8); c.quadraticCurveTo(k * 22 + sw, h - 40, k * 18 - sw, h - 70 + Math.abs(k) * 10); c.stroke();
      }
      c.fillStyle = '#8a4a7a'; c.beginPath(); c.ellipse(0, h - 30, 26, 30, 0, Math.PI, 0); c.fill();
      rect(c, -12, h - 42, 7, 6, eye); rect(c, 5, h - 42, 7, 6, eye);
      break;
    default: rect(c, -w / 2, 0, w, h, '#552');
  }
  c.restore();
}

/* ------------------------- Objets, projectiles, porte --------------------- */
export function drawCandle(c, k, t) {
  const x = px(k.x), y = px(k.y);
  rect(c, x + 2, y + 6, 4, 8, '#d9cfb0'); rect(c, x, y + 13, 8, 2, '#8a6a3a');
  c.fillStyle = '#ffcf5a'; c.beginPath(); c.ellipse(x + 4, y + 3 + Math.sin(t * 0.4 + x) * 0.6, 2, 4, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,200,90,.12)'; c.beginPath(); c.arc(x + 4, y + 4, 12, 0, Math.PI * 2); c.fill();
}

export function drawPickup(c, p, t) {
  const x = px(p.x), y = px(p.y + Math.sin(t * 0.15 + p.x) * 1.5);
  if (p.kind === 'heart') { c.fillStyle = '#e0407a'; c.beginPath(); c.arc(x + 2, y + 2, 2.5, 0, Math.PI * 2); c.arc(x + 6, y + 2, 2.5, 0, Math.PI * 2); c.fill(); c.beginPath(); c.moveTo(x - 0.5, y + 3); c.lineTo(x + 4, y + 8); c.lineTo(x + 8.5, y + 3); c.fill(); }
  else if (p.kind === 'coin') { c.fillStyle = '#f2c94c'; c.beginPath(); c.ellipse(x + 4, y + 4, 3.5 * Math.abs(Math.cos(t * 0.1 + x)) + 0.8, 4, 0, 0, Math.PI * 2); c.fill(); }
  else if (p.kind === 'meat') { rect(c, x, y + 2, 8, 6, '#a0522d'); rect(c, x + 6, y + 3, 4, 2, '#f0e6d0'); }
}

export function drawProjectile(c, p, t) {
  const x = px(p.x), y = px(p.y);
  c.save();
  switch (p.kind) {
    case 'axe':
      c.translate(x, y); c.rotate(t * 0.4 * (p.vx < 0 ? -1 : 1));
      rect(c, -1, -6, 2, 12, '#8a6a3a'); c.fillStyle = '#d8dde8'; c.beginPath(); c.moveTo(1, -6); c.lineTo(7, -3); c.lineTo(1, 1); c.fill();
      break;
    case 'bone': c.translate(x, y); c.rotate(t * 0.3); rect(c, -5, -1, 10, 2, '#f0ead8'); rect(c, -6, -2, 2, 4, '#f0ead8'); rect(c, 4, -2, 2, 4, '#f0ead8'); break;
    case 'fire': c.fillStyle = '#ff8a2a'; c.beginPath(); c.arc(x, y, p.r, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(x, y, p.r * 0.5, 0, Math.PI * 2); c.fill(); break;
    case 'bolt': rect(c, x - 6, y - 1, 12, 2, '#c9a640'); break;
    case 'drain': c.fillStyle = '#8af07a'; c.globalAlpha = 0.8; c.beginPath(); c.arc(x, y, p.r + Math.sin(t * 0.5), 0, Math.PI * 2); c.fill(); break;
    case 'wave': c.fillStyle = '#c9a98a'; c.beginPath(); c.moveTo(x - 8, y + 6); c.lineTo(x, y - 8); c.lineTo(x + 8, y + 6); c.fill(); break;
    default: c.fillStyle = '#fff'; c.fillRect(x - 2, y - 2, 4, 4);
  }
  c.restore();
}

export function drawDoor(c, d, t) {
  const x = px(d.x), y = px(d.y);
  rect(c, x - 4, y - 4, 32, 52, '#2a2030');
  c.fillStyle = d.locked ? '#3a1a1a' : '#4a3018'; c.beginPath(); c.moveTo(x, y + 48); c.lineTo(x, y + 10); c.quadraticCurveTo(x + 12, y - 6, x + 24, y + 10); c.lineTo(x + 24, y + 48); c.fill();
  if (d.locked) { c.strokeStyle = '#8a8f99'; c.lineWidth = 2; for (let k = 4; k < 24; k += 6) { c.beginPath(); c.moveTo(x + k, y + 6); c.lineTo(x + k, y + 48); c.stroke(); } }
  else { c.fillStyle = `rgba(255,210,122,${0.35 + Math.sin(t * 0.1) * 0.2})`; c.fillRect(x + 4, y + 14, 16, 34); }
}
