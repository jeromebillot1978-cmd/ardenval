/**
 * Vue « Succès » : succès, reliques, titres, statistiques et table de
 * progression du niveau 1 au niveau 100.
 */
import { ACHIEVEMENTS, RELICS } from '/shared/gameData.js';
import { progressionTable } from '/shared/rules.js';
import { fmt, rewardHTML, esc } from '../ui.js';

const STAT_LABELS = {
  upgradesDone: '🔨 Améliorations terminées', unitsRecruited: '🎖️ Soldats recrutés', villagersRecruited: '👪 Habitants accueillis',
  tilesExplored: '🧭 Cases explorées', battlesWon: '🏆 Batailles gagnées', battlesLost: '💀 Batailles perdues',
  campsDestroyed: '🔥 Camps détruits', minesTaken: '⛏️ Mines prises', dungeonsCleared: '🕳️ Donjons nettoyés',
  castlesConquered: '🏯 Châteaux soumis', bossesKilled: '🐉 Boss vaincus', villages: '🤝 Villages ralliés',
  alliesMade: '🛡️ Alliances', ruinsSearched: '🏚️ Ruines fouillées', riddlesSolved: '❓ Énigmes résolues', riddlesFailed: '🤔 Énigmes ratées',
  treasuresFound: '💰 Trésors déterrés', resourcesCollected: '💎 Gisements collectés', trades: '⚖️ Transactions',
  raidsRepelled: '🛡️ Raids repoussés', eventsSeen: '🎲 Événements vécus',
};

let showTable = false;

export function render(g) {
  const done = g.achievements.length;
  const table = progressionTable();
  return `
    <div class="section-head"><div><h2>🏅 Succès et trésors</h2><p>${done} / ${ACHIEVEMENTS.length} succès · ${g.relics.length} / ${Object.keys(RELICS).length} reliques${g.titles.length ? ` · Titres : ${g.titles.map(esc).join(', ')}` : ''}</p></div></div>

    <section class="panel" style="margin-bottom:1rem">
      <h3>🏺 Reliques</h3>
      <p class="muted" style="margin-top:0;font-size:.9rem">Objets légendaires aux bonus permanents, gagnés contre les boss, dans les donjons et par les quêtes.</p>
      <div class="relics">${Object.entries(RELICS).map(([id, r]) => {
    const own = g.relics.includes(id);
    return `<div class="relic ${own ? 'own' : ''}" title="${esc(r.desc)}"><span class="relic-icon">${own ? r.icon : '❔'}</span><b>${own ? r.name : '???'}</b><small>${own ? r.desc : 'Relique inconnue'}</small></div>`;
  }).join('')}</div>
    </section>

    <div class="grid">${ACHIEVEMENTS.map((a) => {
    const ok = g.achievements.includes(a.id);
    const p = Math.min(a.value, g.stats[a.stat] || 0);
    return `<article class="card ach ${ok ? '' : 'locked'}">
        <div class="medallion">${a.icon}</div>
        <div style="flex:1;display:grid;gap:.3rem">
          <div class="card-title">${a.title}</div>
          <span class="muted" style="font-size:.88rem">${a.desc}</span>
          ${ok ? '<span class="ok" style="font-size:.85rem">✔ Débloqué</span>' : `<div class="progress"><i style="width:${(p / a.value) * 100}%"></i></div><span class="muted" style="font-size:.8rem">${fmt(p)} / ${fmt(a.value)}</span>`}
          <div>${rewardHTML(a.reward)}</div>
        </div>
      </article>`;
  }).join('')}</div>

    <section class="panel" style="margin-top:1.2rem">
      <h3>📈 Statistiques du royaume</h3>
      <dl class="kv" style="max-width:520px">${Object.entries(STAT_LABELS).map(([k, l]) => `<dt>${l}</dt><dd>${fmt(g.stats[k] || 0)}</dd>`).join('')}</dl>
    </section>

    <section class="panel" style="margin-top:1.2rem">
      <div class="row"><h3 style="margin:0">⭐ Progression du niveau 1 au niveau 100</h3><span class="spacer"></span>
      <button class="btn btn-sm" data-action="toggle-table">${showTable ? 'Masquer' : 'Afficher'} la table</button></div>
      <p class="muted" style="font-size:.9rem">L’XP s’obtient en construisant, explorant, combattant, résolvant des énigmes et en accomplissant des quêtes. Chaque niveau rapporte un cadeau, renforce le héros et débloque des niveaux d’Hôtel de ville. Les lieux de la carte ont un niveau : visez ceux proches du vôtre.</p>
      ${showTable ? `<div class="table-wrap"><table class="table"><thead><tr><th>Niveau</th><th class="num">XP pour le suivant</th><th class="num">XP cumulée</th><th class="num">Hôtel de ville max.</th><th class="num">Puissance conseillée</th></tr></thead>
        <tbody>${table.map((r) => `<tr class="${r.level === g.level ? 'me' : ''}"><td>${r.level}</td><td class="num">${r.xpToNext ? fmt(r.xpToNext) : '—'}</td><td class="num">${fmt(r.totalXp)}</td><td class="num">${r.maxTownhall}</td><td class="num">${fmt(r.expectedPower)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    </section>`;
}

export const actions = {
  'toggle-table': (el, ctx) => { showTable = !showTable; ctx.rerender(); },
};
