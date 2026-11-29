/**
 * Vue « Recherche » : arbre technologique de l'Académie (4 branches, 32 technologies).
 */
import { RESEARCH, RESEARCH_BRANCHES } from '/shared/gameData.js';
import { formatDuration, researchLock } from '/shared/rules.js';
import { costHTML, need, timerBar } from '../ui.js';
import { adButton } from '../rewards.js';

function techCard(id, g, res) {
  const t = RESEARCH[id];
  const lvl = g.research[id] || 0;
  const q = g.researchQueue;
  const running = q?.id === id;
  const lock = researchLock(g, id);
  const maxed = lvl >= t.maxLevel;
  const prev = g.researchPreview[id];
  let foot;
  if (running) {
    foot = `<div class="row"><span>📜 Niveau ${q.level} en cours</span><span class="spacer"></span><b data-countdown="${q.end}">${formatDuration(q.remaining)}</b></div>
      ${timerBar(q.start, q.end)}<div class="row">${q.remaining > 30 ? adButton(g, 'speedup', 'Accélérer −50 %', 'data-building="research"', 'btn-ad btn-sm') : ''}<button class="btn btn-sm btn-ghost" data-action="cancel-research">Annuler (80 % remboursés)</button></div>`;
  } else if (maxed) {
    foot = '<div class="effect ok">✔ Maîtrisée</div>';
  } else {
    foot = `${costHTML(prev.cost, res)}<div class="row"><span class="muted">⏱ ${formatDuration(prev.time)}</span><span class="spacer"></span>
      ${lock ? `<button class="btn btn-sm" disabled>${lock}</button>` : q ? '<button class="btn btn-sm" disabled>Académie occupée</button>'
    : `<button class="btn btn-sm btn-primary" data-action="research" data-id="${id}" ${need(prev.cost)}>${lvl ? `Niveau ${lvl + 1}` : 'Rechercher'}</button>`}</div>`;
  }
  return `<article class="card tech ${lock && !lvl ? 'locked' : ''} ${running ? 'running' : ''}">
    <div class="card-head"><div class="medallion">${t.icon}</div><div style="flex:1"><div class="card-title">${t.name}</div>
    <div class="lvl">Niveau ${lvl} / ${t.maxLevel} · Académie ${t.academy}</div></div></div>
    <p class="card-desc">${t.desc}${t.prereq.length ? `<br><small class="muted">Prérequis : ${t.prereq.map((p) => RESEARCH[p].name).join(', ')}</small>` : ''}</p>
    <div class="tech-bar"><i style="width:${(lvl / t.maxLevel) * 100}%"></i></div>
    <div class="card-foot">${foot}</div></article>`;
}

export function render(g, res) {
  const done = Object.values(g.research).reduce((s, l) => s + l, 0);
  return `
    <div class="section-head"><div><h2>📜 Recherche</h2><p>L’Académie fait progresser le royaume : une technologie à la fois, effets permanents et cumulables.</p></div></div>
    <section class="panel" style="margin-bottom:1rem"><div class="row">
      <span class="pill">📜 Académie <b>niv. ${g.buildings.academy || 0}</b></span>
      <span class="pill">🎓 Niveaux de recherche <b>${done}</b></span>
      <span class="pill">⏱ Durée −${(g.buildings.academy || 0) * 3} % (Académie)</span>
      ${g.worldEvent?.mods?.researchTime ? `<span class="pill">${g.worldEvent.icon} ${g.worldEvent.name}</span>` : ''}
    </div>${g.buildings.academy ? '' : '<p class="bad" style="margin:.6rem 0 0">Construisez l’Académie (Hôtel de ville niv. 3) pour lancer des recherches.</p>'}</section>
    ${Object.entries(RESEARCH_BRANCHES).map(([bid, b]) => `
      <h3 class="branch-title" style="--bc:${b.color}">${b.icon} ${b.name}</h3>
      <div class="grid">${Object.keys(RESEARCH).filter((id) => RESEARCH[id].branch === bid).map((id) => techCard(id, g, res)).join('')}</div>`).join('')}`;
}

export const actions = {
  research: (el, ctx) => ctx.act('/game/research', { id: el.dataset.id }),
  'cancel-research': (el, ctx) => ctx.act('/game/research/cancel', {}),
};
