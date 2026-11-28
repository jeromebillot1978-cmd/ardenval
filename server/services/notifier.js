/**
 * ============================================================================
 *  Notifications en temps réel (Server-Sent Events)
 * ============================================================================
 *  - Chaque navigateur connecté ouvre un flux GET /api/stream.
 *  - notify() enregistre la notification en base ET la pousse instantanément
 *    aux onglets ouverts du joueur.
 *  - SSE est natif dans les navigateurs (EventSource) : pas de dépendance.
 * ============================================================================
 */
import { q } from '../db.js';

/** Connexions ouvertes : playerId -> Set<res> */
const clients = new Map();

/** Enregistre une connexion SSE et la retire à la fermeture. */
export function addClient(playerId, res) {
  if (!clients.has(playerId)) clients.set(playerId, new Set());
  clients.get(playerId).add(res);
  res.on('close', () => {
    const set = clients.get(playerId);
    if (!set) return;
    set.delete(res);
    if (!set.size) clients.delete(playerId);
  });
}

/** Liste des joueurs actuellement connectés (pour le tick serveur). */
export function onlinePlayers() {
  return [...clients.keys()];
}

/** Envoie un événement SSE brut à tous les onglets d'un joueur. */
export function push(playerId, event, data) {
  const set = clients.get(playerId);
  if (!set) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) res.write(payload);
}

/**
 * Crée une notification persistante et la pousse en temps réel.
 * type : info | success | warning | danger | event | quest | achievement | battle
 */
export function notify(playerId, type, title, message) {
  const createdAt = Date.now();
  const info = q.insertNotif.run(playerId, type, title, message, createdAt);
  if (Math.random() < 0.05) q.pruneNotifs.run(playerId, playerId); // ménage occasionnel
  push(playerId, 'notification', { id: Number(info.lastInsertRowid), type, title, message, created_at: createdAt });
}

/** Battement de cœur : garde les connexions ouvertes derrière les proxys. */
setInterval(() => {
  for (const set of clients.values()) for (const res of set) res.write(': ping\n\n');
}, 25000).unref();
