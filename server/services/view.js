/**
 * Vue publique d'un royaume envoyée au navigateur : état + valeurs calculées.
 * La carte est filtrée par le brouillard de guerre : le navigateur ne reçoit
 * QUE les cases explorées (impossible de tricher en lisant les données).
 */
import { GAME, RESOURCE_INFO } from '../../public/shared/gameData.js';
import {
  productionRates, storageCap, popCap, population, buildSlots, armyPower, computeScore, wallBonus,
  marketFee, xpToNext, heroStats, heroAura, bonuses, enemyPower, stackPower, maxTownhall,
} from '../../public/shared/rules.js';
import { getWorld } from './worldgen.js';
import { questsView } from './quests.js';
import { riddleReward } from './riddles.js';

/** Carte visible : terrain ('.' = brouillard) et lieux découverts. */
export function publicMap(state, now) {
  const world = getWorld(state.map.seed);
  const { explored, known, tiles } = state.map;
  let terrain = '';
  for (let i = 0; i < world.terrain.length; i++) terrain += explored[i] ? world.terrain[i] : '.';
  const pois = [];
  for (const [i, p] of world.poi) {
    const isKnown = known.includes(i);
    if (!explored[i] && !isKnown) continue;
    const ts = tiles[i] || {};
    const o = { i, t: p.t, lvl: p.lvl, done: !!ts.done };
    if (isKnown && !explored[i]) { pois.push({ i, t: 'treasure', lvl: p.lvl, known: true }); continue; }
    switch (p.t) {
      case 'resource': {
        const left = GAME.resourceRespawnSeconds * 1000 - (now - (ts.at || 0));
        Object.assign(o, { res: p.res, amt: p.amt, ready: left <= 0, readyIn: Math.max(0, Math.ceil(left / 1000)) });
        break;
      }
      case 'camp': case 'village': case 'enemy': case 'mine': {
        const army = ts.army || p.army;
        Object.assign(o, { army, power: enemyPower(army), name: p.name, tribute: p.tribute, res: p.res, rate: p.rate, owned: !!ts.owned, status: ts.done || null });
        break;
      }
      case 'dungeon': {
        const floor = ts.floor || 0;
        Object.assign(o, { name: p.name, floor, floors: p.floors.map((f, k) => ({ army: f, power: enemyPower(f), cleared: k < floor })) });
        break;
      }
      case 'boss': {
        const escort = ts.escort || p.army;
        const hpLeft = p.boss.hp - (ts.bossWounds || 0);
        const bossPow = stackPower({ ...p.boss, hp: hpLeft }, 1);
        Object.assign(o, { boss: { ...p.boss, hpLeft }, army: escort, power: Math.round(bossPow + enemyPower(escort)) });
        break;
      }
      case 'ally':
        Object.assign(o, { name: p.name, spec: p.spec, relation: ts.relation || 0, route: !!ts.route });
        break;
      case 'riddle':
        Object.assign(o, { diff: p.diff, reward: riddleReward(p.lvl, p.diff, state, now) });
        break;
      default: break;
    }
    pois.push(o);
  }
  return { size: world.size, terrain, pois, known };
}

export function publicState(state, now) {
  const rates = productionRates(state, now);
  const bo = bonuses(state, now);
  return {
    serverTime: now,
    name: state.name,
    level: state.level, xp: state.xp, xpNext: state.level < GAME.maxLevel ? xpToNext(state.level) : 0,
    maxTownhall: maxTownhall(state.level),
    resources: { wood: Math.floor(state.resources.wood), stone: Math.floor(state.resources.stone), food: Math.floor(state.resources.food), gold: Math.floor(state.resources.gold) },
    rates: { wood: rates.wood, stone: rates.stone, food: rates.food, gold: rates.gold },
    rateDetail: rates.detail,
    storageCap: storageCap(state),
    popCap: popCap(state, now),
    population: population(state),
    villagers: Math.floor(state.villagers),
    buildings: state.buildings,
    queue: state.queue.map((q) => ({ ...q, remaining: Math.max(0, Math.ceil((q.end - now) / 1000)) })),
    buildSlots: buildSlots(state),
    army: state.army,
    unitLevels: state.unitLevels,
    armyPower: armyPower(state, now),
    hero: {
      name: state.hero.name, stats: heroStats(state.level, bo), aura: heroAura(state.level),
      woundedFor: Math.max(0, Math.ceil((state.hero.woundedUntil - now) / 1000)),
    },
    bonuses: bo, villageBonuses: state.bonuses, income: state.income,
    relics: state.relics, titles: state.titles,
    buffs: (state.buffs || []).filter((b) => b.until > now).map((b) => ({ ...b, remaining: Math.ceil((b.until - now) / 1000) })),
    caravans: state.caravans.map((c) => ({ ...c, remaining: Math.max(0, Math.ceil((c.arrive - now) / 1000)), getName: RESOURCE_INFO[c.get].name })),
    wallBonus: wallBonus(state),
    marketFee: marketFee(state, now),
    score: computeScore(state),
    stats: state.stats,
    quests: questsView(state, now),
    achievements: state.achievements,
    map: publicMap(state, now),
    pendingRaid: state.pendingRaid ? { power: state.pendingRaid.power, army: state.pendingRaid.army, eta: Math.max(0, Math.ceil((state.pendingRaid.at - now) / 1000)) } : null,
    merchantOffer: state.merchantOffer ? { ...state.merchantOffer, remaining: Math.max(0, Math.ceil((state.merchantOffer.expires - now) / 1000)) } : null,
    tutorialDone: state.tutorialDone,
  };
}
