/**
 * Filtre de contenu des joueurs (côté serveur) : le module est partagé avec
 * le navigateur, voir public/shared/profanity.js.
 */
import { isProfane, censor, cleanName, nameError, normalize } from '../../public/shared/profanity.js';

export { isProfane, censor, cleanName, nameError, normalize };

/** Lève une erreur de jeu si un nom choisi par un joueur est grossier. */
export function assertCleanName(name, GameError) {
  const err = nameError(name);
  if (err) throw new GameError(err);
}

/** Champs contenant du texte écrit par les joueurs dans les réponses de l'API. */
const NAME_KEYS = new Set(['name', 'username', 'author', 'tag', 'seller', 'sellerName', 'seller_name', 'owner', 'ownerName', 'ownerTag', 'leader', 'leaderName', 'kingdom', 'kingdomName', 'by', 'attacker', 'defender', 'topName']);
const TEXT_KEYS = new Set(['description']);
/**
 * Filtre à la sortie (classements, alliances, hôtel des ventes, monde) :
 * masque les noms et descriptions grossiers, y compris ceux créés avant
 * une mise à jour de la liste de mots. Les textes propres ne changent pas.
 */
export function scrubUGC(v, key = '') {
  if (typeof v === 'string') return NAME_KEYS.has(key) ? cleanName(v) : TEXT_KEYS.has(key) ? censor(v) : v;
  if (Array.isArray(v)) return v.map((x) => scrubUGC(x, key));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = scrubUGC(x, k); return o; }
  return v;
}
