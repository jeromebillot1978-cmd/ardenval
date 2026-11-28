/**
 * ============================================================================
 *  Événements aléatoires et raids ennemis
 * ============================================================================
 *  Un événement survient en moyenne toutes les GAME.eventMeanSeconds.
 *  Hors-ligne, au plus UN événement est rattrapé (pas d'avalanche au retour).
 *  Le raid fonctionne en deux temps : alerte, puis attaque 2 minutes plus
 *  tard, ce qui laisse au joueur le temps de recruter ou d'améliorer son mur.
 * ============================================================================
 */
import { GAME, RANDOM_EVENTS, RESOURCES, RESOURCE_INFO } from '../../public/shared/gameData.js';
import { armyPower, enemyPower, wallBonus, armyCount, popCap, population, storageCap } from '../../public/shared/rules.js';
import { weightedPick, randInt } from '../utils/rng.js';
import { campArmy } from './map.js';
import { simulateBattle, playerSide, enemySide, applyLosses } from './combat.js';
import { bump } from './quests.js';

/** Planifie le prochain événement (loi exponentielle autour de la moyenne). */
export function scheduleNextEvent(state, now) {
  const delay = -Math.log(1 - Math.random()) * GAME.eventMeanSeconds;
  state.nextEventAt = now + Math.max(45, Math.min(delay, GAME.eventMeanSeconds * 3)) * 1000;
}

/** Déclenche un événement aléatoire adapté à la situation du royaume. */
export function triggerRandomEvent(state, now, ctx) {
  const age = (now - state.createdAt) / 1000;
  const raidAllowed = !state.pendingRaid && age > GAME.raidGraceSeconds && state.buildings.townhall >= 2;
  const pool = RANDOM_EVENTS.filter((e) => (e.id !== 'raid' || raidAllowed) && (e.id !== 'merchant' || !state.merchantOffer));
  const ev = weightedPick(pool);
  const r = state.resources;
  const cap = storageCap(state);

  switch (ev.id) {
    case 'harvest': {
      const gain = Math.max(100, Math.round(r.food * 0.2));
      r.food += gain;
      ctx.notify('event', `${ev.icon} ${ev.title}`, `Le soleil a béni vos champs : +${gain} nourriture.`);
      break;
    }
    case 'fire': {
      const loss = Math.round(r.wood * 0.12);
      r.wood -= loss;
      ctx.notify('warning', `${ev.icon} ${ev.title}`, `Une étincelle a embrasé les réserves : −${loss} bois.`);
      break;
    }
    case 'goldvein': {
      const gain = randInt(80, 200) * state.buildings.townhall;
      r.gold += gain;
      ctx.notify('event', `${ev.icon} ${ev.title}`, `Vos mineurs ont trouvé un filon : +${gain} or.`);
      break;
    }
    case 'masons': {
      const gain = randInt(100, 220) * state.buildings.townhall;
      r.stone += gain;
      ctx.notify('event', `${ev.icon} ${ev.title}`, `Une guilde de maçons vous offre ses surplus : +${gain} pierre.`);
      break;
    }
    case 'rats': {
      const loss = Math.round(r.food * 0.1);
      r.food -= loss;
      ctx.notify('warning', `${ev.icon} ${ev.title}`, `Les rats ont dévoré une partie du grenier : −${loss} nourriture.`);
      break;
    }
    case 'migrants': {
      const room = Math.max(0, popCap(state) - population(state));
      const n = Math.min(room, randInt(3, 8));
      if (n > 0) {
        state.villagers += n;
        ctx.notify('event', `${ev.icon} ${ev.title}`, `${n} familles s’installent dans votre royaume.`);
      } else {
        r.gold += 50;
        ctx.notify('event', `${ev.icon} ${ev.title}`, 'Faute de place, des migrants repartent en vous laissant 50 or de remerciement.');
      }
      break;
    }
    case 'merchant': {
      // Offre exceptionnelle valable 3 minutes : meilleur taux que le marché.
      const give = RESOURCES.filter((x) => x !== 'gold')[randInt(0, 2)];
      const amount = Math.min(Math.max(100, Math.round(cap * 0.15)), 600);
      const getRes = Math.random() < 0.5 ? 'gold' : RESOURCES.filter((x) => x !== give && x !== 'gold')[randInt(0, 1)];
      const ratio = getRes === 'gold' ? 0.45 : 1.4;
      state.merchantOffer = { give, giveAmount: amount, get: getRes, getAmount: Math.round(amount * ratio), expires: now + 180000 };
      ctx.notify('event', `${ev.icon} ${ev.title}`,
        `Un marchand propose ${state.merchantOffer.getAmount} ${RESOURCE_INFO[getRes].name.toLowerCase()} contre ${amount} ${RESOURCE_INFO[give].name.toLowerCase()} (3 min).`);
      break;
    }
    case 'raid': {
      const lvl = Math.min(5, Math.max(1, state.buildings.townhall - 1));
      const target = Math.max(60, armyPower(state) * (0.55 + Math.random() * 0.5) + 35 * state.buildings.townhall);
      const base = campArmy(lvl);
      const basePow = enemyPower(base);
      const scale = target / Math.max(1, basePow);
      const army = {};
      for (const [u, n] of Object.entries(base)) army[u] = Math.max(1, Math.round(n * scale));
      state.pendingRaid = { at: now + GAME.raidWarningSeconds * 1000, army, power: enemyPower(army) };
      ctx.notify('danger', `${ev.icon} Raid imminent !`,
        `Une bande armée (puissance ≈ ${state.pendingRaid.power}) marche sur votre royaume. Arrivée dans 2 minutes : renforcez votre armée et votre mur !`);
      break;
    }
    default: break;
  }
  bump(state, 'eventsSeen');
}

/** Résout un raid arrivé à échéance. */
export function resolveRaid(state, now, ctx) {
  const raid = state.pendingRaid;
  state.pendingRaid = null;
  const bonus = wallBonus(state);

  if (armyCount(state.army) === 0) {
    // Aucun défenseur : pillage automatique.
    const lost = {};
    for (const res of RESOURCES) {
      lost[res] = Math.round(state.resources[res] * 0.25);
      state.resources[res] -= lost[res];
    }
    bump(state, 'battlesLost');
    ctx.report('raid', 'Raid : royaume pillé (aucun défenseur)', { winner: 'attacker', rounds: [], undefended: true, pillage: lost, enemy: raid.army });
    ctx.notify('danger', '🔥 Royaume pillé', `Sans défenseurs, les pillards ont emporté 25 % de vos réserves.`);
    return;
  }

  const defender = playerSide(state.army, state.unitLevels, bonus);
  const attacker = enemySide(raid.army);
  const result = simulateBattle(attacker, defender);
  applyLosses(state.army, result.defender.losses);

  if (result.winner === 'defender') {
    const loot = Math.round(raid.power * 1.2);
    state.resources.gold += loot;
    bump(state, 'raidsRepelled');
    bump(state, 'battlesWon');
    result.loot = { gold: loot };
    ctx.report('raid', 'Raid repoussé !', { ...result, wallBonus: bonus, perspective: 'defender' });
    ctx.notify('success', '🛡️ Raid repoussé', `Vos défenses ont tenu. Butin récupéré sur les assaillants : ${loot} or.`);
  } else {
    const lost = {};
    for (const res of RESOURCES) {
      lost[res] = Math.round(state.resources[res] * 0.15);
      state.resources[res] -= lost[res];
    }
    result.pillage = lost;
    bump(state, 'battlesLost');
    ctx.report('raid', 'Raid : défense percée', { ...result, wallBonus: bonus, perspective: 'defender' });
    ctx.notify('danger', '⚔️ Défense percée', 'Les assaillants ont pillé 15 % de vos réserves. Consultez le rapport de bataille.');
  }
}
