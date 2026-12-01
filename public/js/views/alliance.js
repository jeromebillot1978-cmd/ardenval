/**
 * Vue « Alliance » : fonder, rejoindre, gérer (rangs, candidatures), diplomatie,
 * dons de ressources et classement des alliances.
 */
import { get, apiFlags } from '../api.js';
import { RESOURCES, RESOURCE_INFO } from '/shared/gameData.js';
import { esc, fmt, openModal, closeModal, confirmBox } from '../ui.js';
import { cleanName, censor } from '/shared/profanity.js';
/** Description écrite par un joueur : filtrée, et masquée si la plateforme coupe le chat. */
const ugcText = (t) => (apiFlags.chatDisabled ? '' : censor(t || ''));

let mine = null, list = null;
const RANK = { leader: '👑 Chef', officer: '🎖️ Officier', member: '🛡️ Membre' };
const REL = { war: '⚔️ Guerre', nap: '🕊️ Pacte de non-agression', ally: '🤝 Alliance', neutral: '— Neutre' };
const ago = (t) => { const m = Math.floor((Date.now() - t) / 60000); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} j`; };

function listHTML(g) {
  return `<section class="panel" style="margin-top:1rem"><h3>🏰 Alliances du royaume</h3>
    ${list?.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Alliance</th><th class="num">Membres</th><th class="num">Score</th><th></th></tr></thead><tbody>
    ${list.map((a) => `<tr class="${mine?.id === a.id ? 'me' : ''}"><td>${a.rank}</td><td><b>[${esc(cleanName(a.tag))}] ${esc(cleanName(a.name))}</b><br><small class="muted">${esc(ugcText(a.description) || '')}</small></td>
      <td class="num">${a.members} / 30</td><td class="num">${fmt(a.score)}</td>
      <td>${!mine ? `<button class="btn btn-sm btn-primary" data-action="join-alliance" data-id="${a.id}">${a.open ? 'Rejoindre' : 'Postuler'}</button>`
    : mine.id !== a.id && (mine.myRank !== 'member') ? `<button class="btn btn-sm" data-action="diplo" data-id="${a.id}" data-name="${esc(a.tag)}">Diplomatie</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Aucune alliance pour l’instant : fondez la première !</p>'}
    ${!mine ? `<button class="btn btn-gold" data-action="create-alliance" ${g.level < g.unlocks.alliance ? 'disabled' : ''}>🤝 Fonder une alliance (1 500 🪙, 800 🌾${g.level < g.unlocks.alliance ? `, niveau ${g.unlocks.alliance}` : ''})</button>` : ''}
  </section>`;
}

export function render(g) {
  const head = `<div class="section-head"><div><h2>🤝 Alliance</h2><p>Unissez-vous : bonus de production (+1 % par membre, jusqu’à 10 %), territoires partagés, chat privé, dons et guerres.</p></div>
    <button class="btn btn-sm" data-action="reload-alliance">↻ Actualiser</button></div>`;
  if (!list) return `${head}<p class="muted">Chargement…</p>`;
  if (!mine) return `${head}<section class="panel"><p>Vous n’appartenez à aucune alliance.</p></section>${listHTML(g)}`;
  const staff = mine.myRank !== 'member';
  return `${head}
    <section class="panel">
      <div class="row"><h3 style="margin:0">[${esc(cleanName(mine.tag))}] ${esc(cleanName(mine.name))}</h3><span class="pill">${RANK[mine.myRank]}</span><span class="pill">Score <b>${fmt(mine.score)}</b></span>
        <span class="pill">${mine.open ? '🔓 Ouverte' : '🔒 Sur candidature'}</span><span class="spacer"></span>
        <button class="btn btn-sm" data-go-chat>💬 Chat d’alliance</button>
        ${mine.myRank === 'leader' ? '<button class="btn btn-sm" data-action="alliance-settings">⚙️ Réglages</button>' : ''}
        <button class="btn btn-sm btn-ghost" data-action="leave-alliance">Quitter</button></div>
      <p class="muted">${esc(ugcText(mine.description) || 'Pas de description.')}</p>
      <p class="muted" style="font-size:.88rem">Bonus actifs pour vous : ${Object.entries(g.allianceBonus || {}).map(([k, v]) => `${k} +${Math.round(v * 100)} %`).join(', ') || '—'}</p>
    </section>
    <section class="panel" style="margin-top:1rem"><h3>👥 Membres (${mine.members.length} / 30)</h3>
      <div class="table-wrap"><table class="table"><thead><tr><th>Royaume</th><th>Rang</th><th class="num">Score</th><th>Vu</th><th></th></tr></thead><tbody>
      ${mine.members.map((m) => `<tr class="${m.me ? 'me' : ''}"><td><b>${esc(cleanName(m.name))}</b></td><td>${RANK[m.rank]}</td><td class="num">${fmt(m.score)}</td><td class="muted">${ago(m.lastSeen)}</td>
        <td class="row">${m.me ? '' : `<button class="btn btn-sm" data-action="donate" data-id="${m.playerId}" data-name="${esc(m.name)}">🎁 Don</button>`}
        ${staff && !m.me && m.rank !== 'leader' ? `<button class="btn btn-sm btn-ghost" data-action="member" data-op="kick" data-id="${m.playerId}">Exclure</button>` : ''}
        ${mine.myRank === 'leader' && !m.me ? `${m.rank === 'member' ? `<button class="btn btn-sm btn-ghost" data-action="member" data-op="promote" data-id="${m.playerId}">Officier</button>` : m.rank === 'officer' ? `<button class="btn btn-sm btn-ghost" data-action="member" data-op="demote" data-id="${m.playerId}">Rétrograder</button>` : ''}
          <button class="btn btn-sm btn-ghost" data-action="member" data-op="lead" data-id="${m.playerId}">Céder la couronne</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
    </section>
    ${staff && mine.requests.length ? `<section class="panel" style="margin-top:1rem"><h3>✉️ Candidatures</h3>${mine.requests.map((r) => `<div class="row"><b>${esc(r.name)}</b><span class="muted">score ${fmt(r.score)}</span><span class="spacer"></span>
      <button class="btn btn-sm btn-primary" data-action="request" data-id="${r.id}" data-ok="1">Accepter</button><button class="btn btn-sm btn-ghost" data-action="request" data-id="${r.id}">Refuser</button></div>`).join('')}</section>` : ''}
    <section class="panel" style="margin-top:1rem"><h3>🕊️ Diplomatie</h3>
      ${mine.relations.length ? mine.relations.map((r) => `<div class="row"><b>[${esc(cleanName(r.tag))}] ${esc(cleanName(r.name))}</b><span class="pill">${REL[r.status]}</span>${staff ? `<span class="spacer"></span><button class="btn btn-sm" data-action="diplo" data-id="${r.allianceId}" data-name="${esc(r.tag)}">Modifier</button>` : ''}</div>`).join('') : '<p class="muted">Aucune relation déclarée. En guerre, le butin des attaques est doublé ; un pacte ou une alliance interdit les attaques mutuelles.</p>'}
    </section>
    ${listHTML(g)}`;
}

export async function load(ctx) {
  try {
    const [a, l] = await Promise.all([get('/world/alliance'), get('/world/alliances')]);
    mine = a.alliance; list = l.alliances;
  } catch (e) { ctx.toast('error', 'Alliance', e.message); }
  ctx.rerender();
}
export function afterRender(root, ctx) {
  root.querySelector('[data-go-chat]')?.addEventListener('click', () => ctx.go('chat'));
}

const after = (ctx) => (out) => { if (out) load(ctx); };
export const actions = {
  'reload-alliance': (el, ctx) => load(ctx),
  'create-alliance': (el, ctx) => openModal(`<h2>🤝 Fonder une alliance</h2><form id="al-form" class="stack">
      <label>Nom (3 à 32 caractères)<input id="al-name" maxlength="32" required/></label>
      <label>Blason (2 à 5 lettres ou chiffres)<input id="al-tag" maxlength="5" required style="text-transform:uppercase"/></label>
      <label>Description<textarea id="al-desc" maxlength="400" rows="3"></textarea></label>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" id="al-no">Annuler</button><button class="btn btn-gold">Fonder</button></div></form>`, (root) => {
    root.querySelector('#al-no').addEventListener('click', closeModal);
    root.querySelector('#al-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const body = { name: root.querySelector('#al-name').value, tag: root.querySelector('#al-tag').value, description: root.querySelector('#al-desc').value };
      closeModal();
      ctx.act('/world/alliance/create', body).then(after(ctx));
    });
  }),
  'join-alliance': (el, ctx) => ctx.act('/world/alliance/join', { id: Number(el.dataset.id) }).then(after(ctx)),
  'leave-alliance': (el, ctx) => confirmBox('Quitter l’alliance ?', 'Vous perdrez ses bonus et l’accès à son chat.').then((ok) => ok && ctx.act('/world/alliance/leave', {}).then(after(ctx))),
  member: (el, ctx) => ctx.act('/world/alliance/member', { op: el.dataset.op, playerId: Number(el.dataset.id) }).then(after(ctx)),
  request: (el, ctx) => ctx.act('/world/alliance/request', { requestId: Number(el.dataset.id), accept: !!el.dataset.ok }).then(after(ctx)),
  'alliance-settings': (el, ctx) => openModal(`<h2>⚙️ Réglages</h2><form id="as-form" class="stack">
      <label>Description<textarea id="as-desc" maxlength="400" rows="4">${esc(mine.description)}</textarea></label>
      <label class="row"><input type="checkbox" id="as-open" ${mine.open ? 'checked' : ''} style="width:auto"/> Ouverte à tous (sinon sur candidature)</label>
      <div class="row" style="justify-content:flex-end"><button class="btn btn-primary">Enregistrer</button></div></form>`, (root) => {
    root.querySelector('#as-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const body = { description: root.querySelector('#as-desc').value, open: root.querySelector('#as-open').checked };
      closeModal();
      ctx.act('/world/alliance/settings', body).then(after(ctx));
    });
  }),
  diplo: (el, ctx) => openModal(`<h2>🕊️ Relation avec [${el.dataset.name}]</h2><div class="stack">
      ${Object.entries(REL).map(([k, v]) => `<button class="btn" data-st="${k}">${v}</button>`).join('')}</div>`, (root) => {
    root.querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', () => { closeModal(); ctx.act('/world/alliance/diplomacy', { allianceId: Number(el.dataset.id), status: b.dataset.st }).then(after(ctx)); }));
  }),
  donate: (el, ctx) => openModal(`<h2>🎁 Don à ${el.dataset.name}</h2><p class="muted">Livré à sa prochaine connexion. Taxe de transport : 10 %.</p>
    <form id="dn-form" class="stack"><select id="dn-res">${RESOURCES.map((r) => `<option value="${r}">${RESOURCE_INFO[r].icon} ${RESOURCE_INFO[r].name}</option>`).join('')}</select>
    <input id="dn-qty" type="number" min="10" value="500"/><div class="row" style="justify-content:flex-end"><button class="btn btn-gold">Envoyer</button></div></form>`, (root) => {
    root.querySelector('#dn-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const body = { playerId: Number(el.dataset.id), res: root.querySelector('#dn-res').value, qty: Math.floor(Number(root.querySelector('#dn-qty').value)) };
      closeModal();
      ctx.act('/world/alliance/donate', body);
    });
  }),
};
