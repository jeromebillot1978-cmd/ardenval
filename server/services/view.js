/**
 * Construit la « vue publique » d'un royaume envoyée au navigateur :
 * état brut + valeurs calculées (productions, capacités, progression des
 * quêtes, carte avec brouillard…). Le client n'a ainsi rien à deviner.
 */
import { MAIN_QUESTS } from '../../public/shared/gameData.js';
import {
  productionRates, storageCap, popCap, population, buildSlots, armyPower,
  computeScore, wallBonus, marketEfficiency,
} from '../../public/shared/rules.js';
import { publicMap } from './map.js';
import { mainQuestProgress, dailyView } from './quests.js';

export function publicState(state, now) {
  const quest = MAIN_QUESTS[state.mainQuestIndex];
  const rates = productionRates(state);
  return {
    serverTime: now,
    name: state.name,
    resources: roundRes(state.resources),
    rates: { wood: rates.wood, stone: rates.stone, food: rates.food, gold: rates.gold },
    rateDetail: rates.detail,
    storageCap: storageCap(state),
    popCap: popCap(state),
    population: population(state),
    villagers: Math.floor(state.villagers),
    buildings: state.buildings,
    queue: state.queue.map((q) => ({ ...q, remaining: Math.max(0, Math.ceil((q.end - now) / 1000)) })),
    buildSlots: buildSlots(state),
    army: state.army,
    unitLevels: state.unitLevels,
    armyPower: armyPower(state),
    bonuses: state.bonuses,
    wallBonus: wallBonus(state),
    marketEfficiency: marketEfficiency(state),
    score: computeScore(state),
    stats: state.stats,
    mainQuest: quest ? { ...quest, ...mainQuestProgress(state, quest), index: state.mainQuestIndex, total: MAIN_QUESTS.length } : null,
    dailyQuests: dailyView(state),
    achievements: state.achievements,
    map: publicMap(state.map, now),
    pendingRaid: state.pendingRaid ? { power: state.pendingRaid.power, army: state.pendingRaid.army, eta: Math.max(0, Math.ceil((state.pendingRaid.at - now) / 1000)) } : null,
    merchantOffer: state.merchantOffer ? { ...state.merchantOffer, remaining: Math.max(0, Math.ceil((state.merchantOffer.expires - now) / 1000)) } : null,
    tutorialDone: state.tutorialDone,
  };
}

function roundRes(r) {
  return { wood: Math.floor(r.wood), stone: Math.floor(r.stone), food: Math.floor(r.food), gold: Math.floor(r.gold) };
}
