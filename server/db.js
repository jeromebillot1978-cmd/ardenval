/**
 * ============================================================================
 *  Base de données SQLite (module natif node:sqlite — aucune compilation)
 * ============================================================================
 *  Tables :
 *   - players        : comptes (identifiant, mot de passe haché, jeton)
 *   - kingdoms       : état complet du royaume (JSON) + score indexé
 *   - reports        : rapports de bataille
 *   - notifications  : historique des notifications
 *
 *  L'état du royaume est stocké en JSON : il évolue souvent et en bloc,
 *  ce qui rend les sauvegardes atomiques et simples. Le score est dupliqué
 *  dans une colonne indexée pour un classement rapide.
 * ============================================================================
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'ardenval.db');

if (DB_PATH !== ':memory:') fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);

// Réglages de performance : journal WAL + synchronisation normale.
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
`);

// Schéma (idempotent).
db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username    TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass_hash   TEXT,
    token       TEXT UNIQUE,
    is_guest    INTEGER NOT NULL DEFAULT 0,
    is_bot      INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS kingdoms (
    player_id   INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    state       TEXT NOT NULL,
    score       INTEGER NOT NULL DEFAULT 0,
    updated_at  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_kingdoms_score ON kingdoms(score DESC);

  CREATE TABLE IF NOT EXISTS reports (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id   INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL,
    title       TEXT NOT NULL,
    data        TEXT NOT NULL,
    created_at  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_reports_player ON reports(player_id, id DESC);

  CREATE TABLE IF NOT EXISTS notifications (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id   INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    type        TEXT NOT NULL,
    title       TEXT NOT NULL,
    message     TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    read        INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_notif_player ON notifications(player_id, id DESC);
`);

/** Requêtes préparées (compilées une seule fois pour la performance). */
export const q = {
  insertPlayer: db.prepare('INSERT INTO players (username, pass_hash, token, is_guest, is_bot, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
  playerByName: db.prepare('SELECT * FROM players WHERE username = ?'),
  playerByToken: db.prepare('SELECT * FROM players WHERE token = ?'),
  playerById: db.prepare('SELECT * FROM players WHERE id = ?'),
  setToken: db.prepare('UPDATE players SET token = ? WHERE id = ?'),
  upgradeGuest: db.prepare('UPDATE players SET username = ?, pass_hash = ?, is_guest = 0 WHERE id = ?'),

  insertKingdom: db.prepare('INSERT INTO kingdoms (player_id, name, state, score, updated_at) VALUES (?, ?, ?, ?, ?)'),
  kingdomByPlayer: db.prepare('SELECT * FROM kingdoms WHERE player_id = ?'),
  saveKingdom: db.prepare('UPDATE kingdoms SET state = ?, score = ?, updated_at = ? WHERE player_id = ?'),
  renameKingdom: db.prepare('UPDATE kingdoms SET name = ? WHERE player_id = ?'),
  leaderboard: db.prepare(`
    SELECT k.player_id, k.name, k.score, p.username, p.is_bot
    FROM kingdoms k JOIN players p ON p.id = k.player_id
    ORDER BY k.score DESC LIMIT ?`),
  rankOf: db.prepare('SELECT COUNT(*) + 1 AS rank FROM kingdoms WHERE score > (SELECT score FROM kingdoms WHERE player_id = ?)'),
  countKingdoms: db.prepare('SELECT COUNT(*) AS n FROM kingdoms'),

  insertReport: db.prepare('INSERT INTO reports (player_id, kind, title, data, created_at) VALUES (?, ?, ?, ?, ?)'),
  reportsByPlayer: db.prepare('SELECT id, kind, title, data, created_at FROM reports WHERE player_id = ? ORDER BY id DESC LIMIT ?'),
  pruneReports: db.prepare('DELETE FROM reports WHERE player_id = ? AND id NOT IN (SELECT id FROM reports WHERE player_id = ? ORDER BY id DESC LIMIT 50)'),

  insertNotif: db.prepare('INSERT INTO notifications (player_id, type, title, message, created_at) VALUES (?, ?, ?, ?, ?)'),
  notifsByPlayer: db.prepare('SELECT * FROM notifications WHERE player_id = ? ORDER BY id DESC LIMIT ?'),
  unreadCount: db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE player_id = ? AND read = 0'),
  markRead: db.prepare('UPDATE notifications SET read = 1 WHERE player_id = ?'),
  pruneNotifs: db.prepare('DELETE FROM notifications WHERE player_id = ? AND id NOT IN (SELECT id FROM notifications WHERE player_id = ? ORDER BY id DESC LIMIT 100)'),
};

/** Exécute une fonction dans une transaction (tout ou rien). */
export function transaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
