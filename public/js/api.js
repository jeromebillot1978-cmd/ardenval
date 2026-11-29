/**
 * Client HTTP de l'API : ajoute le jeton, décode le JSON, remonte les erreurs.
 */
const TOKEN_KEY = 'ardenval_token';
/** Adresse de l'API : même site par défaut ; absolue dans la version hébergée par CrazyGames. */
export const API_BASE = (typeof window !== 'undefined' && window.ARDENVAL_API) || '';

export const auth = {
  get token() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set token(v) {
    try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch { /* stockage indisponible */ }
  },
};

/** Requête générique. Lève une Error avec le message du serveur. */
export async function api(method, path, body) {
  const headers = { Accept: 'application/json' };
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
