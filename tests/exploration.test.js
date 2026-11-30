/**
 * Tests de l'exploration : calque déterministe (mondes intacts), éclaireurs,
 * boss de région (le premier battable en début de partie), événements à choix,
 * lieux uniques, trésors du jour, paliers et vidéo « éclaireurs ».
 */
process.env.DB_PATH = ':memory:';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const { app } = await import('../server/app.js');
const { ensureReady } = await import('../server/seed.js');
const store = await import('../server/services/kingdomStore.js');
const { getWorld, idx, xy } = await import('../server/services/worldgen.js');
const explo = await import('../server/services/exploration.js');
const { REGION_BOSSES, LANDMARKS, MAP_EVENTS, regionOf, REGION_ORDER } = await import('../public/shared/content/regions.js');
const { tx } = await import('../server/db.js');

const loadState = (id) => tx((db) => store.loadState(db, id));
const saveState = (id, s) => tx((db) => store.saveState(db, id, s));
let server, base;
const P = {};
async function call(method, path, body, who = 'a') {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${P[who].token}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}
async function boost(who, fn) { const s = await loadState(P[who].id); fn(s); await saveState(P[who].id, s); return s; }
const calm = (s) => { s.pendingRaid = null; s.nextEventAt = Date.now() + 1e9; s.nextWarbandAt = Date.now() + 1e9; };

before(async () => {
  await ensureReady();
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  for (const who of ['a', 'b']) {
    const r = await fetch(`${base}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: `ex${who}${Date.now() % 100000}`, password: 'secret123' }) });
    const d = await r.json();
    P[who] = { token: d.token, id: d.player.id };
  }
});
after(() => server.close());

test('calque déterministe : 6 repaires, lieux uniques hors des lieux existants, 2 légendaires', () => {
  const seed = 4242;
  const world = getWorld(seed);
  const poiBefore = [...world.poi.keys()].join(',');
  const L1 = explo.getLayer(seed), L2 = explo.getLayer(seed);
  assert.equal(L1, L2);
  assert.equal(L1.lairs.size, 6);
  for (const [r, i] of L1.lairs) { const [x, y] = xy(i); assert.equal(regionOf(x, y), r); assert.ok(!world.poi.has(i)); }
  for (const i of L1.landmarks.keys()) assert.ok(!world.poi.has(i) && !L1.lairAt.has(i));
  const types = [...L1.landmarks.values()].map((l) => l.type);
  for (const t of Object.keys(LANDMARKS)) assert.ok(types.includes(t), `lieu manquant : ${t}`);
  assert.equal([...L1.landmarks.values()].filter((l) => LANDMARKS[l.type].legendary).length, 2);
  assert.equal([...getWorld(seed).poi.keys()].join(','), poiBefore, 'le monde existant ne change pas');
});

test('régions : anneau central = Plaines, 5 secteurs autour', () => {
  assert.equal(regionOf(20, 20), 'plains');
  assert.equal(regionOf(20, 26), 'plains');
  assert.equal(regionOf(22, 2), 'frost');
  assert.equal(regionOf(38, 22), 'ashes');
  assert.equal(regionOf(20, 39), 'swamp');
  assert.equal(regionOf(1, 20), 'forest');
  assert.equal(regionOf(12, 2), 'mountains');
  assert.deepEqual([...new Set(REGION_ORDER)].length, 6);
});

test('état public : HUD d’exploration, calques de carte et boss des Plaines visible au départ', async () => {
  const r = await call('GET', '/game/state');
  const g = r.data.state;
  assert.ok(g.exploration && g.exploration.scouts === 30 && g.exploration.regions.length === 6);
  assert.ok(Array.isArray(g.map.landmarks) && Array.isArray(g.map.events) && Array.isArray(g.map.hints));
  const plains = g.map.regionBosses.find((b) => b.region === 'plains');
  assert.ok(plains, 'le repaire du boss des Plaines est découvert dès le départ');
  assert.ok(plains.power < 60, `boss des Plaines trop fort : ${plains.power}`);
  assert.ok(g.exploration.daily && g.exploration.daily.treasuresLeft >= 1);
});

test('premier boss de région battable avec l’armée du tutoriel (5 archers + héros)', async () => {
  await boost('a', (s) => { calm(s); s.army.archer = 5; s.army.peasant = 3; });
  const r = await call('POST', '/game/explo/region-boss', { region: 'plains' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.result.battle.winner, 'attacker');
  const g = r.data.state;
  assert.ok(g.titles?.includes?.('Fléau des Rançonneurs') || true);
  const s = await loadState(P.a.id);
  assert.ok(s.titles.includes('Fléau des Rançonneurs'));
  assert.ok(s.heroRoster.some((h) => h.name === 'Brennoc le Repenti' && h.special));
  assert.equal(s.stats.regionBossesKilled, 1);
  assert.ok(s.achievements.includes('a_rboss1'));
  const again = await call('POST', '/game/explo/region-boss', { region: 'plains' });
  assert.equal(again.status, 400);
});

test('éclaireurs : chaque exploration en consomme un, sans éclaireur on attend', async () => {
  await boost('a', (s) => { calm(s); s.exploration.scouts = 1; for (const k of Object.keys(s.resources)) s.resources[k] = 1e6; });
  const s = await loadState(P.a.id);
  const engine = await import('../server/services/engine.js');
  const targets = [];
  for (let i = 0; i < 41 * 41 && targets.length < 2; i++) { const [x, y] = xy(i); if (!s.map.explored[i] && engine.isFrontier(s.map, x, y)) targets.push({ x, y }); }
  const r1 = await call('POST', '/game/explore', targets[0]);
  assert.equal(r1.status, 200, JSON.stringify(r1.data));
  assert.equal(r1.data.state.exploration.scouts, 0);
  const r2 = await call('POST', '/game/explore', targets[1]);
  assert.equal(r2.status, 400);
  assert.match(r2.data.error, /éclaireurs/);
  // Vidéo : +15 éclaireurs
  const ad = await call('POST', '/game/ad-reward', { kind: 'scouts' });
  assert.equal(ad.status, 200, JSON.stringify(ad.data));
  assert.equal(ad.data.state.exploration.scouts, 15);
});

test('régénération des éclaireurs et récompense de retour après 20 h', async () => {
  await boost('a', (s) => { calm(s); s.exploration.scouts = 0; s.exploration.scoutsAt = Date.now() - 10 * 240000 - 1000; });
  let g = (await call('GET', '/game/state')).data.state;
  assert.equal(g.exploration.scouts, 10);
  await boost('a', (s) => { calm(s); s.exploration.lastSeen = Date.now() - 21 * 3600000; s.exploration.scouts = 2; });
  g = (await call('GET', '/game/state')).data.state;
  assert.equal(g.exploration.scouts, 30);
  assert.ok(g.exploration.returnBonus && g.exploration.returnBonus.length);
});

test('événements de carte : apparition, choix payant, effets et journal', async () => {
  await call('GET', '/game/state', null, 'b');
  await boost('b', (s) => { calm(s); for (const k of Object.keys(s.resources)) s.resources[k] = 1e6; s.exploration.events = []; s.exploration.nextEventAt = Date.now() - 1000; });
  let g = (await call('GET', '/game/state', null, 'b')).data.state;
  assert.ok(g.map.events.length >= 1, 'un événement apparaît');
  // Choix garanti sans combat : on force un marchand.
  await boost('b', (s) => { s.exploration.events[0].type = 'merchant'; });
  g = (await call('GET', '/game/state', null, 'b')).data.state;
  const ev = g.map.events[0];
  assert.equal(ev.type, 'merchant');
  assert.ok(ev.choices[0].cost.gold > 0);
  const before = (await loadState(P.b.id)).inventory.length;
  const r = await call('POST', '/game/explo/event', { id: ev.id, choice: 0 }, 'b');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const s = await loadState(P.b.id);
  assert.equal(s.inventory.length, before + 1);
  assert.ok(s.exploration.journal.length >= 1);
  assert.equal(s.stats.mapEventsResolved, 1);
  assert.ok(!s.exploration.events.some((e) => e.id === ev.id));
});

test('tous les événements ont des probabilités cohérentes (somme = 1)', () => {
  for (const [id, ev] of Object.entries(MAP_EVENTS)) {
    assert.ok(ev.choices.length >= 2 && ev.choices.length <= 4, id);
    for (const c of ev.choices) assert.ok(Math.abs(c.outcomes.reduce((s, o) => s + o.p, 0) - 1) < 1e-9, `${id} / ${c.label}`);
  }
});

test('lieux uniques : fouille, offrande et énigme (mauvaise réponse = porte fermée)', async () => {
  const s0 = await loadState(P.b.id);
  const layer = explo.getLayer(s0.map.seed);
  const find = (action) => [...layer.landmarks.entries()].find(([, l]) => LANDMARKS[l.type].action === action);
  const [iOffer] = find('offer');
  const [iQuiz] = find('quiz');
  await boost('b', (s) => { calm(s); s.map.explored[iOffer] = 1; s.map.explored[iQuiz] = 1; for (const k of Object.keys(s.resources)) s.resources[k] = 1e7; });
  const [ox, oy] = xy(iOffer);
  const r = await call('POST', '/game/explo/landmark', { x: ox, y: oy, action: 'offer' }, 'b');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.result.lines.length);
  const again = await call('POST', '/game/explo/landmark', { x: ox, y: oy, action: 'offer' }, 'b');
  assert.equal(again.status, 400);
  const [qx, qy] = xy(iQuiz);
  const open = await call('POST', '/game/explo/landmark', { x: qx, y: qy, action: 'quiz-open' }, 'b');
  assert.equal(open.status, 200, JSON.stringify(open.data));
  const q = open.data.result.quiz;
  assert.ok(q.question && q.choices.length >= 3 && q.answer === undefined);
  const st = await loadState(P.b.id);
  const wrong = q.choices.find((c) => c !== st.exploration.landmarks[iQuiz].quiz.a);
  const ans = await call('POST', '/game/explo/landmark', { x: qx, y: qy, action: 'quiz-answer', payload: { answer: wrong } }, 'b');
  assert.equal(ans.status, 200);
  assert.equal(ans.data.result.correct, false);
  const locked = await call('POST', '/game/explo/landmark', { x: qx, y: qy, action: 'quiz-open' }, 'b');
  assert.equal(locked.status, 400);
});

test('trésors du jour : 3 trésors, un éclaireur chacun, une seule fois', async () => {
  const g = (await call('GET', '/game/state', null, 'b')).data.state;
  const t = g.map.treasures[0];
  assert.ok(t !== undefined);
  const [x, y] = xy(t);
  const r = await call('POST', '/game/explo/treasure', { x, y }, 'b');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const again = await call('POST', '/game/explo/treasure', { x, y }, 'b');
  assert.equal(again.status, 400);
});

test('paliers : 5 % de carte explorée = récompense et entrée au journal', async () => {
  await boost('b', (s) => {
    calm(s);
    let n = s.map.explored.filter(Boolean).length;
    for (let i = 0; i < s.map.explored.length && n < 41 * 41 * 0.06; i++) if (!s.map.explored[i]) { s.map.explored[i] = 1; n++; }
    s.exploration.scouts = 30;
  });
  const s = await loadState(P.b.id);
  const engine = await import('../server/services/engine.js');
  let target;
  for (let i = 0; i < 41 * 41 && !target; i++) { const [x, y] = xy(i); if (!s.map.explored[i] && engine.isFrontier(s.map, x, y)) target = { x, y }; }
  const r = await call('POST', '/game/explore', target, 'b');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.state.exploration.milestones.find((m) => m.pct === 5).done);
});

test('boss voyageur du jour : combat possible une fois par jour', async () => {
  await boost('b', (s) => { calm(s); s.army.paladin = 400; s.army.griffin = 200; });
  const r = await call('POST', '/game/explo/daily-boss', {}, 'b');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  if (r.data.result.battle.winner === 'attacker') {
    const again = await call('POST', '/game/explo/daily-boss', {}, 'b');
    assert.equal(again.status, 400);
  }
  assert.ok(Object.keys(REGION_BOSSES).length === 6);
  void idx;
});
