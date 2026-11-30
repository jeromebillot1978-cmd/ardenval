/**
 * ============================================================================
 *  Filtre de grossièretés (français + anglais) — exigence CrazyGames
 * ============================================================================
 *  - Le texte est normalisé : minuscules, sans accents, chiffres « leet »
 *    (0→o, 1→i, 3→e, 4→a, 5→s, 7→t, @→a, $→s) et lettres répétées réduites.
 *  - Mots courts : comparés mot à mot (pas de faux positifs comme « Essex »).
 *  - Racines longues et sans ambiguïté : recherchées n'importe où.
 *  - Chat : les mots interdits sont masqués (★★★).
 *  - Noms (royaume, héros, alliance, joueur) : refusés.
 * ============================================================================
 */
const WORDS = [
  // anglais
  'fuck', 'fucker', 'fucking', 'fck', 'fuk', 'shit', 'shitty', 'bitch', 'cunt', 'dick', 'dicks', 'cock', 'cocks', 'pussy', 'whore', 'slut',
  'fag', 'fags', 'faggot', 'retard', 'retarded', 'rape', 'raped', 'rapist', 'nazi', 'nazis', 'hitler', 'kys', 'asshole', 'bastard', 'wanker',
  'twat', 'porn', 'porno', 'penis', 'vagina', 'boobs', 'tits', 'dildo', 'cum', 'jizz', 'nigga', 'niggas', 'nigger', 'chink', 'spic', 'kike',
  'tranny', 'motherfucker', 'bullshit', 'blowjob', 'handjob', 'anal', 'sex', 'sexy', 'nude', 'nudes', 'horny',
  // français
  'merde', 'putain', 'pute', 'putes', 'salope', 'salopes', 'salaud', 'connard', 'connards', 'connasse', 'encule', 'enculee', 'encules', 'enculer',
  'nique', 'niquer', 'ntm', 'fdp', 'tg', 'pd', 'pede', 'pedes', 'tapette', 'gouine', 'bougnoule', 'negre', 'negro', 'bite', 'bites', 'couille', 'couilles',
  'chatte', 'branleur', 'branleuse', 'batard', 'batards', 'viol', 'violer', 'violeur', 'bordel', 'chier', 'bouffon', 'cul', 'sodomie', 'zizi', 'teub',
  'suicide', 'suicidez', 'suicidetoi', 'crever', 'creve',
];
const ROOTS = ['fuck', 'nigg', 'faggot', 'motherf', 'encul', 'salop', 'connard', 'connass', 'bougnoul', 'pedophil', 'pedofil', 'hitler', 'killyourself', 'tagueule'];

const SET = new Set(WORDS);
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '€': 'e', '!': 'i' };

export function normalize(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[013457@$€!]/g, (c) => LEET[c] || c)
    .replace(/(.)\1{2,}/g, '$1$1');
}
const squash = (w) => w.replace(/(.)\1+/g, '$1');

function badWord(token) {
  if (!token) return false;
  if (SET.has(token) || SET.has(squash(token))) return true;
  return false;
}

/** Vrai si le texte contient un mot interdit. */
export function isProfane(text) {
  const n = normalize(text);
  const tokens = n.split(/[^a-z]+/).filter(Boolean);
  if (tokens.some(badWord)) return true;
  const joined = squash(n.replace(/[^a-z]/g, ''));
  return ROOTS.some((r) => joined.includes(squash(r)));
}

/** Masque les mots interdits d'un message (le reste est conservé). */
export function censor(text) {
  const parts = String(text || '').split(/(\s+)/);
  const out = parts.map((p) => {
    if (/^\s+$/.test(p)) return p;
    const n = normalize(p).replace(/[^a-z]/g, '');
    if (badWord(n) || ROOTS.some((r) => squash(n).includes(squash(r)))) return '★'.repeat(Math.min(6, Math.max(3, p.length)));
    return p;
  });
  let s = out.join('');
  // Mots coupés par des espaces ou des points (« f u c k », « n.i.g.g.a »)
  if (isProfane(s)) {
    const compact = normalize(s).replace(/[^a-z]/g, '');
    if (ROOTS.some((r) => compact.includes(squash(r)))) s = '★★★ (message masqué par le filtre)';
  }
  return s;
}

/** Lève une erreur de jeu si un nom choisi par un joueur est grossier. */
export function assertCleanName(name, GameError) {
  if (isProfane(name)) throw new GameError('Ce nom contient un mot interdit. Choisissez-en un autre.');
}
