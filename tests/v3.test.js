/**
 * Tests de la v3 : économie à 6 ressources, recherche, héros (talents, objets,
 * forge, taverne), bandes errantes, secrets, citadelle, et multijoueur
 * (alliances, chat, dons, hôtel des ventes, territoires, titan, PvP).
 */
process.env.DB_PATH = ':memory:';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const { app } = await import('../server/app.js');
const { ensureReady } = await import('../server/seed.js');
const store = await import('../server/services/kingdomStore.js');
const { getWorld, idx } = await import('../server/services/worldgen.js');
const { getSecrets } = await import('../server/services/secrets.js');
const { GAME, UNIT_ORDER } = await import('../public/shared/gameData.js');
const { tx } = await import('../server/db.js');

const loadState = (id) => tx((db) => store.loadState(db, id));
const saveState = (id, s) => tx((db) => store.saveState(db, id, s));
let server, base;
const P = {};

async function call(method, path, body, who = 'a') {
  const res = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${P[who].token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}
async function boost(who, fn) {
  const s = await loadState(P[who].id);
  fn(s);
  await saveState(P[who].id, s);
}
const rich = (s, level = 60) => {
  s.level = level;
  for (const r of Object.keys(s.resources)) s.resources[r] = 5e6;
  Object.assign(s.buildings, { townhall: 25, barracks: 20, academy: 20, forge: 10, tavern: 10, magetower: 10, workshop: 10, wall: 10, houses: 10, crystalmine: 5, ironmine: 5 });
  s.villagers = 5000;
  s.pendingRaid = null; s.nextEventAt = Date.now() + 1e9; s.nextWarbandAt = Date.now() + 1e9;
};

before(async () => {
  await ensureReady();
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  for (const who of ['a', 'b']) {
    const r = await fetch(`${base}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: `v3${who}${Date.now() % 100000}`, password: 'secret123' }) });
    const d = await r.json();
    P[who] = { token: d.token, id: d.player.id };
  }
});
after(() => server.close());

test('nouvel état v3 : 6 ressources, héros complet, saison et événement mondial', async () => {
  const r = await call('GET', '/game/state');
  const g = r.data.state;
  assert.equal(Object.keys(g.resources).length, 6);
  assert.ok(g.hero.cls && g.hero.level >= 1 && g.hero.skills.length >= 1);
  assert.ok(g.season.name && g.worldEvent.name);
  assert.ok(g.chronicle.length >= 1);
});

test('bâtiments débloqués par l’Hôtel de ville, unités verrouillées par bâtiment et recherche', async () => {
  let r = await call('POST', '/game/build', { building: 'academy' });
  assert.equal(r.status, 400);
  await boost('a', (s) => rich(s));
  r = await call('POST', '/game/recruit', { unit: 'paladin', count: 1 });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Recherche/);
  r = await call('POST', '/game/recruit', { unit: 'mage', count: 50 });
  assert.equal(r.status, 200);
  r = await call('POST', '/game/recruit', { unit: 'catapult', count: 30 });
  assert.equal(r.status, 200);
  r = await call('POST', '/game/upgrade-unit', { unit: 'mage' });
  assert.equal(r.data.state.unitLevels.mage, 1);
});

test('recherche : lancement, prérequis, fin et déblocage du paladin', async () => {
  let r = await call('POST', '/game/research', { id: 'r_paladin' });
  assert.equal(r.status, 400);
  await boost('a', (s) => { s.research = { r_drill: 1, r_chainmail: 1, r_fletching: 1, r_stirrups: 1, r_tactics: 1, r_fortify: 1 }; });
  r = await call('POST', '/game/research', { id: 'r_paladin' });
  assert.equal(r.status, 200);
  assert.ok(r.data.state.researchQueue);
  await boost('a', (s) => { s.researchQueue.end = Date.now() - 1; });
  r = await call('GET', '/game/state');
  assert.equal(r.data.state.research.r_paladin, 1);
  r = await call('POST', '/game/recruit', { unit: 'paladin', count: 20 });
  assert.equal(r.status, 200);
});

test('héros : talents, forge, équipement, recyclage, apparence, classe, taverne', async () => {
  await boost('a', (s) => { s.hero.points = 10; s.hero.level = 60; });
  let r = await call('POST', '/game/hero/talent', { id: 't_discipline' });
  assert.equal(r.status, 400); // palier 1 : 4 points requis dans la branche
  for (let i = 0; i < 4; i++) r = await call('POST', '/game/hero/talent', { id: 't_command' });
  assert.equal(r.status, 200);
  r = await call('POST', '/game/hero/talent', { id: 't_discipline' });
  assert.equal(r.status, 200);
  r = await call('POST', '/game/hero/craft', { slot: 'weapon' });
  assert.equal(r.status, 200);
  const item = r.data.state.inventory.at(-1);
  assert.equal(item.slot, 'weapon');
  const atkBefore = r.data.state.hero.stats.atk;
  r = await call('POST', '/game/hero/equip', { item: item.id });
  assert.equal(r.status, 200);
  assert.ok(r.data.state.hero.stats.atk > atkBefore);
  r = await call('POST', '/game/hero/craft', { slot: 'amulet' });
  const junk = r.data.state.inventory.at(-1);
  r = await call('POST', '/game/hero/salvage', { item: junk.id });
  assert.ok(r.data.state.inventory.every((it) => it.id !== junk.id));
  r = await call('POST', '/game/hero/appearance', { look: { cape: '#1f3f8b', emblem: '🐉' } });
  assert.equal(r.data.state.hero.appearance.emblem, '🐉');
  r = await call('POST', '/game/hero/class', { cls: 'paladin' });
  assert.equal(r.data.state.hero.cls, 'paladin');
  assert.ok(r.data.state.hero.skills.some((k) => k.ability === 'heal'));
  r = await call('GET', '/game/state');
  const offer = r.data.state.tavern.offers[0];
  r = await call('POST', '/game/tavern/recruit', { key: offer.key });
  assert.equal(r.status, 200);
  const other = r.data.state.heroRoster[0];
  r = await call('POST', '/game/hero/switch', { id: other.id });
  assert.equal(r.data.state.hero.id, other.id);
  r = await call('POST', '/game/hero/switch', { id: r.data.state.heroRoster[0].id });
  assert.equal(r.data.state.hero.cls, 'paladin');
});

test('siège : les catapultes ouvrent une brèche dans le rempart ennemi', async () => {
  const s = await loadState(P.a.id);
  const w = getWorld(s.map.seed);
  const [i, p] = [...w.poi.entries()].find(([, x]) => x.t === 'enemy');
  s.map.explored[i] = 1;
  s.army = { ...s.army, knight: 3000, swordsman: 3000, archer: 3000, catapult: 200, mage: 100 };
  s.unitLevels = Object.fromEntries(UNIT_ORDER.map((u) => [u, 20]));
  await saveState(P.a.id, s);
  const r = await call('POST', '/game/map-action', { x: i % GAME.mapSize, y: Math.floor(i / GAME.mapSize), action: 'attack' });
  assert.equal(r.status, 200);
  const b = r.data.result.battle;
  assert.ok(b.siege && b.siege.breach > 0, 'brèche attendue');
  assert.equal(b.winner, 'attacker');
  void p;
});

test('bandes errantes : apparition, déplacement et interception', async () => {
  await boost('a', (s) => { s.nextWarbandAt = Date.now() - 1; s.warbands = []; });
  let r = await call('GET', '/game/state');
  const wb = r.data.state.map.warbands[0];
  assert.ok(wb, 'une bande doit apparaître');
  await boost('a', (s) => { const i = idx(s.warbands[0].x, s.warbands[0].y); s.map.explored[i] = 1; s.nextWarbandAt = Date.now() + 1e9; });
  r = await call('POST', '/game/warband', { id: wb.id });
  assert.equal(r.status, 200);
  assert.ok(r.data.result.battle.winner);
});

test('lieux secrets : invisibles sans recherche, découverte avec « Œil des brumes »', async () => {
  const s = await loadState(P.a.id);
  const [i] = [...getSecrets(s.map.seed).keys()];
  s.map.explored[i] = 1;
  await saveState(P.a.id, s);
  const x = i % GAME.mapSize, y = Math.floor(i / GAME.mapSize);
  let r = await call('POST', '/game/secret', { x, y });
  assert.equal(r.status, 400);
  await boost('a', (st) => { st.research.r_secrets = 1; });
  r = await call('GET', '/game/state');
  assert.ok(r.data.state.map.pois.some((p) => p.t === 'secret'));
  r = await call('POST', '/game/secret', { x, y });
  assert.equal(r.status, 200);
  assert.ok(r.data.result.message);
});

test('citadelle des brumes : verrouillée avant le niveau 80, combat en 3 phases ensuite', async () => {
  await boost('a', (s) => { s.level = 70; });
  let r = await call('POST', '/game/citadel', {});
  assert.equal(r.status, 400);
  await boost('a', (s) => { s.level = 85; s.army.griffin = 0; s.army.paladin = 2000; s.army.knight = 9000; s.army.mage = 3000; s.hero.woundedUntil = 0; });
  r = await call('POST', '/game/citadel', {});
  assert.equal(r.status, 200);
  assert.ok(r.data.result.battle.gauntlet.length >= 1);
  r = await call('POST', '/game/citadel', {});
  assert.equal(r.status, 400); // une fois par semaine
});

test('alliance : fondation, adhésion, chat, don, diplomatie', async () => {
  await boost('b', (s) => rich(s, 40));
  let r = await call('POST', '/world/alliance/create', { name: 'Ordre du Test', tag: 'TEST', description: 'Alliance de test' });
  assert.equal(r.status, 200);
  assert.equal(r.data.state.alliance.tag, 'TEST');
  const list = (await call('GET', '/world/alliances')).data.alliances;
  const mine = list.find((a) => a.tag === 'TEST');
  r = await call('POST', '/world/alliance/join', { id: mine.id }, 'b');
  assert.equal(r.status, 200);
  assert.equal(r.data.state.alliance.tag, 'TEST');
  r = await call('POST', '/world/chat', { channel: 'alliance', text: 'Salut les alliés !' }, 'b');
  assert.equal(r.status, 200);
  r = await call('GET', '/world/chat?channel=alliance');
  assert.ok(r.data.messages.some((m) => m.text === 'Salut les alliés !'));
  r = await call('POST', '/world/chat', { channel: 'world', text: 'Bonjour Ardenval' });
  assert.equal(r.status, 200);
  const before = (await loadState(P.b.id)).resources.iron;
  r = await call('POST', '/world/alliance/donate', { playerId: P.b.id, res: 'iron', qty: 1000 });
  assert.equal(r.status, 200);
  r = await call('GET', '/game/state', null, 'b');
  assert.equal(r.data.state.resources.iron, Math.floor(before + 900));
  r = await call('GET', '/world/alliance');
  assert.equal(r.data.alliance.members.length, 2);
  // Une autre alliance pour la diplomatie
  r = await call('POST', '/world/alliance/leave', {}, 'b');
  r = await call('POST', '/world/alliance/create', { name: 'Clan Rival', tag: 'RIV' }, 'b');
  assert.equal(r.status, 200);
  const riv = (await call('GET', '/world/alliances')).data.alliances.find((a) => a.tag === 'RIV');
  r = await call('POST', '/world/alliance/diplomacy', { allianceId: riv.id, status: 'war' });
  assert.equal(r.status, 200);
  r = await call('GET', '/world/alliance');
  assert.equal(r.data.alliance.relations[0].status, 'war');
});

test('hôtel des ventes : mise en vente, achat, paiement différé du vendeur', async () => {
  let r = await call('POST', '/world/auction/list', { kind: 'res', res: 'crystal', qty: 100, price: 5000 }, 'b');
  assert.equal(r.status, 200);
  const lot = (await call('GET', '/world/auctions')).data.auctions.find((a) => a.res === 'crystal' && !a.mine);
  const goldB = (await loadState(P.b.id)).resources.gold;
  r = await call('POST', '/world/auction/buy', { id: lot.id });
  assert.equal(r.status, 200);
  r = await call('GET', '/game/state', null, 'b');
  assert.ok(Math.abs(r.data.state.resources.gold - Math.floor(goldB + 4750)) <= 5, "or du vendeur (± production pendant le test)");
});

test('conquête : territoire, titan et attaque d’un autre joueur en guerre', async () => {
  let r = await call('GET', '/world/overview');
  assert.equal(r.status, 200);
  assert.equal(r.data.result.territories.length, 24);
  assert.ok(r.data.result.titan.maxHp > 0);
  r = await call('POST', '/world/territory/attack', { id: 'p01' });
  assert.equal(r.status, 200);
  assert.ok(r.data.result.battle.winner);
  r = await call('POST', '/world/titan/attack', {});
  assert.equal(r.status, 200);
  assert.ok(r.data.result.damage >= 0);
  r = await call('POST', '/world/titan/attack', {});
  assert.equal(r.status, 400); // délai de récupération
  await boost('b', (s) => { s.pvp.shieldUntil = 0; s.army.swordsman = 50; });
  r = await call('POST', '/world/pvp/attack', { targetId: P.b.id });
  assert.equal(r.status, 200);
  assert.equal(r.data.result.battle.winner, 'attacker');
  r = await call('GET', '/game/state', null, 'b');
  assert.ok(r.data.state.pvp.shieldFor > 0);
  r = await call('POST', '/world/pvp/attack', { targetId: P.b.id });
  assert.equal(r.status, 400); // bouclier
});

test('migration v2 → v3 : héros conservé et niveau repris', async () => {
  const { migrate } = await import('../server/services/engine.js');
  const s = await loadState(P.a.id);
  const v2 = JSON.parse(JSON.stringify(s));
  v2.version = 2; v2.level = 12;
  v2.hero = { name: 'Ser Ancien', woundedUntil: 0 };
  delete v2.research; delete v2.inventory; delete v2.resources.iron; delete v2.resources.crystal; delete v2.army.mage;
  migrate(v2, P.a.id, Date.now());
  assert.equal(v2.version, 3);
  assert.equal(v2.hero.name, 'Ser Ancien');
  assert.equal(v2.hero.level, 12);
  assert.equal(v2.resources.iron, 0);
  assert.equal(v2.army.mage, 0);
});
