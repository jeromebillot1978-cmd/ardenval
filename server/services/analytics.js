/**
 * ============================================================================
 *  Analytics du jeu (stockés dans la base, sans service tiers)
 * ============================================================================
 *  • player_days : un jour d'activité par joueur → rétention J1 / J7 / J30.
 *  • sessions    : début et dernier signe de vie → durée moyenne de session.
 *  • events      : tutoriel (étapes, fin, abandon), publicités (demandées,
 *                  récompensées, échouées), niveaux atteints.
 *  Tableau de bord : GET /api/admin/stats (réservé aux administrateurs).
 * ============================================================================
 */
import * as repo from '../repo.js';

const day = (t) => new Date(t).toISOString().slice(0, 10);
export const ADMINS = (process.env.ADMIN_USERS || 'jercat').toLowerCase().split(',').map((x) => x.trim());

export async function track(db, playerId, kind, value, now = Date.now()) {
  try { await repo.insertEvent(db, playerId, kind, value, now); } catch { /* l'analytics ne doit jamais bloquer le jeu */ }
}
/** Marque le joueur actif aujourd'hui (une seule écriture par jour grâce à state.lastDay). */
export async function markActive(db, playerId, state, now) {
  const d = day(now);
  if (state.lastActiveDay === d) return;
  state.lastActiveDay = d;
  await repo.markDay(db, playerId, d);
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

export async function adminStats(db, now = Date.now()) {
  const DAY = 86400000;
  const since30 = now - 30 * DAY;
  const players = await repo.statPlayers(db, since30);
  const days = await repo.statDays(db, day(since30));
  const active = new Map();
  for (const r of days) { if (!active.has(r.player_id)) active.set(r.player_id, new Set()); active.get(r.player_id).add(r.day); }
  const retention = (n) => {
    const cohort = players.filter((p) => p.created_at <= now - n * DAY);
    const kept = cohort.filter((p) => active.get(p.id)?.has(day(p.created_at + n * DAY)));
    return { cohort: cohort.length, kept: kept.length, rate: pct(kept.length, cohort.length) };
  };
  const dau = [];
  for (let i = 13; i >= 0; i--) {
    const d = day(now - i * DAY);
    dau.push({ day: d, active: days.filter((r) => r.day === d).length, new: players.filter((p) => day(p.created_at) === d).length });
  }
  const sessions = await repo.statSessions(db, now - 7 * DAY);
  const lengths = sessions.map((s) => (s.last_at - s.started_at) / 1000).filter((x) => x >= 0);
  const avg = lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : 0;
  const median = lengths.length ? Math.round([...lengths].sort((a, b) => a - b)[Math.floor(lengths.length / 2)]) : 0;
  const ev = await repo.statEvents(db, now - 30 * DAY);
  const count = (kind, value) => ev.filter((e) => e.kind === kind && (value === undefined || e.value === value)).reduce((s, e) => s + Number(e.n), 0);
  const steps = ['gift', 'build', 'recruit', 'battle', 'riddle', 'chest'];
  const started = players.length;
  const tutorial = {
    started, completed: count('tutorial_done'), skipped: count('tutorial_skip'),
    completionRate: pct(count('tutorial_done'), started),
    funnel: steps.map((s) => ({ step: s, reached: count('tutorial_step', s), rate: pct(count('tutorial_step', s), started) })),
  };
  const adKinds = ['double', 'chest', 'speedup', 'revive', 'key', 'boost'];
  const ads = {
    requested: count('ad_request'), rewarded: count('ad_reward'), errors: count('ad_error'),
    fillRate: pct(count('ad_reward'), count('ad_request')),
    byKind: adKinds.map((k) => ({ kind: k, rewarded: count('ad_reward', k), requested: count('ad_request', k) })),
  };
  const levels = {};
  for (const row of await repo.statKingdoms(db)) {
    try { const L = JSON.parse(row.state).level || 1; const b = L >= 50 ? '50+' : L >= 25 ? '25-49' : L >= 10 ? '10-24' : L >= 5 ? '5-9' : '1-4'; levels[b] = (levels[b] || 0) + 1; } catch { /* ignoré */ }
  }
  return {
    generatedAt: now, totalPlayers: await repo.statCountPlayers(db), newPlayers30: players.length,
    retention: { d1: retention(1), d7: retention(7), d30: retention(30) },
    dau, sessions: { count: sessions.length, avgSeconds: avg, medianSeconds: median },
    tutorial, ads, levels,
  };
}
