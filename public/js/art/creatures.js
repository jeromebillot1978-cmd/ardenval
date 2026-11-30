/**
 * ============================================================================
 *  ARDENVAL — Portraits des ennemis, boss et titans (SVG générés)
 * ============================================================================
 *  Un générateur par archétype (humanoïde, loup, ours, araignée, crâne,
 *  spectre, goule, golem, dragon, hydre, kraken, géant, démon…) et une
 *  fiche par créature (couleurs, coiffe, yeux, arme, cornes, couronne).
 *  Les boss et titans ont un cadre écarlate et or, des yeux luisants et une
 *  aura. Aucun fichier image.
 * ============================================================================
 */
const DEFS = `<defs>
<radialGradient id="cBg" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#3a2d3f"/><stop offset=".7" stop-color="#1a1320"/><stop offset="1" stop-color="#0b080e"/></radialGradient>
<radialGradient id="cBgB" cx=".5" cy=".4" r=".75"><stop offset="0" stop-color="#7a2418"/><stop offset=".65" stop-color="#3a0d08"/><stop offset="1" stop-color="#160403"/></radialGradient>
<linearGradient id="cGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".35" stop-color="#e3b54a"/><stop offset=".6" stop-color="#9c6b1c"/><stop offset="1" stop-color="#f3cf6e"/></linearGradient>
<linearGradient id="cIron" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef1f4"/><stop offset=".5" stop-color="#9aa3ad"/><stop offset="1" stop-color="#4a525c"/></linearGradient>
<linearGradient id="cShine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="cAura" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff6a3a" stop-opacity=".55"/><stop offset="1" stop-color="#ff6a3a" stop-opacity="0"/></radialGradient>
<filter id="cGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="cDrop"><feDropShadow dx="0" dy="1.5" stdDeviation="1.2" flood-color="#000" flood-opacity=".7"/></filter>
</defs>`;

const eyes = (x1, x2, y, col, r = 2.2) => `<g filter="url(#cGlow)"><circle cx="${x1}" cy="${y}" r="${r}" fill="${col}"/><circle cx="${x2}" cy="${y}" r="${r}" fill="${col}"/></g>`;
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
};

/* ------------------------------ Archétypes ------------------------------ */
function humanoid(o) {
  const skin = o.skin || '#d9a07a', cloth = o.cloth || '#5a3a1e';
  const head = `<ellipse cx="32" cy="30" rx="11" ry="13" fill="${skin}"/><ellipse cx="28" cy="26" rx="4" ry="5" fill="#fff" opacity=".12"/>`;
  const body = `<path d="M12 60 q2 -16 20 -18 q18 2 20 18 z" fill="${cloth}"/><path d="M20 60 q2 -10 12 -12 q10 2 12 12" fill="${shade(cloth, 0.75)}"/>`;
  const gear = {
    hood: `<path d="M18 34 q-2 -22 14 -24 q16 2 14 24 q-4 -12 -14 -12 q-10 0 -14 12 z" fill="${o.hat || '#2a2230'}"/>`,
    helm: `<path d="M19 30 q0 -16 13 -17 q13 1 13 17 z" fill="url(#cIron)"/><rect x="19" y="27" width="26" height="4" fill="#4a525c"/><path d="M31 18 v12" stroke="#4a525c" stroke-width="2"/>`,
    greathelm: `<path d="M19 40 v-14 q0 -13 13 -13 q13 0 13 13 v14 z" fill="url(#cIron)"/><rect x="22" y="27" width="20" height="3" fill="#111"/><path d="M32 31 v8" stroke="#111" stroke-width="1.6"/>`,
    blackhelm: `<path d="M19 40 v-14 q0 -13 13 -13 q13 0 13 13 v14 z" fill="#222028"/><rect x="22" y="27" width="20" height="3" fill="#ff3b2a"/><path d="M19 22 l-6 -8 l8 4 M45 22 l6 -8 l-8 4" fill="#222028"/>`,
    bandana: `<path d="M20 24 q12 -8 24 0 v4 h-24 z" fill="${o.hat || '#8b1e24'}"/><path d="M44 24 l6 4 l-6 2" fill="${o.hat || '#8b1e24'}"/>`,
    witchhat: `<path d="M16 24 h32 l-6 -3 l-6 -16 q-8 4 -10 16 z" fill="${o.hat || '#2a1f3a'}"/><path d="M16 24 h32" stroke="#6a4a8a" stroke-width="2"/>`,
    crown: `<path d="M20 20 l3 -8 l5 6 l4 -9 l4 9 l5 -6 l3 8 z" fill="url(#cGold)"/>`,
    horns: `<path d="M21 22 q-8 -6 -6 -16 q4 8 10 10 M43 22 q8 -6 6 -16 q-4 8 -10 10" fill="${o.hornCol || '#e8dcc0'}"/>`,
    none: '',
  }[o.gear || 'none'];
  const face = o.mask ? `<rect x="21" y="31" width="22" height="7" rx="3" fill="${o.mask}"/>` : '';
  const beard = o.beard ? `<path d="M22 35 q10 14 20 0 q-2 10 -10 12 q-8 -2 -10 -12 z" fill="${o.beard}"/>` : '';
  const tusk = o.tusks ? '<path d="M26 37 l-1 -5 l3 3 z M38 37 l1 -5 l-3 3 z" fill="#f2ead8"/>' : '';
  const weapon = {
    sword: '<path d="M50 60 L58 18 l2 2 l-6 40 z" fill="url(#cIron)"/>',
    axe: '<path d="M52 60 L54 22" stroke="#6b4a2b" stroke-width="3"/><path d="M54 22 q10 2 8 14 q-6 -4 -9 -3 z" fill="url(#cIron)"/>',
    bow: '<path d="M52 14 q12 22 0 44" fill="none" stroke="#7a5230" stroke-width="3"/><path d="M52 14 v44" stroke="#ddd" stroke-width=".8"/>',
    crossbow: '<path d="M46 50 h16 M54 44 v14" stroke="#7a5230" stroke-width="3"/><path d="M46 46 q8 -6 16 0" fill="none" stroke="url(#cIron)" stroke-width="2"/>',
    staff: `<path d="M52 60 L56 18" stroke="#5a3a1e" stroke-width="3"/><circle cx="56" cy="15" r="4" fill="${o.orb || '#9b6be0'}" filter="url(#cGlow)"/>`,
    dagger: '<path d="M50 56 l6 -16 l2 1 l-4 16 z" fill="url(#cIron)"/>',
    spear: '<path d="M54 60 V14" stroke="#6b4a2b" stroke-width="2.6"/><path d="M54 6 l4 10 h-8 z" fill="url(#cIron)"/>',
    shield: '<path d="M44 40 h16 v8 q0 10 -8 14 q-8 -4 -8 -14 z" fill="url(#cIron)" stroke="#4a525c"/>',
    lightning: '<path d="M54 12 l-6 14 h6 l-6 16 l12 -20 h-6 l4 -10 z" fill="#ffe680" filter="url(#cGlow)"/>',
    none: '',
  }[o.weapon || 'none'];
  return body + head + beard + face + tusk + gear + eyes(27, 37, 30, o.eyes || '#1a1208', o.eyeR || 1.8) + weapon;
}
const wolf = (o) => `<path d="M10 60 q0 -18 22 -22 q22 4 22 22 z" fill="${shade(o.fur, 0.8)}"/>
  <path d="M14 22 l6 -14 l8 12 M50 22 l-6 -14 l-8 12" fill="${o.fur}"/><path d="M14 26 q4 -12 18 -12 q14 0 18 12 q2 10 -6 18 l-12 10 l-12 -10 q-8 -8 -6 -18 z" fill="${o.fur}"/>
  <path d="M24 40 l8 12 l8 -12 q-8 4 -16 0 z" fill="${shade(o.fur, 1.25)}"/><ellipse cx="32" cy="48" rx="3.6" ry="2.6" fill="#1a1a1a"/>
  ${eyes(25, 39, 31, o.eyes || '#ffd23a', 2.4)}<path d="M28 52 l2 4 l2 -3 l2 3 l2 -4" stroke="#fff" stroke-width="1.2" fill="none"/>`;
const bear = (o) => `<circle cx="18" cy="18" r="7" fill="${o.fur}"/><circle cx="46" cy="18" r="7" fill="${o.fur}"/><circle cx="18" cy="18" r="3.4" fill="${shade(o.fur, 0.6)}"/><circle cx="46" cy="18" r="3.4" fill="${shade(o.fur, 0.6)}"/>
  <ellipse cx="32" cy="34" rx="20" ry="19" fill="${o.fur}"/><ellipse cx="32" cy="42" rx="10" ry="8" fill="${shade(o.fur, 1.35)}"/><ellipse cx="32" cy="38" rx="4" ry="3" fill="#1a1a1a"/>
  ${eyes(24, 40, 30, o.eyes || '#1a1208', 2.2)}<path d="M28 47 q4 3 8 0" stroke="#3a1a0a" stroke-width="1.6" fill="none"/>`;
const spider = (o) => `${[-1, 1].map((s) => [0, 1, 2, 3].map((k) => `<path d="M${32 + s * 8} ${34 + k * 3} q${s * 12} ${-10 + k * 6} ${s * 22} ${2 + k * 6}" stroke="${o.col}" stroke-width="2.4" fill="none"/>`).join('')).join('')}
  <ellipse cx="32" cy="44" rx="13" ry="12" fill="${o.col}"/><path d="M28 40 h8 l-4 8 z" fill="${o.mark || '#c0392b'}"/><circle cx="32" cy="28" r="9" fill="${shade(o.col, 1.2)}"/>
  ${eyes(28, 36, 27, o.eyes || '#ff3b2a', 1.6)}${eyes(30.5, 33.5, 23, o.eyes || '#ff3b2a', 1.1)}${o.crown ? '<path d="M24 20 l2 -6 l3 4 l3 -6 l3 6 l3 -4 l2 6 z" fill="url(#cGold)"/>' : ''}`;
const skull = (o) => `<path d="M16 30 q0 -18 16 -18 q16 0 16 18 q0 8 -6 10 v6 h-20 v-6 q-6 -2 -6 -10 z" fill="${o.bone || '#e8e2d0'}"/>
  <ellipse cx="25" cy="31" rx="5" ry="5.6" fill="#120c08"/><ellipse cx="39" cy="31" rx="5" ry="5.6" fill="#120c08"/>${eyes(25, 39, 31, o.eyes || '#7fd8ff', 1.8)}
  <path d="M30 38 l2 -4 l2 4 z" fill="#120c08"/><path d="M24 46 v5 M28 46 v5 M32 46 v5 M36 46 v5 M40 46 v5" stroke="#5a5040" stroke-width="1.4"/>
  ${o.crown ? '<path d="M18 16 l3 -9 l5 6 l6 -9 l6 9 l5 -6 l3 9 z" fill="url(#cGold)"/><circle cx="32" cy="9" r="2" fill="#7fd8ff"/>' : ''}${o.robe ? `<path d="M10 64 q2 -14 12 -16 h20 q10 2 12 16 z" fill="${o.robe}"/>` : ''}`;
const wraith = (o) => `<path d="M14 62 q-2 -20 4 -34 q4 -16 14 -18 q10 2 14 18 q6 14 4 34 l-6 -6 l-6 6 l-6 -6 l-6 6 l-6 -6 z" fill="${o.col || '#9fb3c8'}" opacity=".88"/>
  <path d="M20 34 q12 -12 24 0 q-2 10 -12 12 q-10 -2 -12 -12 z" fill="#0b0d14"/>${eyes(27, 37, 36, o.eyes || '#9fe6ff', 2.2)}`;
const ghoul = (o) => `<path d="M12 62 q2 -16 20 -18 q18 2 20 18 z" fill="#3a3a2a"/><path d="M19 32 q-1 -20 13 -20 q14 0 13 20 q-2 12 -13 14 q-11 -2 -13 -14 z" fill="${o.skin || '#8a9a6a'}"/>
  ${eyes(26, 38, 28, '#e6ff6a', 2.2)}<path d="M25 38 h14 l-2 5 h-10 z" fill="#2a1a10"/><path d="M27 38 v3 M31 38 v4 M35 38 v3" stroke="#e8dcc0" stroke-width="1.4"/><path d="M20 22 l6 4 M44 22 l-6 4" stroke="#4a5a3a" stroke-width="1.6"/>`;
const golem = (o) => `<path d="M12 62 l4 -18 h32 l4 18 z" fill="${shade(o.col, 0.8)}"/><path d="M16 46 l2 -30 l14 -4 l14 4 l2 30 z" fill="${o.col}"/>
  <path d="M18 24 l10 6 M46 22 l-8 10 M26 40 l6 -4 l8 6" stroke="${shade(o.col, 0.55)}" stroke-width="1.6" fill="none"/>${eyes(26, 38, 30, o.eyes || '#7fd8ff', 2.4)}
  <path d="M26 38 h12" stroke="${o.eyes || '#7fd8ff'}" stroke-width="2" filter="url(#cGlow)"/>${o.moss ? '<path d="M16 18 q8 -6 16 -6 q8 0 16 6 q-8 -2 -16 -2 q-8 0 -16 2 z" fill="#5a8a3a"/>' : ''}`;
const dragon = (o) => `<path d="M6 40 q8 -10 16 -4 q-6 -14 4 -22 q10 -6 22 0 q8 6 8 14 l6 4 q-2 6 -10 6 q-2 10 -12 14 q-14 4 -26 -4 z" fill="${o.col}"/>
  <path d="M26 14 l-6 -10 l10 6 M40 12 l4 -10 l2 12" fill="${shade(o.col, 1.4)}"/><path d="M50 32 l8 2 l-8 3" fill="${shade(o.col, 0.6)}"/>
  ${eyes(40, 40, 24, o.eyes || '#ffd23a', 2.6)}<path d="M20 40 q10 6 22 2" stroke="${shade(o.col, 0.6)}" stroke-width="1.4" fill="none"/>
  ${o.fire ? '<path d="M56 36 q6 2 8 -2 q-2 6 -8 6 q4 4 0 6" fill="#ff8a2e" filter="url(#cGlow)"/>' : ''}${o.wings ? `<path d="M8 30 q-6 -16 6 -24 q2 10 10 14 z" fill="${shade(o.col, 0.7)}"/>` : ''}`;
const hydra = (o) => `${[-14, 0, 14].map((dx, i) => `<path d="M${32 + dx * 0.6} 62 q${dx * 0.4} -20 ${dx} -36" stroke="${o.col}" stroke-width="8" fill="none" stroke-linecap="round"/>
  <ellipse cx="${32 + dx}" cy="${22 - (i === 1 ? 6 : 0)}" rx="7" ry="5.5" fill="${o.col}"/>${eyes(30 + dx, 35 + dx, 21 - (i === 1 ? 6 : 0), '#ffe23a', 1.3)}`).join('')}`;
const kraken = (o) => `${[0, 1, 2, 3, 4].map((k) => `<path d="M${16 + k * 8} 44 q${-6 + k * 3} 10 ${-2 + k} 18" stroke="${o.col}" stroke-width="5" fill="none" stroke-linecap="round"/>`).join('')}
  <path d="M14 40 q0 -28 18 -30 q18 2 18 30 z" fill="${o.col}"/>${eyes(25, 39, 32, '#ffe23a', 3)}<circle cx="25" cy="32" r="1.2" fill="#000"/><circle cx="39" cy="32" r="1.2" fill="#000"/>`;
const giant = (o) => `<path d="M8 62 q2 -18 24 -20 q22 2 24 20 z" fill="${shade(o.col, 0.8)}"/><path d="M16 36 q-2 -24 16 -24 q18 0 16 24 q-2 10 -16 10 q-14 0 -16 -10 z" fill="${o.col}"/>
  <path d="M18 38 q14 16 28 0 q-2 12 -14 14 q-12 -2 -14 -14 z" fill="${o.beard || '#e6eef5'}"/>${eyes(26, 38, 28, o.eyes || '#7fd8ff', 2.2)}<path d="M22 22 h8 M34 22 h8" stroke="${shade(o.col, 0.6)}" stroke-width="2.4"/>`;
const demon = (o) => `<path d="M10 62 q2 -18 22 -20 q20 2 22 20 z" fill="${shade(o.col, 0.7)}"/><path d="M18 30 q0 -16 14 -16 q14 0 14 16 q0 12 -14 14 q-14 -2 -14 -14 z" fill="${o.col}"/>
  <path d="M19 22 q-10 -6 -8 -18 q4 10 12 12 M45 22 q10 -6 8 -18 q-4 10 -12 12" fill="#2a1a1a"/>${eyes(26, 38, 28, '#ffe23a', 2.4)}<path d="M25 37 l3 3 l4 -3 l4 3 l3 -3" stroke="#fff" stroke-width="1.4" fill="none"/>`;
const bird = (o) => `<path d="M6 44 q14 -34 40 -30 q-8 8 -8 14 q10 -4 20 2 q-14 6 -18 14 q-16 8 -34 0 z" fill="${o.col}"/><path d="M44 16 q8 -4 14 2 l-6 4 q-4 -2 -8 -6 z" fill="${shade(o.col, 1.3)}"/>
  <path d="M58 18 l5 3 l-6 2 z" fill="url(#cGold)"/>${eyes(50, 50, 17, '#fff7c2', 1.6)}${o.fire ? '<path d="M8 44 q-4 -12 4 -18 q-2 8 4 10 q0 -10 8 -12 q-2 10 2 14" fill="#ffcf5a" opacity=".8" filter="url(#cGlow)"/>' : ''}`;
const behemoth = (o) => `<path d="M6 60 q2 -26 26 -28 q24 2 26 28 z" fill="${o.col}"/><path d="M14 34 q-8 -10 -4 -22 q6 10 14 12 M50 34 q8 -10 4 -22 q-6 10 -14 12" fill="#e8dcc0"/>
  <ellipse cx="32" cy="36" rx="16" ry="13" fill="${shade(o.col, 1.2)}"/>${eyes(25, 39, 33, '#ff5a2a', 2.6)}<path d="M24 44 q8 4 16 0" stroke="#2a1010" stroke-width="2" fill="none"/>`;
const headless = () => `<path d="M10 62 q2 -18 22 -22 q20 4 22 22 z" fill="#1c1a22"/><path d="M18 40 h28 v-6 q-14 -4 -28 0 z" fill="url(#cIron)"/>
  <circle cx="32" cy="22" r="11" fill="#e07a1e"/><path d="M24 18 l4 4 l-4 2 z M40 18 l-4 4 l4 2 z M26 27 l3 2 l3 -2 l3 2 l3 -2" fill="#ffe23a" stroke="#ffe23a" stroke-width="1" filter="url(#cGlow)"/><path d="M32 11 q2 -5 5 -5" stroke="#3a6a2a" stroke-width="2" fill="none"/>`;
const mist = () => `<circle cx="32" cy="30" r="24" fill="#cfd6e6" opacity=".25"/><path d="M12 62 q-2 -26 8 -38 q6 -14 12 -14 q6 0 12 14 q10 12 8 38 z" fill="#3a3f58"/>
  <path d="M20 30 q12 -12 24 0 q-2 12 -12 14 q-10 -2 -12 -14 z" fill="#0b0d14"/><path d="M18 18 l3 -9 l5 6 l6 -9 l6 9 l5 -6 l3 9 z" fill="#cfd6e6"/>${eyes(27, 37, 32, '#bfe9ff', 2.6)}`;

/* ------------------------------ Fiches ---------------------------------- */
const SPEC = {
  brigand: [humanoid, { gear: 'bandana', hat: '#6b2a1e', mask: '#2a2020', weapon: 'dagger', cloth: '#4a3a2a' }],
  cutthroat: [humanoid, { gear: 'hood', hat: '#1d1d24', mask: '#111', weapon: 'dagger', cloth: '#26222c', eyes: '#d24b3c' }],
  crossbow: [humanoid, { gear: 'hood', hat: '#3a4a2a', weapon: 'crossbow', cloth: '#3a4a2a' }],
  wolf: [wolf, { fur: '#7d8590' }],
  bear: [bear, { fur: '#6b4a2b' }],
  spider: [spider, { col: '#2a2430' }],
  skeleton: [skull, { eyes: '#7fd8ff' }],
  wraith: [wraith, { col: '#9fb3c8' }],
  ghoul: [ghoul, {}],
  mercenary: [humanoid, { gear: 'helm', weapon: 'axe', beard: '#6b4a2b', cloth: '#5a3a1e' }],
  berserker: [humanoid, { gear: 'horns', weapon: 'axe', beard: '#c4612a', skin: '#e0a882', cloth: '#6a2a1a', eyes: '#c0392b' }],
  raider: [humanoid, { gear: 'helm', weapon: 'spear', cloth: '#4a2a1a', beard: '#3a2a1a' }],
  cultist: [humanoid, { gear: 'hood', hat: '#3a1f4a', weapon: 'staff', orb: '#b36bff', cloth: '#3a1f4a', eyes: '#b36bff', eyeR: 2.2 }],
  swampwitch: [humanoid, { gear: 'witchhat', hat: '#24331f', weapon: 'staff', orb: '#8fd06a', skin: '#9ab07a', cloth: '#2a3a24', eyes: '#c8ff6a' }],
  troll: [humanoid, { skin: '#6f8a5a', tusks: true, weapon: 'axe', cloth: '#4a3a2a', eyes: '#ffd23a' }],
  golem: [golem, { col: '#8f8a80', moss: true }],
  blackknight: [humanoid, { gear: 'blackhelm', weapon: 'sword', cloth: '#1c1a22' }],
  elitearcher: [humanoid, { gear: 'helm', weapon: 'bow', cloth: '#2f4f2a' }],
  royalguard: [humanoid, { gear: 'greathelm', weapon: 'shield', cloth: '#8b1e24' }],
  warlord: [humanoid, { gear: 'horns', hornCol: '#3a2a1a', weapon: 'sword', beard: '#2a1a10', cloth: '#5a1a14', eyes: '#ff3b2a' }],
  militia: [humanoid, { weapon: 'spear', cloth: '#6b5a3a', beard: '#8a6a3a' }],
  mistknight: [humanoid, { gear: 'greathelm', weapon: 'sword', cloth: '#3a3f58', eyes: '#bfe9ff' }],
  wyvern: [dragon, { col: '#3f6b5a', wings: true }],
  lich: [skull, { crown: true, robe: '#2a1f3a', eyes: '#9fe6ff' }],
  frostgiant: [giant, { col: '#9fc3dd', beard: '#f2f8fc' }],
  mistdemon: [demon, { col: '#4a3f6a' }],
  runeguard: [golem, { col: '#6d6f75', eyes: '#7fd8ff' }],
  stormarcher: [humanoid, { gear: 'hood', hat: '#2a3a5a', weapon: 'lightning', cloth: '#2a3a5a', eyes: '#ffe680' }],
  // Boss
  'boss:bandit': [humanoid, { gear: 'bandana', hat: '#8b1e24', mask: '#1a1414', weapon: 'sword', cloth: '#5a2a1a', beard: '#3a2412', eyes: '#ffd23a' }],
  'boss:frostqueen': [humanoid, { gear: 'witchhat', hat: '#cfe8f7', weapon: 'staff', orb: '#bfe9ff', skin: '#dfeef7', cloth: '#4a7aa0', eyes: '#7fd8ff', eyeR: 2.4 }],
  'boss:lich': [skull, { crown: true, robe: '#1f1a2e', eyes: '#7fffd8' }],
  'boss:dragon': [dragon, { col: '#8a2a1a', fire: true, wings: true }],
  'boss:hydra': [hydra, { col: '#3f7a4a' }],
  'boss:giant': [giant, { col: '#8a7a6a', beard: '#c9c0ad', eyes: '#ffd23a' }],
  'boss:wolflord': [wolf, { fur: '#3a3f4a', eyes: '#ff3b2a' }],
  'boss:spiderqueen': [spider, { col: '#3a1f3a', crown: true, mark: '#e3b54a' }],
  'boss:colossus': [golem, { col: '#b0a68f', eyes: '#ffcf5a', moss: true }],
  'boss:headless': [headless, {}],
  'boss:witch': [humanoid, { gear: 'witchhat', hat: '#1a1030', weapon: 'staff', orb: '#cfd6e6', skin: '#c9b8d8', cloth: '#2a1a40', eyes: '#cfd6e6', eyeR: 2.4 }],
  'boss:kraken': [kraken, { col: '#4a2a5a' }],
  // Titans
  'titan:colossus': [golem, { col: '#9a9488', eyes: '#ff8a2e' }],
  'titan:kraken': [kraken, { col: '#2a4a6a' }],
  'titan:phoenix': [bird, { col: '#e0572a', fire: true }],
  'titan:lichking': [skull, { crown: true, robe: '#121830', eyes: '#9fe6ff' }],
  'titan:behemoth': [behemoth, { col: '#5a4030' }],
  'titan:stormdragon': [dragon, { col: '#2a4a8a', wings: true, eyes: '#ffe680' }],
  'boss:sovereign': [mist, {}],
};

const cache = new Map();
/**
 * Portrait d'une créature.
 * @param id  identifiant d'ennemi (« wolf »), de boss (« boss:dragon ») ou de titan (« titan:phoenix »)
 */

/* Dégradés partagés : déclarés UNE fois dans la page (au lieu d'être recopiés dans
   chaque icône, ce qui créait des milliers de nœuds et ralentissait Safari). */
let defsMounted = false;
function mountDefs() {
  if (defsMounted || typeof document === 'undefined' || !document.body) return;
  defsMounted = true;
  const d = document.createElement('div');
  d.setAttribute('aria-hidden', 'true');
  // Pas de display:none : les dégradés d'un SVG masqué ne s'affichent pas partout.
  d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  d.innerHTML = `<svg width="0" height="0" focusable="false">${DEFS}</svg>`;
  document.body.appendChild(d);
}

export function creatureSVG(id, size = 48, extraClass = '', standalone = false) {
  const spec = SPEC[id] || SPEC[`boss:${id}`];
  if (!spec) return '';
  let inner = cache.get(id);
  if (!inner) {
    const boss = id.startsWith('boss:') || id.startsWith('titan:') || id === 'sovereign';
    const ring = boss ? 'url(#cGold)' : '#6b5a4a';
    inner = `<circle cx="32" cy="32" r="31" fill="${ring}"/><circle cx="32" cy="32" r="28.5" fill="#160d08"/>
      <clipPath id="cClip"><circle cx="32" cy="32" r="27.5"/></clipPath>
      <g clip-path="url(#cClip)"><rect width="64" height="64" fill="url(#${boss ? 'cBgB' : 'cBg'})"/>${boss ? '<circle cx="32" cy="34" r="26" fill="url(#cAura)"/>' : ''}
      <g filter="url(#cDrop)">${spec[0](spec[1])}</g></g><ellipse cx="32" cy="16" rx="19" ry="8" fill="url(#cShine)"/>`;
    cache.set(id, inner);
  }
  if (!standalone) mountDefs();
  return `<svg class="ico creature ${extraClass}" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-hidden="true">${standalone ? DEFS : ''}${inner}</svg>`;
}
export const hasCreature = (id) => !!(SPEC[id] || SPEC[`boss:${id}`]);
export function creatureDataURL(id) {
  const svg = creatureSVG(id, 64, '', true).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
