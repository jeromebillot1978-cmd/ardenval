/**
 * Client HTTP de l'API : ajoute le jeton, décode le JSON, remonte les erreurs.
 */
import { censor, nameError } from '/shared/profanity.js';

const TOKEN_KEY = 'ardenval_token';
/** Adresse de l'API : même site par défaut ; absolue dans la version hébergée par CrazyGames. */
export const API_BASE = (typeof window !== 'undefined' && window.ARDENVAL_API) || '';

export const auth = {
  get token() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set token(v) {
    try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch { /* stockage indisponible */ }
  },
};

/** Réglages transmis au serveur (chat désactivé par la plateforme). */
export const apiFlags = { chatDisabled: false };

/**
 * Filtrage côté navigateur de tout texte envoyé par le joueur (le serveur
 * refait le même contrôle, qui fait foi) : noms refusés tout de suite,
 * messages et descriptions envoyés déjà masqués.
 */
const NAME_FIELDS = {
  '/auth/register': ['username', 'kingdomName'],
  '/game/rename': ['name'],
  '/game/hero/rename': ['name'],
  '/world/alliance/create': ['name', 'tag'],
};
const TEXT_FIELDS = { '/world/chat': ['text'], '/world/alliance/create': ['description'], '/world/alliance/settings': ['description'] };
function filterOutgoing(path, body) {
  if (!body || typeof body !== 'object') return body;
  if (path === '/world/chat' && apiFlags.chatDisabled) throw new Error('Le chat est désactivé.');
  for (const f of NAME_FIELDS[path] || []) { const err = body[f] ? nameError(body[f]) : null; if (err) throw new Error(err); }
  const t = TEXT_FIELDS[path];
  if (!t) return body;
  const out = { ...body };
  for (const f of t) if (typeof out[f] === 'string') out[f] = censor(out[f]);
  return out;
}

/** Requête générique. Lève une Error avec le message du serveur. */
export async function api(method, path, body) {
  body = filterOutgoing(path, body);
  const headers = { Accept: 'application/json' };
  if (apiFlags.chatDisabled) headers['X-Chat-Disabled'] = '1';
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Serveur injoignable. Vérifiez votre connexion.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new CustomEvent('session-expired'));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  return data;
}

export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);
