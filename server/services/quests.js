/**
 * ============================================================================
 *  Quêtes principales, quêtes quotidiennes et succès
 * ============================================================================
 */
import { MAIN_QUESTS, DAILY_QUEST_POOL, ACHIEVEMENTS, RESOURCES } from '../../public/shared/gameData.js';
import { mulberry32, hashString } from '../utils/rng.js';
import { GameError } from '../utils/errors.js';

/** Date du jour (AAAA-MM-JJ, fuseau du serveur) : clé de réinitialisation. */
export function todayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Incrémente une statistique globale ET son compteur quotidien. */
export function bump(state, key, n = 1) {
  state.stats[key] = (state.stats[key] || 0) + n;
  state.daily.counters[key] = (state.daily.counters[key] || 0) + n;
}

/** Ajoute des ressources (récompenses : non plafonnées par l'entrepôt). */
export function grant(state, reward) {
  for (const r of RESOURCES) if (reward[r]) state.resources[r] += reward[r];
}

/** Texte lisible d'une récompense : "200 Or, 100 Bois". */
export function rewardText(reward) {
  const names = { wood: 'Bois', stone: 'Pierre', food: 'Nourriture', gold: 'Or' };
  return RESOURCES.filter((r) => reward[r]).map((r) => `${reward[r]} ${names[r]}`).join(', ');
}

/** Progression d'une quête principale. */
export function mainQuestProgress(state, quest) {
  let progress = 0;
  if (quest.type === 'building') progress = state.buildings[quest.target] || 0;
  else if (quest.type === 'units') progress = state.army[quest.target] || 0;
  else if (quest.type === 'stat') progress = state.stats[quest.target] || 0;
  return { progress: Math.min(progress, quest.value), goal: quest.value, done: progress >= quest.value };
}

/** Tire 3 quêtes quotidiennes, de façon déterministe pour (joueur, jour). */
export function rollDaily(state, playerId, now) {
  const date = todayKey(now);
  const rand = mulberry32(hashString(`${playerId}:${date}`));
  const pool = [...DAILY_QUEST_POOL];
  const picked = [];
  while (picked.length < 3 && pool.length) picked.push(pool.splice(Math.floor(rand() * pool.length), 1)[0].id);
  state.daily = { date, quests: picked, counters: {}, claimed: [] };
}

/** Réinitialise les quêtes quotidiennes au changement de jour. */
export function ensureDaily(state, playerId, now) {
  if (!state.daily || state.daily.date !== todayKey(now)) rollDaily(state, playerId, now);
}

/** Liste détaillée des quêtes quotidiennes du jour. */
export function dailyView(state) {
  return state.daily.quests.map((id) => {
    const q = DAILY_QUEST_POOL.find((d) => d.id === id);
    const progress = Math.min(q.n, state.daily.counters[q.counter] || 0);
    return {
      id, title: q.title, desc: q.desc.replace('{n}', q.n), reward: q.reward,
      progress, goal: q.n, done: progress >= q.n, claimed: state.daily.claimed.includes(id),
    };
  });
}

/** Réclame la récompense d'une quête (principale ou quotidienne). */
export function claimQuest(state, kind, id, ctx) {
  if (kind === 'main') {
    const quest = MAIN_QUESTS[state.mainQuestIndex];
    if (!quest || quest.id !== id) throw new GameError('Cette quête n’est pas la quête en cours.');
    if (!mainQuestProgress(state, quest).done) throw new GameError('Objectif non atteint.');
    grant(state, quest.reward);
    state.mainQuestIndex += 1;
    ctx.notify('quest', `Quête accomplie : ${quest.title}`, `Récompense : ${rewardText(quest.reward)}.`);
    return quest.reward;
  }
  if (kind === 'daily') {
    const q = dailyView(state).find((d) => d.id === id);
    if (!q) throw new GameError('Quête quotidienne introuvable.');
    if (q.claimed) throw new GameError('Récompense déjà réclamée.');
    if (!q.done) throw new GameError('Objectif non atteint.');
    grant(state, q.reward);
    state.daily.claimed.push(id);
    ctx.notify('quest', `Quête du jour : ${q.title}`, `Récompense : ${rewardText(q.reward)}.`);
    return q.reward;
  }
  throw new GameError('Type de quête inconnu.');
}

/** Débloque automatiquement les succès atteints. */
export function checkAchievements(state, ctx) {
  for (const a of ACHIEVEMENTS) {
    if (state.achievements.includes(a.id)) continue;
    if ((state.stats[a.stat] || 0) >= a.value) {
      state.achievements.push(a.id);
      grant(state, a.reward);
      ctx.notify('achievement', `Succès débloqué : ${a.icon} ${a.title}`, `${a.desc} Récompense : ${rewardText(a.reward)}.`);
    }
  }
}

/** Notifie (une seule fois) qu'une quête principale est prête à être réclamée. */
export function checkMainQuestReady(state, ctx) {
  const quest = MAIN_QUESTS[state.mainQuestIndex];
  if (!quest || state.mainQuestNotified === quest.id) return;
  if (mainQuestProgress(state, quest).done) {
    state.mainQuestNotified = quest.id;
    ctx.notify('quest', 'Objectif atteint !', `« ${quest.title} » est terminée : réclamez votre récompense dans l’onglet Quêtes.`);
  }
}
