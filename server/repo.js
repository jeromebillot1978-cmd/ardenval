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

/* ================================ v3 : multijoueur ================================ */
/* --------------------------------- Chat ---------------------------------- */
export const insertChat = (db, channel, playerId, author, text, now) =>
  db.run('INSERT INTO chat (channel, player_id, author, text, created_at) VALUES ($1, $2, $3, $4, $5)', [channel, playerId, author, text, now]);
export const chatAfter = (db, channel, after, limit = 50) => db.all(
  'SELECT id, player_id, author, text, created_at FROM chat WHERE channel = $1 AND id > $2 ORDER BY id DESC LIMIT $3', [channel, after, limit]);
export const pruneChat = (db, channel) =>
  db.run('DELETE FROM chat WHERE channel = $1 AND id NOT IN (SELECT id FROM chat WHERE channel = $1 ORDER BY id DESC LIMIT 300)', [channel]);

/* ------------------------------- Alliances ------------------------------- */
export async function insertAlliance(db, { name, tag, description, leaderId, now }) {
  const row = await db.get('INSERT INTO alliances (name, tag, description, leader_id, open, created_at) VALUES ($1, $2, $3, $4, 1, $5) RETURNING id', [name, tag, description, leaderId, now]);
  return Number(row.id);
}
export const allianceById = (db, id) => db.get('SELECT * FROM alliances WHERE id = $1', [id]);
export const allianceByNameOrTag = (db, name, tag) => db.get('SELECT id FROM alliances WHERE lower(name) = lower($1) OR lower(tag) = lower($2)', [name, tag]);
export const updateAlliance = (db, id, description, open) => db.run('UPDATE alliances SET description = $1, open = $2 WHERE id = $3', [description, open ? 1 : 0, id]);
export const setAllianceLeader = (db, id, leaderId) => db.run('UPDATE alliances SET leader_id = $1 WHERE id = $2', [leaderId, id]);
export const deleteAlliance = (db, id) => db.run('DELETE FROM alliances WHERE id = $1', [id]);
export const membershipOf = (db, playerId) => db.get(`
  SELECT m.alliance_id, m.rank, a.name, a.tag FROM alliance_members m JOIN alliances a ON a.id = m.alliance_id WHERE m.player_id = $1`, [playerId]);
export const addMember = (db, playerId, allianceId, rank, now) =>
  db.run('INSERT INTO alliance_members (player_id, alliance_id, rank, joined_at) VALUES ($1, $2, $3, $4)', [playerId, allianceId, rank, now]);
export const removeMember = (db, playerId) => db.run('DELETE FROM alliance_members WHERE player_id = $1', [playerId]);
export const setRank = (db, playerId, rank) => db.run('UPDATE alliance_members SET rank = $1 WHERE player_id = $2', [rank, playerId]);
export const membersOf = (db, allianceId) => db.all(`
  SELECT m.player_id, m.rank, m.joined_at, k.name, k.score, p.username, k.updated_at
  FROM alliance_members m JOIN kingdoms k ON k.player_id = m.player_id JOIN players p ON p.id = m.player_id
  WHERE m.alliance_id = $1 ORDER BY k.score DESC`, [allianceId]);
export const allianceList = (db, limit = 50) => db.all(`
  SELECT a.id, a.name, a.tag, a.description, a.open, COUNT(m.player_id) AS members, COALESCE(SUM(k.score), 0) AS score
  FROM alliances a LEFT JOIN alliance_members m ON m.alliance_id = a.id LEFT JOIN kingdoms k ON k.player_id = m.player_id
  GROUP BY a.id, a.name, a.tag, a.description, a.open ORDER BY score DESC LIMIT $1`, [limit]);
export const insertRequest = (db, allianceId, playerId, now) =>
  db.run('INSERT INTO alliance_requests (alliance_id, player_id, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [allianceId, playerId, now]);
export const requestsOf = (db, allianceId) => db.all(`
  SELECT r.id, r.player_id, r.created_at, k.name, k.score FROM alliance_requests r JOIN kingdoms k ON k.player_id = r.player_id
  WHERE r.alliance_id = $1 ORDER BY r.id`, [allianceId]);
export const requestById = (db, id) => db.get('SELECT * FROM alliance_requests WHERE id = $1', [id]);
export const deleteRequest = (db, id) => db.run('DELETE FROM alliance_requests WHERE id = $1', [id]);
export const deleteRequestsOfPlayer = (db, playerId) => db.run('DELETE FROM alliance_requests WHERE player_id = $1', [playerId]);

/* ------------------------------- Diplomatie ------------------------------ */
export const relationsOf = (db, allianceId) => db.all(`
  SELECT d.a_id, d.b_id, d.status, d.since, a.name AS a_name, a.tag AS a_tag, b.name AS b_name, b.tag AS b_tag
  FROM diplomacy d JOIN alliances a ON a.id = d.a_id JOIN alliances b ON b.id = d.b_id WHERE d.a_id = $1 OR d.b_id = $1`, [allianceId]);
export async function relationBetween(db, x, y) {
  const [a, b] = x < y ? [x, y] : [y, x];
  return (await db.get('SELECT status FROM diplomacy WHERE a_id = $1 AND b_id = $2', [a, b]))?.status || 'neutral';
}
export async function setRelation(db, x, y, status, now) {
  const [a, b] = x < y ? [x, y] : [y, x];
  await db.run('DELETE FROM diplomacy WHERE a_id = $1 AND b_id = $2', [a, b]);
  if (status !== 'neutral') await db.run('INSERT INTO diplomacy (a_id, b_id, status, since) VALUES ($1, $2, $3, $4)', [a, b, status, now]);
}

/* ---------------------------- Hôtel des ventes --------------------------- */
export async function insertAuction(db, { sellerId, sellerName, kind, payload, price, now, expires }) {
  const row = await db.get(`INSERT INTO auctions (seller_id, seller_name, kind, payload, price, status, created_at, expires_at)
    VALUES ($1, $2, $3, $4, $5, 'open', $6, $7) RETURNING id`, [sellerId, sellerName, kind, payload, price, now, expires]);
  return Number(row.id);
}
export const openAuctions = (db, now, limit = 80) => db.all("SELECT * FROM auctions WHERE status = 'open' AND expires_at > $1 ORDER BY id DESC LIMIT $2", [now, limit]);
export const auctionsOfSeller = (db, sellerId) => db.all("SELECT * FROM auctions WHERE seller_id = $1 AND status = 'open' ORDER BY id DESC", [sellerId]);
export const auctionForUpdate = (db, id) => db.get('SELECT * FROM auctions WHERE id = $1 FOR UPDATE', [id]);
export const closeAuction = (db, id, status, buyerId) => db.run('UPDATE auctions SET status = $1, buyer_id = $2 WHERE id = $3', [status, buyerId, id]);
export const expiredAuctions = (db, now) => db.all("SELECT * FROM auctions WHERE status = 'open' AND expires_at <= $1 LIMIT 50", [now]);

/* -------------------------- Livraisons différées ------------------------- */
export const insertDelivery = (db, playerId, payload, reason, now) =>
  db.run('INSERT INTO deliveries (player_id, payload, reason, created_at) VALUES ($1, $2, $3, $4)', [playerId, JSON.stringify(payload), reason, now]);
export const takeDeliveries = (db, playerId) => db.all('DELETE FROM deliveries WHERE player_id = $1 RETURNING payload, reason', [playerId]);

/* ------------------------------ Cibles PvP ------------------------------- */
export const pvpCandidates = (db, playerId, minScore, maxScore, limit = 30) => db.all(`
  SELECT k.player_id, k.name, k.score, p.username, p.is_bot, m.alliance_id, a.tag
  FROM kingdoms k JOIN players p ON p.id = k.player_id
  LEFT JOIN alliance_members m ON m.player_id = k.player_id LEFT JOIN alliances a ON a.id = m.alliance_id
  WHERE k.player_id <> $1 AND k.score BETWEEN $2 AND $3 ORDER BY k.score DESC LIMIT $4`, [playerId, minScore, maxScore, limit]);

/* ======================= CrazyGames, analytics, rétention ======================= */
export const cgLinkOf = (db, cgUserId) => db.get('SELECT player_id FROM cg_links WHERE cg_user_id = $1', [cgUserId]);
export const cgLinkOfPlayer = (db, playerId) => db.get('SELECT cg_user_id FROM cg_links WHERE player_id = $1', [playerId]);
export const insertCgLink = (db, cgUserId, playerId, now) =>
  db.run('INSERT INTO cg_links (cg_user_id, player_id, created_at) VALUES ($1, $2, $3)', [cgUserId, playerId, now]);
export const renamePlayer = (db, id, username) => db.run('UPDATE players SET username = $1, is_guest = 0 WHERE id = $2', [username, id]);

export const insertEvent = (db, playerId, kind, value, now) =>
  db.run('INSERT INTO events (player_id, kind, value, created_at) VALUES ($1, $2, $3, $4)', [playerId, kind, String(value ?? ''), now]);
export const markDay = (db, playerId, day) =>
  db.run('INSERT INTO player_days (player_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [playerId, day]);
export async function upsertSession(db, id, playerId, now) {
  const row = await db.get('SELECT player_id FROM sessions WHERE id = $1', [id]);
  if (!row) await db.run('INSERT INTO sessions (id, player_id, started_at, last_at) VALUES ($1, $2, $3, $3)', [id, playerId, now]);
  else if (row.player_id === playerId) await db.run('UPDATE sessions SET last_at = $1 WHERE id = $2', [now, id]);
}

/* Statistiques (tableau de bord administrateur) */
export const statPlayers = (db, since) => db.all('SELECT id, created_at, is_guest FROM players WHERE is_bot = 0 AND created_at >= $1', [since]);
export const statCountPlayers = async (db) => Number((await db.get('SELECT COUNT(*) AS n FROM players WHERE is_bot = 0')).n);
export const statDays = (db, fromDay) => db.all('SELECT player_id, day FROM player_days WHERE day >= $1', [fromDay]);
export const statSessions = (db, since) => db.all('SELECT player_id, started_at, last_at FROM sessions WHERE started_at >= $1', [since]);
export const statEvents = (db, since) => db.all('SELECT kind, value, COUNT(*) AS n FROM events WHERE created_at >= $1 GROUP BY kind, value', [since]);
export const statKingdoms = (db) => db.all('SELECT k.state FROM kingdoms k JOIN players p ON p.id = k.player_id WHERE p.is_bot = 0 ORDER BY k.updated_at DESC LIMIT 2000');
