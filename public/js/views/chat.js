/**
 * Vue « Chat » : canal mondial et canal d'alliance (rafraîchis toutes les 4 s).
 */
import { get, post, apiFlags } from '../api.js';
import { esc } from '../ui.js';
import { locale } from '../i18n/index.js';
import { censor, cleanName } from '/shared/profanity.js';

let channel = 'world';
const msgs = { world: [], alliance: [] };
const last = { world: 0, alliance: 0 };
let timer = null;

const time = (t) => new Date(t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
// Messages des joueurs : jamais traduits (data-noi18n) ; annonces du héraut : traduites.
const line = (m) => { const herald = m.author.startsWith('📯'); const raw = herald ? '' : ' data-noi18n'; return `<div class="msg ${m.me ? 'me' : ''} ${herald ? 'herald' : ''}"><span class="msg-time">${time(m.at)}</span> <b class="msg-author"${raw}>${esc(herald ? m.author : cleanName(m.author))}</b> <span class="msg-text"${raw}>${esc(censor(m.text))}</span></div>`; };

export function render(g) {
  // Chat coupé par la plateforme (CrazyGames « disableChat ») : aucun message lu ni envoyé.
  if (apiFlags.chatDisabled) return `<div class="section-head"><div><h2>💬 Chat</h2><p>Le chat est désactivé sur cette plateforme.</p></div></div>`;
  return `<div class="section-head"><div><h2>💬 Chat</h2><p>Discutez avec tous les seigneurs d’Ardenval ou avec votre alliance. Le héraut annonce conquêtes, pillages et titans terrassés.</p></div></div>
    <section class="panel chat">
      <div class="tabs"><button class="tab ${channel === 'world' ? 'on' : ''}" data-action="chan" data-c="world">🌍 Mondial</button>
      <button class="tab ${channel === 'alliance' ? 'on' : ''}" data-action="chan" data-c="alliance" ${g.alliance ? '' : 'disabled title="Rejoignez une alliance"'}>🤝 Alliance${g.alliance ? ` [${esc(g.alliance.tag)}]` : ''}</button></div>
      <div class="chat-log" id="chat-log">${msgs[channel].map(line).join('') || '<p class="muted">Aucun message pour l’instant. Soyez le premier !</p>'}</div>
      <form class="chat-form" id="chat-form"><input id="chat-in" maxlength="280" placeholder="Votre message (280 caractères max)…" autocomplete="off" data-keep/><button class="btn btn-primary">Envoyer</button></form>
      <p class="muted" style="font-size:.8rem;margin:.4rem 0 0">Restez courtois : pas d’insultes ni d’informations personnelles.</p>
    </section>`;
}

async function fetchNew(ctx) {
  try {
    const out = await get(`/world/chat?channel=${channel}&after=${last[channel]}`);
    if (out.messages.length) {
      msgs[channel].push(...out.messages);
      msgs[channel] = msgs[channel].slice(-200);
      last[channel] = out.messages.at(-1).id;
      const log = document.getElementById('chat-log');
      if (log) {
        const stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 40;
        log.innerHTML = msgs[channel].map(line).join('');
        if (stick) log.scrollTop = log.scrollHeight;
      }
    }
  } catch (e) { if (!/alliance/i.test(e.message)) ctx.toast('error', 'Chat', e.message); }
}

export function load(ctx) {
  clearInterval(timer);
  if (apiFlags.chatDisabled) return;
  fetchNew(ctx);
  clearInterval(timer);
  timer = setInterval(() => { if (document.getElementById('chat-log')) fetchNew(ctx); else clearInterval(timer); }, 4000);
}
export function afterRender(root, ctx) {
  const log = root.querySelector('#chat-log');
  if (log) log.scrollTop = log.scrollHeight;
  root.querySelector('#chat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = root.querySelector('#chat-in');
    const text = input.value.trim();
    if (!text) return;
    if (censor(text) !== text) ctx.toast('info', 'Chat', 'Votre message a été filtré : restez courtois.');
    input.value = '';
    try { await post('/world/chat', { channel, text }); fetchNew(ctx); } catch (err) { ctx.toast('error', 'Chat', err.message); input.value = text; }
  });
}
export const actions = {
  chan: (el, ctx) => { channel = el.dataset.c; ctx.rerender(); load(ctx); },
};
