/**
 * Vue « Rapports » : historique détaillé des batailles et des raids.
 * battleHTML() est réutilisé par la carte pour afficher un résultat immédiat.
 */
import { stackArt } from '../art/index.js';
import { RESOURCES, RESOURCE_INFO, UNITS, ENEMIES } from '/shared/gameData.js';
import { get } from '../api.js';
import { esc, fmt, rewardHTML } from '../ui.js';
import { locale } from '../i18n/index.js';

let cache = null;
let loading = false;

/** Tableau des troupes d'un camp (initial / pertes / survivants). */
function sideTable(title, side) {
  return `<div class="panel" style="padding:.7rem">
    <h3>${title}</h3>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Unité</th><th class="num">Engagés</th><th class="num">Pertes</th><th class="num">Restants</th></tr></thead>
      <tbody>${side.units.map((u) => `
        <tr><td><span class="unit-chip">${stackArt(u.id, 30, u.icon)} ${esc(u.name)}</span><br><small class="muted">⚔️${u.atk} 🛡️${u.def} ❤️${u.boss ? `${u.hpLeft}/${u.hp}` : u.hp}</small></td>
        <td class="num">${fmt(side.initial[u.id])}</td><td class="num bad">${fmt(side.losses[u.id])}</td><td class="num ok">${fmt(side.remaining[u.id])}</td></tr>`).join('')}
      </tbody></table></div>
    <p class="muted" style="margin:.4rem 0 0;font-size:.85rem">Puissance : ${fmt(side.powerBefore)} → ${fmt(side.powerAfter)}</p>
  </div>`;
}

const NAMES = { ...Object.fromEntries(Object.entries(UNITS).map(([k, u]) => [k, u.name])), ...Object.fromEntries(Object.entries(ENEMIES).map(([k, u]) => [k, u.name])), hero: 'héros' };
const lossText = (l) => Object.entries(l).map(([k, n]) => `${n} ${(NAMES[k] || k.replace('boss:', '')).toLowerCase()}`).join(', ') || 'aucune';

/**
 * Rendu complet d'une bataille.
 * @param perspective 'attacker' si le joueur attaque, 'defender' s'il se défend
 */
export function battleHTML(b, perspective = 'attacker') {
  if (b.undefended) {
    return `<h2>🔥 Royaume pillé</h2><p>Aucun défenseur n’était présent. Les pillards ont emporté :</p>
      <p>${RESOURCES.map((r) => `<span class="pill">${RESOURCE_INFO[r].icon} −${fmt(b.pillage[r])}</span>`).join(' ')}</p>`;
  }
  const won = b.winner === perspective;
  if (b.mode === 'action') {
    return `<div class="row"><span class="result-tag ${won ? 'win' : 'loss'}">${won ? 'VICTOIRE' : 'DÉFAITE'}</span><span class="pill">🎮 Mode action</span>${b.xp ? `<span class="pill">✨ +${fmt(b.xp)} XP</span>` : ''}</div>
      <p>${esc(b.name || '')} — ${fmt(b.kills || 0)} ennemis vaincus en ${fmt(b.time || 0)} s${b.coins ? `, ${fmt(b.coins)} pièces ramassées` : ''}.</p>
      ${b.loot ? `<p>Butin : ${rewardHTML(b.loot)}${b.loot.relic ? ' <span class="pill gold">🏺 Relique !</span>' : ''}</p>` : ''}`;
  }
  const header = `
    <div class="row"><span class="result-tag ${won ? 'win' : 'loss'}">${won ? 'VICTOIRE' : 'DÉFAITE'}</span>
      ${b.wallBonus ? `<span class="pill">🧱 Mur : +${Math.round(b.wallBonus * 100)} % défense</span>` : ''}
      ${b.xp ? `<span class="pill">✨ +${fmt(b.xp)} XP</span>` : ''}
      ${b.heroFell ? '<span class="pill bad">🩹 Héros blessé</span>' : ''}</div>
    ${b.loot ? `<p>Butin : ${rewardHTML(b.loot)}${b.loot.relic ? ' <span class="pill gold">🏺 Relique !</span>' : ''}</p>` : ''}
    ${b.pillage ? `<p class="bad">Ressources pillées : ${RESOURCES.map((r) => `${RESOURCE_INFO[r].icon} −${fmt(b.pillage[r])}`).join(' · ')}</p>` : ''}`;
  // Donjon : une section par salle
  if (b.gauntlet) {
    return `${header}<p class="muted">Salles vaincues : <b>${b.floorsCleared} / 3</b></p>
      ${b.gauntlet.map((f) => `<details class="panel" ${f === b.gauntlet[b.gauntlet.length - 1] ? 'open' : ''} style="margin-top:.5rem"><summary><b>Salle ${f.floor}</b> — ${f.winner === 'attacker' ? '<span class="ok">vaincue</span>' : '<span class="bad">échec</span>'}</summary>${fightHTML(f, 'attacker')}</details>`).join('')}`;
  }
  return header + fightHTML(b, perspective);
}

/** Détail d'un combat : armées, pertes et déroulé manche par manche. */
function fightHTML(b, perspective) {
  const me = perspective === 'attacker' ? b.attacker : b.defender;
  const foe = perspective === 'attacker' ? b.defender : b.attacker;
  return `
    <div class="vs" style="margin-top:.6rem">${sideTable('🛡️ Vos troupes', me)}${sideTable('☠️ Ennemis', foe)}</div>
    <details style="margin-top:.6rem"><summary class="muted">Déroulé des ${b.rounds.length} manches</summary>
      <div class="rounds">${b.rounds.map((r) => {
    const myDmg = perspective === 'attacker' ? r.attackerDamage : r.defenderDamage;
    const foeDmg = perspective === 'attacker' ? r.defenderDamage : r.attackerDamage;
    const myLoss = perspective === 'attacker' ? r.attackerLosses : r.defenderLosses;
    const foeLoss = perspective === 'attacker' ? r.defenderLosses : r.attackerLosses;
    return `<div><b>Manche ${r.round} · ${r.phase}</b> — vous infligez <b>${fmt(myDmg)}</b> (pertes ennemies : ${lossText(foeLoss)}), vous subissez <b>${fmt(foeDmg)}</b> (vos pertes : ${lossText(myLoss)}).
      ${(r.log || []).map((l) => `<div class="ability-log">${esc(l)}</div>`).join('')}</div>`;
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
        <b style="flex:1">${esc(r.title)}</b><span class="muted">${new Date(r.created_at).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' })}</span>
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
