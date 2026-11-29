/**
 * Tests CrazyGames : premières minutes (chronométrées), cadeaux, coffres,
 * récompenses vidéo plafonnées, compte CrazyGames (jeton RS256), analytics.
 */
import crypto from 'node:crypto';
process.env.DB_PATH = ':memory:';
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.CG_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const { app } = await import('../server/app.js');
const { ensureReady } = await import('../server/seed.js');
const store = await import('../server/services/kingdomStore.js');
const { tx } = await import('../server/db.js');
const repo = await import('../server/repo.js');
const loadState = (id) => tx((db) => store.loadState(db, id));
const saveState = (id, s) => tx((db) => store.saveState(db, id, s));
let server, base, token, playerId;
async function call(method, path, body, tok = token) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}
const sign = (payload) => {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'RS256', typ: 'JWT' }), body = enc(payload);
  return `${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
};

before(async () => {
  await ensureReady();
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const r = await call('POST', '/auth/guest', {}, null);
  token = r.data.token; playerId = r.data.player.id;
});
after(() => server.close());

test('premières minutes : cadeau < 30 s, construction guidée, bataille < 2 min, énigme < 90 s, coffre final', async () => {
  const t0 = Date.now();
  let r = await call('GET', '/game/state');
  assert.equal(r.data.state.onboarding.name, 'gift');
  r = await call('POST', '/game/onboarding', { action: 'claim' });
  assert.equal(r.status, 200);
  assert.equal(r.data.state.onboarding.name, 'build');
  r = await call('POST', '/game/build', { building: 'sawmill' });
  const job = r.data.state.queue[0];
  assert.ok(job.end - job.start <= 8000, 'construction guidée en quelques secondes');
  await saveState(playerId, Object.assign(await loadState(playerId), {})); // pas d'attente réelle :
  const s = await loadState(playerId); s.queue[0].end = Date.now() - 1; await saveState(playerId, s);
  r = await call('GET', '/game/state');
  assert.equal(r.data.state.onboarding.name, 'recruit');
  r = await call('POST', '/game/recruit', { unit: 'archer', count: 5 });
  assert.equal(r.status, 200, 'archers disponibles dès la caserne niv. 1');
  assert.equal(r.data.state.onboarding.name, 'battle');
  r = await call('POST', '/game/onboarding', { action: 'battle' });
  assert.equal(r.data.result.battle.winner, 'attacker');
  r = await call('POST', '/game/onboarding', { action: 'riddle-open' });
  assert.equal(r.data.result.quiz.choices.length, 4);
  r = await call('POST', '/game/onboarding', { action: 'riddle-answer', answer: r.data.result.quiz.choices[0] });
  assert.ok(r.data.result.answer.reward.gold > 0);
  r = await call('POST', '/game/onboarding', { action: 'claim' });
  assert.equal(r.status, 200);
  assert.equal(r.data.state.onboarding.done, true);
  assert.ok(Date.now() - t0 < 60000);
  const st = await loadState(playerId);
  assert.ok(st.onboarding.times.gift <= 30 && st.onboarding.times.battle <= 120 && st.onboarding.times.riddle <= 90);
});

test('cadeau quotidien, série de connexion et coffre gratuit', async () => {
  let r = await call('POST', '/game/daily-gift', {});
  assert.equal(r.status, 200, JSON.stringify(r.data.error));
  assert.equal(r.data.result.day, 1);
  r = await call('POST', '/game/daily-gift', {});
  assert.equal(r.status, 400);
  const s = await loadState(playerId);
  const y = new Date(Date.now() - 86400000);
  s.login.lastDay = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  s.login.claimedDay = s.login.lastDay;
  await saveState(playerId, s);
  r = await call('POST', '/game/daily-gift', {});
  assert.equal(r.data.result.day, 2);
  r = await call('POST', '/game/chest', {});
  assert.equal(r.status, 200);
  assert.ok(r.data.state.freeChestIn > 3600);
  r = await call('POST', '/game/chest', {});
  assert.equal(r.status, 400);
});

test('récompenses vidéo : doubler, accélérer, réanimer, coffre, boost — avec plafonds', async () => {
  const s = await loadState(playerId);
  s.lastClaim = { id: 'm1', reward: { gold: 500 }, at: Date.now(), doubled: false };
  s.lastDefeat = { losses: { archer: 10 }, at: Date.now(), used: false };
  s.queue = [{ building: 'quarry', level: 5, start: Date.now(), end: Date.now() + 3600e3 }];
  await saveState(playerId, s);
  const gold = s.resources.gold;
  let r = await call('POST', '/game/ad-reward', { kind: 'double' });
  assert.equal(r.status, 200);
  assert.ok(r.data.state.resources.gold >= Math.floor(gold + 500));
  r = await call('POST', '/game/ad-reward', { kind: 'double' });
  assert.equal(r.status, 400, 'une seule fois');
  r = await call('POST', '/game/ad-reward', { kind: 'speedup', building: 'quarry' });
  assert.equal(r.data.result.cut, 1800);
  r = await call('POST', '/game/ad-reward', { kind: 'revive' });
  assert.equal(r.data.result.revived.archer, 6);
  r = await call('POST', '/game/ad-reward', { kind: 'chest' });
  assert.equal(r.status, 200);
  r = await call('POST', '/game/ad-reward', { kind: 'chest' });
  assert.equal(r.status, 400, 'coffre bonus : 30 min');
  r = await call('POST', '/game/ad-reward', { kind: 'boost' });
  assert.ok(r.data.state.buffs.some((b) => b.id === 'ad_boost'));
  for (let i = 0; i < 2; i++) await call('POST', '/game/ad-reward', { kind: 'key' });
  r = await call('POST', '/game/ad-reward', { kind: 'key' });
  assert.equal(r.status, 200);
  r = await call('POST', '/game/ad-reward', { kind: 'key' });
  assert.equal(r.status, 400, 'plafond quotidien');
});

test('compte CrazyGames : liaison de la partie invitée, reconnexion, jeton falsifié refusé', async () => {
  const cgToken = sign({ userId: 'cg-user-42', username: 'RustyCake.ZU9H', profilePictureUrl: 'https://images.crazygames.com/userportal/avatars/16.png', exp: Math.floor(Date.now() / 1000) + 3600 });
  let r = await call('POST', '/auth/crazygames', { token: cgToken, guestToken: token }, null);
  assert.equal(r.status, 200);
  assert.equal(r.data.player.id, playerId, 'la partie invitée est conservée');
  assert.equal(r.data.how, 'linked');
  const t2 = r.data.token;
  r = await call('GET', '/game/state', null, t2);
  assert.equal(r.data.state.profile.platform, 'crazygames');
  r = await call('POST', '/auth/crazygames', { token: cgToken }, null);
  assert.equal(r.data.player.id, playerId);
  assert.equal(r.data.how, 'login');
  token = r.data.token;
  const forged = `${cgToken.split('.').slice(0, 2).join('.')}.${Buffer.from('x').toString('base64url')}`;
  r = await call('POST', '/auth/crazygames', { token: forged }, null);
  assert.equal(r.status, 401);
});

test('analytics : session, événements publicitaires et tableau de bord réservé', async () => {
  let r = await call('POST', '/track', { kind: 'ad_request', value: 'double', session: 'abcdef123456' });
  assert.equal(r.status, 200);
  r = await call('GET', '/admin/stats');
  assert.equal(r.status, 403);
  await tx((db) => db.run("UPDATE players SET username = 'jercat' WHERE id = $1", [playerId]));
  r = await call('GET', '/admin/stats');
  assert.equal(r.status, 200);
  assert.ok(r.data.tutorial.completed >= 1);
  assert.ok(r.data.ads.byKind.find((k) => k.kind === 'double').rewarded >= 1);
  assert.ok(r.data.sessions.count >= 1);
  assert.ok(r.data.retention.d1);
});

test('CORS ouvert pour la version hébergée sur CrazyGames', async () => {
  const res = await fetch(`${base}/health`, { method: 'OPTIONS' });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  void repo;
});
