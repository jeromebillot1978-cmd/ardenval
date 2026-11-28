/**
 * ============================================================================
 *  Requêtes SQL du jeu (dépôt de données)
 * ============================================================================
 *  Chaque fonction reçoit `db` (fourni par tx()) pour pouvoir être combinée
 *  avec d'autres dans une même transaction. SQL écrit en dialecte
 *  PostgreSQL ; converti automatiquement pour SQLite par db.js.
 * ============================================================================
 */

/* ------------------------------- Joueurs --------------------------------- */
export async function insertPlayer(db, { username, passHash, token, isGuest, isBot, createdAt }) {
  const row = await db.get(
    'INSERT INTO players (username, pass_hash, token, is_guest, is_bot, created_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [username, passHash, token, isGuest ? 1 : 0, isBot ? 1 : 0, createdAt],
  );
  return Number(row.id);
}
export const playerByName = (db, name) => db.get('SELECT * FROM players WHERE lower(username) = lower($1)', [name]);
export const playerByToken = (db, token) => db.get('SELECT * FROM players WHERE token = $1', [token]);
export const playerById = (db, id) => db.get('SELECT * FROM players WHERE id = $1', [id]);
export const setToken = (db, token, id) => db.run('UPDATE players SET token = $1 WHERE id = $2', [token, id]);
export const upgradeGuest = (db, name, hash, id) => db.run('UPDATE players SET username = $1, pass_hash = $2, is_guest = 0 WHERE id = $3', [name, hash, id]);

/* ------------------------------- Royaumes -------------------------------- */
export const insertKingdom = (db, id, name, state, score, now) =>
  db.run('INSERT INTO kingdoms (player_id, name, state, score, updated_at) VALUES ($1, $2, $3, $4, $5)', [id, name, state, score, now]);
/** Lecture avec verrou de ligne (PostgreSQL) : deux requêtes d'un même joueur ne se chevauchent pas. */
export const kingdomForUpdate = (db, id) => db.get('SELECT * FROM kingdoms WHERE player_id = $1 FOR UPDATE', [id]);
export const saveKingdom = (db, id, state, score, now) =>
  db.run('UPDATE kingdoms SET state = $1, score = $2, updated_at = $3 WHERE player_id = $4', [state, score, now, id]);
export const renameKingdom = (db, id, name) => db.run('UPDATE kingdoms SET name = $1 WHERE player_id = $2', [name, id]);
export const leaderboard = (db, limit) => db.all(`
  SELECT k.player_id, k.name, k.score, p.username, p.is_bot
  FROM kingdoms k JOIN players p ON p.id = k.player_id
  ORDER BY k.score DESC LIMIT $1`, [limit]);
export async function rankOf(db, id) {
  const r = await db.get('SELECT COUNT(*) + 1 AS rank FROM kingdoms WHERE score > (SELECT score FROM kingdoms WHERE player_id = $1)', [id]);
  return Number(r.rank);
}
export async function countKingdoms(db) {
  return Number((await db.get('SELECT COUNT(*) AS n FROM kingdoms')).n);
}
export const botIds = (db) => db.all('SELECT id FROM players WHERE is_bot = 1');

/* ------------------------------- Rapports -------------------------------- */
export const insertReport = (db, id, kind, title, data, now) =>
  db.run('INSERT INTO reports (player_id, kind, title, data, created_at) VALUES ($1, $2, $3, $4, $5)', [id, kind, title, data, now]);
export const reportsByPlayer = (db, id, limit) =>
  db.all('SELECT id, kind, title, data, created_at FROM reports WHERE player_id = $1 ORDER BY id DESC LIMIT $2', [id, limit]);
export const pruneReports = (db, id) =>
  db.run('DELETE FROM reports WHERE player_id = $1 AND id NOT IN (SELECT id FROM reports WHERE player_id = $1 ORDER BY id DESC LIMIT 50)', [id]);

/* ---------------------------- Notifications ------------------------------ */
export const insertNotif = (db, id, type, title, message, now) =>
  db.run('INSERT INTO notifications (player_id, type, title, message, created_at) VALUES ($1, $2, $3, $4, $5)', [id, type, title, message, now]);
export const notifsByPlayer = (db, id, limit) =>
  db.all('SELECT * FROM notifications WHERE player_id = $1 ORDER BY id DESC LIMIT $2', [id, limit]);
/** Notifications plus récentes qu'un identifiant (suivi « temps réel » par interrogation). */
export const notifsAfter = (db, id, after) =>
  db.all('SELECT * FROM notifications WHERE player_id = $1 AND id > $2 ORDER BY id ASC LIMIT 20', [id, after]);
export async function lastNotifId(db, id) {
  const r = await db.get('SELECT MAX(id) AS m FROM notifications WHERE player_id = $1', [id]);
  return Number(r?.m || 0);
}
export async function unreadCount(db, id) {
  return Number((await db.get('SELECT COUNT(*) AS n FROM notifications WHERE player_id = $1 AND read = 0', [id])).n);
}
export const markRead = (db, id) => db.run('UPDATE notifications SET read = 1 WHERE player_id = $1', [id]);
export const pruneNotifs = (db, id) =>
  db.run('DELETE FROM notifications WHERE player_id = $1 AND id NOT IN (SELECT id FROM notifications WHERE player_id = $1 ORDER BY id DESC LIMIT 100)', [id]);

/* --------------------------------- Méta ---------------------------------- */
export async function getMeta(db, key) {
  return (await db.get('SELECT value FROM meta WHERE key = $1', [key]))?.value ?? null;
}
export const setMeta = (db, key, value) =>
  db.run('INSERT INTO meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, String(value)]);

/** Lecture avec verrou (PostgreSQL) d'une valeur méta partagée (ex. le marché). */
export async function getMetaForUpdate(db, key) {
  return (await db.get('SELECT value FROM meta WHERE key = $1 FOR UPDATE', [key]))?.value ?? null;
}
