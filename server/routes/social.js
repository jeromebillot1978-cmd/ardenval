/**
 * Routes « sociales » et d'information :
 *  GET  /api/poll?after=ID        état à jour + nouvelles notifications (suivi en direct)
 *  GET  /api/leaderboard          classement des joueurs
 *  GET  /api/reports              rapports de bataille
 *  GET  /api/notifications        historique des notifications
 *  POST /api/notifications/read   tout marquer comme lu
 */
import { Router } from 'express';
import { tx } from '../db.js';
import * as repo from '../repo.js';
import { requireAuth } from '../middleware/auth.js';
import { withKingdom } from '../services/kingdomStore.js';
import { evolveBots } from '../seed.js';
import { ah } from '../utils/async.js';
import { track, adminStats, ADMINS } from '../services/analytics.js';
import { GameError } from '../utils/errors.js';
import { scrubUGC } from '../utils/profanity.js';

const router = Router();
router.use(requireAuth);

/**
 * Suivi « temps réel » compatible serverless : le navigateur interroge cette
 * route toutes les quelques secondes. Elle fait avancer le royaume (événements,
 * raids, fins de chantier) et renvoie les notifications créées depuis `after`.
 */
router.get('/poll', ah(async (req, res) => {
  const after = Math.max(0, Number(req.query.after) || 0);
  const { state } = await withKingdom(req.player.id);
  const out = await tx(async (db) => ({
    notifications: after ? await repo.notifsAfter(db, req.player.id, after) : [],
    lastId: await repo.lastNotifId(db, req.player.id),
    unread: await repo.unreadCount(db, req.player.id),
  }));
  res.json({ state, ...out });
}));

router.get('/leaderboard', ah(async (req, res) => {
  await evolveBots();
  const out = await tx(async (db) => ({
    rows: (await repo.leaderboard(db, 50)).map((r, i) => ({
      rank: i + 1, name: r.name, username: r.username, score: r.score, isBot: !!r.is_bot, me: r.player_id === req.player.id,
    })),
    myRank: await repo.rankOf(db, req.player.id),
    total: await repo.countKingdoms(db),
  }));
  res.json(scrubUGC(out));
}));

router.get('/reports', ah(async (req, res) => {
  const rows = await tx((db) => repo.reportsByPlayer(db, req.player.id, 30));
  res.json({ reports: rows.map((r) => ({ ...r, data: JSON.parse(r.data) })) });
}));

router.get('/notifications', ah(async (req, res) => {
  const out = await tx(async (db) => ({
    notifications: await repo.notifsByPlayer(db, req.player.id, 60),
    unread: await repo.unreadCount(db, req.player.id),
  }));
  res.json(out);
}));

router.post('/notifications/read', ah(async (req, res) => {
  await tx((db) => repo.markRead(db, req.player.id));
  res.json({ ok: true });
}));

/**
 * Analytics envoyées par le navigateur : durée de session et événements publicitaires.
 * Liste blanche stricte de types, valeurs courtes.
 */
const CLIENT_EVENTS = new Set(['ad_request', 'ad_error', 'tutorial_view', 'platform']);
router.post('/track', ah(async (req, res) => {
  const now = Date.now();
  const kind = String(req.body?.kind || '');
  const value = String(req.body?.value ?? '').slice(0, 40);
  const session = String(req.body?.session || '').replace(/[^a-z0-9]/gi, '').slice(0, 32);
  try {
    await tx(async (db) => {
      if (session.length >= 8) await repo.upsertSession(db, session, req.player.id, now);
      if (CLIENT_EVENTS.has(kind)) await track(db, req.player.id, kind, value, now);
    });
  } catch (e) { console.warn('[track]', e.message); } // les statistiques ne doivent jamais gêner le jeu
  res.json({ ok: true });
}));

/** Tableau de bord des statistiques (administrateurs uniquement). */
router.get('/admin/stats', ah(async (req, res) => {
  if (!ADMINS.includes(String(req.player.username).toLowerCase())) throw new GameError('Réservé à l’administrateur.', 403);
  res.json(await tx((db) => adminStats(db)));
}));

export default router;
