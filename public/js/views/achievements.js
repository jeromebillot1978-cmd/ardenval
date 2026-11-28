/**
 * Vue « Succès » : succès débloqués et statistiques du royaume.
 */
import { ACHIEVEMENTS } from '/shared/gameData.js';
import { fmt, rewardHTML } from '../ui.js';

const STAT_LABELS = {
  upgradesDone: '🔨 Améliorations terminées', unitsRecruited: '🎖️ Soldats recrutés', villagersRecruited: '👪 Habitants accueillis',
  tilesExplored: '🧭 Cases explorées', battlesWon: '🏆 Batailles gagnées', battlesLost: '💀 Batailles perdues',
  campsDestroyed: '🔥 Camps détruits', villages: '🤝 Villages ralliés', ruinsSearched: '🏚️ Ruines fouillées',
  resourcesCollected: '💎 Gisements collectés', trades: '⚖️ Échanges', raidsRepelled: '🛡️ Raids repoussés', eventsSeen: '🎲 Événements vécus',
};

export function render(g) {
  const done = g.achievements.length;
  return `
    <div class="section-head"><div><h2>🏅 Succès</h2><p>${done} / ${ACHIEVEMENTS.length} débloqués · chaque succès rapporte des ressources et 250 points de score.</p></div></div>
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
      <dl class="kv" style="max-width:480px">${Object.entries(STAT_LABELS).map(([k, l]) => `<dt>${l}</dt><dd>${fmt(g.stats[k] || 0)}</dd>`).join('')}</dl>
    </section>`;
}
export const actions = {};
