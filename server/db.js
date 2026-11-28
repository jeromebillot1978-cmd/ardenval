/**
 * ============================================================================
 *  Accès à la base de données — deux moteurs, une seule interface
 * ============================================================================
 *  - En ligne (Vercel) : PostgreSQL Supabase, si la variable DATABASE_URL
 *    est définie. Les tables vivent dans le schéma « ardenval ».
 *  - En local : SQLite intégré à Node (fichier data/ardenval.db), aucune
 *    installation nécessaire.
 *
 *  Toutes les requêtes sont écrites en SQL PostgreSQL ($1, $2…) ; elles sont
 *  converties automatiquement pour SQLite.
 *
 *  Interface :
 *    await tx(async (db) => { await db.all(sql, params); await db.get(...); await db.run(...); })
 *    await ready()   — crée les tables si besoin (appelé une fois par démarrage)
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATABASE_URL = process.env.DATABASE_URL;
export const dialect = DATABASE_URL ? 'postgres' : 'sqlite';

/* -------------------------------------------------------------------------- */
/*  Schéma                                                                     */
/* -------------------------------------------------------------------------- */
const TABLES = (serial) => `
  CREATE TABLE IF NOT EXISTS players (
    id ${serial}, username TEXT NOT NULL, pass_hash TEXT, token TEXT UNIQUE,
    is_guest INTEGER NOT NULL DEFAULT 0, is_bot INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_players_username ON players (lower(username));
  CREATE TABLE IF NOT EXISTS kingdoms (
    player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
    name TEXT NOT NULL, state TEXT NOT NULL, score INTEGER NOT NULL DEFAULT 0, updated_at BIGINT NOT NULL);
  CREATE INDEX IF NOT EXISTS idx_kingdoms_score ON kingdoms (score DESC);
  CREATE TABLE IF NOT EXISTS reports (
    id ${serial}, player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL, created_at BIGINT NOT NULL);
  CREATE INDEX IF NOT EXISTS idx_reports_player ON reports (player_id, id DESC);
  CREATE TABLE IF NOT EXISTS notifications (
    id ${serial}, player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    type TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, created_at BIGINT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS idx_notif_player ON notifications (player_id, id DESC);
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

/* -------------------------------------------------------------------------- */
/*  Moteur PostgreSQL (Supabase)                                               */
/* -------------------------------------------------------------------------- */
async function makePostgres() {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(20, (v) => Number(v)); // BIGINT / COUNT(*) → nombre JS
  const pool = new pg.Pool({
    connectionString: DATABASE_URL,
    max: Number(process.env.DB_POOL_MAX) || 3, // petit pool : adapté au serverless
    ssl: /localhost|127\.0\.0\.1/.test(DATABASE_URL) ? false : { rejectUnauthorized: false },
    idleTimeoutMillis: 10000,
  });
  return {
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET LOCAL search_path TO ardenval, public');
        const db = {
          all: async (sql, p = []) => (await client.query(sql, p)).rows,
          get: async (sql, p = []) => (await client.query(sql, p)).rows[0],
          run: async (sql, p = []) => { await client.query(sql, p); },
        };
        const result = await fn(db);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async init() {
      const client = await pool.connect();
      try {
        // Tables déjà présentes : rien à faire (évite des créations concurrentes
        // quand plusieurs instances serverless démarrent en même temps).
        const { rows } = await client.query("SELECT to_regclass('ardenval.meta') AS t");
        if (rows[0].t) return;
        await client.query('CREATE SCHEMA IF NOT EXISTS ardenval');
        await client.query('SET search_path TO ardenval, public');
        await client.query(TABLES('SERIAL PRIMARY KEY'));
        for (const t of ['players', 'kingdoms', 'reports', 'notifications', 'meta']) {
          await client.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
        }
        await client.query('RESET search_path');
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/* -------------------------------------------------------------------------- */
/*  Moteur SQLite (local)                                                      */
/* -------------------------------------------------------------------------- */
async function makeSqlite() {
  const { DatabaseSync } = await import('node:sqlite');
  const file = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'ardenval.db');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new DatabaseSync(file);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');

  // Conversion SQL PostgreSQL → SQLite, avec cache des requêtes préparées.
  const cache = new Map();
  const prep = (sql) => {
    let st = cache.get(sql);
    if (!st) {
      st = sqlite.prepare(sql.replace(/\$(\d+)/g, '?$1').replace(/\s+FOR UPDATE/gi, ''));
      cache.set(sql, st);
    }
    return st;
  };
  const db = {
    all: async (sql, p = []) => prep(sql).all(...p),
    get: async (sql, p = []) => prep(sql).get(...p),
    run: async (sql, p = []) => { prep(sql).run(...p); },
  };
  // Les transactions SQLite sont sérialisées (file d'attente) pour éviter
  // que deux requêtes simultanées ne s'entremêlent.
  let queue = Promise.resolve();
  return {
    tx(fn) {
      const job = queue.then(async () => {
        sqlite.exec('BEGIN');
        try {
          const r = await fn(db);
          sqlite.exec('COMMIT');
          return r;
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
      });
      queue = job.catch(() => {});
      return job;
    },
    async init() { sqlite.exec(TABLES('INTEGER PRIMARY KEY AUTOINCREMENT')); },
    close: async () => sqlite.close(),
  };
}

/* -------------------------------------------------------------------------- */
/*  Interface publique                                                         */
/* -------------------------------------------------------------------------- */
if (process.env.VERCEL && !DATABASE_URL) {
  throw new Error('DATABASE_URL manquante : ajoutez la chaîne de connexion Supabase dans Vercel → Settings → Environment Variables.');
}
const engine = dialect === 'postgres' ? await makePostgres() : await makeSqlite();

/** Exécute `fn(db)` dans une transaction (tout ou rien). */
export const tx = (fn) => engine.tx(fn);

/** Ferme proprement la connexion. */
export const closeDb = () => engine.close();

let initPromise = null;
/** Crée les tables (une seule fois par démarrage). */
export function initDb() {
  if (!initPromise) initPromise = engine.init().catch((e) => { initPromise = null; throw e; });
  return initPromise;
}
