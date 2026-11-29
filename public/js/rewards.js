/**
 * Récompenses : cadeau quotidien, coffres, et récompenses vidéo CrazyGames
 * (publicités récompensées, toujours proposées, jamais imposées).
 */
import { post } from './api.js';
import { platform } from './platform/crazygames.js';
import { sound } from './audio/ambient.js';
import { esc, fmt, toast, openModal, closeModal, rewardHTML } from './ui.js';
import { formatDuration } from '/shared/rules.js';

export const SESSION = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
export const trackClient = (kind, value = '') => post('/track', { kind, value, session: SESSION }).catch(() => {});

export const AD_LABELS = {
  double: 'Doubler la récompense', chest: 'Coffre bonus', speedup: 'Accélérer (−50 %)', revive: 'Réanimer l’armée (60 %)',
  key: 'Clé de donjon', boost: 'Production ×2 (30 min)',
};

/** Bouton vidéo : affiché seulement si les pubs sont disponibles ET la récompense possible. */
export function adButton(g, kind, label = AD_LABELS[kind], extra = '', cls = 'btn-ad') {
  if (!platform.adsAvailable || !g?.ads || (g.ads.left[kind] ?? 0) <= 0) return '';
  return `<button class="btn ${cls}" data-ad="${kind}" ${extra}>📺 ${label} <small>(${g.ads.left[kind]})</small></button>`;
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
      trackClient('ad_error', kind);
      toast('warning', 'Vidéo indisponible', 'Aucune publicité n’a pu être affichée (bloqueur de publicité ?). Réessayez plus tard : rien n’est perdu.');
      return null;
    }
    const out = await ctx.act('/game/ad-reward', { kind, ...body });
    if (out) platform.happytime();
    return out;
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
      if (out) { platform.happytime(); rewardReveal('📅 Jour ' + out.result.day, out.result.reward, out.result.item); }
    });
  });
}

/** Fenêtre de récompense festive (avec confettis). */
export function rewardReveal(title, reward, item = null, extraHTML = '') {
  openModal(`<div class="reveal"><div class="reveal-burst">✨</div><h2>${title}</h2><p>${rewardHTML(reward || {})}</p>
    ${item ? `<p class="gold">🎁 ${esc(item.name)}</p>` : ''}${extraHTML}
    <button class="btn btn-primary" data-close>Super !</button></div>`, (root) => {
    root.querySelector('[data-close]').addEventListener('click', closeModal);
  });
  confetti();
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
