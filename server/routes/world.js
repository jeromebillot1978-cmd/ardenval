/**
 * Routes multijoueur (toutes authentifiées) :
 *  Alliances  GET /api/world/alliances · GET /api/world/alliance · POST create|join|leave|member|request|settings|diplomacy|donate
 *  Chat       GET /api/world/chat?channel=world|alliance&after=ID · POST /api/world/chat
 *  Ventes     GET /api/world/auctions · POST auction/list|buy|cancel
 *  Conquête   GET /api/world/overview (territoires + titan + cibles) · POST territory/attack|reinforce · titan/attack · pvp/attack
 */
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { withKingdom } from '../services/kingdomStore.js';
import * as mp from '../services/multiplayer.js';
import * as cq from '../services/conquest.js';
import * as repo from '../repo.js';
import { tx } from '../db.js';
import { ah } from '../utils/async.js';
import { scrubUGC } from '../utils/profanity.js';

const router = Router();
router.use(requireAuth);
const act = (fn) => ah(async (req, res) => {
  res.json(await withKingdom(req.player.id, (state, ctx, now, db) => fn(db, req.player.id, state, req.body || {}, now, ctx, req)));
});

/* ------------------------------- Alliances ------------------------------- */
router.get('/alliances', ah(async (req, res) => {
  const rows = await tx((db) => repo.allianceList(db, 50));
  res.json(scrubUGC({ alliances: rows.map((a, i) => ({ rank: i + 1, id: a.id, name: a.name, tag: a.tag, description: a.description, open: !!a.open, members: Number(a.members), score: Number(a.score) })) }));
}));
router.get('/alliance', ah(async (req, res) => res.json(scrubUGC({ alliance: await tx((db) => mp.allianceDetails(db, req.player.id)) }))));
router.post('/alliance/create', act((db, pid, s, b, now, ctx) => mp.createAlliance(db, pid, s, b, now, ctx)));
router.post('/alliance/join', act((db, pid, s, b, now, ctx) => mp.joinAlliance(db, pid, s, Number(b.id), now, ctx)));
router.post('/alliance/leave', act((db, pid, s, b, now, ctx) => mp.leaveAlliance(db, pid, s, now, ctx)));
router.post('/alliance/member', act((db, pid, s, b, now) => mp.manageMember(db, pid, s, b, now)));
router.post('/alliance/request', act((db, pid, s, b, now) => mp.answerRequest(db, pid, b, now)));
router.post('/alliance/settings', act((db, pid, s, b) => mp.updateSettings(db, pid, b)));
router.post('/alliance/diplomacy', act((db, pid, s, b, now) => mp.setDiplomacy(db, pid, b, now)));
router.post('/alliance/donate', act((db, pid, s, b, now, ctx) => mp.donate(db, pid, s, b, now, ctx)));

/* --------------------------------- Chat ---------------------------------- */
// Chat désactivé par la plateforme (CrazyGames « disableChat ») : le
// navigateur envoie l'en-tête X-Chat-Disabled ; rien n'est lu ni publié.
const chatOff = (req) => req.get('X-Chat-Disabled') === '1';
router.get('/chat', ah(async (req, res) => {
  if (chatOff(req)) return res.json({ messages: [], disabled: true });
  const messages = await tx((db) => mp.readChat(db, req.player.id, String(req.query.channel || 'world'), req.query.after));
  res.json({ messages });
}));
router.post('/chat', (req, res, next) => (chatOff(req) ? res.status(403).json({ error: 'Le chat est désactivé.' }) : next()), act((db, pid, s, b, now) => mp.postChat(db, pid, s, b, now)));

/* ---------------------------- Hôtel des ventes --------------------------- */
router.get('/auctions', ah(async (req, res) => res.json(scrubUGC({ auctions: await tx((db) => mp.auctionsView(db, req.player.id, Date.now())) }))));
router.post('/auction/list', act((db, pid, s, b, now, ctx) => mp.listAuction(db, pid, s, b, now, ctx)));
router.post('/auction/buy', act((db, pid, s, b, now, ctx) => mp.buyAuction(db, pid, s, b.id, now, ctx)));
router.post('/auction/cancel', act((db, pid, s, b, now) => mp.cancelAuction(db, pid, b.id, now)));

/* -------------------------------- Conquête ------------------------------- */
router.get('/overview', act(async (db, pid, s, b, now) => ({
  territories: scrubUGC(await cq.territoriesView(db, s, now)),
  titan: scrubUGC(await cq.titanView(db, pid, s, now)),
  targets: scrubUGC(await cq.pvpTargets(db, pid, s)),
})));
router.post('/territory/attack', act((db, pid, s, b, now, ctx) => cq.attackTerritory(db, pid, s, b, now, ctx)));
router.post('/territory/reinforce', act((db, pid, s, b, now, ctx) => cq.reinforceTerritory(db, pid, s, b, now, ctx)));
router.post('/titan/attack', act((db, pid, s, b, now, ctx) => cq.attackTitan(db, pid, s, b, now, ctx)));
router.post('/pvp/attack', act((db, pid, s, b, now, ctx) => cq.attackPlayer(db, pid, s, b, now, ctx)));

export default router;
