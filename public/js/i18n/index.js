/**
 * ============================================================================
 *  ARDENVAL — Traduction (anglais / français)
 * ============================================================================
 *  Le jeu est écrit en français ; la version anglaise est produite par un
 *  dictionnaire de traduction (fichiers `en/*.js`) appliqué :
 *   - à tout le texte affiché dans la page (couche DOM : vues, fenêtres,
 *     notifications, rapports, textes envoyés par le serveur, infobulles) ;
 *   - aux textes dessinés dans les canvas (mode action) via `tr()`.
 *
 *  Clés du dictionnaire = texte français, avec deux jokers :
 *   #    un nombre (« Niveau # » → « Level # »), recopié à sa place ;
 *   {*}  un morceau variable (nom, lieu…), lui-même traduit s'il est connu.
 *
 *  Langue : anglais par défaut, français si le SDK CrazyGames ou le
 *  navigateur indique le français (voir platform.language()).
 * ============================================================================
 */
import EN from './en/index.js';

export const i18n = { lang: 'fr' };
/**
 * Passe à true quand la traduction anglaise est complète : l'anglais devient
 * alors la langue par défaut. Avant cela, l'anglais n'est utilisé que si le
 * joueur le demande explicitement (?lang=en ou choix dans les réglages), pour
 * ne jamais montrer un mélange des deux langues.
 */
export const I18N_COMPLETE = true;

// Formats de nombres selon la langue
const NUM = { fr: new Intl.NumberFormat('fr-FR'), en: new Intl.NumberFormat('en-US') };
export const numberFormat = () => NUM[i18n.lang] || NUM.en;
/** Code de langue pour les dates (toLocaleString). */
export const locale = () => (i18n.lang === 'fr' ? 'fr-FR' : 'en-GB');

/* ------------------------------ Dictionnaire ------------------------------ */
const NUM_RE = /\d+(?:[\u202f\u00a0 ]\d{3})*(?:[.,]\d+)?/g;
const exact = new Map();      // clé exacte → traduction
const numeric = new Map();    // clé avec # → traduction
const wild = [];              // { re, en } pour les clés avec {*}
const norm = (s) => s.replace(/[\u202f\u00a0]/g, ' ').replace(/[’]/g, '’').replace(/\s+/g, ' ').trim();

function compile() {
  for (const [fr, en0] of Object.entries(EN)) {
    // {n}, {x}… (gabarits des données) = un nombre déjà inséré à l'affichage.
    const k = norm(fr).replace(/\{[a-z]+\}/g, '#');
    const en = en0.replace(/\{[a-z]+\}/g, '#');
    if (k.includes('{*}')) {
      const parts = k.split('{*}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      wild.push({ re: new RegExp(`^${parts.join('(.*?)')}$`), en, n: k.replace(/\{\*\}/g, '').length });
    } else if (k.includes('#')) numeric.set(k, en);
    else exact.set(k, en);
  }
  // Les modèles les plus longs (les plus précis) d'abord.
  wild.sort((a, b) => b.n - a.n);
}
compile();

/** Nombre français → présentation anglaise (1 200 → 1,200 ; 12,5 → 12.5). */
function enNumber(n) {
  let s = n.trim().replace(/[\u202f\u00a0 ]/g, ',');
  if (/,\d{1,2}$/.test(n.trim()) && !/[\u202f\u00a0 ]\d{1,2}$/.test(n.trim())) s = s.replace(/,(\d{1,2})$/, '.$1');
  return s;
}

const LIST_RE = /, | · | → | — | \| /;
const LIST_SPLIT = /(, | · | → | — | \| )/;
const SENT_RE = /[.!?…] \S/;
const SENT_SPLIT = /(?<=[.!?…]) /;
/** Morceau resté en français : trop long, ou contenant des mots-outils français. */
const looksFrench = (g) => / · | — | → /.test(g) || (g.match(/[A-Za-zÀ-ÿ’']{2,}/g) || []).length > 3 || /(^|\s)(de|des|du|la|le|les|et|au|aux|un|une|en|pour|par|sur)(\s|$)|(^|\s)[ldLD]’/.test(g);

const cache = new Map();
/** Traduit un texte (vers la langue active). Les textes inconnus restent tels quels. */
export function tr(text, depth = 0) {
  if (i18n.lang === 'fr' || text == null) return text;
  const raw = String(text);
  // Sans lettres (nombres seuls) : présentation anglaise des nombres.
  if (!/[A-Za-zÀ-ÿ]/.test(raw)) return /\d[\u202f\u00a0 ,]\d/.test(raw) ? raw.replace(NUM_RE, enNumber) : raw;
  const hit = cache.get(raw);
  if (hit !== undefined) return hit;
  const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
  const s = norm(raw);
  let out = exact.get(s);
  // Nom en minuscule dans une phrase (« 3 archer d’élite ») : clé avec majuscule.
  if (out === undefined && /^\p{Ll}/u.test(s)) {
    const up = exact.get(s[0].toUpperCase() + s.slice(1));
    if (up !== undefined) out = up[0].toLowerCase() + up.slice(1);
  }
  if (out === undefined) {
    // Nombres remplacés par # puis recopiés à leur place.
    const nums = [];
    const key = s.replace(NUM_RE, (m) => { nums.push(m); return '#'; });
    const put = (en) => { let i = 0; return en.replace(/#/g, () => (nums[i] !== undefined ? enNumber(nums[i++]) : '#')); };
    const n = numeric.get(key);
    if (n !== undefined) out = put(n);
    else if (depth < 3) {
      // Tous les modèles qui correspondent sont évalués ; on garde le
      // meilleur : le plus long, dont les morceaux variables sont traduits.
      let best = null;
      for (const w of wild) {
        // D'abord le texte tel quel (les nombres restent dans les morceaux
        // variables), puis avec les nombres remplacés par # (clés « {n} »).
        let m = s.match(w.re), literal = true;
        if (!m && key !== s) { m = key.match(w.re); literal = false; }
        if (!m) continue;
        const parts = [];
        let ok = true, score = w.n;
        for (let gi = 1; gi < m.length; gi++) {
          const g = m[gi] || '';
          const t = tr(literal ? g : g.replace(/#/g, '\u0000'), depth + 1).replace(/\u0000/g, '#');
          // Un morceau de phrase resté en français : le modèle ne correspond
          // pas vraiment (ex. « {*} niveau {*} » au milieu d'une autre phrase).
          if (t === g && looksFrench(g)) { ok = false; break; }
          if (t !== g) score += 40; else if (/[A-Za-zÀ-ÿ]{2}/.test(g)) score -= 25;
          parts.push(t);
        }
        if (!ok || (best && best.score >= score)) continue;
        let i = 0;
        const en = w.en.replace(/\{\*\}/g, () => parts[i++] ?? '');
        best = { score, out: literal ? en : put(en) };
      }
      if (best) out = best.out;
    }
    // Plusieurs phrases : on traduit les plus longs groupes de phrases connus.
    if (out === undefined && depth < 3 && SENT_RE.test(s)) {
      const sent = s.split(SENT_SPLIT);
      const res = [];
      let changed = false;
      for (let i = 0; i < sent.length;) {
        let done = false;
        for (let j = sent.length; j > i; j--) {
          if (i === 0 && j === sent.length) continue; // le texte entier a déjà échoué
          const part = sent.slice(i, j).join(' ');
          const t = tr(part, depth + 1);
          if (t !== part) { res.push(t); i = j; changed = true; done = true; break; }
        }
        if (!done) { res.push(sent[i]); i++; }
      }
      if (changed) out = res.join(' ');
    }
    // Listes (« A, B », « A · B », « A → B ») : chaque élément est traduit.
    if (out === undefined && depth < 3 && LIST_RE.test(s)) {
      const pieces = s.split(LIST_SPLIT);
      const t = pieces.map((x, i) => (i % 2 ? x : tr(x, depth + 1)));
      if (t.some((x, i) => x !== pieces[i])) out = t.join('');
    }
    // Libellé suivi de deux-points (« Marchand ambulant : ») : on traduit le libellé.
    // … ou d'un séparateur (« Fête des moissons · »).
    if (out === undefined && /\S\s?[:·—–]$/.test(s)) {
      const lab = s.replace(/\s?[:·—–]$/, '');
      const t = tr(lab, depth);
      if (t !== lab) out = t + (s.endsWith(':') ? ':' : ` ${s.slice(-1)}`);
    }
    // Ponctuation finale en trop (« … ».) : on traduit sans elle.
    if (out === undefined && /[^.][.!]$/.test(s)) {
      const t = tr(s.slice(0, -1), depth);
      if (t !== s.slice(0, -1)) out = t + s.slice(-1);
    }
    // Préfixe d'icônes ou de symboles (« 🏰 », « ⚔️ », « · ») : on traduit la suite.
    if (out === undefined) {
      const pre = s.match(/^[^\p{L}«“"(]+/u);
      if (pre && pre[0].length < s.length) {
        const rest = s.slice(pre[0].length);
        const t = tr(rest, depth);
        if (t !== rest) out = pre[0] + t;
      }
    }
  }
  // Majuscule initiale conservée (« Gisement de bois » → « Wood deposit »).
  if (out !== undefined && /^\p{Lu}/u.test(s) && /^\p{Ll}/u.test(out)) out = out[0].toUpperCase() + out.slice(1);
  out = out === undefined ? raw : lead + out + trail;
  if (cache.size > 20000) cache.clear();
  cache.set(raw, out);
  return out;
}

/* ---------------------- Couche DOM (texte affiché) ------------------------ */
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'NOSCRIPT']);
const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
const done = new WeakMap(); // nœud texte → dernière valeur écrite par nous

function skipEl(el) {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName)) return true;
    if (e.hasAttribute && e.hasAttribute('data-noi18n')) return true;
  }
  return false;
}
function fixText(node) {
  const v = node.nodeValue;
  if (!v || done.get(node) === v || !/[A-Za-zÀ-ÿ]/.test(v)) return;
  if (skipEl(node.parentElement)) return;
  const t = tr(v);
  done.set(node, t);
  if (t !== v) node.nodeValue = t;
}
function fixAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || el[`__tr_${a}`] === v) continue;
    const t = tr(v);
    el[`__tr_${a}`] = t;
    if (t !== v) el.setAttribute(a, t);
  }
}
export function translateTree(root) {
  if (i18n.lang === 'fr' || !root) return;
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1 || skipEl(root)) return;
  fixAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) fixText(n);
    else if (n.hasAttribute('data-noi18n')) { /* ignoré */ } else if (SKIP.has(n.tagName)) { if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') fixAttrs(n); } else fixAttrs(n);
  }
}

/** Active la traduction de la page (à appeler une fois, au démarrage). */
export function installTranslator() {
  document.documentElement.lang = i18n.lang;
  if (i18n.lang === 'fr') return;
  document.title = tr(document.title);
  translateTree(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') { if (m.target.nodeType === 1 && !skipEl(m.target)) fixAttrs(m.target); }
      else m.addedNodes.forEach((n) => translateTree(n));
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

/** Outil de vérification : textes vus à l'écran restés sans traduction. */
export function untranslated() { return [...cache.entries()].filter(([k, v]) => k === v && /[A-Za-zÀ-ÿ]{3}/.test(k)).map(([k]) => k.trim()); }
