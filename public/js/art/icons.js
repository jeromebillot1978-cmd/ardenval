/**
 * ============================================================================
 *  ARDENVAL — Icônes SVG multicouches (aucun fichier image)
 * ============================================================================
 *  Chaque icône = médaillon (fond dégradé + anneau d'or ciselé + reflet)
 *  + symbole dessiné en couches (dégradés de matière : bois, pierre, fer,
 *  or, cristal, étoffe), ombre portée et rehauts lumineux.
 *  iconSVG(kind, id, size)  →  chaîne SVG autonome (utilisable en HTML et
 *  convertible en image pour le canvas de la carte).
 * ============================================================================
 */
const DEFS = `<defs>
<radialGradient id="aBg" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#2c3f63"/><stop offset=".7" stop-color="#141d33"/><stop offset="1" stop-color="#0a0f1d"/></radialGradient>
<radialGradient id="aBgR" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#6b2a22"/><stop offset=".7" stop-color="#3a1410"/><stop offset="1" stop-color="#1c0806"/></radialGradient>
<radialGradient id="aBgG" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#3f5a2c"/><stop offset=".7" stop-color="#1d2c15"/><stop offset="1" stop-color="#0d150a"/></radialGradient>
<radialGradient id="aBgP" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#4f3570"/><stop offset=".7" stop-color="#241736"/><stop offset="1" stop-color="#120b1c"/></radialGradient>
<linearGradient id="aGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".35" stop-color="#e3b54a"/><stop offset=".6" stop-color="#9c6b1c"/><stop offset="1" stop-color="#f3cf6e"/></linearGradient>
<linearGradient id="aWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b77d44"/><stop offset="1" stop-color="#5d3818"/></linearGradient>
<linearGradient id="aWoodL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5a2b"/><stop offset=".5" stop-color="#c08850"/><stop offset="1" stop-color="#6a4220"/></linearGradient>
<linearGradient id="aStone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4cdbf"/><stop offset="1" stop-color="#77705f"/></linearGradient>
<linearGradient id="aIron" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f4f7"/><stop offset=".45" stop-color="#a7b0ba"/><stop offset="1" stop-color="#555d68"/></linearGradient>
<linearGradient id="aCrys" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8fbff"/><stop offset=".4" stop-color="#7fd8ff"/><stop offset="1" stop-color="#1f6fa8"/></linearGradient>
<linearGradient id="aRed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d24b3c"/><stop offset="1" stop-color="#7a1c16"/></linearGradient>
<linearGradient id="aBlue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f7fd1"/><stop offset="1" stop-color="#1f3b78"/></linearGradient>
<linearGradient id="aWheat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe49a"/><stop offset="1" stop-color="#c98f2a"/></linearGradient>
<linearGradient id="aLeaf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd06a"/><stop offset="1" stop-color="#2f6b2a"/></linearGradient>
<linearGradient id="aPurple" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98cff"/><stop offset="1" stop-color="#4a2484"/></linearGradient>
<radialGradient id="aGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c8"/><stop offset=".4" stop-color="#ffcf5a" stop-opacity=".8"/><stop offset="1" stop-color="#ff9a2e" stop-opacity="0"/></radialGradient>
<radialGradient id="aGlowB" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#9fe6ff" stop-opacity=".85"/><stop offset="1" stop-color="#2f8fc0" stop-opacity="0"/></radialGradient>
<linearGradient id="aShine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
<filter id="aDrop" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.2" flood-color="#000" flood-opacity=".6"/></filter>
</defs>`;

/** Médaillon : fond, anneau d'or ciselé (8 rivets), reflet supérieur. */
function medal(symbol, bg = 'aBg') {
  const rivets = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    return `<circle cx="${32 + Math.cos(a) * 29.2}" cy="${32 + Math.sin(a) * 29.2}" r="1.3" fill="#fff3c4" opacity=".85"/>`;
  }).join('');
  return `<circle cx="32" cy="32" r="31" fill="url(#aGold)"/><circle cx="32" cy="32" r="28.6" fill="#3a2a10"/><circle cx="32" cy="32" r="27.4" fill="url(#${bg})"/>${rivets}
  <g filter="url(#aDrop)">${symbol}</g><ellipse cx="32" cy="17" rx="20" ry="9" fill="url(#aShine)"/>`;
}

/* ------------------------------------------------------------------ Symboles */
const S = {
  // ----------------------------- Ressources
  wood: '<g transform="rotate(-18 32 34)"><rect x="12" y="27" width="40" height="14" rx="7" fill="url(#aWoodL)"/><ellipse cx="51" cy="34" rx="5" ry="7" fill="#e6b77c"/><ellipse cx="51" cy="34" rx="3" ry="4.6" fill="none" stroke="#a06a35" stroke-width="1"/><ellipse cx="51" cy="34" rx="1.2" ry="2" fill="#a06a35"/><path d="M18 30 h22 M20 37 h18" stroke="#5d3818" stroke-width="1" opacity=".6"/></g>',
  stone: '<path d="M14 40 l8-14 h18 l10 10 l-4 12 H20 z" fill="url(#aStone)"/><path d="M22 26 l6 10 h18 M28 36 l-6 12" stroke="#6b6456" stroke-width="1.2" fill="none"/><path d="M22 26 h18 l-4 6 h-10 z" fill="#fff" opacity=".25"/>',
  food: '<g fill="url(#aWheat)" stroke="#9a6a1c" stroke-width=".8">' + [-14, 0, 14].map((r) => `<g transform="rotate(${r} 32 50)"><path d="M32 50 V18" stroke="#b38a3a" stroke-width="1.6"/>${[0, 1, 2, 3, 4].map((k) => `<ellipse cx="${28.6}" cy="${22 + k * 5.4}" rx="3" ry="4.2" transform="rotate(-25 28.6 ${22 + k * 5.4})"/><ellipse cx="${35.4}" cy="${22 + k * 5.4}" rx="3" ry="4.2" transform="rotate(25 35.4 ${22 + k * 5.4})"/>`).join('')}</g>`).join('') + '</g><rect x="27" y="40" width="10" height="4" rx="1.5" fill="#8b3a1c"/>',
  iron: '<path d="M14 40 l8-10 h22 l8 10 z" fill="url(#aIron)"/><path d="M14 40 h38 v5 H14 z" fill="#4a525c"/><path d="M22 30 h22 l3 4 H19 z" fill="#fff" opacity=".45"/><path d="M18 26 l6-6 h16 l6 6" fill="url(#aIron)" opacity=".75" transform="translate(0 -2)"/>',
  gold: '<ellipse cx="25" cy="42" rx="12" ry="5" fill="#8a5d14"/><ellipse cx="25" cy="40" rx="12" ry="5" fill="url(#aGold)"/><ellipse cx="38" cy="36" rx="12" ry="5" fill="#8a5d14"/><ellipse cx="38" cy="34" rx="12" ry="5" fill="url(#aGold)"/><ellipse cx="31" cy="28" rx="12" ry="5" fill="#8a5d14"/><ellipse cx="31" cy="26" rx="12" ry="5" fill="url(#aGold)"/><text x="31" y="29" font-size="7" text-anchor="middle" fill="#7a4a0a" font-weight="bold">A</text>',
  crystal: '<circle cx="32" cy="34" r="20" fill="url(#aGlowB)" opacity=".7"/><path d="M32 12 l9 14 l-9 26 l-9-26 z" fill="url(#aCrys)"/><path d="M32 12 l-9 14 h18 z" fill="#fff" opacity=".45"/><path d="M20 30 l5 6 l-4 12 l-6-10 z M44 30 l-5 6 l4 12 l6-10 z" fill="url(#aCrys)" opacity=".9"/>',

  // ----------------------------- Bâtiments
  townhall: '<rect x="20" y="26" width="24" height="24" fill="url(#aStone)"/><rect x="12" y="20" width="10" height="30" fill="url(#aStone)"/><rect x="42" y="20" width="10" height="30" fill="url(#aStone)"/><path d="M10 20 l7-9 l7 9 z M40 20 l7-9 l7 9 z" fill="url(#aRed)"/><path d="M18 26 l14-12 l14 12 z" fill="url(#aBlue)"/><path d="M28 50 v-9 a4 4 0 0 1 8 0 v9 z" fill="#3a2210"/><rect x="15" y="27" width="4" height="5" fill="#ffd27a"/><rect x="45" y="27" width="4" height="5" fill="#ffd27a"/><path d="M32 14 V6" stroke="#3a2a1a" stroke-width="1.4"/><path d="M32 6 l8 3 l-8 3 z" fill="url(#aGold)"/>',
  houses: '<rect x="12" y="32" width="18" height="16" fill="#e8dcc0"/><path d="M10 33 l11-11 l11 11 z" fill="url(#aRed)"/><rect x="33" y="28" width="20" height="20" fill="#d9c59a"/><path d="M31 29 l12-12 l12 12 z" fill="#7a4a2a"/><rect x="17" y="37" width="5" height="5" fill="#ffd27a"/><rect x="40" y="34" width="6" height="6" fill="#ffd27a"/><rect x="24" y="40" width="4" height="8" fill="#5a3a1e"/><path d="M33 28 h20 M12 32 h18" stroke="#5a3a1e" stroke-width="1.4"/>',
  sawmill: '<rect x="10" y="40" width="44" height="9" rx="4.5" fill="url(#aWoodL)"/><g transform="translate(32 28)"><circle r="14" fill="url(#aIron)"/>' + Array.from({ length: 16 }, (_, i) => `<path d="M0 -16 l2.6 3 h-5.2 z" fill="#d8dde3" transform="rotate(${i * 22.5})"/>`).join('') + '<circle r="4" fill="#4a525c"/><circle r="1.6" fill="#d8dde3"/></g>',
  quarry: '<path d="M10 48 l6-10 h12 l4 10 z M30 48 l4-14 h14 l6 14 z" fill="url(#aStone)"/><g transform="rotate(-35 32 26)"><rect x="30" y="12" width="4" height="30" rx="2" fill="url(#aWood)"/><path d="M18 14 q14 -8 28 0 l-2 4 q-12 -6 -24 0 z" fill="url(#aIron)"/></g>',
  farm: '<path d="M10 48 h44 v-4 H10 z" fill="#6a4a22"/><rect x="14" y="30" width="22" height="16" fill="url(#aRed)"/><path d="M12 31 l13-11 l13 11 z" fill="#5d4a3a"/><path d="M21 46 v-8 h8 v8" fill="#5a2418"/><path d="M21 38 l8 8 M29 38 l-8 8" stroke="#e8dcc0" stroke-width="1"/><g transform="translate(44 22)"><rect x="-2" y="0" width="4" height="24" fill="#e8dcc0"/><g fill="#efe2c4"><path d="M0 0 l-2 -14 h4 z"/><path d="M0 0 l14 -2 v4 z"/><path d="M0 0 l2 14 h-4 z" opacity=".9"/><path d="M0 0 l-14 2 v-4 z"/></g><circle r="2.4" fill="#6b4a2b"/></g>',
  ironmine: '<path d="M8 50 q6 -30 24 -34 q18 4 24 34 z" fill="#6e6658"/><path d="M22 50 v-12 a10 10 0 0 1 20 0 v12 z" fill="#1d1a17"/><path d="M20 50 v-13 a12 12 0 0 1 24 0 v13" fill="none" stroke="#8a5a2b" stroke-width="3"/><rect x="25" y="41" width="14" height="7" fill="#4b4f56"/><path d="M26 41 l3 -4 h6 l3 4 z" fill="url(#aIron)"/><circle cx="28" cy="49" r="1.8" fill="#222"/><circle cx="36" cy="49" r="1.8" fill="#222"/>',
  crystalmine: '<path d="M8 50 q6 -22 24 -26 q18 4 24 26 z" fill="#4c4f5e"/><circle cx="32" cy="34" r="18" fill="url(#aGlowB)" opacity=".8"/><path d="M26 48 l4 -26 l6 26 z M35 48 l5 -18 l6 18 z M18 48 l4 -14 l5 14 z" fill="url(#aCrys)"/><path d="M30 22 l-2 12 l4 0 z" fill="#fff" opacity=".6"/>',
  market: '<path d="M14 26 h36 l-4 -8 H18 z" fill="#c0392b"/><path d="M18 18 l-4 8 h6 z M26 18 l-2 8 h6 z M34 18 l0 8 h6 z M42 18 l2 8 h6 z" fill="#f2e6c9"/><rect x="16" y="26" width="3" height="22" fill="url(#aWood)"/><rect x="45" y="26" width="3" height="22" fill="url(#aWood)"/><path d="M32 30 v14" stroke="#e3b54a" stroke-width="2"/><path d="M22 34 h20" stroke="#e3b54a" stroke-width="2"/><path d="M22 34 l-4 7 h8 z M42 34 l-4 7 h8 z" fill="url(#aGold)"/><rect x="26" y="44" width="12" height="3" fill="url(#aGold)"/>',
  barracks: '<path d="M18 20 h28 v14 q0 12 -14 18 q-14 -6 -14 -18 z" fill="url(#aRed)" stroke="#e3b54a" stroke-width="2"/><g stroke-linecap="round"><path d="M14 14 L50 50" stroke="#b8c0c9" stroke-width="4"/><path d="M50 14 L14 50" stroke="#b8c0c9" stroke-width="4"/></g><path d="M17 45 l5 5 M47 45 l-5 5" stroke="#8a5a2b" stroke-width="5"/><circle cx="32" cy="32" r="5" fill="url(#aGold)"/>',
  wall: '<path d="M8 48 V26 h6 v-5 h6 v5 h6 v-5 h6 v5 h6 v-5 h6 v5 h6 v-5 h6 v5 h2 v22 z" fill="url(#aStone)"/><path d="M8 34 h48 M8 41 h48 M18 26 v8 M30 34 v7 M42 26 v8 M24 41 v7 M48 41 v7" stroke="#6b6456" stroke-width="1"/><path d="M27 48 v-6 a5 5 0 0 1 10 0 v6 z" fill="#2a1b0e"/>',
  academy: '<path d="M10 22 q11 -5 22 2 q11 -7 22 -2 v24 q-11 -5 -22 2 q-11 -7 -22 -2 z" fill="#f2e6c9" stroke="#8a6a3a" stroke-width="1.2"/><path d="M32 24 v24" stroke="#8a6a3a" stroke-width="1.2"/><path d="M14 28 h12 M14 32 h12 M14 36 h10 M38 28 h12 M38 32 h12 M38 36 h9" stroke="#8a6a3a" stroke-width="1"/><path d="M44 10 l6 4 l-14 22 l-4 1 l1 -4 z" fill="#efe2c4" stroke="#8a6a3a" stroke-width=".8"/>',
  forge: '<path d="M14 40 h36 l-4 -6 H22 q-6 0 -8 6 z" fill="url(#aIron)"/><rect x="24" y="40" width="16" height="6" fill="#4a525c"/><path d="M20 46 h24 v4 H20 z" fill="#353b43"/><circle cx="32" cy="22" r="10" fill="url(#aGlow)"/><g transform="rotate(-30 40 22)"><rect x="38" y="12" width="4" height="22" rx="1.5" fill="url(#aWood)"/><rect x="32" y="9" width="16" height="8" rx="1.5" fill="url(#aIron)"/></g>',
  tavern: '<path d="M18 22 h22 v24 q0 4 -4 4 H22 q-4 0 -4 -4 z" fill="url(#aWheat)"/><path d="M18 22 h22 v-4 q-3 -5 -8 -2 q-5 -5 -9 0 q-5 -2 -5 6 z" fill="#fff7e6"/><path d="M40 27 h5 q5 0 5 6 v4 q0 6 -5 6 h-5" fill="none" stroke="#8a5a2b" stroke-width="3.6"/><path d="M18 26 h22 M18 44 h22" stroke="#8a5a2b" stroke-width="3"/><path d="M22 30 v10" stroke="#fff" stroke-width="2" opacity=".4"/>',
  magetower: '<path d="M24 50 l3 -26 h10 l3 26 z" fill="#6d6487"/><path d="M22 25 l10 -15 l10 15 z" fill="url(#aPurple)"/><circle cx="32" cy="9" r="7" fill="url(#aGlowB)"/><circle cx="32" cy="9" r="3.2" fill="#e6d4ff"/><rect x="29" y="32" width="6" height="7" rx="3" fill="#ffd27a"/><path d="M27 44 h10" stroke="#4a4363" stroke-width="1.4"/>',
  workshop: '<rect x="12" y="44" width="30" height="5" rx="2" fill="url(#aWood)"/><circle cx="17" cy="50" r="4" fill="#3a2412"/><circle cx="37" cy="50" r="4" fill="#3a2412"/><path d="M27 44 L46 14" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M40 10 q8 0 9 6 q-6 3 -11 -1 z" fill="#5d3818"/><circle cx="45" cy="9" r="4" fill="url(#aStone)"/><path d="M22 44 l5 -10 l5 10" fill="none" stroke="#8a5a2b" stroke-width="3"/>',

  // ----------------------------- Unités
  peasant: '<g transform="rotate(-20 32 32)"><path d="M32 58 V26" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M22 8 v12 q0 6 6 6 h8 q6 0 6 -6 v-12 M32 6 v20" fill="none" stroke="#c9d0d8" stroke-width="3" stroke-linecap="round"/></g><path d="M10 50 q12 -8 22 0 q-10 6 -22 0 z" fill="url(#aWheat)"/><path d="M12 50 l-2 -6 M16 49 l-1 -7 M20 49 l1 -7" stroke="#c98f2a" stroke-width="1.4"/>',
  archer: '<path d="M22 10 q20 22 0 44" fill="none" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M22 10 L22 54" stroke="#efe2c4" stroke-width="1"/><path d="M14 32 H50" stroke="#a8743d" stroke-width="2.4"/><path d="M50 32 l-7 -4 v8 z" fill="url(#aIron)"/><path d="M14 32 l-4 -4 M14 32 l-4 4 M18 32 l-4 -4 M18 32 l-4 4" stroke="#d24b3c" stroke-width="1.6"/>',
  swordsman: '<path d="M32 8 l4 6 v26 h-8 V14 z" fill="url(#aIron)"/><path d="M32 8 v32" stroke="#fff" stroke-width="1" opacity=".6"/><rect x="21" y="40" width="22" height="4" rx="2" fill="url(#aGold)"/><rect x="30" y="44" width="4" height="9" fill="url(#aWood)"/><circle cx="32" cy="55" r="3" fill="url(#aGold)"/>',
  spearman: '<g transform="rotate(18 32 32)"><path d="M32 60 V18" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M32 3 l7 16 h-14 z" fill="url(#aIron)"/><path d="M32 3 v16" stroke="#fff" stroke-width="1" opacity=".6"/><path d="M25 21 h14" stroke="#e3b54a" stroke-width="3.4"/><path d="M33 23 q12 4 10 16 q-6 -8 -10 -6 z" fill="url(#aRed)"/></g><path d="M12 30 h12 v10 q0 8 -6 12 q-6 -4 -6 -12 z" fill="url(#aBlue)" stroke="#e3b54a" stroke-width="1.6"/>',
  knight: '<path d="M22 54 q-2 -16 6 -24 q-6 -4 -4 -12 q8 -8 18 -4 q8 6 6 18 l-4 4 q4 8 2 18 z" fill="url(#aStone)"/><path d="M26 18 q8 -8 18 -4" fill="none" stroke="#5a3a1e" stroke-width="4"/><circle cx="38" cy="24" r="2" fill="#1d1a17"/><path d="M44 30 l6 2" stroke="#3a2a1a" stroke-width="2"/><path d="M22 34 q8 -4 14 0" stroke="url(#aRed)" stroke-width="5" fill="none"/>',
  mage: '<path d="M22 56 L38 16" stroke="#8a5a2b" stroke-width="3.4" stroke-linecap="round"/><circle cx="40" cy="13" r="9" fill="url(#aGlowB)"/><circle cx="40" cy="13" r="4.2" fill="url(#aPurple)"/><path d="M14 20 l3 -3 m0 6 l-3 -3 M50 34 l3 3 m-3 0 l3 -3 M48 10 l2 -2" stroke="#e6d4ff" stroke-width="1.4"/>',
  catapult: '<rect x="10" y="44" width="34" height="5" rx="2" fill="url(#aWood)"/><circle cx="16" cy="50" r="4.5" fill="#3a2412"/><circle cx="38" cy="50" r="4.5" fill="#3a2412"/><path d="M24 44 L48 16" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="13" r="5" fill="url(#aStone)"/><path d="M18 44 l6 -12 l6 12" fill="none" stroke="#8a5a2b" stroke-width="3"/>',
  paladin: '<path d="M16 12 h32 v18 q0 16 -16 24 q-16 -8 -16 -24 z" fill="#f2f0ea" stroke="#e3b54a" stroke-width="2.6"/><path d="M32 18 q-5 6 0 12 q5 -6 0 -12 z M32 30 q-8 2 -10 -4 q4 0 6 2 M32 30 q8 2 10 -4 q-4 0 -6 2 M32 30 v12 M28 40 h8" fill="url(#aGold)" stroke="#e3b54a" stroke-width="1.4"/>',
  griffin: '<path d="M10 40 q10 -30 34 -26 q-6 6 -8 12 q8 -4 16 0 q-10 4 -14 12 q-12 6 -28 2 z" fill="url(#aWheat)"/><path d="M42 14 q6 -2 10 2 l-4 4 q-4 -2 -6 -6 z" fill="#f2e6c9"/><path d="M52 16 l5 3 l-5 2 z" fill="url(#aGold)"/><circle cx="47" cy="16" r="1.6" fill="#1d1a17"/><path d="M14 36 q8 -6 16 -4 M16 40 q8 -4 16 -2" stroke="#9a6a1c" stroke-width="1.2" fill="none"/>',

  // ----------------------------- Lieux de la carte
  castle: null, // = townhall
  village: '<rect x="10" y="34" width="16" height="14" fill="#e8dcc0"/><path d="M8 35 l10 -10 l10 10 z" fill="url(#aRed)"/><rect x="30" y="30" width="22" height="18" fill="#d9c59a"/><path d="M28 31 l13 -12 l13 12 z" fill="#7a4a2a"/><rect x="38" y="38" width="6" height="10" fill="#5a3a1e"/><rect x="15" y="38" width="5" height="4" fill="#ffd27a"/>',
  ruins: '<path d="M12 50 V24 h8 v-6 h4 v32 z" fill="url(#aStone)"/><path d="M28 50 V30 l6 -4 v24 z" fill="url(#aStone)" opacity=".85"/><path d="M40 50 V20 q6 -4 10 2 v28 z" fill="url(#aStone)"/><path d="M40 28 q5 -3 10 0 v6 h-10 z" fill="#2a1b0e"/><path d="M10 50 h44" stroke="#6b6456" stroke-width="2"/><path d="M14 30 q4 2 2 6 M44 40 q4 1 2 5" stroke="url(#aLeaf)" stroke-width="2" fill="none"/>',
  mine: null, // = ironmine
  resource: null, // selon la ressource
  dungeon: '<path d="M8 52 q4 -30 24 -36 q20 6 24 36 z" fill="#4c4f5e"/><path d="M20 52 v-12 a12 12 0 0 1 24 0 v12 z" fill="#0a0a10"/><circle cx="27" cy="40" r="2" fill="#ff4d3a"/><circle cx="37" cy="40" r="2" fill="#ff4d3a"/><path d="M20 52 v-12 a12 12 0 0 1 24 0 v12" fill="none" stroke="#a49a8c" stroke-width="3"/>',
  camp: '<path d="M8 50 L26 16 L44 50 z" fill="url(#aRed)"/><path d="M26 16 L44 50 h-12 z" fill="#5a1410" opacity=".6"/><path d="M22 50 l4 -10 l4 10 z" fill="#1d0a06"/><path d="M26 16 l-2 -6 M26 16 l4 -5" stroke="#8a5a2b" stroke-width="2"/><path d="M44 50 q4 -10 8 -6 q0 -6 4 -4 q0 8 -4 10 z" fill="#ff8a2e"/><path d="M46 50 q2 -5 5 -4 q1 3 -1 4 z" fill="#ffe07a"/>',
  enemy: '<rect x="14" y="24" width="36" height="26" fill="#3a3540"/><rect x="10" y="16" width="10" height="34" fill="#3a3540"/><rect x="44" y="16" width="10" height="34" fill="#3a3540"/><path d="M10 16 h3 v-4 h4 v4 h3 M44 16 h3 v-4 h4 v4 h3" fill="#3a3540"/><path d="M28 50 v-10 a4 4 0 0 1 8 0 v10 z" fill="#0a0a10"/><path d="M32 24 V10" stroke="#222" stroke-width="1.4"/><path d="M32 10 l9 3 l-9 3 z" fill="#1a1a1a"/><rect x="13" y="24" width="3" height="5" fill="#ff4d3a"/><rect x="48" y="24" width="3" height="5" fill="#ff4d3a"/>',
  ally: '<path d="M16 10 h32 v20 q0 16 -16 24 q-16 -8 -16 -24 z" fill="url(#aBlue)" stroke="#e3b54a" stroke-width="2.4"/><path d="M22 30 q5 -4 10 0 q5 4 10 0" stroke="#e3b54a" stroke-width="3" fill="none"/><path d="M24 22 l4 4 M40 22 l-4 4" stroke="#f2e6c9" stroke-width="2"/>',
  riddle: '<path d="M18 52 V22 q0 -10 14 -12 q14 2 14 12 v30 z" fill="url(#aStone)"/><text x="32" y="42" font-size="22" text-anchor="middle" font-weight="bold" fill="#7fd8ff" font-family="Georgia,serif">?</text><path d="M14 52 h36" stroke="#6b6456" stroke-width="3"/>',
  treasure: '<rect x="12" y="30" width="40" height="20" rx="2" fill="url(#aWood)"/><path d="M12 30 q0 -12 20 -12 q20 0 20 12 z" fill="#7a4a22"/><path d="M12 30 h40 M12 38 h40" stroke="#e3b54a" stroke-width="2.4"/><rect x="28" y="32" width="8" height="9" rx="1" fill="url(#aGold)"/><circle cx="32" cy="36" r="1.4" fill="#3a2210"/><circle cx="32" cy="22" r="12" fill="url(#aGlow)" opacity=".5"/>',
  secret: '<circle cx="32" cy="32" r="20" fill="url(#aGlowB)"/><path d="M32 10 l4 16 l16 6 l-16 6 l-4 16 l-4 -16 l-16 -6 l16 -6 z" fill="#f2fbff"/>',
  citadel: '<circle cx="32" cy="30" r="22" fill="#cfd6e6" opacity=".35"/><path d="M14 52 V22 l6 -8 l6 8 v-6 l6 -10 l6 10 v6 l6 -8 l6 8 v30 z" fill="#4a4f6a"/><path d="M28 52 v-10 a4 4 0 0 1 8 0 v10 z" fill="#0a0a14"/><circle cx="32" cy="22" r="2.5" fill="#9fe6ff"/>',
  // ----------------------------- Lieux uniques (exploration)
  wizardtower: '<path d="M24 52 L27 20 h10 L40 52 z" fill="url(#aStone)"/><path d="M22 22 L32 4 L42 22 z" fill="#3a2a6a"/><circle cx="32" cy="10" r="2.6" fill="#b9a6ff"/><rect x="29" y="30" width="6" height="8" rx="3" fill="#ffd86a"/><path d="M18 52 h28" stroke="#6b6456" stroke-width="2.5"/><circle cx="46" cy="16" r="3" fill="#b9a6ff" opacity=".7"/><circle cx="16" cy="24" r="2" fill="#b9a6ff" opacity=".6"/>',
  abandoned: '<rect x="12" y="30" width="18" height="18" fill="#a89a80"/><path d="M10 31 l11 -11 l11 11 z" fill="#5a4a3a"/><path d="M14 22 l4 -4" stroke="#2a1d10" stroke-width="2"/><rect x="34" y="34" width="18" height="14" fill="#8f8270"/><path d="M32 35 l11 -9 l11 9 z" fill="#4a3c2e"/><rect x="17" y="38" width="6" height="10" fill="#1a120a"/><path d="M38 40 l6 6 M44 40 l-6 6" stroke="#1a120a" stroke-width="2"/><path d="M8 50 h48" stroke="#6b5a3a" stroke-width="2"/>',
  temple: '<path d="M10 24 L32 10 L54 24 z" fill="url(#aStone)"/><rect x="12" y="24" width="40" height="4" fill="#bdb5a5"/><rect x="15" y="28" width="5" height="20" fill="url(#aStone)"/><rect x="25" y="28" width="5" height="20" fill="url(#aStone)"/><rect x="35" y="28" width="5" height="20" fill="url(#aStone)"/><rect x="45" y="28" width="5" height="20" fill="url(#aStone)"/><rect x="10" y="48" width="44" height="5" fill="#9a9282"/><path d="M6 44 q14 -6 26 0 t26 0" stroke="#dfe7f2" stroke-width="3" fill="none" opacity=".7"/>',
  ancientmine: '<path d="M6 52 q8 -34 26 -38 q18 4 26 38 z" fill="#6d6f75"/><path d="M20 52 v-14 h24 v14 z" fill="#120c06"/><path d="M18 38 h28 M22 38 v14 M42 38 v14" stroke="url(#aWood)" stroke-width="3.5"/><path d="M26 24 l4 -6 l4 6 l-4 4 z" fill="#7fd8ff"/><path d="M38 28 l3 -4 l3 4 l-3 3 z" fill="#b9a6ff"/>',
  cursedforest: '<path d="M16 52 v-10 M32 52 v-12 M48 52 v-10" stroke="#3a2412" stroke-width="4"/><path d="M8 44 L16 14 L24 44 z M22 42 L32 8 L42 42 z M40 44 L48 16 L56 44 z" fill="#24331f"/><circle cx="29" cy="28" r="2" fill="#c8ff6a"/><circle cx="35" cy="28" r="2" fill="#c8ff6a"/><path d="M29 34 q3 2 6 0" stroke="#c8ff6a" stroke-width="1.5" fill="none"/><path d="M6 50 q26 -8 52 0" stroke="#9a7ad8" stroke-width="2" fill="none" opacity=".6"/>',
  necropolis: '<rect x="14" y="26" width="36" height="24" fill="#4a4652"/><path d="M12 26 L32 10 L52 26 z" fill="#2c2a33"/><path d="M28 50 v-12 a4 4 0 0 1 8 0 v12 z" fill="#0b0a10"/><path d="M8 50 v-10 h6 v10 M50 50 v-10 h6 v10" fill="#6a6672"/><path d="M11 40 v-4 M53 40 v-4 M9 38 h4 M51 38 h4" stroke="#9a96a2" stroke-width="2"/><circle cx="32" cy="20" r="3.5" fill="#7fffd8" opacity=".8"/>',
  sanctuary: '<circle cx="32" cy="30" r="20" fill="url(#aGlowB)"/><path d="M18 52 q2 -12 14 -14 q12 2 14 14 z" fill="url(#aStone)"/><path d="M32 12 v22 M24 22 h16" stroke="#fff6c8" stroke-width="3"/><path d="M10 52 q6 -10 10 -4 M54 52 q-6 -10 -10 -4" stroke="#3f6b3a" stroke-width="3" fill="none"/>',
  titanfort: '<path d="M6 52 V26 l6 -6 v-6 h8 v6 l6 6 v-12 h12 v12 l6 -6 v-6 h8 v6 l6 6 v26 z" fill="#5a4f45"/><path d="M26 52 v-14 a6 6 0 0 1 12 0 v14 z" fill="#120c06"/><path d="M12 30 h6 M46 30 h6 M28 22 h8" stroke="url(#aGold)" stroke-width="3"/><circle cx="32" cy="16" r="3" fill="#ff7a3a"/>',
  worldtree: '<path d="M28 52 q2 -14 0 -22 h8 q-2 8 0 22 z" fill="url(#aWood)"/><path d="M22 52 q6 -6 8 -10 M42 52 q-6 -6 -8 -10" stroke="#5d3818" stroke-width="3" fill="none"/><circle cx="32" cy="22" r="16" fill="url(#aLeaf)"/><circle cx="20" cy="28" r="9" fill="url(#aLeaf)"/><circle cx="44" cy="28" r="9" fill="url(#aLeaf)"/><circle cx="26" cy="18" r="2" fill="#fff6a0"/><circle cx="38" cy="24" r="2" fill="#fff6a0"/><circle cx="32" cy="12" r="2" fill="#fff6a0"/>',
  mapevent: '<circle cx="32" cy="32" r="18" fill="#2a1d10" stroke="url(#aGold)" stroke-width="3"/><text x="32" y="41" font-size="26" text-anchor="middle" font-weight="bold" fill="#f6d27a" font-family="Georgia,serif">!</text>',
  boss: '<path d="M10 46 q6 -30 22 -34 q16 4 22 34 q-10 -6 -22 -6 q-12 0 -22 6 z" fill="url(#aRed)"/><path d="M22 18 l-6 -10 l10 6 M42 18 l6 -10 l-10 6" fill="url(#aGold)"/><circle cx="26" cy="30" r="3" fill="#ffe07a"/><circle cx="38" cy="30" r="3" fill="#ffe07a"/><path d="M26 40 l3 3 l3 -3 l3 3 l3 -3" stroke="#fff" stroke-width="1.6" fill="none"/>',
};
S.castle = S.townhall;
S.mine = S.ironmine;

/** Fond du médaillon selon la catégorie. */
const BG = { building: 'aBg', unit: 'aBgR', resource: 'aBg', poi: 'aBg' };
const POI_BG = { camp: 'aBgR', enemy: 'aBgR', boss: 'aBgR', dungeon: 'aBgP', secret: 'aBgP', citadel: 'aBgP', village: 'aBgG', ally: 'aBg', riddle: 'aBgP', treasure: 'aBgG', wizardtower: 'aBgP', temple: 'aBg', necropolis: 'aBgP', cursedforest: 'aBgP', sanctuary: 'aBgG', titanfort: 'aBgR', worldtree: 'aBgG', mapevent: 'aBgR', ancientmine: 'aBg', abandoned: 'aBgG' };
const UNIT_BG = { mage: 'aBgP', paladin: 'aBg', griffin: 'aBgG', catapult: 'aBgG', peasant: 'aBgG' };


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

const cache = new Map();
/**
 * @param kind 'building' | 'unit' | 'resource' | 'poi'
 * @param id   identifiant (sawmill, archer, gold, camp…)
 * @param size taille en pixels
 */
export function iconSVG(kind, id, size = 48, extraClass = '', standalone = false) {
  const sym = S[id];
  if (!sym) return '';
  const key = `${kind}:${id}`;
  let inner = cache.get(key);
  if (!inner) {
    const bg = kind === 'poi' ? (POI_BG[id] || 'aBg') : kind === 'unit' ? (UNIT_BG[id] || BG.unit) : BG[kind];
    inner = medal(sym, bg);
    cache.set(key, inner);
  }
  if (!standalone) mountDefs();
  return `<svg class="ico ${extraClass}" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-hidden="true">${standalone ? DEFS : ''}${inner}</svg>`;
}
export const hasIcon = (id) => !!S[id];
/** Version autonome (avec xmlns) pour conversion en image. */
export function iconDataURL(kind, id) {
  const svg = iconSVG(kind, id, 64, '', true).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
