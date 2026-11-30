/**
 * Tests des Événements du Royaume : contenu complet et cohérent, apparition,
 * décisions, réputation, conséquences différées, chaînes narratives, emblèmes.
 */
process.env.DB_PATH = ':memory:';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const { app } = await import('../server/app.js');
const { ensureReady } = await import('../server/seed.js');
const store = await import('../server/services/kingdomStore.js');
const K = await import('../public/shared/content/kingdomEvents.js');
const { UNITS, RELICS } = await import('../public/shared/gameData.js');
const { HERO_CLASSES, ARTEFACTS } = await import('../public/shared/content/heroes.js');
const { bonuses } = await import('../public/shared/rules.js');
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
const ready = (s) => { s.onboarding = { ...(s.onboarding || {}), done: true, step: 6 }; s.pendingRaid = null; s.nextEventAt = Date.now() + 1e9; s.nextWarbandAt = Date.now() + 1e9; for (const k of Object.keys(s.resources)) s.resources[k] = 1e6; };

before(async () => {
  await ensureReady();
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  for (const who of ['a', 'b']) {
    const r = await fetch(`${base}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: `ro${who}${Date.now() % 100000}`, password: 'secret123' }) });
    const d = await r.json();
    P[who] = { token: d.token, id: d.player.id };
    await call('GET', '/game/state', null, who);
  }
});
after(() => server.close());

function checkOutcomes(where, choices) {
  assert.ok(choices.length >= 1 && choices.length <= 4, `${where} : 1 à 4 choix`);
  for (const c of choices) {
    assert.ok(c.label && c.risk && c.reward, `${where} : libellé, risque et récompense visibles`);
    assert.ok(Math.abs(c.outcomes.reduce((s, o) => s + o.p, 0) - 1) < 1e-9, `${where} / ${c.label} : probabilités`);
    for (const o of c.outcomes) {
      const fx = o.fx;
      if (fx.hero) assert.ok(HERO_CLASSES[fx.hero.cls], `${where} : classe ${fx.hero.cls}`);
      if (fx.army) for (const u of Object.keys(fx.army)) assert.ok(UNITS[u], `${where} : unité ${u}`);
      if (fx.building) assert.ok(K.SPECIAL_BUILDINGS[fx.building], `${where} : bâtiment ${fx.building}`);
      if (fx.emblem) assert.ok(K.EMBLEMS[fx.emblem], `${where} : emblème ${fx.emblem}`);
      if (fx.cosmetic) assert.ok(K.COSMETICS[fx.cosmetic], `${where} : apparence ${fx.cosmetic}`);
      if (fx.relic) assert.ok(RELICS[fx.relic], `${where} : relique ${fx.relic}`);
      if (fx.artefact) assert.ok(ARTEFACTS[fx.artefact], `${where} : artefact ${fx.artefact}`);
      if (fx.later) assert.ok(Math.abs(fx.later.roll.reduce((s, x) => s + x.p, 0) - 1) < 1e-9, `${where} : conséquence cachée`);
    }
  }
}

test('contenu : 30 communs, 15 militaires, 15 politiques, 20 des Brumes, 10 chaînes de 3 chapitres', () => {
  const by = (c) => K.KINGDOM_EVENTS.filter((e) => e.cat === c).length;
  assert.ok(by('common') >= 30, `communs : ${by('common')}`);
  assert.ok(by('military') >= 15 && by('political') >= 15 && by('mist') >= 20);
  assert.equal(new Set(K.KINGDOM_EVENTS.map((e) => e.id)).size, K.KINGDOM_EVENTS.length);
  for (const e of K.KINGDOM_EVENTS) { assert.ok(K.RARITY[e.rarity], e.id); checkOutcomes(e.id, e.choices); }
  assert.ok(Object.keys(K.CHAINS).length >= 10);
  for (const [id, c] of Object.entries(K.CHAINS)) {
    assert.ok(c.chapters.length >= 3, id);
    c.chapters.forEach((ch, k) => {
      checkOutcomes(`${id}:${k}`, ch.choices);
      for (const cc of ch.choices) for (const o of cc.outcomes) {
        if (o.fx.next !== undefined) assert.ok(o.fx.next > k && o.fx.next < c.chapters.length, `${id}:${k} suite valide`);
        else assert.ok(o.fx.end, `${id}:${k} : chaque issue continue ou termine l’histoire`);
      }
    });
  }
  assert.ok(K.KINGDOM_EVENTS.some((e) => e.rarity === 'legendary'));
  assert.deepEqual(Object.values(K.RARITY).map((r) => r.weight), [70, 20, 9, 1]);
});

test('réputation : 5 rangs et bonus appliqués', () => {
  assert.equal(K.reputationTier(-80).name, 'Tyrannique');
  assert.equal(K.reputationTier(-30).name, 'Craint');
  assert.equal(K.reputationTier(0).name, 'Respecté');
  assert.equal(K.reputationTier(40).name, 'Admiré');
  assert.equal(K.reputationTier(90).name, 'Légendaire');
  const at = Date.parse('2026-12-15');
  const base = bonuses({ relics: [], buffs: [], bonuses: {}, research: {}, royal: { rep: 0, buildings: [] } }, at);
  const b = bonuses({ relics: [], buffs: [], bonuses: {}, research: {}, royal: { rep: 90, buildings: ['harvest_altar'] } }, at);
  assert.ok(Math.abs(b.food - base.food - 0.1) < 1e-9 && Math.abs(b.prod - base.prod - 0.1) < 1e-9 && Math.abs(b.gold - base.gold - 0.1) < 1e-9);
});

test('aucun événement pendant le tutoriel, puis un événement apparaît', async () => {
  let g = (await call('GET', '/game/state')).data.state;
  assert.equal(g.royal.pending.length, 0);
  await boost('a', (s) => { ready(s); s.royal.nextAt = Date.now() - 1000; });
  g = (await call('GET', '/game/state')).data.state;
  assert.equal(g.royal.pending.length, 1);
  const ev = g.royal.pending[0];
  assert.ok(ev.title && ev.text && ev.choices.length >= 1);
  assert.ok(ev.choices.every((c) => c.risk && c.reward && c.icons));
  assert.equal(JSON.stringify(ev).includes('"outcomes"'), false, 'les issues restent secrètes');
});

test('décision : effets, journal, conséquence cachée programmée puis survenue', async () => {
  await boost('a', (s) => { ready(s); s.royal.pending = [{ uid: 'x1', id: 'refugees_family', at: Date.now(), expires: Date.now() + 3600e3, lvl: 3 }]; });
  const r = await call('POST', '/game/royal/decide', { uid: 'x1', choice: 0 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.result.lines.some((l) => l.includes('🔮')));
  let s = await loadState(P.a.id);
  assert.equal(s.royal.later.length, 1);
  assert.equal(s.royal.rep, 3);
  assert.equal(s.royal.log[0].kind, 'decision');
  // On avance le temps : la conséquence survient.
  await boost('a', (st) => { st.royal.later[0].at = Date.now() - 1; });
  const g = (await call('GET', '/game/state')).data.state;
  assert.equal(g.royal.waiting, 0);
  assert.ok(g.royal.log.some((l) => l.kind === 'consequence'));
  s = await loadState(P.a.id);
  assert.equal(s.stats.royalConsequences, 1);
});

test('chaîne narrative : chapitre 1 → chapitre 2 programmé → arrivée', async () => {
  await boost('b', (s) => { ready(s); s.royal.chains.mist_child = { status: 'active', k: 0 }; s.royal.pending = [{ uid: 'c1', chain: 'mist_child', k: 0, at: Date.now(), expires: Date.now() + 3600e3, lvl: 3 }]; });
  const r = await call('POST', '/game/royal/decide', { uid: 'c1', choice: 0 }, 'b');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  let s = await loadState(P.b.id);
  assert.equal(s.royal.scheduled.length, 1);
  assert.equal(s.royal.scheduled[0].k, 1);
  await boost('b', (st) => { st.royal.scheduled[0].at = Date.now() - 1; });
  const g = (await call('GET', '/game/state', null, 'b')).data.state;
  const ch = g.royal.pending.find((p) => p.chainName);
  assert.ok(ch && ch.chapter === 2 && ch.chapters === 3);
  assert.equal(g.royal.chains.find((c) => c.id === 'mist_child').status, 'active');
});

test('fin de chaîne, bâtiment spécial, emblème et bannière', async () => {
  await boost('b', (s) => { ready(s); s.royal.pending = [{ uid: 'c3', chain: 'black_feather', k: 2, at: Date.now(), expires: Date.now() + 3600e3, lvl: 8 }]; s.royal.chains.black_feather = { status: 'active', k: 2 }; });
  const r = await call('POST', '/game/royal/decide', { uid: 'c3', choice: 1 }, 'b');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  let s = await loadState(P.b.id);
  assert.equal(s.royal.chains.black_feather.status, 'done');
  assert.ok(s.royal.emblems.includes('raven') && s.royal.cosmetics.includes('banner_shadow'));
  assert.equal(s.stats.chainsCompleted, 1);
  const e = await call('POST', '/game/royal/emblem', { id: 'raven' }, 'b');
  assert.equal(e.status, 200);
  const bad = await call('POST', '/game/royal/emblem', { id: 'unicorn' }, 'b');
  assert.equal(bad.status, 400);
  await boost('b', (st) => { st.royal.pending = [{ uid: 'o1', id: 'orphans', at: Date.now(), expires: Date.now() + 3600e3, lvl: 6 }]; });
  await call('POST', '/game/royal/decide', { uid: 'o1', choice: 0 }, 'b');
  s = await loadState(P.b.id);
  assert.ok(s.royal.buildings.includes('orphanage'));
});

test('événement avec combat : choix des troupes et rapport', async () => {
  await boost('a', (s) => { ready(s); s.army.paladin = 300; s.royal.pending = [{ uid: 'f1', id: 'giant_wolves', at: Date.now(), expires: Date.now() + 3600e3, lvl: 3 }]; });
  const r = await call('POST', '/game/royal/decide', { uid: 'f1', choice: 0, payload: { army: { paladin: 300 }, hero: true } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.result.battle);
  assert.equal(r.data.result.won, true);
});

test('décision expirée : consignée sans effet', async () => {
  await boost('a', (s) => { ready(s); s.royal.pending = [{ uid: 'e1', id: 'harvest', at: Date.now() - 2e8, expires: Date.now() - 1, lvl: 3 }]; s.royal.nextAt = Date.now() + 1e9; });
  const g = (await call('GET', '/game/state')).data.state;
  assert.equal(g.royal.pending.length, 0);
  assert.equal(g.royal.log[0].kind, 'expired');
});
