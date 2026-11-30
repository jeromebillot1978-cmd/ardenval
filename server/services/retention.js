/**
 * ============================================================================
 *  Rétention et monétisation (CrazyGames)
 * ============================================================================
 *  • Tutoriel guidé des premières minutes (5 étapes, ~60 s) :
 *      cadeau de bienvenue (< 30 s) → construction guidée (5 s) → recrutement
 *      → première bataille (< 2 min) → première énigme (< 90 s) → coffre final.
 *  • Cadeau de connexion quotidien (série de 7 jours, le 7ᵉ jour est un coffre).
 *  • Coffre gratuit toutes les 4 h ; coffre bonus par vidéo toutes les 30 min.
 *  • Récompenses vidéo (publicités récompensées UNIQUEMENT, jamais imposées) :
 *      double · chest · speedup · revive · key · boost — avec plafonds quotidiens.
 *    Le serveur ne fait pas confiance au client : chaque récompense est
 *    plafonnée, limitée dans le temps et à usage unique.
 * ============================================================================
 */
import { ensureExploration } from './exploration.js';
import { GAME, RESOURCES, UNITS, BUILDINGS } from '../../public/shared/gameData.js';
import { buildingCost, formatDuration, bonuses } from '../../public/shared/rules.js';
import { GameError, assert } from '../utils/errors.js';
import { bump, grant, rewardText, addXp, todayKey, chronicle } from './quests.js';
import { simulateBattle, playerSide, enemySide, applyLosses } from './combat.js';
import { generateQuestion } from './questgen.js';
import { maybeDropItem, rollItem, giveItem } from './heroes.js';

const scaleL = (state) => Math.max(1, state.level || 1);
const res = (state, k) => ({
  wood: Math.round(150 * k * Math.pow(1.12, scaleL(state) - 1)), stone: Math.round(120 * k * Math.pow(1.12, scaleL(state) - 1)),
  food: Math.round(150 * k * Math.pow(1.12, scaleL(state) - 1)), gold: Math.round(80 * k * Math.pow(1.12, scaleL(state) - 1)),
});

/* -------------------------------------------------------------------------- */
/*  Tutoriel guidé des premières minutes                                       */
/* -------------------------------------------------------------------------- */
// Le combat jouable vient en 2ᵉ : le joueur joue vraiment dès les 15 premières secondes.
export const ONBOARDING_STEPS = ['gift', 'battle', 'build', 'recruit', 'riddle', 'chest'];

export function ensureOnboarding(state, now) {
  if (!state.onboarding) {
    // Les anciennes parties (déjà avancées) n'ont pas de tutoriel.
    const veteran = (state.level || 1) > 2 || (state.stats?.battlesWon || 0) > 0;
    state.onboarding = veteran ? { step: ONBOARDING_STEPS.length, done: true, startedAt: now, times: {} } : { step: 0, done: false, startedAt: now, times: {} };
  }
  const ob = state.onboarding;
  // Étapes validées automatiquement par l'état du royaume.
  if (!ob.done && ONBOARDING_STEPS[ob.step] === 'build' && (state.buildings.sawmill || 0) >= 2) advance(state, now);
  if (!ob.done && ONBOARDING_STEPS[ob.step] === 'recruit' && (state.army.archer || 0) + (state.army.peasant || 0) >= 5) advance(state, now);
  return ob;
}
function advance(state, now, ctx) {
  const ob = state.onboarding;
  ob.times[ONBOARDING_STEPS[ob.step]] = Math.round((now - ob.startedAt) / 1000);
  ob.step += 1;
  if (ob.step >= ONBOARDING_STEPS.length) ob.done = true;
  void ctx;
}

/** Actions du tutoriel : claim · battle · riddle-open · riddle-answer · skip. */
export function onboardingAction(state, body, now, ctx) {
  const ob = ensureOnboarding(state, now);
  const action = String(body.action || '');
  if (action === 'skip') {
    ob.done = true; ob.skipped = ONBOARDING_STEPS[ob.step] || 'end';
    return { skipped: true };
  }
  assert(!ob.done, 'Le tutoriel est terminé.');
  const step = ONBOARDING_STEPS[ob.step];
  if (step === 'gift' && action === 'claim') {
    const gift = { wood: 400, stone: 300, food: 400, gold: 300, xp: 40 };
    grant(state, gift, ctx);
    advance(state, now, ctx);
    ctx.notify('success', '🎁 Cadeau de bienvenue', `Le conseil du royaume vous offre ${rewardText(gift)}.`);
    return { reward: gift };
  }
  // Combat jouable du tutoriel : une courte arène en vue de côté (3 brigands).
  if (step === 'battle' && action === 'battle-start') {
    const bo = bonuses(state, now);
    ob.run = { id: Math.random().toString(36).slice(2, 12), at: now };
    return {
      run: {
        id: ob.run.id, kind: 'tutorial', lvl: 1, seed: (state.map.seed ^ 0x7a11) >>> 0, name: 'Les pillards aux portes',
        hero: { name: state.hero.name, level: state.hero.level || 1, cls: state.hero.cls, appearance: state.hero.appearance,
          atk: (bo.atk || 0) + (bo.heroAtk || 0), def: (bo.def || 0) + (bo.heroDef || 0), hp: (bo.hp || 0) + (bo.heroHp || 0) },
        roster: ['brigand'], boss: null,
      },
    };
  }
  if (step === 'battle' && action === 'battle-end') {
    assert(ob.run && body.runId === ob.run.id, 'Partie inconnue ou déjà terminée.');
    const seconds = (now - ob.run.at) / 1000;
    delete ob.run;
    if (body.won !== true || seconds < 4) return { won: false }; // on peut recommencer, sans blessure
    const reward = { gold: 250, food: 200, xp: 60 };
    grant(state, reward, ctx);
    bump(state, 'battlesWon'); bump(state, 'actionWins'); bump(state, 'campsDestroyed');
    state.stats.actionRuns = (state.stats.actionRuns || 0) + 1;
    advance(state, now, ctx);
    ctx.notify('battle', '🏆 Première victoire !', `Les pillards s’enfuient. Butin : ${rewardText(reward)}.`);
    return { won: true, loot: reward, xp: reward.xp, time: Math.round(seconds) };
  }
  if (step === 'battle' && action === 'battle') {
    // Première bataille scénarisée : des pillards aux portes du château.
    const sent = {};
    for (const u of Object.keys(state.army)) if (state.army[u] > 0) sent[u] = state.army[u];
    const result = simulateBattle(playerSide(sent, state, { hero: true, now }), enemySide({ brigand: 3 }));
    applyLosses(state.army, result.attacker.losses);
    const reward = { gold: 250, food: 200, xp: 60 };
    grant(state, reward, ctx);
    result.loot = reward;
    result.winner = 'attacker';
    bump(state, 'battlesWon');
    bump(state, 'campsDestroyed');
    advance(state, now, ctx);
    ctx.report('battle', 'Première bataille — les pillards aux portes', { ...result, perspective: 'attacker', location: { x: 0, y: 0 } });
    ctx.notify('battle', '🏆 Première victoire !', `Les pillards s’enfuient. Butin : ${rewardText(reward)}.`);
    return { battle: result };
  }
  if (step === 'riddle' && action === 'riddle-open') {
    if (!ob.quiz) ob.quiz = generateQuestion(1);
    const { q, c, cat } = ob.quiz;
    return { quiz: { question: q, choices: c, category: cat, difficultyName: 'Facile', level: 1 } };
  }
  if (step === 'riddle' && action === 'riddle-answer') {
    assert(ob.quiz, 'Ouvrez d’abord l’énigme.');
    const correct = String(body.answer) === ob.quiz.a;
    const reward = correct ? { crystal: 10, gold: 200, xp: 50 } : { gold: 80, xp: 20 };
    grant(state, reward, ctx);
    bump(state, correct ? 'riddlesSolved' : 'riddlesFailed');
    const out = { correct, answer: ob.quiz.a, why: ob.quiz.why, reward };
    delete ob.quiz;
    advance(state, now, ctx);
    return { answer: out };
  }
  if (step === 'chest' && action === 'claim') {
    const reward = { ...res(state, 2), crystal: 15, xp: 80 };
    grant(state, reward, ctx);
    const item = giveItem(state, rollItem(Math.max(2, state.level), { rarity: 'rare', slot: 'weapon' }), ctx);
    advance(state, now, ctx);
    chronicle(state, '🎓', 'Le jeune seigneur a fait ses premiers pas : construction, armée, bataille et sagesse.', now);
    ctx.notify('achievement', '🧰 Coffre du débutant', `Tutoriel terminé en ${ob.times.chest} s ! ${rewardText(reward)}${item ? ` et ${item.name}` : ''}.`);
    return { reward, item };
  }
  throw new GameError('Cette étape du tutoriel n’attend pas cette action.');
}

/* -------------------------------------------------------------------------- */
/*  Cadeau de connexion (série de 7 jours)                                     */
/* -------------------------------------------------------------------------- */
const dayBefore = (key) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
export const LOGIN_REWARDS = [
  { day: 1, k: 1, label: 'Ressources' },
  { day: 2, k: 1.5, iron: 100, label: 'Ressources + fer' },
  { day: 3, k: 2, crystal: 5, label: 'Ressources + cristal' },
  { day: 4, k: 2.5, iron: 250, label: 'Grande livraison' },
  { day: 5, k: 3, crystal: 15, label: 'Trésor de cristal' },
  { day: 6, k: 3.5, item: true, label: 'Objet rare' },
  { day: 7, k: 5, crystal: 40, item: true, chest: true, label: 'Coffre royal' },
];
export function tickLogin(state, now) {
  const today = todayKey(now);
  const L = state.login || (state.login = { streak: 0, lastDay: null, claimedDay: null, best: 0 });
  if (L.lastDay !== today) {
    L.streak = L.lastDay === dayBefore(today) ? (L.streak % 7) + 1 : 1;
    L.lastDay = today;
    L.best = Math.max(L.best || 0, L.streak);
  }
  return L;
}
export function claimLogin(state, now, ctx) {
  const L = tickLogin(state, now);
  assert(L.claimedDay !== L.lastDay, 'Le cadeau du jour est déjà réclamé. Revenez demain !');
  L.claimedDay = L.lastDay;
  const def = LOGIN_REWARDS[L.streak - 1];
  const reward = { ...res(state, def.k), ...(def.iron ? { iron: def.iron * Math.ceil(scaleL(state) / 5) } : {}), ...(def.crystal ? { crystal: def.crystal } : {}) };
  grant(state, reward, ctx);
  let item = null;
  if (def.item) item = giveItem(state, rollItem(state.level, { rarity: def.chest ? 'epic' : 'rare' }), ctx);
  bump(state, 'loginGifts');
  ctx.notify('success', `📅 Cadeau du jour ${L.streak}/7`, `${rewardText(reward)}${item ? ` + ${item.name}` : ''}.`);
  return { day: L.streak, reward, item };
}

/* -------------------------------------------------------------------------- */
/*  Coffres                                                                    */
/* -------------------------------------------------------------------------- */
function openChest(state, k, ctx, now, label) {
  const reward = { ...res(state, k), ...(Math.random() < 0.5 ? { crystal: Math.round(3 + scaleL(state) / 4) } : { iron: Math.round(60 * k * Math.pow(1.1, scaleL(state) - 1)) }) };
  grant(state, reward, ctx);
  const item = maybeDropItem(state, state.level, 0.3, ctx, now);
  bump(state, 'chestsOpened');
  ctx.notify('success', `🧰 ${label}`, `${rewardText(reward)}${item ? ` + ${item.name}` : ''}.`);
  return { reward, item };
}
export function claimFreeChest(state, now, ctx) {
  const left = (state.freeChestAt || 0) - now;
  assert(left <= 0, `Prochain coffre gratuit dans ${formatDuration(left / 1000)}.`);
  state.freeChestAt = now + GAME.freeChestSeconds * 1000;
  return openChest(state, 2.5, ctx, now, 'Coffre gratuit');
}

/* -------------------------------------------------------------------------- */
/*  Récompenses vidéo (publicités récompensées)                                */
/* -------------------------------------------------------------------------- */
function adSlot(state, kind, now) {
  const today = todayKey(now);
  if (!state.ads || state.ads.day !== today) state.ads = { day: today, counts: {}, total: state.ads?.total || 0 };
  const used = state.ads.counts[kind] || 0;
  assert(used < GAME.adCaps[kind], 'Limite quotidienne atteinte pour cette récompense. Revenez demain !');
  return () => { state.ads.counts[kind] = used + 1; state.ads.total = (state.ads.total || 0) + 1; bump(state, 'adsWatched'); };
}

/** Disponibilité des récompenses vidéo (pour l'affichage). */
export function adsView(state, now) {
  const today = todayKey(now);
  const counts = state.ads?.day === today ? state.ads.counts : {};
  const left = Object.fromEntries(Object.entries(GAME.adCaps).map(([k, cap]) => [k, cap - (counts[k] || 0)]));
  return {
    left,
    chestIn: Math.max(0, Math.ceil(((state.adChestAt || 0) - now) / 1000)),
    doubleable: state.lastClaim && !state.lastClaim.doubled && now - state.lastClaim.at < 120000 ? { id: state.lastClaim.id, reward: state.lastClaim.reward } : null,
    revivable: state.lastDefeat && !state.lastDefeat.used && now - state.lastDefeat.at < 600000 ? { losses: state.lastDefeat.losses } : null,
    boostFor: Math.max(0, Math.ceil(((state.buffs || []).find((b) => b.id === 'ad_boost')?.until - now) / 1000) || 0),
  };
}

export function adReward(state, body, now, ctx) {
  const kind = String(body.kind || '');
  assert(GAME.adCaps[kind] !== undefined, 'Récompense inconnue.');
  const commit = adSlot(state, kind, now);
  let out;
  switch (kind) {
    case 'double': {
      const c = state.lastClaim;
      assert(c && !c.doubled && now - c.at < 120000, 'Plus de récompense à doubler (2 minutes après la réclamation).');
      c.doubled = true;
      const r = { ...c.reward };
      delete r.relic; delete r.title;
      grant(state, r, ctx);
      ctx.notify('success', '📺 Récompense doublée !', rewardText(r));
      out = { reward: r };
      break;
    }
    case 'chest': {
      assert((state.adChestAt || 0) <= now, `Coffre bonus disponible dans ${formatDuration(((state.adChestAt || 0) - now) / 1000)}.`);
      state.adChestAt = now + GAME.adChestSeconds * 1000;
      out = openChest(state, 2, ctx, now, 'Coffre bonus');
      break;
    }
    case 'speedup': {
      const id = String(body.building || '');
      const q = state.queue.find((x) => x.building === id) || (id === 'research' && state.researchQueue);
      assert(q, 'Aucun chantier à accélérer.');
      const left = q.end - now;
      assert(left > 5000, 'Ce chantier est presque terminé.');
      // Accélération limitée : −50 % du temps restant, au plus 2 h.
      const cut = Math.min(left * 0.5, 2 * 3600 * 1000);
      q.end -= cut; q.start -= cut;
      ctx.notify('success', '📺 Chantier accéléré', `−${formatDuration(cut / 1000)} pour ${id === 'research' ? 'la recherche' : BUILDINGS[id]?.name}.`);
      out = { cut: Math.round(cut / 1000) };
      break;
    }
    case 'revive': {
      const d = state.lastDefeat;
      assert(d && !d.used && now - d.at < 600000, 'Aucune armée à réanimer (10 minutes après une défaite).');
      d.used = true;
      const back = {};
      for (const [u, n] of Object.entries(d.losses)) if (UNITS[u] && n > 0) { back[u] = Math.ceil(n * 0.6); state.army[u] = (state.army[u] || 0) + back[u]; }
      state.hero.woundedUntil = 0;
      ctx.notify('success', '📺 Armée réanimée', `${Object.entries(back).map(([u, n]) => `${n} ${UNITS[u].name.toLowerCase()}`).join(', ') || 'Votre héros'} reprennent les armes ; le héros est soigné.`);
      out = { revived: back };
      break;
    }
    case 'key': {
      // Clé de donjon : les Catacombes du château redonnent leur récompense tout de suite.
      for (const ts of Object.values(state.map.tiles)) if (ts.lastReward) ts.lastReward = 0;
      state.worldBossAt = 0;
      ctx.notify('success', '📺 Clé de donjon', 'Les Catacombes sont à nouveau récompensées et vos troupes peuvent frapper le titan.');
      out = { ok: true };
      break;
    }
    case 'boost': {
      assert(!(state.buffs || []).some((b) => b.id === 'ad_boost' && b.until > now), 'Un bonus ×2 est déjà actif.');
      state.buffs.push({ id: 'ad_boost', title: 'Production ×2', icon: '📺', mods: { prod: 1 }, until: now + 30 * 60000 });
      ctx.notify('success', '📺 Production ×2', 'Toutes vos productions sont doublées pendant 30 minutes.');
      out = { ok: true };
      break;
    }
    case 'scouts': {
      const e = ensureExploration(state, now);
      e.scouts = Math.min(60, e.scouts + 15);
      ctx.notify('success', '📺 Éclaireurs en renfort', '+15 éclaireurs prêts à explorer la brume.');
      out = { scouts: e.scouts };
      break;
    }
    default: throw new GameError('Récompense inconnue.');
  }
  commit();
  return out;
}

/** Mémorise la dernière quête réclamée (pour la doubler par vidéo). */
export function rememberClaim(state, id, reward, now) {
  state.lastClaim = { id, reward, at: now, doubled: false };
}
/** Mémorise les pertes de la dernière défaite (pour la réanimation par vidéo). */
export function rememberDefeat(state, losses, now) {
  const l = {};
  for (const [u, n] of Object.entries(losses || {})) if (UNITS[u] && n > 0) l[u] = n;
  state.lastDefeat = { losses: l, at: now, used: false };
}

void buildingCost; void addXp; void RESOURCES;
