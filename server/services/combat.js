/**
 * ============================================================================
 *  Moteur de combat automatique
 * ============================================================================
 *  Déroulé d'une bataille (10 manches au maximum) :
 *   • Manche 0 « Volée »  : seuls les tireurs (archers, arbalétriers…) tirent.
 *   • Manche 1 « Charge » : tout le monde frappe, la cavalerie à +50 %.
 *   • Manches 2+ « Mêlée ».
 *
 *  Dégâts d'une pile = effectif × attaque × phase × aléa (±15 %).
 *  Ils sont répartis sur les piles adverses au prorata de leurs points de
 *  vie, multipliés par le triangle tactique (COUNTERS) puis réduits par la
 *  défense de la cible : × 10 / (10 + défense). Les blessures partielles
 *  sont conservées d'une manche à l'autre. Résolution simultanée.
 *
 *  Capacités de boss : invocation, drain de vie, souffle, carapace,
 *  régénération, assauts multiples, perce-armure, fureur, terreur, renvoi.
 * ============================================================================
 */
import { UNITS, ENEMIES, COUNTERS, HERO } from '../../public/shared/gameData.js';
import { unitStats, heroStats, heroAura, heroSkills, heroLevel, stackPower, bonuses } from '../../public/shared/rules.js';
import { jitter } from '../utils/rng.js';

const MAX_ROUNDS = 10;
const MAX_ROUNDS_BOSS = 16; // les boss encaissent : combats plus longs

/* -------------------------------------------------------------------------- */
/*  Construction des armées                                                    */
/* -------------------------------------------------------------------------- */
/**
 * Armée du joueur.
 * @param sent        { peasant: 10, ... } troupes engagées
 * @param state       état du royaume (niveaux de forge, niveau, reliques…)
 * @param opts.wall   bonus de défense/vie du mur (défense du royaume)
 * @param opts.hero   true pour engager le héros
 */
export function playerSide(sent, state, { wall = 0, hero = false, now = Date.now() } = {}) {
  const bo = bonuses(state, now);
  const aura = heroAura(heroLevel(state));
  const side = Object.entries(sent).filter(([id, n]) => n > 0 && UNITS[id]).map(([id, count]) => {
    const s = unitStats(id, state.unitLevels?.[id] || 0, bo);
    return {
      id, name: UNITS[id].name, icon: UNITS[id].icon, cls: s.cls, count, initial: count, wounds: 0,
      atk: s.atk * (1 + aura), def: s.def * (1 + wall), hp: s.hp * (1 + wall), abilities: [...(UNITS[id].abilities || [])],
    };
  });
  if (hero) {
    const h = heroStats(state.hero?.cls ? state.hero : heroLevel(state), bo);
    side.push({
      id: 'hero', name: state.hero?.name || HERO.defaultName, icon: HERO.icon, cls: 'hero', count: 1, initial: 1, wounds: 0,
      atk: h.atk, def: h.def * (1 + wall), hp: h.hp * (1 + wall), abilities: heroSkills(state.hero).map((k) => k.ability), isHero: true,
      skills: heroSkills(state.hero).map((k) => k.name),
    });
  }
  return side;
}

/** Armée ennemie standard. */
export function enemySide(army, mult = 1) {
  return Object.entries(army || {}).filter(([, n]) => n > 0).map(([id, count]) => {
    const s = ENEMIES[id];
    return { id, name: s.name, icon: s.icon, cls: s.cls, count, initial: count, wounds: 0, atk: s.atk * mult, def: s.def * mult, hp: s.hp * mult, abilities: [] };
  });
}

/** Boss (unité unique) et son escorte. `bossWounds` : blessures d'un combat précédent. */
export function bossSide(boss, escort, bossWounds = 0) {
  return [
    { id: `boss:${boss.id}`, name: boss.name, icon: boss.icon, cls: 'boss', count: 1, initial: 1, wounds: bossWounds,
      atk: boss.atk, def: boss.def, hp: boss.hp, abilities: [...boss.abilities], isBoss: true },
    ...enemySide(escort),
  ];
}

/* -------------------------------------------------------------------------- */
/*  Simulation                                                                 */
/* -------------------------------------------------------------------------- */
const alive = (side) => side.some((s) => s.count > 0);
const sidePower = (side) => side.reduce((p, s) => p + stackPower(s, Math.max(0, s.count - (s.isBoss ? s.wounds / s.hp : 0))), 0);
const has = (s, ab) => s.abilities.includes(ab);
const counterMult = (fromCls, toCls) => COUNTERS[fromCls]?.[toCls] || 1;
/** Piles qui agissent pendant la Volée : tireurs, mages, engins de siège et tireurs d'élite. */
const firesInVolley = (s) => s.cls === 'ranged' || s.cls === 'magic' || s.cls === 'siege' || has(s, 'sniper');

/**
 * Dégâts qu'une armée inflige à l'autre pendant une manche.
 * Retourne { incoming: Map(cible → dégâts), dealtBy, reflectBack, total, log }
 */
function volley(attackers, defenders, round, status, rand) {
  const incoming = new Map();
  const dealtBy = new Map();
  const reflectBack = new Map();
  const log = [];
  const targets = defenders.filter((t) => t.count > 0);
  const W = targets.reduce((w, t) => w + t.count * t.hp, 0);
  if (!W) return { incoming, dealtBy, reflectBack, total: 0, log };
  let total = 0;

  for (const s of attackers) {
    if (s.count <= 0) continue;
    if (round === 0 && !firesInVolley(s)) continue;
    let mult = 1;
    if (round === 0 && has(s, 'sniper')) mult *= 1.5;
    if (round === 1 && s.cls === 'cavalry') mult *= 1.5;
    if (round === 1 && status.rally) mult *= 1.15;
    if (status.fear > 0) mult *= 0.8;
    if (has(s, 'enrage') && s.wounds > s.hp * 0.5) {
      mult *= 1.6;
      if (!s.enraged) { s.enraged = true; log.push(`${s.icon} ${s.name} entre en Fureur !`); }
    }
    const hits = has(s, 'multi') ? 2 : 1;
    const base = s.count * s.atk * mult * hits * jitter(0.15, rand);

    for (const t of targets) {
      let dmg = base * (t.count * t.hp) / W * counterMult(s.cls, t.cls);
      if (has(s, 'lance') && t.cls === 'cavalry') dmg *= 1.6;
      if (has(t, 'armor') && s.cls === 'ranged') dmg *= 0.5;
      const def = has(s, 'pierce') ? t.def * 0.5 : t.def;
      const eff = dmg * (10 / (10 + def));
      incoming.set(t, (incoming.get(t) || 0) + eff);
      dealtBy.set(s, (dealtBy.get(s) || 0) + eff);
      if (has(t, 'reflect') && s.cls !== 'ranged' && s.cls !== 'magic' && round > 0) reflectBack.set(s, (reflectBack.get(s) || 0) + eff * 0.15);
      total += eff;
    }
    // Souffle : dégâts de zone supplémentaires sur chaque pile.
    if (has(s, 'breath') && round > 0) {
      for (const t of targets) {
        const eff = s.atk * 0.5 * (10 / (10 + t.def));
        incoming.set(t, (incoming.get(t) || 0) + eff);
        dealtBy.set(s, (dealtBy.get(s) || 0) + eff);
        total += eff;
      }
      log.push(`${s.icon} ${s.name} crache son Souffle sur toutes les troupes adverses !`);
    }
    if (hits > 1 && round > 0) log.push(`${s.icon} ${s.name} frappe deux fois.`);
  }
  return { incoming, dealtBy, reflectBack, total, log };
}

/** Applique les dégâts reçus ; retourne les pertes { id: n }. */
function applyIncoming(incoming) {
  const losses = {};
  for (const [t, dmg] of incoming) {
    if (t.count <= 0) continue;
    t.wounds += dmg;
    const killed = Math.min(t.count, Math.floor(t.wounds / t.hp));
    if (killed > 0) {
      t.count -= killed;
      t.wounds -= killed * t.hp;
      losses[t.id] = (losses[t.id] || 0) + killed;
    }
    if (t.count === 0) t.wounds = 0;
  }
  return losses;
}

/** Effets de début de manche : régénération et invocation. */
function upkeepAbilities(side, round, log) {
  for (const s of side) {
    if (s.count <= 0 || round <= 0) continue;
    if (has(s, 'heal')) {
      // Soin : referme les blessures et relève 3 % des tombés de chaque pile alliée.
      let healed = 0;
      for (const a of side) {
        if (a.count <= 0 && a.initial === 0) continue;
        if (a.wounds > 0) { a.wounds = Math.max(0, a.wounds - a.hp * 0.5); healed += 1; }
        const fallen = a.initial - a.count;
        if (!a.isBoss && !a.isHero && fallen > 0 && a.count > 0) {
          const up = Math.min(fallen, Math.max(0, Math.floor(fallen * 0.03 * Math.min(4, s.count))));
          if (up > 0) { a.count += up; healed += up; }
        }
      }
      if (healed) log.push(`${s.icon} ${s.name} Soigne ses alliés.`);
    }
    if (has(s, 'regen') && s.wounds > 0) {
      s.wounds = Math.max(0, s.wounds - s.hp * 0.08);
      log.push(`${s.icon} ${s.name} se Régénère.`);
    }
    if (has(s, 'summon') && round % 2 === 0) {
      const minion = side.find((m) => !m.isBoss);
      if (minion) {
        const add = Math.max(1, Math.round(minion.initial * 0.3));
        minion.count += add;
        minion.initial += add;
        log.push(`${s.icon} ${s.name} Invoque ${add} renfort${add > 1 ? 's' : ''} (${minion.name}).`);
      }
    }
  }
}

function summary(side, initialPower) {
  const initial = {}, losses = {}, remaining = {};
  for (const s of side) {
    initial[s.id] = s.initial;
    losses[s.id] = s.initial - s.count;
    remaining[s.id] = s.count;
  }
  return {
    initial, losses, remaining,
    units: side.map((s) => ({
      id: s.id, name: s.name, icon: s.icon, cls: s.cls,
      atk: Math.round(s.atk * 10) / 10, def: Math.round(s.def * 10) / 10, hp: Math.round(s.hp),
      ...(s.isBoss ? { boss: true, hpLeft: s.count ? Math.max(0, Math.round(s.hp - s.wounds)) : 0, abilities: s.abilities } : {}),
    })),
    powerBefore: Math.round(initialPower),
    powerAfter: Math.round(sidePower(side)),
  };
}

/**
 * Simule une bataille complète.
 * @returns { winner: 'attacker'|'defender', rounds[], attacker, defender, heroFell, bossWounds }
 */
export function simulateBattle(attacker, defender, rand = Math.random) {
  const aPow = sidePower(attacker), dPow = sidePower(defender);
  const rounds = [];
  const hasRanged = [...attacker, ...defender].some((s) => firesInVolley(s) && s.count > 0);
  const status = {
    attacker: { fear: 0, rally: attacker.some((s) => has(s, 'rally') && s.count > 0) },
    defender: { fear: 0, rally: defender.some((s) => has(s, 'rally') && s.count > 0) },
  };

  const maxRounds = [...attacker, ...defender].some((s) => s.isBoss) ? MAX_ROUNDS_BOSS : MAX_ROUNDS;
  for (let r = hasRanged ? 0 : 1; r <= maxRounds; r++) {
    if (!alive(attacker) || !alive(defender)) break;
    const log = [];
    if (r === 1) {
      for (const [mine, k] of [[attacker, 'attacker'], [defender, 'defender']]) {
        const rl = status[k].rally && mine.find((s) => s.count > 0 && has(s, 'rally'));
        if (rl) log.push(`${rl.icon} ${rl.name} lance un Cri de ralliement : +15 % d’attaque pendant la Charge !`);
      }
      for (const [mine, theirs] of [[attacker, 'defender'], [defender, 'attacker']]) {
        const scary = mine.find((s) => s.count > 0 && has(s, 'fear'));
        if (scary) { status[theirs].fear = 3; log.push(`${scary.icon} ${scary.name} sème la Terreur : −20 % d’attaque pendant 3 manches.`); }
      }
    }
    upkeepAbilities(attacker, r, log);
    upkeepAbilities(defender, r, log);

    const a = volley(attacker, defender, r, status.attacker, rand);
    const d = volley(defender, attacker, r, status.defender, rand);
    for (const [s, v] of a.reflectBack) d.incoming.set(s, (d.incoming.get(s) || 0) + v);
    for (const [s, v] of d.reflectBack) a.incoming.set(s, (a.incoming.get(s) || 0) + v);
    if (a.reflectBack.size || d.reflectBack.size) log.push('🪞 Une partie des coups de mêlée est Renvoyée.');

    const dLoss = applyIncoming(a.incoming);
    const aLoss = applyIncoming(d.incoming);
    for (const [res, side] of [[a, attacker], [d, defender]]) {
      for (const s of side) {
        if (s.count > 0 && has(s, 'lifedrain') && res.dealtBy.get(s)) {
          s.wounds = Math.max(0, s.wounds - res.dealtBy.get(s) * 0.5);
          log.push(`${s.icon} ${s.name} Draine la vie de ses victimes.`);
        }
      }
    }
    for (const k of ['attacker', 'defender']) if (status[k].fear > 0) status[k].fear -= 1;

    rounds.push({
      round: r, phase: r === 0 ? 'Volée' : r === 1 ? 'Charge' : 'Mêlée',
      attackerDamage: Math.round(a.total), defenderDamage: Math.round(d.total),
      attackerLosses: aLoss, defenderLosses: dLoss, log: [...log, ...a.log, ...d.log],
    });
  }

  let winner;
  if (!alive(defender) && alive(attacker)) winner = 'attacker';
  else if (!alive(attacker)) winner = 'defender';
  else {
    const aRatio = sidePower(attacker) / Math.max(1, aPow);
    const dRatio = sidePower(defender) / Math.max(1, dPow);
    winner = aRatio > dRatio * 1.5 ? 'attacker' : 'defender';
  }
  const hero = [...attacker, ...defender].find((s) => s.isHero);
  const boss = [...attacker, ...defender].find((s) => s.isBoss);
  return {
    winner, rounds, attacker: summary(attacker, aPow), defender: summary(defender, dPow),
    heroFell: !!(hero && hero.count === 0),
    bossWounds: boss && boss.count > 0 ? Math.round(boss.wounds) : 0,
  };
}

/**
 * Enchaîne plusieurs combats (salles d'un donjon) avec les survivants.
 * S'arrête à la première défaite.
 */
export function simulateGauntlet(attacker, floors, rand = Math.random) {
  const results = [];
  for (const [i, army] of floors.entries()) {
    const res = simulateBattle(attacker, enemySide(army), rand);
    res.floor = i + 1;
    results.push(res);
    for (const s of attacker) s.initial = s.count; // les survivants poursuivent
    if (res.winner !== 'attacker') break;
  }
  return results;
}

/** Retire les pertes de l'armée du joueur (le héros n'est pas une unité). */
export function applyLosses(army, losses) {
  for (const [id, n] of Object.entries(losses)) if (army[id] !== undefined) army[id] = Math.max(0, army[id] - n);
}
