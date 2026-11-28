/**
 * Vue « Quêtes » : quête principale (scénario) et quêtes quotidiennes.
 */
import { rewardHTML } from '../ui.js';

const pct = (p, t) => Math.round((p / t) * 100);

export function render(g) {
  const q = g.mainQuest;
  const main = q ? `
    <section class="panel quest" id="main-quest">
      <div class="chapter">Chapitre ${q.index + 1} / ${q.total}</div>
      <div class="quest-head"><h3>📜 ${q.title}</h3>${q.done ? '<span class="result-tag win">Accomplie</span>' : ''}</div>
      <p class="muted" style="margin:0">${q.desc}</p>
      <div class="progress green"><i style="width:${pct(q.progress, q.goal)}%"></i></div>
      <div class="row"><span class="muted">${q.progress} / ${q.goal}</span><span class="spacer"></span>${rewardHTML(q.reward)}</div>
      <button class="btn ${q.done ? 'btn-gold' : ''}" data-action="claim" data-kind="main" data-id="${q.id}" ${q.done ? '' : 'disabled'}>
        ${q.done ? '🎁 Réclamer la récompense' : 'Objectif en cours'}</button>
    </section>` : `
    <section class="panel"><h3>👑 Légende accomplie</h3><p class="muted">Vous avez terminé toutes les quêtes principales. Visez désormais le sommet du classement !</p></section>`;

  const daily = g.dailyQuests.map((d) => `
    <article class="card quest ${d.claimed ? 'claimed' : ''}">
      <div class="quest-head"><b>☀️ ${d.title}</b>${d.claimed ? '<span class="result-tag win">Réclamée</span>' : ''}</div>
      <p class="card-desc">${d.desc}</p>
      <div class="progress"><i style="width:${pct(d.progress, d.goal)}%"></i></div>
      <div class="row"><span class="muted">${d.progress} / ${d.goal}</span><span class="spacer"></span>${rewardHTML(d.reward)}</div>
      ${d.claimed ? '' : `<button class="btn btn-sm ${d.done ? 'btn-gold' : ''}" data-action="claim" data-kind="daily" data-id="${d.id}" ${d.done ? '' : 'disabled'}>${d.done ? 'Réclamer' : 'En cours'}</button>`}
    </article>`).join('');

  return `
    <div class="section-head"><div><h2>📜 Quêtes</h2><p>Suivez le fil de votre règne et relevez les défis du jour.</p></div></div>
    ${main}
    <div class="section-head" style="margin-top:1.4rem"><div><h2>☀️ Quêtes du jour</h2><p>Renouvelées chaque jour à minuit.</p></div></div>
    <div class="grid">${daily}</div>`;
}

export const actions = {
  claim: (el, ctx) => ctx.act('/game/claim', { kind: el.dataset.kind, id: el.dataset.id }),
};
