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

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * N() + x, px = ox + x * s, py = oy + y * s, t = terrainAt(i);
      if (t !== '.') drawTerrain(c, t, px, py, s, x, y);
      else {
        const f = frontier(x, y);
        c.fillStyle = f ? '#2b231b' : '#18130f';
        c.fillRect(px, py, s + 1, s + 1);
        if (!f) { c.fillStyle = 'rgba(255,255,255,.02)'; if ((x + y) % 2) c.fillRect(px, py, s + 1, s + 1); }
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
  actx.tick();
  if (window.innerWidth < 1100 && panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function bindCanvas() {
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    else if (pointers.size === 2) { const [a, b] = [...pointers.values()]; drag = { pinch: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.zoom }; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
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
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
  mini.addEventListener('click', (e) => {
    const r = mini.getBoundingClientRect();
    cam.x = ((e.clientX - r.left) / r.width) * N();
    cam.y = ((e.clientY - r.top) / r.height) * N();
    clampCam(); draw();
  });
}

/* ------------------------------ Panneau ---------------------------------- */
function panelHTML(g, res) {
  const explored = g.map.terrain.split('').filter((t) => t !== '.').length;
  if (!sel) {
    return `<h3>🧭 Exploration</h3>
      <p class="muted">Faites glisser la carte, zoomez, puis touchez une case. Les cases « ? » sont à portée de vos éclaireurs. Le chiffre coloré indique le niveau du lieu (vert : à votre portée, orange : risqué, rouge : très dangereux).</p>
      <dl class="kv"><dt>Cases explorées</dt><dd>${explored} / ${g.map.terrain.length}</dd>
      <dt>Camps détruits</dt><dd>${g.stats.campsDestroyed || 0}</dd><dt>Mines possédées</dt><dd>${g.stats.minesTaken || 0}</dd>
      <dt>Boss vaincus</dt><dd>${g.stats.bossesKilled || 0}</dd><dt>Énigmes résolues</dt><dd>${g.stats.riddlesSolved || 0}</dd></dl>`;
  }
  const { x, y } = sel;
  const i = y * g.map.size + x;
  const t = g.map.terrain[i];
  const p = g.map.pois.find((q) => q.i === i);
  const coord = `<span class="muted">(${x + 1}, ${y + 1}) · distance ${distanceFromCastle(x, y)}</span>`;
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
    return `${head}${coord}
      <p class="muted">Envoyez des éclaireurs dans la brume. Le coût augmente avec la distance et le relief (montagnes ×2, déserts ×1,6…).</p>
      ${costHTML(cost, res)}<button class="btn btn-gold" data-action="explore">🧭 Explorer</button>`;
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

/* --------------------------------- Rendu --------------------------------- */
export function render(g, res) {
  game = g;
  if (cam.x === null) { cam.x = mapCenter() + 0.5; cam.y = mapCenter() + 0.5; cam.zoom = window.innerWidth < 700 ? 1.6 : 1; }
  return `
    <div class="section-head"><div><h2>🗺️ Terres d’Ardenval</h2><p>Explorez la brume, récoltez, combattez, et faites reculer les ténèbres.</p></div>
      <div class="row">
        <button class="btn btn-sm" data-action="zoom" data-f="1.25" aria-label="Zoom avant">＋</button>
        <button class="btn btn-sm" data-action="zoom" data-f="0.8" aria-label="Zoom arrière">－</button>
        <button class="btn btn-sm" data-action="center">🏰 Centrer</button>
      </div>
    </div>
    <div class="map-wrap">
      <div class="map-stage">
        <canvas id="world" class="world" aria-label="Carte du monde"></canvas>
        <canvas id="minimap" class="minimap" aria-label="Mini-carte"></canvas>
        <div class="legend">
          ${Object.entries(TERRAINS).map(([, t]) => `<span><i style="background:${t.color}"></i>${t.name}</span>`).join('')}
          <span>🏴 Bande errante</span>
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
  if (!window.__mapAnim) window.__mapAnim = setInterval(() => { if (document.getElementById('world') && game?.map?.warbands?.length) draw(); }, 400);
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

export const actions = {
  zoom: (el) => { cam.zoom *= Number(el.dataset.f); clampCam(); draw(); },
  center: () => { cam.x = mapCenter() + 0.5; cam.y = mapCenter() + 0.5; cam.zoom = window.innerWidth < 700 ? 1.6 : 1; draw(); },
  explore: (el, ctx) => ctx.act('/game/explore', sel),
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
