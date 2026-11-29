/**
 * Vue « Quêtes » : scénario principal (30 chapitres), 10 quêtes secondaires
 * à récompenses uniques, 3 quêtes du jour.
 */
import { BUILDINGS, UNITS, RELICS, BOSSES } from '/shared/gameData.js';
import { rewardHTML, fmt, esc } from '../ui.js';

const STAT_TEXT = {
  tilesExplored: 'cases explorées', battlesWon: 'batailles gagnées', riddlesSolved: 'énigmes résolues', villages: 'villages ralliés ou annexés',
  minesTaken: 'mines prises', dungeonsCleared: 'donjons nettoyés', bossesKilled: 'boss vaincus', alliesMade: 'alliances scellées',
  castlesConquered: 'châteaux soumis', trades: 'transactions', campsDestroyed: 'camps détruits', raidsRepelled: 'raids repoussés',
};

/** Texte lisible d'un objectif. */
export function goalText(g) {
  switch (g.type) {
    case 'building': return `${BUILDINGS[g.target].icon} ${BUILDINGS[g.target].name} niveau ${g.value}`;
    case 'units': return `${UNITS[g.target].icon} ${g.value} ${UNITS[g.target].name.toLowerCase()}s`;
    case 'level': return `⭐ Niveau du royaume ${g.value}`;
    case 'power': return `💪 Puissance militaire ${fmt(g.value)}`;
    case 'forge': return `⚒️ Une unité au niveau ${g.value} de forge`;
    case 'stat':
      if (g.target.startsWith('boss_')) { const b = BOSSES[g.target.slice(5)]; return `${b.icon} Vaincre ${b.name}`; }
      return `${fmt(g.value)} ${STAT_TEXT[g.target] || g.target}`;
    default: return '';
  }
}

const pct = (p, t) => Math.min(100, Math.round((p / t) * 100));
const goalsHTML = (goals) => `<div class="goals">${goals.map((g) => `
  <div class="goal ${g.done ? 'done' : ''}"><div class="row"><span>${g.done ? '✅' : '▫️'} ${goalText(g)}</span><span class="spacer"></span><span class="muted">${fmt(g.progress)} / ${fmt(g.value)}</span></div>
  <div class="progress ${g.done ? 'green' : ''}"><i style="width:${pct(g.progress, g.value)}%"></i></div></div>`).join('')}</div>`;
const uniqueReward = (r) => `${r.relic ? `<span class="pill gold">${RELICS[r.relic].icon} ${RELICS[r.relic].name}</span>` : ''}${r.title ? `<span class="pill gold">🎖️ Titre « ${esc(r.title)} »</span>` : ''}`;
const xpPill = (r) => (r.xp ? `<span class="pill">✨ ${fmt(r.xp)} XP</span>` : '');

export function render(g) {
  const q = g.quests.main;
  const main = q ? `
    <section class="panel quest main-quest" id="main-quest">
      <div class="chapter">Chapitre ${q.chapter} · ${q.index + 1} / ${q.total}</div>
      <div class="quest-head"><h3>📜 ${q.title}</h3>${q.done ? '<span class="result-tag win">Accomplie</span>' : ''}</div>
      <p class="story">${q.story}</p>
      ${goalsHTML(q.goals)}
      <div class="row"><span class="muted">Récompense :</span>${rewardHTML(q.reward)}${xpPill(q.reward)}${uniqueReward(q.reward)}</div>
      <button class="btn ${q.done ? 'btn-gold' : ''}" data-action="claim" data-kind="main" data-id="${q.id}" ${q.done ? '' : 'disabled'}>${q.done ? '🎁 Réclamer la récompense' : 'Objectifs en cours'}</button>
    </section>` : `
    <section class="panel"><h3>👑 La Brume est levée</h3><p class="muted">Vous avez achevé l’histoire d’Ardenval. Les quêtes secondaires et quotidiennes, les boss restants et le niveau 100 vous attendent encore.</p></section>`;

  const side = g.quests.side.map((s) => `
    <article class="card quest ${s.claimed ? 'claimed' : ''}">
      <div class="quest-head"><b>🗒️ ${s.title}</b>${s.claimed ? '<span class="result-tag win">Réclamée</span>' : s.done ? '<span class="result-tag win">Prête</span>' : ''}</div>
      <p class="card-desc">${s.desc}</p>
      ${goalsHTML(s.goals)}
      <div class="row">${rewardHTML(s.reward)}${xpPill(s.reward)}${uniqueReward(s.reward)}</div>
      ${s.claimed ? '' : `<button class="btn btn-sm ${s.done ? 'btn-gold' : ''}" data-action="claim" data-kind="side" data-id="${s.id}" ${s.done ? '' : 'disabled'}>${s.done ? 'Réclamer' : 'En cours'}</button>`}
    </article>`).join('');

  const daily = g.quests.daily.map((d) => `
    <article class="card quest ${d.claimed ? 'claimed' : ''}">
      <div class="quest-head"><b>☀️ ${d.title}</b>${d.claimed ? '<span class="result-tag win">Réclamée</span>' : ''}</div>
      <p class="card-desc">${d.desc}</p>
      <div class="progress"><i style="width:${pct(d.progress, d.goal)}%"></i></div>
      <div class="row"><span class="muted">${d.progress} / ${d.goal}</span><span class="spacer"></span>${rewardHTML(d.reward)}${xpPill(d.reward)}</div>
      ${d.claimed ? '' : `<button class="btn btn-sm ${d.done ? 'btn-gold' : ''}" data-action="claim" data-kind="daily" data-id="${d.id}" ${d.done ? '' : 'disabled'}>${d.done ? 'Réclamer' : 'En cours'}</button>`}
    </article>`).join('');

  return `
    <div class="section-head"><div><h2>📜 Quêtes</h2><p>Suivez l’histoire d’Ardenval, accomplissez des exploits et relevez les défis du jour.</p></div></div>
    ${main}
    <div class="section-head" style="margin-top:1.4rem"><div><h2>☀️ Quêtes du jour</h2><p>Trois défis renouvelés chaque jour à minuit.</p></div></div>
    <div class="grid">${daily}</div>
    <div class="section-head" style="margin-top:1.4rem"><div><h2>🗒️ Quêtes secondaires</h2><p>Récompenses uniques : reliques aux bonus permanents et titres honorifiques.</p></div></div>
    <div class="grid">${side}</div>`;
}

export const actions = {
  claim: (el, ctx) => ctx.act('/game/claim', { kind: el.dataset.kind, id: el.dataset.id }),
};
