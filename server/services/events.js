/**
 * ============================================================================
 *  25 événements aléatoires et raids ennemis
 * ============================================================================
 *  Un événement survient en moyenne toutes les GAME.eventMeanSeconds.
 *  Hors-ligne, au plus UN événement est rattrapé (pas d'avalanche au retour).
 *  Raids en deux temps : alerte, puis attaque 2 minutes plus tard.
 * ============================================================================
 */
import { GAME, RANDOM_EVENTS, RESOURCES, RESOURCE_INFO, UNITS } from '../../public/shared/gameData.js';
import { armyPower, armyCount, popCap, population, storageCap, wallBonus, expectedPower, enemyPower } from '../../public/shared/rules.js';
import { weightedPick, randInt } from '../utils/rng.js';
import { makeArmy, getWorld, idx } from './worldgen.js';
import { simulateBattle, playerSide, enemySide, applyLosses } from './combat.js';
import { bump, addXp } from './quests.js';

const resName = (r) => RESOURCE_INFO[r].name.toLowerCase();

/** Planifie le prochain événement (loi exponentielle autour de la moyenne). */
export function scheduleNextEvent(state, now) {
  const delay = -Math.log(1 - Math.random()) * GAME.eventMeanSeconds;
  state.nextEventAt = now + Math.max(45, Math.min(delay, GAME.eventMeanSeconds * 3)) * 1000;
}

/** Ajoute un bonus/malus temporaire. */
function addBuff(state, ev, now) {
  state.buffs = (state.buffs || []).filter((b) => b.until > now && b.id !== ev.id);
  state.buffs.push({ id: ev.id, title: ev.title, icon: ev.icon, mods: ev.buff, until: now + ev.seconds * 1000 });
}

/** Prépare un raid (alerte, arrivée dans 2 minutes). */
function prepareRaid(state, now, ctx, strength, icon, title) {
  const L = state.level;
  const target = Math.max(expectedPower(L) * 0.3, armyPower(state, now) * (0.5 + Math.random() * 0.4)) * strength;
  const army = makeArmy(L, 'raid', target);
  state.pendingRaid = { at: now + GAME.raidWarningSeconds * 1000, army, power: enemyPower(army) };
  ctx.notify('danger', `${icon} ${title} !`,
    `Une armée (puissance ≈ ${state.pendingRaid.power}) marche sur votre royaume. Arrivée dans 2 minutes : renforcez votre armée et votre mur !`);
}

/** Déclenche un événement aléatoire adapté au niveau et à la situation. */
export function triggerRandomEvent(state, now, ctx) {
  const age = (now - state.createdAt) / 1000;
  const pool = RANDOM_EVENTS.filter((e) => state.level >= e.minLevel
    && (e.kind !== 'raid' || (!state.pendingRaid && age > GAME.raidGraceSeconds))
    && (e.kind !== 'offer' || !state.merchantOffer));
  const ev = weightedPick(pool);
  const r = state.resources;
  const L = state.level;
  const scale = (n) => Math.round(n * (1 + L * 0.35));
  const text = (msg, type = 'event') => ctx.notify(type, `${ev.icon} ${ev.title}`, msg);

  switch (ev.id) {
    // ---- Marchands itinérants
    case 'merchant': case 'spices': case 'smuggler': {
      const give = ['wood', 'stone', 'food'][randInt(0, 2)];
      const amount = Math.min(Math.max(100, Math.round(storageCap(state) * 0.12)), scale(400));
      let get, getAmount;
      if (ev.id === 'merchant') { get = 'gold'; getAmount = Math.round(amount * 0.5); }
      else if (ev.id === 'spices') { get = ['wood', 'stone', 'food'].filter((x) => x !== give)[randInt(0, 1)]; getAmount = Math.round(amount * 1.6); }
      else { get = 'gold'; getAmount = Math.round(amount * 0.8); }
      state.merchantOffer = { by: ev.title, give, giveAmount: amount, get, getAmount, expires: now + 180000 };
      text(`${ev.title} propose ${getAmount} ${resName(get)} contre ${amount} ${resName(give)} (offre valable 3 min, onglet Marché).`);
      break;
    }
    // ---- Invasions
    case 'raid': prepareRaid(state, now, ctx, 1, ev.icon, 'Raid imminent'); break;
    case 'horde': prepareRaid(state, now, ctx, 1.35, ev.icon, 'Une horde de pillards approche'); break;
    case 'deserters': {
      const room = Math.max(0, popCap(state, now) - population(state));
      const unit = state.buildings.barracks >= 3 ? 'swordsman' : 'archer';
      const n = Math.min(room, randInt(3, 6) + Math.floor(L / 4));
      if (n > 0) { state.army[unit] += n; text(`${n} ${UNITS[unit].name.toLowerCase()}s ennemis désertent et rejoignent votre armée.`, 'success'); }
      else { r.gold += scale(40); text(`Faute de place, les déserteurs vous vendent leurs armes : +${scale(40)} or.`); }
      break;
    }
    // ---- Trésors cachés
    case 'treasuremap': {
      const world = getWorld(state.map.seed);
      const hidden = [...world.poi.entries()].filter(([i, p]) => p.t === 'treasure' && !state.map.explored[i] && !state.map.known.includes(i));
      if (hidden.length) {
        const [i] = hidden[Math.floor(Math.random() * hidden.length)];
        state.map.known.push(i);
        text('Un vieux parchemin indique l’emplacement d’un trésor caché : il est marqué sur votre carte (💰).');
      } else { r.gold += scale(60); text(`La carte est déchirée… mais un coffre l’accompagnait : +${scale(60)} or.`); }
      break;
    }
    case 'goldvein': { const g = scale(randInt(60, 120)); r.gold += g; text(`Vos mineurs ont trouvé un filon : +${g} or.`); break; }
    case 'well': { const res = RESOURCES[randInt(0, 3)]; const g = scale(res === 'gold' ? 50 : 140); r[res] += g; text(`Un coffre repêché au fond du puits contient ${g} ${resName(res)}.`); break; }
    case 'pilgrim': { const xp = 40 + L * 12; addXp(state, xp, ctx); text(`Un pèlerin raconte vos exploits de village en village : +${xp} XP.`); break; }
    // ---- Festivals et catastrophes temporaires
    case 'harvestfest': case 'tournament': case 'fair': case 'blessing':
      addBuff(state, ev, now);
      text(`${describeBuff(ev.buff)} pendant ${Math.round(ev.seconds / 60)} minutes.`, 'success');
      break;
    case 'flood': case 'drought': case 'winter':
      addBuff(state, ev, now);
      if (ev.id === 'flood') r.food = Math.round(r.food * 0.88);
      text(`${describeBuff(ev.buff)} pendant ${Math.round(ev.seconds / 60)} minutes.${ev.id === 'flood' ? ' Les greniers inondés perdent 12 % de leur nourriture.' : ''}`, 'warning');
      break;
    // ---- Catastrophes
    case 'earthquake': {
      const loss = Math.round(r.stone * 0.1);
      r.stone -= loss;
      for (const q of state.queue) q.end += 60000;
      text(`La terre tremble : −${loss} pierre et vos chantiers prennent 1 minute de retard.`, 'warning');
      break;
    }
    case 'storm': { const loss = Math.round(r.wood * 0.08); r.wood -= loss; text(`Des arbres arrachés écrasent les réserves : −${loss} bois.`, 'warning'); break; }
    case 'fire': { const loss = Math.round(r.wood * 0.12); r.wood -= loss; text(`Une étincelle a embrasé la scierie : −${loss} bois.`, 'warning'); break; }
    case 'plague': {
      const n = Math.max(1, Math.floor(state.villagers * 0.08));
      state.villagers = Math.max(1, state.villagers - n);
      text(`Une fièvre frappe la ville basse : ${n} habitants succombent ou fuient.`, 'warning');
      break;
    }
    case 'rats': { const loss = Math.round(r.food * 0.1); r.food -= loss; text(`Les rats ont dévoré une partie du grenier : −${loss} nourriture.`, 'warning'); break; }
    // ---- Bonnes nouvelles
    case 'migrants': {
      const room = Math.max(0, popCap(state, now) - population(state));
      const n = Math.min(room, randInt(3, 8) + Math.floor(L / 5));
      if (n > 0) { state.villagers += n; text(`${n} familles s’installent dans votre royaume.`); }
      else { r.gold += 50; text('Faute de place, des migrants repartent en vous laissant 50 or.'); }
      break;
    }
    case 'masons': { const g = scale(randInt(90, 160)); r.stone += g; text(`Une guilde de maçons vous offre ses surplus : +${g} pierre.`); break; }
    case 'harvest': { const g = Math.max(scale(80), Math.round(r.food * 0.15)); r.food += g; text(`Le soleil a béni vos champs : +${g} nourriture.`); break; }
    default: break;
  }
  bump(state, 'eventsSeen');
}

/** Texte d'un modificateur : « +30 % de nourriture ». */
export function describeBuff(mods) {
  const names = { prod: 'toutes les productions', wood: 'bois', stone: 'pierre', food: 'nourriture', gold: 'or', atk: 'attaque', def: 'défense' };
  return Object.entries(mods).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)} % ${k === 'prod' ? 'à ' : 'de '}${names[k]}`).join(', ');
}

/** Résout un raid arrivé à échéance. */
export function resolveRaid(state, now, ctx) {
  const raid = state.pendingRaid;
  state.pendingRaid = null;
  const bonus = wallBonus(state);
  const heroReady = !(state.hero.woundedUntil > now);

  if (armyCount(state.army) === 0 && !heroReady) {
    const lost = {};
    for (const res of RESOURCES) { lost[res] = Math.round(state.resources[res] * 0.2); state.resources[res] -= lost[res]; }
    bump(state, 'battlesLost');
    ctx.report('raid', 'Raid : royaume pillé (aucun défenseur)', { winner: 'attacker', rounds: [], undefended: true, pillage: lost, enemy: raid.army });
    ctx.notify('danger', '🔥 Royaume pillé', 'Sans défenseurs, les pillards ont emporté 20 % de vos réserves.');
    return;
  }

  const defender = playerSide(state.army, state, { wall: bonus, hero: heroReady, now });
  const result = simulateBattle(enemySide(raid.army), defender);
  applyLosses(state.army, result.defender.losses);
  if (result.heroFell) state.hero.woundedUntil = now + 180000;

  if (result.winner === 'defender') {
    const loot = { gold: Math.round(raid.power * 0.6 + 30 * state.level) };
    state.resources.gold += loot.gold;
    result.loot = loot;
    result.xp = 30 + state.level * 10;
    addXp(state, result.xp, ctx);
    bump(state, 'raidsRepelled');
    bump(state, 'battlesWon');
    ctx.report('raid', 'Raid repoussé !', { ...result, wallBonus: bonus, perspective: 'defender' });
    ctx.notify('success', '🛡️ Raid repoussé', `Vos défenses ont tenu. Butin pris aux assaillants : ${loot.gold} or.`);
  } else {
    const lost = {};
    for (const res of RESOURCES) { lost[res] = Math.round(state.resources[res] * 0.12); state.resources[res] -= lost[res]; }
    result.pillage = lost;
    bump(state, 'battlesLost');
    ctx.report('raid', 'Raid : défense percée', { ...result, wallBonus: bonus, perspective: 'defender' });
    ctx.notify('danger', '⚔️ Défense percée', 'Les assaillants ont pillé 12 % de vos réserves. Consultez le rapport de bataille.');
  }
}

export { idx };
