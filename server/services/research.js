/**
 * Recherche (Académie) : une technologie à la fois, terminée par engine.update().
 */
import { RESEARCH, RESOURCES, RESOURCE_INFO } from '../../public/shared/gameData.js';
import { researchCost, researchTime, researchLock, canAfford, formatDuration } from '../../public/shared/rules.js';
import { GameError, assert } from '../utils/errors.js';
import { bump, addXp, chronicle } from './quests.js';

export function startResearch(state, id, now, ctx) {
  state.research = state.research || {};
  assert(!state.researchQueue, 'Une recherche est déjà en cours.');
  const lock = researchLock(state, id);
  assert(!lock, lock);
  const level = (state.research[id] || 0) + 1;
  const cost = researchCost(id, level);
  if (!canAfford(state.resources, cost)) {
    const missing = RESOURCES.filter((r) => state.resources[r] < (cost[r] || 0))
      .map((r) => `${Math.ceil(cost[r] - state.resources[r])} ${RESOURCE_INFO[r].name.toLowerCase()}`);
    throw new GameError(`Ressources insuffisantes (il manque ${missing.join(', ')}).`);
  }
  for (const r of RESOURCES) state.resources[r] -= cost[r] || 0;
  const sec = researchTime(id, level, state, now);
  state.researchQueue = { id, level, start: now, end: now + sec * 1000 };
  ctx.notify('info', '📜 Recherche lancée', `${RESEARCH[id].icon} ${RESEARCH[id].name} niveau ${level} — fin dans ${formatDuration(sec)}.`);
}

export function cancelResearch(state, ctx) {
  const q = state.researchQueue;
  assert(q, 'Aucune recherche en cours.');
  const cost = researchCost(q.id, q.level);
  for (const r of RESOURCES) state.resources[r] += Math.floor((cost[r] || 0) * 0.8);
  state.researchQueue = null;
  ctx.notify('info', 'Recherche annulée', '80 % des ressources remboursées.');
}

/** Termine la recherche si son heure est passée. */
export function tickResearch(state, now, ctx) {
  const q = state.researchQueue;
  if (!q || q.end > now) return;
  state.research = state.research || {};
  state.research[q.id] = q.level;
  state.researchQueue = null;
  bump(state, 'researchDone');
  addXp(state, Math.round(20 * Math.pow(q.level, 1.2) + 5 * RESEARCH[q.id].academy), ctx);
  ctx.notify('success', '🎓 Recherche terminée', `${RESEARCH[q.id].icon} ${RESEARCH[q.id].name} atteint le niveau ${q.level}.`);
  chronicle(state, '🎓', `Les savants maîtrisent « ${RESEARCH[q.id].name} » (niv. ${q.level}).`, q.end);
}
