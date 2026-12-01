/**
 * ============================================================================
 *  Comptes CrazyGames (exigence « Account integration »)
 * ============================================================================
 *  Le navigateur obtient un jeton signé par CrazyGames (SDK.user.getUserToken)
 *  et l'envoie à POST /api/auth/crazygames. Le serveur VÉRIFIE la signature
 *  RS256 avec la clé publique officielle (https://sdk.crazygames.com/publicKey.json)
 *  et l'expiration, puis :
 *   1. compte CrazyGames déjà lié → reconnexion automatique à son royaume ;
 *   2. sinon, si le joueur jouait en invité sur cet appareil → on rattache
 *      son royaume au compte CrazyGames (la progression est conservée) ;
 *   3. sinon → nouveau royaume lié au compte.
 *  Pas de connexion externe, pas de déconnexion : on utilise le pseudo et
 *  l'avatar CrazyGames.
 * ============================================================================
 */
import crypto from 'node:crypto';
import * as repo from '../repo.js';
import { createPlayer, newToken } from './accounts.js';
import { GameError } from '../utils/errors.js';
import { isProfane } from '../utils/profanity.js';
import { loadState, saveState } from './kingdomStore.js';

const KEY_URL = 'https://sdk.crazygames.com/publicKey.json';
let keyCache = { pem: process.env.CG_PUBLIC_KEY || null, at: 0 };

async function publicKey() {
  if (process.env.CG_PUBLIC_KEY) return process.env.CG_PUBLIC_KEY;
  if (keyCache.pem && Date.now() - keyCache.at < 3600000) return keyCache.pem;
  const r = await fetch(KEY_URL);
  if (!r.ok) throw new GameError('Service CrazyGames indisponible, réessayez.', 503);
  const j = await r.json();
  keyCache = { pem: j.publicKey || j.key || j, at: Date.now() };
  return keyCache.pem;
}

const b64url = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/** Vérifie un jeton JWT RS256 de CrazyGames et renvoie sa charge utile. */
export async function verifyCgToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new GameError('Jeton CrazyGames invalide.', 401);
  const header = JSON.parse(b64url(parts[0]).toString());
  if (header.alg !== 'RS256') throw new GameError('Jeton CrazyGames invalide.', 401);
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), await publicKey(), b64url(parts[2]));
  if (!ok) throw new GameError('Signature CrazyGames invalide.', 401);
  const payload = JSON.parse(b64url(parts[1]).toString());
  if (payload.exp && payload.exp * 1000 < Date.now() - 60000) throw new GameError('Jeton CrazyGames expiré.', 401);
  if (!payload.userId) throw new GameError('Jeton CrazyGames incomplet.', 401);
  return payload;
}

async function freeUsername(db, wanted) {
  let base = String(wanted || 'Seigneur').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16) || 'Seigneur';
  if (isProfane(base)) base = 'Seigneur'; // pseudo refusé par le filtre
  for (let i = 0; i < 50; i++) {
    const name = i ? `${base.slice(0, 14)}${i + 1}` : base;
    if (name.length >= 3 && !(await repo.playerByName(db, name))) return name;
  }
  return `${base.slice(0, 10)}${Math.floor(Math.random() * 1e6)}`;
}

/** Connexion / liaison CrazyGames. Retourne { token, player, linked }. */
export async function crazyLogin(db, { token, guestToken }) {
  const cg = await verifyCgToken(token);
  const now = Date.now();
  const link = await repo.cgLinkOf(db, cg.userId);
  let playerId, how;
  if (link) { playerId = link.player_id; how = 'login'; }
  else {
    const guest = guestToken ? await repo.playerByToken(db, String(guestToken)) : null;
    if (guest && !guest.is_bot && !(await repo.cgLinkOfPlayer(db, guest.id))) {
      playerId = guest.id; how = 'linked';
      await repo.renamePlayer(db, guest.id, await freeUsername(db, cg.username));
    } else {
      const name = await freeUsername(db, cg.username);
      playerId = (await createPlayer(db, { username: name, kingdomName: `Royaume de ${isProfane(cg.username) ? name : String(cg.username || name).split('.')[0]}` })).id;
      how = 'created';
    }
    await repo.insertCgLink(db, cg.userId, playerId, now);
  }
  const session = newToken();
  await repo.setToken(db, session, playerId);
  const state = await loadState(db, playerId);
  state.profile = { platform: 'crazygames', username: cg.username, avatar: cg.profilePictureUrl || null };
  await saveState(db, playerId, state, now);
  const p = await repo.playerById(db, playerId);
  return { token: session, player: { id: p.id, username: p.username, isGuest: false, platform: 'crazygames' }, how };
}
