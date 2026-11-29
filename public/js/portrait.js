/**
 * Portrait du héros en SVG, généré à partir de son apparence (personnalisable).
 * Aucune image externe : visage, cheveux, barbe, armure, cape et blason.
 */
const CLASS_PROP = {
  knight: '<path d="M150 150 L168 60 L176 60 L162 152Z" fill="#c9ced6" stroke="#555" stroke-width="2"/><rect x="152" y="140" width="22" height="6" rx="2" fill="#7a5a2a"/>',
  ranger: '<path d="M38 70 Q10 130 40 190" fill="none" stroke="#6b4a2b" stroke-width="6"/><line x1="38" y1="70" x2="40" y2="190" stroke="#ddd" stroke-width="1.5"/>',
  battlemage: '<line x1="165" y1="70" x2="160" y2="210" stroke="#5b3a1e" stroke-width="6"/><circle cx="166" cy="64" r="11" fill="#7fd8ff"><animate attributeName="r" values="10;13;10" dur="2s" repeatCount="indefinite"/></circle>',
  paladin: '<circle cx="100" cy="26" r="32" fill="none" stroke="#ffe08a" stroke-width="4" opacity=".7"><animate attributeName="opacity" values=".4;.9;.4" dur="3s" repeatCount="indefinite"/></circle>',
};

export function portraitSVG(app = {}, cls = 'knight', size = 160) {
  const a = { skin: '#f1c7a5', hair: '#5a3a1e', hairStyle: 'court', beard: 'aucune', cape: '#8b1e24', armor: '#9aa3ad', emblem: '🦁', ...app };
  const hair = {
    court: `<path d="M64 78 Q100 34 136 78 Q132 60 100 52 Q68 60 64 78Z" fill="${a.hair}"/>`,
    long: `<path d="M60 82 Q100 30 140 82 L146 140 Q132 120 132 96 Q100 70 68 96 Q68 120 54 140Z" fill="${a.hair}"/>`,
    tresse: `<path d="M62 80 Q100 32 138 80 Q130 58 100 52 Q70 58 62 80Z" fill="${a.hair}"/><path d="M134 84 Q150 120 140 160" stroke="${a.hair}" stroke-width="10" fill="none" stroke-linecap="round"/>`,
    chauve: '',
    queue: `<path d="M64 78 Q100 36 136 78 Q130 58 100 52 Q70 58 64 78Z" fill="${a.hair}"/><path d="M100 50 Q130 40 150 70" stroke="${a.hair}" stroke-width="9" fill="none" stroke-linecap="round"/>`,
  }[a.hairStyle] || '';
  const beard = {
    aucune: '',
    courte: `<path d="M74 108 Q100 140 126 108 Q122 128 100 134 Q78 128 74 108Z" fill="${a.hair}"/>`,
    longue: `<path d="M72 106 Q100 176 128 106 Q126 150 100 168 Q74 150 72 106Z" fill="${a.hair}"/>`,
    moustache: `<path d="M84 114 Q100 106 116 114 Q100 112 84 114Z" fill="${a.hair}" stroke="${a.hair}" stroke-width="4"/>`,
  }[a.beard] || '';
  return `<svg viewBox="0 0 200 220" width="${size}" height="${size * 1.1}" class="portrait" role="img" aria-label="Portrait du héros">
    <defs><radialGradient id="pbg" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#3a2a44"/><stop offset="1" stop-color="#140d18"/></radialGradient>
    <linearGradient id="parm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <rect width="200" height="220" rx="18" fill="url(#pbg)"/>
    ${CLASS_PROP[cls] && cls === 'paladin' ? CLASS_PROP.paladin : ''}
    <path d="M30 220 Q38 150 100 140 Q162 150 170 220Z" fill="${a.cape}"/>
    <path d="M52 220 Q58 162 100 156 Q142 162 148 220Z" fill="${a.armor}"/>
    <path d="M52 220 Q58 162 100 156 Q142 162 148 220Z" fill="url(#parm)"/>
    <circle cx="100" cy="190" r="17" fill="${a.cape}" stroke="#e8c66a" stroke-width="3"/>
    <text x="100" y="197" font-size="20" text-anchor="middle">${a.emblem}</text>
    <rect x="88" y="124" width="24" height="22" fill="${a.skin}"/>
    <ellipse cx="100" cy="96" rx="36" ry="42" fill="${a.skin}"/>
    <ellipse cx="86" cy="94" rx="4" ry="5" fill="#2a1d14"/><ellipse cx="114" cy="94" rx="4" ry="5" fill="#2a1d14"/>
    <path d="M78 84 L94 86 M106 86 L122 84" stroke="${a.hair}" stroke-width="3" stroke-linecap="round"/>
    <path d="M92 118 Q100 123 108 118" stroke="#8a4a3a" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    ${beard}${hair}
    ${cls !== 'paladin' ? CLASS_PROP[cls] || '' : ''}
  </svg>`;
}
