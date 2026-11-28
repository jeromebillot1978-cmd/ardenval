/**
 * ============================================================================
 *  Moteur de combat automatique
 * ============================================================================
 *  Déroulement :
 *   - Manche 0 « Volée » : seules les unités à distance tirent (si présentes).
 *   - Manches 1 à 8 « Mêlée » : toutes les unités frappent simultanément.
 *  Dégâts d'une armée = Σ (effectif × attaque) × aléa (±15 %).
 *  Les dégâts sont répartis entre les piles adverses au prorata de leurs
 *  points de vie totaux, puis réduits par la défense : × 10 / (10 + déf).
 *  Les blessures partielles sont conservées d'une manche à l'autre.
 *  Le combat s'arrête dès qu'une armée est anéantie (ou après 8 manches).
 * ============================================================================
 */
import { UNITS, ENEMY_UNITS } from '../../public/shared/gameData.js';
import { unitStats, stackPower } from '../../public/shared/rules.js';
import { jitter } from '../utils/rng.js';

const MAX_ROUNDS = 8;

/**
 * Prépare une armée du joueur pour le combat.
 * @param army       { peasant: 10, archer: 5, ... }
 * @param unitLevels niveaux d'amélioration par unité
 * @param bonus      bonus multiplicatif de défense/vie (ex. mur : 0.3)
 */
export function playerSide(army, unitLevels = {}, bonus = 0) {
  return Object.entries(army)
    .filter(([, n]) => n > 0)
    .map(([id, count]) => {
      const s = unitStats(id, unitLevels[id] || 0);
      return {
        id, name: UNITS[id].name, icon: UNITS[id].icon, count, initial: count, wounds: 0,
        atk: s.atk, def: s.def * (1 + bonus), hp: s.hp * (1 + bonus), ranged: s.ranged,
      };
    });
}

/** Prépare une armée ennemie (mult : multiplicateur global de force). */
export function enemySide(army, mult = 1) {
  return Object.entries(army)
    .filter(([, n]) => n > 0)
    .map(([id, count]) => {
      const s = ENEMY_UNITS[id];
      return {
        id, name: s.name, icon: s.icon, count, initial: count, wounds: 0,
        atk: s.atk * mult, def: s.def * mult, hp: s.hp * mult, ranged: s.ranged,
      };
    });
}

const alive = (side) => side.some((s) => s.count > 0);
const sidePower = (side) => side.reduce((p, s) => p + stackPower(s, s.count), 0);

/** Dégâts infligés par une armée pendant une manche. */
function damageOf(side, rangedOnly, rand) {
  let dmg = 0;
  for (const s of side) if (s.count > 0 && (!rangedOnly || s.ranged)) dmg += s.count * s.atk;
  return dmg * jitter(0.15, rand);
}

/** Applique des dégâts à une armée ; retourne les pertes par pile. */
function applyDamage(side, dmg) {
  const losses = {};
  const totalHp = side.reduce((t, s) => t + (s.count > 0 ? s.count * s.hp : 0), 0);
  if (totalHp <= 0 || dmg <= 0) return losses;
  for (const s of side) {
    if (s.count <= 0) continue;
    const share = dmg * (s.count * s.hp) / totalHp;
    s.wounds += share * (10 / (10 + s.def));
    const killed = Math.min(s.count, Math.floor(s.wounds / s.hp));
    if (killed > 0) {
      s.count -= killed;
      s.wounds -= killed * s.hp;
      losses[s.id] = killed;
    }
    if (s.count === 0) s.wounds = 0;
  }
  return losses;
}

/** Résumé d'une armée après combat. */
function summary(side, initialPower) {
  const initial = {}, losses = {}, remaining = {};
  for (const s of side) {
    initial[s.id] = s.initial;
    losses[s.id] = s.initial - s.count;
    remaining[s.id] = s.count;
  }
  return {
    initial, losses, remaining,
    units: side.map((s) => ({ id: s.id, name: s.name, icon: s.icon, atk: +s.atk.toFixed(1), def: +s.def.toFixed(1), hp: +s.hp.toFixed(1) })),
    powerBefore: Math.round(initialPower),
    powerAfter: Math.round(sidePower(side)),
  };
}

/**
 * Simule une bataille complète.
 * @returns rapport détaillé { winner, rounds[], attacker, defender }
 */
export function simulateBattle(attacker, defender, rand = Math.random) {
  const aPow = sidePower(attacker), dPow = sidePower(defender);
  const rounds = [];
  const hasRanged = [...attacker, ...defender].some((s) => s.ranged && s.count > 0);

  for (let r = hasRanged ? 0 : 1; r <= MAX_ROUNDS; r++) {
    if (!alive(attacker) || !alive(defender)) break;
    const rangedOnly = r === 0;
    const aDmg = damageOf(attacker, rangedOnly, rand);
    const dDmg = damageOf(defender, rangedOnly, rand);
    const dLoss = applyDamage(defender, aDmg);
    const aLoss = applyDamage(attacker, dDmg);
    rounds.push({
      round: r, phase: rangedOnly ? 'Volée' : 'Mêlée',
      attackerDamage: Math.round(aDmg), defenderDamage: Math.round(dDmg),
      attackerLosses: aLoss, defenderLosses: dLoss,
    });
  }

  // Vainqueur : armée anéantie, sinon comparaison des forces restantes.
  let winner;
  if (!alive(defender) && alive(attacker)) winner = 'attacker';
  else if (!alive(attacker)) winner = 'defender';
  else {
    const aRatio = sidePower(attacker) / Math.max(1, aPow);
    const dRatio = sidePower(defender) / Math.max(1, dPow);
    winner = aRatio > dRatio * 1.5 ? 'attacker' : 'defender';
  }

  return { winner, rounds, attacker: summary(attacker, aPow), defender: summary(defender, dPow) };
}

/** Retire les pertes d'un rapport de l'armée du joueur. */
export function applyLosses(army, losses) {
  for (const [id, n] of Object.entries(losses)) army[id] = Math.max(0, (army[id] || 0) - n);
}
