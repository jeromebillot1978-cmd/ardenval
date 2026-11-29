/**
 * Tests automatiques de l'API et des règles du jeu.
 * Lancement : npm test   (base SQLite en mémoire, aucun fichier créé)
 * Avec DATABASE_URL défini, les mêmes tests tournent sur PostgreSQL.
 */
process.env.DB_PATH = ':memory:';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const { app } = await import('../server/app.js');
const { ensureReady } = await import('../server/seed.js');
const store = await import('../server/services/kingdomStore.js');
const Cb = await import('../server/services/combat.js');
const { getWorld, idx, xy } = await import('../server/services/worldgen.js');
const engine = await import('../server/services/engine.js');
const events = await import('../server/services/events.js');
const { QUESTIONS } = await import('../server/data/questions.js');
const { RANDOM_EVENTS, GAME } = await import('../public/shared/gameData.js');
const { tx } = await import('../server/db.js');
const repo = await import('../server/repo.js');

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
/** Donne au joueur de quoi tout tester. */
async function boost(fn) {
  const s = await loadState(playerId);
  fn(s);
  await saveState(playerId, s);
}
/** Trouve une case du monde du joueur d'un type donné et la rend visible. */
async function findPoi(type, filter = () => true) {
  const s = await loadState(playerId);
  const w = getWorld(s.map.seed);
  const entry = [...w.poi.entries()].find(([, p]) => p.t === type && filter(p));
  assert.ok(entry, `aucun lieu ${type}`);
  const [i, p] = entry;
  s.map.explored[i] = 1;
  await saveState(playerId, s);
  const [x, y] = xy(i);
  return { x, y, p, i };
}

before(async () => {
  await ensureReady();
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

test('compte invité et état initial (monde 41×41, niveau 1)', async () => {
  const r = await call('POST', '/auth/guest', {}, null);
  assert.equal(r.status, 200);
  token = r.data.token;
  playerId = r.data.player.id;
  const s = await call('GET', '/game/state');
  assert.equal(s.data.state.level, 1);
  assert.equal(s.data.state.map.terrain.length, GAME.mapSize * GAME.mapSize);
  assert.ok(s.data.state.map.terrain.includes('.'), 'brouillard présent');
  assert.equal(s.data.state.quests.daily.length, 3);
  assert.equal(s.data.state.quests.side.length, 10);
});

test('construction, fin de chantier, XP et quête principale', async () => {
  let r = await call('POST', '/game/build', { building: 'sawmill' });
  assert.equal(r.status, 200);
  await boost((s) => { s.queue[0].end = Date.now() - 1000; });
  r = await call('GET', '/game/state');
  assert.equal(r.data.state.buildings.sawmill, 2);
  assert.ok(r.data.state.xp > 0);
  assert.equal(r.data.state.quests.main.done, true);
  r = await call('POST', '/game/claim', { kind: 'main', id: 'm1' });
  assert.equal(r.status, 200);
  assert.equal(r.data.state.quests.main.id, 'm2');
});

test('l’Hôtel de ville est limité par le niveau du royaume', async () => {
  await boost((s) => { s.buildings.townhall = 2; s.resources = { wood: 1e7, stone: 1e7, food: 1e7, gold: 1e7 }; s.level = 1; s.queue = []; });
  const r = await call('POST', '/game/build', { building: 'townhall' });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /renommée/);
});

test('recrutement, forge, héros', async () => {
  await boost((s) => { s.level = 15; Object.assign(s.buildings, { townhall: 6, barracks: 6, market: 3 }); s.villagers = 200; s.resources.iron = 5000; });
  let r = await call('POST', '/game/recruit', { unit: 'knight', count: 20 });
  assert.equal(r.status, 200);
  r = await call('POST', '/game/recruit', { unit: 'archer', count: 40 });
  r = await call('POST', '/game/upgrade-unit', { unit: 'knight' });
  assert.equal(r.data.state.unitLevels.knight, 1);
  r = await call('POST', '/game/hero/rename', { name: 'Dame Isolde' });
  assert.equal(r.data.state.hero.name, 'Dame Isolde');
  assert.ok(r.data.state.hero.stats.atk > 0);
});

test('marché dynamique : la vente fait baisser le cours', async () => {
  let r = await call('GET', '/game/market');
  const before = r.data.result.wood.price;
  r = await call('POST', '/game/market', { res: 'wood', side: 'sell', qty: 20000 });
  assert.equal(r.status, 200);
  assert.ok(r.data.result.gold > 0);
  assert.ok(r.data.result.market.wood.price < before);
  r = await call('POST', '/game/market', { res: 'stone', side: 'buy', qty: 500 });
  assert.equal(r.status, 200);
});

test('carte : exploration et attaque d’un camp avec le héros', async () => {
  const s = await loadState(playerId);
  const N = GAME.mapSize;
  let target = null;
  for (let i = 0; i < N * N && !target; i++) {
    const [x, y] = xy(i);
    if (!s.map.explored[i] && engine.isFrontier(s.map, x, y)) target = { x, y };
  }
  let r = await call('POST', '/game/explore', target);
  assert.equal(r.status, 200);
  r = await call('POST', '/game/explore', { x: 0, y: 0 });
  assert.equal(r.status, 400);
  const camp = await findPoi('camp', (p) => p.lvl <= 8);
  r = await call('POST', '/game/map-action', { x: camp.x, y: camp.y, action: 'attack', payload: { hero: true } });
  assert.equal(r.status, 200);
  assert.equal(r.data.result.battle.winner, 'attacker');
  assert.ok(r.data.state.stats.campsDestroyed >= 1);
});

test('énigme : bonne réponse récompensée, une seule tentative', async () => {
  const rid = await findPoi('riddle');
  let r = await call('POST', '/game/map-action', { x: rid.x, y: rid.y, action: 'riddle-open' });
  assert.equal(r.status, 200);
  const quiz = r.data.result.quiz;
  assert.equal(quiz.choices.length, 4);
  assert.equal(quiz.answer, undefined, 'la réponse ne doit pas être envoyée');
  // Question fixe ou générée à la volée : la bonne réponse est lue côté serveur.
  const ts = (await loadState(playerId)).map.tiles[rid.i];
  const good = ts.quiz.gen ? ts.quiz.gen.a : QUESTIONS.find((q) => q.id === quiz.id).a;
  r = await call('POST', '/game/map-action', { x: rid.x, y: rid.y, action: 'riddle-answer', payload: { answer: good } });
  assert.equal(r.data.result.answer.correct, true);
  r = await call('POST', '/game/map-action', { x: rid.x, y: rid.y, action: 'riddle-answer', payload: { answer: good } });
  assert.equal(r.status, 400);
});

test('mine, donjon, royaume allié et caravane', async () => {
  await boost((s) => { s.level = 40; s.army = { peasant: 0, archer: 400, swordsman: 400, knight: 400 }; s.unitLevels = { peasant: 10, archer: 15, swordsman: 15, knight: 15 }; });
  const mine = await findPoi('mine', (p) => p.lvl <= 30);
  let r = await call('POST', '/game/map-action', { x: mine.x, y: mine.y, action: 'attack' });
  assert.equal(r.data.result.battle.winner, 'attacker');
  assert.ok(r.data.state.income[mine.p.res] > 0);
  const dun = await findPoi('dungeon');
  r = await call('POST', '/game/map-action', { x: dun.x, y: dun.y, action: 'attack' });
  assert.equal(r.status, 200);
  assert.ok(r.data.result.battle.gauntlet.length >= 1);
  const ally = await findPoi('ally');
  r = await call('POST', '/game/map-action', { x: ally.x, y: ally.y, action: 'embassy' });
  assert.equal(r.status, 200);
  r = await call('POST', '/game/map-action', { x: ally.x, y: ally.y, action: 'route' });
  assert.equal(r.status, 200);
  const give = ally.p.spec === 'wood' ? 'stone' : 'wood';
  r = await call('POST', '/game/map-action', { x: ally.x, y: ally.y, action: 'caravan', payload: { give, qty: 500 } });
  assert.equal(r.status, 200);
  assert.equal(r.data.state.caravans.length, 1);
});

test('boss : une grande armée l’emporte et gagne une relique', async () => {
  await boost((s) => { s.army = { peasant: 0, archer: 900, swordsman: 900, knight: 900 }; s.unitLevels = { peasant: 20, archer: 20, swordsman: 20, knight: 20 }; s.level = 50; s.hero.woundedUntil = 0; });
  const boss = await findPoi('boss', (p) => p.lvl <= 30);
  const r = await call('POST', '/game/map-action', { x: boss.x, y: boss.y, action: 'attack' });
  assert.equal(r.data.result.battle.winner, 'attacker');
  assert.ok(r.data.state.relics.length >= 1);
  assert.equal(r.data.state.stats.bossesKilled, 1);
});

test('mode action : session unique, durée minimale, récompense', async () => {
  await boost((s) => { s.hero.woundedUntil = 0; });
  const dun = await findPoi('enemy');
  let r = await call('POST', '/game/map-action', { x: dun.x, y: dun.y, action: 'action-start' });
  assert.equal(r.status, 200);
  const run = r.data.result.run;
  assert.ok(run.id && run.roster.length && run.hero.level);
  // Trop rapide : refusé
  r = await call('POST', '/game/map-action', { x: dun.x, y: dun.y, action: 'action-end', payload: { runId: run.id, won: true } });
  assert.equal(r.status, 400);
  // Nouvelle session, ancienne invalide ; on simule une partie de 60 s
  r = await call('POST', '/game/map-action', { x: dun.x, y: dun.y, action: 'action-start' });
  const run2 = r.data.result.run;
  await boost((s) => { s.map.tiles[dun.i].run.at -= 60000; });
  r = await call('POST', '/game/map-action', { x: dun.x, y: dun.y, action: 'action-end', payload: { runId: run2.id, won: true, kills: 12, gold: 999999 } });
  assert.equal(r.status, 200);
  assert.equal(r.data.result.won, true);
  assert.ok(r.data.state.stats.castlesConquered >= 1);
  r = await call('POST', '/game/map-action', { x: dun.x, y: dun.y, action: 'action-end', payload: { runId: run2.id, won: true } });
  assert.equal(r.status, 400, 'pas de double validation');
});

test('les 25 événements aléatoires s’exécutent sans erreur', async () => {
  assert.equal(RANDOM_EVENTS.length, 25);
  const s = await loadState(playerId);
  s.createdAt = Date.now() - 3600e3;
  const ctx = { notes: [], reports: [], notify(t, a) { this.notes.push(a); }, report(k, t) { this.reports.push(t); } };
  const now = Date.now();
  for (let k = 0; k < 300; k++) { s.pendingRaid = null; s.merchantOffer = null; events.triggerRandomEvent(s, now, ctx); }
  s.pendingRaid = { at: now - 1, army: { brigand: 5 }, power: 20 };
  events.resolveRaid(s, now, ctx);
  assert.ok(ctx.notes.length >= 300);
  assert.ok(Object.values(s.resources).every(Number.isFinite));
});

test('migration d’une sauvegarde version 1', async () => {
  const old = { name: 'Vieux royaume', createdAt: 0, lastUpdate: Date.now(), resources: { wood: 1, stone: 1, food: 1, gold: 1 },
    buildings: { townhall: 3, sawmill: 3, quarry: 2, farm: 3, barracks: 2, market: 1, wall: 1 }, queue: [], villagers: 10, villagerAcc: 0,
    army: { peasant: 5, archer: 2, swordsman: 0, knight: 0 }, unitLevels: { peasant: 0, archer: 0, swordsman: 0, knight: 0 },
    bonuses: { prod: 0, gold: 0, pop: 0 }, map: { seed: 7, tiles: [], explored: [] }, stats: { battlesWon: 2 }, daily: null,
    mainQuestIndex: 9, achievements: ['a_win1'], nextEventAt: Date.now() + 1e6, tutorialDone: true };
  const ctx = { notes: [], reports: [], notify() {}, report() {} };
  engine.update(old, Date.now(), ctx, 1);
  assert.equal(old.version, GAME.version);
  assert.ok(old.level >= 1);
  assert.equal(old.buildings.townhall, 3);
  assert.equal(old.map.explored.length, GAME.mapSize * GAME.mapSize);
});

test('combat : triangle tactique (cavaliers > archers)', () => {
  const st = { level: 1, unitLevels: {}, relics: [], buffs: [], bonuses: {} };
  let wins = 0;
  for (let k = 0; k < 20; k++) {
    const r = Cb.simulateBattle(Cb.playerSide({ knight: 20 }, st), Cb.playerSide({ archer: 45 }, st));
    if (r.winner === 'attacker') wins++;
  }
  assert.ok(wins >= 15);
});

test('compte demo, classement, suivi en direct', async () => {
  const login = await call('POST', '/auth/login', { username: 'demo', password: 'demo123' }, null);
  assert.equal(login.status, 200);
  const lb = await call('GET', '/leaderboard');
  assert.ok(lb.data.rows.length >= 13);
  const poll = await call('GET', '/poll?after=1');
  assert.ok(poll.data.lastId > 0 && Array.isArray(poll.data.notifications));
  assert.ok((await tx((db) => repo.countKingdoms(db))) >= 14);
});
