/**
 * ============================================================================
 *  Pierres des énigmes : questions de culture générale, d'histoire,
 *  de stratégie et de logique, en 3 niveaux de difficulté.
 * ============================================================================
 *  - La question est tirée au sort à la première visite et mémorisée sur la
 *    case (pas de relance en rechargeant la page).
 *  - Une seule tentative par pierre. Les bonnes réponses ne quittent jamais
 *    le serveur avant que le joueur ait répondu.
 *  - Bonne réponse : ressources + XP (×1 / ×1,8 / ×3 selon la difficulté).
 *  - Mauvaise réponse : petit malus (une ressource, au plus ~5 %).
 * ============================================================================
 */
import { QUESTIONS, CATEGORIES } from '../data/questions.js';
import { RESOURCES, RESOURCE_INFO } from '../../public/shared/gameData.js';
import { generateQuestion } from './questgen.js';
import { bonuses } from '../../public/shared/rules.js';
import { GameError } from '../utils/errors.js';
import { bump, addXp, rewardText } from './quests.js';

const DIFF_MULT = { 1: 1, 2: 1.8, 3: 3 };
const DIFF_NAME = { 1: 'Facile', 2: 'Moyenne', 3: 'Difficile' };

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Version publique (sans la réponse) d'une question tirée. */
const questionOf = (quiz) => quiz.gen || QUESTIONS.find((x) => x.id === quiz.qid);
function publicQuiz(quiz, tile) {
  const q = questionOf(quiz);
  return { id: q.id, category: CATEGORIES[q.cat], difficulty: q.diff, difficultyName: DIFF_NAME[q.diff], question: q.q, choices: quiz.order, level: tile.lvl };
}

/** Récompense potentielle d'une énigme (affichée avant de répondre). */
export function riddleReward(level, diff, state, now) {
  const m = DIFF_MULT[diff] * (1 + level * 0.25) * (1 + bonuses(state, now).riddle);
  return { wood: Math.round(60 * m), stone: Math.round(50 * m), food: Math.round(60 * m), gold: Math.round(30 * m), xp: Math.round(30 * DIFF_MULT[diff] * (1 + level / 8)) };
}

/** Ouvre l'énigme d'une case (tire la question si besoin). */
export function openRiddle(state, tileState, tile) {
  if (tileState.done) throw new GameError('Cette pierre est restée muette : vous y avez déjà répondu.');
  if (!tileState.quiz) {
    const seen = new Set(state.riddlesSeen);
    const pool = QUESTIONS.filter((q) => q.diff === tile.diff && !seen.has(q.id));
    // 40 % de questions générées à la volée (100 % quand la banque est épuisée).
    if (!pool.length || Math.random() < 0.4) {
      const g = generateQuestion(tile.diff);
      tileState.quiz = { qid: g.id, gen: g, order: g.c };
    } else {
      const q = pool[Math.floor(Math.random() * pool.length)];
      tileState.quiz = { qid: q.id, order: shuffle(q.c) };
      state.riddlesSeen.push(q.id);
    }
  }
  return publicQuiz(tileState.quiz, tile);
}

/** Vérifie la réponse (texte choisi) et applique bonus ou malus. */
export function answerRiddle(state, tileState, tile, answer, ctx, now) {
  if (tileState.done) throw new GameError('Vous avez déjà répondu à cette énigme.');
  if (!tileState.quiz) throw new GameError('Ouvrez d’abord l’énigme.');
  const q = questionOf(tileState.quiz);
  if (!q.c.includes(answer)) throw new GameError('Réponse invalide.');
  tileState.done = true;
  const correct = answer === q.a;
  if (correct) {
    const reward = riddleReward(tile.lvl, q.diff, state, now);
    for (const r of RESOURCES) state.resources[r] += reward[r];
    addXp(state, reward.xp, ctx);
    bump(state, 'riddlesSolved');
    if (q.diff === 3) bump(state, 'hardRiddles');
    ctx.notify('success', '❓ Bonne réponse !', `Le gardien s’incline. Récompense : ${rewardText(reward)}.`);
    return { correct, answer: q.a, why: q.why, reward };
  }
  const lossable = ['wood', 'stone', 'food', 'gold'];
  const res = lossable[Math.floor(Math.random() * lossable.length)];
  const loss = Math.min(Math.round(state.resources[res] * 0.05), 40 * tile.lvl);
  state.resources[res] -= loss;
  bump(state, 'riddlesFailed');
  ctx.notify('warning', '❓ Mauvaise réponse', `Le gardien réclame un tribut : −${loss} ${RESOURCE_INFO[res].name.toLowerCase()}.`);
  return { correct, answer: q.a, why: q.why, penalty: { [res]: loss } };
}
