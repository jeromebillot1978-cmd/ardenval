/**
 * ============================================================================
 *  Vue « Carte du monde » : grande carte interactive (canvas)
 * ============================================================================
 *  - Déplacement à la souris ou au doigt, zoom molette / pincement / boutons
 *  - Brouillard de guerre, cases explorables marquées « ? »
 *  - Terrains dessinés (forêts, montagnes, collines, lacs, rivières, déserts)
 *  - Lieux : villages, ruines, mines, gisements, donjons, camps, châteaux
 *    ennemis, royaumes alliés, boss, pierres des énigmes, trésors
 *  - Mini-carte cliquable, panneau d'actions, fenêtres d'attaque et d'énigme
 * ============================================================================
 */
import { TERRAINS, POI_TYPES, RESOURCE_INFO, UNITS, UNIT_ORDER, ENEMIES, RESOURCES } from '/shared/gameData.js';
import { ABILITIES } from '/shared/content/enemies.js';
import { exploreCost, unitStats, stackPower, distanceFromCastle, formatDuration, heroStats, heroAura, mapCenter } from '/shared/rules.js';
import { armyPicker } from '../armyPicker.js';
import { playBattleScene } from '../battleScene.js';
import { artImage, onArtReady, stackArt, iconSVG, creatureSVG } from '../art/index.js';
import { adButton } from '../rewards.js';
import { fmt, short, costHTML, need, openModal, closeModal, esc, rewardHTML } from '../ui.js';
import { battleHTML } from './reports.js';
import { REGIONS, regionOf, LANDMARKS, MAP_EVENTS, REGION_BOSSES } from '/shared/content/regions.js';

/* ------------------------------- État local ------------------------------ */
let sel = null;                              // case sélectionnée { x, y }
const cam = { x: null, y: null, zoom: 1 };   // centre de la caméra (en cases)
let canvas, mini, ctx2d, mctx, game, actx;
let drag = null;
let march = null; // armée en marche (animation)
const pointers = new Map();

const POI_ICON = (p) => {
  if (p.t === 'resource') return RESOURCE_INFO[p.res].icon;
  if (p.t === 'boss') return p.boss?.icon || '🐉';
  if (p.t === 'camp' && p.done) return '🔥';
  if (p.t === 'village' && p.done) return p.status === 'allied' ? '🤝' : '🏳️';
  if (p.t === 'mine' && p.owned) return '⛏️';
  if (p.t === 'enemy' && p.done) return '🏳️';
  if (p.t === 'secret') return p.done ? '🌟' : '✨';
  if (p.t === 'boss' && p.done) return '💀';
  return POI_TYPES[p.t]?.icon || '❔';
};

/* ------------------------------- Outils ---------------------------------- */
const N = () => game.map.size;
const terrainAt = (i) => game.map.terrain[i];
const poiAt = (i) => game.map.pois.find((p) => p.i === i);
const explored = (i) => terrainAt(i) !== '.';
function frontier(x, y) {
  if (explored(y * N() + x)) return false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, ny = y + dy;
    if ((dx || dy) && nx >= 0 && ny >= 0 && nx < N() && ny < N() && explored(ny * N() + nx)) return true;
  }
  return false;
}
/* ----- Calques d'exploration (lieux uniques, boss, événements, trésors, indices) ----- */
const byI = (arr, i) => (arr || []).find((o) => o.i === i);
const landmarkAt = (i) => byI(game.map.landmarks, i);
const rbossAt = (i) => byI(game.map.regionBosses, i);
const eventAt = (i) => byI(game.map.events, i);
const dbossAt = (i) => (game.map.dailyBoss && game.map.dailyBoss.i === i && !game.map.dailyBoss.done ? game.map.dailyBoss : null);
const treasureAt = (i) => (game.map.treasures || []).includes(i);
const LITE = document.documentElement.classList.contains('lite');
let regionCache = null, hintCache = null, hintSrc = null;
function regionIdx(i) {
  if (!regionCache || regionCache.length !== N() * N()) {
    regionCache = new Array(N() * N());
    for (let k = 0; k < N() * N(); k++) regionCache[k] = regionOf(k % N(), Math.floor(k / N()), N());
  }
  return regionCache[i];
}
function hintAt(i) {
  if (hintSrc !== game.map.hints) { hintSrc = game.map.hints; hintCache = new Map(game.map.hints || []); }
  return hintCache.get(i);
}
const HINTS = {
  glint: { col: '246,210,122', text: 'Des reflets dorés percent la brume… un trésor ?' },
  light: { col: '170,210,255', text: 'Une lueur étrange brille dans la brume : un lieu remarquable se cache ici.' },
  legend: { col: '200,140,255', text: 'Une aura immense pulse dans la brume. Quelque chose de légendaire repose ici.' },
  smoke: { col: '190,180,170', text: 'Des fumées s’élèvent : un camp ou une forteresse occupe ces terres.' },
  roar: { col: '255,90,70', text: 'Un rugissement fait trembler le sol. Une créature redoutable rôde ici.' },
};
const fogDepth = (x, y) => {
  for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < N() && ny < N() && explored(ny * N() + nx)) return r;
  }
  return 4;
};
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Puissance d'une sélection de troupes du joueur (avec héros et aura). */
function sentPower(sent, withHero) {
  let p = 0;
  for (const [u, n] of Object.entries(sent)) if (n > 0) p += stackPower(unitStats(u, game.unitLevels[u], game.bonuses), n);
  p *= 1 + (game.hero.aura || 0);
  if (withHero) p += stackPower(game.hero.stats, 1);
  return Math.round(p);
}
const armyList = (army) => Object.entries(army || {}).filter(([, n]) => n > 0)
  .map(([u, n]) => `<span class="pill unit-chip">${stackArt(u, 26, ENEMIES[u]?.icon || '')} ${fmt(n)} ${ENEMIES[u]?.name || u}</span>`).join(' ');

/** Illustration (image) d'un lieu pour le canvas, ou null si indisponible. */
function poiImage(p) {
  if (p.known) return artImage('poi', 'treasure');
  if (p.t === 'resource') return artImage('resource', p.res);
  if (p.t === 'boss') return artImage('creature', `boss:${p.boss?.id}`);
  return artImage('poi', p.t);
}
/** Petit insigne d'état (lieu conquis, rasé, allié…) dessiné sur l'illustration. */
function poiBadge(p) {
  if (p.t === 'camp' && p.done) return '🔥';
  if (p.t === 'village' && p.done) return p.status === 'allied' ? '🤝' : '🏳️';
  if ((p.t === 'enemy' || p.t === 'mine') && (p.done || p.owned)) return '🏳️';
  if (p.t === 'boss' && p.done) return '💀';
  if (p.t === 'secret' && p.done) return '🌟';
  return null;
}

/* ------------------------------- Dessin ---------------------------------- */
function tileSize() { return (canvas.clientWidth / 13) * cam.zoom; }

function drawTerrain(c, t, px, py, s, x, y) {
  const info = TERRAINS[t];
  const h = hash(x, y);
  c.fillStyle = info.color;
  c.fillRect(px, py, s + 1, s + 1);
  // Variation de teinte
  c.fillStyle = `rgba(${h > 0.5 ? '255,255,255' : '0,0,0'},${0.03 + (h % 0.1) * 0.5})`;
  c.fillRect(px, py, s + 1, s + 1);
  if (s < 14) return;
  c.save();
  switch (t) {
    case 'f': // arbres
      for (let k = 0; k < 3; k++) {
        const tx = px + s * (0.2 + ((h * (k + 3)) % 0.6)), ty = py + s * (0.3 + ((h * (k + 7)) % 0.5));
        c.fillStyle = k % 2 ? '#2f5a2c' : '#2a4f27';
        c.beginPath(); c.moveTo(tx, ty - s * 0.22); c.lineTo(tx - s * 0.12, ty + s * 0.08); c.lineTo(tx + s * 0.12, ty + s * 0.08); c.fill();
      }
      break;
    case 'm':
      c.fillStyle = '#585a60';
      c.beginPath(); c.moveTo(px + s * 0.12, py + s * 0.85); c.lineTo(px + s * 0.45, py + s * 0.2); c.lineTo(px + s * 0.78, py + s * 0.85); c.fill();
      c.fillStyle = '#eef0f2';
      c.beginPath(); c.moveTo(px + s * 0.37, py + s * 0.36); c.lineTo(px + s * 0.45, py + s * 0.2); c.lineTo(px + s * 0.53, py + s * 0.36); c.fill();
      break;
    case 'h':
      c.strokeStyle = 'rgba(60,45,20,.45)'; c.lineWidth = Math.max(1, s * 0.05);
      c.beginPath(); c.arc(px + s * 0.35, py + s * 0.75, s * 0.22, Math.PI, 0); c.stroke();
      c.beginPath(); c.arc(px + s * 0.68, py + s * 0.6, s * 0.18, Math.PI, 0); c.stroke();
      break;
    case 'd':
      c.fillStyle = 'rgba(150,110,40,.35)';
      for (let k = 0; k < 4; k++) c.fillRect(px + s * ((h * (k + 2)) % 0.9), py + s * ((h * (k + 5)) % 0.9), Math.max(1, s * 0.04), Math.max(1, s * 0.04));
      c.strokeStyle = 'rgba(150,110,40,.4)'; c.lineWidth = Math.max(1, s * 0.04);
      c.beginPath(); c.moveTo(px + s * 0.15, py + s * 0.7); c.quadraticCurveTo(px + s * 0.4, py + s * 0.55, px + s * 0.7, py + s * 0.72); c.stroke();
      break;
    case 'l': case 'r':
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = Math.max(1, s * 0.04);
      for (const yy of [0.35, 0.65]) { c.beginPath(); c.moveTo(px + s * 0.2, py + s * yy); c.quadraticCurveTo(px + s * 0.35, py + s * (yy - 0.08), px + s * 0.5, py + s * yy); c.quadraticCurveTo(px + s * 0.65, py + s * (yy + 0.08), px + s * 0.8, py + s * yy); c.stroke(); }
      break;
    default: break;
  }
  c.restore();
}

function draw() {
  if (!canvas || !game) return;
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  const c = ctx2d;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#0f0c09';
  c.fillRect(0, 0, W, H);
  const s = tileSize();
  const ox = W / 2 - cam.x * s, oy = H / 2 - cam.y * s;
  const x0 = Math.max(0, Math.floor(-ox / s)), x1 = Math.min(N() - 1, Math.ceil((W - ox) / s));
  const y0 = Math.max(0, Math.floor(-oy / s)), y1 = Math.min(N() - 1, Math.ceil((H - oy) / s));
  const tnow0 = Date.now();
  const doneRegions = new Set((game.exploration?.regions || []).filter((r) => r.done).map((r) => r.id));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * N() + x, px = ox + x * s, py = oy + y * s, t = terrainAt(i);
      if (t !== '.') {
        drawTerrain(c, t, px, py, s, x, y);
        // Teinte de région et frontières entre régions
        const reg = regionIdx(i);
        c.fillStyle = REGIONS[reg].tint; c.fillRect(px, py, s + 1, s + 1);
        if (doneRegions.has(reg)) { c.fillStyle = 'rgba(246,210,122,.07)'; c.fillRect(px, py, s + 1, s + 1); }
        if (x + 1 < N() && regionIdx(i + 1) !== reg && explored(i + 1)) { c.fillStyle = 'rgba(246,210,122,.45)'; c.fillRect(px + s - 1, py, 2, s); }
        if (y + 1 < N() && regionIdx(i + N()) !== reg && explored(i + N())) { c.fillStyle = 'rgba(246,210,122,.45)'; c.fillRect(px, py + s - 1, s, 2); }
      } else {
        // Brouillard dynamique : plus épais loin des terres connues, il ondule lentement.
        const depth = fogDepth(x, y);
        const f = depth === 1;
        c.fillStyle = ['#2b231b', '#2b231b', '#211b15', '#1a1511', '#141010'][depth];
        c.fillRect(px, py, s + 1, s + 1);
        const wave = LITE ? 0.04 : 0.035 + 0.03 * Math.sin(tnow0 / 1700 + hash(x, y) * 6.28 + x * 0.35);
        c.fillStyle = `rgba(214,222,235,${(wave * (depth >= 2 ? 1.2 : 0.7)).toFixed(3)})`;
        c.fillRect(px, py, s + 1, s + 1);
        const h = hintAt(i);
        if (h && s >= 12) {
          const col = HINTS[h].col;
          const pulse = 0.5 + 0.5 * Math.sin(tnow0 / 420 + hash(y, x) * 6.28);
          const g2 = c.createRadialGradient(px + s / 2, py + s / 2, 1, px + s / 2, py + s / 2, s * 0.55);
          g2.addColorStop(0, `rgba(${col},${(0.35 + 0.35 * pulse).toFixed(2)})`); g2.addColorStop(1, `rgba(${col},0)`);
          c.fillStyle = g2; c.fillRect(px - s * 0.1, py - s * 0.1, s * 1.2, s * 1.2);
          if (h === 'smoke' && s >= 20) { c.fillStyle = `rgba(${col},.5)`; c.beginPath(); c.arc(px + s * 0.5, py + s * (0.45 - pulse * 0.15), s * 0.09, 0, 7); c.arc(px + s * 0.62, py + s * (0.3 - pulse * 0.1), s * 0.07, 0, 7); c.fill(); }
          else if (s >= 20) { c.fillStyle = `rgba(${col},${(0.6 + 0.4 * pulse).toFixed(2)})`; c.font = `800 ${Math.round(s * 0.32)}px system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(h === 'roar' ? '!' : '✦', px + s * 0.78, py + s * 0.22); }
        }
        if (f && s >= 16) {
          c.strokeStyle = 'rgba(227,181,74,.35)'; c.lineWidth = 1; c.strokeRect(px + 1.5, py + 1.5, s - 3, s - 3);
          c.fillStyle = 'rgba(227,181,74,.55)'; c.font = `800 ${Math.round(s * 0.4)}px Cinzel, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('?', px + s / 2, py + s / 2 + 1);
        }
      }
      if (s >= 22 && t !== '.') { c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1; c.strokeRect(px, py, s, s); }
    }
  }
  // Lieux d'intérêt
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const p of game.map.pois) {
    const x = p.i % N(), y = Math.floor(p.i / N());
    if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue;
    const px = ox + x * s, py = oy + y * s;
    c.globalAlpha = p.known ? 0.55 : p.done && !['mine', 'village', 'enemy', 'ally'].includes(p.t) ? 0.55 : 1;
    if (p.t === 'boss' && !p.done) { c.fillStyle = 'rgba(208,86,63,.35)'; c.beginPath(); c.arc(px + s / 2, py + s / 2, s * 0.48, 0, Math.PI * 2); c.fill(); }
    if (p.t === 'resource' && p.ready) { c.fillStyle = 'rgba(246,210,122,.35)'; c.beginPath(); c.arc(px + s / 2, py + s / 2, s * 0.42, 0, Math.PI * 2); c.fill(); }
    if ((p.t === 'mine' && p.owned) || (p.t === 'enemy' && p.done) || (p.t === 'village' && p.done) || (p.t === 'ally' && p.relation)) {
      c.strokeStyle = '#e3b54a'; c.lineWidth = Math.max(1.5, s * 0.06); c.strokeRect(px + 2, py + 2, s - 4, s - 4);
    }
    const img = poiImage(p);
    if (img) {
      const k = p.t === 'castle' ? 0.98 : p.t === 'boss' ? 0.92 : 0.82;
      c.drawImage(img, px + s * (1 - k) / 2, py + s * (1 - k) / 2, s * k, s * k);
      const badge = poiBadge(p);
      if (badge && s >= 18) {
        c.font = `${Math.round(s * 0.34)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        c.fillStyle = '#000';
        c.fillText(badge, px + s * 0.22, py + s * 0.8);
      }
    } else {
      c.font = `${Math.round(s * (p.t === 'castle' ? 0.78 : 0.6))}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      // Sur Android, les emoji prennent la transparence de la couleur courante : couleur opaque forcée.
      c.fillStyle = '#000';
      c.fillText(POI_ICON(p), px + s / 2, py + s / 2 + s * 0.04);
    }
    c.globalAlpha = 1;
    if (s >= 26 && p.lvl && !['castle', 'resource', 'treasure'].includes(p.t) && !p.done) {
      const bx = px + s - s * 0.2, by = py + s * 0.2, r = s * 0.17;
      c.fillStyle = p.lvl > game.level + 4 ? '#d0563f' : p.lvl > game.level ? '#e0913b' : '#3c6b35';
      c.beginPath(); c.arc(bx, by, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.font = `800 ${Math.round(r * 1.15)}px system-ui,sans-serif`; c.fillText(p.lvl, bx, by + 1);
    }
  }
  // Bandes errantes : déplacement interpolé vers le château, bannière noire.
  const c0 = mapCenter();
  const tnow = Date.now();
  for (const wb of game.map.warbands || []) {
    const left = Math.max(0, wb.nextStep * 1000 - (tnow - (game.__recv || tnow)));
    const k = 1 - Math.min(1, left / 90000);
    const fx = wb.x + Math.sign(c0 - wb.x) * k, fy = wb.y + Math.sign(c0 - wb.y) * k;
    const px = ox + fx * s, py = oy + fy * s;
    const visible = terrainAt(wb.y * N() + wb.x) !== '.';
    c.globalAlpha = visible ? 1 : 0.45;
    c.fillStyle = 'rgba(208,86,63,.35)';
    c.beginPath(); c.arc(px + s / 2, py + s / 2, s * (0.42 + 0.05 * Math.sin(tnow / 300)), 0, Math.PI * 2); c.fill();
    c.font = `${Math.round(s * 0.6)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    c.fillStyle = '#000';
    c.fillText('🏴', px + s / 2, py + s / 2 + s * 0.04);
    c.globalAlpha = 1;
    if (s >= 26) { c.fillStyle = '#d0563f'; c.font = `800 ${Math.round(s * 0.2)}px system-ui,sans-serif`; c.fillText(wb.lvl, px + s * 0.8, py + s * 0.2); }
  }
  drawLayers(c, ox, oy, s, x0, x1, y0, y1, tnow);
  // Votre armée en marche vers sa cible
  if (march) {
    const k = Math.min(1, (Date.now() - march.start) / march.dur);
    const c0m = mapCenter() + 0.5;
    const fx = c0m + (march.x + 0.5 - c0m) * k, fy = c0m + (march.y + 0.5 - c0m) * k;
    c.strokeStyle = 'rgba(246,210,122,.6)'; c.setLineDash([6, 6]); c.lineWidth = 2;
    c.beginPath(); c.moveTo(ox + c0m * s, oy + c0m * s); c.lineTo(ox + fx * s, oy + fy * s); c.stroke(); c.setLineDash([]);
    c.font = `${Math.round(s * 0.7)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.fillStyle = '#000';
    c.fillText('🚩', ox + fx * s, oy + fy * s - Math.abs(Math.sin(Date.now() / 120)) * 4);
  }
  // Sélection
  if (sel) {
    const px = ox + sel.x * s, py = oy + sel.y * s;
    c.strokeStyle = '#f6d27a'; c.lineWidth = 3; c.shadowColor = '#f6d27a'; c.shadowBlur = 12;
    c.strokeRect(px + 1.5, py + 1.5, s - 3, s - 3);
    c.shadowBlur = 0;
  }
  drawMini();
  updateHudRegion();
}

/** Lieux uniques, boss de région, boss voyageur, événements et trésors du jour. */
function drawLayers(c, ox, oy, s, x0, x1, y0, y1, tnow) {
  const inView = (i) => { const x = i % N(), y = Math.floor(i / N()); return x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1; };
  const pos = (i) => [ox + (i % N()) * s, oy + Math.floor(i / N()) * s];
  const ring = (px, py, col, k = 0.5) => { c.fillStyle = col; c.beginPath(); c.arc(px + s / 2, py + s / 2, s * k, 0, Math.PI * 2); c.fill(); };
  const img = (im, px, py, k) => c.drawImage(im, px + s * (1 - k) / 2, py + s * (1 - k) / 2, s * k, s * k);
  const emoji = (txt, px, py, k = 0.6, dx = 0.5, dy = 0.5) => { c.font = `${Math.round(s * k)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.fillStyle = '#000'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, px + s * dx, py + s * dy); };
  const lvlBadge = (px, py, lvl, col) => {
    if (s < 26) return;
    const bx = px + s * 0.8, by = py + s * 0.2, r = s * 0.17;
    c.fillStyle = col || (lvl > game.level + 4 ? '#d0563f' : lvl > game.level ? '#e0913b' : '#3c6b35');
    c.beginPath(); c.arc(bx, by, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff'; c.font = `800 ${Math.round(r * 1.15)}px system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(lvl, bx, by + 1);
  };
  const pulse = 0.5 + 0.5 * Math.sin(tnow / 380);
  for (const lm of game.map.landmarks || []) {
    if (!inView(lm.i)) continue;
    const [px, py] = pos(lm.i);
    const def = LANDMARKS[lm.type];
    if (def.legendary && lm.ready) ring(px, py, `rgba(200,140,255,${(0.25 + 0.25 * pulse).toFixed(2)})`, 0.56);
    else if (lm.ready) ring(px, py, 'rgba(170,210,255,.22)', 0.48);
    c.globalAlpha = lm.ready ? 1 : 0.5;
    const im = artImage('poi', def.icon);
    if (im) img(im, px, py, 0.86); else emoji('🏛️', px, py);
    c.globalAlpha = 1;
    if (lm.ready) lvlBadge(px, py, lm.lvl, def.legendary ? '#7a3fb0' : null);
    else if (s >= 18) emoji(lm.finished ? '✔️' : '⏳', px, py, 0.3, 0.22, 0.8);
  }
  for (const b of game.map.regionBosses || []) {
    if (!inView(b.i)) continue;
    const [px, py] = pos(b.i);
    const alive = !b.respawnIn;
    if (alive) ring(px, py, `rgba(255,70,50,${(0.25 + 0.25 * pulse).toFixed(2)})`, 0.58);
    c.globalAlpha = alive ? 1 : 0.45;
    const im = artImage('creature', REGION_BOSSES[b.region].portrait);
    if (im) img(im, px, py, 0.95); else emoji('👹', px, py, 0.7);
    c.globalAlpha = 1;
    if (s >= 18) emoji(alive ? '👑' : '💀', px, py, 0.3, 0.5, 0.08);
    if (alive) lvlBadge(px, py, b.lvl);
  }
  const db = game.map.dailyBoss;
  if (db && !db.done && db.i !== null && inView(db.i)) {
    const [px, py] = pos(db.i);
    ring(px, py, `rgba(170,80,255,${(0.3 + 0.3 * pulse).toFixed(2)})`, 0.6);
    const im = artImage('creature', `boss:${db.id}`);
    if (im) img(im, px, py, 0.95); else emoji('🐲', px, py, 0.7);
    if (s >= 18) emoji('🌙', px, py, 0.3, 0.2, 0.15);
    lvlBadge(px, py, db.lvl, '#7a3fb0');
  }
  for (const i of game.map.treasures || []) {
    if (!inView(i)) continue;
    const [px, py] = pos(i);
    ring(px, py, `rgba(246,210,122,${(0.2 + 0.3 * pulse).toFixed(2)})`, 0.45);
    const im = artImage('poi', 'treasure');
    if (im) img(im, px, py, 0.7 + 0.05 * pulse); else emoji('💰', px, py);
  }
  for (const ev of game.map.events || []) {
    if (!inView(ev.i)) continue;
    const [px, py] = pos(ev.i);
    const bob = Math.sin(tnow / 260 + ev.i) * s * 0.05;
    ring(px, py, ev.secret ? `rgba(200,140,255,${(0.3 + 0.3 * pulse).toFixed(2)})` : `rgba(255,170,60,${(0.25 + 0.25 * pulse).toFixed(2)})`, 0.5);
    emoji(MAP_EVENTS[ev.type]?.icon || '❗', px, py + bob, 0.58);
    if (s >= 18) { c.fillStyle = '#f6d27a'; c.font = `900 ${Math.round(s * 0.3)}px Cinzel, serif`; c.fillText('!', px + s * 0.84, py + s * 0.2 + bob); }
  }
}

function drawMini() {
  if (!mini) return;
  const n = N(), size = mini.clientWidth, dpr = window.devicePixelRatio || 1;
  if (mini.width !== Math.round(size * dpr)) { mini.width = Math.round(size * dpr); mini.height = Math.round(size * dpr); }
  const c = mctx, k = size / n;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#0f0c09'; c.fillRect(0, 0, size, size);
  for (let i = 0; i < n * n; i++) {
    const t = terrainAt(i);
    if (t === '.') continue;
    c.fillStyle = TERRAINS[t].color;
    c.fillRect((i % n) * k, Math.floor(i / n) * k, k + 0.5, k + 0.5);
  }
  for (const p of game.map.pois) {
    if (!['castle', 'boss', 'enemy', 'ally', 'dungeon'].includes(p.t) && !(p.t === 'treasure' && p.known)) continue;
    c.fillStyle = { castle: '#f6d27a', boss: '#ff5b45', enemy: '#d0563f', ally: '#5b9bd5', dungeon: '#b77fd6', treasure: '#f2c94c' }[p.t];
    c.fillRect((p.i % n) * k - 1, Math.floor(p.i / n) * k - 1, k + 2, k + 2);
  }
  const dot = (i, col) => { c.fillStyle = col; c.fillRect((i % n) * k - 1, Math.floor(i / n) * k - 1, k + 2, k + 2); };
  for (const lm of game.map.landmarks || []) dot(lm.i, LANDMARKS[lm.type].legendary ? '#c88cff' : '#9fd3ff');
  for (const b of game.map.regionBosses || []) if (!b.respawnIn) dot(b.i, '#ff3b2a');
  for (const ev of game.map.events || []) dot(ev.i, '#ffaa3c');
  for (const i of game.map.treasures || []) dot(i, '#f6d27a');
  if (game.map.dailyBoss && !game.map.dailyBoss.done && game.map.dailyBoss.i !== null) dot(game.map.dailyBoss.i, '#b45aff');
  const s = tileSize(), W = canvas.clientWidth / s, H = canvas.clientHeight / s;
  c.strokeStyle = '#fff'; c.lineWidth = 1.5;
  c.strokeRect((cam.x - W / 2) * k, (cam.y - H / 2) * k, W * k, H * k);
}

/* ------------------------------ Interactions ----------------------------- */
function clampCam() {
  cam.zoom = Math.min(3, Math.max(0.45, cam.zoom));
  cam.x = Math.min(N(), Math.max(0, cam.x));
  cam.y = Math.min(N(), Math.max(0, cam.y));
}
function tileAt(clientX, clientY) {
  const r = canvas.getBoundingClientRect(), s = tileSize();
  const x = Math.floor((clientX - r.left - canvas.clientWidth / 2) / s + cam.x);
  const y = Math.floor((clientY - r.top - canvas.clientHeight / 2) / s + cam.y);
  return x >= 0 && y >= 0 && x < N() && y < N() ? { x, y } : null;
}
function zoomAt(factor, clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const s0 = tileSize();
  const mx = (clientX - r.left - canvas.clientWidth / 2) / s0 + cam.x;
  const my = (clientY - r.top - canvas.clientHeight / 2) / s0 + cam.y;
  cam.zoom *= factor; clampCam();
  const s1 = tileSize();
  cam.x = mx - (clientX - r.left - canvas.clientWidth / 2) / s1;
  cam.y = my - (clientY - r.top - canvas.clientHeight / 2) / s1;
  clampCam(); draw();
}
function select(t) {
  sel = t;
  draw();
  const panel = document.getElementById('tile-panel');
  if (panel) panel.innerHTML = panelHTML(game, actx.res());
  updateSheet();
  actx.tick();
}

function bindCanvas() {
  canvas.addEventListener('pointerdown', (e) => {
    // Premier doigt d'un nouveau geste : on oublie un éventuel pointeur resté
    // bloqué (sinon le toucher suivant serait pris pour un pincement).
    if (e.isPrimary) { pointers.clear(); drag = null; }
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    else if (pointers.size === 2) { const [a, b] = [...pointers.values()]; drag = { pinch: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.zoom }; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    // Saut brutal (fin de toucher perdue, nouveau doigt ailleurs) : c'est un
    // nouveau geste, pas un glissement — la carte ne doit pas sauter.
    const last = pointers.get(e.pointerId);
    if (Math.hypot(e.clientX - last.x, e.clientY - last.y) > 120) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
      return;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag?.pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      cam.zoom = drag.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / drag.pinch);
      clampCam(); draw();
    } else if (drag && !drag.pinch) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
      if (drag.moved) { const s = tileSize(); cam.x = drag.cx - dx / s; cam.y = drag.cy - dy / s; clampCam(); draw(); }
    }
  });
  const end = (e) => {
    if (drag && !drag.pinch && !drag.moved && pointers.size === 1) { const t = tileAt(e.clientX, e.clientY); if (t) select(t); }
    pointers.delete(e.pointerId);
    if (!pointers.size) drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); drag = null; });
  // Fin de toucher reçue hors de la carte : le pointeur ne doit pas rester « appuyé ».
  window.addEventListener('pointerup', (e) => { if (e.target !== canvas && pointers.has(e.pointerId)) { pointers.delete(e.pointerId); if (!pointers.size) drag = null; } });
  canvas.addEventListener('lostpointercapture', (e) => { if (pointers.has(e.pointerId)) { pointers.delete(e.pointerId); if (!pointers.size) drag = null; } });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
  mini.addEventListener('click', (e) => {
    const r = mini.getBoundingClientRect();
    // Sur mobile, un toucher posé juste à côté peut être « attiré » vers la mini-carte
    // (ajustement tactile de Safari) : on l'ignore pour ne pas faire sauter la carte au bord.
    if (e.clientX < r.left + 2 || e.clientX > r.right - 2 || e.clientY < r.top + 2 || e.clientY > r.bottom - 2) return;
    cam.x = ((e.clientX - r.left) / r.width) * N();
    cam.y = ((e.clientY - r.top) / r.height) * N();
    clampCam(); draw();
  });
}

/* ------------------------------ Panneau ---------------------------------- */
function panelHTML(g, res) {
  const e = g.exploration;
  if (!sel) {
    const next = e?.milestones.find((m) => !m.done);
    return `<h3>🧭 Exploration · ${e ? e.pct : 0} %</h3>
      <p class="muted">Faites glisser la carte, pincez pour zoomer, puis touchez une case. Les « ? » sont à portée de vos éclaireurs ; les lueurs dans la brume trahissent des lieux cachés. Le chiffre coloré indique le niveau (vert : à votre portée, orange : risqué, rouge : très dangereux).</p>
      ${e ? `<dl class="kv"><dt>🧭 Éclaireurs</dt><dd>${e.scouts} / ${e.scoutsMax}</dd>
      <dt>🎲 Événements en cours</dt><dd>${(g.map.events || []).length}</dd>
      <dt>💰 Trésors du jour</dt><dd>${e.daily ? e.daily.treasuresLeft : 0}</dd>
      <dt>🐲 Boss voyageur</dt><dd>${e.daily?.bossDone ? '<span class="ok">vaincu</span>' : 'en chasse'}</dd>
      <dt>👹 Boss de région vaincus</dt><dd>${e.regions.filter((r) => r.bossKills).length} / 6</dd>
      ${next ? `<dt>Prochain palier</dt><dd>${next.pct} % · ${esc(next.label)}</dd>` : ''}</dl>` : ''}
      <button class="btn btn-gold" data-action="go-explo">📜 Journal & régions</button>`;
  }
  const { x, y } = sel;
  const i = y * g.map.size + x;
  const t = g.map.terrain[i];
  const p = g.map.pois.find((q) => q.i === i);
  const R = REGIONS[regionOf(x, y, g.map.size)];
  const coord = `<span class="muted">(${x + 1}, ${y + 1}) · distance ${distanceFromCastle(x, y)}</span>${t !== '.' ? ` <span class="pill region-pill" style="border-color:${R.color}">${R.icon} ${R.name}</span>` : ''}`;
  const layer = layerPanel(g, res, i, coord);
  if (layer) return layer;
  const wb = (g.map.warbands || []).find((w) => w.x === x && w.y === y);
  if (wb) {
    return `<h3>🏴 ${esc(wb.name)} <span class="lvl">· niveau ${wb.lvl}</span></h3>${coord}
      <p class="muted">Une bande ennemie marche vers votre château. Prochain pas dans <b>${formatDuration(wb.nextStep)}</b>. Son armée est choisie pour contrer la vôtre !</p>
      <p>Puissance : <b class="bad">${fmt(wb.power)}</b></p><p>${armyList(wb.army)}</p>
      ${t === '.' ? '<p class="bad">Elle se cache dans le brouillard : explorez sa case pour l’intercepter.</p>' : `<button class="btn btn-danger" data-action="warband" data-id="${wb.id}">⚔️ Intercepter</button>`}`;
  }

  if (t === '.') {
    const head = p?.known ? '<h3>💰 Trésor repéré</h3><p class="muted">Un parchemin indique un coffre enfoui ici. Explorez la case pour le déterrer.</p>' : '<h3>🌫️ Terres inconnues</h3>';
    if (!frontier(x, y)) return `${head}${coord}<p class="muted">Trop loin : explorez d’abord les cases voisines.</p>`;
    // Le terrain est inconnu : on affiche le coût en plaine (le serveur applique le multiplicateur réel).
    const cost = exploreCost(x, y, 'p', g, g.serverTime);
    const h = hintAt(i);
    const sc = g.exploration?.scouts ?? 1;
    return `${head}${coord}
      ${h ? `<p class="hint-line" style="--hc:rgb(${HINTS[h].col})">✦ ${HINTS[h].text}</p>` : ''}
      <p class="muted">Envoyez un éclaireur dans la brume. Le coût augmente avec la distance et le relief (montagnes ×2, déserts ×1,6…). Chaque découverte rapporte une récompense.</p>
      ${costHTML(cost, res)}
      ${sc > 0 ? `<button class="btn btn-gold" data-action="explore">🧭 Explorer <small>(1 éclaireur · ${sc} restants)</small></button>`
    : `<button class="btn" disabled>🧭 Éclaireurs au repos (+1 dans ${formatDuration(g.exploration.scoutIn)})</button>${adButton(g, 'scouts', '+15 éclaireurs')}`}`;
  }

  const ter = TERRAINS[t];
  const terrainLine = `<span class="pill" style="border-color:${ter.color}">${ter.name}</span>`;
  if (!p) return `<h3>${ter.name}</h3>${coord}<p class="muted">${ter.flavor}</p>`;
  const info = POI_TYPES[p.t];
  const headArt = p.t === 'boss' ? creatureSVG(`boss:${p.boss?.id}`, 40, 'title-ico') : p.t === 'resource' ? iconSVG('resource', p.res, 40, 'title-ico') : iconSVG('poi', p.t, 40, 'title-ico');
  const head = (title) => `<h3>${headArt || POI_ICON(p)} ${title}${p.lvl && p.t !== 'castle' ? ` <span class="lvl">· niveau ${p.lvl}</span>` : ''}</h3>${coord} ${terrainLine}`;
  const danger = (power) => {
    const mine = sentPower(g.army, !g.hero.woundedFor);
    const r = mine / Math.max(1, power);
    const [label, cls] = r >= 1.8 ? ['Victoire très probable', 'ok'] : r >= 1.2 ? ['Avantage', 'ok'] : r >= 0.9 ? ['Combat incertain', 'gold'] : ['Très dangereux', 'bad'];
    return `<dl class="kv"><dt>Puissance ennemie</dt><dd class="bad">${fmt(power)}</dd><dt>Votre puissance</dt><dd>${fmt(mine)}</dd><dt>Estimation</dt><dd class="${cls}">${label}</dd></dl>`;
  };
  const attackBtn = (label, mode = 'attack') => `<button class="btn btn-danger" data-action="attack-modal" data-mode="${mode}">⚔️ ${label}</button>`;
  const actionBtn = () => (g.hero.woundedFor
    ? `<button class="btn" disabled>🩹 Héros blessé (${formatDuration(g.hero.woundedFor)})</button>`
    : `<button class="btn btn-gold action-btn" data-action="action-mode">🎮 Jouer en mode action</button>`);
  const actionHint = '<p class="muted" style="font-size:.82rem;margin:.2rem 0">Mode action : votre héros explore seul le lieu en vue de côté (courir, sauter, frapper). Aucune perte de soldats ; en cas d’échec, le héros est blessé 3 min.</p>';

  switch (p.t) {
    case 'castle':
      return `${head(esc(g.name))}<p class="muted">Le cœur de votre royaume. Vos éclaireurs partent d’ici. Sous ses fondations s’étendent des catacombes infestées de monstres.</p>
        <div class="row">${actionBtn().replace('Jouer en mode action', 'Explorer les catacombes')}</div>${actionHint}`;
    case 'resource': {
      const r = RESOURCE_INFO[p.res];
      return `${head(`Gisement de ${r.name.toLowerCase()}`)}<p>${r.icon} <b>${fmt(p.amt)}</b> par collecte, se régénère en 10 min.</p>
        ${p.ready ? '<button class="btn btn-gold" data-action="collect">Collecter</button>' : `<p class="muted">Régénération : <b data-countdown="${g.serverTime + p.readyIn * 1000}">${formatDuration(p.readyIn)}</b></p>`}`;
    }
    case 'camp':
      if (p.done) return `${head('Camp détruit')}<p class="ok">Ces terres sont pacifiées.</p>`;
      return `${head(info.name)}<p class="muted">${info.desc}</p><p>${armyList(p.army)}</p>${danger(p.power)}${attackBtn('Attaquer le camp')}`;
    case 'mine': {
      const r = RESOURCE_INFO[p.res];
      if (p.owned) return `${head(`Mine de ${r.name.toLowerCase()}`)}<p class="ok">⛏️ Vous appartient : +${p.rate} ${r.icon}/min en continu.</p>`;
      return `${head(`Mine de ${r.name.toLowerCase()}`)}<p class="muted">Gardée par : ${armyList(p.army)}</p><p>Production une fois prise : <b>+${p.rate} ${r.icon}/min</b> pour toujours.</p>${danger(p.power)}${attackBtn('Prendre la mine')}`;
    }
    case 'dungeon': {
      if (p.done) return `${head(esc(p.name))}<p class="ok">🕳️ Donjon nettoyé.</p>`;
      const rooms = p.floors.map((f, k) => `<div class="room ${f.cleared ? 'cleared' : ''}"><b>Salle ${k + 1}</b> ${f.cleared ? '<span class="ok">✔ vaincue</span>' : `<span class="muted">puissance ${fmt(f.power)}</span>`}<div>${f.cleared ? '' : armyList(f.army)}</div></div>`).join('');
      const remaining = p.floors.filter((f) => !f.cleared).reduce((a, f) => a + f.power, 0);
      return `${head(esc(p.name))}<p class="muted">${info.desc} Vos survivants enchaînent les salles ; une défaite vous fait ressortir, mais les salles vaincues le restent.</p>
        <div class="rooms">${rooms}</div>${danger(remaining * 0.75)}<div class="row">${actionBtn()}${attackBtn('Bataille automatique')}</div>${actionHint}`;
    }
    case 'enemy':
      if (p.done) return `${head(esc(p.name))}<p class="ok">🏳️ Votre vassal : il vous verse ${p.tribute} or/min.</p>`;
      return `${head(esc(p.name))}<p class="muted">${info.desc} Tribut une fois soumis : <b>+${p.tribute} 🪙/min</b>.</p><p>${armyList(p.army)}</p>${danger(p.power)}<div class="row">${actionBtn()}${attackBtn('Assiéger avec l’armée')}</div>${actionHint}`;
    case 'boss': {
      const b = p.boss;
      if (p.done) return `${head(esc(b.name))}<p class="ok">💀 La créature a été terrassée.</p>`;
      const abil = b.abilities.map((a) => `<li><b>${ABILITIES[a].name}</b> — ${ABILITIES[a].desc}</li>`).join('');
      return `${head(esc(b.name))}
        <div class="boss-bar"><i style="width:${Math.round((b.hpLeft / b.hp) * 100)}%"></i><span>❤️ ${fmt(b.hpLeft)} / ${fmt(b.hp)}</span></div>
        <dl class="kv"><dt>Attaque</dt><dd>${fmt(b.atk)}</dd><dt>Défense</dt><dd>${fmt(b.def)}</dd></dl>
        <ul class="abilities">${abil}</ul>
        ${Object.keys(p.army || {}).length ? `<p>Escorte : ${armyList(p.army)}</p>` : ''}
        ${danger(p.power)}<p class="muted" style="font-size:.85rem">Récompense : butin légendaire et une relique unique.</p><div class="row">${actionBtn()}${attackBtn('Bataille avec l’armée')}</div>${actionHint}`;
    }
    case 'ruins': {
      if (p.done) return `${head('Ruines fouillées')}<p class="muted">Il ne reste que des pierres.</p>`;
      const cost = { food: Math.round(25 * Math.pow(1.13, p.lvl - 1) * 0.6), gold: Math.round(8 * Math.pow(1.13, p.lvl - 1) * 0.6) };
      return `${head(info.name)}<p class="muted">${info.desc} Fouille rapide : 55 % trésor, 30 % embuscade, 15 % rien. En mode action, le trésor est garanti si votre héros atteint le fond des ruines.</p>${costHTML(cost, res)}
        <div class="row">${g.hero.woundedFor ? actionBtn() : `<button class="btn btn-gold action-btn" data-action="action-mode" ${need(cost)}>🎮 Explorer en mode action</button>`}<button class="btn" data-action="search" ${need(cost)}>🔦 Fouille rapide</button></div>`;
    }
    case 'village': {
      if (p.done) return `${head('Village')}<p class="ok">${p.status === 'allied' ? '🤝 Allié : +4 % d’or et population.' : '🏳️ Annexé : +3 % de production.'}</p>`;
      const sc = Math.pow(1.13, p.lvl - 1) * 0.7;
      const allyCost = { gold: Math.round(120 * sc), food: Math.round(80 * sc) };
      return `${head(info.name)}<p class="muted">${info.desc}</p>
        <div class="panel stack" style="padding:.7rem"><b>🤝 Alliance</b><span class="muted" style="font-size:.88rem">+4 % d’or et population supplémentaire.</span>${costHTML(allyCost, res)}<button class="btn btn-primary btn-sm" data-action="ally" ${need(allyCost)}>Proposer une alliance</button></div>
        <div class="panel stack" style="padding:.7rem;margin-top:.6rem"><b>🏳️ Annexion</b><span class="muted" style="font-size:.88rem">+3 % de production et butin.</span><p style="margin:0">${armyList(p.army)}</p>${danger(p.power)}${attackBtn('Attaquer le village', 'annex')}</div>`;
    }
    case 'ally': {
      const r = RESOURCE_INFO[p.spec];
      const embassy = { gold: 200 + 40 * p.lvl, food: 150 };
      const route = { wood: 400 + 60 * p.lvl, stone: 400 + 60 * p.lvl };
      return `${head(esc(p.name))}<p class="muted">${info.desc} Spécialité : <b>${r.icon} ${r.name}</b>.</p>
        ${p.relation ? '<p class="ok">🛡️ Ambassade ouverte.</p>' : `<div class="panel stack" style="padding:.7rem"><b>🏛️ Ouvrir une ambassade</b>${costHTML(embassy, res)}<button class="btn btn-primary btn-sm" data-action="embassy" ${need(embassy)}>Envoyer un émissaire</button></div>`}
        ${p.relation && !p.route ? `<div class="panel stack" style="padding:.7rem;margin-top:.6rem"><b>🛣️ Route commerciale</b><span class="muted" style="font-size:.88rem">Revenu permanent : +${(2 + p.lvl * 0.6).toFixed(1)} ${r.icon}/min et +${(1 + p.lvl * 0.3).toFixed(1)} 🪙/min.</span>${costHTML(route, res)}<button class="btn btn-primary btn-sm" data-action="route" ${need(route)}>Construire la route</button></div>` : ''}
        ${p.route ? '<p class="ok">🛣️ Route commerciale active.</p>' : ''}
        ${p.relation ? `<button class="btn btn-gold" style="margin-top:.6rem" data-action="caravan-modal">🐪 Envoyer une caravane</button>` : ''}`;
    }
    case 'riddle':
      if (p.done) return `${head(info.name)}<p class="muted">La pierre est restée muette : vous y avez déjà répondu.</p>`;
      return `${head(info.name)}<p class="muted">${info.desc} Difficulté : <b>${['', 'facile', 'moyenne', 'difficile'][p.diff]}</b>. Une seule tentative ; mauvaise réponse : petit tribut.</p>
        <p>Récompense : ${rewardHTML(p.reward)} <span class="pill">✨ ${p.reward.xp} XP</span></p>
        <button class="btn btn-gold" data-action="riddle">❓ Écouter l’énigme</button>`;
    case 'treasure':
      return `${head('Trésor')}<p class="ok">💰 Le coffre a été déterré.</p>`;
    case 'secret':
      if (p.done) return `${head(p.name)}<p class="ok">🌟 Vous avez percé ce secret.</p>`;
      return `${head(p.name)}<p class="muted">L’Œil des brumes révèle un lieu étrange : sanctuaire, bosquet, bibliothèque ou ermite…</p>
        <button class="btn btn-gold" data-action="secret">✨ Percer le secret</button>`;
    default:
      return `${head(info?.name || 'Lieu')}<p class="muted">${ter.flavor}</p>`;
  }
}

/* -------------------------- Panneaux d'exploration ------------------------ */
function dangerHTML(g, power) {
  const mine = sentPower(g.army, !g.hero.woundedFor);
  const r = mine / Math.max(1, power);
  const [label, cls] = r >= 1.8 ? ['Victoire très probable', 'ok'] : r >= 1.2 ? ['Avantage', 'ok'] : r >= 0.9 ? ['Combat incertain', 'gold'] : ['Très dangereux', 'bad'];
  return `<dl class="kv"><dt>Puissance ennemie</dt><dd class="bad">${fmt(power)}</dd><dt>Votre puissance</dt><dd>${fmt(mine)}</dd><dt>Estimation</dt><dd class="${cls}">${label}</dd></dl>`;
}
export function rewardLabel(r) {
  const out = [];
  for (const k of RESOURCES) if (r[k] > 0) out.push(`${RESOURCE_INFO[k].icon} ${RESOURCE_INFO[k].name.toLowerCase()}`);
  if (r.item) out.push(`🎁 objet ${({ rare: 'rare', epic: 'épique', legendary: 'légendaire' })[r.item]}`);
  if (r.relic || r.relicChance) out.push(r.relicChance && r.relicChance < 1 ? `🏺 relique (${Math.round(r.relicChance * 100)} %)` : '🏺 relique');
  if (r.artefact || r.artefactChance) out.push('🌟 artefact');
  if (r.buff) out.push(`${r.buff.icon} ${r.buff.title}`);
  if (r.title) out.push(`👑 titre « ${r.title} »`);
  if (r.hero) out.push(`🦸 héros ${r.hero.name}`);
  if (r.scouts) out.push(`🧭 +${r.scouts} éclaireurs`);
  if (r.villagers || r.pop) out.push('👪 villageois');
  return out.join(' · ');
}
const abilitiesHTML = (b) => `<ul class="abilities">${b.abilities.map((a) => `<li><b>${ABILITIES[a]?.name || a}</b> — ${ABILITIES[a]?.desc || ''}</li>`).join('')}</ul>`;
const hpBar = (b) => `<div class="boss-bar"><i style="width:${Math.round((b.hpLeft / b.hp) * 100)}%"></i><span>❤️ ${fmt(b.hpLeft)} / ${fmt(b.hp)}</span></div>`;

function layerPanel(g, res, i, coord) {
  const cd = (sec) => `<b data-countdown="${g.serverTime + sec * 1000}">${formatDuration(sec)}</b>`;
  const ev = eventAt(i);
  if (ev) {
    const def = MAP_EVENTS[ev.type];
    return `<h3>${def.icon} ${def.name} <span class="lvl">· niveau ${ev.lvl}</span></h3>${coord}
      ${ev.secret ? '<p><span class="pill gold">✨ Rencontre secrète</span></p>' : ''}
      <p class="ev-text">« ${esc(def.text)} »</p>
      <p class="muted">${ev.choices.length} choix possibles, aux conséquences bonnes… ou mauvaises. Disparaît dans ${cd(ev.expiresIn)}.</p>
      <button class="btn btn-gold" data-action="map-event" data-id="${ev.id}">🎲 Prendre une décision</button>`;
  }
  const db = dbossAt(i);
  if (db) {
    return `<h3>${creatureSVG(`boss:${db.id}`, 40, 'title-ico')} ${esc(db.boss.name)} <span class="lvl">· niveau ${db.lvl}</span></h3>${coord}
      <p><span class="pill" style="border-color:#b45aff">🌙 Boss voyageur du jour</span></p>
      <p class="muted">Il traverse vos terres aujourd’hui seulement. Ses blessures restent jusqu’à minuit ; demain, un autre prendra sa place.</p>
      ${hpBar(db.boss)}<dl class="kv"><dt>Attaque</dt><dd>${fmt(db.boss.atk)}</dd><dt>Défense</dt><dd>${fmt(db.boss.def)}</dd></dl>${abilitiesHTML(db.boss)}
      ${Object.keys(db.army || {}).length ? `<p>Escorte : ${armyList(db.army)}</p>` : ''}
      ${dangerHTML(g, db.power)}<p class="muted" style="font-size:.85rem">Récompense : gros butin, cristal et un objet garanti.</p>
      <button class="btn btn-danger" data-action="daily-boss">⚔️ Affronter le boss voyageur</button>`;
  }
  const rb = rbossAt(i);
  if (rb) {
    const def = REGION_BOSSES[rb.region];
    const R = REGIONS[rb.region];
    const head = `<h3>${creatureSVG(def.portrait, 44, 'title-ico')} ${esc(rb.name)} <span class="lvl">· niveau ${rb.lvl}</span></h3>${coord}<p><span class="pill" style="border-color:${R.color}">👑 Boss des ${R.name}</span></p><p class="ev-text">${esc(def.lore)}</p>`;
    if (rb.respawnIn) return `${head}<p class="ok">💀 Vaincu ${rb.kills} fois. Il revient dans ${cd(rb.respawnIn)}.</p>`;
    return `${head}${hpBar(rb.boss)}<dl class="kv"><dt>Attaque</dt><dd>${fmt(rb.boss.atk)}</dd><dt>Défense</dt><dd>${fmt(rb.boss.def)}</dd></dl>${abilitiesHTML(rb.boss)}
      ${Object.keys(rb.army || {}).length ? `<p>Escorte : ${armyList(rb.army)}</p>` : ''}
      ${dangerHTML(g, rb.power)}
      <p class="reward-line">${rb.kills ? `Butin du boss · réapparaît 72 h après sa défaite` : `<b>Première victoire :</b> ${rewardLabel(def.first)}`}</p>
      <button class="btn btn-danger" data-action="region-boss" data-region="${rb.region}">⚔️ Affronter ${esc(rb.name)}</button>`;
  }
  const lm = landmarkAt(i);
  if (lm) {
    const def = LANDMARKS[lm.type];
    const rare = { commun: '', rare: 'blue', 'épique': 'purple', 'légendaire': 'gold' }[def.rarity];
    const head = `<h3>${iconSVG('poi', def.icon, 40, 'title-ico')} ${def.name} <span class="lvl">· niveau ${lm.lvl}</span></h3>${coord}
      <p><span class="pill ${rare}">${def.legendary ? '🌟 ' : ''}${def.rarity}</span> ${def.respawnHours ? `<span class="pill">♻️ se régénère en ${def.respawnHours} h</span>` : '<span class="pill">✦ unique</span>'}</p>
      <p class="ev-text">${esc(def.lore)}</p><p class="reward-line"><b>Récompense :</b> ${rewardLabel(def.reward)}</p>`;
    if (lm.finished) return `${head}<p class="ok">✔ Ce lieu vous a livré son secret.</p>`;
    if (lm.respawnIn) return `${head}<p class="muted">✔ Accompli ${lm.count} fois. De nouveaux trésors dans ${cd(lm.respawnIn)}.</p>`;
    if (lm.lockedIn) return `${head}<p class="bad">🔒 Fermé pour le moment : réouverture dans ${cd(lm.lockedIn)}.</p>`;
    switch (def.action) {
      case 'search': return `${head}<p class="muted">Fouille risquée : ${Math.round((def.risk || 0) * 100)} % de risque de piège (héros blessé, lieu fermé 2 h).</p>
        <button class="btn btn-gold" data-action="landmark" data-act="search">🔦 Fouiller</button>`;
      case 'offer': return `${head}${costHTML(lm.cost, res)}<button class="btn btn-gold" data-action="landmark" data-act="offer" ${need(lm.cost)}>🙏 Faire l’offrande</button>`;
      case 'quiz': return `${head}<p class="muted">Une question difficile, une seule tentative. Mauvaise réponse : la porte se referme 12 h.</p>
        <button class="btn btn-gold" data-action="landmark-quiz">📖 Relever le défi</button>`;
      default: return `${head}<p class="muted">Des gardiens défendent le lieu. Les vaincus le restent si vous devez battre en retraite.</p>${dangerHTML(g, lm.power)}
        <button class="btn btn-danger" data-action="landmark-fight" data-power="${lm.power}">⚔️ Attaquer les gardiens</button>`;
    }
  }
  if (treasureAt(i)) {
    return `<h3>${iconSVG('poi', 'treasure', 40, 'title-ico')} Trésor du jour</h3>${coord}
      <p class="muted">Un coffre a été repéré ici. Trois trésors apparaissent chaque jour sur vos terres, et un quatrième se cache dans la brume.</p>
      <button class="btn btn-gold" data-action="treasure" ${(g.exploration?.scouts || 0) < 1 ? 'disabled' : ''}>💰 Ramasser (1 éclaireur)</button>`;
  }
  return null;
}

/** HUD de la carte : région au centre, progression, éclaireurs. */
function hudHTML(g) {
  const e = g.exploration;
  if (!e) return '';
  const cx = Math.max(0, Math.min(N() - 1, Math.floor(cam.x ?? mapCenter()))), cy = Math.max(0, Math.min(N() - 1, Math.floor(cam.y ?? mapCenter())));
  const R = REGIONS[regionOf(cx, cy, N())];
  return `<span class="hud-chip hud-region" style="--rc:${R.color}">${R.icon} <b id="hud-region">${R.name}</b></span>
    <span class="hud-chip">🗺️ <b>${e.pct} %</b></span>
    <span class="hud-chip ${e.scouts ? '' : 'empty'}">🧭 <b>${e.scouts}</b>/${e.scoutsMax}${e.scoutIn && e.scouts < e.scoutsMax ? ` <small data-countdown="${g.serverTime + e.scoutIn * 1000}">${formatDuration(e.scoutIn)}</small>` : ''}</span>
    ${(g.map.events || []).length ? `<span class="hud-chip ev">🎲 <b>${g.map.events.length}</b></span>` : ''}
    <button class="hud-chip hud-btn" data-action="go-explo" aria-label="Journal d’exploration">📜</button>`;
}
let lastHudRegion = null;
function updateHudRegion() {
  const el = document.getElementById('hud-region');
  if (!el || !game) return;
  const cx = Math.max(0, Math.min(N() - 1, Math.floor(cam.x))), cy = Math.max(0, Math.min(N() - 1, Math.floor(cam.y)));
  const r = regionOf(cx, cy, N());
  if (r === lastHudRegion) return;
  lastHudRegion = r;
  const R = REGIONS[r];
  el.textContent = R.name;
  el.parentElement.style.setProperty('--rc', R.color);
  el.parentElement.firstChild.textContent = `${R.icon} `;
}
/** Fiche compacte en bas de la carte (mobile) : titre + action principale. */
function updateSheet() {
  const sheet = document.getElementById('map-sheet');
  const panel = document.getElementById('tile-panel');
  if (!sheet || !panel) return;
  if (!sel || window.innerWidth >= 1100) { sheet.hidden = true; return; }
  const h3 = panel.querySelector('h3');
  const btn = panel.querySelector('.btn:not([data-action="go-explo"])');
  sheet.hidden = false;
  sheet.innerHTML = `<div class="sheet-title">${h3 ? h3.innerHTML : ''}</div><div class="sheet-actions">${btn ? btn.outerHTML : ''}<button class="btn btn-sm" data-action="sheet-more">Détails ▾</button><button class="btn btn-sm btn-ghost" data-action="sheet-close" aria-label="Fermer">✕</button></div>`;
}

/* --------------------------------- Rendu --------------------------------- */
export function render(g, res) {
  game = g;
  if (cam.x === null) { cam.x = mapCenter() + 0.5; cam.y = mapCenter() + 0.5; cam.zoom = window.innerWidth < 700 ? 1.6 : 1; }
  return `
    <div class="section-head"><div><h2>🗺️ Terres d’Ardenval</h2><p>Six régions, des lieux uniques, des boss et des événements à chaque sortie : repoussez la brume.</p></div>
      <div class="row">
        <button class="btn btn-sm" data-action="zoom" data-f="1.25" aria-label="Zoom avant">＋</button>
        <button class="btn btn-sm" data-action="zoom" data-f="0.8" aria-label="Zoom arrière">－</button>
        <button class="btn btn-sm" data-action="center">🏰 Centrer</button>
      </div>
    </div>
    <div class="map-wrap">
      <div class="map-stage">
        <div class="map-canvas">
          <canvas id="world" class="world" aria-label="Carte du monde"></canvas>
          <canvas id="minimap" class="minimap" aria-label="Mini-carte"></canvas>
          <div class="map-hud" id="map-hud">${hudHTML(g)}</div>
          <div class="map-sheet" id="map-sheet" hidden></div>
        </div>
        <div class="legend">
          ${Object.entries(TERRAINS).map(([, t]) => `<span><i style="background:${t.color}"></i>${t.name}</span>`).join('')}
          <span>🏴 Bande errante</span><span>👑 Boss de région</span><span>🌙 Boss voyageur</span><span>🎲 Événement</span><span>💰 Trésor du jour</span><span>🏛️ Lieu unique</span><span>✦ Lueur dans la brume</span>
          ${['village', 'ruins', 'mine', 'dungeon', 'camp', 'enemy', 'ally', 'boss', 'riddle', 'treasure', 'secret'].map((k) => `<span>${POI_TYPES[k].icon} ${POI_TYPES[k].name}</span>`).join('')}
        </div>
      </div>
      <aside class="panel stack tile-panel" id="tile-panel">${panelHTML(g, res)}</aside>
    </div>`;
}

export function afterRender(root, ctx) {
  actx = ctx;
  canvas = root.querySelector('#world');
  mini = root.querySelector('#minimap');
  ctx2d = canvas.getContext('2d');
  mctx = mini.getContext('2d');
  bindCanvas();
  draw();
  // Les polices emoji peuvent arriver après le premier dessin : on redessine.
  document.fonts?.ready.then(() => draw());
  onArtReady(() => { if (document.getElementById('world')) requestAnimationFrame(draw); });
  setTimeout(draw, 350);
  // Animation douce des bandes errantes (pulsation et marche).
  // Animation douce : brume ondulante, indices, événements, bandes errantes (≈ 6 images/s, coupée si l'onglet est caché).
  if (!window.__mapAnim) window.__mapAnim = setInterval(() => { if (!document.hidden && document.getElementById('world') && !drag) draw(); }, document.documentElement.classList.contains('lite') ? 600 : 160);
  if (!window.__mapResize) {
    window.__mapResize = true;
    addEventListener('resize', () => { if (document.getElementById('world')) draw(); });
  }
}

/** Mise à jour légère (sans reconstruire le canvas) lors des synchronisations. */
export function refresh(root, g, res, ctx) {
  game = g;
  if (!root.querySelector('#world')) return false;
  draw();
  const panel = root.querySelector('#tile-panel');
  const typing = panel?.contains(document.activeElement) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName);
  if (panel && !typing) panel.innerHTML = panelHTML(g, res);
  const hud = root.querySelector('#map-hud');
  if (hud) { hud.innerHTML = hudHTML(g); lastHudRegion = null; }
  updateSheet();
  ctx.tick();
  return true;
}

/* ------------------------------- Fenêtres -------------------------------- */
function attackModal(mode, ctx) {
  const g = ctx.game();
  const i = sel.y * g.map.size + sel.x;
  const p = g.map.pois.find((q) => q.i === i);
  const enemyPow = p.t === 'dungeon' ? p.floors.filter((f) => !f.cleared).reduce((a, f) => a + f.power, 0) * 0.75 : p.power;
  const { x, y } = sel;
  armyPicker(ctx, {
    title: p.t === 'boss' ? `🐉 ${esc(p.boss.name)}` : mode === 'annex' ? '🏳️ Annexer le village' : `⚔️ ${esc(p.name || POI_TYPES[p.t].name)}`,
    enemyPow, siege: p.t === 'enemy' ? p.wall : null,
    onGo: async (payload) => {
      await marchTo(x, y);
      const out = await ctx.act('/game/map-action', { x, y, action: mode, payload });
      if (out?.result?.battle) showBattle(out.result.battle, ctx);
    },
  });
}

function warbandModal(wb, ctx) {
  armyPicker(ctx, {
    title: `🏴 Intercepter ${esc(wb.name)}`, subtitle: `Bande errante de niveau ${wb.lvl} en marche vers votre château. Battez-la avant qu’elle n’arrive !`,
    enemyPow: wb.power, goLabel: 'Intercepter',
    onGo: async (payload) => {
      await marchTo(wb.x, wb.y);
      const out = await ctx.act('/game/warband', { id: wb.id, payload });
      if (out?.result?.battle) showBattle(out.result.battle, ctx);
    },
  });
}

/** Résultat d'une bataille dans la modale. */
export async function showBattle(battle, ctx) {
  const g0 = ctx.game();
  await playBattleScene(battle, { hero: g0?.hero });
  const g = ctx.game();
  const revive = battle.winner !== 'attacker' && g?.ads?.revivable ? adButton(g, 'revive', 'Réanimer 60 % de l’armée et soigner le héros') : '';
  openModal(`${battleHTML(battle, 'attacker')}
    ${revive ? `<div class="revive-box">💀 Défaite… mais tout n’est pas perdu. ${revive}</div>` : ''}
    <div class="row" style="justify-content:flex-end;margin-top:1rem">
      <button class="btn" data-go="reports">Voir les rapports</button>
      <button class="btn btn-primary" data-close>Continuer</button>
    </div>`, (root) => {
    root.querySelector('[data-close]').addEventListener('click', closeModal);
    root.querySelector('[data-go]').addEventListener('click', () => { closeModal(); ctx.go('reports'); });
  });
}

async function riddleModal(ctx) {
  const { x, y } = sel;
  const out = await ctx.act('/game/map-action', { x, y, action: 'riddle-open' });
  const q = out?.result?.quiz;
  if (!q) return;
  const stars = '★'.repeat(q.difficulty) + '☆'.repeat(3 - q.difficulty);
  openModal(`
    <div class="riddle">
      <div class="riddle-head"><span class="pill">${esc(q.category)}</span><span class="pill gold">${stars} ${esc(q.difficultyName)}</span></div>
      <div class="riddle-stone">🗿</div>
      <h2 class="riddle-q">« ${esc(q.question)} »</h2>
      <div class="riddle-choices">${q.choices.map((c, k) => `<button class="btn choice" data-k="${k}">${esc(c)}</button>`).join('')}</div>
      <div id="riddle-result"></div>
    </div>`, (root) => {
    root.querySelectorAll('.choice').forEach((b) => b.addEventListener('click', async () => {
      root.querySelectorAll('.choice').forEach((x2) => { x2.disabled = true; });
      const answer = q.choices[Number(b.dataset.k)];
      const r = await ctx.act('/game/map-action', { x, y, action: 'riddle-answer', payload: { answer } });
      const a = r?.result?.answer;
      if (!a) return;
      root.querySelectorAll('.choice').forEach((x2) => {
        if (x2.textContent === a.answer) x2.classList.add('right');
        else if (x2 === b) x2.classList.add('wrong');
      });
      root.querySelector('#riddle-result').innerHTML = `
        <div class="riddle-verdict ${a.correct ? 'ok' : 'bad'}">${a.correct ? '✅ Bonne réponse !' : '❌ Mauvaise réponse'}</div>
        <p>${esc(a.why)}</p>
        ${a.correct ? `<p>Récompense : ${rewardHTML(a.reward)} <span class="pill">✨ ${a.reward.xp} XP</span></p>` : `<p class="bad">Tribut : ${Object.entries(a.penalty).map(([k, v]) => `${RESOURCE_INFO[k].icon} −${fmt(v)}`).join(' ')}</p>`}
        <div class="row" style="justify-content:flex-end"><button class="btn btn-primary" data-close>Continuer</button></div>`;
      root.querySelector('[data-close]').addEventListener('click', closeModal);
    }));
  });
}

function caravanModal(ctx) {
  const g = ctx.game();
  const { x, y } = sel;
  const p = g.map.pois.find((q) => q.i === y * g.map.size + x);
  const VALUE = { wood: 1, stone: 1.25, food: 0.8, gold: 3.3 };
  const gives = RESOURCES.filter((r) => r !== p.spec);
  openModal(`
    <h2>🐪 Caravane vers ${esc(p.name)}</h2>
    <p class="muted">Échangez vos surplus contre leur spécialité (${RESOURCE_INFO[p.spec].icon} ${RESOURCE_INFO[p.spec].name}) à un taux plus avantageux que le marché (+15 %). Trajet : ${formatDuration(20 * distanceFromCastle(x, y))}. Trois caravanes au maximum.</p>
    <div class="row"><label style="flex:1">J’envoie<select id="cv-give">${gives.map((r) => `<option value="${r}">${RESOURCE_INFO[r].icon} ${RESOURCE_INFO[r].name}</option>`).join('')}</select></label>
    <label style="flex:1">Quantité<input id="cv-qty" type="number" min="50" step="50" value="500"/></label></div>
    <div class="effect" id="cv-quote" style="margin:.6rem 0"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn btn-ghost" data-close>Annuler</button><button class="btn btn-gold" id="cv-go">Envoyer</button></div>`, (root) => {
    const upd = () => {
      const give = root.querySelector('#cv-give').value, qty = Math.floor(Number(root.querySelector('#cv-qty').value) || 0);
      root.querySelector('#cv-quote').innerHTML = `Retour : <b>${fmt(Math.floor(qty * (VALUE[give] / VALUE[p.spec]) * 1.15))} ${RESOURCE_INFO[p.spec].icon}</b> (stock : ${fmt(ctx.res()[give])} ${RESOURCE_INFO[give].icon})`;
    };
    root.addEventListener('input', upd); upd();
    root.querySelector('[data-close]').addEventListener('click', closeModal);
    root.querySelector('#cv-go').addEventListener('click', async () => {
      const payload = { give: root.querySelector('#cv-give').value, qty: Math.floor(Number(root.querySelector('#cv-qty').value) || 0) };
      closeModal();
      await ctx.act('/game/map-action', { x, y, action: 'caravan', payload }, null, true);
    });
  });
}

/** Fenêtre de récompense simple (lignes de butin). */
function lootModal(title, lines) {
  openModal(`<div class="action-result win"><div class="big-icon">✨</div><h2>${esc(title)}</h2>
    <div class="loot-lines">${lines.map((l) => `<span class="pill gold">${esc(l)}</span>`).join(' ')}</div>
    <div class="row" style="justify-content:center;margin-top:1rem"><button class="btn btn-primary" data-close>Continuer</button></div></div>`,
  (root) => root.querySelector('[data-close]').addEventListener('click', closeModal));
}

/** Événement de carte : 2 à 4 choix aux conséquences incertaines. */
function eventModal(ctx, id) {
  const g = ctx.game();
  const ev = (g.map.events || []).find((q) => q.id === id);
  if (!ev) return;
  const def = MAP_EVENTS[ev.type];
  const res = ctx.res();
  const costLine = (c) => (c ? RESOURCES.filter((r) => c[r] > 0).map((r) => `<span class="${res[r] < c[r] ? 'bad' : ''}">${RESOURCE_INFO[r].icon} ${short(c[r])}</span>`).join(' ') : '');
  openModal(`<div class="map-event ${ev.secret ? 'secret' : ''}">
      <div class="ev-icon">${def.icon}</div>
      <h2>${def.name}</h2>${ev.secret ? '<p><span class="pill gold">✨ Rencontre secrète — rarissime</span></p>' : ''}
      <p class="ev-text">« ${esc(def.text)} »</p>
      <div class="ev-choices">${ev.choices.map((c, k) => {
    const poor = c.cost && RESOURCES.some((r) => (c.cost[r] || 0) > (res[r] || 0));
    return `<button class="btn ev-choice" data-k="${k}" ${poor ? 'disabled' : ''}><b>${esc(c.label)}</b><small>${esc(c.hint)}${c.fight ? ` · ⚔️ combat (puissance ${fmt(c.power)})` : ''}</small>${c.cost ? `<small class="ev-cost">Coût : ${costLine(c.cost)}</small>` : ''}</button>`;
  }).join('')}</div>
      <div class="row" style="justify-content:flex-end;margin-top:.6rem"><button class="btn btn-ghost" data-close>Plus tard</button></div>
    </div>`, (root) => {
    root.querySelector('[data-close]').addEventListener('click', closeModal);
    root.querySelectorAll('.ev-choice').forEach((b) => b.addEventListener('click', async () => {
      const k = Number(b.dataset.k);
      const ch = ev.choices[k];
      const send = async (payload) => {
        const out = await ctx.act('/game/explo/event', { id: ev.id, choice: k, payload });
        const r = out?.result;
        if (!r) return;
        if (r.battle) { await showBattle(r.battle, ctx); return; }
        openModal(`<div class="action-result ${r.won ? 'win' : 'loss'}"><div class="big-icon">${def.icon}</div><h2>${esc(def.name)}</h2>
          <p class="ev-text">${esc(r.text)}</p>
          ${r.lines.length ? `<div class="loot-lines">${r.lines.map((l) => `<span class="pill ${/^[−-]/.test(l) ? 'bad' : 'gold'}">${esc(l)}</span>`).join(' ')}</div>` : '<p class="muted">Aucune conséquence.</p>'}
          <div class="row" style="justify-content:center;margin-top:1rem"><button class="btn btn-primary" data-close>Continuer</button></div></div>`,
        (r2) => r2.querySelector('[data-close]').addEventListener('click', closeModal));
      };
      if (ch.fight) {
        closeModal();
        armyPicker(ctx, { title: `${def.icon} ${esc(ch.label)}`, subtitle: esc(def.name), enemyPow: ch.power, goLabel: 'Combattre', onGo: (payload) => send(payload) });
      } else { closeModal(); await send({}); }
    }));
  });
}

/** Énigme d'un lieu unique (Tour du Mage, Arbre-Monde). */
async function landmarkQuiz(ctx) {
  const { x, y } = sel;
  const lm = landmarkAt(y * N() + x);
  const out = await ctx.act('/game/explo/landmark', { x, y, action: 'quiz-open' });
  const q = out?.result?.quiz;
  if (!q) return;
  openModal(`<div class="riddle">
      <div class="riddle-head"><span class="pill">${esc(q.category || 'Savoir')}</span><span class="pill gold">★★★ ${esc(LANDMARKS[lm.type].name)}</span></div>
      <div class="riddle-stone">${iconSVG('poi', LANDMARKS[lm.type].icon, 64)}</div>
      <h2 class="riddle-q">« ${esc(q.question)} »</h2>
      <div class="riddle-choices">${q.choices.map((c, k) => `<button class="btn choice" data-k="${k}">${esc(c)}</button>`).join('')}</div>
      <div id="riddle-result"></div></div>`, (root) => {
    root.querySelectorAll('.choice').forEach((b) => b.addEventListener('click', async () => {
      root.querySelectorAll('.choice').forEach((x2) => { x2.disabled = true; });
      const answer = q.choices[Number(b.dataset.k)];
      const r = (await ctx.act('/game/explo/landmark', { x, y, action: 'quiz-answer', payload: { answer } }))?.result;
      if (!r) return;
      root.querySelectorAll('.choice').forEach((x2) => {
        if (x2.textContent === r.answer) x2.classList.add('right');
        else if (x2 === b) x2.classList.add('wrong');
      });
      root.querySelector('#riddle-result').innerHTML = `<div class="riddle-verdict ${r.correct ? 'ok' : 'bad'}">${r.correct ? '✅ Bonne réponse !' : '❌ Mauvaise réponse — la porte se referme 12 h'}</div>
        ${r.why ? `<p>${esc(r.why)}</p>` : ''}${r.lines ? `<div class="loot-lines">${r.lines.map((l) => `<span class="pill gold">${esc(l)}</span>`).join(' ')}</div>` : ''}
        <div class="row" style="justify-content:flex-end"><button class="btn btn-primary" data-close>Continuer</button></div>`;
      root.querySelector('[data-close]').addEventListener('click', closeModal);
    }));
  });
}

export const actions = {
  zoom: (el) => { cam.zoom *= Number(el.dataset.f); clampCam(); draw(); },
  center: () => { cam.x = mapCenter() + 0.5; cam.y = mapCenter() + 0.5; cam.zoom = window.innerWidth < 700 ? 1.6 : 1; draw(); },
  explore: async (el, ctx) => {
    const out = await ctx.act('/game/explore', sel);
    const r = out?.result;
    if (r?.encounter) setTimeout(() => eventModal(ctx, r.encounter), 500);
  },
  'go-explo': (el, ctx) => ctx.go('exploration'),
  'sheet-more': () => document.getElementById('tile-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
  'sheet-close': () => { sel = null; select(null); },
  'map-event': (el, ctx) => eventModal(ctx, el.dataset.id),
  treasure: async (el, ctx) => {
    const out = await ctx.act('/game/explo/treasure', sel);
    if (out?.result?.lines) lootModal('💰 Trésor du jour', out.result.lines);
  },
  landmark: async (el, ctx) => {
    const out = await ctx.act('/game/explo/landmark', { ...sel, action: el.dataset.act });
    const lm = landmarkAt(sel.y * N() + sel.x) || {};
    if (out?.result?.lines) lootModal(`🏛️ ${LANDMARKS[lm.type]?.name || 'Lieu unique'}`, out.result.lines);
  },
  'landmark-quiz': (el, ctx) => landmarkQuiz(ctx),
  'landmark-fight': (el, ctx) => {
    const { x, y } = sel;
    const lm = landmarkAt(y * N() + x);
    armyPicker(ctx, { title: `⚔️ ${LANDMARKS[lm.type].name}`, enemyPow: Number(el.dataset.power), onGo: async (payload) => {
      await marchTo(x, y);
      const out = await ctx.act('/game/explo/landmark', { x, y, action: 'attack', payload });
      if (out?.result?.battle) await showBattle(out.result.battle, ctx);
    } });
  },
  'region-boss': (el, ctx) => {
    const b = (ctx.game().map.regionBosses || []).find((q) => q.region === el.dataset.region);
    if (!b) return;
    armyPicker(ctx, { title: `👑 ${esc(b.name)}`, subtitle: `Boss des ${REGIONS[b.region].name}.`, enemyPow: b.power, goLabel: 'Affronter', onGo: async (payload) => {
      const [x, y] = [b.i % N(), Math.floor(b.i / N())];
      await marchTo(x, y);
      const out = await ctx.act('/game/explo/region-boss', { region: b.region, payload });
      if (out?.result?.battle) await showBattle(out.result.battle, ctx);
    } });
  },
  'daily-boss': (el, ctx) => {
    const b = ctx.game().map.dailyBoss;
    if (!b) return;
    armyPicker(ctx, { title: `🌙 ${esc(b.boss.name)}`, subtitle: 'Boss voyageur du jour.', enemyPow: b.power, goLabel: 'Affronter', onGo: async (payload) => {
      await marchTo(b.i % N(), Math.floor(b.i / N()));
      const out = await ctx.act('/game/explo/daily-boss', { payload });
      if (out?.result?.battle) await showBattle(out.result.battle, ctx);
    } });
  },
  collect: (el, ctx) => ctx.act('/game/map-action', { ...sel, action: 'collect' }, null, true),
  ally: (el, ctx) => ctx.act('/game/map-action', { ...sel, action: 'ally' }, null, true),
  embassy: (el, ctx) => ctx.act('/game/map-action', { ...sel, action: 'embassy' }, null, true),
  route: (el, ctx) => ctx.act('/game/map-action', { ...sel, action: 'route' }, null, true),
  'caravan-modal': (el, ctx) => caravanModal(ctx),
  riddle: (el, ctx) => riddleModal(ctx),
  search: async (el, ctx) => {
    const out = await ctx.act('/game/map-action', { ...sel, action: 'search' }, null, true);
    if (out?.result?.battle) showBattle(out.result.battle, ctx);
  },
  'attack-modal': (el, ctx) => attackModal(el.dataset.mode, ctx),
  warband: (el, ctx) => { const wb = (ctx.game().map.warbands || []).find((w) => w.id === el.dataset.id); if (wb) warbandModal(wb, ctx); },
  secret: (el, ctx) => ctx.act('/game/secret', sel, null, true),
  'action-mode': (el, ctx) => playAction(ctx),
};

/** Lance un niveau d'action puis envoie le résultat au serveur. */
export async function playAction(ctx, x = sel.x, y = sel.y) {
  const out = await ctx.act('/game/map-action', { x, y, action: 'action-start' });
  const run = out?.result?.run;
  if (!run) return;
  ctx.pausePolling?.(true);
  (await import('../action/index.js')).startActionRun(run, async (res) => {
    ctx.pausePolling?.(false);
    const end = await ctx.act('/game/map-action', { x, y, action: 'action-end', payload: { runId: run.id, ...res } });
    const r = end?.result;
    if (!r) return;
    const loot = r.loot;
    openModal(`
      <div class="action-result ${r.won ? 'win' : 'loss'}">
        <div class="big-icon">${r.won ? '🏆' : res.retreat ? '🏳️' : '💀'}</div>
        <h2>${r.won ? 'Victoire !' : res.retreat ? 'Retraite' : 'Votre héros est tombé'}</h2>
        <p class="muted">${esc(run.name)} · ${res.kills} ennemis vaincus · ${res.time} s</p>
        ${r.training ? `<p>Entraînement réussi ! Prochaine récompense des catacombes dans ${esc(r.wait)}.</p>` : r.won ? `<p>Butin : ${rewardHTML(loot)} <span class="pill">✨ ${fmt(r.xp)} XP</span>${loot.relic ? ' <span class="pill gold">🏺 Relique !</span>' : ''}</p>` : `<p>${res.retreat ? 'Vous pourrez revenir quand vous voulez.' : 'Votre héros doit se reposer 3 minutes. Les ennemis vaincus reviendront, mais les blessures d’un boss restent.'}</p>`}
        <div class="row" style="justify-content:center"><button class="btn btn-primary" data-close>Continuer</button></div>
      </div>`, (root) => root.querySelector('[data-close]').addEventListener('click', closeModal));
  });
}

/** Anime la marche de l'armée du château vers la cible (≈ 1 s), puis résout le combat. */
function marchTo(x, y) {
  if (!document.getElementById('world')) return Promise.resolve();
  const d = Math.max(Math.abs(x - mapCenter()), Math.abs(y - mapCenter()));
  march = { x, y, start: Date.now(), dur: Math.min(1600, 500 + d * 60) };
  return new Promise((resolve) => {
    const tick = () => { draw(); if (Date.now() - march.start < march.dur) requestAnimationFrame(tick); else { march = null; draw(); resolve(); } };
    requestAnimationFrame(tick);
  });
}
