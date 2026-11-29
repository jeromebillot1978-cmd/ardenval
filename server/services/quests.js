/**
 * ============================================================================
 *  Quêtes (principales, secondaires, quotidiennes), succès et progression
 * ============================================================================
 */
import {
  MAIN_QUESTS, SIDE_QUESTS, DAILY_QUEST_POOL, ACHIEVEMENTS, RESOURCES, RELICS, GAME, RESOURCE_INFO, FEATS,
} from '../../public/shared/gameData.js';
import { armyPower, xpToNext } from '../../public/shared/rules.js';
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

/** Texte lisible d'une récompense. */
export function rewardText(reward) {
  const parts = RESOURCES.filter((r) => reward[r]).map((r) => `${Math.round(reward[r])} ${RESOURCE_INFO[r].name}`);
  if (reward.xp) parts.push(`${reward.xp} XP`);
  if (reward.relic) parts.push(`relique « ${RELICS[reward.relic].name} »`);
  if (reward.title) parts.push(`titre « ${reward.title} »`);
  return parts.join(', ');
}

/** Ajoute une entrée à la chronique du royaume (200 entrées conservées). */
export function chronicle(state, icon, text, at = Date.now()) {
  state.chronicle = state.chronicle || [];
  state.chronicle.push({ at, icon, text });
  if (state.chronicle.length > 200) state.chronicle.splice(0, state.chronicle.length - 200);
}

/* -------------------------------------------------------------------------- */
/*  Expérience et niveaux                                                      */
/* -------------------------------------------------------------------------- */
/** Ajoute de l'XP et gère les montées de niveau (avec cadeau). */
export function addXp(state, amount, ctx) {
  if (!amount || state.level >= GAME.maxLevel) return;
  state.xp += Math.round(amount);
  while (state.level < GAME.maxLevel && state.xp >= xpToNext(state.level)) {
    state.xp -= xpToNext(state.level);
    state.level += 1;
    state.stats.level = state.level;
    const L = state.level;
    const gift = { wood: 60 * L, stone: 60 * L, food: 60 * L, iron: L >= 5 ? 20 * L : 0, gold: 40 * L, crystal: L >= 10 ? Math.round(L / 2) : 0 };
    for (const r of RESOURCES) state.resources[r] += gift[r] || 0;
    ctx.notify('success', `⭐ Niveau ${L} !`, `Votre renommée grandit. Cadeau des vassaux : ${rewardText(gift)}.`);
    if (L % 5 === 0) chronicle(state, '⭐', `Le royaume atteint le niveau ${L} : sa renommée s’étend au-delà des brumes.`);
  }
  if (state.level >= GAME.maxLevel) state.xp = 0;
}

/**
 * Accorde une récompense : ressources (non plafonnées), XP, relique, titre.
 * Une relique déjà possédée est convertie en 2 000 or.
 */
export function grant(state, reward, ctx) {
  for (const r of RESOURCES) if (reward[r]) state.resources[r] += reward[r];
  if (reward.relic) {
    if (state.relics.includes(reward.relic)) state.resources.gold += 2000;
    else {
      state.relics.push(reward.relic);
      const rel = RELICS[reward.relic];
      ctx?.notify('achievement', `${rel.icon} Relique obtenue : ${rel.name}`, rel.desc);
    }
  }
  if (reward.title && !state.titles.includes(reward.title)) state.titles.push(reward.title);
  if (reward.xp && ctx) addXp(state, reward.xp, ctx);
}

/* -------------------------------------------------------------------------- */
/*  Objectifs                                                                  */
/* -------------------------------------------------------------------------- */
function goalValue(state, g, now) {
  switch (g.type) {
    case 'building': return state.buildings[g.target] || 0;
    case 'units': return state.army[g.target] || 0;
    case 'stat': return state.stats[g.target] || 0;
    case 'level': return state.level;
    case 'power': return armyPower(state, now);
    case 'forge': return Math.max(0, ...Object.values(state.unitLevels || {}));
    default: return 0;
  }
}

/** Progression d'une quête : objectifs détaillés et état global. */
export function questProgress(state, quest, now = Date.now()) {
  const goals = quest.goals.map((g) => {
    const v = goalValue(state, g, now);
    return { ...g, progress: Math.min(v, g.value), done: v >= g.value };
  });
  return { goals, done: goals.every((g) => g.done) };
}

/* -------------------------------------------------------------------------- */
/*  Quêtes quotidiennes                                                        */
/* -------------------------------------------------------------------------- */
export function rollDaily(state, playerId, now) {
  const date = todayKey(now);
  const rand = mulberry32(hashString(`${playerId}:${date}`));
  const pool = [...DAILY_QUEST_POOL];
  const picked = [];
  while (picked.length < 3 && pool.length) picked.push(pool.splice(Math.floor(rand() * pool.length), 1)[0].id);
  state.daily = { date, quests: picked, counters: {}, claimed: [] };
}
export function ensureDaily(state, playerId, now) {
  if (!state.daily || state.daily.date !== todayKey(now)) rollDaily(state, playerId, now);
}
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

/* -------------------------------------------------------------------------- */
/*  Vue et réclamation                                                         */
/* -------------------------------------------------------------------------- */
export function questsView(state, now) {
  const main = MAIN_QUESTS[state.mainQuestIndex];
  return {
    main: main ? { ...main, ...questProgress(state, main, now), index: state.mainQuestIndex, total: MAIN_QUESTS.length } : null,
    side: SIDE_QUESTS.map((q) => ({ ...q, ...questProgress(state, q, now), claimed: state.sideClaimed.includes(q.id) })),
    daily: dailyView(state),
  };
}

export function claimQuest(state, kind, id, ctx, now) {
  if (kind === 'main') {
    const quest = MAIN_QUESTS[state.mainQuestIndex];
    if (!quest || quest.id !== id) throw new GameError('Cette quête n’est pas la quête en cours.');
    if (!questProgress(state, quest, now).done) throw new GameError('Objectifs non atteints.');
    state.mainQuestIndex += 1;
    ctx.notify('quest', `📜 Chapitre ${quest.chapter} accompli : ${quest.title}`, `Récompense : ${rewardText(quest.reward)}.`);
    grant(state, quest.reward, ctx);
    return quest.reward;
  }
  if (kind === 'side') {
    const quest = SIDE_QUESTS.find((q) => q.id === id);
    if (!quest) throw new GameError('Quête introuvable.');
    if (state.sideClaimed.includes(id)) throw new GameError('Récompense déjà réclamée.');
    if (!questProgress(state, quest, now).done) throw new GameError('Objectifs non atteints.');
    state.sideClaimed.push(id);
    ctx.notify('quest', `🗒️ Quête secondaire : ${quest.title}`, `Récompense : ${rewardText(quest.reward)}.`);
    grant(state, quest.reward, ctx);
    return quest.reward;
  }
  if (kind === 'daily') {
    const q = dailyView(state).find((d) => d.id === id);
    if (!q) throw new GameError('Quête quotidienne introuvable.');
    if (q.claimed) throw new GameError('Récompense déjà réclamée.');
    if (!q.done) throw new GameError('Objectif non atteint.');
    state.daily.claimed.push(id);
    ctx.notify('quest', `☀️ Quête du jour : ${q.title}`, `Récompense : ${rewardText(q.reward)}.`);
    grant(state, q.reward, ctx);
    return q.reward;
  }
  throw new GameError('Type de quête inconnu.');
}

/** Débloque automatiquement les succès atteints. */
export function checkAchievements(state, ctx) {
  state.stats.level = state.level;
  for (const a of ACHIEVEMENTS) {
    if (state.achievements.includes(a.id)) continue;
    if ((state.stats[a.stat] || 0) >= a.value) {
      state.achievements.push(a.id);
      ctx.notify('achievement', `🏅 Succès : ${a.icon} ${a.title}`, `${a.desc} Récompense : ${rewardText(a.reward)}.`);
      grant(state, a.reward, ctx);
    }
  }
  // Hauts faits (succès secrets) : accordent aussi un titre honorifique.
  state.feats = state.feats || [];
  for (const f of FEATS) {
    if (state.feats.includes(f.id)) continue;
    if ((state.stats[f.stat] || 0) >= f.value) {
      state.feats.push(f.id);
      grant(state, { ...f.reward, title: f.title }, ctx);
      ctx.notify('achievement', `🏆 Haut fait : ${f.icon} ${f.title}`, `${f.desc} Titre obtenu. Récompense : ${rewardText(f.reward)}.`);
      chronicle(state, f.icon, `Haut fait accompli : « ${f.title} ».`);
    }
  }
}

/** Notifie (une seule fois) qu'une quête principale est prête à être réclamée. */
export function checkMainQuestReady(state, ctx, now) {
  const quest = MAIN_QUESTS[state.mainQuestIndex];
  if (!quest || state.mainQuestNotified === quest.id) return;
  if (questProgress(state, quest, now).done) {
    state.mainQuestNotified = quest.id;
    ctx.notify('quest', 'Objectif atteint !', `« ${quest.title} » est terminée : réclamez votre récompense dans l’onglet Quêtes.`);
  }
}
