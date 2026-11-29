/**
 * État côté client : dernière vue reçue du serveur + interpolation en
 * temps réel des ressources (sans requête) entre deux synchronisations.
 */
import { RESOURCES } from '/shared/gameData.js';

export const store = {
  player: null,
  game: null,
  receivedAt: 0,
  view: 'kingdom',
  unread: 0,
  listeners: new Set(),

  /** Remplace l'état de jeu et prévient les abonnés. */
  setGame(game) {
    this.game = game;
    this.receivedAt = Date.now();
    if (game) game.__recv = this.receivedAt;
    for (const fn of this.listeners) fn(game);
  },
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },

  /** Heure serveur estimée (ms). */
  now() { return this.game ? this.game.serverTime + (Date.now() - this.receivedAt) : Date.now(); },

  /** Ressources estimées à l'instant présent (même plafond que le serveur). */
  liveResources() {
    const g = this.game;
    if (!g) return Object.fromEntries(RESOURCES.map((r) => [r, 0]));
    const el = (Date.now() - this.receivedAt) / 60000;
    const out = {};
    for (const r of RESOURCES) {
      const base = g.resources[r];
      const next = base + g.rates[r] * el;
      const cap = r === 'crystal' ? (g.crystalCap || g.storageCap) : g.storageCap;
      out[r] = g.rates[r] >= 0 ? Math.max(base, Math.min(cap, next)) : Math.max(0, next);
    }
    return out;
  },
};
