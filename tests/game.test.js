/**
 * Tests automatiques de l'API et des règles du jeu.
 * Lancement : npm test   (base SQLite en mémoire, aucun fichier créé)
 */
process.env.DB_PATH = ':memory:';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const { app } = await import('../server/app.js');
const { ensureReady } = await import('../server/seed.js');
const store = await import('../server/services/kingdomStore.js');
const { simulateBattle, playerSide, enemySide } = await import('../server/services/combat.js');
const { tx } = await import('../server/db.js');
const repo = await import('../server/repo.js');

// Lecture / écriture directe d'un royaume (pour simuler le temps qui passe).
const loadState = (id) => tx((db) => store.loadState(db, id));
const saveState = (id, s) => tx((db) => store.saveState(db, id, s));

let server, base, token, playerId;

async function call(method, path, body, tok = token) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

before(async () => {
  await ensureReady();
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

test('compte invité et état initial', async () => {
  const r = await call('POST', '/auth/guest', {}, null);
  assert.equal(r.status, 200);
  token = r.data.token;
  playerId = r.data.player.id;
  const s = await call('GET', '/game/state');
  assert.equal(s.data.state.buildings.townhall, 1);
  assert.equal(s.data.state.map.tiles.length, 225);
  assert.equal(s.data.state.dailyQuests.length, 3);
});

test('construction, file d\'attente et fin de chantier', async () => {
  let r = await call('POST', '/game/build', { building: 'sawmill' });
  assert.equal(r.status, 200);
  assert.equal(r.data.state.queue.length, 1);
  r = await call('POST', '/game/build', { building: 'farm' });
  assert.equal(r.status, 400, 'un seul chantier au départ');
  // On avance le temps : fin du chantier dans le passé.
  const st = await loadState(playerId);
  st.queue[0].end = Date.now() - 1000;
  await saveState(playerId, st);
  r = await call('GET', '/game/state');
  assert.equal(r.data.state.buildings.sawmill, 2);
  assert.equal(r.data.state.mainQuest.done, true);
  r = await call('POST', '/game/claim', { kind: 'main', id: 'q1' });
  assert.equal(r.status, 200);
  assert.equal(r.data.state.mainQuest.id, 'q2');
});

test('règle de niveau liée à l\'hôtel de ville', async () => {
  const st = await loadState(playerId);
  st.buildings.sawmill = 2; st.resources = { wood: 1e5, stone: 1e5, food: 1e5, gold: 1e5 };
  await saveState(playerId, st);
  const r = await call('POST', '/game/build', { building: 'sawmill' });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Hôtel de ville/);
});

test('recrutement, forge et commerce', async () => {
  let r = await call('POST', '/game/recruit', { unit: 'peasant', count: 3 });
  assert.equal(r.status, 400, 'caserne requise');
  const st = await loadState(playerId);
  Object.assign(st.buildings, { townhall: 3, barracks: 2, market: 1 });
  st.villagers = 30;
  await saveState(playerId, st);
  r = await call('POST', '/game/recruit', { unit: 'archer', count: 10 });
  assert.equal(r.status, 200);
  assert.equal(r.data.state.army.archer, 10);
  r = await call('POST', '/game/upgrade-unit', { unit: 'archer' });
  assert.equal(r.data.state.unitLevels.archer, 1);
  r = await call('POST', '/game/trade', { from: 'wood', to: 'gold', amount: 300 });
  assert.equal(r.data.result.received, Math.floor(300 * (1 / 3) * 0.55));
  r = await call('POST', '/game/villagers', { count: 2 });
  assert.equal(r.status, 200);
});

test('carte : exploration, collecte, combat', async () => {
  const st = await loadState(playerId);
  const N = st.map.size;
  // Trouve une case explorable
  let target = null;
  for (let i = 0; i < N * N && !target; i++) {
    const x = i % N, y = Math.floor(i / N);
    if (!st.map.explored[i] && Math.max(Math.abs(x - 7), Math.abs(y - 7)) === 2) target = { x, y };
  }
  let r = await call('POST', '/game/explore', target);
  assert.equal(r.status, 200);
  r = await call('POST', '/game/explore', { x: 0, y: 0 });
  assert.equal(r.status, 400, 'case trop lointaine');

  // Forcer un camp de niveau 1 et une grosse armée → victoire
  const s2 = await loadState(playerId);
  const i = target.y * N + target.x;
  s2.map.tiles[i] = { t: 'camp', lvl: 1, army: { brigand: 5 } };
  s2.army.archer = 60;
  await saveState(playerId, s2);
  r = await call('POST', '/game/map-action', { ...target, action: 'attack' });
  assert.equal(r.status, 200);
  assert.equal(r.data.result.battle.winner, 'attacker');
  assert.equal(r.data.state.stats.campsDestroyed, 1);
  const reps = await call('GET', '/reports');
  assert.ok(reps.data.reports.length >= 1);
});

test('raid : alerte puis résolution', async () => {
  const st = await loadState(playerId);
  st.pendingRaid = { at: Date.now() - 10, army: { brigand: 3 }, power: 30 };
  await saveState(playerId, st);
  const r = await call('GET', '/game/state');
  assert.equal(r.data.state.pendingRaid, null);
  assert.ok((r.data.state.stats.raidsRepelled || 0) + (r.data.state.stats.battlesLost || 0) >= 1);
});

test('moteur de combat : la supériorité l\'emporte', () => {
  const r = simulateBattle(playerSide({ knight: 30 }), enemySide({ brigand: 10 }));
  assert.equal(r.winner, 'attacker');
  const r2 = simulateBattle(playerSide({ peasant: 2 }), enemySide({ warlord: 5 }));
  assert.equal(r2.winner, 'defender');
});

test('compte demo, classement, notifications', async () => {
  const login = await call('POST', '/auth/login', { username: 'demo', password: 'demo123' }, null);
  assert.equal(login.status, 200);
  const bad = await call('POST', '/auth/login', { username: 'demo', password: 'faux' }, null);
  assert.equal(bad.status, 401);
  const lb = await call('GET', '/leaderboard');
  assert.ok(lb.data.rows.length >= 13);
  const n = await call('GET', '/notifications');
  assert.ok(n.data.notifications.length > 0);
  assert.ok((await tx((db) => repo.countKingdoms(db))) >= 14);
  const poll = await call('GET', '/poll?after=1');
  assert.ok(poll.data.lastId > 0 && Array.isArray(poll.data.notifications));
});

test('conversion invité → compte conserve le royaume', async () => {
  const r = await call('POST', '/auth/register', { username: 'Testeur', password: 'secret' });
  assert.equal(r.status, 200);
  assert.equal(r.data.player.isGuest, false);
  const s = await call('GET', '/game/state');
  assert.ok(s.data.state.stats.campsDestroyed >= 1);
});
