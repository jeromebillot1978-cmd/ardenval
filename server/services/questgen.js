/**
 * ============================================================================
 *  Questions générées dynamiquement (jamais deux fois les mêmes)
 * ============================================================================
 *  9 générateurs, 3 niveaux de difficulté, réparties dans les catégories :
 *   logique (calcul mental, suites), géographie (capitales), informatique
 *   (binaire, hexadécimal), sciences (symboles chimiques, planètes,
 *   conversions), histoire (chiffres romains).
 *  Chaque générateur renvoie { cat, diff, q, c[4], a, why } ; les mauvaises
 *  réponses sont plausibles (proches de la bonne).
 * ============================================================================
 */
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const nf = (n) => new Intl.NumberFormat('fr-FR').format(n);

/** 4 choix numériques distincts autour de la réponse. */
function numChoices(ans, spread = 3, fmt = nf) {
  const set = new Set([ans]);
  const deltas = shuffle([-spread * 2, -spread, -1, 1, spread, spread * 2, 10, -10, 2, -2]);
  for (const d of deltas) { if (set.size >= 4) break; const v = ans + d; if (v >= 0) set.add(v); }
  while (set.size < 4) set.add(ans + set.size * 7);
  return shuffle([...set]).map(fmt);
}
function textChoices(ans, pool) {
  const set = new Set([ans]);
  for (const x of shuffle(pool)) { if (set.size >= 4) break; set.add(x); }
  return shuffle([...set]);
}

const CAPITALS = [
  ['la France', 'Paris', 1], ['l’Espagne', 'Madrid', 1], ['l’Italie', 'Rome', 1], ['l’Allemagne', 'Berlin', 1], ['le Royaume-Uni', 'Londres', 1],
  ['la Belgique', 'Bruxelles', 1], ['le Portugal', 'Lisbonne', 1], ['le Japon', 'Tokyo', 1], ['la Russie', 'Moscou', 1], ['l’Égypte', 'Le Caire', 1],
  ['la Grèce', 'Athènes', 1], ['les Pays-Bas', 'Amsterdam', 2], ['la Suède', 'Stockholm', 2], ['la Norvège', 'Oslo', 2], ['la Pologne', 'Varsovie', 2],
  ['l’Autriche', 'Vienne', 2], ['l’Irlande', 'Dublin', 2], ['le Danemark', 'Copenhague', 2], ['le Canada', 'Ottawa', 2], ['le Brésil', 'Brasília', 2],
  ['l’Argentine', 'Buenos Aires', 2], ['le Maroc', 'Rabat', 2], ['la Chine', 'Pékin', 2], ['l’Inde', 'New Delhi', 2], ['le Mexique', 'Mexico', 2],
  ['la Suisse', 'Berne', 3], ['la Turquie', 'Ankara', 3], ['le Kazakhstan', 'Astana', 3], ['la Nouvelle-Zélande', 'Wellington', 3], ['le Nigeria', 'Abuja', 3],
  ['le Vietnam', 'Hanoï', 3], ['la Finlande', 'Helsinki', 3], ['la Hongrie', 'Budapest', 3], ['le Pérou', 'Lima', 3], ['la Mongolie', 'Oulan-Bator', 3],
  ['le Sénégal', 'Dakar', 2], ['la Tunisie', 'Tunis', 2], ['la Roumanie', 'Bucarest', 3], ['la Colombie', 'Bogota', 3], ['l’Islande', 'Reykjavik', 3],
];
const ELEMENTS = [
  ['l’oxygène', 'O', 1], ['l’hydrogène', 'H', 1], ['le carbone', 'C', 1], ['l’azote', 'N', 1], ['le fer', 'Fe', 1], ['l’or', 'Au', 1],
  ['le sodium', 'Na', 2], ['le potassium', 'K', 2], ['l’argent', 'Ag', 2], ['le cuivre', 'Cu', 2], ['le calcium', 'Ca', 2], ['le soufre', 'S', 2], ['le chlore', 'Cl', 2],
  ['le plomb', 'Pb', 3], ['l’étain', 'Sn', 3], ['le mercure', 'Hg', 3], ['le tungstène', 'W', 3], ['l’antimoine', 'Sb', 3], ['le phosphore', 'P', 3], ['le magnésium', 'Mg', 3],
];
const PLANETS = ['Mercure', 'Vénus', 'la Terre', 'Mars', 'Jupiter', 'Saturne', 'Uranus', 'Neptune'];
const ORD = ['première', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième'];

function roman(n) {
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out;
}

const GENERATORS = [
  // Calcul mental
  (d) => {
    if (d === 1) { const a = R(12, 89), b = R(11, 79); return { cat: 'logique', q: `Combien font ${a} + ${b} ?`, ans: a + b, why: `${a} + ${b} = ${a + b}.` }; }
    if (d === 2) { const a = R(12, 49), b = R(3, 9); return { cat: 'logique', q: `Combien font ${a} × ${b} ?`, ans: a * b, why: `${a} × ${b} = ${a * b}.` }; }
    const a = R(12, 35), b = R(11, 25), c = R(10, 99);
    return { cat: 'logique', q: `Combien font ${a} × ${b} − ${c} ?`, ans: a * b - c, why: `${a} × ${b} = ${a * b}, puis − ${c} = ${a * b - c}.` };
  },
  // Pourcentages
  (d) => {
    const p = d === 1 ? pick([10, 50, 25]) : d === 2 ? pick([20, 15, 75]) : pick([12, 35, 45, 120]);
    const base = d === 1 ? R(2, 20) * 20 : R(4, 40) * 20;
    const ans = Math.round((base * p) / 100);
    return { cat: 'logique', q: `Combien valent ${p} % de ${base} pièces d’or ?`, ans, why: `${base} × ${p} / 100 = ${ans}.` };
  },
  // Suites
  (d) => {
    if (d === 1) { const s = R(2, 20), k = R(2, 9); const seq = [0, 1, 2, 3].map((i) => s + i * k); return { cat: 'logique', q: `Quel nombre suit : ${seq.join(', ')}, … ?`, ans: s + 4 * k, why: `On ajoute ${k} à chaque fois.` }; }
    if (d === 2) { const s = R(2, 5), k = R(2, 3); const seq = [0, 1, 2, 3].map((i) => s * k ** i); return { cat: 'logique', q: `Quel nombre suit : ${seq.join(', ')}, … ?`, ans: s * k ** 4, why: `On multiplie par ${k} à chaque fois.` }; }
    const a = R(1, 4), b = R(2, 6); const seq = [a, b]; while (seq.length < 6) seq.push(seq.at(-1) + seq.at(-2));
    return { cat: 'logique', q: `Quel nombre suit : ${seq.slice(0, 5).join(', ')}, … ?`, ans: seq[5], why: 'Chaque nombre est la somme des deux précédents.' };
  },
  // Capitales
  (d) => {
    const pool = CAPITALS.filter((x) => x[2] === d);
    const [country, cap] = pick(pool);
    return { cat: 'geographie', q: `Quelle est la capitale de ${country} ?`, text: cap, pool: CAPITALS.map((x) => x[1]).filter((x) => x !== cap), why: `La capitale de ${country} est ${cap}.` };
  },
  // Binaire / hexadécimal
  (d) => {
    if (d === 1) { const n = R(3, 15); return { cat: 'informatique', q: `Que vaut le nombre binaire ${n.toString(2)} en décimal ?`, ans: n, why: `${n.toString(2)} en base 2 = ${n}.` }; }
    if (d === 2) { const n = R(17, 63); return { cat: 'informatique', q: `Comment s’écrit ${n} en binaire ?`, text: n.toString(2), pool: [n + 1, n - 1, n + 2, n ^ 4, n ^ 8].map((x) => x.toString(2)).filter((x) => x !== n.toString(2)), why: `${n} = ${n.toString(2)} en base 2.` }; }
    const n = R(26, 250); return { cat: 'informatique', q: `Que vaut 0x${n.toString(16).toUpperCase()} (hexadécimal) en décimal ?`, ans: n, why: `0x${n.toString(16).toUpperCase()} = ${n}.` };
  },
  // Symboles chimiques
  (d) => {
    const [name, sym] = pick(ELEMENTS.filter((x) => x[2] === d));
    return { cat: 'sciences', q: `Quel est le symbole chimique de ${name} ?`, text: sym, pool: ELEMENTS.map((x) => x[1]).filter((x) => x !== sym), why: `Le symbole de ${name} est ${sym}.` };
  },
  // Planètes
  (d) => {
    const i = d === 1 ? R(0, 3) : d === 2 ? R(4, 5) : R(6, 7);
    return { cat: 'sciences', q: `Quelle est la ${ORD[i]} planète en partant du Soleil ?`, text: PLANETS[i], pool: PLANETS.filter((_, k) => k !== i), why: `Ordre : ${PLANETS.join(', ')}.` };
  },
  // Conversions
  (d) => {
    if (d === 1) { const h = R(2, 9); return { cat: 'sciences', q: `Combien de minutes y a-t-il dans ${h} heures ?`, ans: h * 60, why: `${h} × 60 = ${h * 60}.` }; }
    if (d === 2) { const km = R(2, 19) / 2; return { cat: 'sciences', q: `Combien de mètres font ${String(km).replace('.', ',')} km ?`, ans: km * 1000, why: '1 km = 1 000 m.' }; }
    const c = pick([0, 10, 20, 30, 40, 100]); return { cat: 'sciences', q: `Combien font ${c} °C en degrés Fahrenheit ?`, ans: Math.round(c * 9 / 5 + 32), why: '°F = °C × 9/5 + 32.' };
  },
  // Chiffres romains
  (d) => {
    const n = d === 1 ? R(4, 39) : d === 2 ? R(40, 400) : R(1000, 2026);
    return { cat: 'histoire', q: `Quel nombre s’écrit ${roman(n)} en chiffres romains ?`, ans: n, why: `${roman(n)} = ${n}.` };
  },
];

/** Génère une question de difficulté `diff` (1 à 3). */
export function generateQuestion(diff) {
  const g = pick(GENERATORS)(diff);
  let c, a;
  if (g.text !== undefined) { a = g.text; c = textChoices(g.text, g.pool); }
  else { a = nf(g.ans); c = numChoices(g.ans, Math.max(2, Math.round(g.ans * 0.08))); }
  if (!c.includes(a)) c[0] = a;
  return { id: `gen:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, cat: g.cat, diff, q: g.q, c: shuffle(c), a, why: g.why, generated: true };
}
