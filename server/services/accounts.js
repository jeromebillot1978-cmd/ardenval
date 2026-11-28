/**
 * Comptes joueurs : hachage des mots de passe (scrypt), jetons de session,
 * création d'un joueur et de son royaume.
 */
import crypto from 'node:crypto';
import { q, transaction } from '../db.js';
import { createKingdom } from './engine.js';
import { computeScore } from '../../shared/rules.js';
import { hashString } from '../utils/rng.js';

/** Hache un mot de passe : "sel:empreinte" (scrypt, résistant au brute-force). */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/** Vérifie un mot de passe en temps constant. */
export function verifyPassword(password, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

/** Nouveau jeton de session aléatoire. */
export const newToken = () => crypto.randomBytes(24).toString('hex');

/** Crée un joueur et son royaume dans une transaction. Retourne { id, token }. */
export function createPlayer({ username, password = null, isGuest = false, isBot = false, kingdomName = null }) {
  const now = Date.now();
  const token = isBot ? null : newToken();
  return transaction(() => {
    const info = q.insertPlayer.run(username, password ? hashPassword(password) : null, token, isGuest ? 1 : 0, isBot ? 1 : 0, now);
    const id = Number(info.lastInsertRowid);
    const name = kingdomName || `Royaume de ${username}`;
    const state = createKingdom(id, name, hashString(`${username}:${now}:${Math.random()}`), now);
    q.insertKingdom.run(id, name, JSON.stringify(state), computeScore(state), now);
    return { id, token };
  });
}

/** Validation d'un nom d'utilisateur (lettres, chiffres, espaces, - et _). */
export function validUsername(name) {
  return typeof name === 'string' && /^[\p{L}\p{N} _-]{3,20}$/u.test(name.trim());
}
