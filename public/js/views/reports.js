/**
 * Vue « Rapports » : historique détaillé des batailles et des raids.
 * battleHTML() est réutilisé par la carte pour afficher un résultat immédiat.
 */
import { RESOURCES, RESOURCE_INFO } from '/shared/gameData.js';
import { get } from '../api.js';
import { esc, fmt, rewardHTML } from '../ui.js';

let cache = null;
let loading = false;

/** Tableau des troupes d'un camp (initial / pertes / survivants). */
function sideTable(title, side) {
  return `<div class="panel" style="padding:.7rem">
    <h3>${title}</h3>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Unité</th><th class="num">Engagés</th><th class="num">Pertes</th><th class="num">Restants</th></tr></thead>
      <tbody>${side.units.map((u) => `
        <tr><td>${u.icon} ${esc(u.name)}<br><small class="muted">⚔️${u.atk} 🛡️${u.def} ❤️${u.hp}</small></td>
        <td class="num">${fmt(side.initial[u.id])}</td><td class="num bad">${fmt(side.losses[u.id])}</td><td class="num ok">${fmt(side.remaining[u.id])}</td></tr>`).join('')}
      </tbody></table></div>
    <p class="muted" style="margin:.4rem 0 0;font-size:.85rem">Puissance : ${fmt(side.powerBefore)} → ${fmt(side.powerAfter)}</p>
  </div>`;
}

const lossText = (l) => Object.entries(l).map(([k, n]) => `${n} ${k}`).join(', ') || 'aucune';

/**
 * Rendu complet d'une bataille.
 * @param perspective 'attacker' si le joueur attaque, 'defender' s'il se défend
 */
export function battleHTML(b, perspective = 'attacker') {
  if (b.undefended) {
    return `<h2>🔥 Royaume pillé</h2><p>Aucun soldat ne défendait le royaume. Les pillards ont emporté :</p>
      <p>${RESOURCES.map((r) => `<span class="pill">${RESOURCE_INFO[r].icon} −${fmt(b.pillage[r])}</span>`).join(' ')}</p>`;
  }
  const me = perspective === 'attacker' ? b.attacker : b.defender;
  const foe = perspective === 'attacker' ? b.defender : b.attacker;
  const won = b.winner === perspective;
  return `
    <div class="row"><span class="result-tag ${won ? 'win' : 'loss'}">${won ? 'VICTOIRE' : 'DÉFAITE'}</span>
      ${b.wallBonus ? `<span class="pill">🧱 Mur : +${Math.round(b.wallBonus * 100)} % défense</span>` : ''}</div>
    ${b.loot ? `<p>Butin : ${rewardHTML(b.loot)}</p>` : ''}
    ${b.pillage ? `<p class="bad">Ressources pillées : ${RESOURCES.map((r) => `${RESOURCE_INFO[r].icon} −${fmt(b.pillage[r])}`).join(' · ')}</p>` : ''}
    <div class="vs" style="margin-top:.6rem">${sideTable('🛡️ Vos troupes', me)}${sideTable('☠️ Ennemis', foe)}</div>
    <details style="margin-top:.6rem"><summary class="muted">Déroulé des ${b.rounds.length} manches</summary>
      <div class="rounds">${b.rounds.map((r) => {
    const myDmg = perspective === 'attacker' ? r.attackerDamage : r.defenderDamage;
    const foeDmg = perspective === 'attacker' ? r.defenderDamage : r.attackerDamage;
    const myLoss = perspective === 'attacker' ? r.attackerLosses : r.defenderLosses;
    const foeLoss = perspective === 'attacker' ? r.defenderLosses : r.attackerLosses;
    return `<div>Manche ${r.round} (${r.phase}) : vous infligez <b>${fmt(myDmg)}</b> dégâts (pertes ennemies : ${lossText(foeLoss)}), vous subissez <b>${fmt(foeDmg)}</b> (vos pertes : ${lossText(myLoss)}).</div>`;
  }).join('')}</div>
    </details>`;
}

export function render() {
  if (!cache) return '<h2>📯 Rapports de bataille</h2><p class="muted">Chargement…</p>';
  if (!cache.length) return '<h2>📯 Rapports de bataille</h2><p class="muted">Aucune bataille pour l’instant. Attaquez un camp ennemi sur la carte !</p>';
  return `<div class="section-head"><div><h2>📯 Rapports de bataille</h2><p>Les 30 derniers affrontements.</p></div>
    <button class="btn btn-sm" data-action="reload-reports">↻ Actualiser</button></div>
    <div class="stack">${cache.map((r) => {
    const persp = r.data.perspective || (r.kind === 'raid' ? 'defender' : 'attacker');
    const won = r.data.winner === persp;
    return `<details class="panel report"><summary>
        <span class="result-tag ${won ? 'win' : 'loss'}">${won ? 'Victoire' : 'Défaite'}</span>
        <b style="flex:1">${esc(r.title)}</b><span class="muted">${new Date(r.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
      </summary>${battleHTML(r.data, persp)}</details>`;
  }).join('')}</div>`;
}

/** Charge les rapports (appelé à l'ouverture de l'onglet). */
export async function load(ctx, force = false) {
  if (loading || (cache && !force)) return;
  loading = true;
  try { cache = (await get('/reports')).reports; } catch (e) { cache = []; ctx.toast('error', 'Rapports', e.message); }
  loading = false;
  ctx.rerender();
}
export const invalidate = () => { cache = null; };

export const actions = {
  'reload-reports': (el, ctx) => load(ctx, true),
};
