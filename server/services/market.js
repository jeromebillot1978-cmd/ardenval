/**
 * ============================================================================
 *  Marché à prix dynamiques (partagé entre TOUS les joueurs)
 * ============================================================================
 *  - Prix en or pour 100 unités, stockés dans la table meta (clé « market »).
 *  - Les prix oscillent lentement autour de leur valeur de référence (cycles
 *    de 2 à 4 h) et réagissent aux échanges de tous les royaumes : vendre
 *    beaucoup de bois fait baisser son cours pour tout le monde.
 *  - Ils reviennent progressivement vers la tendance (demi-vie ~10 min).
 *  - Commission (achat plus cher, vente moins chère) réduite par le niveau
 *    du Marché et la relique « Balance d'équité ».
 * ============================================================================
 */
import { MARKET_BASE } from '../../public/shared/gameData.js';
import { marketFee } from '../../public/shared/rules.js';
import * as repo from '../repo.js';
import { GameError, assert } from '../utils/errors.js';

const TRADABLE = Object.keys(MARKET_BASE);
const CYCLE = { wood: 2 * 3600e3, stone: 3 * 3600e3, food: 4 * 3600e3, iron: 5 * 3600e3, crystal: 7 * 3600e3 };
const PHASE = { wood: 0, stone: 2.1, food: 4.2, iron: 1.3, crystal: 3.4 };
const ELASTICITY = 25000; // quantité qui déplace le prix d'un facteur e
const HIST_STEP = 5 * 60e3;

/** Tendance de fond d'une ressource à l'instant t. */
const trendPrice = (r, t) => MARKET_BASE[r] * (1 + 0.18 * Math.sin((2 * Math.PI * t) / CYCLE[r] + PHASE[r]));

/** Fait évoluer les prix jusqu'à `now`. */
function evolve(m, now) {
  for (const r of TRADABLE) {
    const s = m[r] || (m[r] = { p: trendPrice(r, now), hist: [] });
    const dt = Math.max(0, now - (m.at || now));
    s.p += (trendPrice(r, now) - s.p) * (1 - Math.exp(-dt / 600e3));
    s.p = Math.min(MARKET_BASE[r] * 2.5, Math.max(MARKET_BASE[r] * 0.4, s.p));
    if (!s.hist.length || now - (m.histAt || 0) >= HIST_STEP) s.hist.push(Math.round(s.p * 10) / 10);
    if (s.hist.length > 24) s.hist.splice(0, s.hist.length - 24);
  }
  if (now - (m.histAt || 0) >= HIST_STEP) m.histAt = now;
  m.at = now;
  return m;
}

/** Charge (et verrouille) le marché. */
async function load(db, now) {
  const raw = await repo.getMetaForUpdate(db, 'market');
  return evolve(raw ? JSON.parse(raw) : {}, now);
}
const save = (db, m) => repo.setMeta(db, 'market', JSON.stringify(m));

/** Cours actuels avec prix d'achat/vente pour ce joueur. */
export async function marketView(db, state, now) {
  const m = await load(db, now);
  await save(db, m);
  const fee = marketFee(state, now);
  const out = { fee };
  for (const r of TRADABLE) {
    const s = m[r];
    const prev = s.hist.length > 1 ? s.hist[s.hist.length - 2] : s.p;
    out[r] = { price: s.p, buy: s.p * (1 + fee), sell: s.p * (1 - fee), trend: s.p - prev, hist: s.hist, base: MARKET_BASE[r] };
  }
  return out;
}

/** Achat (side = 'buy') ou vente (side = 'sell') de `qty` unités contre de l'or. */
export async function tradeMarket(db, state, res, side, qty, now) {
  assert(state.buildings.market >= 1, 'Construisez un Marché pour commercer.');
  assert(TRADABLE.includes(res), 'Ressource non échangeable.');
  assert(Number.isInteger(qty) && qty >= 10 && qty <= 1e7, 'Quantité invalide (minimum 10).');
  const m = await load(db, now);
  const fee = marketFee(state, now);
  const s = m[res];
  let gold;
  if (side === 'buy') {
    gold = Math.ceil((qty / 100) * s.p * (1 + fee));
    if (state.resources.gold < gold) throw new GameError(`Il vous faut ${gold} or pour cet achat.`);
    state.resources.gold -= gold;
    state.resources[res] += qty;
    s.p *= Math.exp(qty / ELASTICITY);
  } else if (side === 'sell') {
    assert(state.resources[res] >= qty, 'Vous n’avez pas assez de cette ressource.');
    gold = Math.floor((qty / 100) * s.p * (1 - fee));
    state.resources[res] -= qty;
    state.resources.gold += gold;
    s.p *= Math.exp(-qty / ELASTICITY);
  } else throw new GameError('Opération inconnue.');
  s.p = Math.min(MARKET_BASE[res] * 2.5, Math.max(MARKET_BASE[res] * 0.4, s.p));
  await save(db, m);
  state.stats.goldTraded = (state.stats.goldTraded || 0) + gold;
  return { gold, qty, res, side, newPrice: s.p };
}
