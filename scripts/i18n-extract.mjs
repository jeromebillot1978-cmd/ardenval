/**
 * ============================================================================
 *  Outil de traduction : liste tous les textes français du projet et ceux
 *  qui n'ont pas encore de traduction anglaise.
 * ============================================================================
 *  node scripts/i18n-extract.mjs            → résumé + scripts/i18n-missing.json
 *  node scripts/i18n-extract.mjs --list X   → textes manquants d'un groupe
 *
 *  Sources :
 *   - données du jeu (bâtiments, unités, événements, régions, quêtes,
 *     énigmes…) : toutes les chaînes des objets exportés ;
 *   - code (navigateur et serveur) : chaînes et gabarits ${…} → {*},
 *     découpés aux balises HTML (= nœuds de texte réellement affichés).
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const EN = (await import(pathToFileURL(path.join(ROOT, 'public/js/i18n/en/index.js')))).default;

const norm = (s) => s.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
const FRENCH = /[a-zA-ZÀ-ÿ]{2,}/;
const isId = (s) => /^[a-z0-9_:.\-/#]+$/i.test(s) && !/\s/.test(s) && !/[A-ZÀ-Ý]/.test(s[0]);

/* ----------------------- Correspondance avec le dictionnaire -------------- */
// Même moteur que le jeu : un texte est « connu » si tr() le traduit.
const I18N = await import(pathToFileURL(path.join(ROOT, 'public/js/i18n/index.js')));
I18N.i18n.lang = 'en';
function known(s) {
  if (EN[s] !== undefined) return true;
  const t = I18N.tr(s);
  // {n} des données = nombre affiché : on teste aussi avec un nombre réel.
  return t !== s || I18N.tr(s.replace(/\{[a-z]+\}/g, '7')) !== s.replace(/\{[a-z]+\}/g, '7');
}

/* -------------------------------- Données -------------------------------- */
const DATA = {
  data: ['public/shared/gameData.js', 'public/shared/content/heroes.js', 'public/shared/content/enemies.js', 'public/shared/content/research.js', 'public/shared/content/world.js', 'public/shared/content/quests.js'],
  events: ['public/shared/content/kingdomEvents.js'],
  regions: ['public/shared/content/regions.js'],
  questions: ['server/data/questions.js'],
};
const SKIP_FIELDS = new Set(['id', 'icon', 'color', 'tint', 'target', 'type', 'res', 'spec', 'cls', 'portrait', 'escort', 'minion', 'where', 'kind', 'action', 'slot', 'main', 'rarity', 'cat', 'bias', 'flag', 'flagBoost', 'unflag', 'building', 'emblem', 'cosmetic', 'artefact', 'relic', 'item', 'stat', 'a', 'chain']);
function walk(v, out, field = '') {
  if (typeof v === 'string') { if (!SKIP_FIELDS.has(field) && FRENCH.test(v) && !isId(v)) out.add(v); return; }
  if (Array.isArray(v)) { v.forEach((x) => walk(x, out, field)); return; }
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, out, k);
}

/* --------------------------------- Code ---------------------------------- */
/**
 * Lit toutes les chaînes d'un fichier JS, y compris celles imbriquées dans
 * les ${…} des gabarits (ex. `${ok ? 'Oui' : 'Non'}`) : petit analyseur qui
 * suit commentaires, chaînes, gabarits et expressions régulières.
 */
function literals(code) {
  const out = [];
  let i = 0;
  const n = code.length;
  const regexOK = (j) => { let k = j - 1; while (k >= 0 && /\s/.test(code[k])) k--; return k < 0 || /[(,=:[!&|?{};+\-*%<>~^]/.test(code[k]) || /\b(return|typeof|case|in|of)$/.test(code.slice(Math.max(0, k - 6), k + 1)); };
  function readTemplate() { // code[i] === '`'
    i++;
    let text = '';
    while (i < n && code[i] !== '`') {
      if (code[i] === '\\') { text += code[i] + code[i + 1]; i += 2; continue; }
      if (code[i] === '$' && code[i + 1] === '{') {
        i += 2; text += '{*}';
        const start = i; let depth = 1;
        while (i < n && depth) {
          const c = code[i];
          if (c === '{') { depth++; i++; } else if (c === '}') { depth--; i++; }
          else if (c === "'" || c === '"') readQuoted(c, true);
          else if (c === '`') { const inner = readTemplate(); out.push(inner); }
          else i++;
        }
        // chaînes simples de l'expression : collectées par readQuoted(…, true)
        void start;
        continue;
      }
      text += code[i++];
    }
    i++;
    return text;
  }
  function readQuoted(q, collect) {
    i++; let text = '';
    while (i < n && code[i] !== q && code[i] !== '\n') { if (code[i] === '\\') { text += code[i] + code[i + 1]; i += 2; } else text += code[i++]; }
    i++;
    if (collect) out.push(text);
    return text;
  }
  while (i < n) {
    const c = code[i];
    if (c === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { i = code.indexOf('*/', i + 2); i = i < 0 ? n : i + 2; continue; }
    if (c === "'" || c === '"') { out.push(readQuoted(c, false)); continue; }
    if (c === '`') { out.push(readTemplate()); continue; }
    if (c === '/' && regexOK(i)) { i++; let cls = false; while (i < n && code[i] !== '\n') { if (code[i] === '\\') { i += 2; continue; } if (code[i] === '[') cls = true; else if (code[i] === ']') cls = false; else if (code[i] === '/' && !cls) break; i++; } i++; continue; }
    i++;
  }
  return out;
}

function stringsOf(code) {
  const out = [];
  for (let body of literals(code)) {
    body = body.replace(/\\n/g, ' ').replace(/\\'/g, '\'').replace(/\\"/g, '"');
    // Découpe aux balises HTML et aux entités : chaque morceau = un nœud de texte.
    for (let seg of body.split(/<[^>]*>/)) {
      seg = seg.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
      const k = norm(seg);
      if (!k || !FRENCH.test(k) || isId(k)) continue;
      if (/^[a-z-]+(\s[a-z-]+)*$/.test(k) && !/[éèàùêâôîç]/.test(k) && k.split(' ').every((w) => w.length > 1 && /^[a-z0-9-]+$/.test(w)) && k.split(' ').length <= 3 && /-|^[a-z]+$/.test(k)) continue; // classes CSS
      if (/^(application\/json|Content-Type|Authorization|GET|POST|utf-8)$/i.test(k)) continue;
      // Bruit : sélecteurs, code, entités, gabarits sans texte, URL
      if (/^\[|=>|\$\{|&[a-z]+;|^[#.][a-z]|\bdata-[a-z]|^\{\*\}[/.:]|https?:|\bvar\(|\(\)\s*=>|;\s*\}|^Bearer\b/.test(k)) continue;
      if (!/[a-zA-ZÀ-ÿ]{2,}/.test(k.replace(/\{\*\}/g, ''))) continue;
      if (/^[a-z][a-zA-Z]*$/.test(k) && !/[éèàùêâôîç]/.test(k)) continue; // identifiant de code
      if (/^[a-z0-9-]+( [a-z0-9-]+)*( \{\*\})*( [a-z0-9-]+)*$/.test(k) && !/[éèàùêâôîç]/.test(k) && /(^| )(btn|pill|row|muted|ok|bad|gold|on|off|card|panel|ico|icon|hidden|active|small|grow|lvl|kv)( |$)/.test(k)) continue; // classes
      if (/[{};=]\s*$/.test(k) && /[:;]/.test(k) && /\b(px|rem|var\(|rgba|function|return)\b/.test(k)) continue; // CSS ou code
      out.push(k);
    }
  }
  return out;
}
const CODE = {
  ui: ['public/index.html', ...fs.readdirSync(path.join(ROOT, 'public/js'), { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('i18n')).map((f) => `public/js/${f}`), 'public/shared/rules.js'],
  server: fs.readdirSync(path.join(ROOT, 'server'), { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('data')).map((f) => `server/${f}`),
};

const groups = {};
for (const [g, files] of Object.entries(DATA)) {
  const set = new Set();
  for (const f of files) { const mod = await import(pathToFileURL(path.join(ROOT, f))); walk(Object.values(mod), set); }
  groups[g] = [...set];
}
for (const [g, files] of Object.entries(CODE)) {
  const set = new Set();
  for (const f of files) {
    let code = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (f.endsWith('.html')) code = `\`${code.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '').replace(/`/g, '')}\``;
    for (const s of stringsOf(code)) set.add(s);
  }
  groups[g] = [...set];
}
// Les textes de données apparaissent aussi dans le code : on ne les compte qu'une fois.
const seenAll = new Set();
const missing = {};
let total = 0, ok = 0;
for (const g of ['data', 'events', 'regions', 'questions', 'server', 'ui']) {
  missing[g] = [];
  for (const s of groups[g]) {
    const k = norm(s);
    if (seenAll.has(k)) continue;
    seenAll.add(k);
    total++;
    if (known(s)) ok++; else missing[g].push(k);
  }
}
fs.writeFileSync(path.join(ROOT, 'scripts/i18n-missing.json'), JSON.stringify(missing, null, 1));
const arg = process.argv.indexOf('--list');
if (arg > 0) { console.log(missing[process.argv[arg + 1]].join('\n')); process.exit(0); }
console.log(`Textes français : ${total} · traduits : ${ok} (${((ok / Math.max(1, total)) * 100).toFixed(1)} %)`);
for (const [g, l] of Object.entries(missing)) console.log(`  ${g.padEnd(10)} ${String(l.length).padStart(5)} manquants`);
