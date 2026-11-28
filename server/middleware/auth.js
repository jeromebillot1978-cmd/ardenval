/**
 * Middleware d'authentification : lit le jeton "Authorization: Bearer xxx"
 * (ou ?token=xxx pour le flux SSE, EventSource ne gérant pas les en-têtes).
 */
import { q } from '../db.js';

export function readPlayer(req) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.query.token;
  if (!token || typeof token !== 'string') return null;
  return q.playerByToken.get(token) || null;
}

/** Bloque la requête si le joueur n'est pas connecté. */
export function requireAuth(req, res, next) {
  const player = readPlayer(req);
  if (!player) return res.status(401).json({ error: 'Session expirée : reconnectez-vous.' });
  req.player = player;
  next();
}
