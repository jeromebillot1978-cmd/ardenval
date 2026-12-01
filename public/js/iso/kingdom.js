/**
 * ============================================================================
 *  ARDENVAL — Royaume vivant en vue isométrique (canvas 2D, 100 % procédural)
 * ============================================================================
 *  • Grille 16 × 16 losanges, rivière animée, routes reliant chaque bâtiment
 *    à l'Hôtel de ville, arbres et rochers selon la saison.
 *  • 15 bâtiments dessinés en volumes ombrés ; ils GRANDISSENT par paliers
 *    (niv. 1, 10, 20) : étages, tours, bannières, dorures.
 *  • Chantiers avec échafaudages et grue ; parcelles vides signalées.
 *  • Habitants qui circulent sur les routes (nombre selon la population).
 *  • Cycle jour/nuit à l'heure réelle : ciel, ombres portées orientées selon
 *    le soleil, fenêtres et torches qui s'allument, lucioles.
 *  • Saisons réelles (couleur du sol, feuillage, neige sur les toits).
 *  • Météo (déterministe par heure) : beau, nuageux, pluie, neige, brouillard,
 *    orage avec éclairs. Fumées, étincelles de la forge, cristaux lumineux,
 *    moulin et scie qui tournent, fontaine, orbe de la tour des mages.
 *  Le rendu s'arrête quand la vue n'est plus affichée (économie de batterie).
 * ============================================================================
 */
const GW = 16, GH = 16;
let cv, c, W = 0, H = 0, DPR = 1, TW = 64, TH = 32, OX = 0, OY = 0;
let game = null, running = false, lastFrame = 0, onPick = null, hover = null;
/** Qualité adaptative : 60 i/s visés ; si l'appareil peine (> 14 ms par image), 30 i/s et moins d'effets. */
const LITE = typeof document !== 'undefined' && document.documentElement.classList.contains('lite');
// Mode allégé (Safari, mobile, petites machines) : 30 images/s au plus.
const perf = { interval: LITE ? 1000 / 30 : 1000 / 60, avg: 8, low: LITE, samples: 0 };
let onScreen = true;
let ground = null, groundKey = '';
let walkers = [], particles = [], lights = [], emissive = [];
let objects = [];

/* ------------------------------- Outils ---------------------------------- */
const hash = (a, b = 0) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const P = (gx, gy, z = 0) => [OX + (gx - gy) * TW / 2, OY + (gx + gy) * TH / 2 - z * (TW / 64)];
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * k)), g = Math.min(255, Math.round(((n >> 8) & 255) * k)), b = Math.min(255, Math.round((n & 255) * k));
  return `rgb(${r},${g},${b})`;
};
function poly(pts, fill, stroke) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
}
const tier = (l) => (l >= 20 ? 3 : l >= 10 ? 2 : l >= 1 ? 1 : 0);

/* --------------------------- Temps, saison, météo ------------------------ */
function env(now) {
  const d = new Date(now);
  // Première heure de jeu : toujours en plein jour (premier écran lisible).
  const fresh = game?.createdAt && now - game.createdAt < 3600000;
  const hour = fresh ? 13 : d.getHours() + d.getMinutes() / 60;
  const m = d.getMonth();
  const season = m >= 2 && m <= 4 ? 'spring' : m >= 5 && m <= 7 ? 'summer' : m >= 8 && m <= 10 ? 'autumn' : 'winter';
  // Lumière du jour : 0 la nuit, 1 en plein jour (aube 6-8 h, crépuscule 18-20 h 30).
  const day = hour < 5.5 || hour > 21 ? 0 : hour < 8 ? (hour - 5.5) / 2.5 : hour > 18.5 ? (21 - hour) / 2.5 : 1;
  const dusk = Math.max(0, 1 - Math.abs(hour - 19.3) / 1.4) + Math.max(0, 1 - Math.abs(hour - 6.8) / 1.2);
  const roll = hash(Math.floor(now / 3600000), 77);
  let weather = roll < 0.55 ? 'clear' : roll < 0.75 ? 'cloudy' : roll < 0.9 ? 'rain' : roll < 0.96 ? 'fog' : 'storm';
  if (season === 'winter' && (weather === 'rain' || weather === 'storm')) weather = 'snow';
  // Soleil : de l'est (matin) vers l'ouest (soir) → direction des ombres.
  const sunT = Math.min(1, Math.max(0, (hour - 6) / 14));
  return { hour, day, dusk: Math.min(1, dusk), season, weather, sunT };
}
const SEASON_GROUND = { spring: ['#6fae4c', '#78b553'], summer: ['#7ba23d', '#86ad45'], autumn: ['#9a9a44', '#a7a04c'], winter: ['#dfe7ee', '#e9eff4'] };
const LEAF = { spring: ['#5fae4a', '#f2b6c9'], summer: ['#3f8a35', '#4d9a3c'], autumn: ['#d9822b', '#c4492b'], winter: [null, null] };
export const WEATHER_LABEL = { clear: '☀️ Beau temps', cloudy: '⛅ Nuageux', rain: '🌧️ Pluie', snow: '🌨️ Neige', fog: '🌫️ Brouillard', storm: '⛈️ Orage' };
export const SEASON_LABEL = { spring: '🌸 Printemps', summer: '☀️ Été', autumn: '🍂 Automne', winter: '❄️ Hiver' };

/* ------------------------------- Plan du royaume ------------------------- */
// [x, y, taille] du centre de chaque parcelle (en cases)
const PLOTS = {
  townhall: [8, 7.5, 2.3], houses: [5.2, 9.6, 2.2], sawmill: [3.2, 4.2, 1.6], quarry: [11.8, 2.8, 1.8], farm: [3, 12.6, 2.6],
  ironmine: [13.2, 5.8, 1.5], crystalmine: [13.4, 9.6, 1.5], market: [9.6, 10.8, 1.8], barracks: [10.8, 5.2, 1.9], academy: [5.4, 5.6, 1.7],
  forge: [11, 8.2, 1.3], tavern: [7.4, 11.6, 1.5], magetower: [3.6, 7.8, 1.2], workshop: [12, 12.6, 1.8],
};
const RIVER = (x) => 14.4 + Math.sin(x * 0.55) * 0.9;
const isWater = (x, y) => y + 0.5 > RIVER(x + 0.5) && y < RIVER(x + 0.5) + 1.3;
const ROAD_PATHS = Object.entries(PLOTS).filter(([id]) => id !== 'townhall').map(([id, [x, y]]) => {
  const [tx, ty] = PLOTS.townhall;
  const midX = Math.round(x) + 0.5, endY = Math.round(y) + 0.5;
  return { id, pts: [[tx + 0.5, ty + 1.6], [tx + 0.5, endY], [midX, endY]] };
});
ROAD_PATHS.push({ id: 'gate', pts: [[PLOTS.townhall[0] + 0.5, PLOTS.townhall[1] + 1.6], [8.5, 13.5], [8.5, 15.9]] });
const roadTiles = new Set();
for (const r of ROAD_PATHS) {
  for (let k = 0; k < r.pts.length - 1; k++) {
    const [x0, y0] = r.pts[k], [x1, y1] = r.pts[k + 1];
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2) + 1;
    for (let s = 0; s <= n; s++) roadTiles.add(`${Math.floor(x0 + (x1 - x0) * s / n)},${Math.floor(y0 + (y1 - y0) * s / n)}`);
  }
}
const nearPlot = (x, y) => Object.values(PLOTS).some(([px, py, s]) => Math.abs(x + 0.5 - px) < s / 2 + 0.6 && Math.abs(y + 0.5 - py) < s / 2 + 0.6);
const TREES = [];
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
  if (roadTiles.has(`${x},${y}`) || isWater(x, y) || nearPlot(x, y)) continue;
  const edge = Math.min(x, y, GW - 1 - x, GH - 1 - y);
  const p = edge <= 1 ? 0.75 : edge <= 3 ? 0.35 : 0.12;
  if (hash(x, y) < p) TREES.push({ gx: x + 0.3 + hash(y, x) * 0.4, gy: y + 0.3 + hash(x + 9, y) * 0.4, kind: hash(x * 3, y) < 0.45 ? 'pine' : 'oak', s: 0.8 + hash(x, y * 7) * 0.5 });
}

/* ------------------------------- Taille ---------------------------------- */
function resize() {
  // Mode allégé sur grand écran (tablette) : résolution interne réduite.
  DPR = LITE && cv.clientWidth > 700 ? 0.75 : perf.low ? 1 : Math.min(2, window.devicePixelRatio || 1);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  TW = Math.min((W * 0.98) / GW * 1.0, (H * 0.98) / GH * 2) ; TH = TW / 2;
  OX = W / 2; OY = (H - GH * TH) / 2 + TH * 0.4;
  groundKey = '';
}

/* ------------------------------- Sol (statique) -------------------------- */
function buildGround(e) {
  const key = `${W}x${H}:${e.season}`;
  if (key === groundKey) return;
  groundKey = key;
  ground = document.createElement('canvas');
  ground.width = cv.width; ground.height = cv.height;
  const g = ground.getContext('2d');
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const prev = c; c = g;
  // Socle (falaise) du plateau
  const [a, b, d, f] = [P(0, 0), P(GW, 0), P(GW, GH), P(0, GH)];
  poly([f, d, [d[0], d[1] + TH * 0.9], [f[0], f[1] + TH * 0.9]], '#5b4632');
  poly([d, b, [b[0], b[1] + TH * 0.9], [d[0], d[1] + TH * 0.9]], '#463626');
  const [g1, g2] = SEASON_GROUND[e.season];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const pts = [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)];
    let col = (x + y) % 2 ? g1 : g2;
    if (isWater(x, y)) col = e.season === 'winter' ? '#b9d4e6' : '#3c7fb0';
    else if (roadTiles.has(`${x},${y}`)) col = e.season === 'winter' ? '#cfc6b8' : '#b89a6a';
    poly(pts, col);
    if (!isWater(x, y) && !roadTiles.has(`${x},${y}`)) {
      // Touffes d'herbe / fleurs / pierres
      for (let k = 0; k < 3; k++) {
        const hx = hash(x * 7 + k, y * 3), hy = hash(y * 5 + k, x);
        const [px, py] = P(x + hx, y + hy);
        g.fillStyle = e.season === 'winter' ? 'rgba(180,195,210,.5)' : e.season === 'spring' && k === 0 && hx > 0.6 ? ['#f7d5e0', '#fff4a8', '#d8c6ff'][(x + y) % 3] : 'rgba(40,70,20,.25)';
        g.fillRect(px, py, 2, 2);
      }
    }
  }
  // Bordures de route (pavés)
  g.strokeStyle = 'rgba(80,60,30,.25)';
  for (const t of roadTiles) {
    const [x, y] = t.split(',').map(Number);
    if (x < 0 || y < 0 || x >= GW || y >= GH || isWater(x, y)) continue;
    const [px, py] = P(x + 0.5, y + 0.5);
    g.beginPath(); g.ellipse(px, py, TW * 0.12, TH * 0.12, 0, 0, Math.PI * 2); g.stroke();
  }
  // Pont sur la rivière (sortie du château)
  const bx = 8, by = Math.floor(RIVER(8.5));
  for (let k = 0; k < 3; k++) {
    if (!isWater(bx, by - 1 + k)) continue;
    poly([P(bx + 0.15, by - 1 + k), P(bx + 0.85, by - 1 + k), P(bx + 0.85, by + k), P(bx + 0.15, by + k)], '#8a6239', '#5a3d22');
  }
  c = prev;
}

/* ------------------------------- Primitives 3D --------------------------- */
/** Boîte isométrique centrée en (gx, gy), largeur w (x), profondeur d (y), hauteur h, altitude z. */
function box(gx, gy, w, d, h, col, z = 0) {
  const x0 = gx - w / 2, x1 = gx + w / 2, y0 = gy - d / 2, y1 = gy + d / 2;
  poly([P(x0, y1, z), P(x1, y1, z), P(x1, y1, z + h), P(x0, y1, z + h)], shade(col, 0.82));
  poly([P(x1, y0, z), P(x1, y1, z), P(x1, y1, z + h), P(x1, y0, z + h)], shade(col, 0.64));
  poly([P(x0, y0, z + h), P(x1, y0, z + h), P(x1, y1, z + h), P(x0, y1, z + h)], shade(col, 1.0));
  return { x0, x1, y0, y1, z, h };
}
/** Point sur une face : 'L' (face y = y1) ou 'R' (face x = x1), u ∈ [0,1] le long, v ∈ [0,1] en hauteur. */
function faceP(b, face, u, v) {
  return face === 'L' ? P(b.x0 + (b.x1 - b.x0) * u, b.y1, b.z + b.h * v) : P(b.x1, b.y0 + (b.y1 - b.y0) * u, b.z + b.h * v);
}
function windows(b, face, n, row = 0.55, size = 0.22, night = false) {
  for (let i = 0; i < n; i++) {
    const u0 = (i + 0.5) / n - 0.09, u1 = u0 + 0.18;
    const pts = [faceP(b, face, u0, row), faceP(b, face, u1, row), faceP(b, face, u1, row + size), faceP(b, face, u0, row + size)];
    poly(pts, night ? '#2a1d10' : '#3a3f4a');
    emissive.push(pts);
  }
}
function door(b, face = 'L', u = 0.5, col = '#5a3a1e') {
  poly([faceP(b, face, u - 0.12, 0), faceP(b, face, u + 0.12, 0), faceP(b, face, u + 0.12, 0.45), faceP(b, face, u - 0.12, 0.45)], col);
}
function gable(gx, gy, w, d, z, h, col, snow, axis = 'x') {
  const x0 = gx - w / 2, x1 = gx + w / 2, y0 = gy - d / 2, y1 = gy + d / 2;
  if (axis === 'x') {
    const r0 = P(x0, gy, z + h), r1 = P(x1, gy, z + h);
    poly([P(x0, y1, z), P(x1, y1, z), r1, r0], snow ? '#eef3f7' : shade(col, 0.9));
    poly([P(x1, y0, z), P(x1, y1, z), r1], snow ? '#cfd9e2' : shade(col, 0.6));
    poly([P(x0, y0, z), P(x1, y0, z), r1, r0], snow ? '#f8fbfd' : shade(col, 1.05));
  } else {
    const r0 = P(gx, y0, z + h), r1 = P(gx, y1, z + h);
    poly([P(x0, y1, z), P(x1, y1, z), r1], snow ? '#dde6ee' : shade(col, 0.78));
    poly([P(x1, y0, z), P(x1, y1, z), r1, r0], snow ? '#e6edf3' : shade(col, 0.66));
    poly([P(x0, y0, z), P(x0, y1, z), r1, r0], snow ? '#f8fbfd' : shade(col, 1.05));
  }
}
function pyramid(gx, gy, w, d, z, h, col, snow) {
  const x0 = gx - w / 2, x1 = gx + w / 2, y0 = gy - d / 2, y1 = gy + d / 2, top = P(gx, gy, z + h);
  poly([P(x0, y1, z), P(x1, y1, z), top], snow ? '#e3eaf0' : shade(col, 0.85));
  poly([P(x1, y0, z), P(x1, y1, z), top], snow ? '#cdd8e1' : shade(col, 0.62));
}
function tower(gx, gy, r, h, col, roof, snow, z = 0) {
  const [bx, by] = P(gx, gy, z), [, ty] = P(gx, gy, z + h);
  const rx = r * TW / 2, ry = r * TH / 2;
  c.fillStyle = shade(col, 0.75); c.fillRect(bx - rx, ty, rx * 2, by - ty);
  c.fillStyle = shade(col, 0.6); c.fillRect(bx, ty, rx, by - ty);
  c.beginPath(); c.ellipse(bx, by, rx, ry, 0, 0, Math.PI); c.fillStyle = shade(col, 0.68); c.fill();
  c.beginPath(); c.ellipse(bx, ty, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = shade(col, 0.95); c.fill();
  if (roof) {
    c.beginPath(); c.moveTo(bx - rx * 1.25, ty); c.lineTo(bx + rx * 1.25, ty); c.lineTo(bx, ty - rx * 2.4); c.closePath();
    c.fillStyle = snow ? '#eef3f7' : roof; c.fill();
    c.beginPath(); c.moveTo(bx, ty); c.lineTo(bx + rx * 1.25, ty); c.lineTo(bx, ty - rx * 2.4); c.closePath();
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fill();
  }
  return [bx, ty - (roof ? rx * 2.4 : 0)];
}
function flag(x, y, t, col) {
  c.strokeStyle = '#3a2a1a'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - TW * 0.28); c.stroke();
  const w = TW * 0.16, wave = Math.sin(t / 250 + x) * TW * 0.02;
  c.beginPath(); c.moveTo(x, y - TW * 0.28); c.quadraticCurveTo(x + w / 2, y - TW * 0.28 + wave, x + w, y - TW * 0.25);
  c.quadraticCurveTo(x + w / 2, y - TW * 0.2 - wave, x, y - TW * 0.2); c.closePath(); c.fillStyle = col; c.fill();
}
function smoke(x, y, rate, dark = false) {
  if (Math.random() < rate) particles.push({ k: 'smoke', x, y, vx: 0.1 + Math.random() * 0.15, vy: -0.35 - Math.random() * 0.2, r: TW * 0.04, life: 1, dark });
}
function light(x, y, r, col) { lights.push({ x, y, r, col }); }

/* ------------------------------- Bâtiments ------------------------------- */
const STONE = '#a49a8c', TIMBER = '#b88a58', PLASTER = '#e8dcc0', RED = '#a8402e', BLUE = '#3e5f9c', SLATE = '#5d6470';

function plotBase(gx, gy, s) {
  poly([P(gx - s / 2, gy - s / 2), P(gx + s / 2, gy - s / 2), P(gx + s / 2, gy + s / 2), P(gx - s / 2, gy + s / 2)], 'rgba(120,90,50,.35)');
}
function emptyPlot(gx, gy, s) {
  plotBase(gx, gy, s * 0.7);
  const [x, y] = P(gx, gy);
  c.strokeStyle = '#6b4a2b'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - TW * 0.25); c.stroke();
  c.fillStyle = '#c9a66b'; c.fillRect(x - TW * 0.1, y - TW * 0.3, TW * 0.2, TW * 0.1);
}
function construction(gx, gy, s, t, job) {
  const b = box(gx, gy, s * 0.6, s * 0.6, 16, '#b9a58a');
  c.strokeStyle = '#7a5a34'; c.lineWidth = 1.5;
  for (const u of [0, 0.5, 1]) { const [x0, y0] = faceP({ ...b, h: 29 }, 'L', u, 0); const [x1, y1] = faceP({ ...b, h: 29 }, 'L', u, 1); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  for (const u of [0, 0.5, 1]) { const [x0, y0] = faceP({ ...b, h: 29 }, 'R', u, 0); const [x1, y1] = faceP({ ...b, h: 29 }, 'R', u, 1); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  // Grue
  const [cx, cy] = P(gx + s * 0.35, gy - s * 0.35);
  c.strokeStyle = '#d9a43a'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - TW * 0.8); c.stroke();
  const ang = Math.sin(t / 1400) * 0.6;
  c.beginPath(); c.moveTo(cx, cy - TW * 0.8); c.lineTo(cx - Math.cos(ang) * TW * 0.5, cy - TW * 0.8 + Math.sin(ang) * TW * 0.1); c.stroke();
  // Barre de progression
  if (job) {
    const p = Math.min(1, Math.max(0, (Date.now() - job.start) / (job.end - job.start)));
    const [bx, by] = P(gx, gy, 58);
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(bx - TW * 0.35, by, TW * 0.7, 5);
    c.fillStyle = '#e3b54a'; c.fillRect(bx - TW * 0.35, by, TW * 0.7 * p, 5);
  }
  if (Math.random() < 0.05) particles.push({ k: 'dust', x: cx, y: cy - 4, vx: (Math.random() - 0.5) * 0.4, vy: -0.2, r: 2, life: 1 });
}

function drawBuilding(id, lvl, gx, gy, s, e, t) {
  const T = tier(lvl), snow = e.season === 'winter', night = e.day < 0.5;
  const k = 0.8 + 0.12 * T; // échelle selon le palier
  const U = 64; // unité de hauteur (pixels à l'échelle de référence, convertis par P())
  switch (id) {
    case 'townhall': {
      plotBase(gx, gy, s);
      const w = s * 0.55 * k;
      const keep = box(gx, gy, w, w, U * (0.55 + 0.2 * T), T >= 3 ? '#c8bfae' : STONE);
      windows(keep, 'L', 2, 0.55, 0.18, night); windows(keep, 'R', 2, 0.55, 0.18, night); door(keep, 'L', 0.5, '#4a2e17');
      pyramid(gx, gy, w * 1.05, w * 1.05, keep.h, U * 0.45, T >= 3 ? '#2d4f8f' : RED, snow);
      const [fx, fy] = P(gx, gy, keep.h + U * 0.45); flag(fx, fy, t, '#e3b54a');
      if (T >= 2) {
        const off = w * 0.62;
        for (const [dx, dy] of T >= 3 ? [[-off, -off], [off, -off], [-off, off], [off, off]] : [[-off, off], [off, -off]]) {
          const [tx, ty] = tower(gx + dx, gy + dy, 0.22, U * (0.6 + 0.15 * T), STONE, T >= 3 ? '#2d4f8f' : RED, snow);
          flag(tx, ty, t, T >= 3 ? '#e3b54a' : '#8b1e24');
        }
      }
      const [lx, ly] = P(gx, gy + w / 2, 6); light(lx, ly, TW * 0.5, 'rgba(255,190,90,.55)');
      break;
    }
    case 'houses': {
      plotBase(gx, gy, s);
      const n = Math.min(9, 1 + Math.floor(lvl / 3));
      const cells = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 1], [1, 2], [2, 2]].slice(0, n).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
      for (const [cx, cy] of cells) {
        const hx = gx - s * 0.33 + cx * s * 0.33, hy = gy - s * 0.33 + cy * s * 0.33;
        const two = hash(cx, cy + lvl) < 0.35 + 0.1 * T;
        const hb = box(hx, hy, s * 0.24, s * 0.22, U * (two ? 0.36 : 0.22), hash(cx * 3, cy) < 0.5 ? PLASTER : '#d9c59a');
        windows(hb, 'L', 1, 0.45, 0.25, night); door(hb, 'R', 0.5);
        gable(hx, hy, s * 0.27, s * 0.25, hb.h, U * 0.16, hash(cx, cy) < 0.5 ? RED : '#7a4a2a', snow, (cx + cy) % 2 ? 'x' : 'y');
        if (hash(cx + 4, cy) < 0.5) { const [sx, sy] = P(hx + s * 0.05, hy - s * 0.05, hb.h + U * 0.2); smoke(sx, sy, night ? 0.04 : 0.015); }
      }
      break;
    }
    case 'sawmill': {
      plotBase(gx, gy, s);
      const b = box(gx - s * 0.1, gy, s * 0.5 * k, s * 0.4, U * 0.28, TIMBER);
      door(b, 'L', 0.35, '#3a2412'); windows(b, 'R', 1, 0.5, 0.25, night);
      gable(gx - s * 0.1, gy, s * 0.55 * k, s * 0.46, b.h, U * 0.2, '#6b4a2b', snow, 'x');
      // Lame de scie qui tourne
      const [sx, sy] = faceP(b, 'R', 0.3, 0.3);
      c.save(); c.translate(sx + 6, sy); c.rotate(t / 120);
      c.fillStyle = '#c9ced6'; c.beginPath();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.lineTo(Math.cos(a) * 7, Math.sin(a) * 7); c.lineTo(Math.cos(a + 0.26) * 5, Math.sin(a + 0.26) * 5); }
      c.fill(); c.restore();
      // Piles de rondins
      for (let i = 0; i < 2 + T; i++) {
        const [lx, ly] = P(gx + s * 0.3, gy - s * 0.25 + i * s * 0.18);
        for (let j = 0; j < 3; j++) { c.fillStyle = '#7a5230'; c.beginPath(); c.ellipse(lx + j * 5 - 5, ly - 3, 5, 3.5, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#d4a974'; c.beginPath(); c.ellipse(lx + j * 5 - 7, ly - 3, 2.5, 2.5, 0, 0, Math.PI * 2); c.fill(); }
      }
      break;
    }
    case 'quarry': {
      const d = s * 0.5;
      poly([P(gx - d, gy - d), P(gx + d, gy - d), P(gx + d, gy + d), P(gx - d, gy + d)], '#7d7466');
      for (let i = 1; i <= 2 + T; i++) {
        const q = d * (1 - i * 0.18);
        poly([P(gx - q, gy - q, -i * 4), P(gx + q, gy - q, -i * 4), P(gx + q, gy + q, -i * 4), P(gx - q, gy + q, -i * 4)], shade('#8f8676', 1 - i * 0.08));
      }
      for (let i = 0; i < 3 + T * 2; i++) box(gx + d * 0.7 - (i % 3) * 0.22, gy - d * 0.6 + Math.floor(i / 3) * 0.25, 0.18, 0.18, U * 0.12, '#bdb5a6');
      if (T >= 2) { const [cx, cy] = P(gx - d * 0.8, gy - d * 0.8); c.strokeStyle = '#6b4a2b'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - U * 0.6); c.lineTo(cx + U * 0.35, cy - U * 0.45); c.stroke(); }
      break;
    }
    case 'farm': {
      const crop = { spring: '#8fcf5a', summer: '#e6c25a', autumn: '#a7834a', winter: '#eef3f7' }[e.season];
      for (const [fx, fy] of [[-0.55, -0.55], [0.1, -0.55], [-0.55, 0.1]].slice(0, 1 + T)) {
        const x0 = gx + fx * s * 0.8, y0 = gy + fy * s * 0.8, w = s * 0.42;
        poly([P(x0, y0), P(x0 + w, y0), P(x0 + w, y0 + w), P(x0, y0 + w)], '#8a6a3e');
        for (let r = 0; r < 5; r++) poly([P(x0 + 0.03, y0 + r * w / 5 + 0.03), P(x0 + w - 0.03, y0 + r * w / 5 + 0.03), P(x0 + w - 0.03, y0 + (r + 0.6) * w / 5), P(x0 + 0.03, y0 + (r + 0.6) * w / 5)], crop);
        if (e.season === 'autumn') { const [hx, hy] = P(x0 + w / 2, y0 + w / 2); c.fillStyle = '#d9b44a'; c.beginPath(); c.arc(hx, hy - 4, 5, Math.PI, 0); c.fill(); }
      }
      const barn = box(gx + s * 0.25, gy + s * 0.25, s * 0.32, s * 0.28, U * 0.25, '#9b3a2a');
      door(barn, 'L', 0.5, '#5a2418');
      gable(gx + s * 0.25, gy + s * 0.25, s * 0.35, s * 0.32, barn.h, U * 0.18, '#5d4a3a', snow, 'y');
      if (T >= 2) {
        const [mx, my] = P(gx + s * 0.35, gy - s * 0.1);
        const mt = box(gx + s * 0.35, gy - s * 0.1, 0.22, 0.22, U * 0.5, PLASTER);
        void mt;
        const [hx, hy] = [mx, my - U * 0.5 * (TW / 64)];
        c.save(); c.translate(hx, hy); c.rotate(t / 900);
        c.fillStyle = '#efe2c4'; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.fillRect(-2, 0, 4, TW * 0.3); }
        c.restore();
      }
      break;
    }
    case 'ironmine': {
      const [bx, by] = P(gx, gy);
      const r = TW * 0.45 * k;
      c.fillStyle = snow ? '#cfd8e0' : '#6e6658'; c.beginPath(); c.moveTo(bx - r, by + 4); c.quadraticCurveTo(bx - r * 0.3, by - r * 1.4, bx + r * 0.2, by - r * 1.1); c.quadraticCurveTo(bx + r * 0.8, by - r * 0.7, bx + r, by + 4); c.closePath(); c.fill();
      c.fillStyle = '#1d1a17'; c.beginPath(); c.arc(bx, by - 2, r * 0.32, Math.PI, 0); c.fill();
      c.strokeStyle = '#6b4a2b'; c.lineWidth = 3; c.beginPath(); c.moveTo(bx - r * 0.34, by - 2); c.lineTo(bx - r * 0.34, by - r * 0.35); c.lineTo(bx + r * 0.34, by - r * 0.35); c.lineTo(bx + r * 0.34, by - 2); c.stroke();
      const cart = (t / 3000) % 1;
      const [cx, cy] = P(gx + 0.2 + cart * 0.5, gy + 0.3 + cart * 0.2);
      c.fillStyle = '#4b4f56'; c.fillRect(cx - 5, cy - 6, 10, 6); c.fillStyle = '#8fa3b8'; c.fillRect(cx - 4, cy - 8, 8, 3);
      light(bx, by - 6, TW * 0.3, 'rgba(255,160,70,.45)');
      if (T >= 2) { const [sx, sy] = tower(gx + s * 0.35, gy - s * 0.2, 0.12, U * 0.55, '#6d6f75', null, false); smoke(sx, sy, 0.06, true); }
      break;
    }
    case 'crystalmine': {
      const [bx, by] = P(gx, gy);
      const r = TW * 0.42 * k;
      c.fillStyle = '#5b5f6e'; c.beginPath(); c.ellipse(bx, by, r, r * 0.5, 0, 0, Math.PI * 2); c.fill();
      const pulse = 0.6 + 0.4 * Math.sin(t / 500);
      for (let i = 0; i < 4 + T * 2; i++) {
        const a = hash(i, 3) * Math.PI * 2, d = hash(i, 9) * r * 0.7;
        const x = bx + Math.cos(a) * d, y = by + Math.sin(a) * d * 0.5, h = 8 + hash(i, 5) * 14 * k;
        c.fillStyle = `rgba(127,216,255,${0.7 + 0.3 * pulse})`;
        c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x, y - h); c.lineTo(x + 3, y); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(x - 1, y - 2); c.lineTo(x, y - h * 0.8); c.lineTo(x + 0.5, y - 2); c.fill();
      }
      light(bx, by - 8, TW * 0.6 * pulse, 'rgba(127,216,255,.5)');
      break;
    }
    case 'market': {
      plotBase(gx, gy, s);
      const colors = ['#c0392b', '#2e86c1', '#d4ac0d', '#27ae60', '#8e44ad', '#e67e22'];
      const n = Math.min(6, 2 + T * 1 + Math.floor(lvl / 6));
      for (let i = 0; i < n; i++) {
        const sx = gx - s * 0.32 + (i % 3) * s * 0.32, sy = gy - s * 0.25 + Math.floor(i / 3) * s * 0.45;
        const st = box(sx, sy, s * 0.2, s * 0.16, U * 0.1, TIMBER);
        const col = colors[i % colors.length];
        poly([P(sx - s * 0.12, sy + s * 0.1, st.h + U * 0.08), P(sx + s * 0.12, sy + s * 0.1, st.h + U * 0.08), P(sx + s * 0.12, sy - s * 0.1, st.h + U * 0.16), P(sx - s * 0.12, sy - s * 0.1, st.h + U * 0.16)], snow ? '#eef3f7' : col);
        const [gx2, gy2] = P(sx, sy, st.h + 2); c.fillStyle = ['#e6c25a', '#8fcf5a', '#c97a4a'][i % 3]; c.fillRect(gx2 - 3, gy2 - 3, 6, 3);
      }
      if (T >= 2) {
        const [fx, fy] = P(gx, gy + s * 0.05);
        c.fillStyle = '#9aa3ad'; c.beginPath(); c.ellipse(fx, fy, TW * 0.16, TH * 0.16, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = e.season === 'winter' ? '#d9ecf7' : '#5aa7d9'; c.beginPath(); c.ellipse(fx, fy - 1, TW * 0.12, TH * 0.12, 0, 0, Math.PI * 2); c.fill();
        if (e.season !== 'winter' && Math.random() < 0.5) particles.push({ k: 'drop', x: fx, y: fy - 10, vx: (Math.random() - 0.5) * 0.6, vy: -0.8, r: 1.5, life: 0.6 });
      }
      break;
    }
    case 'barracks': {
      plotBase(gx, gy, s);
      const b = box(gx, gy - s * 0.1, s * 0.7 * k, s * 0.35, U * (0.25 + 0.06 * T), STONE);
      door(b, 'L', 0.5, '#4a2e17'); windows(b, 'L', 3, 0.6, 0.15, night); windows(b, 'R', 1, 0.6, 0.15, night);
      for (let i = 0; i < 6; i++) box(b.x0 + 0.05 + i * (b.x1 - b.x0) / 6, b.y1 - 0.03, 0.06, 0.06, U * 0.06, STONE, b.h);
      const [fx, fy] = P(gx, gy - s * 0.1, b.h); flag(fx, fy, t, '#8b1e24');
      for (let i = 0; i < 1 + T; i++) {
        const [dx, dy] = P(gx - s * 0.3 + i * 0.35, gy + s * 0.35);
        c.strokeStyle = '#6b4a2b'; c.lineWidth = 2; c.beginPath(); c.moveTo(dx, dy); c.lineTo(dx, dy - 12); c.moveTo(dx - 5, dy - 9); c.lineTo(dx + 5, dy - 9); c.stroke();
        c.fillStyle = '#c9a66b'; c.beginPath(); c.arc(dx, dy - 14, 3, 0, Math.PI * 2); c.fill();
      }
      break;
    }
    case 'academy': {
      plotBase(gx, gy, s);
      const b = box(gx, gy, s * 0.55 * k, s * 0.45 * k, U * 0.3, PLASTER);
      for (let i = 0; i < 4; i++) { const [x0, y0] = faceP(b, 'L', 0.15 + i * 0.23, 0); c.fillStyle = '#fff'; c.fillRect(x0 - 1.5, y0 - b.h * (TW / 64), 3, b.h * (TW / 64)); }
      door(b, 'L', 0.5, '#5a3a1e'); windows(b, 'R', 2, 0.5, 0.2, night);
      const [dx, dy] = P(gx, gy, b.h);
      c.fillStyle = snow ? '#eef3f7' : '#4f7fa8'; c.beginPath(); c.ellipse(dx, dy, TW * 0.18 * k, TW * 0.18 * k, 0, Math.PI, 0); c.fill();
      c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.ellipse(dx - 4, dy - 4, TW * 0.06, TW * 0.08, 0, Math.PI, 0); c.fill();
      if (T >= 2) { c.strokeStyle = '#c9a24a'; c.lineWidth = 3; c.beginPath(); c.moveTo(dx + 4, dy - TW * 0.16); c.lineTo(dx + 14, dy - TW * 0.3); c.stroke(); }
      break;
    }
    case 'forge': {
      plotBase(gx, gy, s);
      const b = box(gx, gy, s * 0.55 * k, s * 0.5, U * 0.24, '#7f776b');
      gable(gx, gy, s * 0.6 * k, s * 0.55, b.h, U * 0.14, SLATE, snow, 'x');
      const [cx, cy] = tower(gx + s * 0.2, gy - s * 0.15, 0.08, U * 0.55, '#6d6f75', null, false);
      smoke(cx, cy, 0.12, true);
      const [ax, ay] = faceP(b, 'L', 0.5, 0.15);
      const fl = 0.7 + 0.3 * Math.sin(t / 90);
      c.fillStyle = `rgba(255,${120 + 60 * fl},40,.95)`; c.fillRect(ax - 5, ay - 6, 10, 7);
      light(ax, ay - 2, TW * 0.55 * fl, 'rgba(255,130,40,.6)');
      if (Math.random() < 0.3) particles.push({ k: 'spark', x: ax, y: ay - 4, vx: (Math.random() - 0.5) * 1.6, vy: -1 - Math.random(), r: 1.2, life: 0.7 });
      break;
    }
    case 'tavern': {
      plotBase(gx, gy, s);
      const b = box(gx, gy, s * 0.55 * k, s * 0.48, U * (0.3 + 0.08 * T), TIMBER);
      windows(b, 'L', 2, 0.6, 0.2, night); windows(b, 'R', 2, 0.6, 0.2, night); door(b, 'L', 0.5, '#3a2412');
      gable(gx, gy, s * 0.6 * k, s * 0.53, b.h, U * 0.2, '#7a4a2a', snow, 'y');
      const [sx, sy] = faceP(b, 'L', 0.92, 0.5);
      c.fillStyle = '#c9a24a'; c.fillRect(sx, sy - 6, 9, 7); c.fillStyle = '#7a4a2a'; c.fillRect(sx + 2, sy - 4, 5, 4);
      const [lx, ly] = faceP(b, 'L', 0.2, 0.45);
      light(lx, ly, TW * 0.4, 'rgba(255,190,90,.6)');
      const [chx, chy] = P(gx - s * 0.1, gy - s * 0.1, b.h + U * 0.25); smoke(chx, chy, 0.05);
      break;
    }
    case 'magetower': {
      plotBase(gx, gy, s);
      const [tx, ty] = tower(gx, gy, 0.22 * k, U * (0.8 + 0.25 * T), '#6d6487', '#5b2a86', snow);
      const orb = 0.6 + 0.4 * Math.sin(t / 400);
      c.fillStyle = `rgba(190,140,255,${0.6 + 0.4 * orb})`; c.beginPath(); c.arc(tx, ty - 6, 4 + T, 0, Math.PI * 2); c.fill();
      light(tx, ty - 6, TW * 0.6 * orb, 'rgba(170,120,255,.6)');
      for (let i = 0; i < 2 + T; i++) { const a = t / 600 + i * 2.1; c.fillStyle = '#d9c4ff'; c.fillRect(tx + Math.cos(a) * 12, ty - 6 + Math.sin(a) * 5, 2, 2); }
      break;
    }
    case 'workshop': {
      plotBase(gx, gy, s);
      const b = box(gx - s * 0.1, gy - s * 0.1, s * 0.45, s * 0.4, U * 0.22, TIMBER);
      gable(gx - s * 0.1, gy - s * 0.1, s * 0.5, s * 0.45, b.h, U * 0.12, '#6b4a2b', snow, 'x');
      const [cx, cy] = P(gx + s * 0.3, gy + s * 0.25);
      c.fillStyle = '#6b4a2b'; c.fillRect(cx - 10, cy - 6, 20, 5);
      c.fillStyle = '#3a2412'; c.beginPath(); c.arc(cx - 7, cy, 3, 0, Math.PI * 2); c.arc(cx + 7, cy, 3, 0, Math.PI * 2); c.fill();
      const arm = -0.9 + Math.max(0, Math.sin(t / 1500)) * 1.2;
      c.strokeStyle = '#8a6239'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, cy - 6); c.lineTo(cx + Math.cos(arm - 1.57) * 18, cy - 6 + Math.sin(arm - 1.57) * 18); c.stroke();
      break;
    }
    default: break;
  }
}

/** Rempart autour du royaume (hauteur selon le niveau). */
function wallSegments(lvl) {
  if (!lvl) return [];
  const segs = [];
  const m = 0.4, M = GW - 0.4;
  for (let i = 0; i < 8; i++) {
    const a = m + (M - m) * i / 8, b = m + (M - m) * (i + 1) / 8;
    segs.push({ k: 'wall', x0: a, y0: m, x1: b, y1: m, depth: a + m });
    segs.push({ k: 'wall', x0: m, y0: a, x1: m, y1: b, depth: m + a });
    if (!(i === 4)) segs.push({ k: 'wall', x0: a, y0: M, x1: b, y1: M, depth: a + M + 0.5 });
    segs.push({ k: 'wall', x0: M, y0: a, x1: M, y1: b, depth: M + a + 0.5 });
  }
  for (const [x, y] of [[m, m], [M, m], [m, M], [M, M], [8.5 - 0.6, M], [8.5 + 0.6, M]]) segs.push({ k: 'wtower', x, y, depth: x + y + 0.6 });
  return segs;
}
function drawWall(o, lvl, e) {
  const h = 64 * (0.12 + 0.012 * lvl), col = lvl >= 20 ? '#c9c0ad' : '#a49a8c', snow = e.season === 'winter';
  if (o.k === 'wtower') {
    const [tx, ty] = tower(o.x, o.y, 0.22, h * 1.7, col, '#8b2e24', snow);
    if (lvl >= 10) flag(tx, ty, Date.now(), '#8b1e24');
    if (e.day < 0.6) light(tx, ty + 6, TW * 0.4, 'rgba(255,170,70,.5)');
    return;
  }
  const t = 0.08;
  const x0 = Math.min(o.x0, o.x1) - (o.x0 === o.x1 ? t : 0), x1 = Math.max(o.x0, o.x1) + (o.x0 === o.x1 ? t : 0);
  const y0 = Math.min(o.y0, o.y1) - (o.y0 === o.y1 ? t : 0), y1 = Math.max(o.y0, o.y1) + (o.y0 === o.y1 ? t : 0);
  box((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, h, col);
}

/* ------------------------------- Végétation ------------------------------ */
function drawTree(tr, e, t) {
  const [x, y] = P(tr.gx, tr.gy);
  const s = TW * 0.16 * tr.s, sway = Math.sin(t / 900 + tr.gx) * (e.weather === 'storm' ? 3 : 1);
  if (tr.kind === 'pine') {
    c.fillStyle = '#5a3d22'; c.fillRect(x - 1.5, y - s * 0.6, 3, s * 0.6);
    for (let i = 0; i < 3; i++) {
      const yy = y - s * 0.4 - i * s * 0.55, w = s * (1 - i * 0.25);
      c.fillStyle = i % 2 ? '#2f5d34' : '#356b3b';
      c.beginPath(); c.moveTo(x - w + sway * i * 0.3, yy); c.lineTo(x + w + sway * i * 0.3, yy); c.lineTo(x + sway * (i + 1) * 0.4, yy - s * 0.9); c.closePath(); c.fill();
      if (e.season === 'winter') { c.fillStyle = '#f2f6f9'; c.beginPath(); c.moveTo(x - w * 0.4, yy - s * 0.5); c.lineTo(x + w * 0.4, yy - s * 0.5); c.lineTo(x + sway * (i + 1) * 0.4, yy - s * 0.9); c.closePath(); c.fill(); }
    }
  } else {
    c.fillStyle = '#5a3d22'; c.fillRect(x - 2, y - s * 1.1, 4, s * 1.1);
    const [l1, l2] = LEAF[e.season];
    if (!l1) {
      c.strokeStyle = '#5a3d22'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(x, y - s); c.lineTo(x - s * 0.6, y - s * 1.8); c.moveTo(x, y - s * 1.2); c.lineTo(x + s * 0.5, y - s * 1.9); c.stroke();
      return;
    }
    c.fillStyle = l1; c.beginPath(); c.arc(x + sway, y - s * 1.5, s * 0.85, 0, Math.PI * 2); c.fill();
    c.fillStyle = l2; c.beginPath(); c.arc(x - s * 0.3 + sway, y - s * 1.75, s * 0.45, 0, Math.PI * 2); c.fill();
    if (e.season === 'autumn' && Math.random() < 0.003) particles.push({ k: 'leaf', x, y: y - s * 1.5, vx: 0.4, vy: 0.3, r: 2, life: 1.5 });
  }
}

/* ------------------------------- Habitants ------------------------------- */
const CLOTHES = ['#8b1e24', '#1f3f8b', '#1f6b3a', '#c79a2b', '#5b2a86', '#6b4a2b', '#2a7f8a'];
function syncWalkers() {
  const want = Math.min(36, Math.max(3, Math.round((game?.villagers || 8) / 4)));
  const active = ROAD_PATHS.filter((r) => r.id === 'gate' || (game?.buildings?.[r.id] || 0) > 0);
  while (walkers.length < want && active.length) {
    const r = active[Math.floor(Math.random() * active.length)];
    walkers.push({ path: r.pts, seg: 0, u: Math.random(), dir: Math.random() < 0.5 ? 1 : -1, speed: 0.0005 + Math.random() * 0.0005, col: CLOTHES[walkers.length % CLOTHES.length], off: (Math.random() - 0.5) * 0.3, soldier: Math.random() < 0.15 });
  }
  walkers.length = Math.min(walkers.length, want);
}
function stepWalker(w, dt) {
  w.u += w.speed * dt * w.dir;
  if (w.u > 1) { w.u = 0; w.seg += 1; if (w.seg >= w.path.length - 1) { w.seg = w.path.length - 2; w.u = 1; w.dir = -1; } }
  if (w.u < 0) { w.u = 1; w.seg -= 1; if (w.seg < 0) { w.seg = 0; w.u = 0; w.dir = 1; } }
  const [x0, y0] = w.path[w.seg], [x1, y1] = w.path[w.seg + 1];
  w.gx = x0 + (x1 - x0) * w.u + w.off; w.gy = y0 + (y1 - y0) * w.u - w.off;
}
function drawWalker(w, t) {
  const [x, y] = P(w.gx, w.gy);
  const s = TW / 64, bob = Math.abs(Math.sin(t / 120 + w.off * 20)) * 1.5 * s;
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, y, 3 * s, 1.5 * s, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3a2a1a'; c.fillRect(x - 1.5 * s, y - 4 * s, 1.2 * s, 4 * s); c.fillRect(x + 0.3 * s, y - 4 * s, 1.2 * s, 4 * s);
  c.fillStyle = w.soldier ? '#9aa3ad' : w.col; c.fillRect(x - 2.5 * s, y - 9 * s - bob, 5 * s, 6 * s);
  c.fillStyle = '#f1c7a5'; c.beginPath(); c.arc(x, y - 11 * s - bob, 2 * s, 0, Math.PI * 2); c.fill();
  if (w.soldier) { c.strokeStyle = '#c9ced6'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 3 * s, y - 13 * s - bob); c.lineTo(x + 3 * s, y - 3 * s); c.stroke(); }
}

/* ------------------------------- Ombres ---------------------------------- */
function buildingShadow(gx, gy, s, h, e) {
  if (e.day < 0.15) return;
  // Le soleil passe de l'est (gauche) à l'ouest : l'ombre tourne à l'opposé.
  const ang = Math.PI * (0.15 + 0.7 * e.sunT);
  const len = h * (0.6 + 1.2 * Math.abs(0.5 - e.sunT));
  const dx = -Math.cos(ang) * len / TW, dy = Math.sin(ang) * len * 0.25 / TW;
  const w = s * 0.32;
  const pts = [P(gx - w, gy - w), P(gx + w, gy - w), P(gx + w + dx, gy - w + dy + len / TW * 0.5), P(gx - w + dx, gy + w + dy + len / TW * 0.5), P(gx - w, gy + w)];
  poly(pts, `rgba(20,15,30,${0.22 * e.day})`);
}

/* ------------------------------- Ciel, météo, lumière -------------------- */
function sky(e, t) {
  const night = 1 - e.day;
  const g = c.createLinearGradient(0, 0, 0, H);
  const top = e.weather === 'storm' ? '#2b2f3a' : e.weather === 'rain' || e.weather === 'snow' ? '#5d6b7a' : e.dusk > 0.3 ? '#4a3a6a' : '#6aa6d9';
  const bot = e.dusk > 0.3 ? '#f0a060' : e.weather === 'clear' ? '#bfe0f5' : '#a9b4bf';
  g.addColorStop(0, night > 0.6 ? '#0c1226' : top);
  g.addColorStop(1, night > 0.6 ? '#1c2440' : bot);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (night > 0.5) for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${0.4 + 0.4 * Math.sin(t / 700 + i)})`; c.fillRect(hash(i, 1) * W, hash(i, 2) * H * 0.4, 1.5, 1.5); }
  if (night > 0.5) { c.fillStyle = '#f3e9c7'; c.beginPath(); c.arc(W * 0.85, H * 0.12, 14, 0, Math.PI * 2); c.fill(); }
  else if (e.weather === 'clear' || e.weather === 'cloudy') {
    const sx = W * (0.1 + 0.8 * e.sunT), sy = H * (0.3 - 0.22 * Math.sin(Math.PI * e.sunT));
    const sg = c.createRadialGradient(sx, sy, 2, sx, sy, 40); sg.addColorStop(0, 'rgba(255,240,180,1)'); sg.addColorStop(1, 'rgba(255,240,180,0)');
    c.fillStyle = sg; c.fillRect(sx - 40, sy - 40, 80, 80);
  }
}
function weatherFx(e, t, dt) {
  const n = Math.round((e.weather === 'rain' ? 4 : e.weather === 'storm' ? 7 : e.weather === 'snow' ? 2 : 0) * (perf.low ? 0.5 : 1));
  for (let i = 0; i < n; i++) {
    particles.push(e.weather === 'snow'
      ? { k: 'snow', x: Math.random() * W, y: -5, vx: 0.2 + Math.random() * 0.3, vy: 0.5 + Math.random() * 0.5, r: 1.5 + Math.random() * 1.5, life: 6 }
      : { k: 'rain', x: Math.random() * W * 1.2, y: -10, vx: -1.5, vy: 7 + Math.random() * 3, r: 1, life: 2 });
  }
  if (e.day < 0.4 && e.season === 'summer' && Math.random() < 0.08) particles.push({ k: 'firefly', x: Math.random() * W, y: H * (0.4 + Math.random() * 0.5), vx: 0, vy: 0, r: 1.5, life: 3 });
  // Nuages (ombres au sol) et oiseaux
  if (e.weather !== 'clear') {
    for (let i = 0; i < 3; i++) {
      const x = ((t / 60 + i * W / 2.5) % (W + 300)) - 150, y = H * (0.3 + 0.2 * i);
      c.fillStyle = `rgba(20,20,40,${e.weather === 'cloudy' ? 0.08 : 0.12})`; c.beginPath(); c.ellipse(x, y, 140, 50, 0, 0, Math.PI * 2); c.fill();
    }
  } else if (e.day > 0.6) {
    for (let i = 0; i < 3; i++) {
      const x = ((t / 25 + i * 60) % (W + 100)) - 50, y = H * 0.12 + i * 8 + Math.sin(t / 400 + i) * 3;
      c.strokeStyle = '#2a2a2a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - 4, y - 2); c.lineTo(x, y); c.lineTo(x + 4, y - 2); c.stroke();
    }
  }
  void dt;
}
function stepParticles(dt) {
  const k = dt / 16;
  for (const p of particles) {
    p.x += p.vx * k; p.y += p.vy * k;
    if (p.k === 'smoke') { p.r += 0.06 * k * (TW / 64); p.life -= 0.006 * k; }
    else if (p.k === 'spark' || p.k === 'drop') { p.vy += 0.06 * k; p.life -= 0.02 * k; }
    else if (p.k === 'leaf') { p.vx = Math.sin(p.y / 10) * 0.6; p.life -= 0.004 * k; }
    else if (p.k === 'firefly') { p.vx = Math.sin(Date.now() / 300 + p.x) * 0.3; p.vy = Math.cos(Date.now() / 400 + p.y) * 0.2; p.life -= 0.005 * k; }
    else if (p.k === 'dust') p.life -= 0.02 * k;
    else p.life -= 0.004 * k;
  }
  particles = particles.filter((p) => p.life > 0 && p.y < H + 20 && p.x > -60 && p.x < W + 60);
  const maxP = perf.low ? 350 : 900;
  if (particles.length > maxP) particles.splice(0, particles.length - maxP);
}
function drawParticles(e) {
  for (const p of particles) {
    switch (p.k) {
      case 'smoke': c.fillStyle = p.dark ? `rgba(60,55,50,${0.35 * p.life})` : `rgba(220,215,205,${0.35 * p.life})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill(); break;
      case 'spark': c.fillStyle = `rgba(255,${150 + Math.random() * 80},60,${p.life})`; c.fillRect(p.x, p.y, 1.5, 1.5); break;
      case 'drop': c.fillStyle = 'rgba(160,210,255,.8)'; c.fillRect(p.x, p.y, 1.5, 1.5); break;
      case 'rain': c.strokeStyle = 'rgba(180,200,230,.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - 2, p.y + 8); c.stroke(); break;
      case 'snow': c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(p.x + Math.sin(p.y / 20) * 3, p.y, p.r, 0, Math.PI * 2); c.fill(); break;
      case 'leaf': c.fillStyle = '#d9822b'; c.fillRect(p.x, p.y, 3, 2); break;
      case 'firefly': c.fillStyle = `rgba(230,255,120,${0.5 + 0.5 * Math.sin(Date.now() / 200 + p.x)})`; c.beginPath(); c.arc(p.x, p.y, 1.8, 0, Math.PI * 2); c.fill(); break;
      case 'dust': c.fillStyle = `rgba(200,180,140,${p.life * 0.6})`; c.beginPath(); c.arc(p.x, p.y, 3, 0, Math.PI * 2); c.fill(); break;
      default: break;
    }
  }
  void e;
}
function lighting(e, t) {
  const night = 1 - e.day;
  if (e.dusk > 0) { c.fillStyle = `rgba(255,120,40,${0.12 * e.dusk})`; c.fillRect(0, 0, W, H); }
  if (night > 0.05) { c.fillStyle = `rgba(10,16,48,${0.55 * night})`; c.fillRect(0, 0, W, H); }
  if (e.weather === 'fog') { c.fillStyle = 'rgba(220,225,230,.35)'; c.fillRect(0, 0, W, H); }
  if (e.weather === 'storm') { const f = hash(Math.floor(t / 180), 5); if (f > 0.985) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(0, 0, W, H); } c.fillStyle = 'rgba(20,20,40,.18)'; c.fillRect(0, 0, W, H); }
  if (night > 0.3) {
    c.globalCompositeOperation = 'lighter';
    for (const pts of emissive) { poly(pts, `rgba(255,200,110,${0.85 * night})`); }
    for (const l of lights) {
      const g = c.createRadialGradient(l.x, l.y, 1, l.x, l.y, l.r);
      g.addColorStop(0, l.col); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = Math.min(1, night * 1.2); c.fillStyle = g; c.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  } else {
    // De jour, seules les lumières très vives restent visibles (forge, cristaux, orbe).
    c.globalCompositeOperation = 'lighter';
    for (const l of lights) if (/130,40|216,255|120,255/.test(l.col)) { const g = c.createRadialGradient(l.x, l.y, 1, l.x, l.y, l.r * 0.6); g.addColorStop(0, l.col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2); }
    c.globalCompositeOperation = 'source-over';
  }
}

/* ------------------------------- Rendu principal ------------------------- */
function frame(ts) {
  if (!running) return;
  if (!cv.isConnected) { running = false; return; }
  requestAnimationFrame(frame);
  // Masqué par le mode action ou hors écran : aucun dessin (économie de batterie et d'images/s).
  if (document.hidden || !onScreen || document.body.classList.contains('action-open') || ts - lastFrame < perf.interval - 2) return;
  const dt = Math.min(100, ts - (lastFrame || ts));
  lastFrame = ts;
  const t0 = performance.now();
  if (cv.clientWidth !== W || cv.clientHeight !== H) resize();
  const now = Date.now(), e = env(now);
  buildGround(e);
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  sky(e, now);
  c.drawImage(ground, 0, 0, W, H);
  // Rivière animée
  for (let x = 0; x < GW; x++) for (let y = 0; y < GH; y++) {
    if (!isWater(x, y) || e.season === 'winter') continue;
    const [px, py] = P(x + 0.5, y + 0.5);
    c.strokeStyle = `rgba(255,255,255,${0.18 + 0.12 * Math.sin(now / 500 + x)})`; c.lineWidth = 1;
    c.beginPath(); c.moveTo(px - TW * 0.2 + Math.sin(now / 700 + y) * 4, py); c.lineTo(px + TW * 0.05 + Math.sin(now / 700 + y) * 4, py - TH * 0.1); c.stroke();
  }
  lights = []; emissive = [];
  const B = game?.buildings || {};
  const queue = game?.queue || [];
  // Ombres d'abord
  for (const [id, [gx, gy, s]] of Object.entries(PLOTS)) if (B[id]) buildingShadow(gx, gy, s, TW * (0.4 + 0.15 * tier(B[id])) * (id === 'magetower' ? 2 : 1), e);
  // Objets triés par profondeur
  objects = [];
  for (const [id, [gx, gy, s]] of Object.entries(PLOTS)) objects.push({ k: 'b', id, gx, gy, s, depth: gx + gy + s * 0.25 });
  for (const tr of TREES) objects.push({ k: 't', tr, depth: tr.gx + tr.gy });
  syncWalkers();
  for (const w of walkers) { stepWalker(w, dt); objects.push({ k: 'w', w, depth: w.gx + w.gy }); }
  for (const s of wallSegments(B.wall || 0)) objects.push(s);
  objects.sort((a, b) => a.depth - b.depth);
  for (const o of objects) {
    if (o.k === 'b') {
      const lvl = B[o.id] || 0, job = queue.find((q) => q.building === o.id);
      if (job) construction(o.gx, o.gy, o.s, now, job);
      else if (lvl > 0) drawBuilding(o.id, lvl, o.gx, o.gy, o.s, e, now);
      else emptyPlot(o.gx, o.gy, o.s);
      if (hover === o.id) { const [hx, hy] = P(o.gx, o.gy); c.strokeStyle = '#f6d27a'; c.lineWidth = 2; c.beginPath(); c.ellipse(hx, hy, o.s * TW * 0.45, o.s * TH * 0.45, 0, 0, Math.PI * 2); c.stroke(); }
    } else if (o.k === 't') drawTree(o.tr, e, now);
    else if (o.k === 'w') drawWalker(o.w, now);
    else drawWall(o, B.wall || 0, e);
  }
  weatherFx(e, now, dt);
  stepParticles(dt);
  drawParticles(e);
  lighting(e, now);
  // Mesure du coût de l'image et ajustement automatique de la qualité.
  const cost = performance.now() - t0;
  perf.avg = perf.avg * 0.92 + cost * 0.08;
  if (++perf.samples > 60) {
    if (!perf.low && perf.avg > 14) { perf.low = true; perf.interval = 1000 / 30; DPR = 1; resize(); }
    else if (perf.low && !LITE && perf.avg < 6) { perf.low = false; perf.interval = 1000 / 60; }
    perf.samples = 0;
  }
}

/* ------------------------------- Interaction ----------------------------- */
function pick(clientX, clientY) {
  const r = cv.getBoundingClientRect();
  const x = clientX - r.left, y = clientY - r.top;
  let best = null, bd = Infinity;
  for (const [id, [gx, gy, s]] of Object.entries(PLOTS)) {
    const [px, py] = P(gx, gy);
    const d = Math.hypot((x - px) / (s * TW * 0.5), (y - (py - TW * 0.25)) / (s * TH * 0.5 + TW * 0.3));
    if (d < 1 && d < bd) { bd = d; best = id; }
  }
  return best;
}

/** Monte le moteur sur un canvas. `onSelect(id)` est appelé au clic sur un bâtiment. */
export function mountIso(canvas, g, onSelect, onHover) {
  cv = canvas; c = cv.getContext('2d'); game = g; onPick = onSelect;
  walkers = []; particles = [];
  resize();
  // Aucun dessin quand le royaume n'est pas visible à l'écran.
  try { new IntersectionObserver((es) => { onScreen = es.some((e) => e.isIntersecting); }).observe(canvas); } catch { onScreen = true; }
  canvas.addEventListener('click', (ev) => { const id = pick(ev.clientX, ev.clientY); if (id) onPick?.(id); });
  canvas.addEventListener('pointermove', (ev) => { const id = pick(ev.clientX, ev.clientY); if (id !== hover) { hover = id; onHover?.(id, ev); } canvas.style.cursor = id ? 'pointer' : 'default'; });
  canvas.addEventListener('pointerleave', () => { hover = null; onHover?.(null); });
  if (!running) { running = true; lastFrame = 0; requestAnimationFrame(frame); }
}
export function updateIso(g) { game = g; }
export function isoEnv() { return env(Date.now()); }
