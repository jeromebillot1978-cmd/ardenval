/**
 * Middleware d'authentification : lit le jeton "Authorization: Bearer xxx".
 */
import { tx } from '../db.js';
import * as repo from '../repo.js';

export async function readPlayer(req) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  return (await tx((db) => repo.playerByToken(db, token))) || null;
}

/** Bloque la requête si le joueur n'est pas connecté. */
export async function requireAuth(req, res, next) {
  try {
    const player = await readPlayer(req);
    if (!player) return res.status(401).json({ error: 'Session expirée : reconnectez-vous.' });
    req.player = player;
    next();
  } catch (err) { next(err); }
}
