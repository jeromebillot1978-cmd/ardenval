/**
 * Vue « Classement » : meilleurs royaumes (joueurs et rivaux).
 */
import { get } from '../api.js';
import { esc, fmt } from '../ui.js';
import { cleanName } from '/shared/profanity.js';

let data = null;
const medal = (r) => ({ 1: '🥇', 2: '🥈', 3: '🥉' }[r] || r);

export function render(g) {
  if (!data) return '<h2>👑 Classement</h2><p class="muted">Chargement…</p>';
  return `
    <div class="section-head"><div><h2>👑 Classement des royaumes</h2>
      <p>Votre rang : <b>${data.myRank}</b> / ${data.total} · Votre score : <b>${fmt(g.score)}</b></p></div>
      <button class="btn btn-sm" data-action="reload-ranking">↻ Actualiser</button></div>
    <section class="panel table-wrap">
      <table class="table">
        <thead><tr><th>#</th><th>Royaume</th><th>Seigneur</th><th class="num">Score</th></tr></thead>
        <tbody>${data.rows.map((r) => `
          <tr class="${r.me ? 'me' : ''}"><td class="rank-medal">${medal(r.rank)}</td><td><b>${esc(cleanName(r.name))}</b></td>
          <td class="muted">${esc(cleanName(r.username))}${r.isBot ? ' 🤖' : ''}${r.me ? ' (vous)' : ''}</td><td class="num">${fmt(r.score)}</td></tr>`).join('')}
        </tbody>
      </table>
      <p class="muted" style="font-size:.85rem">Score = niveaux de bâtiments × 100 + puissance militaire × 0,5 + victoires × 60 + cases explorées × 15 + succès × 250 + habitants × 5. 🤖 = royaume rival géré par l’ordinateur.</p>
    </section>`;
}

export async function load(ctx) {
  try { data = await get('/leaderboard'); } catch (e) { ctx.toast('error', 'Classement', e.message); }
  ctx.rerender();
}
export const actions = { 'reload-ranking': (el, ctx) => load(ctx) };
