/**
 * ARDENVAL — Démarrage du serveur en local : npm start
 * (Sur Vercel, c'est api/index.js qui exporte l'application.)
 */
import { app } from './app.js';
import { closeDb, dialect } from './db.js';
import { ensureReady } from './seed.js';

const PORT = Number(process.env.PORT) || 3000;

await ensureReady();
const server = app.listen(PORT, () => {
  console.log(`\n🏰 Ardenval est lancé : http://localhost:${PORT}  (base : ${dialect})`);
  console.log('   Compte de démonstration : demo / demo123\n');
});

const shutdown = () => {
  server.close(async () => { await closeDb(); process.exit(0); });
  setTimeout(() => process.exit(0), 2000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
