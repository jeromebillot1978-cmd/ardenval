/**
 * ============================================================================
 *  Exploration : régions, lieux uniques, événements de carte, boss de région,
 *  boss voyageur du jour, trésors quotidiens, éclaireurs, journal et paliers
 * ============================================================================
 *  - Calque généré à part (graine dérivée) : les mondes existants ne changent pas.
 *  - Tout l'état vit dans `state.exploration` (sauvegarde JSON du royaume).
 *  - Les réponses et tirages restent côté serveur.
 * ============================================================================
 */
import { GAME, ENEMIES, BOSSES, RELICS, RESOURCES, HERO } from '../../public/shared/gameData.js';
import {
  REGIONS, REGION_ORDER, regionOf, REGION_BOSSES, REGION_BOSS_RESPAWN_HOURS, LANDMARKS, REGION_LANDMARKS,
  MAP_EVENTS, EXPLORE_MILESTONES, SCOUTS,
} from '../../public/shared/content/regions.js';
import { ARTEFACTS, HERO_CLASSES } from '../../public/shared/content/heroes.js';
import { tileLevel, distanceFromCastle, stackPower, enemyPower } from '../../public/shared/rules.js';
import { mulberry32 } from '../utils/rng.js';
import { GameError, assert } from '../utils/errors.js';
import { getWorld, idx, xy, inBounds, makeBoss, enemyTargetPower } from './worldgen.js';
import { getSecrets } from './secrets.js';
import { enemySide, bossSide, simulateBattle, playerSide, applyLosses } from './combat.js';
import { bump, grant, rewardText, addXp, chronicle } from './quests.js';
import { rollItem, makeArtefact, giveItem, newHero, addHeroXp } from './heroes.js';
import { generateQuestion } from './questgen.js';
import * as engine from './engine.js';

const N = GAME.mapSize;
const DAY = 86400000;
const dayOf = (now) => Math.floor(now / DAY);
const scale = (lvl) => Math.pow(1.13, Math.max(0, lvl - 1));
/** Unité de ressource d'un effet (« 1 » = ~ butin d'un petit camp). */
const resUnit = (lvl) => Math.round(60 * scale(lvl));
const crystalUnit = (lvl) => Math.max(3, Math.round(lvl * 0.8));
const xpUnit = (lvl) => 10 + lvl * 6;
const JOURNAL_MAX = 120;

/* -------------------------------------------------------------------------- */
/*  Calque déterministe : lieux uniques et repaires des boss de région          */
/* -------------------------------------------------------------------------- */
const layerCache = new Map();

export function getLayer(seed) {
  if (layerCache.has(seed)) return layerCache.get(seed);
  const world = getWorld(seed);
  const secrets = getSecrets(seed);
  const rand = mulberry32((seed ^ 0x1a9d3a7) >>> 0);
  const taken = new Set();
  const free = (i) => !world.poi.has(i) && !secrets.has(i) && !taken.has(i);
  const spaced = (i, gap = 2) => {
    const [x, y] = xy(i);
    for (const t of taken) { const [tx, ty] = xy(t); if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) < gap) return false; }
    return true;
  };
  // Cases candidates par région et distance.
  const byRegion = {};
  for (let i = 0; i < N * N; i++) {
    const [x, y] = xy(i);
    const d = distanceFromCastle(x, y);
    if (d < 2) continue;
    const r = regionOf(x, y, N);
    (byRegion[r] ||= []).push({ i, d });
  }
  const place = (region, dMin, dMax, gap = 2) => {
    const c = (byRegion[region] || []).filter((t) => t.d >= dMin && t.d <= dMax && free(t.i));
    for (let k = 0; k < 40 && c.length; k++) {
      const t = c.splice(Math.floor(rand() * c.length), 1)[0];
      if (spaced(t.i, gap)) { taken.add(t.i); return t.i; }
    }
    const t = c[0]; // repli : sans espacement
    if (t) { taken.add(t.i); return t.i; }
    return null;
  };

  const lairs = new Map(); // région → case
  const lairAt = new Map(); // case → région
  for (const r of REGION_ORDER) {
    const rb = REGION_BOSSES[r];
    const i = place(r, Math.max(2, rb.dist - 1), r === 'plains' ? rb.dist : rb.dist + 1, 3); // Plaines : visible dès le départ (rayon 3)
    if (i !== null) { lairs.set(r, i); lairAt.set(i, r); }
  }
  const landmarks = new Map();
  for (const r of REGION_ORDER) {
    const [dMin, dMax] = r === 'plains' ? [3, 6] : [8, 20];
    for (const type of REGION_LANDMARKS[r]) {
      const i = place(r, dMin, dMax, 3);
      if (i === null) continue;
      const [x, y] = xy(i);
      const mult = r === 'plains' ? Math.min(1, LANDMARKS[type].levelMult) : LANDMARKS[type].levelMult;
      landmarks.set(i, { type, region: r, lvl: Math.max(1, Math.min(GAME.maxLevel, Math.round(tileLevel(x, y) * mult))) });
    }
  }
  // Lieux légendaires : un seul exemplaire par monde, très loin.
  const legendary = [['titan_fortress', ['mountains', 'frost', 'ashes'][Math.floor(rand() * 3)], 15], ['world_tree', 'forest', 11]];
  for (const [type, r, dMin] of legendary) {
    const i = place(r, dMin, 20, 3);
    if (i === null) continue;
    const [x, y] = xy(i);
    landmarks.set(i, { type, region: r, lvl: Math.max(1, Math.min(GAME.maxLevel, Math.round(tileLevel(x, y) * LANDMARKS[type].levelMult))) });
  }
  const regionTiles = Object.fromEntries(REGION_ORDER.map((r) => [r, (byRegion[r] || []).length + (r === 'plains' ? 9 : 0)]));
  const layer = { landmarks, lairs, lairAt, regionTiles };
  if (layerCache.size > 200) layerCache.clear();
  layerCache.set(seed, layer);
  return layer;
}

/* -------------------------------------------------------------------------- */
/*  État                                                                       */
/* -------------------------------------------------------------------------- */
export function ensureExploration(state, now) {
  if (!state.exploration) {
    state.exploration = {
      scouts: SCOUTS.max, scoutsAt: now, lastSeen: now,
      landmarks: {}, bosses: {}, events: [], nextEventAt: now + 3 * 60000,
      journal: [], milestones: [], regionsSeen: ['plains'], regionsDone: [], daily: null, encounters: 0,
    };
    // Royaumes existants : les régions déjà parcourues sont connues (sans récompense rétroactive).
    for (let i = 0; i < N * N; i++) {
      if (!state.map?.explored?.[i]) continue;
      const [x, y] = xy(i);
      const r = regionOf(x, y, N);
      if (!state.exploration.regionsSeen.includes(r)) state.exploration.regionsSeen.push(r);
    }
  }
  const e = state.exploration;
  e.landmarks ||= {}; e.bosses ||= {}; e.events ||= []; e.journal ||= []; e.milestones ||= [];
  e.regionsSeen ||= ['plains']; e.regionsDone ||= [];
  return e;
}

function journal(state, icon, text, now, region = null) {
  const e = state.exploration;
  e.journal.unshift({ at: now, icon, text, region });
  if (e.journal.length > JOURNAL_MAX) e.journal.length = JOURNAL_MAX;
}

function tickScouts(e, now) {
  if (e.scouts >= SCOUTS.max) { e.scoutsAt = now; return; }
  const gained = Math.floor((now - e.scoutsAt) / (SCOUTS.regenSeconds * 1000));
  if (gained > 0) {
    e.scouts = Math.min(SCOUTS.max, e.scouts + gained);
    e.scoutsAt = e.scouts >= SCOUTS.max ? now : e.scoutsAt + gained * SCOUTS.regenSeconds * 1000;
  }
}

const exploredCount = (state) => state.map.explored.reduce((s, v) => s + (v ? 1 : 0), 0);
export const explorePct = (state) => Math.floor((exploredCount(state) / (N * N)) * 1000) / 10;

function regionProgress(state) {
  const layer = getLayer(state.map.seed);
  const counts = {};
  for (let i = 0; i < N * N; i++) {
    if (!state.map.explored[i]) continue;
    const [x, y] = xy(i);
    const r = regionOf(x, y, N);
    counts[r] = (counts[r] || 0) + 1;
  }
  return Object.fromEntries(REGION_ORDER.map((r) => [r, Math.min(100, Math.floor(((counts[r] || 0) / layer.regionTiles[r]) * 100))]));
}

/** Cases explorées libres (sans lieu), éventuellement en bordure du brouillard. */
function freeExploredTiles(state, { minDist = 2, frontier = false } = {}) {
  const world = getWorld(state.map.seed);
  const layer = getLayer(state.map.seed);
  const out = [];
  for (let i = 0; i < N * N; i++) {
    if (!state.map.explored[i] || world.poi.has(i) || layer.landmarks.has(i) || layer.lairAt.has(i)) continue;
    const [x, y] = xy(i);
    if (distanceFromCastle(x, y) < minDist) continue;
    if (frontier) {
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1 && !edge; dx++) {
        const nx = x + dx, ny = y + dy;
        if (inBounds(nx, ny) && !state.map.explored[idx(nx, ny)]) edge = true;
      }
      if (!edge) continue;
    }
    out.push(i);
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/*  Effets et récompenses                                                      */
/* -------------------------------------------------------------------------- */
function ownedArtefacts(state) {
  return new Set([...(state.inventory || []), ...Object.values(state.hero?.equip || {}), ...(state.heroRoster || []).flatMap((h) => Object.values(h.equip || {}))]
    .filter((it) => it && it.artefact).map((it) => it.artefact));
}

/** Coût réel (ressources) d'un coût exprimé en unités. */
export function scaledCost(cost, lvl) {
  const out = {};
  for (const [k, v] of Object.entries(cost || {})) out[k] = Math.round(v * (k === 'crystal' ? crystalUnit(lvl) : resUnit(lvl)));
  return out;
}

function payUnits(state, cost, lvl) {
  const c = scaledCost(cost, lvl);
  for (const [k, v] of Object.entries(c)) assert((state.resources[k] || 0) >= v, 'Ressources insuffisantes.');
  for (const [k, v] of Object.entries(c)) state.resources[k] -= v;
  return c;
}

/**
 * Applique des effets (ressources en unités, objets, reliques, bonus, héros,
 * titres, éclaireurs, XP…). Retourne une liste de lignes lisibles.
 */
export function applyEffects(state, effects, lvl, ctx, now, where = null) {
  const lines = [];
  const e = ensureExploration(state, now);
  const res = {};
  for (const r of RESOURCES) {
    if (!effects[r]) continue;
    const v = Math.round(effects[r] * (r === 'crystal' ? crystalUnit(lvl) : resUnit(lvl)));
    res[r] = v;
  }
  for (const [r, v] of Object.entries(res)) {
    state.resources[r] = Math.max(0, (state.resources[r] || 0) + v);
    lines.push(`${v > 0 ? '+' : ''}${v} ${r === 'gold' ? 'or' : r === 'wood' ? 'bois' : r === 'stone' ? 'pierre' : r === 'food' ? 'nourriture' : r === 'iron' ? 'fer' : 'cristal'}`);
  }
  if (effects.xp) { const xp = Math.round(effects.xp * xpUnit(lvl)); addXp(state, xp, ctx); addHeroXp(state, Math.round(xp / 2), ctx, now); lines.push(`+${xp} XP`); }
  const villagers = (effects.villagers || 0) + (effects.pop || 0);
  if (villagers) { state.villagers += villagers; lines.push(`+${villagers} villageois`); }
  if (effects.scouts) {
    e.scouts = Math.max(0, Math.min(SCOUTS.max + 30, e.scouts + effects.scouts));
    lines.push(`${effects.scouts > 0 ? '+' : ''}${effects.scouts} éclaireurs`);
  }
  if (effects.item) {
    const it = giveItem(state, rollItem(Math.max(state.level, lvl), { rarity: effects.item }), ctx);
    if (it) lines.push(`${it.icon} ${it.name}`);
  }
  const giveRelic = (id) => {
    if (id && !state.relics.includes(id)) { grant(state, { relic: id }, ctx); lines.push(`relique « ${RELICS[id].name} »`); return true; }
    return false;
  };
  if (effects.relic && !giveRelic(effects.relic)) { const c = crystalUnit(lvl) * 4; state.resources.crystal += c; lines.push(`+${c} cristal (relique déjà possédée)`); }
  if (effects.relicChance && Math.random() < effects.relicChance) {
    const cands = Object.keys(RELICS).filter((r) => !state.relics.includes(r) && !['crown', 'scales'].includes(r));
    if (cands.length) giveRelic(cands[Math.floor(Math.random() * cands.length)]);
    else { const c = crystalUnit(lvl) * 4; state.resources.crystal += c; lines.push(`+${c} cristal`); }
  }
  const giveArtefact = (id) => {
    if (!id || !ARTEFACTS[id]) return false;
    if (ownedArtefacts(state).has(id)) { const c = 60 + lvl * 3; state.resources.crystal += c; lines.push(`+${c} cristal (artefact déjà possédé)`); return true; }
    const it = giveItem(state, makeArtefact(id, state.level), ctx);
    if (it) lines.push(`${it.icon} ${it.name} (artefact)`);
    return true;
  };
  if (effects.artefact) giveArtefact(effects.artefact);
  if (effects.artefactChance && Math.random() < effects.artefactChance) {
    const owned = ownedArtefacts(state);
    const cands = ['ar_titanheart', 'ar_sunblade', 'ar_stormhorn', 'ar_aegis'].filter((a) => !owned.has(a));
    giveArtefact(cands[0] || 'ar_titanheart');
  }
  if (effects.buff) {
    const b = effects.buff;
    const id = `map:${b.title}`;
    state.buffs = (state.buffs || []).filter((x) => x.id !== id);
    state.buffs.push({ id, title: b.title, icon: b.icon, mods: b.mods, until: now + b.minutes * 60000 });
    lines.push(`${b.icon} ${b.title} (${b.minutes >= 60 ? `${Math.round(b.minutes / 60)} h` : `${b.minutes} min`})`);
  }
  if (effects.title && !state.titles.includes(effects.title)) { state.titles.push(effects.title); lines.push(`titre « ${effects.title} »`); }
  if (effects.hero) {
    const h = effects.hero;
    state.heroRoster = state.heroRoster || [];
    const already = state.hero?.name === h.name || state.heroRoster.some((x) => x.name === h.name);
    if (already || state.heroRoster.length >= 6) {
      const g = resUnit(lvl) * 5; state.resources.gold += g; lines.push(`+${g} or (${h.name} vous offre son épée)`);
    } else {
      const hero = newHero(h.name, HERO_CLASSES[h.cls] ? h.cls : 'knight', Math.max(1, h.level || Math.round(state.level * 0.8)));
      hero.special = true;
      state.heroRoster.push(hero);
      bump(state, 'specialHeroes');
      lines.push(`héros spécial : ${h.name}`);
      chronicle(state, '🦸', `${h.name} rejoint votre compagnie.`, now);
    }
  }
  if (effects.wound && state.hero) { state.hero.woundedUntil = now + HERO.woundSeconds * 1000; lines.push(`${state.hero.name} est blessé`); }
  if (effects.reveal && where !== null) {
    const n = revealAround(state, where, effects.reveal);
    lines.push(`${n} cases révélées`);
  }
  return lines;
}

/** Révèle (gratuitement) jusqu'à `max` cases vides autour d'une case. */
function revealAround(state, i0, max) {
  const world = getWorld(state.map.seed);
  const [x0, y0] = xy(i0);
  let n = 0;
  for (let r = 1; r <= 3 && n < max; r++) {
    for (let dy = -r; dy <= r && n < max; dy++) for (let dx = -r; dx <= r && n < max; dx++) {
      const x = x0 + dx, y = y0 + dy;
      if (!inBounds(x, y)) continue;
      const i = idx(x, y);
      if (state.map.explored[i] || world.poi.has(i)) continue;
      state.map.explored[i] = 1;
      bump(state, 'tilesExplored');
      n++;
    }
  }
  return n;
}

/** Armée d'une région à une puissance donnée. */
function regionArmy(region, lvl, power, rand = Math.random) {
  const list = REGIONS[region].enemies.filter((id) => ENEMIES[id]);
  let cands = list.filter((id) => lvl >= ENEMIES[id].lvl[0] - 4 && lvl <= ENEMIES[id].lvl[1] + 10);
  if (!cands.length) cands = list.slice().sort((a, b) => Math.abs(ENEMIES[a].lvl[0] - lvl) - Math.abs(ENEMIES[b].lvl[0] - lvl)).slice(0, 2);
  const k = Math.min(cands.length, lvl < 5 ? 1 : 2);
  const picked = [];
  while (picked.length < k) {
    const id = cands[Math.floor(rand() * cands.length)];
    if (!picked.includes(id)) picked.push(id);
  }
  const army = {};
  for (const id of picked) army[id] = Math.max(1, Math.round(power / picked.length / stackPower(ENEMIES[id], 1)));
  return army;
}

/** Combat générique contre une armée (les troupes choisies ou toute l'armée). */
function battle(state, payload, defenders, now) {
  return engine.fight(state, payload, defenders, now);
}

/* -------------------------------------------------------------------------- */
/*  Boss de région                                                             */
/* -------------------------------------------------------------------------- */
export function regionBossStats(region) {
  const rb = REGION_BOSSES[region];
  const mult = region === 'plains' ? 0.55 : 1.15;
  const target = enemyTargetPower(rb.level) * mult;
  const basePow = stackPower({ ...rb.base, count: 1 }, 1);
  const m = Math.pow((target * 0.78) / basePow, 2 / 3);
  const boss = { id: rb.id, lvl: rb.level, name: rb.name, icon: '👹', atk: Math.round(rb.base.atk * m), def: Math.round(rb.base.def * m), hp: Math.round(rb.base.hp * m), abilities: rb.abilities };
  const escort = rb.escort && ENEMIES[rb.escort] ? { [rb.escort]: Math.max(2, Math.round((target * 0.22) / stackPower(ENEMIES[rb.escort], 1))) } : {};
  return { boss, escort };
}

function bossState(e, region, now) {
  const b = e.bosses[region] ||= { kills: 0 };
  if (b.killedAt && now >= b.killedAt + REGION_BOSS_RESPAWN_HOURS * 3600000) { delete b.killedAt; delete b.wounds; delete b.escort; }
  return b;
}

export function attackRegionBoss(state, region, payload, now, ctx) {
  const e = ensureExploration(state, now);
  assert(REGION_BOSSES[region], 'Boss inconnu.');
  const layer = getLayer(state.map.seed);
  const i = layer.lairs.get(region);
  assert(i !== undefined && state.map.explored[i], 'Découvrez d’abord le repaire de ce boss.');
  const bs = bossState(e, region, now);
  assert(!bs.killedAt, `Le boss se remet de sa défaite : retour dans ${Math.ceil((bs.killedAt + REGION_BOSS_RESPAWN_HOURS * 3600000 - now) / 3600000)} h.`);
  const rb = REGION_BOSSES[region];
  const { boss, escort } = regionBossStats(region);
  const { sent, hero } = engine.takeArmy(state, payload, now);
  const result = simulateBattle(playerSide(sent, state, { hero, now }), bossSide(boss, bs.escort || escort, bs.wounds || 0));
  applyLosses(state.army, result.attacker.losses);
  if (result.heroFell) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
  const [x, y] = xy(i);
  const info = { result, x, y, level: rb.level, report: `${result.winner === 'attacker' ? 'Boss de région vaincu' : 'Défaite'} — ${rb.name}` };
  if (result.winner === 'attacker') {
    bump(state, 'battlesWon');
    bump(state, 'bossesKilled');
    bump(state, 'regionBossesKilled');
    const first = !bs.kills;
    bs.kills = (bs.kills || 0) + 1;
    bs.killedAt = now; delete bs.wounds; delete bs.escort;
    let extra = [];
    if (first) {
      bump(state, 'regionBossesUnique');
      extra = applyEffects(state, rb.first, rb.level, ctx, now);
      chronicle(state, '👑', `${state.hero.name} terrasse ${rb.name}, boss des ${REGIONS[region].name}.`, now);
      journal(state, '👑', `Boss vaincu : ${rb.name} (${REGIONS[region].name}). Récompense unique : ${extra.join(', ')}.`, now, region);
    } else journal(state, '⚔️', `${rb.name} vaincu à nouveau (${bs.kills}ᵉ fois).`, now, region);
    engine.victory(state, ctx, { ...info, loot: engine.lootFor(rb.level, first ? 5 : 3), xp: engine.battleXp(rb.level, 5), itemChance: first ? 1 : 0.6,
      title: `${rb.name} terrassé !`, message: first ? `Récompense unique : ${extra.join(', ')}.` : `Il reviendra dans ${REGION_BOSS_RESPAWN_HOURS} h.` });
    checkRegionCompletion(state, now, ctx);
  } else {
    bump(state, 'battlesLost');
    bs.wounds = result.bossWounds;
    const left = {};
    for (const [k, n] of Object.entries(result.defender.remaining)) if (n > 0 && !k.startsWith('boss:')) left[k] = n;
    bs.escort = left;
    engine.defeat(state, ctx, { ...info, title: `${rb.name} triomphe`, message: 'Ses blessures restent : revenez avec plus de troupes.' });
  }
  return { battle: result };
}

/* -------------------------------------------------------------------------- */
/*  Boss voyageur du jour et trésors quotidiens                               */
/* -------------------------------------------------------------------------- */
function ensureDailyExplo(state, now) {
  const e = state.exploration;
  const day = dayOf(now);
  if (e.daily && e.daily.day === day) return e.daily;
  const rand = mulberry32(((state.map.seed ^ (day * 2654435761)) >>> 0));
  const tiles = freeExploredTiles(state, { minDist: 2 });
  const pickTile = () => (tiles.length ? tiles.splice(Math.floor(rand() * tiles.length), 1)[0] : null);
  const ids = Object.keys(BOSSES);
  const bossId = ids[Math.floor(rand() * ids.length)];
  const lvl = Math.max(3, Math.min(GAME.maxLevel, (state.level || 1) + 1));
  // Trésor caché : dans le brouillard, juste derrière la frontière.
  let hidden = null;
  const fogEdge = [];
  for (let i = 0; i < N * N; i++) {
    if (state.map.explored[i]) continue;
    const [x, y] = xy(i);
    if (distanceFromCastle(x, y) < 3) continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1 && !near; dx++) if (inBounds(x + dx, y + dy) && state.map.explored[idx(x + dx, y + dy)]) near = true;
    if (near && !getWorld(state.map.seed).poi.has(i)) fogEdge.push(i);
  }
  if (fogEdge.length) hidden = fogEdge[Math.floor(rand() * fogEdge.length)];
  e.daily = {
    day, boss: { id: bossId, lvl, i: pickTile(), done: false, wounds: 0 },
    treasures: [pickTile(), pickTile(), pickTile()].filter((x) => x !== null), found: [], hidden, hiddenFound: false,
  };
  return e.daily;
}

export function attackDailyBoss(state, payload, now, ctx) {
  ensureExploration(state, now);
  const d = ensureDailyExplo(state, now);
  assert(d.boss.i !== null, 'Aucun boss voyageur aujourd’hui.');
  assert(!d.boss.done, 'Le boss voyageur est déjà vaincu : un autre arrive demain.');
  const { boss, escort } = makeBoss(d.boss.id, d.boss.lvl);
  boss.hp = Math.round(boss.hp * 0.85);
  const { sent, hero } = engine.takeArmy(state, payload, now);
  const result = simulateBattle(playerSide(sent, state, { hero, now }), bossSide(boss, d.boss.escort || escort, d.boss.wounds || 0));
  applyLosses(state.army, result.attacker.losses);
  if (result.heroFell) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
  const [x, y] = xy(d.boss.i);
  const info = { result, x, y, level: d.boss.lvl, report: `Boss voyageur — ${boss.name}` };
  if (result.winner === 'attacker') {
    d.boss.done = true;
    bump(state, 'battlesWon'); bump(state, 'bossesKilled'); bump(state, 'dailyBossesKilled');
    state.resources.crystal += crystalUnit(d.boss.lvl) * 2;
    journal(state, '🐲', `Boss voyageur vaincu : ${boss.name} (niv. ${d.boss.lvl}).`, now);
    engine.victory(state, ctx, { ...info, loot: engine.lootFor(d.boss.lvl, 4), xp: engine.battleXp(d.boss.lvl, 4), itemChance: 1, title: `${boss.name} chassé !`, message: `+${crystalUnit(d.boss.lvl) * 2} cristal. Un nouveau boss voyageur arrive demain.` });
  } else {
    bump(state, 'battlesLost');
    d.boss.wounds = result.bossWounds;
    const left = {};
    for (const [k, n] of Object.entries(result.defender.remaining)) if (n > 0 && !k.startsWith('boss:')) left[k] = n;
    d.boss.escort = left;
    engine.defeat(state, ctx, { ...info, title: `${boss.name} résiste`, message: 'Le boss reste blessé jusqu’à minuit.' });
  }
  return { battle: result };
}

export function collectTreasure(state, x, y, now, ctx) {
  const e = ensureExploration(state, now);
  const d = ensureDailyExplo(state, now);
  const i = idx(x, y);
  assert(d.treasures.includes(i), 'Pas de trésor ici.');
  assert(!d.found.includes(i), 'Trésor déjà récupéré : il en apparaîtra d’autres demain.');
  assert(e.scouts >= 1, 'Plus d’éclaireurs disponibles : ils reviennent avec le temps.');
  e.scouts -= 1;
  d.found.push(i);
  bump(state, 'dailyTreasures');
  const lvl = Math.max(1, Math.min(state.level + 1, tileLevel(x, y)));
  const roll = Math.random();
  const eff = roll < 0.1 ? { gold: 3, item: 'rare' } : roll < 0.35 ? { gold: 2, crystal: 1 } : { gold: 1.5, wood: 1.5, stone: 1 };
  const lines = applyEffects(state, eff, lvl, ctx, now);
  ctx.notify('event', '💰 Trésor du jour', lines.join(', '));
  journal(state, '💰', `Trésor du jour : ${lines.join(', ')}.`, now, regionOf(x, y, N));
  return { lines };
}

/* -------------------------------------------------------------------------- */
/*  Événements de carte                                                        */
/* -------------------------------------------------------------------------- */
function pickEventType(state) {
  const pool = Object.entries(MAP_EVENTS).filter(([, ev]) => !ev.secret || state.level >= 5);
  const total = pool.reduce((s, [, ev]) => s + ev.weight, 0);
  let x = Math.random() * total;
  for (const [id, ev] of pool) { x -= ev.weight; if (x <= 0) return id; }
  return pool[0][0];
}

function spawnEvent(state, now, i = null) {
  const e = state.exploration;
  if (i === null) {
    const tiles = freeExploredTiles(state, { minDist: 2, frontier: true }).filter((t) => !e.events.some((ev) => ev.i === t));
    if (!tiles.length) return null;
    i = tiles[Math.floor(Math.random() * tiles.length)];
  }
  const [x, y] = xy(i);
  const type = pickEventType(state);
  const lvl = Math.max(1, Math.min(tileLevel(x, y), (state.level || 1) + 3));
  const ev = { id: Math.random().toString(36).slice(2, 10), type, i, lvl, expires: now + 3 * 3600000 };
  e.events.push(ev);
  if (MAP_EVENTS[type].secret) bump(state, 'secretEvents');
  return ev;
}

function tickEvents(state, now) {
  const e = state.exploration;
  e.events = e.events.filter((ev) => ev.expires > now && MAP_EVENTS[ev.type]);
  let guard = 0;
  while (now >= e.nextEventAt && guard++ < 4) {
    if (e.events.length < 3) spawnEvent(state, now);
    e.nextEventAt += (12 + Math.random() * 13) * 60000;
  }
  if (now >= e.nextEventAt) e.nextEventAt = now + 15 * 60000;
}

export function resolveEvent(state, id, choice, payload, now, ctx) {
  const e = ensureExploration(state, now);
  const k = e.events.findIndex((ev) => ev.id === id);
  assert(k >= 0, 'Cet événement a disparu.');
  const ev = e.events[k];
  const def = MAP_EVENTS[ev.type];
  const ch = def.choices[Number(choice)];
  assert(ch, 'Choix invalide.');
  if (ch.cost) payUnits(state, ch.cost, ev.lvl);
  let x = Math.random(), out = ch.outcomes[ch.outcomes.length - 1];
  for (const o of ch.outcomes) { x -= o.p; if (x <= 0) { out = o; break; } }
  e.events.splice(k, 1);
  bump(state, 'mapEventsResolved');
  const effects = { ...out.effects };
  let battleResult = null;
  let won = true;
  if (effects.fight) {
    const [ex, ey] = xy(ev.i);
    const region = regionOf(ex, ey, N);
    const army = regionArmy(region, ev.lvl, enemyTargetPower(ev.lvl) * effects.fight.mult);
    battleResult = battle(state, payload, enemySide(army), now);
    won = battleResult.winner === 'attacker';
    delete effects.fight;
    battleResult.location = { x: ex, y: ey };
    ctx.report('battle', `${won ? 'Victoire' : 'Défaite'} — ${def.name}`, { ...battleResult, perspective: 'attacker', location: { x: ex, y: ey } });
  }
  const lines = won ? applyEffects(state, effects, ev.lvl, ctx, now, ev.i) : [];
  const text = won ? out.text : `${out.text} Mais vos troupes sont repoussées.`;
  journal(state, def.icon, `${def.name} — ${ch.label} : ${text}${lines.length ? ` (${lines.join(', ')})` : ''}`, now, regionOf(...xy(ev.i), N));
  ctx.notify(won ? 'event' : 'danger', `${def.icon} ${def.name}`, `${text}${lines.length ? ` ${lines.join(', ')}.` : ''}`);
  return { text, lines, won, battle: battleResult };
}

/* -------------------------------------------------------------------------- */
/*  Lieux uniques                                                              */
/* -------------------------------------------------------------------------- */
function landmarkState(e, i, lm, now) {
  const s = e.landmarks[i] ||= {};
  const def = LANDMARKS[lm.type];
  if (s.doneAt && def.respawnHours && now >= s.doneAt + def.respawnHours * 3600000) { delete s.doneAt; delete s.quiz; delete s.army; }
  if (s.lockedUntil && now >= s.lockedUntil) { delete s.lockedUntil; delete s.quiz; }
  return s;
}
const landmarkReady = (s) => !s.doneAt && !s.lockedUntil;

function completeLandmark(state, i, lm, s, now, ctx, extraLines = []) {
  const def = LANDMARKS[lm.type];
  s.doneAt = now; s.count = (s.count || 0) + 1;
  bump(state, 'landmarksCleared');
  if (def.legendary && s.count === 1) bump(state, 'legendaryLandmarks');
  const lines = [...extraLines, ...applyEffects(state, def.reward, lm.lvl, ctx, now, i)];
  journal(state, '🏛️', `${def.name} : ${lines.join(', ')}.`, now, lm.region);
  if (def.legendary) chronicle(state, '🌟', `${state.hero.name} accomplit la légende : ${def.name}.`, now);
  ctx.notify('achievement', `🏛️ ${def.name}`, lines.join(', '));
  return lines;
}

export function landmarkAction(state, x, y, action, payload, now, ctx) {
  const e = ensureExploration(state, now);
  const i = idx(x, y);
  const lm = getLayer(state.map.seed).landmarks.get(i);
  assert(lm, 'Il n’y a pas de lieu unique ici.');
  assert(state.map.explored[i], 'Explorez d’abord cette case.');
  const def = LANDMARKS[lm.type];
  const s = landmarkState(e, i, lm, now);
  assert(!s.doneAt, def.respawnHours ? 'Ce lieu se régénère encore.' : 'Ce lieu a déjà livré son secret.');
  assert(!s.lockedUntil, 'Le lieu reste fermé pour le moment : revenez plus tard.');

  switch (def.action) {
    case 'search': {
      assert(action === 'search', 'Action invalide.');
      if (Math.random() < (def.risk || 0)) {
        s.lockedUntil = now + 2 * 3600000;
        if (state.hero) state.hero.woundedUntil = now + HERO.woundSeconds * 1000;
        const lost = Math.round(resUnit(lm.lvl) * 0.5);
        state.resources.food = Math.max(0, state.resources.food - lost);
        journal(state, '⚠️', `${def.name} : piège ! Héros blessé, −${lost} nourriture.`, now, lm.region);
        ctx.notify('danger', `⚠️ ${def.name}`, `Un piège se déclenche ! Votre héros est blessé et vous perdez ${lost} nourriture. Le lieu rouvre dans 2 h.`);
        return { trapped: true };
      }
      return { lines: completeLandmark(state, i, lm, s, now, ctx) };
    }
    case 'offer': {
      assert(action === 'offer', 'Action invalide.');
      const paid = payUnits(state, def.cost, lm.lvl);
      return { lines: completeLandmark(state, i, lm, s, now, ctx, [`offrande : ${Object.entries(paid).map(([k, v]) => `${v} ${k === 'gold' ? 'or' : k}`).join(', ')}`]) };
    }
    case 'fight': {
      assert(action === 'attack', 'Action invalide.');
      if (!s.army) s.army = regionArmy(lm.region, lm.lvl, enemyTargetPower(lm.lvl) * (def.legendary ? 1.6 : 1.1));
      const result = battle(state, payload, enemySide(s.army), now);
          if (result.winner === 'attacker') {
        delete s.army;
        const lines = completeLandmark(state, i, lm, s, now, ctx);
        result.loot = {};
        result.xp = 0;
        ctx.report('battle', `Victoire — ${def.name}`, { ...result, perspective: 'attacker', location: { x, y }, lines });
        return { battle: result, lines };
      }
      const left = {};
      for (const [k, n] of Object.entries(result.defender.remaining)) if (n > 0) left[k] = n;
      s.army = left;
      engine.defeat(state, ctx, { result, x, y, title: `${def.name} résiste`, message: 'Les gardiens sont affaiblis : revenez les achever.', report: `Défaite — ${def.name}` });
      return { battle: result };
    }
    case 'quiz': {
      if (action === 'quiz-open') {
        if (!s.quiz) {
          const q = generateQuestion(lm.type === 'world_tree' ? 3 : 2);
          s.quiz = { q: q.q, c: q.c, a: q.a, why: q.why, cat: q.cat };
        }
        return { quiz: { question: s.quiz.q, choices: s.quiz.c, category: s.quiz.cat } };
      }
      assert(action === 'quiz-answer', 'Action invalide.');
      assert(s.quiz, 'Ouvrez d’abord l’énigme.');
      const ans = String(payload.answer);
      assert(s.quiz.c.includes(ans), 'Réponse invalide.');
      const good = ans === s.quiz.a;
      const why = s.quiz.why;
      const answer = s.quiz.a;
      if (good) {
        delete s.quiz;
        bump(state, 'riddlesSolved');
        return { correct: true, answer, why, lines: completeLandmark(state, i, lm, s, now, ctx) };
      }
      s.lockedUntil = now + 12 * 3600000;
      journal(state, '❌', `${def.name} : mauvaise réponse, la porte se referme pour 12 h.`, now, lm.region);
      ctx.notify('danger', `❌ ${def.name}`, `Mauvaise réponse (c’était « ${answer} »). Revenez dans 12 h.`);
      return { correct: false, answer, why };
    }
    default: throw new GameError('Action inconnue.');
  }
}

/* -------------------------------------------------------------------------- */
/*  Hooks : exploration d'une case et mise à jour                              */
/* -------------------------------------------------------------------------- */
/** Avant l'exploration : consomme un éclaireur. */
export function beforeExplore(state, now) {
  const e = ensureExploration(state, now);
  tickScouts(e, now);
  assert(e.scouts >= 1, `Vos éclaireurs se reposent : 1 éclaireur revient toutes les ${Math.round(SCOUTS.regenSeconds / 60)} min (ou regardez une vidéo).`);
  e.scouts -= 1;
}

/** Après l'exploration d'une case : découvertes, récompenses, rencontres. */
export function afterExplore(state, x, y, now, ctx, found) {
  const e = ensureExploration(state, now);
  const i = idx(x, y);
  const layer = getLayer(state.map.seed);
  const region = regionOf(x, y, N);
  const out = {};
  const lvl = Math.max(1, Math.min(tileLevel(x, y), (state.level || 1) + 2));
  // Nouvelle région
  if (!e.regionsSeen.includes(region)) {
    e.regionsSeen.push(region);
    bump(state, 'regionsDiscovered');
    const R = REGIONS[region];
    const lines = applyEffects(state, { [R.resource]: 3, xp: 2, scouts: 5 }, lvl, ctx, now);
    journal(state, R.icon, `Nouvelle région : ${R.name}. ${R.ambiance}`, now, region);
    ctx.notify('achievement', `${R.icon} ${R.name}`, `${R.ambiance} ${lines.join(', ')}.`);
    out.region = region;
  }
  // Lieu unique
  const lm = layer.landmarks.get(i);
  if (lm) {
    const def = LANDMARKS[lm.type];
    bump(state, 'landmarksFound');
    const lines = applyEffects(state, { gold: def.legendary ? 3 : 1, xp: def.legendary ? 3 : 1 }, lvl, ctx, now);
    journal(state, def.legendary ? '🌟' : '🏛️', `Découverte : ${def.name} (${def.rarity}). ${def.lore}`, now, lm.region);
    ctx.notify(def.legendary ? 'achievement' : 'event', `${def.legendary ? '🌟 Lieu légendaire' : '🏛️ Lieu unique'} : ${def.name}`, `${def.lore} ${lines.join(', ')}.`);
    out.landmark = lm.type;
  }
  // Repaire d'un boss de région
  const lair = layer.lairAt.get(i);
  if (lair) {
    const rb = REGION_BOSSES[lair];
    journal(state, '👹', `Repaire découvert : ${rb.name}. ${rb.lore}`, now, lair);
    ctx.notify('danger', `👹 ${rb.name}`, rb.lore);
    out.lair = lair;
  }
  // Récompense de découverte des lieux d'intérêt classiques
  if (found && found !== 'treasure') {
    const lines = applyEffects(state, { gold: 0.4 }, lvl, ctx, now);
    out.discovery = lines;
  }
  // Trésor caché du jour
  const d = ensureDailyExplo(state, now);
  if (d.hidden === i && !d.hiddenFound) {
    d.hiddenFound = true;
    bump(state, 'dailyTreasures');
    const lines = applyEffects(state, { gold: 4, crystal: 2, item: Math.random() < 0.3 ? 'epic' : 'rare' }, lvl, ctx, now);
    journal(state, '🗝️', `Trésor caché déterré : ${lines.join(', ')}.`, now, region);
    ctx.notify('achievement', '🗝️ Trésor caché !', lines.join(', '));
    out.hiddenTreasure = lines;
  }
  // Rencontre (15 %) sur une case vide
  if (!found && !lm && !lair && Math.random() < 0.15 && e.events.length < 4) {
    const ev = spawnEvent(state, now, i);
    if (ev) { e.encounters = (e.encounters || 0) + 1; out.encounter = ev.id; }
  }
  checkMilestones(state, now, ctx);
  checkRegionCompletion(state, now, ctx);
  return out;
}

function checkMilestones(state, now, ctx) {
  const e = state.exploration;
  const pct = explorePct(state);
  state.stats.explorePct = Math.floor(pct);
  for (const m of EXPLORE_MILESTONES) {
    if (pct < m.pct || e.milestones.includes(m.pct)) continue;
    e.milestones.push(m.pct);
    const lines = applyEffects(state, m.reward, Math.max(3, state.level), ctx, now);
    journal(state, '🗺️', `Palier ${m.pct} % — ${m.label} : ${lines.join(', ')}.`, now);
    ctx.notify('achievement', `🗺️ ${m.pct} % de la carte — ${m.label}`, lines.join(', '));
  }
}

function checkRegionCompletion(state, now, ctx) {
  const e = state.exploration;
  const prog = regionProgress(state);
  for (const r of REGION_ORDER) {
    if (e.regionsDone.includes(r)) continue;
    if (prog[r] < 85 || !(e.bosses[r]?.kills > 0)) continue;
    e.regionsDone.push(r);
    bump(state, 'regionsCompleted');
    const R = REGIONS[r];
    const lines = applyEffects(state, R.completion, Math.max(R.levels[0], state.level), ctx, now);
    journal(state, '🏅', `Région conquise : ${R.name} ! ${lines.join(', ')}.`, now, r);
    chronicle(state, '🏅', `Les ${R.name} sont entièrement soumises.`, now);
    ctx.notify('achievement', `🏅 ${R.name} conquise !`, lines.join(', '));
  }
}

/** Mise à jour paresseuse (appelée par engine.update). */
export function tickExploration(state, now, ctx) {
  const e = ensureExploration(state, now);
  tickScouts(e, now);
  // Récompense de retour (≥ 20 h d'absence)
  if (e.lastSeen && now - e.lastSeen >= SCOUTS.returnHours * 3600000) {
    const lvl = Math.max(1, state.level || 1);
    e.scouts = Math.max(e.scouts, SCOUTS.max);
    const lines = applyEffects(state, { gold: 3, food: 3, crystal: 1 }, lvl, ctx, now);
    journal(state, '🎉', `Bon retour, seigneur ! Vos éclaireurs ont rapporté : ${lines.join(', ')}.`, now);
    ctx.notify('achievement', '🎉 Bon retour !', `Vos éclaireurs ont cartographié en votre absence : ${lines.join(', ')}. Éclaireurs au complet.`);
    e.returnBonus = { at: now, lines };
  }
  e.lastSeen = now;
  checkMilestones(state, now, ctx); // paliers atteints (y compris par les cases révélées)
  tickEvents(state, now);
  ensureDailyExplo(state, now);
}

/* -------------------------------------------------------------------------- */
/*  Vues                                                                       */
/* -------------------------------------------------------------------------- */
/** Calques de la carte (lieux, boss, événements, trésors, indices dans la brume). */
export function mapLayers(state, now) {
  const e = ensureExploration(state, now);
  const world = getWorld(state.map.seed);
  const layer = getLayer(state.map.seed);
  const ex = state.map.explored;
  const nearExplored = (i, r = 2) => {
    const [x, y] = xy(i);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inBounds(x + dx, y + dy) && ex[idx(x + dx, y + dy)]) return true;
    return false;
  };
  const landmarks = [];
  for (const [i, lm] of layer.landmarks) {
    if (!ex[i]) continue;
    const def = LANDMARKS[lm.type];
    const s = landmarkState(e, i, lm, now);
    const o = { i, type: lm.type, region: lm.region, lvl: lm.lvl, ready: landmarkReady(s), count: s.count || 0 };
    if (s.doneAt && def.respawnHours) o.respawnIn = Math.max(0, Math.ceil((s.doneAt + def.respawnHours * 3600000 - now) / 1000));
    if (s.doneAt && !def.respawnHours) o.finished = true;
    if (s.lockedUntil) o.lockedIn = Math.max(0, Math.ceil((s.lockedUntil - now) / 1000));
    if (def.cost) o.cost = scaledCost(def.cost, lm.lvl);
    if (def.action === 'fight') o.power = Math.round(enemyPower(s.army || regionArmyPreview(lm, def)));
    landmarks.push(o);
  }
  const bosses = [];
  for (const [r, i] of layer.lairs) {
    if (!ex[i]) continue;
    const bs = bossState(e, r, now);
    const { boss, escort } = regionBossStats(r);
    const hpLeft = boss.hp - (bs.wounds || 0);
    bosses.push({
      i, region: r, name: REGION_BOSSES[r].name, lvl: REGION_BOSSES[r].level, kills: bs.kills || 0,
      respawnIn: bs.killedAt ? Math.max(0, Math.ceil((bs.killedAt + REGION_BOSS_RESPAWN_HOURS * 3600000 - now) / 1000)) : 0,
      boss: { ...boss, hpLeft }, army: bs.escort || escort,
      power: Math.round(stackPower({ ...boss, hp: hpLeft }, 1) + enemyPower(bs.escort || escort)),
    });
  }
  const events = e.events.filter((ev) => ev.expires > now).map((ev) => {
    const def = MAP_EVENTS[ev.type];
    return { id: ev.id, i: ev.i, type: ev.type, lvl: ev.lvl, expiresIn: Math.ceil((ev.expires - now) / 1000), secret: !!def.secret,
      choices: def.choices.map((c) => {
        const f = c.outcomes.find((o) => o.effects.fight);
        return { label: c.label, hint: c.hint, cost: c.cost ? scaledCost(c.cost, ev.lvl) : null, fight: !!f, power: f ? Math.round(enemyTargetPower(ev.lvl) * f.effects.fight.mult) : 0 };
      }) };
  });
  const d = ensureDailyExplo(state, now);
  let dailyBoss = null;
  if (d.boss.i !== null) {
    const { boss, escort } = makeBoss(d.boss.id, d.boss.lvl);
    boss.hp = Math.round(boss.hp * 0.85);
    const hpLeft = boss.hp - (d.boss.wounds || 0);
    dailyBoss = { i: d.boss.i, id: d.boss.id, lvl: d.boss.lvl, done: d.boss.done, boss: { ...boss, hpLeft }, army: d.boss.escort || escort,
      power: Math.round(stackPower({ ...boss, hp: hpLeft }, 1) + enemyPower(d.boss.escort || escort)) };
  }
  const treasures = d.treasures.filter((i) => !d.found.includes(i));
  // Indices dans la brume (cases non explorées proches des terres connues)
  const hints = [];
  const hint = (i, kind) => { if (!ex[i] && nearExplored(i, 2)) hints.push([i, kind]); };
  for (const [i, p] of world.poi) {
    if (p.t === 'castle') continue;
    hint(i, p.t === 'boss' ? 'roar' : ['camp', 'enemy', 'dungeon'].includes(p.t) ? 'smoke' : p.t === 'treasure' ? 'glint' : 'light');
  }
  for (const [i, lm] of layer.landmarks) hint(i, LANDMARKS[lm.type].legendary ? 'legend' : 'light');
  for (const [i] of layer.lairAt) hint(i, 'roar');
  if (d.hidden !== null && !d.hiddenFound) hint(d.hidden, 'glint');
  return { landmarks, regionBosses: bosses, events, dailyBoss, treasures, hints };
}
function regionArmyPreview(lm, def) {
  // Estimation (sans aléa) pour l'affichage : puissance cible.
  const p = enemyTargetPower(lm.lvl) * (def.legendary ? 1.6 : 1.1);
  const id = REGIONS[lm.region].enemies.find((x) => ENEMIES[x]) || 'brigand';
  return { [id]: Math.max(1, Math.round(p / stackPower(ENEMIES[id], 1))) };
}

/** Résumé d'exploration (HUD + écran Exploration). */
export function explorationView(state, now) {
  const e = ensureExploration(state, now);
  tickScouts(e, now);
  const prog = regionProgress(state);
  const layer = getLayer(state.map.seed);
  const lmByRegion = {};
  for (const [i, lm] of layer.landmarks) {
    const r = (lmByRegion[lm.region] ||= { found: 0, total: 0, cleared: 0 });
    r.total++;
    if (state.map.explored[i]) r.found++;
    if (e.landmarks[i]?.count) r.cleared++;
  }
  const d = e.daily;
  return {
    pct: explorePct(state),
    scouts: e.scouts, scoutsMax: SCOUTS.max,
    scoutIn: e.scouts >= SCOUTS.max ? 0 : Math.max(0, Math.ceil((e.scoutsAt + SCOUTS.regenSeconds * 1000 - now) / 1000)),
    regions: REGION_ORDER.map((r) => ({
      id: r, pct: prog[r], seen: e.regionsSeen.includes(r), done: e.regionsDone.includes(r),
      bossKills: e.bosses[r]?.kills || 0, landmarks: lmByRegion[r] || { found: 0, total: 0, cleared: 0 },
    })),
    milestones: EXPLORE_MILESTONES.map((m) => ({ pct: m.pct, label: m.label, done: e.milestones.includes(m.pct), reward: m.reward })),
    journal: e.journal.slice(0, 60),
    daily: d ? { bossDone: !!d.boss.done, treasuresLeft: d.treasures.filter((i) => !d.found.includes(i)).length + (d.hidden !== null && !d.hiddenFound ? 1 : 0), resetIn: Math.ceil(((d.day + 1) * DAY - now) / 1000) } : null,
    nextEventIn: Math.max(0, Math.ceil((e.nextEventAt - now) / 1000)),
    returnBonus: e.returnBonus && now - e.returnBonus.at < 120000 ? e.returnBonus.lines : null,
    stats: {
      landmarks: state.stats.landmarksFound || 0, cleared: state.stats.landmarksCleared || 0, events: state.stats.mapEventsResolved || 0,
      bosses: state.stats.regionBossesKilled || 0, treasures: state.stats.dailyTreasures || 0,
    },
  };
}
