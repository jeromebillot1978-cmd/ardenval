/**
 * Conformité CrazyGames : filtre de grossièretés (chat et noms).
 */
process.env.DB_PATH = ':memory:';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const { isProfane, censor } = await import('../server/utils/profanity.js');
const { app } = await import('../server/app.js');
const { ensureReady } = await import('../server/seed.js');
let server, base, tok;
async function call(method, path, body) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}
before(async () => {
  await ensureReady();
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  const r = await call('POST', '/auth/register', { username: `cmp${Date.now() % 100000}`, password: 'secret123' });
  tok = r.data.token;
});
after(() => server.close());

test('détection : anglais, français, accents, leet, lettres répétées, mots coupés', () => {
  for (const bad of ['fuck you', 'F.U.C.K', 'fuuuuck', 'sh1t', 'espèce de connard', 'Enculé', 'pUtAiN', 'n1gg@', 'salooope', 'ta gueule']) assert.ok(isProfane(bad), bad);
  for (const ok of ['Royaume de Valombre', 'Essex', 'Sussex', 'Duché de Hautepierre', 'Elephant Mountain', 'reculer', 'Scunthorpe', 'Bonjour à tous', 'Attaque à l’aube', 'Assassin des ombres', 'Classique']) assert.ok(!isProfane(ok), ok);
});

test('chat : les mots interdits sont masqués', async () => {
  assert.equal(censor('salut bande de connards'), 'salut bande de ★★★★★★');
  const r = await call('POST', '/world/chat', { channel: 'world', text: 'bonjour putain de monde' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const g = await call('GET', '/world/chat?channel=world');
  const mine = (g.data.messages || g.data).filter?.((m) => m.me) || [];
  assert.ok(JSON.stringify(g.data).includes('★') && !JSON.stringify(g.data).includes('putain'));
  void mine;
});

test('noms grossiers refusés (royaume, héros, inscription)', async () => {
  assert.equal((await call('POST', '/game/rename', { name: 'Royaume de merde' })).status, 400);
  assert.equal((await call('POST', '/game/hero/rename', { name: 'Fuckboy' })).status, 400);
  assert.equal((await call('POST', '/game/rename', { name: 'Royaume des Brumes' })).status, 200);
  const r = await call('POST', '/auth/register', { username: 'connard12', password: 'secret123' });
  assert.equal(r.status, 400);
});
