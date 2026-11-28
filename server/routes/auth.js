/**
 * Routes d'authentification
 *  POST /api/auth/guest     jouer immédiatement (compte invité)
 *  POST /api/auth/register  créer un compte (ou convertir le compte invité)
 *  POST /api/auth/login     se connecter
 *  POST /api/auth/logout    se déconnecter
 *  GET  /api/auth/me        joueur courant
 */
import { Router } from 'express';
import crypto from 'node:crypto';
import { q } from '../db.js';
import { createPlayer, hashPassword, verifyPassword, newToken, validUsername } from '../services/accounts.js';
import { readPlayer, requireAuth } from '../middleware/auth.js';

const router = Router();

/** Limiteur simple anti brute-force : 20 tentatives / 5 min / IP. */
const attempts = new Map();
function rateLimit(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  const entry = attempts.get(key) || { n: 0, reset: now + 300000 };
  if (now > entry.reset) { entry.n = 0; entry.reset = now + 300000; }
  entry.n += 1;
  attempts.set(key, entry);
  if (entry.n > 20) return res.status(429).json({ error: 'Trop de tentatives, réessayez dans quelques minutes.' });
  next();
}

const publicPlayer = (p) => ({ id: p.id, username: p.username, isGuest: !!p.is_guest });

router.post('/guest', rateLimit, (req, res) => {
  let username;
  do { username = `Seigneur-${crypto.randomInt(1000, 99999)}`; } while (q.playerByName.get(username));
  const { id, token } = createPlayer({ username, isGuest: true });
  res.json({ token, player: publicPlayer(q.playerById.get(id)) });
});

router.post('/register', rateLimit, (req, res) => {
  const { username, password, kingdomName } = req.body || {};
  if (!validUsername(username)) return res.status(400).json({ error: 'Nom : 3 à 20 caractères (lettres, chiffres, espace, - ou _).' });
  if (typeof password !== 'string' || password.length < 4) return res.status(400).json({ error: 'Mot de passe : 4 caractères minimum.' });
  const name = username.trim();
  if (q.playerByName.get(name)) return res.status(409).json({ error: 'Ce nom est déjà pris.' });

  // Un invité connecté conserve son royaume en créant son compte.
  const current = readPlayer(req);
  if (current && current.is_guest) {
    q.upgradeGuest.run(name, hashPassword(password), current.id);
    if (kingdomName) q.renameKingdom.run(String(kingdomName).slice(0, 40), current.id);
    return res.json({ token: current.token, player: publicPlayer(q.playerById.get(current.id)) });
  }
  const { id, token } = createPlayer({ username: name, password, kingdomName: kingdomName ? String(kingdomName).slice(0, 40) : null });
  res.json({ token, player: publicPlayer(q.playerById.get(id)) });
});

router.post('/login', rateLimit, (req, res) => {
  const { username, password } = req.body || {};
  const p = typeof username === 'string' ? q.playerByName.get(username.trim()) : null;
  if (!p || p.is_bot || !verifyPassword(String(password || ''), p.pass_hash)) {
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  }
  const token = newToken();
  q.setToken.run(token, p.id);
  res.json({ token, player: publicPlayer(p) });
});

router.post('/logout', requireAuth, (req, res) => {
  if (!req.player.is_guest) q.setToken.run(null, req.player.id); // un invité garderait sinon son royaume orphelin
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => res.json({ player: publicPlayer(req.player) }));

export default router;
