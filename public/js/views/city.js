/**
 * ============================================================================
 *  Vue illustrée de la cité (SVG animé, dessiné à la volée)
 * ============================================================================
 *  - Chaque bâtiment a 4 apparences selon son niveau (0 = terrain à bâtir,
 *    1-4 bois, 5-9 pierre, 10-14 forteresse, 15+ grandeur).
 *  - Les chantiers en cours affichent un échafaudage animé.
 *  - Habitants et soldats circulent (animateMotion), fumée des cheminées,
 *    drapeaux au vent, nuages, roues à aubes et moulin qui tournent.
 *  - Jour, crépuscule et nuit selon l'heure locale (fenêtres éclairées).
 *  Un clic sur un bâtiment ouvre sa fiche.
 * ============================================================================
 */
import { BUILDINGS } from '/shared/gameData.js';

const tier = (lvl) => (lvl <= 0 ? 0 : lvl <= 4 ? 1 : lvl <= 9 ? 2 : lvl <= 14 ? 3 : 4);

/** Moment de la journée selon l'heure locale. */
function timeOfDay() {
  const h = new Date().getHours();
  if (h >= 21 || h < 6) return 'night';
  if (h >= 18 || h < 8) return 'dusk';
  return 'day';
}

const SKY = {
  day: ['#7fb2dd', '#cfe4f2', '#f3e2b8'],
  dusk: ['#2f3f73', '#c0697a', '#f2b36d'],
  night: ['#060b1f', '#14224a', '#2b3a66'],
};

/* ------------------------------- Éléments -------------------------------- */
const smoke = (x, y, d = 0) => `
  <g class="smoke" style="animation-delay:${d}s"><circle cx="${x}" cy="${y}" r="5"/><circle cx="${x + 4}" cy="${y - 9}" r="7"/><circle cx="${x - 2}" cy="${y - 20}" r="9"/></g>`;
const flag = (x, y, color = '#c0392b', h = 34) => `
  <line x1="${x}" y1="${y}" x2="${x}" y2="${y - h}" stroke="#3b2a1a" stroke-width="2.5"/>
  <path class="flag" d="M${x} ${y - h} l22 6 l-22 8 z" fill="${color}" style="transform-origin:${x}px ${y - h}px"/>`;
const windowLit = (x, y, w = 6, h = 8) => `<rect class="win" x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5"/>`;
const roof = (x, y, w, h, c) => `<path d="M${x - 4} ${y} L${x + w / 2} ${y - h} L${x + w + 4} ${y} Z" fill="${c}" stroke="#2a1d12" stroke-width="1.5"/>`;
const scaffold = (x, y, w, h) => `
  <g class="scaffold"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#c9a46a" stroke-width="2" stroke-dasharray="5 4"/>
  <line x1="${x}" y1="${y}" x2="${x + w}" y2="${y + h}" stroke="#c9a46a" stroke-width="1.5"/><line x1="${x + w}" y1="${y}" x2="${x}" y2="${y + h}" stroke="#c9a46a" stroke-width="1.5"/>
  <text class="hammer" x="${x + w / 2}" y="${y - 6}" text-anchor="middle" font-size="18">🔨</text></g>`;
const plot = (x, y, w, h, label) => `
  <g opacity=".85"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="rgba(60,40,20,.35)" stroke="#e3b54a" stroke-width="1.5" stroke-dasharray="6 5"/>
  <line x1="${x + w / 2}" y1="${y + h}" x2="${x + w / 2}" y2="${y + h / 2 - 6}" stroke="#5a3d22" stroke-width="3"/>
  <rect x="${x + w / 2 - 26}" y="${y + h / 2 - 24}" width="52" height="18" rx="3" fill="#e9d6a6" stroke="#5a3d22"/>
  <text x="${x + w / 2}" y="${y + h / 2 - 11}" text-anchor="middle" font-size="9" fill="#3b2a1a" font-weight="700">${label}</text></g>`;
const levelBadge = (x, y, lvl) => (lvl ? `<g class="lvl-badge"><circle cx="${x}" cy="${y}" r="11"/><text x="${x}" y="${y + 4}" text-anchor="middle">${lvl}</text></g>` : '');

/* ------------------------------- Bâtiments ------------------------------- */
function castle(lvl) {
  const t = tier(lvl);
  const stone = t >= 2 ? '#b9b2a4' : '#a0764a';
  const dark = t >= 2 ? '#8e8678' : '#7a5530';
  const roofC = t >= 4 ? '#d4a52c' : t >= 3 ? '#3f5a8a' : '#8a3324';
  let s = '';
  if (t >= 3) {
    // Tours d'angle
    for (const x of t >= 4 ? [-112, -70, 50, 92] : [-95, 75]) {
      s += `<rect x="${x}" y="-120" width="22" height="120" fill="${dark}" stroke="#2a1d12" stroke-width="1.5"/>${roof(x, -120, 22, 30, roofC)}${windowLit(x + 8, -95)}`;
    }
  }
  if (t >= 2) {
    s += `<rect x="-70" y="-75" width="140" height="75" fill="${stone}" stroke="#2a1d12" stroke-width="2"/>`;
    for (let k = 0; k < 7; k++) s += `<rect x="${-70 + k * 20}" y="-85" width="12" height="10" fill="${stone}" stroke="#2a1d12" stroke-width="1.2"/>`;
  }
  // Donjon central
  const kw = t >= 2 ? 60 : 70, kh = t >= 3 ? 130 : t >= 2 ? 110 : 70;
  s += `<rect x="${-kw / 2}" y="${-kh}" width="${kw}" height="${kh}" fill="${t >= 2 ? stone : '#a0764a'}" stroke="#2a1d12" stroke-width="2"/>`;
  s += roof(-kw / 2, -kh, kw, t >= 3 ? 48 : 36, roofC);
  s += `<path d="M-12 0 v-24 a12 12 0 0 1 24 0 v24z" fill="#3b2a1a"/>`;
  s += windowLit(-18, -kh + 22) + windowLit(12, -kh + 22) + (t >= 2 ? windowLit(-3, -kh + 50) : '');
  s += flag(0, -kh - (t >= 3 ? 48 : 36), t >= 4 ? '#e3b54a' : '#c0392b', 40);
  if (t >= 2) s += flag(-70, -85, '#2f5fa8', 26) + flag(70, -85, '#2f5fa8', 26);
  return s;
}

function sawmill(lvl) {
  const t = tier(lvl);
  let s = `<rect x="-40" y="-40" width="80" height="40" fill="${t >= 2 ? '#8c6a43' : '#a0764a'}" stroke="#2a1d12" stroke-width="1.5"/>${roof(-40, -40, 80, 26, '#6b3a1f')}`;
  s += windowLit(-25, -28) + windowLit(15, -28);
  // Pile de rondins
  for (let k = 0; k < Math.min(3, t + 1); k++) s += `<g transform="translate(${50 + k * 6},${-8 - k * 9})"><rect x="0" y="0" width="34" height="9" rx="4" fill="#9b6b3c" stroke="#4a2f17"/><circle cx="34" cy="4.5" r="4.5" fill="#d9b27c" stroke="#4a2f17"/></g>`;
  // Lame de scie / roue à aubes qui tourne
  s += `<g transform="translate(-56,-16)"><g class="spin"><circle r="${t >= 2 ? 18 : 12}" fill="none" stroke="#5a3d22" stroke-width="3"/>${[0, 45, 90, 135].map((a) => `<line x1="0" y1="0" x2="${Math.cos(a * Math.PI / 180) * (t >= 2 ? 18 : 12)}" y2="${Math.sin(a * Math.PI / 180) * (t >= 2 ? 18 : 12)}" stroke="#5a3d22" stroke-width="2.5"/>`).join('')}</g></g>`;
  s += smoke(25, -60, 0.4);
  return s;
}

function quarry(lvl) {
  const t = tier(lvl);
  let s = '';
  const rocks = 2 + t * 2;
  for (let k = 0; k < rocks; k++) {
    const x = -50 + (k % 4) * 28, y = -10 - Math.floor(k / 4) * 18, r = 14 + (k % 3) * 3;
    s += `<path d="M${x - r} ${y} L${x - r / 2} ${y - r} L${x + r / 2} ${y - r * 1.1} L${x + r} ${y} Z" fill="#9aa3ad" stroke="#4d535a" stroke-width="1.5"/>`;
  }
  if (t >= 2) s += `<g><line x1="60" y1="0" x2="60" y2="-70" stroke="#5a3d22" stroke-width="4"/><line x1="60" y1="-70" x2="20" y2="-60" stroke="#5a3d22" stroke-width="3"/><line class="crane" x1="22" y1="-60" x2="22" y2="-30" stroke="#333" stroke-width="1.5"/><rect class="crane" x="14" y="-30" width="16" height="12" fill="#9aa3ad" stroke="#4d535a"/></g>`;
  return s;
}

function farm(lvl) {
  const t = tier(lvl);
  let s = '';
  const fields = Math.min(6, 1 + Math.ceil(lvl / 3));
  for (let k = 0; k < fields; k++) {
    const x = -110 + (k % 3) * 62, y = -6 - Math.floor(k / 3) * 34;
    s += `<g transform="translate(${x},${y}) skewX(-18)"><rect width="56" height="28" fill="${k % 2 ? '#c9a640' : '#8fae4a'}" stroke="#5c6b2a"/>${[6, 14, 22].map((yy) => `<line x1="2" y1="${yy}" x2="54" y2="${yy}" stroke="rgba(0,0,0,.18)"/>`).join('')}</g>`;
  }
  s += `<g transform="translate(95,-4)"><rect x="-26" y="-34" width="52" height="34" fill="#9a3b2a" stroke="#2a1d12" stroke-width="1.5"/>${roof(-26, -34, 52, 22, '#5e2416')}<rect x="-8" y="-20" width="16" height="20" fill="#3b2a1a"/></g>`;
  if (t >= 2) {
    s += `<g transform="translate(150,-10)"><path d="M-9 0 L-5 -58 L5 -58 L9 0 Z" fill="#e2d4b4" stroke="#2a1d12"/><g transform="translate(0,-58)"><g class="spin slow">${[0, 90, 180, 270].map((a) => `<rect x="-3" y="-34" width="6" height="34" fill="#f3ead2" stroke="#5a3d22" transform="rotate(${a})"/>`).join('')}</g><circle r="4" fill="#5a3d22"/></g></g>`;
  }
  return s;
}

function barracks(lvl) {
  const t = tier(lvl);
  if (t === 1) {
    return [-40, 0, 40].map((x) => `<path d="M${x - 18} 0 L${x} -34 L${x + 18} 0 Z" fill="#d8c79a" stroke="#6b5a35" stroke-width="1.5"/><line x1="${x}" y1="0" x2="${x}" y2="-14" stroke="#6b5a35"/>`).join('') + flag(60, 0, '#c0392b', 40);
  }
  const c = t >= 3 ? '#a9a296' : '#8c6a43';
  let s = `<rect x="-55" y="-42" width="110" height="42" fill="${c}" stroke="#2a1d12" stroke-width="1.5"/>${roof(-55, -42, 110, 24, '#4a3a5a')}`;
  s += windowLit(-40, -30) + windowLit(-20, -30) + windowLit(14, -30) + windowLit(34, -30);
  s += `<rect x="-8" y="-22" width="16" height="22" fill="#3b2a1a"/>`;
  // Mannequins d'entraînement
  s += [72, 92].map((x) => `<g><line x1="${x}" y1="0" x2="${x}" y2="-26" stroke="#5a3d22" stroke-width="3"/><line x1="${x - 9}" y1="-18" x2="${x + 9}" y2="-18" stroke="#5a3d22" stroke-width="3"/><circle cx="${x}" cy="-30" r="5" fill="#d9b27c" stroke="#5a3d22"/></g>`).join('');
  s += flag(-55, -42, '#c0392b', 30) + (t >= 3 ? flag(55, -42, '#c0392b', 30) : '');
  return s;
}

function market(lvl) {
  const t = tier(lvl);
  const stalls = Math.min(5, 1 + Math.ceil(lvl / 3));
  const colors = ['#c0392b', '#2f7fbf', '#e3b54a', '#4f9a4a', '#8e44ad'];
  let s = '';
  for (let k = 0; k < stalls; k++) {
    const x = -90 + k * 44;
    s += `<g transform="translate(${x},0)"><rect x="-16" y="-18" width="32" height="18" fill="#a0764a" stroke="#2a1d12"/>
      <path d="M-20 -18 L20 -18 L16 -32 L-16 -32 Z" fill="${colors[k]}" stroke="#2a1d12"/>
      ${[-12, -4, 4, 12].map((xx, j) => `<path d="M${xx - 4} -18 l4 6 l4 -6" fill="${j % 2 ? '#fff' : colors[k]}" opacity=".85"/>`).join('')}
      <circle cx="-6" cy="-21" r="3" fill="#e3b54a"/><circle cx="4" cy="-21" r="3" fill="#c0392b"/></g>`;
  }
  if (t >= 3) s += `<g transform="translate(130,-6)"><rect x="-20" y="-50" width="40" height="50" fill="#b9b2a4" stroke="#2a1d12"/>${roof(-20, -50, 40, 26, '#3f5a8a')}${windowLit(-6, -38, 12, 10)}</g>`;
  return s;
}

/** Rempart autour du château : palissade, puis pierre, tours supplémentaires. */
function wall(lvl) {
  if (!lvl) return '';
  const t = tier(lvl);
  const c = t >= 2 ? '#a49c8e' : '#8c6a43';
  const towers = Math.min(8, 2 + Math.floor(lvl / 2));
  let s = `<path d="M 300 330 Q 300 215 500 205 Q 700 215 700 330" fill="none" stroke="${c}" stroke-width="${t >= 2 ? 14 : 9}" stroke-linecap="round"/>`;
  if (t >= 2) s += `<path d="M 300 330 Q 300 215 500 205 Q 700 215 700 330" fill="none" stroke="#2a1d12" stroke-width="2" stroke-dasharray="8 6" transform="translate(0,-7)"/>`;
  for (let k = 0; k < towers; k++) {
    const a = Math.PI * (k / (towers - 1));
    const x = 500 - Math.cos(a) * 200, y = 330 - Math.sin(a) * 120;
    s += `<g transform="translate(${x},${y})"><rect x="-10" y="-34" width="20" height="34" fill="${c}" stroke="#2a1d12" stroke-width="1.5"/>${t >= 2 ? roof(-10, -34, 20, 16, '#8a3324') : ''}</g>`;
  }
  return s;
}

/* -------------------------------- Scène ---------------------------------- */
const SLOTS = {
  townhall: { x: 500, y: 300, box: [-120, -190, 240, 200], label: 'Hôtel de ville' },
  sawmill:  { x: 150, y: 300, box: [-80, -80, 175, 90], label: 'Scierie' },
  quarry:   { x: 860, y: 270, box: [-70, -80, 150, 90], label: 'Carrière' },
  farm:     { x: 190, y: 480, box: [-125, -80, 300, 90], label: 'Ferme' },
  barracks: { x: 770, y: 420, box: [-70, -80, 175, 90], label: 'Caserne' },
  market:   { x: 500, y: 470, box: [-110, -50, 265, 60], label: 'Marché' },
};
const DRAW = { townhall: castle, sawmill, quarry, farm, barracks, market };

const HOUSE_SLOTS = [[350, 360], [395, 380], [610, 365], [650, 385], [330, 410], [680, 330], [300, 250], [700, 255], [380, 205], [620, 210], [270, 420], [720, 470], [600, 520], [400, 525], [860, 360], [100, 400], [940, 420], [60, 250]];

function house(x, y, k) {
  const roofs = ['#8a3324', '#6b3a1f', '#4a3a5a', '#7a4a1f'];
  return `<g transform="translate(${x},${y})"><rect x="-14" y="-16" width="28" height="16" fill="#cbb08a" stroke="#2a1d12" stroke-width="1.2"/>${roof(-14, -16, 28, 13, roofs[k % 4])}${windowLit(-4, -11, 7, 6)}<rect x="6" y="-31" width="5" height="9" fill="#6b5a4a"/>${k % 2 === 0 ? smoke(8, -36, (k * 0.7) % 3) : ''}</g>`;
}

/** Petits personnages qui marchent le long d'un chemin. */
function walker(path, dur, delay, color, soldier = false) {
  const body = soldier
    ? `<rect x="-3" y="-12" width="6" height="9" fill="#5b6f8f"/><circle cy="-15" r="3" fill="#e0c19a"/><line x1="4" y1="-16" x2="4" y2="-2" stroke="#ccc" stroke-width="1.5"/>`
    : `<rect x="-3" y="-11" width="6" height="8" rx="2" fill="${color}"/><circle cy="-14" r="3" fill="#e0c19a"/>`;
  return `<g class="walker">${body}<line x1="-2" y1="-3" x2="-2" y2="0" stroke="#3b2a1a" stroke-width="1.5"/><line x1="2" y1="-3" x2="2" y2="0" stroke="#3b2a1a" stroke-width="1.5"/>
    <animateMotion dur="${dur}s" begin="${delay}s" repeatCount="indefinite" rotate="0" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="linear" path="${path}"/></g>`;
}

const PATHS = [
  'M 150 330 Q 320 320 470 330', 'M 520 340 Q 650 360 760 430', 'M 500 340 L 500 470', 'M 190 470 Q 340 460 470 475',
  'M 860 290 Q 700 320 540 330', 'M 300 400 Q 420 420 520 470', 'M 680 330 Q 600 380 520 470',
];

/**
 * Rendu SVG de la cité.
 * @param g état public du jeu
 */
export function cityHTML(g) {
  const tod = timeOfDay();
  const [s1, s2, s3] = SKY[tod];
  const night = tod === 'night';
  const building = (id) => {
    const lvl = g.buildings[id];
    const slot = SLOTS[id];
    const job = g.queue.find((q) => q.building === id);
    const [bx, by, bw, bh] = slot.box;
    const inner = lvl > 0 ? DRAW[id](lvl) : plot(bx + 20, by + 30, Math.min(bw - 40, 150), bh - 30, 'À bâtir');
    return `<g class="bld" data-action="city-building" data-id="${id}" transform="translate(${slot.x},${slot.y})" tabindex="0" role="button" aria-label="${slot.label}">
      <title>${BUILDINGS[id].name} — ${lvl ? `niveau ${lvl}` : 'à construire'}</title>
      <rect class="hit" x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10"/>
      ${inner}
      ${job ? scaffold(bx + 20, by + 20, Math.min(bw - 40, 130), bh - 30) : ''}
      ${levelBadge(0, 16, lvl)}
    </g>`;
  };

  const houses = Math.min(HOUSE_SLOTS.length, 2 + Math.floor(g.villagers / 6));
  const walkers = Math.min(PATHS.length, 1 + Math.floor(g.villagers / 8));
  const soldiers = Math.min(4, Math.ceil(Object.values(g.army).reduce((a, b) => a + b, 0) / 25));
  const colors = ['#9b3b2a', '#3b6f9a', '#5c7a2a', '#8e6a2a', '#6b4a8a', '#a0764a', '#2f6f6a'];

  return `
  <div class="city ${tod}">
    <svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Vue de votre cité">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s1}"/><stop offset=".6" stop-color="${s2}"/><stop offset="1" stop-color="${s3}"/></linearGradient>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#24361f' : '#7da352'}"/><stop offset="1" stop-color="${night ? '#16220f' : '#557a35'}"/></linearGradient>
        <radialGradient id="glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="1000" height="560" fill="url(#sky)"/>
      ${night ? Array.from({ length: 40 }, (_, k) => `<circle class="star" cx="${(k * 137) % 1000}" cy="${(k * 53) % 150}" r="${k % 3 ? 1 : 1.6}" style="animation-delay:${(k % 7) * 0.4}s"/>`).join('') : ''}
      ${night ? '<circle cx="860" cy="70" r="26" fill="#f4efd8"/><circle cx="872" cy="62" r="24" fill="#14224a"/>' : `<circle cx="860" cy="80" r="34" fill="${tod === 'dusk' ? '#f5a85a' : '#fff1b8'}" opacity=".95"/>`}
      <g class="clouds" opacity="${night ? 0.25 : 0.9}">
        <g class="cloud" style="animation-duration:90s"><ellipse cx="120" cy="80" rx="60" ry="18" fill="#fff"/><ellipse cx="160" cy="70" rx="40" ry="16" fill="#fff"/></g>
        <g class="cloud" style="animation-duration:130s;animation-delay:-40s"><ellipse cx="420" cy="50" rx="70" ry="16" fill="#fff"/><ellipse cx="460" cy="42" rx="36" ry="14" fill="#fff"/></g>
      </g>
      <path d="M0 210 Q 150 130 300 190 T 620 170 T 1000 190 V 560 H 0 Z" fill="${night ? '#1d2b3a' : '#7d9bb0'}" opacity=".7"/>
      <path d="M0 240 Q 200 190 400 230 T 800 215 T 1000 235 V 560 H 0 Z" fill="${night ? '#1f3020' : '#6f9050'}"/>
      <rect y="250" width="1000" height="310" fill="url(#grass)"/>
      <path class="river" d="M 1000 300 Q 930 360 960 430 T 900 560" fill="none" stroke="${night ? '#2b4a6b' : '#5a9bd0'}" stroke-width="26" stroke-linecap="round"/>
      <path d="M 150 330 Q 320 320 470 330 M 520 340 Q 650 360 760 430 M 500 340 L 500 470 M 190 470 Q 340 460 470 475 M 860 290 Q 700 320 540 330" stroke="${night ? '#4a3d2c' : '#c8ad7a'}" stroke-width="9" fill="none" stroke-linecap="round" opacity=".75"/>
      ${[[40, 200], [80, 215], [960, 210], [930, 240], [30, 520], [70, 540], [980, 520]].map(([x, y]) => `<g transform="translate(${x},${y})"><rect x="-3" y="-4" width="6" height="12" fill="#5a3d22"/><circle cy="-14" r="16" fill="${night ? '#1d3a22' : '#3f6b3a'}"/></g>`).join('')}
      <g class="bld" data-action="city-building" data-id="wall" tabindex="0" role="button" aria-label="Mur d’enceinte"><title>Mur d’enceinte — ${g.buildings.wall ? `niveau ${g.buildings.wall}` : 'à construire'}</title>
        ${g.buildings.wall ? wall(g.buildings.wall) : `<g transform="translate(500,150)">${plot(-60, -30, 120, 40, 'Rempart')}</g>`}
        ${g.queue.find((q) => q.building === 'wall') ? '<text class="hammer" x="500" y="150" text-anchor="middle" font-size="22">🔨</text>' : ''}
      </g>
      ${HOUSE_SLOTS.slice(0, houses).map(([x, y], k) => house(x, y, k)).join('')}
      ${['quarry', 'sawmill', 'townhall', 'barracks', 'market', 'farm'].map(building).join('')}
      ${Array.from({ length: walkers }, (_, k) => walker(PATHS[k], 18 + k * 4, k * 1.7, colors[k % colors.length])).join('')}
      ${Array.from({ length: soldiers }, (_, k) => walker('M 700 440 L 840 440', 9 + k, k * 1.3, '', true)).join('')}
      ${night ? '<rect width="1000" height="560" fill="#0a1030" opacity=".28" pointer-events="none"/>' : ''}
    </svg>
    <div class="city-legend">${tod === 'night' ? '🌙 Nuit' : tod === 'dusk' ? '🌇 Crépuscule' : '☀️ Jour'} · touchez un bâtiment pour l’améliorer</div>
  </div>`;
}
