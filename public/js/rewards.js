/**
 * Récompenses : cadeau quotidien, coffres, et récompenses vidéo CrazyGames
 * (publicités récompensées, toujours proposées, jamais imposées).
 */
import { post } from './api.js';
import { platform } from './platform/crazygames.js';
import { sound } from './audio/ambient.js';
import { esc, fmt, toast, openModal, closeModal, rewardHTML } from './ui.js';
import { sfx } from './audio/sfx.js';
import { burst, coinsTo } from './fx.js';
import { formatDuration } from '/shared/rules.js';

export const SESSION = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
export const trackClient = (kind, value = '') => post('/track', { kind, value, session: SESSION }).catch(() => {});

export const AD_LABELS = {
  double: 'Doubler la récompense', chest: 'Coffre bonus', speedup: 'Accélérer (−50 %)', revive: 'Réanimer l’armée (60 %)',
  key: 'Clé de donjon', boost: 'Production ×2 (30 min)', scouts: '+15 éclaireurs',
};

/** Bouton vidéo : affiché seulement si les pubs sont disponibles ET la récompense possible. */
export function adButton(g, kind, label = AD_LABELS[kind], extra = '', cls = 'btn-ad') {
  if (!platform.adsAvailable || !g?.ads || (g.ads.left[kind] ?? 0) <= 0) return '';
  return `<button class="btn ${cls}" data-ad="${kind}" ${extra}>📺 ${label} <small>(${g.ads.left[kind]})</small></button>`;
}

/** Message affiché selon le code d'erreur officiel du SDK CrazyGames. */
const AD_ERRORS = {
  adblock: 'Un bloqueur de publicité empêche la vidéo. Désactivez-le puis réessayez : rien n’est perdu.',
  unfilled: 'Aucune vidéo n’est disponible pour le moment. Réessayez dans quelques minutes : rien n’est perdu.',
  adCooldown: 'Une vidéo vient d’être proposée. Réessayez dans quelques minutes : rien n’est perdu.',
  adsDisabled: 'Les vidéos récompensées ne sont pas disponibles pour le moment. Rien n’est perdu.',
  other: 'La vidéo n’a pas pu être affichée. Réessayez plus tard : rien n’est perdu.',
};

/** Retire immédiatement de l'écran tout bouton ou tuile vidéo (pubs désactivées par CrazyGames). */
export function removeAdButtons() {
  document.querySelectorAll('[data-ad]').forEach((el) => el.remove());
}

let watching = false;
/** Lance une publicité récompensée puis réclame la récompense côté serveur. */
export async function watchAd(ctx, kind, body = {}) {
  if (watching) return null;
  watching = true;
  trackClient('ad_request', kind);
  try {
    const ok = await platform.rewarded({ onStart: () => sound.duck(true), onEnd: () => sound.duck(false) });
    if (!ok) {
      // Échec : aucune récompense, rien n'est consommé (le serveur ne compte que les vidéos vues), message clair.
      trackClient('ad_error', kind);
      toast('warning', 'Vidéo indisponible', AD_ERRORS[platform.lastAdError] || AD_ERRORS.other);
      return null;
    }
    const out = await ctx.act('/game/ad-reward', { kind, ...body });
    if (out) platform.happytime();
    return out;
  } catch {
    toast('warning', 'Vidéo indisponible', AD_ERRORS.other);
    return null;
  } finally { watching = false; }
}

/* ------------------------------ Bandeau des récompenses ------------------ */
export function rewardsStrip(g) {
  const login = g.login;
  const items = [];
  if (login?.claimable) items.push(`<button class="reward-tile pulse" data-reward="daily"><span>📅</span><b>Cadeau du jour</b><small>Jour ${login.streak}/7</small></button>`);
  items.push(g.freeChestIn > 0
    ? `<div class="reward-tile wait"><span>🧰</span><b>Coffre gratuit</b><small data-countdown="${g.serverTime + g.freeChestIn * 1000}">${formatDuration(g.freeChestIn)}</small></div>`
    : '<button class="reward-tile pulse" data-reward="chest"><span>🧰</span><b>Coffre gratuit</b><small>Prêt !</small></button>');
  if (platform.adsAvailable) {
    if ((g.ads.left.chest || 0) > 0) {
      items.push(g.ads.chestIn > 0
        ? `<div class="reward-tile wait"><span>🎁</span><b>Coffre bonus</b><small data-countdown="${g.serverTime + g.ads.chestIn * 1000}">${formatDuration(g.ads.chestIn)}</small></div>`
        : '<button class="reward-tile ad" data-ad="chest"><span>🎁</span><b>Coffre bonus</b><small>📺 Vidéo</small></button>');
    }
    if (g.ads.boostFor > 0) items.push(`<div class="reward-tile wait"><span>⚡</span><b>Production ×2</b><small data-countdown="${g.serverTime + g.ads.boostFor * 1000}">${formatDuration(g.ads.boostFor)}</small></div>`);
    else if ((g.ads.left.boost || 0) > 0) items.push('<button class="reward-tile ad" data-ad="boost"><span>⚡</span><b>Production ×2</b><small>📺 30 min</small></button>');
  }
  return `<div class="rewards-strip">${items.join('')}</div>`;
}

export function dailyModal(ctx) {
  const g = ctx.game();
  const L = g.login;
  openModal(`<h2>📅 Cadeau de connexion</h2><p class="muted">Revenez chaque jour : la série monte jusqu’au <b>Coffre royal</b> du 7ᵉ jour. Un jour manqué fait repartir la série à 1.</p>
    <div class="calendar">${L.rewards.map((r) => `<div class="cal-day ${r.day < L.streak ? 'past' : r.day === L.streak ? 'today' : ''}"><b>J${r.day}</b><span>${r.day === 7 ? '👑' : r.item ? '🎁' : r.crystal ? '💠' : '🪙'}</span><small>${esc(r.label)}</small></div>`).join('')}</div>
    <div class="row" style="justify-content:center;margin-top:1rem"><button class="btn btn-gold btn-lg" id="dg-ok">Ouvrir le cadeau du jour ${L.streak}</button></div>`, (root) => {
    root.querySelector('#dg-ok').addEventListener('click', async () => {
      closeModal();
      const out = await ctx.act('/game/daily-gift', {});
      if (out) { platform.happytime(); rewardReveal(`📅 Cadeau du jour ${out.result.day}`, out.result.reward, out.result.item, '', { chest: true }); }
    });
  });
}

/** Coffre en SVG (couvercle animable séparément). */
const CHEST_SVG = `<svg class="chest-svg" viewBox="0 0 160 140" width="170" height="150" aria-hidden="true">
  <defs><linearGradient id="chW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b77d44"/><stop offset="1" stop-color="#5d3818"/></linearGradient>
  <linearGradient id="chG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".4" stop-color="#e3b54a"/><stop offset="1" stop-color="#9c6b1c"/></linearGradient>
  <radialGradient id="chL" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff8d8"/><stop offset=".45" stop-color="#ffd76a" stop-opacity=".8"/><stop offset="1" stop-color="#ff9a2e" stop-opacity="0"/></radialGradient></defs>
  <g class="chest-rays">${Array.from({ length: 12 }, (_, i) => `<path d="M80 70 L${80 + Math.cos(i * 0.5236) * 90} ${70 + Math.sin(i * 0.5236) * 90} L${80 + Math.cos(i * 0.5236 + 0.12) * 90} ${70 + Math.sin(i * 0.5236 + 0.12) * 90} Z" fill="#ffe7a0" opacity=".35"/>`).join('')}</g>
  <circle class="chest-glow" cx="80" cy="70" r="52" fill="url(#chL)"/>
  <g class="chest-body"><rect x="30" y="66" width="100" height="58" rx="6" fill="url(#chW)"/><path d="M30 80 h100 M30 108 h100" stroke="url(#chG)" stroke-width="6"/>
  <rect x="70" y="72" width="20" height="24" rx="3" fill="url(#chG)"/><circle cx="80" cy="84" r="3.5" fill="#3a2210"/><rect x="30" y="66" width="8" height="58" fill="url(#chG)"/><rect x="122" y="66" width="8" height="58" fill="url(#chG)"/></g>
  <g class="chest-lid"><path d="M30 68 q0 -34 50 -34 q50 0 50 34 z" fill="#7a4a22"/><path d="M30 68 q0 -34 50 -34 q50 0 50 34" fill="none" stroke="url(#chG)" stroke-width="5"/><path d="M78 34 v34 h4 v-34" fill="url(#chG)"/></g>
</svg>`;

/**
 * Fenêtre de récompense festive. Avec { chest: true }, un coffre tremble,
 * s'ouvre dans un éclat de lumière, puis les récompenses apparaissent et des
 * pièces s'envolent vers la barre de ressources.
 */
export function rewardReveal(title, reward, item = null, extraHTML = '', opts = {}) {
  const content = `<div class="reveal"><div class="reveal-burst">✨</div><h2>${title}</h2><div class="reveal-items">${rewardHTML(reward || {})}</div>
    ${item ? `<p class="gold reveal-item">🎁 ${esc(item.name)}</p>` : ''}${extraHTML}
    <button class="btn btn-primary" data-close>Super !</button></div>`;
  const finish = (root) => {
    root.innerHTML = content;
    root.querySelector('[data-close]').addEventListener('click', closeModal);
    root.querySelectorAll('.reveal-items .pill').forEach((p, i) => p.animate?.([{ transform: 'translateY(14px) scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: 120 + i * 90, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'backwards' }));
    sfx('coins');
    const from = root.querySelector('.reveal-burst');
    if (reward?.gold) coinsTo(from, 'gold', 8);
    for (const r of ['wood', 'stone', 'food', 'iron', 'crystal']) if (reward?.[r]) coinsTo(from, r, 3, '✦');
    confetti();
  };
  if (!opts.chest) {
    openModal('<div id="rv"></div>', (root) => finish(root.querySelector('#rv')));
    return;
  }
  openModal(`<div id="rv" class="chest-stage"><h2>${title}</h2>${CHEST_SVG}<p class="muted">Ouverture…</p></div>`, (root) => {
    const stage = root.querySelector('#rv');
    const svg = stage.querySelector('.chest-svg');
    const lid = svg.querySelector('.chest-lid'), rays = svg.querySelector('.chest-rays'), glow = svg.querySelector('.chest-glow');
    sfx('chest');
    const shakeAnim = svg.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(2deg)' }, { transform: 'rotate(0)' }], { duration: 650, easing: 'ease-in-out' });
    shakeAnim.onfinish = () => {
      lid.animate([{ transform: 'translateY(0) rotate(0)' }, { transform: 'translateY(-26px) rotate(-18deg)' }], { duration: 420, easing: 'cubic-bezier(.2,1.6,.4,1)', fill: 'forwards' });
      glow.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.25)' }], { duration: 500, fill: 'forwards' });
      rays.animate([{ opacity: 0, transform: 'rotate(0)' }, { opacity: 1, transform: 'rotate(60deg)' }], { duration: 1100, fill: 'forwards' });
      const r = svg.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height * 0.45, 'gold', 28);
      setTimeout(() => finish(stage), 950);
    };
  });
}

export function confetti() {
  const box = document.createElement('div');
  box.className = 'confetti';
  for (let i = 0; i < 40; i++) {
    const s = document.createElement('i');
    s.style.left = `${Math.random() * 100}%`;
    s.style.background = ['#e3b54a', '#f6d27a', '#7fb85a', '#5b9bd5', '#d0563f', '#b36bff'][i % 6];
    s.style.animationDelay = `${Math.random() * 0.4}s`;
    s.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2200);
}
export { fmt };
