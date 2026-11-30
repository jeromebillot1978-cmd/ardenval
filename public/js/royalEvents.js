/**
 * ============================================================================
 *  Événements du Royaume : fenêtre parchemin, illustration, choix, résultat
 * ============================================================================
 */
import { RESOURCE_INFO } from '/shared/gameData.js';
import { formatDuration } from '/shared/rules.js';
import { RARITY } from '/shared/content/kingdomEvents.js';
import { armyPicker } from './armyPicker.js';
import { openModal, closeModal, esc, fmt } from './ui.js';
import { sfx } from './audio/sfx.js';

/* ------------------------- Illustrations (SVG) ----------------------------- */
const SCENES = {
  common: (icon) => `<rect width="320" height="120" fill="url(#skyD)"/><circle cx="262" cy="30" r="16" fill="#ffe7a0" opacity=".9"/>
    <path d="M0 92 Q60 70 120 86 T240 80 T320 84 V120 H0z" fill="#5d7a3a"/><path d="M0 104 Q80 90 160 100 T320 98 V120 H0z" fill="#46602b"/>
    <g fill="#e8dcc0"><rect x="34" y="70" width="22" height="16"/><rect x="66" y="74" width="18" height="12"/><rect x="236" y="68" width="24" height="18"/></g>
    <g fill="#8b3a2a"><path d="M31 71 l14 -12 l14 12z"/><path d="M63 75 l12 -10 l12 10z"/><path d="M233 69 l15 -13 l15 13z"/></g>
    <path d="M140 86 v-24 h40 v24" fill="#6b5a44"/><path d="M134 63 l26 -18 l26 18z" fill="#4a3a2a"/>${emojiTag(icon)}`,
  military: (icon) => `<rect width="320" height="120" fill="url(#skyR)"/><circle cx="60" cy="34" r="18" fill="#ff9a5a" opacity=".55"/>
    <path d="M0 96 L320 96 V120 H0z" fill="#3a2a20"/><g stroke="#2a1d14" stroke-width="3">${[30, 70, 110, 210, 250, 290].map((x) => `<path d="M${x} 96 v-44"/>`).join('')}</g>
    <g>${[30, 70, 110, 210, 250, 290].map((x, k) => `<path d="M${x} 52 h${k < 3 ? 18 : -18} l${k < 3 ? -4 : 4} 6 l${k < 3 ? 4 : -4} 6 h${k < 3 ? -18 : 18}z" fill="${k < 3 ? '#8b1e24' : '#1f3f8b'}"/>`).join('')}</g>
    <g fill="#c9c0ad" opacity=".5"><path d="M20 98 l10 -12 l10 12z"/><path d="M280 98 l10 -12 l10 12z"/></g>${emojiTag(icon)}`,
  political: (icon) => `<rect width="320" height="120" fill="url(#skyP)"/>
    <g fill="#3a2a46">${[40, 90, 230, 280].map((x) => `<rect x="${x - 8}" y="20" width="16" height="100"/>`).join('')}</g>
    <path d="M100 120 V60 h120 v60" fill="#5a1a24"/><path d="M130 120 V74 h60 v46" fill="#8b1e24"/><path d="M138 74 v-14 l22 -12 l22 12 v14" fill="url(#goldG)"/>
    <path d="M0 112 H320 V120 H0z" fill="#2a1d14"/>${emojiTag(icon)}`,
  mist: (icon) => `<rect width="320" height="120" fill="url(#skyM)"/><circle cx="240" cy="34" r="20" fill="#e8f0ff" opacity=".85"/><circle cx="248" cy="30" r="18" fill="#2a2f48"/>
    <g fill="#fff">${[20, 60, 110, 170, 290, 300, 140].map((x, k) => `<circle cx="${x}" cy="${12 + (k * 13) % 40}" r="1.3" opacity=".8"/>`).join('')}</g>
    <path d="M0 92 Q80 76 160 90 T320 86 V120 H0z" fill="#2c3148"/>
    <g fill="#cfd6e6"><ellipse class="fog1" cx="80" cy="96" rx="90" ry="12" opacity=".35"/><ellipse class="fog2" cx="240" cy="102" rx="110" ry="13" opacity=".3"/></g>${emojiTag(icon)}`,
};
SCENES.chain = (icon) => `${SCENES.mist(icon)}<rect x="0" y="0" width="320" height="120" fill="url(#vign)" opacity=".5"/>`;
function emojiTag(icon) {
  return `<circle cx="160" cy="58" r="30" fill="rgba(0,0,0,.35)"/><text x="160" y="72" font-size="40" text-anchor="middle">${icon}</text>`;
}
function sceneSVG(cat, icon) {
  return `<svg class="pm-scene" viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
    <linearGradient id="skyD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fb6d8"/><stop offset="1" stop-color="#f3dcae"/></linearGradient>
    <linearGradient id="skyR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1a1a"/><stop offset="1" stop-color="#c0602a"/></linearGradient>
    <linearGradient id="skyP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a36"/><stop offset="1" stop-color="#6a3a5a"/></linearGradient>
    <linearGradient id="skyM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14182a"/><stop offset="1" stop-color="#4a5478"/></linearGradient>
    <linearGradient id="goldG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset="1" stop-color="#c79a2b"/></linearGradient>
    <radialGradient id="vign"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#3a1f6a"/></radialGradient>
  </defs>${(SCENES[cat] || SCENES.common)(icon)}</svg>`;
}

/* --------------------------------- Fenêtre --------------------------------- */
function parchment(on) {
  document.querySelector('#modal .modal-card')?.classList.toggle('modal-parchment', on);
}

/** Ouvre la décision `uid` (ou la plus ancienne en attente). */
export function openDecree(ctx, uid = null) {
  const g = ctx.game();
  const list = g?.royal?.pending || [];
  if (!list.length) return;
  const ev = list.find((p) => p.uid === uid) || list[0];
  const rar = RARITY[ev.rarity];
  const tabs = list.length > 1 ? `<div class="pm-tabs">${list.map((p) => `<button class="pm-tab ${p.uid === ev.uid ? 'on' : ''}" data-uid="${p.uid}" title="${esc(p.title)}">${p.icon}</button>`).join('')}</div>` : '';
  sfx('magic');
  openModal(`<div class="parchment cat-${ev.cat} rar-${ev.rarity}">
      ${tabs}
      <div class="pm-art">${sceneSVG(ev.cat, ev.icon)}</div>
      <div class="pm-meta"><span class="pm-cat">${esc(ev.catName)}</span><span class="pm-rar" style="--rc:${rar.color}">${rar.name}</span>${ev.chainName ? `<span class="pm-chain">📜 ${esc(ev.chainName)} · chapitre ${ev.chapter}/${ev.chapters}</span>` : ''}</div>
      <h2 class="pm-title">${esc(ev.title)}</h2>
      <p class="pm-text">${esc(ev.text)}</p>
      <div class="pm-choices">${ev.choices.map((c, k) => `<button class="pm-choice" data-k="${k}">
          <b>${esc(c.label)}</b>
          <span class="pm-line"><span class="pm-risk">⚠️ ${esc(c.risk)}</span><span class="pm-reward">🎁 ${esc(c.reward)}</span></span>
          <span class="pm-icons">${c.icons.good.map((i) => `<i class="good">${i}</i>`).join('')}${c.icons.bad.map((i) => `<i class="bad">${i}</i>`).join('')}${c.fight ? `<i class="bad">⚔️ ${fmt(c.power)}</i>` : ''}</span>
        </button>`).join('')}</div>
      <div class="pm-foot"><span class="muted">⌛ Le conseil attendra encore ${formatDuration(ev.expiresIn)}</span><button class="btn btn-ghost btn-sm" data-later>Plus tard</button></div>
    </div>`, (root) => {
    parchment(true);
    root.querySelector('[data-later]').addEventListener('click', closeModal);
    root.querySelectorAll('.pm-tab').forEach((b) => b.addEventListener('click', () => openDecree(ctx, b.dataset.uid)));
    root.querySelectorAll('.pm-choice').forEach((b) => b.addEventListener('click', () => {
      const k = Number(b.dataset.k);
      const ch = ev.choices[k];
      const send = async (payload) => {
        const out = await ctx.act('/game/royal/decide', { uid: ev.uid, choice: k, payload });
        const r = out?.result;
        if (!r) return;
        if (r.battle) {
          const { showBattle } = await import('./views/map.js');
          await showBattle(r.battle, ctx);
          return;
        }
        showResult(ctx, ev, ch, r);
      };
      if (ch.fight) {
        closeModal();
        armyPicker(ctx, { title: `${ev.icon} ${esc(ch.label)}`, subtitle: esc(ev.title), enemyPow: ch.power, goLabel: 'Combattre', onGo: (payload) => send(payload) });
      } else { root.querySelectorAll('.pm-choice').forEach((x) => { x.disabled = true; }); send({}); }
    }));
  }, () => parchment(false));
}

function showResult(ctx, ev, ch, r) {
  sfx(r.lines.some((l) => /^[−-]/.test(l)) ? 'defeat' : 'coins');
  openModal(`<div class="parchment cat-${ev.cat} rar-${ev.rarity} pm-result">
      <div class="pm-art">${sceneSVG(ev.cat, r.icon || ev.icon)}</div>
      <h2 class="pm-title">${esc(ev.title)}</h2>
      <p class="pm-choice-made">Votre décision : <b>${esc(ch.label)}</b></p>
      <p class="pm-text">${esc(r.text)}</p>
      ${r.lines.length ? `<div class="pm-fx">${r.lines.map((l) => `<span class="pill ${/^[−-]/.test(l) || /blessé|soldats$/.test(l) ? 'bad' : 'gold'}">${esc(l)}</span>`).join('')}</div>` : '<p class="muted">Aucune conséquence immédiate… pour l’instant.</p>'}
      <div class="row" style="justify-content:center;margin-top:1rem">
        ${(ctx.game()?.royal?.pending || []).length ? '<button class="btn btn-gold" data-next>📜 Affaire suivante</button>' : ''}
        <button class="btn btn-primary" data-close>Continuer</button>
      </div></div>`, (root) => {
    parchment(true);
    root.querySelector('[data-close]').addEventListener('click', closeModal);
    root.querySelector('[data-next]')?.addEventListener('click', () => openDecree(ctx));
  }, () => parchment(false));
}

/** Bouton flottant « décret » (affaires en attente). */
export function updateDecreeButton(g) {
  const btn = document.getElementById('decree-btn');
  if (!btn) return;
  const n = g?.royal?.pending?.length || 0;
  btn.hidden = !n;
  if (n) {
    btn.querySelector('b').textContent = n;
    const top = g.royal.pending[0];
    btn.title = `${top.title} — le conseil attend votre décision`;
    btn.classList.toggle('rare', g.royal.pending.some((p) => p.rarity !== 'common'));
  }
}
void RESOURCE_INFO;
