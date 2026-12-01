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

/* ---------------------------- Étape 8 : chat ---------------------------- */
const P = await import('../public/shared/profanity.js');
const { scrubUGC } = await import('../server/utils/profanity.js');

test('listes séparées français / anglais, et toutes deux appliquées', () => {
  assert.ok(P.FR_WORDS.includes('connard') && P.EN_WORDS.includes('fuck'));
  assert.ok(!P.FR_WORDS.includes('fuck') && !P.EN_WORDS.includes('connard'));
  assert.ok(P.isProfane('tu es un connard') && P.isProfane('you are a bitch'));
});

test('contournements : lettres séparées, astérisques, caractères invisibles, mots collés', () => {
  for (const bad of ['f u c k', 's.a.l.o.p.e', 'f*ck', 'sh**t', 'f​u​c​k', 'jesuisunconnard', 'b1tch', 'nique ta mère', 'fils de pute']) assert.ok(P.isProfane(bad), bad);
  for (const ok of ['pros and cons', 'Qu’en culture', 'therapist', 'cocktail', 'Hitchcock', 'raton laveur', 'Mongolie', 'J’ai 1 000 000 d’or', 'Coupe-jarret', 'grape']) assert.ok(!P.isProfane(ok), ok);
});

test('chat : liens, e-mails, téléphones et réseaux masqués', () => {
  for (const t of ['va sur www.site.com', 'mail: toto@gmail.com', 'appelle moi 06 12 34 56 78', 'mon discord: abc#1234', 'https://evil.example/x']) {
    const c = P.censor(t);
    assert.ok(c.includes('★') && !/www|gmail|06 12|discord|https/.test(c), `${t} → ${c}`);
  }
  assert.equal(P.censor('Bien joué, à demain !'), 'Bien joué, à demain !');
});

test('filtrage serveur à la sortie : noms et descriptions déjà enregistrés', () => {
  const out = scrubUGC({ rows: [{ name: 'Royaume de Valombre', username: 'connard', score: 3 }], alliances: [{ tag: 'FUCK', description: 'bande de salopes' }] });
  assert.equal(out.rows[0].name, 'Royaume de Valombre');
  assert.equal(out.rows[0].username, '★★★');
  assert.equal(out.alliances[0].tag, '★★★');
  assert.ok(!out.alliances[0].description.includes('salope'));
  assert.equal(out.rows[0].score, 3);
});

test('disableChat : le serveur ne lit ni ne publie de messages', async () => {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}`, 'X-Chat-Disabled': '1' };
  const g = await fetch(`${base}/world/chat?channel=world`, { headers }).then((r) => r.json());
  assert.deepEqual(g.messages, []);
  const p = await fetch(`${base}/world/chat`, { method: 'POST', headers, body: JSON.stringify({ channel: 'world', text: 'bonjour' }) });
  assert.equal(p.status, 403);
});

test('aucun texte du jeu (français ou anglais) n’est pris pour une grossièreté', async () => {
  const EN = (await import('../public/js/i18n/en/index.js')).default;
  const flagged = Object.entries(EN).flat().filter((s) => P.isProfane(s));
  assert.deepEqual(flagged, []);
});
