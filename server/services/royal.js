/**
 * ============================================================================
 *  Événements du Royaume : décisions, réputation royale, conséquences
 *  différées, chaînes narratives, chronique
 * ============================================================================
 *  Tout l'état vit dans `state.royal` (JSON du royaume, aucune table SQL).
 *  Les issues sont tirées côté serveur ; les conséquences cachées ne sont
 *  jamais envoyées au navigateur avant d'être survenues.
 * ============================================================================
 */
import { GAME, UNITS, UNIT_ORDER, HERO } from '../../public/shared/gameData.js';
import {
  KINGDOM_EVENTS, KINGDOM_EVENT_BY_ID, CHAINS, ROYAL, RARITY, CATEGORIES, REPUTATION, reputationTier,
  SPECIAL_BUILDINGS, EMBLEMS, COSMETICS,
} from '../../public/shared/content/kingdomEvents.js';
import { mapCenter } from '../../public/shared/rules.js';
import { assert, GameError } from '../utils/errors.js';
import { bump, chronicle } from './quests.js';
import { applyEffects } from './exploration.js';
import { makeArmy, enemyTargetPower, getWorld, idx, xy, inBounds } from './worldgen.js';
import { enemySide } from './combat.js';
import * as engine from './engine.js';

const H = 3600000;
const uid = () => Math.random().toString(36).slice(2, 10);
const rand = (a, b) => a + Math.random() * (b - a);

/* -------------------------------------------------------------------------- */
/*  État                                                                       */
/* -------------------------------------------------------------------------- */
export function ensureRoyal(state, now) {
  if (!state.royal) {
    state.royal = {
      rep: 0, pending: [], nextAt: now + ROYAL.firstMinutes * 60000, chains: {}, scheduled: [], later: [], log: [],
      flags: [], buildings: [], emblems: [], cosmetics: [], emblem: null, banner: null, recent: [],
    };
  }
  const r = state.royal;
  for (const k of ['pending', 'scheduled', 'later', 'log', 'flags', 'buildings', 'emblems', 'cosmetics', 'recent']) r[k] ||= [];
  r.chains ||= {};
  return r;
}

function log(state, entry, now) {
  const r = state.royal;
  r.log.unshift({ at: now, ...entry });
  if (r.log.length > ROYAL.logMax) r.log.length = ROYAL.logMax;
}

/* -------------------------------------------------------------------------- */
/*  Définitions (événement simple ou chapitre de chaîne)                       */
/* -------------------------------------------------------------------------- */
function defOf(p) {
  if (p.chain) {
    const ch = CHAINS[p.chain];
    const c = ch?.chapters[p.k];
    if (!c) return null;
    return { ...c, id: `${p.chain}:${p.k}`, cat: 'chain', rarity: ch.rarity, chainName: ch.name, chapter: p.k + 1, chapters: ch.chapters.length };
  }
  return KINGDOM_EVENT_BY_ID[p.id] || null;
}

/** Conditions d'apparition : niveau, bâtiments, population, richesse, réputation, mémoire, régions, boss. */
function eligible(state, cond = {}) {
  const r = state.royal;
  if (cond.level && state.level < cond.level) return false;
  if (cond.building) for (const [b, l] of Object.entries(cond.building)) if ((state.buildings[b] || 0) < l) return false;
  if (cond.villagers && (state.villagers || 0) < cond.villagers) return false;
  if (cond.gold && (state.resources.gold || 0) < cond.gold) return false;
  if (cond.rep && (r.rep < cond.rep[0] || r.rep > cond.rep[1])) return false;
  if (cond.flag && !r.flags.includes(cond.flag)) return false;
  if (cond.regions && (state.exploration?.regionsSeen?.length || 1) < cond.regions) return false;
  if (cond.bossKills && (state.stats.regionBossesKilled || 0) < cond.bossKills) return false;
  return true;
}

function pickRarity() {
  let x = Math.random() * 100;
  for (const [k, v] of Object.entries(RARITY)) { x -= v.weight; if (x <= 0) return k; }
  return 'common';
}
const ORDER = ['legendary', 'epic', 'rare', 'common'];

function pickEvent(state) {
  const r = state.royal;
  const ok = KINGDOM_EVENTS.filter((e) => eligible(state, e.cond) && !r.recent.includes(e.id) && !r.pending.some((p) => p.id === e.id));
  let rar = pickRarity();
  // Repli vers une rareté inférieure s'il n'y a rien d'éligible.
  for (let k = ORDER.indexOf(rar); k < ORDER.length; k++) {
    const pool = ok.filter((e) => e.rarity === ORDER[k]);
    // Les suites de décisions passées sont favorisées (le royaume se souvient).
    const weighted = pool.flatMap((e) => (e.cond.flag ? [e, e, e] : [e]));
    if (weighted.length) return weighted[Math.floor(Math.random() * weighted.length)];
    rar = ORDER[k];
  }
  return ok[0] || null;
}

function startableChains(state) {
  return Object.entries(CHAINS).filter(([id, c]) => !state.royal.chains[id] && eligible(state, c.cond));
}

function pushPending(state, p, now, ctx) {
  const r = state.royal;
  r.pending.push({ uid: uid(), at: now, expires: now + ROYAL.expireHours * H, lvl: Math.max(1, state.level), ...p });
  const def = defOf(p);
  if (def) ctx?.notify('event', `📜 ${def.title}`, p.chain ? `Nouveau chapitre de « ${CHAINS[p.chain].name} ». Le conseil attend votre décision.` : 'Le conseil royal attend votre décision.');
}

/* -------------------------------------------------------------------------- */
/*  Mise à jour paresseuse                                                     */
/* -------------------------------------------------------------------------- */
export function tickRoyal(state, now, ctx) {
  const r = ensureRoyal(state, now);
  // Pas d'événement pendant le tutoriel.
  if (state.onboarding && !state.onboarding.done) { r.nextAt = Math.max(r.nextAt, now + ROYAL.firstMinutes * 60000); return; }

  // Décisions expirées : le conseil tranche sans vous (sans conséquence).
  for (const p of r.pending.filter((x) => x.expires <= now)) {
    const def = defOf(p);
    if (def) log(state, { kind: 'expired', icon: '⌛', title: def.title, text: 'Faute de décision royale, le conseil a laissé l’affaire s’éteindre.', cat: def.cat, rarity: def.rarity }, now);
    if (p.chain) r.chains[p.chain] = { ...(r.chains[p.chain] || {}), status: 'lost', at: now };
  }
  r.pending = r.pending.filter((x) => x.expires > now);

  // Conséquences cachées arrivées à échéance.
  for (const c of r.later.filter((x) => x.at <= now)) {
    const out = rollOutcome(state, c.roll);
    const lines = applyFx(state, out.fx, c.lvl, ctx, now);
    log(state, { kind: 'consequence', icon: c.icon || '🔮', title: c.title, text: out.text, lines, cat: c.cat, rarity: c.rarity }, now);
    if (lines.length || Object.keys(out.fx).length) chronicle(state, '🔮', `Conséquence de « ${c.title} » : ${out.text}`, now);
    ctx.notify(out.bias === 'bad' ? 'danger' : 'achievement', `🔮 Conséquence : ${c.title}`, `${out.text}${lines.length ? ` (${lines.join(', ')})` : ''}`);
    bump(state, 'royalConsequences');
  }
  r.later = r.later.filter((x) => x.at > now);

  // Chapitres de chaînes arrivés.
  for (const s of r.scheduled.filter((x) => x.at <= now)) {
    if (r.pending.length >= ROYAL.maxPending + 1) { s.at = now + 30 * 60000; continue; }
    pushPending(state, { chain: s.chain, k: s.k }, now, ctx);
    s.done = true;
  }
  r.scheduled = r.scheduled.filter((x) => !x.done);

  // Nouvel événement (au plus un par mise à jour : pas d'avalanche au retour).
  if (now >= r.nextAt) {
    r.nextAt = now + rand(ROYAL.minMinutes, ROYAL.maxMinutes) * 60000;
    if (r.pending.length < ROYAL.maxPending) {
      const chains = startableChains(state);
      if (chains.length && Math.random() < ROYAL.chainStartChance) {
        const [id] = chains[Math.floor(Math.random() * chains.length)];
        r.chains[id] = { status: 'active', k: 0, at: now };
        pushPending(state, { chain: id, k: 0 }, now, ctx);
      } else {
        const ev = pickEvent(state);
        if (ev) {
          pushPending(state, { id: ev.id }, now, ctx);
          r.recent.unshift(ev.id);
          if (r.recent.length > 15) r.recent.length = 15;
        }
      }
    }
  }
  // Statistiques de réputation (succès).
  const tier = reputationTier(r.rep);
  if (tier.id === 'legendary') state.stats.repLegendary = 1;
  if (tier.id === 'tyrant') state.stats.repTyrant = 1;
}

/* -------------------------------------------------------------------------- */
/*  Tirage et effets                                                           */
/* -------------------------------------------------------------------------- */
function rollOutcome(state, outcomes) {
  const tier = reputationTier(state.royal.rep).id;
  const goodRep = tier === 'admired' || tier === 'legendary';
  const badRep = tier === 'feared' || tier === 'tyrant';
  const flags = state.royal.flags;
  const w = outcomes.map((o) => o.p * ((o.bias === 'good' && goodRep) || (o.bias === 'bad' && badRep) ? 2 : 1) * (o.flagBoost && flags.includes(o.flagBoost) ? 3 : 1));
  const total = w.reduce((s, x) => s + x, 0);
  let x = Math.random() * total;
  for (let i = 0; i < outcomes.length; i++) { x -= w[i]; if (x <= 0) return outcomes[i]; }
  return outcomes[outcomes.length - 1];
}

/** Révèle gratuitement `n` cases vides en bordure du brouillard. */
function revealFrontier(state, n) {
  const world = getWorld(state.map.seed);
  const N = GAME.mapSize;
  const cands = [];
  for (let i = 0; i < N * N; i++) {
    if (state.map.explored[i] || world.poi.has(i)) continue;
    const [x, y] = xy(i);
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1 && !near; dx++) if (inBounds(x + dx, y + dy) && state.map.explored[idx(x + dx, y + dy)]) near = true;
    if (near) cands.push(i);
  }
  let k = 0;
  while (k < n && cands.length) {
    const i = cands.splice(Math.floor(Math.random() * cands.length), 1)[0];
    state.map.explored[i] = 1;
    bump(state, 'tilesExplored');
    k++;
  }
  return k;
}

/** Applique des effets d'événement ; retourne les lignes lisibles. */
export function applyFx(state, fx, lvl, ctx, now) {
  const r = state.royal;
  const rest = { ...fx };
  const lines = [];
  for (const k of ['rep', 'morale', 'army', 'loss', 'building', 'emblem', 'cosmetic', 'flag', 'unflag', 'later', 'next', 'nextIn', 'end', 'fight', 'reveal']) delete rest[k];
  lines.push(...applyEffects(state, rest, lvl, ctx, now));
  if (fx.rep) {
    const before = reputationTier(r.rep);
    r.rep = Math.max(-100, Math.min(100, r.rep + fx.rep));
    const after = reputationTier(r.rep);
    lines.push(`${fx.rep > 0 ? '+' : ''}${fx.rep} réputation`);
    if (after.id !== before.id) {
      lines.push(`${after.icon} vous êtes désormais ${after.name}`);
      chronicle(state, after.icon, `Le peuple considère désormais son souverain comme ${after.name.toLowerCase()}.`, now);
      log(state, { kind: 'reputation', icon: after.icon, title: `Réputation : ${after.name}`, text: after.desc }, now);
    }
  }
  if (fx.morale) {
    const id = 'royal:morale';
    state.buffs = (state.buffs || []).filter((b) => b.id !== id);
    state.buffs.push({ id, title: fx.morale > 0 ? 'Moral au plus haut' : 'Moral en berne', icon: fx.morale > 0 ? '🔥' : '😞', mods: { atk: fx.morale / 100 }, until: now + 3 * H });
    lines.push(`moral ${fx.morale > 0 ? '+' : ''}${fx.morale} %`);
  }
  if (fx.army) {
    const k = 1 + Math.floor(Math.max(1, lvl) / 8);
    for (const [u, n] of Object.entries(fx.army)) {
      if (!UNITS[u]) continue;
      const add = Math.max(1, Math.round(n * k));
      state.army[u] = (state.army[u] || 0) + add;
      lines.push(`+${add} ${UNITS[u].name.toLowerCase()}`);
    }
  }
  if (fx.loss) {
    let lost = 0;
    for (const u of UNIT_ORDER) {
      const n = state.army[u] || 0;
      const l = Math.floor(n * fx.loss);
      state.army[u] = n - l;
      lost += l;
    }
    if (lost) lines.push(`−${lost} soldats`);
  }
  if (fx.reveal) lines.push(`${revealFrontier(state, fx.reveal)} cases révélées`);
  if (fx.building && SPECIAL_BUILDINGS[fx.building]) {
    const b = SPECIAL_BUILDINGS[fx.building];
    if (!r.buildings.includes(fx.building)) {
      r.buildings.push(fx.building);
      bump(state, 'specialBuildings');
      chronicle(state, b.icon, `Construction d’un bâtiment unique : ${b.name}.`, now);
      lines.push(`${b.icon} bâtiment spécial : ${b.name}`);
    } else { const c = 20 + lvl * 2; state.resources.crystal += c; lines.push(`+${c} cristal (${b.name} déjà bâti)`); }
  }
  if (fx.emblem && EMBLEMS[fx.emblem] && !r.emblems.includes(fx.emblem)) {
    r.emblems.push(fx.emblem);
    if (!r.emblem) r.emblem = fx.emblem;
    lines.push(`${EMBLEMS[fx.emblem].icon} emblème : ${EMBLEMS[fx.emblem].name}`);
  }
  if (fx.cosmetic && COSMETICS[fx.cosmetic] && !r.cosmetics.includes(fx.cosmetic)) {
    r.cosmetics.push(fx.cosmetic);
    if (!r.banner) r.banner = fx.cosmetic;
    lines.push(`${COSMETICS[fx.cosmetic].icon} apparence : ${COSMETICS[fx.cosmetic].name}`);
  }
  if (fx.flag && !r.flags.includes(fx.flag)) r.flags.push(fx.flag);
  if (fx.unflag) r.flags = r.flags.filter((f) => f !== fx.unflag);
  return lines;
}

/* -------------------------------------------------------------------------- */
/*  Décision du joueur                                                         */
/* -------------------------------------------------------------------------- */
export function decide(state, pendingUid, choiceIdx, payload, now, ctx) {
  const r = ensureRoyal(state, now);
  const k = r.pending.findIndex((p) => p.uid === pendingUid);
  assert(k >= 0, 'Cette affaire n’attend plus votre décision.');
  const p = r.pending[k];
  const def = defOf(p);
  assert(def, 'Événement inconnu.');
  const ch = def.choices[Number(choiceIdx)];
  assert(ch, 'Choix invalide.');
  const out = rollOutcome(state, ch.outcomes);
  const fx = { ...out.fx };
  const lvl = p.lvl || state.level;
  let battle = null;
  let won = true;
  if (fx.fight) {
    const army = makeArmy(Math.max(1, lvl), 'raid', enemyTargetPower(Math.max(1, lvl)) * fx.fight.mult);
    battle = engine.fight(state, payload, enemySide(army), now);
    won = battle.winner === 'attacker';
    const [x, y] = [mapCenter(), mapCenter()];
    ctx.report('battle', `${won ? 'Victoire' : 'Défaite'} — ${def.title}`, { ...battle, perspective: 'attacker', location: { x, y } });
  }
  r.pending.splice(k, 1);
  // Défaite : seules les conséquences négatives s'appliquent.
  const applied = won ? fx : { rep: Math.min(0, fx.rep || 0), morale: -6, next: fx.next, nextIn: fx.nextIn, end: fx.end };
  const lines = applyFx(state, applied, lvl, ctx, now);
  const text = won ? out.text : `${out.text} Mais vos troupes sont repoussées.`;

  // Conséquence cachée : programmée, jamais dévoilée.
  if (won && fx.later) {
    r.later.push({ at: now + rand(fx.later.min, fx.later.max) * H, roll: fx.later.roll, lvl, title: def.title, icon: def.icon, cat: def.cat, rarity: def.rarity });
    lines.push('🔮 quelque chose a été mis en mouvement…');
  }
  // Chaîne narrative : chapitre suivant ou fin.
  if (p.chain) {
    const c = r.chains[p.chain] ||= { status: 'active' };
    if (applied.next !== undefined) {
      c.k = applied.next; c.status = 'active';
      r.scheduled.push({ chain: p.chain, k: applied.next, at: now + (applied.nextIn || 8) * H });
      lines.push('📜 l’histoire continue…');
    } else {
      c.status = 'done'; c.at = now;
      bump(state, 'chainsCompleted');
      chronicle(state, CHAINS[p.chain].icon, `Fin de l’histoire « ${CHAINS[p.chain].name} » : ${text}`, now);
    }
  }
  bump(state, 'royalDecisions');
  if (def.rarity === 'legendary') bump(state, 'legendaryEvents');
  if (def.rarity === 'epic' || def.rarity === 'legendary') chronicle(state, def.icon, `${def.title} — ${ch.label} : ${text}`, now);
  log(state, { kind: p.chain ? 'chain' : 'decision', icon: def.icon, title: def.title, choice: ch.label, text, lines, cat: def.cat, rarity: def.rarity, chain: p.chain || null, chapter: p.chain ? p.k + 1 : null }, now);
  ctx.notify(won ? 'event' : 'danger', `${def.icon} ${def.title}`, `${text}${lines.length ? ` ${lines.join(', ')}.` : ''}`);
  return { text, lines, won, battle, icon: def.icon, title: def.title };
}

export function setEmblem(state, id, now) {
  const r = ensureRoyal(state, now);
  assert(id === null || r.emblems.includes(id), 'Emblème non débloqué.');
  r.emblem = id;
}
export function setBanner(state, id, now) {
  const r = ensureRoyal(state, now);
  assert(id === null || r.cosmetics.includes(id), 'Apparence non débloquée.');
  r.banner = id;
}

/* -------------------------------------------------------------------------- */
/*  Vue publique                                                               */
/* -------------------------------------------------------------------------- */
const FX_ICONS = { wood: '🪵', stone: '🪨', food: '🌾', iron: '⛓️', gold: '🪙', crystal: '💎', xp: '✨', villagers: '👪', scouts: '🧭', item: '🎁', relic: '🏺', relicChance: '🏺', artefact: '🌟', artefactChance: '🌟',
  buff: '⏳', title: '👑', hero: '🦸', rep: '⚖️', morale: '🔥', army: '⚔️', loss: '💀', wound: '🩹', building: '🏛️', emblem: '🛡️', cosmetic: '🎨', fight: '⚔️', reveal: '🗺️', later: '🔮', next: '📜' };

function choiceIcons(ch) {
  const good = new Set(), bad = new Set();
  for (const o of ch.outcomes) {
    for (const [k, v] of Object.entries(o.fx)) {
      if (['flag', 'unflag', 'nextIn', 'end'].includes(k)) continue;
      const icon = FX_ICONS[k];
      if (!icon) continue;
      const negative = (typeof v === 'number' && v < 0 && k !== 'loss') || k === 'loss' || k === 'wound';
      (negative ? bad : good).add(icon);
    }
  }
  return { good: [...good], bad: [...bad] };
}

export function royalView(state, now) {
  const r = ensureRoyal(state, now);
  const tier = reputationTier(r.rep);
  const pending = r.pending.map((p) => {
    const def = defOf(p);
    if (!def) return null;
    return {
      uid: p.uid, icon: def.icon, title: def.title, text: def.text, cat: def.cat, catName: CATEGORIES[def.cat].name, rarity: def.rarity,
      chainName: def.chainName || null, chapter: def.chapter || null, chapters: def.chapters || null,
      expiresIn: Math.max(0, Math.ceil((p.expires - now) / 1000)),
      choices: def.choices.map((c) => {
        const f = c.outcomes.find((o) => o.fx.fight);
        return { label: c.label, risk: c.risk, reward: c.reward, icons: choiceIcons(c), fight: !!f, power: f ? Math.round(enemyTargetPower(Math.max(1, p.lvl)) * f.fx.fight.mult) : 0 };
      }),
    };
  }).filter(Boolean);
  const chains = Object.entries(CHAINS).map(([id, c]) => {
    const st = r.chains[id];
    return { id, name: st ? c.name : '???', icon: st ? c.icon : '❔', status: st?.status || 'unknown', chapter: st ? (st.status === 'done' ? c.chapters.length : (st.k || 0) + 1) : 0, chapters: c.chapters.length };
  });
  return {
    rep: r.rep, tier: { id: tier.id, name: tier.name, icon: tier.icon, color: tier.color, desc: tier.desc },
    tiers: REPUTATION.map((t) => ({ id: t.id, name: t.name, icon: t.icon, min: t.min, color: t.color })),
    pending, log: r.log.slice(0, 120), chains,
    buildings: r.buildings, emblems: r.emblems, cosmetics: r.cosmetics, emblem: r.emblem, banner: r.banner,
    waiting: r.later.length, nextIn: Math.max(0, Math.ceil((r.nextAt - now) / 1000)),
  };
}

export { GameError, HERO };
