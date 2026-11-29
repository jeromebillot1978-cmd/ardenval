/**
 * ============================================================================
 *  Conquêtes : territoires disputés, titans (boss mondiaux) et guerre entre
 *  joueurs (PvP avec sièges)
 * ============================================================================
 *  Valeurs partagées dans la table `meta` (verrouillées pendant le combat) :
 *    territories : { [provinceId]: { owner, ownerName, ownerTag, garrison, since } }
 *    worldBoss   : { gen, id, name, icon, level, hp, maxHp, atk, def, abilities,
 *                    damage: { [playerId]: { d, name } }, killedAt, respawnAt }
 * ============================================================================
 */
import { PROVINCES, WORLD_BOSSES, RESOURCES, RESOURCE_INFO, GAME } from '../../public/shared/gameData.js';
import { enemyPower, wallBonus, storageCap, computeScore, bonuses } from '../../public/shared/rules.js';
import * as repo from '../repo.js';
import { GameError, assert } from '../utils/errors.js';
import { enemyTargetPower, makeArmy } from './worldgen.js';
import { simulateBattle, playerSide, enemySide, bossSide, applyLosses } from './combat.js';
import { bump, grant, rewardText, addXp, chronicle } from './quests.js';
import { addHeroXp, makeArtefact } from './heroes.js';
import { update, fight, takeArmy, victory, defeat, lootFor, battleXp, siegeBreach } from './engine.js';
import { loadState, saveState } from './kingdomStore.js';
import { formatDuration } from '../../public/shared/rules.js';

const PROV = Object.fromEntries(PROVINCES.map((p) => [p.id, p]));

/* -------------------------------------------------------------------------- */
/*  Territoires                                                                */
/* -------------------------------------------------------------------------- */
async function readTerritories(db, lock = false) {
  let raw = lock ? await repo.getMetaForUpdate(db, 'territories') : await repo.getMeta(db, 'territories');
  if (!raw) {
    await repo.setMeta(db, 'territories', '{}');
    raw = lock ? await repo.getMetaForUpdate(db, 'territories') : '{}';
  }
  return JSON.parse(raw);
}
const npcGarrison = (p) => Math.round(enemyTargetPower(p.level) * 2.5);
const maxGarrison = (p) => Math.round(enemyTargetPower(p.level) * 8);

export async function territoriesBonusFor(db, allianceId) {
  const t = await readTerritories(db);
  const out = {};
  for (const [id, s] of Object.entries(t)) {
    if (s.owner !== allianceId || !PROV[id]) continue;
    for (const [k, v] of Object.entries(PROV[id].bonus)) out[k] = (out[k] || 0) + v;
  }
  return out;
}

export async function territoriesView(db, state, now) {
  const t = await readTerritories(db);
  return PROVINCES.map((p) => {
    const s = t[p.id] || {};
    return {
      ...p, owner: s.owner || null, ownerName: s.ownerName || null, ownerTag: s.ownerTag || null,
      garrison: Math.round(s.owner ? s.garrison : npcGarrison(p)), maxGarrison: maxGarrison(p), since: s.since || null,
      mine: !!(state.alliance && s.owner === state.alliance.id),
      cooldown: Math.max(0, Math.ceil(((state.territoryCd?.[p.id] || 0) - now) / 1000)),
    };
  });
}

export async function attackTerritory(db, playerId, state, body, now, ctx) {
  const p = PROV[String(body.id)];
  assert(p, 'Province inconnue.');
  const m = await repo.membershipOf(db, playerId);
  assert(m, 'Rejoignez une alliance pour conquérir et tenir des territoires.');
  assert((state.level || 1) >= p.level - 10, `Niveau ${p.level - 10} requis pour assiéger ${p.name}.`);
  state.territoryCd = state.territoryCd || {};
  assert((state.territoryCd[p.id] || 0) <= now, `Vos troupes se regroupent : ${formatDuration(((state.territoryCd[p.id] || 0) - now) / 1000)}.`);
  const all = await readTerritories(db, true);
  const s = all[p.id] || {};
  assert(s.owner !== m.alliance_id, 'Cette province appartient déjà à votre alliance : renforcez sa garnison.');
  if (s.owner) {
    const rel = await repo.relationBetween(db, m.alliance_id, s.owner);
    assert(rel !== 'nap' && rel !== 'ally', `Votre alliance a un ${rel === 'ally' ? 'traité d’alliance' : 'pacte de non-agression'} avec [${s.ownerTag}].`);
  }
  const garrison = s.owner ? s.garrison : npcGarrison(p);
  const defenders = enemySide(makeArmy(p.level, 'enemy', garrison));
  state.territoryCd[p.id] = now + 10 * 60000;
  const result = fight(state, body.payload || {}, defenders, now, { wallLevel: Math.round(p.level / 5) });
  const info = { result, x: 0, y: 0, level: p.level, itemChance: 0.3, report: `${result.winner === 'attacker' ? 'Province conquise' : 'Assaut repoussé'} — ${p.name}` };
  if (result.winner === 'attacker') {
    const survivors = result.attacker.powerAfter;
    const prev = s.owner ? { tag: s.ownerTag, id: s.owner } : null;
    all[p.id] = { owner: m.alliance_id, ownerName: m.name, ownerTag: m.tag, garrison: Math.min(maxGarrison(p), Math.max(npcGarrison(p) * 0.6, survivors * 0.8)), since: now };
    await repo.setMeta(db, 'territories', JSON.stringify(all));
    bump(state, 'provincesTaken');
    chronicle(state, p.icon, `Conquête de la province ${p.name} au nom de [${m.tag}].`, now);
    victory(state, ctx, { ...info, loot: lootFor(p.level, 2), xp: battleXp(p.level, 2), title: `${p.name} conquise !`, message: `La province rejoint [${m.tag}] : ses bonus profitent à toute l’alliance.` });
    const msg = `${state.name} s’empare de ${p.icon} ${p.name} pour [${m.tag}] ${m.name} !`;
    await repo.insertChat(db, 'world', playerId, '📯 Héraut', msg, now);
    if (prev) await repo.insertChat(db, `a:${prev.id}`, playerId, '📯 Héraut', `⚠️ ${p.name} est tombée aux mains de [${m.tag}] !`, now);
    state.allianceCheckedAt = 0;
  } else {
    if (s.owner) {
      all[p.id].garrison = Math.max(npcGarrison(p) * 0.3, enemyPower(Object.fromEntries(Object.entries(result.defender.remaining).filter(([, n]) => n > 0))));
      await repo.setMeta(db, 'territories', JSON.stringify(all));
    }
    defeat(state, ctx, { ...info, title: 'Assaut repoussé', message: `La garnison de ${p.name} tient bon, mais elle est affaiblie.` });
  }
  return { battle: result };
}

export async function reinforceTerritory(db, playerId, state, body, now, ctx) {
  const p = PROV[String(body.id)];
  assert(p, 'Province inconnue.');
  const gold = Number(body.gold);
  assert(Number.isInteger(gold) && gold >= 100, 'Montant invalide (100 or minimum).');
  const m = await repo.membershipOf(db, playerId);
  const all = await readTerritories(db, true);
  assert(m && all[p.id]?.owner === m.alliance_id, 'Cette province n’appartient pas à votre alliance.');
  assert(state.resources.gold >= gold, 'Or insuffisant.');
  state.resources.gold -= gold;
  all[p.id].garrison = Math.min(maxGarrison(p), all[p.id].garrison + gold * 0.6);
  await repo.setMeta(db, 'territories', JSON.stringify(all));
  bump(state, 'donated', gold);
  ctx.notify('success', '🛡️ Garnison renforcée', `${p.name} : garnison ${Math.round(all[p.id].garrison)} / ${maxGarrison(p)}.`);
}

/* -------------------------------------------------------------------------- */
/*  Titan (boss mondial)                                                       */
/* -------------------------------------------------------------------------- */
const BOSS_COOLDOWN = 20 * 60000;
const BOSS_RESPAWN = 3 * 3600000;

function spawnTitan(gen, now) {
  const t = WORLD_BOSSES[gen % WORLD_BOSSES.length];
  const level = Math.min(100, 30 + gen * 6);
  const maxHp = Math.round(500 * Math.pow(level, 1.55));
  return { gen, ...t, level, hp: maxHp, maxHp, atk: Math.round(10 * Math.pow(level, 1.12)), def: Math.round(3 * Math.pow(level, 0.9)), damage: {}, spawnedAt: now, killedAt: 0, respawnAt: 0 };
}
async function readTitan(db, now, lock = false) {
  let raw = lock ? await repo.getMetaForUpdate(db, 'worldBoss') : await repo.getMeta(db, 'worldBoss');
  let b = raw ? JSON.parse(raw) : null;
  if (!b || (b.killedAt && now >= b.respawnAt)) {
    b = spawnTitan(b ? b.gen + 1 : 0, now);
    await repo.setMeta(db, 'worldBoss', JSON.stringify(b));
    if (lock) b = JSON.parse(await repo.getMetaForUpdate(db, 'worldBoss'));
  }
  return b;
}

export async function titanView(db, playerId, state, now) {
  const b = await readTitan(db, now);
  const ranking = Object.entries(b.damage).map(([pid, v]) => ({ playerId: Number(pid), name: v.name, damage: Math.round(v.d), me: Number(pid) === playerId }))
    .sort((x, y) => y.damage - x.damage).slice(0, 15);
  return {
    id: b.id, name: b.name, icon: b.icon, level: b.level, hp: Math.round(b.hp), maxHp: b.maxHp, atk: b.atk, def: b.def, abilities: b.abilities,
    dead: !!b.killedAt, respawnIn: b.killedAt ? Math.max(0, Math.ceil((b.respawnAt - now) / 1000)) : 0,
    myDamage: Math.round(b.damage[playerId]?.d || 0), ranking,
    cooldown: Math.max(0, Math.ceil(((state.worldBossAt || 0) + BOSS_COOLDOWN - now) / 1000)),
  };
}

export async function attackTitan(db, playerId, state, body, now, ctx) {
  assert((state.level || 1) >= GAME.titanLevel, `Niveau ${GAME.titanLevel} requis pour affronter un titan.`);
  assert((state.worldBossAt || 0) + BOSS_COOLDOWN <= now, `Vos troupes récupèrent : ${formatDuration(((state.worldBossAt || 0) + BOSS_COOLDOWN - now) / 1000)}.`);
  const b = await readTitan(db, now, true);
  assert(!b.killedAt, 'Le titan est tombé : le prochain apparaîtra bientôt.');
  const { sent, hero } = takeArmy(state, body.payload || {}, now);
  state.worldBossAt = now;
  const boss = { id: b.id, name: b.name, icon: b.icon, atk: b.atk, def: b.def, hp: b.maxHp, abilities: b.abilities };
  const before = b.maxHp - b.hp;
  const result = simulateBattle(playerSide(sent, state, { hero, now }), bossSide(boss, {}, before));
  applyLosses(state.army, result.attacker.losses);
  if (result.heroFell) state.hero.woundedUntil = now + 180000;
  const killed = result.winner === 'attacker';
  const after = killed ? b.maxHp : result.bossWounds;
  const dmg = Math.max(0, after - before);
  b.hp = Math.max(0, b.maxHp - after);
  b.damage[playerId] = { d: (b.damage[playerId]?.d || 0) + dmg, name: state.name };
  bump(state, 'worldBossHits');
  const reward = { gold: Math.round(dmg * 0.4 + 200), crystal: Math.round(dmg / 800) + 2 };
  grant(state, reward, ctx);
  addXp(state, battleXp(Math.min(state.level, b.level), 1), ctx);
  addHeroXp(state, battleXp(b.level, 1), ctx, now);
  result.loot = reward;
  result.titan = { name: b.name, damage: Math.round(dmg), hpLeft: Math.round(b.hp), maxHp: b.maxHp };
  ctx.report('battle', `Titan — ${b.name} : ${Math.round(dmg)} dégâts`, { ...result, perspective: 'attacker', location: { x: 0, y: 0 } });
  ctx.notify('battle', `${b.icon} ${b.name}`, `Vous infligez ${Math.round(dmg)} dégâts (reste ${Math.round(b.hp)} / ${b.maxHp}). Gain : ${rewardText(reward)}.`);
  if (killed) {
    b.killedAt = now;
    b.respawnAt = now + BOSS_RESPAWN;
    const total = Object.values(b.damage).reduce((s, v) => s + v.d, 0) || 1;
    const ranked = Object.entries(b.damage).sort((x, y) => y[1].d - x[1].d);
    for (const [i, [pid, v]] of ranked.entries()) {
      const share = v.d / total;
      const payload = { crystal: Math.round(80 + share * 1500), gold: Math.round(5000 + share * 200000), title: `🏆 ${b.name} est tombé !` };
      if (i === 0) {
        const ids = ['ar_stormhorn', 'ar_titanheart', 'ar_aegis', 'ar_hoard', 'ar_oracle', 'ar_sunblade'];
        payload.item = makeArtefact(ids[b.gen % ids.length], b.level);
      }
      await repo.insertDelivery(db, Number(pid), payload, `Récompense du titan (${Math.round(share * 100)} % des dégâts${i === 0 ? ', meilleur combattant : un artefact !' : ''}).`, now);
    }
    await repo.insertChat(db, 'world', playerId, '📯 Héraut', `${b.icon} ${b.name} est terrassé ! Coup de grâce : ${state.name}. Un nouveau titan surgira dans 3 h.`, now);
    chronicle(state, b.icon, `Le royaume porte le coup de grâce au titan ${b.name}.`, now);
  }
  await repo.setMeta(db, 'worldBoss', JSON.stringify(b));
  return { battle: result, damage: Math.round(dmg), killed };
}

/* -------------------------------------------------------------------------- */
/*  Guerre entre joueurs                                                       */
/* -------------------------------------------------------------------------- */
export async function pvpTargets(db, playerId, state) {
  const score = computeScore(state);
  const rows = await repo.pvpCandidates(db, playerId, Math.floor(score * 0.5), Math.max(score * 2, score + 3000));
  const myA = state.alliance?.id;
  const out = [];
  for (const r of rows) {
    let relation = 'neutral';
    if (myA && r.alliance_id) relation = r.alliance_id === myA ? 'same' : await repo.relationBetween(db, myA, r.alliance_id);
    if (relation === 'same' || relation === 'ally' || relation === 'nap') continue;
    out.push({ playerId: r.player_id, name: r.name, score: r.score, tag: r.tag || null, isBot: !!r.is_bot, war: relation === 'war' });
  }
  return out;
}

export async function attackPlayer(db, playerId, state, body, now, ctx) {
  const targetId = Number(body.targetId);
  assert(Number.isInteger(targetId) && targetId !== playerId, 'Cible invalide.');
  assert((state.level || 1) >= GAME.pvpLevel, `Niveau ${GAME.pvpLevel} requis pour attaquer un autre royaume.`);
  const myM = await repo.membershipOf(db, playerId);
  const theirM = await repo.membershipOf(db, targetId);
  let relation = 'neutral';
  if (myM && theirM) {
    assert(myM.alliance_id !== theirM.alliance_id, 'Vous ne pouvez pas attaquer un membre de votre alliance.');
    relation = await repo.relationBetween(db, myM.alliance_id, theirM.alliance_id);
    assert(relation !== 'nap' && relation !== 'ally', 'Un traité protège ce royaume.');
  }
  const target = await loadState(db, targetId);
  const tctx = { notes: [], reports: [], notify(type, title, message) { this.notes.push({ type, title, message }); }, report(kind, title, data) { this.reports.push({ kind, title, data }); } };
  update(target, now, tctx, targetId);
  const ms = computeScore(state), ts = computeScore(target);
  assert(ts >= ms * 0.5 || relation === 'war', 'Ce royaume est trop faible pour être une cible honorable (sauf en temps de guerre).');
  assert(!((target.pvp?.shieldUntil || 0) > now), `Ce royaume est sous bouclier de protection (encore ${formatDuration(((target.pvp?.shieldUntil || 0) - now) / 1000)}).`);

  const { sent, hero } = takeArmy(state, body.payload || {}, now);
  const breach = siegeBreach(sent, target.buildings.wall || 0, bonuses(state, now));
  const wall = wallBonus(target, now) * (1 - breach);
  const defHero = !((target.hero?.woundedUntil || 0) > now);
  const defenders = playerSide(target.army, target, { wall, hero: defHero, now });
  const result = defenders.length ? simulateBattle(playerSide(sent, state, { hero, now }), defenders) : { winner: 'attacker', rounds: [], attacker: { losses: {}, initial: sent, remaining: sent, units: [], powerBefore: 0, powerAfter: 0 }, defender: { losses: {}, initial: {}, remaining: {}, units: [], powerBefore: 0, powerAfter: 0 }, heroFell: false, undefended: true };
  result.siege = { wallLevel: target.buildings.wall || 0, wall: Math.round(wallBonus(target, now) * 100), breach: Math.round(breach * 100), effective: Math.round(wall * 100) };
  applyLosses(state.army, result.attacker.losses);
  applyLosses(target.army, result.defender.losses);
  if (hero && result.attacker.remaining?.hero === 0) state.hero.woundedUntil = now + 180000;
  if (defHero && result.defender.remaining?.hero === 0) target.hero.woundedUntil = now + 180000;
  state.pvp = state.pvp || {};
  target.pvp = target.pvp || {};
  state.pvp.shieldUntil = 0;
  state.pvp.lastAttackAt = now;
  target.pvp.shieldUntil = now + GAME.pvpShieldSeconds * 1000;

  if (result.winner === 'attacker') {
    const rate = relation === 'war' ? 0.2 : 0.1;
    const protectedStash = storageCap(target, now) * 0.15;
    const loot = {};
    for (const r of RESOURCES) {
      const take = Math.floor(Math.max(0, (target.resources[r] || 0) - (r === 'crystal' ? protectedStash / 10 : protectedStash)) * rate);
      if (take > 0) { loot[r] = take; target.resources[r] -= take; }
    }
    result.pillage = loot;
    bump(state, 'pvpWins'); state.pvp.wins = (state.pvp.wins || 0) + 1;
    bump(target, 'pvpLosses'); target.pvp.losses = (target.pvp.losses || 0) + 1;
    victory(state, ctx, { result, x: 0, y: 0, loot: { ...loot }, level: target.level, itemChance: 0.2, xp: battleXp(target.level, 1.5),
      title: `${target.name} pillé !`, message: relation === 'war' ? 'Butin de guerre doublé.' : 'Le royaume adverse est sous bouclier pour 1 h.', report: `Attaque victorieuse — ${target.name}` });
    tctx.notify('danger', `⚔️ ${state.name} vous a pillé !`, `Votre défense a cédé (brèche ${result.siege.breach} %). Pertes : ${rewardText(loot) || 'aucune ressource'}. Bouclier actif 1 h.`);
    tctx.report('raid', `Attaque de ${state.name} : défense percée`, { ...result, perspective: 'defender' });
  } else {
    bump(state, 'pvpLosses'); state.pvp.losses = (state.pvp.losses || 0) + 1;
    bump(target, 'pvpDefences');
    const reward = { gold: Math.round(computeScore(state) * 0.05 + 300) };
    grant(target, reward, tctx);
    addXp(target, battleXp(state.level, 1), tctx);
    defeat(state, ctx, { result, x: 0, y: 0, title: 'Assaut repoussé', message: `Les défenses de ${target.name} ont tenu.`, report: `Attaque repoussée — ${target.name}` });
    tctx.notify('success', `🛡️ Attaque de ${state.name} repoussée`, `Vos défenses ont tenu. Prime : ${reward.gold} or. Bouclier actif 1 h.`);
    tctx.report('raid', `Attaque de ${state.name} repoussée !`, { ...result, perspective: 'defender', loot: reward });
  }
  await saveState(db, targetId, target, now);
  for (const r of tctx.reports) await repo.insertReport(db, targetId, r.kind, r.title, JSON.stringify(r.data), now);
  for (const n of tctx.notes) await repo.insertNotif(db, targetId, n.type, n.title, n.message, now);
  if (result.winner === 'attacker') await repo.insertChat(db, 'world', playerId, '📯 Héraut', `${state.name} a pillé ${target.name}${relation === 'war' ? ' (guerre ouverte)' : ''} !`, now);
  return { battle: result };
}

export { RESOURCE_INFO };
void GameError;
