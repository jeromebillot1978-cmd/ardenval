/**
 * Vue « Statistiques » (administrateur uniquement) : rétention, sessions,
 * tutoriel, publicités récompensées et progression des joueurs.
 */
import { get } from '../api.js';
import { fmt } from '../ui.js';
import { formatDuration } from '/shared/rules.js';

let data = null;
const p = (v) => (v === null || v === undefined ? '—' : `${String(v).replace('.', ',')} %`);
const bar = (v, max) => `<div class="sbar"><i style="width:${max ? Math.min(100, (v / max) * 100) : 0}%"></i></div>`;

export function render() {
  const head = `<div class="section-head"><div><h2>📊 Statistiques</h2><p>Tableau de bord réservé à l’administrateur. Données des 30 derniers jours (sessions : 7 jours).</p></div>
    <button class="btn btn-sm" data-action="reload-stats">↻ Actualiser</button></div>`;
  if (!data) return `${head}<p class="muted">Chargement…</p>`;
  const d = data;
  const maxDau = Math.max(1, ...d.dau.map((x) => x.active));
  return `${head}
    <div class="kpis">
      <div class="kpi"><b>${fmt(d.totalPlayers)}</b><span>Joueurs au total</span></div>
      <div class="kpi"><b>${fmt(d.newPlayers30)}</b><span>Nouveaux (30 j)</span></div>
      <div class="kpi"><b>${p(d.retention.d1.rate)}</b><span>Rétention J1 (${d.retention.d1.kept}/${d.retention.d1.cohort})</span></div>
      <div class="kpi"><b>${p(d.retention.d7.rate)}</b><span>Rétention J7 (${d.retention.d7.kept}/${d.retention.d7.cohort})</span></div>
      <div class="kpi"><b>${formatDuration(d.sessions.avgSeconds)}</b><span>Session moyenne (${fmt(d.sessions.count)} sessions)</span></div>
      <div class="kpi"><b>${formatDuration(d.sessions.medianSeconds)}</b><span>Session médiane</span></div>
      <div class="kpi"><b>${p(d.tutorial.completionRate)}</b><span>Tutoriel terminé (${d.tutorial.completed}/${d.tutorial.started})</span></div>
      <div class="kpi"><b>${fmt(d.ads.rewarded)}</b><span>Vidéos récompensées (taux ${p(d.ads.fillRate)})</span></div>
    </div>
    <section class="panel" style="margin-top:1rem"><h3>📅 Joueurs actifs par jour</h3>
      ${d.dau.map((x) => `<div class="srow"><span>${x.day.slice(5)}</span>${bar(x.active, maxDau)}<b>${x.active}</b><small class="muted">+${x.new} nouveaux</small></div>`).join('')}</section>
    <section class="panel" style="margin-top:1rem"><h3>🎓 Entonnoir du tutoriel</h3>
      ${d.tutorial.funnel.map((s) => `<div class="srow"><span>${s.step}</span>${bar(s.reached, d.tutorial.started)}<b>${p(s.rate)}</b></div>`).join('')}
      <p class="muted">Tutoriels passés : ${d.tutorial.skipped}</p></section>
    <section class="panel" style="margin-top:1rem"><h3>📺 Publicités récompensées</h3>
      <p class="muted">Demandées : ${d.ads.requested} · récompensées : ${d.ads.rewarded} · échecs (bloqueur, pas de pub) : ${d.ads.errors}</p>
      ${d.ads.byKind.map((k) => `<div class="srow"><span>${k.kind}</span>${bar(k.rewarded, Math.max(1, ...d.ads.byKind.map((x) => x.rewarded)))}<b>${k.rewarded}</b><small class="muted">/${k.requested} demandées</small></div>`).join('')}</section>
    <section class="panel" style="margin-top:1rem"><h3>⭐ Progression (niveau des royaumes)</h3>
      ${['1-4', '5-9', '10-24', '25-49', '50+'].map((b) => `<div class="srow"><span>niv. ${b}</span>${bar(d.levels[b] || 0, Math.max(1, ...Object.values(d.levels)))}<b>${d.levels[b] || 0}</b></div>`).join('')}</section>`;
}
export async function load(ctx) {
  try { data = await get('/admin/stats'); } catch (e) { ctx.toast('error', 'Statistiques', e.message); }
  ctx.rerender();
}
export const actions = { 'reload-stats': (el, ctx) => load(ctx) };
