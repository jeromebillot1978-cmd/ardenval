/**
 * ============================================================================
 *  ARDENVAL — Filtre de contenu des joueurs (français + anglais)
 * ============================================================================
 *  Exigence CrazyGames : tout texte écrit par un joueur et vu par d'autres
 *  (messages du chat, noms de joueurs, de royaumes, de héros, d'alliances,
 *  blasons et descriptions) est filtré.
 *
 *  Ce module est PARTAGÉ :
 *   - serveur : filtrage qui fait foi (refus des noms, masquage du chat,
 *     nettoyage à la lecture des anciens messages et des classements) ;
 *   - navigateur : vérification immédiate des formulaires et second
 *     filtrage à l'affichage (défense en profondeur).
 *
 *  Détection :
 *   - normalisation : minuscules, accents retirés, caractères invisibles
 *     supprimés, chiffres « leet » (0→o, 1→i, 3→e, 4→a, 5→s, 7→t, @→a…),
 *     lettres répétées réduites (« fuuuuck ») ;
 *   - mots courts : comparés mot à mot (pas de faux positifs : « Essex »,
 *     « Scunthorpe », « classe ») ;
 *   - racines longues et sans ambiguïté : cherchées n'importe où dans un
 *     mot, y compris collées à d'autres (« jesuisunconnard ») ;
 *   - lettres séparées (« f u c k », « s.a.l.o.p.e ») et astérisques
 *     (« f*ck », « sh*t ») ;
 *   - chat uniquement : liens, adresses e-mail et numéros de téléphone
 *     masqués (informations personnelles).
 * ============================================================================
 */

/** Mots interdits — anglais. */
export const EN_WORDS = [
  'fuck', 'fucker', 'fuckers', 'fucking', 'fucked', 'fck', 'fuk', 'fuq', 'fking', 'fcking', 'wtf', 'stfu', 'gtfo', 'mf', 'mofo',
  'shit', 'shits', 'shitty', 'bullshit', 'crap', 'bitch', 'bitches', 'biatch', 'cunt', 'cunts', 'dick', 'dicks', 'dickhead', 'cock', 'cocks',
  'pussy', 'pussies', 'whore', 'whores', 'slut', 'sluts', 'skank', 'hoe', 'hoes', 'fag', 'fags', 'faggot', 'faggots', 'tranny',
  'retarded', 'rape', 'raped', 'raping', 'rapist', 'nazi', 'nazis', 'hitler', 'kys', 'asshole', 'assholes', 'arsehole',
  'bastard', 'bastards', 'wanker', 'wankers', 'twat', 'prick', 'douche', 'douchebag', 'porn', 'porno', 'penis', 'vagina', 'boobs', 'tits',
  'titties', 'dildo', 'cum', 'cumming', 'jizz', 'nigga', 'niggas', 'nigger', 'niggers', 'negro', 'chink', 'spic', 'kike', 'wetback', 'gook',
  'motherfucker', 'blowjob', 'handjob', 'anal', 'sex', 'sexy', 'nude', 'nudes', 'horny', 'milf', 'orgasm', 'pedo', 'pedophile', 'incest',
];
/** Mots interdits — français. */
export const FR_WORDS = [
  'merde', 'merdique', 'putain', 'pute', 'putes', 'salope', 'salopes', 'salaud', 'salauds', 'connard', 'connards', 'connasse', 'connasses',
  'con', 'conne', 'connes', 'abruti', 'abrutie', 'debile', 'enfoire', 'enfoiree', 'encule', 'enculee', 'encules', 'enculer',
  'nique', 'niquer', 'niquez', 'ntm', 'nique ta mere', 'ta gueule', 'ferme ta gueule', 'fils de pute', 'fdp', 'tg', 'ftg', 'pd', 'pede', 'pedes', 'tapette', 'tafiole', 'gouine',
  'bougnoule', 'bougnoul', 'negre', 'negres', 'bamboula', 'youpin', 'bicot', 'bite', 'bites', 'couille', 'couilles', 'chatte',
  'branleur', 'branleuse', 'branlette', 'batard', 'batards', 'viol', 'violer', 'violeur', 'bordel', 'chier', 'cul', 'trouduc', 'sodomie',
  'sodomiser', 'zizi', 'teub', 'chibre', 'pouffiasse', 'grognasse', 'catin', 'trainee', 'mongolien', 'attarde', 'pedophile',
  'suicide', 'suicidez', 'suicidetoi', 'crevard', 'nazi', 'hitler', 'porno', 'sexe', 'baise', 'baiseur',
];
/** Racines longues, interdites même collées à d'autres lettres. */
export const EN_ROOTS = ['fuck', 'nigg', 'faggot', 'motherf', 'pedophil', 'hitler', 'killyourself', 'bitch', 'asshole', 'whore', 'dickhead'];
export const FR_ROOTS = ['encul', 'salope', 'connard', 'connass', 'bougnoul', 'pedofil', 'tagueule', 'niquetamere', 'nikta', 'filsdepute', 'enfoire', 'pouffiasse', 'suicidetoi', 'branleu'];

const SET = new Set([...EN_WORDS, ...FR_WORDS].filter((w) => !w.includes(' ')));
const PHRASES = [...EN_WORDS, ...FR_WORDS].filter((w) => w.includes(' ')).map((w) => w.replace(/ /g, ''));
const ROOTS = [...new Set([...EN_ROOTS, ...FR_ROOTS])];
const LEET = { 0: 'o', 1: 'i', 2: 'z', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '€': 'e', '!': 'i', '|': 'i', '£': 'l' };
const squash = (w) => w.replace(/(.)\1+/g, '$1');
/** Racine présente dans le mot ; sans doublons seulement pour les racines qui n'en ont pas (« nigg » ≠ « night »). */
const hasRoot = (w) => { const sq = squash(w); return ROOTS.some((r) => w.includes(r) || (r === squash(r) && sq.includes(r))); };
const SET_SQ = new Set([...SET].map(squash));

/** Texte normalisé pour la détection (minuscules, sans accents ni leet). */
export function normalize(text) {
  return String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[​-‏⁠﻿­]/g, '') // caractères invisibles
    // Chiffres et symboles « leet » seulement à l'intérieur d'un mot (« sh1t », « b!tch »),
    // pas en fin de mot (« merde! », « Royaume2 »).
    .replace(/[0-9@$€!|£]+(?=[a-z])/g, (run) => [...run].map((c) => LEET[c] || c).join(''))
    .replace(/(.)\1{2,}/g, '$1$1$1'); // « fuuuuuck » → « fuuuck » (3 au plus)
}

/** Un mot (déjà normalisé, lettres et * uniquement) est-il interdit ? */
function badToken(t) {
  if (!t) return false;
  // Lettres répétées exprès (« fuuuck ») : comparaison sans les doublons, seulement
  // pour 3 lettres identiques ou plus (« baisse », « cones » restent propres).
  if (SET.has(t) || (/(.)\1\1/.test(t) && SET_SQ.has(squash(t)))) return true;
  if (t.includes('*') && t.replace(/\*/g, '').length >= 2) {
    // « f*ck », « sh**t » : l'astérisque remplace une ou plusieurs lettres.
    const re = new RegExp(`^${t.replace(/\*+/g, '[a-z]{1,3}')}$`);
    return [...SET].some((w) => w.length >= 3 && re.test(w));
  }
  return t.length >= 4 && hasRoot(t);
}

/** Suites de lettres isolées (« f u c k », « s.a.l.o.p.e ») recollées. */
function spelled(norm) {
  const runs = norm.match(/(?:\b[a-z]\b[^a-z]{1,3}){2,}\b[a-z]\b/g) || [];
  return runs.map((r) => r.replace(/[^a-z]/g, ''));
}

/** Vrai si le texte contient un mot ou une racine interdits. */
const PHRASE_SET = new Set(PHRASES);
export function isProfane(text) {
  const n = normalize(text);
  const toks = n.split(/[^a-z*]+/).filter(Boolean);
  if (toks.some(badToken)) return true;
  // Expressions de plusieurs mots (« ta gueule », « nique ta mère »).
  for (let i = 0; i < toks.length; i++) for (let k = 2; k <= 3 && i + k <= toks.length; k++) if (PHRASE_SET.has(toks.slice(i, i + k).join(''))) return true;
  return spelled(n).some((w) => badToken(w) || hasRoot(w));
}

const STARS = (s) => '★'.repeat(Math.min(6, Math.max(3, [...s].length)));
/** Informations personnelles et liens (chat). */
const PII = [
  /\b(?:https?:\/\/|www\.)\S+/gi,                                     // liens
  /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g,                                     // e-mails
  /\b[a-z0-9-]{2,}\.(?:com|fr|net|org|io|gg|co|be|ch|de|uk|ru|xyz|me|tv|ly|link|app|dev)\b(?:\/\S*)?/gi, // domaines
  /(?:\+?\d[\s.-]?){8,}\d/g,                                           // téléphones
  /\b(?:discord(?:\.gg|app)?|snap(?:chat)?|insta(?:gram)?|whatsapp|telegram|tiktok)\b\s*[:/@]?\s*\S*/gi, // réseaux
];

/**
 * Message de chat nettoyé : mots interdits et informations personnelles
 * masqués (★★★), le reste du message conservé.
 */
export function censor(text) {
  let s = String(text || '');
  for (const re of PII) s = s.replace(re, (m) => STARS(m));
  s = s.split(/(\s+)/).map((p) => {
    if (/^\s*$/.test(p)) return p;
    const n = normalize(p);
    const toks = n.split(/[^a-z*]+/).filter(Boolean);
    if (!(toks.some(badToken) || badToken(n.replace(/[^a-z*]/g, '')))) return p;
    // La ponctuation autour du mot est conservée (« connards, » → « ★★★★★★, »).
    const m = p.match(/^([^\p{L}\d*]*)(.*?)([^\p{L}\d*]*)$/u);
    return m ? m[1] + STARS(m[2]) + m[3] : STARS(p);
  }).join('');
  // Mot coupé par des espaces ou des points, ou collé à d'autres : tout le message est masqué.
  if (isProfane(s)) s = '★★★ (message masqué par le filtre)';
  return s;
}

/** Nom affiché (joueur, royaume, alliance) : masqué s'il est grossier. */
export function cleanName(name) {
  return isProfane(name) ? '★★★' : String(name ?? '');
}

/** Message d'erreur si un nom choisi par un joueur est refusé, sinon null. */
export function nameError(name) {
  return isProfane(name) ? 'Ce nom contient un mot interdit. Choisissez-en un autre.' : null;
}
