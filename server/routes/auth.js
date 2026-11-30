/**
 * Routes d'authentification
 *  POST /api/auth/guest     jouer immédiatement (compte invité)
 *  POST /api/auth/register  créer un compte (ou convertir le compte invité)
 *  POST /api/auth/login     se connecter
 *  POST /api/auth/logout    se déconnecter
 *  GET  /api/auth/me        joueur courant
 */
import { isProfane } from '../utils/profanity.js';
import { Router } from 'express';
import crypto from 'node:crypto';
import { tx } from '../db.js';
import * as repo from '../repo.js';
import { createPlayer, hashPassword, verifyPassword, newToken, validUsername } from '../services/accounts.js';
import { readPlayer, requireAuth } from '../middleware/auth.js';
import { ah } from '../utils/async.js';
import { crazyLogin } from '../services/crazygames.js';

const router = Router();

/** Limiteur simple anti brute-force : 20 tentatives / 5 min / IP (par instance). */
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

router.post('/guest', rateLimit, ah(async (req, res) => {
  const out = await tx(async (db) => {
    let username;
    do { username = `Seigneur-${crypto.randomInt(1000, 99999)}`; } while (await repo.playerByName(db, username));
    const { id, token } = await createPlayer(db, { username, isGuest: true });
    return { token, player: publicPlayer(await repo.playerById(db, id)) };
  });
  res.json(out);
}));

router.post('/register', rateLimit, ah(async (req, res) => {
  const { username, password, kingdomName } = req.body || {};
  if (!validUsername(username)) return res.status(400).json({ error: 'Nom : 3 à 20 caractères (lettres, chiffres, espace, - ou _).' });
  if (typeof password !== 'string' || password.length < 4) return res.status(400).json({ error: 'Mot de passe : 4 caractères minimum.' });
  const name = username.trim();
  if (isProfane(name) || (kingdomName && isProfane(kingdomName))) return res.status(400).json({ error: 'Ce nom contient un mot interdit. Choisissez-en un autre.' });
  const kName = kingdomName ? String(kingdomName).trim().slice(0, 40) : null;
  const current = await readPlayer(req);

  const out = await tx(async (db) => {
    if (await repo.playerByName(db, name)) return { status: 409, body: { error: 'Ce nom est déjà pris.' } };
    // Un invité connecté conserve son royaume en créant son compte.
    if (current && current.is_guest) {
      await repo.upgradeGuest(db, name, hashPassword(password), current.id);
      if (kName) await repo.renameKingdom(db, current.id, kName);
      return { body: { token: current.token, player: publicPlayer(await repo.playerById(db, current.id)) } };
    }
    const { id, token } = await createPlayer(db, { username: name, password, kingdomName: kName });
    return { body: { token, player: publicPlayer(await repo.playerById(db, id)) } };
  });
  res.status(out.status || 200).json(out.body);
}));

router.post('/login', rateLimit, ah(async (req, res) => {
  const { username, password } = req.body || {};
  const out = await tx(async (db) => {
    const p = typeof username === 'string' ? await repo.playerByName(db, username.trim()) : null;
    if (!p || p.is_bot || !verifyPassword(String(password || ''), p.pass_hash)) return null;
    const token = newToken();
    await repo.setToken(db, token, p.id);
    return { token, player: publicPlayer(p) };
  });
  if (!out) return res.status(401).json({ error: 'Identifiants incorrects.' });
  res.json(out);
}));

router.post('/logout', requireAuth, ah(async (req, res) => {
  // Un invité garde son jeton : sinon son royaume deviendrait inaccessible.
  if (!req.player.is_guest) await tx((db) => repo.setToken(db, null, req.player.id));
  res.json({ ok: true });
}));

/** Connexion automatique avec le compte CrazyGames (jeton signé vérifié côté serveur). */
router.post('/crazygames', rateLimit, ah(async (req, res) => {
  res.json(await tx((db) => crazyLogin(db, { token: req.body?.token, guestToken: req.body?.guestToken })));
}));

router.get('/me', requireAuth, (req, res) => res.json({ player: publicPlayer(req.player) }));

export default router;
