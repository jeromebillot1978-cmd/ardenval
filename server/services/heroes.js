/**
 * ============================================================================
 *  Héros : expérience, talents, équipement, inventaire, forge, taverne
 * ============================================================================
 *  Le héros actif est `state.hero` ; les héros en réserve sont dans
 *  `state.heroRoster`. Chaque héros porte son propre équipement
 *  (hero.equip[slot] = objet). Les objets non portés sont dans
 *  `state.inventory` (40 places).
 * ============================================================================
 */
import {
  HERO, HERO_CLASSES, TALENTS, TALENT_BRANCHES, ITEM_SLOTS, RARITIES, ITEM_BASES, AFFIXES, ARTEFACTS,
  APPEARANCE, TAVERN_NAMES, LEGENDARY_NAMES, RARITY_PREFIX, RESOURCES,
} from '../../public/shared/gameData.js';
import { heroXpToNext, bonuses, canAfford, scaleCost } from '../../public/shared/rules.js';
import { GameError, assert } from '../utils/errors.js';
import { bump } from './quests.js';

const uid = () => Math.random().toString(36).slice(2, 10);
const pick = (arr, rand = Math.random) => arr[Math.floor(rand() * arr.length)];
const round3 = (v) => Math.round(v * 1000) / 1000;

/* -------------------------------------------------------------------------- */
/*  Création et migration                                                      */
/* -------------------------------------------------------------------------- */
export function defaultAppearance(rand = Math.random) {
  return {
    skin: pick(APPEARANCE.skin, rand), hair: pick(APPEARANCE.hair, rand), hairStyle: pick(APPEARANCE.hairStyle, rand),
    beard: pick(APPEARANCE.beard, rand), cape: pick(APPEARANCE.cape, rand), armor: pick(APPEARANCE.armor, rand), emblem: pick(APPEARANCE.emblem, rand),
  };
}
export function newHero(name, cls = 'knight', level = 1, rand = Math.random) {
  return {
    id: uid(), name, cls, level, xp: 0, points: Math.max(0, level - 1), talents: {}, equip: {},
    appearance: defaultAppearance(rand), woundedUntil: 0,
  };
}
/** Complète un héros d'une ancienne sauvegarde (le niveau suivait celui du royaume). */
export function upgradeHero(hero, kingdomLevel) {
  if (hero.cls) return hero;
  return Object.assign(hero, {
    id: uid(), cls: 'knight', level: Math.max(1, kingdomLevel), xp: 0, points: Math.max(0, kingdomLevel - 1),
    talents: {}, equip: {}, appearance: { ...defaultAppearance(), cape: '#8b1e24', emblem: '🦁' },
  });
}

/* -------------------------------------------------------------------------- */
/*  Expérience                                                                 */
/* -------------------------------------------------------------------------- */
/** Niveau maximal du héros : 100, et au plus 10 niveaux au-dessus du royaume. */
export const heroLevelCap = (state) => Math.min(HERO.maxLevel, (state.level || 1) + 10);

export function addHeroXp(state, amount, ctx, now = Date.now()) {
  const h = state.hero;
  if (!h || !amount) return;
  const cap = heroLevelCap(state);
  if (h.level >= cap) { h.xp = Math.min(h.xp, heroXpToNext(h.level) - 1); return; }
  h.xp += Math.round(amount * (1 + bonuses(state, now).heroXp));
  while (h.level < cap && h.xp >= heroXpToNext(h.level)) {
    h.xp -= heroXpToNext(h.level);
    h.level += 1;
    h.points += 1;
    state.stats.heroMaxLevel = Math.max(state.stats.heroMaxLevel || 0, h.level);
    ctx?.notify('success', `🦸 ${h.name} passe niveau ${h.level}`, 'Un point de talent à dépenser dans l’écran Héros.');
  }
  if (h.level >= cap) h.xp = Math.min(h.xp, heroXpToNext(h.level) - 1);
}

/* -------------------------------------------------------------------------- */
/*  Talents                                                                    */
/* -------------------------------------------------------------------------- */
const branchPoints = (hero, branch) => Object.entries(hero.talents || {})
  .filter(([id]) => TALENTS[id]?.branch === branch).reduce((s, [, r]) => s + r, 0);

export function learnTalent(state, id) {
  const t = TALENTS[id];
  const h = state.hero;
  assert(t, 'Talent inconnu.');
  assert(h.points > 0, 'Aucun point de talent disponible (1 point par niveau du héros).');
  const rank = h.talents[id] || 0;
  assert(rank < t.max, 'Ce talent est déjà au maximum.');
  const need = t.tier * 4;
  assert(branchPoints(h, t.branch) >= need, `Placez d’abord ${need} points dans la branche ${TALENT_BRANCHES[t.branch].name}.`);
  h.talents[id] = rank + 1;
  h.points -= 1;
}
export const talentResetCost = (hero) => ({ gold: 200 * hero.level });
export function resetTalents(state) {
  const h = state.hero;
  const spent = Object.values(h.talents).reduce((s, r) => s + r, 0);
  assert(spent > 0, 'Aucun talent à réinitialiser.');
  pay(state, talentResetCost(h));
  h.talents = {};
  h.points += spent;
}

/* -------------------------------------------------------------------------- */
/*  Objets                                                                     */
/* -------------------------------------------------------------------------- */
function rollRarity(level, luck, rand) {
  // La chance (forge, niveau) gonfle les raretés supérieures.
  const w = Object.entries(RARITIES).filter(([k]) => k !== 'artefact')
    .map(([k, r]) => [k, k === 'common' ? r.weight : r.weight * (1 + luck + level / 40)]);
  const total = w.reduce((s, [, x]) => s + x, 0);
  let x = rand() * total;
  for (const [k, v] of w) { x -= v; if (x <= 0) return k; }
  return 'common';
}

/**
 * Crée un objet aléatoire.
 * @param level  niveau de l'objet (≈ niveau du royaume)
 * @param opts   { slot, rarity, luck (0..2), rand }
 */
export function rollItem(level, { slot, rarity, luck = 0, rand = Math.random } = {}) {
  slot = slot || pick(Object.keys(ITEM_BASES), rand);
  rarity = rarity || rollRarity(level, luck, rand);
  const R = RARITIES[rarity];
  const base = pick(ITEM_BASES[slot], rand);
  const power = Math.max(1, level) * R.power;
  const mods = { [ITEM_SLOTS[slot].main]: round3(0.03 + 0.0028 * power) };
  const pool = Object.keys(AFFIXES);
  for (let k = 0; k < R.affixes; k++) {
    const key = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    mods[key] = round3(AFFIXES[key].per * (3 + power * 0.12) * (0.7 + rand() * 0.3));
  }
  let name = base.name + (RARITY_PREFIX[rarity]?.[1] || '');
  if (rarity === 'legendary') name = `${base.name} « ${pick(LEGENDARY_NAMES, rand)} »`;
  return { id: uid(), slot, name, icon: base.icon, rarity, level: Math.max(1, Math.round(level)), mods };
}

/** Crée un artefact (objet unique de l'emplacement « artefact »). */
export function makeArtefact(id, level) {
  const a = ARTEFACTS[id];
  return { id: uid(), slot: 'artefact', artefact: id, name: a.name, icon: a.icon, rarity: 'artefact', level, mods: {} };
}

/** Ajoute un objet à l'inventaire (recyclé automatiquement s'il est plein). */
export function giveItem(state, item, ctx) {
  state.inventory = state.inventory || [];
  bump(state, 'itemsFound');
  if (item.rarity === 'legendary') bump(state, 'legendaryFound');
  if (item.rarity === 'artefact') bump(state, 'artefactsFound');
  const label = `${item.icon} ${item.name} (${RARITIES[item.rarity].name})`;
  if (state.inventory.length >= HERO.inventorySize) {
    const v = salvageValue(item);
    for (const r of Object.keys(v)) state.resources[r] += v[r];
    ctx?.notify('info', '🎒 Inventaire plein', `${label} est recyclé automatiquement : +${v.crystal} cristal, +${v.iron} fer.`);
    return null;
  }
  state.inventory.push(item);
  ctx?.notify(item.rarity === 'legendary' || item.rarity === 'artefact' ? 'achievement' : 'success', '🎁 Objet trouvé', label);
  return item;
}

/** Chance de butin d'objet après un combat gagné. */
export function maybeDropItem(state, level, chance, ctx, now = Date.now(), rand = Math.random) {
  const bo = bonuses(state, now);
  if (rand() >= chance * (1 + (bo.loot || 0))) return null;
  return giveItem(state, rollItem(level, { luck: (state.buildings.forge || 0) / 20, rand }), ctx);
}

export const salvageValue = (item) => {
  const k = 1 + item.level / 20;
  return { crystal: Math.round(RARITIES[item.rarity].salvage * k), iron: Math.round(RARITIES[item.rarity].salvage * 8 * k) };
};

function pay(state, cost) {
  if (!canAfford(state.resources, cost)) throw new GameError('Ressources insuffisantes.');
  for (const r of RESOURCES) state.resources[r] -= cost[r] || 0;
}

function findItem(state, itemId) {
  const i = (state.inventory || []).findIndex((it) => it.id === itemId);
  assert(i >= 0, 'Objet introuvable dans l’inventaire.');
  return i;
}

export function equipItem(state, itemId) {
  const i = findItem(state, itemId);
  const item = state.inventory[i];
  assert(item.level <= state.hero.level + 5, `Niveau de héros ${item.level - 5} requis.`);
  const prev = state.hero.equip[item.slot];
  state.inventory.splice(i, 1);
  state.hero.equip[item.slot] = item;
  if (prev) state.inventory.push(prev);
}
export function unequipItem(state, slot) {
  assert(ITEM_SLOTS[slot], 'Emplacement inconnu.');
  const item = state.hero.equip[slot];
  assert(item, 'Rien n’est équipé ici.');
  assert((state.inventory || []).length < HERO.inventorySize, 'Inventaire plein.');
  delete state.hero.equip[slot];
  state.inventory.push(item);
}
export function salvageItem(state, itemId, ctx) {
  const i = findItem(state, itemId);
  const [item] = state.inventory.splice(i, 1);
  const v = salvageValue(item);
  for (const r of Object.keys(v)) state.resources[r] += v[r];
  ctx.notify('info', '♻️ Recyclage', `${item.name} : +${v.crystal} cristal, +${v.iron} fer.`);
  return v;
}

/** Coût de fabrication d'un objet à la forge (selon le niveau du royaume). */
export const craftCost = (level) => {
  const k = Math.pow(1.09, level - 1);
  return scaleCost({ iron: 60, gold: 80, crystal: 3 }, k);
};
export function craftItem(state, slot, ctx) {
  assert((state.buildings.forge || 0) >= 1, 'Construisez d’abord une Forge.');
  assert(ITEM_BASES[slot], 'Emplacement invalide.');
  assert((state.inventory || []).length < HERO.inventorySize, 'Inventaire plein.');
  pay(state, craftCost(state.level));
  bump(state, 'itemsCrafted');
  return giveItem(state, rollItem(state.level, { slot, luck: 0.3 + (state.buildings.forge || 0) / 12 }), ctx);
}

/* -------------------------------------------------------------------------- */
/*  Apparence et nom                                                           */
/* -------------------------------------------------------------------------- */
export function setAppearance(state, look) {
  const out = { ...state.hero.appearance };
  for (const [k, options] of Object.entries(APPEARANCE)) {
    if (look?.[k] !== undefined) {
      assert(options.includes(look[k]), 'Option d’apparence invalide.');
      out[k] = look[k];
    }
  }
  state.hero.appearance = out;
}
export function setHeroClass(state, cls) {
  assert(HERO_CLASSES[cls], 'Classe inconnue.');
  const h = state.hero;
  if (h.cls === cls) return;
  // Le premier changement est gratuit ; ensuite 500 or × niveau.
  if (h.classChanged) pay(state, { gold: 500 * h.level });
  h.cls = cls;
  h.classChanged = true;
}

/* -------------------------------------------------------------------------- */
/*  Taverne                                                                    */
/* -------------------------------------------------------------------------- */
export const tavernSlots = (state) => {
  const t = state.buildings.tavern || 0;
  return t >= 15 ? 4 : t >= 10 ? 3 : t >= 5 ? 2 : t >= 1 ? 1 : 0;
};
const TAVERN_REFRESH = 6 * 3600 * 1000;

export function tavernView(state, now) {
  if ((state.buildings.tavern || 0) < 1) return { offers: [], slots: 0, refreshIn: 0 };
  if (!state.tavern || now >= state.tavern.refreshAt) {
    const lvl = Math.max(1, Math.floor((state.level || 1) * 0.6));
    state.tavern = {
      refreshAt: now + TAVERN_REFRESH,
      offers: Array.from({ length: 3 }, () => {
        const cls = pick(Object.keys(HERO_CLASSES));
        const level = Math.max(1, lvl + Math.floor(Math.random() * 5) - 2);
        return { key: uid(), name: pick(TAVERN_NAMES), cls, level, cost: { gold: 300 + 120 * level, food: 200 + 40 * level } };
      }),
    };
  }
  return { offers: state.tavern.offers, slots: tavernSlots(state), refreshIn: Math.ceil((state.tavern.refreshAt - now) / 1000) };
}

export function recruitHero(state, key, ctx, now) {
  tavernView(state, now);
  const i = state.tavern.offers.findIndex((o) => o.key === key);
  assert(i >= 0, 'Cet aventurier est reparti.');
  state.heroRoster = state.heroRoster || [];
  assert(state.heroRoster.length < tavernSlots(state), 'Plus de place pour un héros : améliorez la Taverne.');
  const o = state.tavern.offers[i];
  pay(state, o.cost);
  state.tavern.offers.splice(i, 1);
  const h = newHero(o.name, o.cls, o.level);
  state.heroRoster.push(h);
  bump(state, 'heroesRecruited');
  ctx.notify('success', '🍺 Nouveau héros', `${o.name} (${HERO_CLASSES[o.cls].name}, niv. ${o.level}) rejoint votre compagnie.`);
}

/** Échange le héros actif avec un héros de réserve. */
export function switchHero(state, heroId, now) {
  const i = (state.heroRoster || []).findIndex((h) => h.id === heroId);
  assert(i >= 0, 'Héros introuvable.');
  const next = state.heroRoster[i];
  state.heroRoster[i] = state.hero;
  state.hero = next;
  void now;
}
export function dismissHero(state, heroId) {
  const i = (state.heroRoster || []).findIndex((h) => h.id === heroId);
  assert(i >= 0, 'Héros introuvable.');
  const h = state.heroRoster[i];
  const items = Object.values(h.equip || {});
  assert((state.inventory || []).length + items.length <= HERO.inventorySize, 'Libérez de la place dans l’inventaire pour récupérer son équipement.');
  state.inventory.push(...items);
  state.heroRoster.splice(i, 1);
}
