/**
 * Routes « sociales » et d'information :
 *  GET  /api/leaderboard          classement des joueurs
 *  GET  /api/reports              rapports de bataille
 *  GET  /api/notifications        historique des notifications
 *  POST /api/notifications/read   tout marquer comme lu
 *  GET  /api/stream               flux temps réel (SSE)
 */
import { Router } from 'express';
import { q } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { addClient } from '../services/notifier.js';

const router = Router();

router.get('/leaderboard', requireAuth, (req, res) => {
  const rows = q.leaderboard.all(50).map((r, i) => ({
    rank: i + 1, name: r.name, username: r.username, score: r.score, isBot: !!r.is_bot, me: r.player_id === req.player.id,
  }));
  const { rank } = q.rankOf.get(req.player.id);
  const { n } = q.countKingdoms.get();
  res.json({ rows, myRank: rank, total: n });
});

router.get('/reports', requireAuth, (req, res) => {
  const rows = q.reportsByPlayer.all(req.player.id, 30).map((r) => ({ ...r, data: JSON.parse(r.data) }));
  res.json({ reports: rows });
});

router.get('/notifications', requireAuth, (req, res) => {
  res.json({ notifications: q.notifsByPlayer.all(req.player.id, 60), unread: q.unreadCount.get(req.player.id).n });
});

router.post('/notifications/read', requireAuth, (req, res) => {
  q.markRead.run(req.player.id);
  res.json({ ok: true });
});

router.get('/stream', requireAuth, (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write(`event: hello\ndata: {"ok":true}\n\n`);
  addClient(req.player.id, res);
});

export default router;
