/**
 * Routes du jeu (toutes protégées par authentification).
 * Chaque route renvoie l'état public à jour : { state, result }.
 */
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { withKingdom } from '../services/kingdomStore.js';
import * as engine from '../services/engine.js';
import { claimQuest } from '../services/quests.js';
import { hashString } from '../utils/rng.js';
import { GameError } from '../utils/errors.js';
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
router.post('/villagers', act((s, b) => engine.recruitVillagers(s, Number(b.count))));
router.post('/recruit', act((s, b, ctx) => engine.recruitUnits(s, String(b.unit), Number(b.count), ctx)));
router.post('/dismiss', act((s, b) => engine.dismissUnits(s, String(b.unit), Number(b.count))));
router.post('/upgrade-unit', act((s, b, ctx) => engine.upgradeUnit(s, String(b.unit), ctx)));

// Commerce
router.post('/trade', act((s, b) => engine.trade(s, String(b.from), String(b.to), Number(b.amount))));
router.post('/merchant', act((s, b, ctx, now) => engine.acceptMerchant(s, now, ctx)));

// Carte
router.post('/explore', act((s, b, ctx) => engine.explore(s, Number(b.x), Number(b.y), ctx)));
router.post('/map-action', act((s, b, ctx, now) => engine.mapAction(s, Number(b.x), Number(b.y), String(b.action), b.army, now, ctx)));

// Quêtes
router.post('/claim', act((s, b, ctx) => claimQuest(s, String(b.kind), String(b.id), ctx)));

// Divers
router.post('/tutorial-done', act((s) => { s.tutorialDone = true; }));
router.post('/rename', act(async (s, b, ctx, now, req, db) => {
  const name = String(b.name || '').trim().slice(0, 40);
  if (name.length < 3) throw new GameError('Nom trop court (3 caractères minimum).');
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
