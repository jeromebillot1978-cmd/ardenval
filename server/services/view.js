/**
 * Vue publique d'un royaume envoyée au navigateur : état + valeurs calculées.
 * La carte est filtrée par le brouillard de guerre : le navigateur ne reçoit
 * QUE les cases explorées (impossible de tricher en lisant les données).
 */
import { GAME, RESOURCE_INFO, RESOURCES, SEASONS, RESEARCH } from '../../public/shared/gameData.js';
import { mapLayers, explorationView } from './exploration.js';
import { royalView } from './royal.js';
const RESEARCH_IDS = () => RESEARCH;
import {
  productionRates, storageCap, crystalCap, popCap, population, buildSlots, armyPower, computeScore, wallBonus,
  marketFee, xpToNext, heroStats, heroAura, heroSkills, heroXpToNext, bonuses, enemyPower, stackPower, maxTownhall,
  seasonOf, worldEventOf, unitCost, researchTime, researchCost,
} from '../../public/shared/rules.js';
import { heroLevelCap, tavernView, craftCost, talentResetCost } from './heroes.js';
import { warbandsView } from './warbands.js';
import { getSecrets } from './secrets.js';
import { citadelInfo, castleWall } from './engine.js';
import { adsView, LOGIN_REWARDS, ONBOARDING_STEPS } from './retention.js';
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
    const o = { i, t: p.t, lvl: ts.lvl || p.lvl, done: !!ts.done };
    if (isKnown && !explored[i]) { pois.push({ i, t: 'treasure', lvl: p.lvl, known: true }); continue; }
    switch (p.t) {
      case 'resource': {
        const left = GAME.resourceRespawnSeconds * 1000 - (now - (ts.at || 0));
        Object.assign(o, { res: p.res, amt: p.amt, ready: left <= 0, readyIn: Math.max(0, Math.ceil(left / 1000)) });
        break;
      }
      case 'camp': case 'village': case 'enemy': case 'mine': {
        const army = ts.army || p.army;
        Object.assign(o, { army, power: enemyPower(army), name: p.name, tribute: p.tribute, res: p.res, rate: p.rate, owned: !!ts.owned, status: ts.done || null,
          respawnIn: ts.respawnAt ? Math.max(0, Math.ceil((ts.respawnAt - now) / 1000)) : 0, wall: p.t === 'enemy' ? castleWall(p.lvl) : 0 });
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
  // Lieux secrets : visibles avec la recherche « Œil des brumes » (cases explorées et voisines).
  if (bonuses(state, now).secrets > 0) {
    for (const [i, sec] of getSecrets(state.map.seed)) {
      const x = i % world.size, y = Math.floor(i / world.size);
      let near = !!explored[i];
      for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2 && !near; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < world.size && ny < world.size && explored[ny * world.size + nx]) near = true;
      }
      if (near) pois.push({ i, t: 'secret', lvl: sec.lvl, name: sec.name, kind: sec.kind, done: !!tiles[i]?.secret, hidden: !explored[i] });
    }
  }
  return { size: world.size, terrain, pois, known, warbands: warbandsView(state, now), ...mapLayers(state, now) };
}

export function publicState(state, now) {
  const rates = productionRates(state, now);
  const bo = bonuses(state, now);
  return {
    serverTime: now,
    createdAt: state.createdAt,
    name: state.name,
    level: state.level, xp: state.xp, xpNext: state.level < GAME.maxLevel ? xpToNext(state.level) : 0,
    maxTownhall: maxTownhall(state.level),
    resources: Object.fromEntries(RESOURCES.map((r) => [r, Math.floor(state.resources[r] || 0)])),
    rates: Object.fromEntries(RESOURCES.map((r) => [r, rates[r] || 0])),
    rateDetail: rates.detail,
    storageCap: storageCap(state, now),
    crystalCap: crystalCap(state, now),
    popCap: popCap(state, now),
    population: population(state),
    villagers: Math.floor(state.villagers),
    buildings: state.buildings,
    queue: state.queue.map((q) => ({ ...q, remaining: Math.max(0, Math.ceil((q.end - now) / 1000)) })),
    buildSlots: buildSlots(state),
    army: state.army,
    unitLevels: state.unitLevels,
    armyPower: armyPower(state, now),
    hero: heroView(state.hero, bo, now, state),
    heroRoster: (state.heroRoster || []).map((h) => heroView(h, null, now, state)),
    inventory: state.inventory || [],
    tavern: tavernView(state, now),
    craftCost: craftCost(state.level),
    unitCosts: Object.fromEntries(Object.keys(state.army).map((u) => [u, unitCost(u, bo)])),
    research: state.research || {},
    researchQueue: state.researchQueue ? { ...state.researchQueue, remaining: Math.max(0, Math.ceil((state.researchQueue.end - now) / 1000)) } : null,
    researchPreview: researchPreview(state, now),
    season: { id: seasonOf(now), ...SEASONS[seasonOf(now)] },
    worldEvent: worldEventOf(now),
    citadel: (({ sovereign, target, ...c }) => ({ ...c, sovereign: { name: sovereign.name, icon: sovereign.icon, hp: sovereign.hp, atk: sovereign.atk, def: sovereign.def } }))(citadelInfo(state, now)),
    chronicle: (state.chronicle || []).slice(-60).reverse(),
    feats: state.feats || [],
    pvp: { ...(state.pvp || {}), shieldFor: Math.max(0, Math.ceil(((state.pvp?.shieldUntil || 0) - now) / 1000)) },
    alliance: state.alliance || null,
    onboarding: state.onboarding ? { step: state.onboarding.step, name: ONBOARDING_STEPS[state.onboarding.step] || null, done: !!state.onboarding.done } : null,
    login: state.login ? { streak: state.login.streak, claimable: state.login.claimedDay !== state.login.lastDay, rewards: LOGIN_REWARDS } : null,
    freeChestIn: Math.max(0, Math.ceil(((state.freeChestAt || 0) - now) / 1000)),
    ads: adsView(state, now),
    unlocks: { alliance: GAME.allianceLevel, titan: GAME.titanLevel, pvp: GAME.pvpLevel },
    profile: state.profile || null,
    allianceBonus: state.allianceBonus || {},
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
    exploration: explorationView(state, now),
    royal: royalView(state, now),
    pendingRaid: state.pendingRaid ? { power: state.pendingRaid.power, army: state.pendingRaid.army, eta: Math.max(0, Math.ceil((state.pendingRaid.at - now) / 1000)) } : null,
    merchantOffer: state.merchantOffer ? { ...state.merchantOffer, remaining: Math.max(0, Math.ceil((state.merchantOffer.expires - now) / 1000)) } : null,
    tutorialDone: state.tutorialDone,
  };
}

/** Vue d'un héros (actif ou en réserve). */
function heroView(h, bo, now, state) {
  return {
    id: h.id, name: h.name, cls: h.cls, level: h.level, xp: h.xp, xpNext: heroXpToNext(h.level), levelCap: heroLevelCap(state),
    points: h.points, talents: h.talents, equip: h.equip, appearance: h.appearance,
    stats: heroStats(h, bo), aura: heroAura(h.level), skills: heroSkills(h),
    woundedFor: Math.max(0, Math.ceil(((h.woundedUntil || 0) - now) / 1000)),
    resetCost: talentResetCost(h),
  };
}

/** Coût et durée du prochain niveau de chaque technologie. */
function researchPreview(state, now) {
  const out = {};
  for (const id of Object.keys(RESEARCH_IDS())) {
    const lvl = (state.research?.[id] || 0) + 1;
    out[id] = { cost: researchCost(id, lvl), time: researchTime(id, lvl, state, now) };
  }
  return out;
}
