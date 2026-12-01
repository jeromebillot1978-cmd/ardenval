/**
 * ============================================================================
 *  ARDENVAL — Application Express (utilisée en local ET sur Vercel)
 * ============================================================================
 *  - Sert le front-end statique (public/, dont les règles partagées /shared)
 *  - Expose l'API REST /api/*
 *  - Prépare la base au premier appel (tables + données de démo)
 * ============================================================================
 */
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/auth.js';
import gameRoutes from './routes/game.js';
import socialRoutes from './routes/social.js';
import worldRoutes from './routes/world.js';
import { ensureReady } from './seed.js';
import { dialect } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// En-têtes de sécurité de base (sans dépendance externe).
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "frame-ancestors 'self' https://*.crazygames.com https://*.crazygames.fr https://*.1001juegos.com" });
  next();
});

// Fichiers statiques (sur Vercel, ils sont servis directement par le CDN).
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: isProd ? '1h' : 0 }));

/*
 * CORS : la version CrazyGames du jeu est hébergée sur leurs serveurs et
 * appelle cette API. L'authentification se fait par jeton (en-tête
 * Authorization), sans cookie : autoriser toutes les origines est sans risque.
 */
app.use('/api', (req, res, next) => {
  res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Chat-Disabled', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400' });
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '20kb' }));

// Santé (sans base) puis préparation de la base avant toute route API.
app.get('/api/health', (req, res) => res.json({ ok: true, db: dialect, time: Date.now() }));
app.use('/api', (req, res, next) => ensureReady().then(() => next(), next));

app.use('/api/auth', authRoutes);
app.use('/api/game', gameRoutes);
app.use('/api/world', worldRoutes);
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

export default app;
