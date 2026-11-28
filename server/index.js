/**
 * ============================================================================
 *  ARDENVAL — Serveur Node.js / Express
 * ============================================================================
 *  - Sert le front-end statique (public/) et les règles partagées (shared/)
 *  - Expose l'API REST /api/*
 *  - Diffuse les notifications temps réel (SSE)
 *  - Fait « vivre » les royaumes des joueurs connectés (tick toutes les 10 s)
 *  - Remplit la base avec des données de démonstration au premier lancement
 * ============================================================================
 */
import express from 'express';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { db, q } from './db.js';
import authRoutes from './routes/auth.js';
import gameRoutes from './routes/game.js';
import socialRoutes from './routes/social.js';
import { onlinePlayers, push } from './services/notifier.js';
import { withKingdom } from './services/kingdomStore.js';
import { seedDemo, evolveBots } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// En-têtes de sécurité de base (sans dépendance externe).
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'same-origin',
  });
  next();
});

app.use(express.json({ limit: '20kb' }));

// Fichiers statiques (mis en cache en production).
const staticOpts = { maxAge: isProd ? '1h' : 0, etag: true };
app.use('/shared', express.static(path.join(ROOT, 'shared'), staticOpts));
app.use(express.static(path.join(ROOT, 'public'), staticOpts));

// API
app.get('/api/health', (req, res) => res.json({ ok: true, time: Date.now() }));
app.use('/api/auth', authRoutes);
app.use('/api/game', gameRoutes);
app.use('/api', socialRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Route API inconnue.' }));

// Gestion centralisée des erreurs : erreurs métier → message clair au joueur.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Requête mal formée.' });
  console.error('[ERREUR]', err);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
});

/**
 * Tick serveur : met à jour les royaumes des joueurs connectés pour que les
 * événements, raids et fins de construction soient notifiés en temps réel,
 * même si le joueur ne clique sur rien.
 */
function tick() {
  for (const playerId of onlinePlayers()) {
    try {
      const { events } = withKingdom(playerId);
      if (events > 0) push(playerId, 'state-changed', {});
    } catch (err) {
      console.error('[TICK]', playerId, err.message);
    }
  }
}

/** Démarre le serveur (appelé uniquement quand ce fichier est exécuté directement). */
export function start(port = PORT) {
  if (q.countKingdoms.get().n === 0) {
    seedDemo();
    console.log('✔ Données de démonstration créées (compte « demo » / mot de passe « demo123 »).');
  }
  const timer = setInterval(tick, 10000);
  const botTimer = setInterval(evolveBots, 180000); // les rivaux progressent toutes les 3 min
  const server = app.listen(port, () => {
    console.log(`\n🏰 Ardenval est lancé : http://localhost:${port}\n`);
  });
  const shutdown = () => {
    clearInterval(timer);
    clearInterval(botTimer);
    server.close(() => { db.close(); process.exit(0); });
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) start();
