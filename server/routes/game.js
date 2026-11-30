/**
 * Routes du jeu (toutes protégées par authentification).
 * Chaque route renvoie l'état public à jour : { state, result }.
 */
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { withKingdom } from '../services/kingdomStore.js';
import * as engine from '../services/engine.js';
import { claimQuest } from '../services/quests.js';
import * as heroes from '../services/heroes.js';
import { startResearch, cancelResearch } from '../services/research.js';
import * as retention from '../services/retention.js';
import * as explo from '../services/exploration.js';
import * as royal from '../services/royal.js';
import { track } from '../services/analytics.js';
import { marketView, tradeMarket } from '../services/market.js';
import { hashString } from '../utils/rng.js';
import { GameError } from '../utils/errors.js';
import { assertCleanName } from '../utils/profanity.js';
import * as repo from '../repo.js';
import { ah } from '../utils/async.js';

const router = Router();
router.use(requireAuth);

/** Fabrique une route : exécute `fn(state, body, ctx, now, req, db)` dans withKingdom. */
const act = (fn) => ah(async (req, res) => {
  const out = await withKingdom(req.player.id, (state, ctx, now, db) => fn(state, req.body || {}, ctx, now, req, db));
  res.json(out);
});

// Lecture de l'état (sert aussi de sauvegarde/rafraîchissement automatique)
router.get('/state', ah(async (req, res) => res.json(await withKingdom(req.player.id))));

// Bâtiments
router.post('/build', act((s, b, ctx, now) => engine.startBuild(s, String(b.building), now, ctx)));
router.post('/build/cancel', act((s, b, ctx) => engine.cancelBuild(s, String(b.building), ctx)));

// Population & armée
router.post('/villagers', act((s, b, ctx, now) => engine.recruitVillagers(s, Number(b.count), now)));
router.post('/recruit', act((s, b, ctx, now) => engine.recruitUnits(s, String(b.unit), Number(b.count), ctx, now)));
router.post('/dismiss', act((s, b) => engine.dismissUnits(s, String(b.unit), Number(b.count))));
router.post('/upgrade-unit', act((s, b, ctx) => engine.upgradeUnit(s, String(b.unit), ctx)));

router.post('/hero/rename', act((s, b) => engine.renameHero(s, b.name)));
router.post('/hero/talent', act((s, b) => heroes.learnTalent(s, String(b.id))));
router.post('/hero/reset-talents', act((s) => heroes.resetTalents(s)));
router.post('/hero/equip', act((s, b) => heroes.equipItem(s, String(b.item))));
router.post('/hero/unequip', act((s, b) => heroes.unequipItem(s, String(b.slot))));
router.post('/hero/salvage', act((s, b, ctx) => heroes.salvageItem(s, String(b.item), ctx)));
router.post('/hero/craft', act((s, b, ctx) => heroes.craftItem(s, String(b.slot), ctx)));
router.post('/hero/appearance', act((s, b) => heroes.setAppearance(s, b.look || {})));
router.post('/hero/class', act((s, b) => heroes.setHeroClass(s, String(b.cls))));
router.post('/hero/switch', act((s, b, ctx, now) => heroes.switchHero(s, String(b.id), now)));
router.post('/hero/dismiss', act((s, b) => heroes.dismissHero(s, String(b.id))));
router.post('/tavern/recruit', act((s, b, ctx, now) => heroes.recruitHero(s, String(b.key), ctx, now)));

// Recherche (Académie)
router.post('/research', act((s, b, ctx, now) => startResearch(s, String(b.id), now, ctx)));
router.post('/research/cancel', act((s, b, ctx) => cancelResearch(s, ctx)));

// Bandes errantes, secrets, fin de jeu
router.post('/warband', act((s, b, ctx, now) => engine.attackWarband(s, String(b.id), b.payload || {}, now, ctx)));
// Exploration (régions, lieux uniques, événements de carte, boss de région, trésors du jour)
router.post('/explo/event', act((s, b, ctx, now) => explo.resolveEvent(s, String(b.id), Number(b.choice), b.payload || {}, now, ctx)));
router.post('/explo/landmark', act((s, b, ctx, now) => explo.landmarkAction(s, Number(b.x), Number(b.y), String(b.action), b.payload || {}, now, ctx)));
router.post('/explo/region-boss', act((s, b, ctx, now) => explo.attackRegionBoss(s, String(b.region), b.payload || {}, now, ctx)));
router.post('/explo/daily-boss', act((s, b, ctx, now) => explo.attackDailyBoss(s, b.payload || {}, now, ctx)));
router.post('/explo/treasure', act((s, b, ctx, now) => explo.collectTreasure(s, Number(b.x), Number(b.y), now, ctx)));
// Événements du Royaume (décisions, emblème, bannière)
router.post('/royal/decide', act((s, b, ctx, now) => royal.decide(s, String(b.uid), Number(b.choice), b.payload || {}, now, ctx)));
router.post('/royal/emblem', act((s, b, ctx, now) => royal.setEmblem(s, b.id ? String(b.id) : null, now)));
router.post('/royal/banner', act((s, b, ctx, now) => royal.setBanner(s, b.id ? String(b.id) : null, now)));
router.post('/secret', act((s, b, ctx, now) => engine.discoverSecret(s, Number(b.x), Number(b.y), now, ctx)));
router.post('/citadel', act((s, b, ctx, now) => engine.attackCitadel(s, b.payload || {}, now, ctx)));

// Marché à prix dynamiques (cours partagés entre tous les joueurs)
router.get('/market', act((s, b, ctx, now, req, db) => marketView(db, s, now)));
router.post('/market', act(async (s, b, ctx, now, req, db) => {
  const out = await tradeMarket(db, s, String(b.res), String(b.side), Number(b.qty), now);
  s.stats.trades = (s.stats.trades || 0) + 1;
  s.daily.counters.trades = (s.daily.counters.trades || 0) + 1;
  return { ...out, market: await marketView(db, s, now) };
}));
router.post('/merchant', act((s, b, ctx, now) => engine.acceptMerchant(s, now, ctx)));

// Carte
router.post('/explore', act((s, b, ctx, now) => engine.explore(s, Number(b.x), Number(b.y), now, ctx)));
router.post('/map-action', act((s, b, ctx, now) => engine.mapAction(s, Number(b.x), Number(b.y), String(b.action), b.payload || {}, now, ctx)));

// Quêtes
router.post('/claim', act((s, b, ctx, now) => {
  const reward = claimQuest(s, String(b.kind), String(b.id), ctx, now);
  retention.rememberClaim(s, String(b.id), reward, now);
  return reward;
}));

// Premières minutes, cadeaux et coffres
router.post('/onboarding', act(async (s, b, ctx, now, req, db) => {
  const before = s.onboarding?.step;
  const out = retention.onboardingAction(s, b, now, ctx);
  const ob = s.onboarding;
  if (ob.step !== before) await track(db, req.player.id, 'tutorial_step', retention.ONBOARDING_STEPS[before], now);
  if (b.action === 'skip') await track(db, req.player.id, 'tutorial_skip', ob.skipped, now);
  else if (ob.done && before !== ob.step) await track(db, req.player.id, 'tutorial_done', ob.times.chest, now);
  return out;
}));
router.post('/daily-gift', act((s, b, ctx, now) => retention.claimLogin(s, now, ctx)));
router.post('/chest', act((s, b, ctx, now) => retention.claimFreeChest(s, now, ctx)));

// Récompenses vidéo (publicités récompensées CrazyGames)
router.post('/ad-reward', act(async (s, b, ctx, now, req, db) => {
  const out = retention.adReward(s, b, now, ctx);
  await track(db, req.player.id, 'ad_reward', String(b.kind), now);
  return out;
}));

// Divers
router.post('/tutorial-done', act((s) => { s.tutorialDone = true; }));
router.post('/rename', act(async (s, b, ctx, now, req, db) => {
  const name = String(b.name || '').trim().slice(0, 40);
  if (name.length < 3) throw new GameError('Nom trop court (3 caractères minimum).');
  assertCleanName(name, GameError);
  s.name = name;
  await repo.renameKingdom(db, req.player.id, name);
}));

/** Recommencer une partie : nouveau royaume, nouvelle carte. */
router.post('/reset', act((s, b, ctx, now, req) => {
  const fresh = engine.createKingdom(req.player.id, s.name, hashString(`${req.player.id}:${now}`), now);
  fresh.tutorialDone = true;
  for (const k of Object.keys(s)) delete s[k];
  Object.assign(s, fresh);
}));

export default router;
