/**
 * ============================================================================
 *  Effets visuels (« game feel ») — API Web Animations uniquement :
 *  transform et opacity, donc pris en charge par la carte graphique (60 i/s).
 * ============================================================================
 *  shake(el, force)              secousse (coup critique, explosion)
 *  floatText(x, y, texte, cls)   chiffre ou texte qui monte et s'efface
 *  burst(x, y, type, n)          éclat de particules : dust, spark, gold, magic, blood
 *  burstAt(el, type, n)          idem, au centre d'un élément
 *  coinsTo(fromEl, resource)     pièces qui volent vers la barre de ressources
 *  pulse(el)                     rebond de confirmation
 * ============================================================================
 */
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let layer = null;
function fxLayer() {
  if (!layer || !layer.isConnected) {
    layer = document.createElement('div');
    layer.className = 'fx-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
  }
  return layer;
}

export function shake(el = document.getElementById('app') || document.body, force = 6, ms = 320) {
  if (reduced() || !el?.animate) return;
  const f = force;
  el.animate([
    { transform: 'translate(0,0)' }, { transform: `translate(${-f}px,${f / 2}px) rotate(-.3deg)` }, { transform: `translate(${f}px,${-f / 2}px) rotate(.3deg)` },
    { transform: `translate(${-f / 2}px,${-f / 3}px)` }, { transform: `translate(${f / 3}px,${f / 4}px)` }, { transform: 'translate(0,0)' },
  ], { duration: ms, easing: 'ease-out' });
}

export function floatText(x, y, text, cls = '') {
  const el = document.createElement('div');
  el.className = `fx-float ${cls}`;
  el.textContent = text;
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  fxLayer().appendChild(el);
  const dx = (Math.random() - 0.5) * 30;
  el.animate([
    { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 },
    { transform: 'translate(-50%,-90%) scale(1.15)', opacity: 1, offset: 0.2 },
    { transform: `translate(calc(-50% + ${dx}px),-260%) scale(1)`, opacity: 0 },
  ], { duration: cls.includes('crit') ? 1300 : 1000, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => el.remove();
}

const COLORS = {
  dust: ['#c9b58f', '#a8946c', '#e6d6b2'], spark: ['#ffe680', '#ffb347', '#fff3c4'], gold: ['#ffd76a', '#f2b83a', '#fff1b8'],
  magic: ['#b98cff', '#7fd8ff', '#e6d4ff'], blood: ['#e0573f', '#a8322a', '#ff8a6a'], leaf: ['#8fd06a', '#5fae4a'],
};
export function burst(x, y, type = 'spark', n = 14) {
  if (reduced()) return;
  const host = fxLayer();
  const cols = COLORS[type] || COLORS.spark;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = `fx-p fx-${type}`;
    p.style.left = `${x}px`; p.style.top = `${y}px`;
    p.style.background = cols[i % cols.length];
    host.appendChild(p);
    const a = Math.random() * Math.PI * 2;
    const d = (type === 'dust' ? 30 : 50) + Math.random() * 60;
    const up = type === 'dust' ? -20 : type === 'gold' ? -40 : 0;
    const sz = 0.6 + Math.random() * 0.9;
    p.animate([
      { transform: `translate(-50%,-50%) scale(${sz})`, opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + up}px)) scale(${sz * 0.3})`, opacity: 0 },
    ], { duration: 500 + Math.random() * 450, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => p.remove();
  }
}
export function burstAt(el, type = 'spark', n = 14) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, type, n);
}

/** Pièces (ou ressources) qui s'envolent vers leur compteur dans la barre du haut. */
export function coinsTo(fromEl, res = 'gold', n = 8, iconHTML = '🪙') {
  if (reduced()) return;
  const target = document.getElementById(`rv-${res}`) || document.getElementById('rv-gold');
  if (!target) return;
  const a = fromEl?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const b = target.getBoundingClientRect();
  const sx = a.left + a.width / 2, sy = a.top + a.height / 2, tx = b.left + 10, ty = b.top + b.height / 2;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('div');
    c.className = 'fx-coin';
    c.innerHTML = iconHTML;
    c.style.left = `${sx}px`; c.style.top = `${sy}px`;
    fxLayer().appendChild(c);
    const mx = (Math.random() - 0.5) * 140, my = -60 - Math.random() * 80;
    c.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
      { transform: `translate(calc(-50% + ${mx}px), calc(-50% + ${my}px)) scale(1)`, opacity: 1, offset: 0.35 },
      { transform: `translate(calc(-50% + ${tx - sx}px), calc(-50% + ${ty - sy}px)) scale(.5)`, opacity: 0.9 },
    ], { duration: 750 + i * 60, easing: 'cubic-bezier(.5,0,.6,1)', delay: i * 30 }).onfinish = () => {
      c.remove();
      if (i === n - 1) target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)', color: '#fff3c4' }, { transform: 'scale(1)' }], { duration: 350 });
    };
  }
}

export function pulse(el) {
  if (!el?.animate || reduced()) return;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 280, easing: 'ease-out' });
}
