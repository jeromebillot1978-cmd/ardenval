/**
 * ============================================================================
 *  Multijoueur : alliances, diplomatie, chat, dons, hôtel des ventes,
 *  livraisons différées
 * ============================================================================
 *  Toutes les fonctions reçoivent `db` (transaction en cours) et, pour celles
 *  qui touchent au royaume du joueur, son état `state` (déjà verrouillé par
 *  withKingdom). Les biens destinés à un AUTRE joueur passent par la table
 *  `deliveries`, appliquée à son prochain chargement.
 * ============================================================================
 */
import { censor, cleanName, assertCleanName } from '../utils/profanity.js';
import { RESOURCES, RESOURCE_INFO, RARITIES, GAME } from '../../public/shared/gameData.js';
import { canAfford } from '../../public/shared/rules.js';
import * as repo from '../repo.js';
import { GameError, assert } from '../utils/errors.js';
import { bump, chronicle } from './quests.js';
import { giveItem } from './heroes.js';
import { territoriesBonusFor } from './conquest.js';

const RANKS = { leader: 'Chef', officer: 'Officier', member: 'Membre' };
const ALLIANCE_COST = { gold: 1500, food: 800 };
const intIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

function pay(state, cost) {
  if (!canAfford(state.resources, cost)) {
    const missing = RESOURCES.filter((r) => state.resources[r] < (cost[r] || 0)).map((r) => `${Math.ceil(cost[r] - state.resources[r])} ${RESOURCE_INFO[r].name.toLowerCase()}`);
    throw new GameError(`Ressources insuffisantes (il manque ${missing.join(', ')}).`);
  }
  for (const r of RESOURCES) state.resources[r] -= cost[r] || 0;
}

/* -------------------------------------------------------------------------- */
/*  Livraisons et appartenance (appelés par withKingdom)                       */
/* -------------------------------------------------------------------------- */
export async function applyDeliveries(db, playerId, state, ctx) {
  const rows = await repo.takeDeliveries(db, playerId);
  for (const row of rows) {
    const p = JSON.parse(row.payload);
    for (const r of RESOURCES) if (p[r]) state.resources[r] += p[r];
    if (p.item) giveItem(state, p.item, null);
    for (const [k, n] of Object.entries(p.stats || {})) bump(state, k, n);
    ctx.notify(p.type || 'success', p.title || '📦 Livraison', row.reason);
  }
}

/** Met à jour (au plus une fois par minute, ou si `force`) l'alliance et ses bonus. */
export async function refreshAlliance(db, playerId, state, now, force = false) {
  if (!force && now - (state.allianceCheckedAt || 0) < 60000) return;
  state.allianceCheckedAt = now;
  const m = await repo.membershipOf(db, playerId);
  if (!m) { state.alliance = null; state.allianceBonus = {}; return; }
  state.alliance = { id: m.alliance_id, name: m.name, tag: m.tag, rank: m.rank };
  const members = await repo.membersOf(db, m.alliance_id);
  // Bonus d'alliance : +1 % de production par membre (max 10 %) + bonus des territoires tenus.
  const bonus = { prod: Math.min(0.10, 0.01 * members.length) };
  for (const [k, v] of Object.entries(await territoriesBonusFor(db, m.alliance_id))) bonus[k] = (bonus[k] || 0) + v;
  state.allianceBonus = bonus;
}

/* -------------------------------------------------------------------------- */
/*  Alliances                                                                  */
/* -------------------------------------------------------------------------- */
async function myMembership(db, playerId) {
  const m = await repo.membershipOf(db, playerId);
  assert(m, 'Vous n’appartenez à aucune alliance.');
  return m;
}
const isStaff = (m) => m.rank === 'leader' || m.rank === 'officer';

export async function createAlliance(db, playerId, state, body, now, ctx) {
  assert(!(await repo.membershipOf(db, playerId)), 'Quittez d’abord votre alliance actuelle.');
  const name = String(body.name || '').trim().slice(0, 32);
  const tag = String(body.tag || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const description = censor(String(body.description || '').trim().slice(0, 400));
  assert(name.length >= 3, 'Nom trop court (3 caractères minimum).');
  assert(tag.length >= 2, 'Blason trop court (2 à 5 lettres ou chiffres).');
  assertCleanName(`${name} ${tag}`, GameError);
  assert(!(await repo.allianceByNameOrTag(db, name, tag)), 'Ce nom ou ce blason est déjà pris.');
  assert((state.level || 1) >= GAME.allianceLevel, `Niveau ${GAME.allianceLevel} requis pour fonder une alliance.`);
  pay(state, ALLIANCE_COST);
  const id = await repo.insertAlliance(db, { name, tag, description, leaderId: playerId, now });
  await repo.addMember(db, playerId, id, 'leader', now);
  await repo.deleteRequestsOfPlayer(db, playerId);
  bump(state, 'allianceJoined');
  chronicle(state, '🤝', `Fondation de l’alliance [${tag}] ${name}.`, now);
  ctx.notify('success', '🤝 Alliance fondée', `[${tag}] ${name} est née. Invitez d’autres seigneurs !`);
  await refreshAlliance(db, playerId, state, now, true);
  return { id };
}

export async function joinAlliance(db, playerId, state, allianceId, now, ctx) {
  assert(!(await repo.membershipOf(db, playerId)), 'Vous êtes déjà dans une alliance.');
  const a = await repo.allianceById(db, allianceId);
  assert(a, 'Alliance introuvable.');
  const members = await repo.membersOf(db, a.id);
  assert(members.length < 30, 'Cette alliance est complète (30 membres).');
  if (!a.open) {
    await repo.insertRequest(db, a.id, playerId, now);
    ctx.notify('info', '✉️ Candidature envoyée', `Les officiers de [${a.tag}] ${a.name} examineront votre demande.`);
    return { pending: true };
  }
  await repo.addMember(db, playerId, a.id, 'member', now);
  await repo.deleteRequestsOfPlayer(db, playerId);
  bump(state, 'allianceJoined');
  chronicle(state, '🤝', `Le royaume rejoint l’alliance [${a.tag}] ${a.name}.`, now);
  ctx.notify('success', '🤝 Bienvenue', `Vous rejoignez [${a.tag}] ${a.name}.`);
  await repo.insertChat(db, `a:${a.id}`, playerId, '📯 Héraut', `${state.name} rejoint l’alliance !`, now);
  await refreshAlliance(db, playerId, state, now, true);
  return { pending: false };
}

export async function leaveAlliance(db, playerId, state, now, ctx) {
  const m = await myMembership(db, playerId);
  const members = await repo.membersOf(db, m.alliance_id);
  await repo.removeMember(db, playerId);
  if (members.length <= 1) {
    await repo.deleteAlliance(db, m.alliance_id);
    ctx.notify('info', 'Alliance dissoute', `[${m.tag}] ${m.name} n’a plus de membres.`);
  } else if (m.rank === 'leader') {
    const heir = members.find((x) => x.player_id !== playerId && x.rank === 'officer') || members.find((x) => x.player_id !== playerId);
    await repo.setRank(db, heir.player_id, 'leader');
    await repo.setAllianceLeader(db, m.alliance_id, heir.player_id);
    await repo.insertChat(db, `a:${m.alliance_id}`, playerId, '📯 Héraut', `${state.name} quitte l’alliance ; ${heir.name} devient chef.`, now);
  } else {
    await repo.insertChat(db, `a:${m.alliance_id}`, playerId, '📯 Héraut', `${state.name} quitte l’alliance.`, now);
  }
  await refreshAlliance(db, playerId, state, now, true);
}

export async function manageMember(db, playerId, state, body, now) {
  const m = await myMembership(db, playerId);
  assert(isStaff(m), 'Réservé au chef et aux officiers.');
  const target = Number(body.playerId);
  assert(target !== playerId, 'Action impossible sur vous-même.');
  const members = await repo.membersOf(db, m.alliance_id);
  const t = members.find((x) => x.player_id === target);
  assert(t, 'Ce joueur n’est pas membre.');
  const op = String(body.op);
  if (op === 'kick') {
    assert(m.rank === 'leader' || t.rank === 'member', 'Un officier ne peut exclure qu’un simple membre.');
    await repo.removeMember(db, target);
    await repo.insertDelivery(db, target, { type: 'danger', title: '🚪 Exclusion' }, `Vous avez été exclu de [${m.tag}] ${m.name}.`, now);
  } else if (op === 'promote' || op === 'demote') {
    assert(m.rank === 'leader', 'Seul le chef peut nommer les officiers.');
    await repo.setRank(db, target, op === 'promote' ? 'officer' : 'member');
  } else if (op === 'lead') {
    assert(m.rank === 'leader', 'Seul le chef peut transmettre la couronne.');
    await repo.setRank(db, target, 'leader');
    await repo.setRank(db, playerId, 'officer');
    await repo.setAllianceLeader(db, m.alliance_id, target);
  } else throw new GameError('Opération inconnue.');
  await refreshAlliance(db, playerId, state, now, true);
}

export async function answerRequest(db, playerId, body, now) {
  const m = await myMembership(db, playerId);
  assert(isStaff(m), 'Réservé au chef et aux officiers.');
  const r = await repo.requestById(db, Number(body.requestId));
  assert(r && r.alliance_id === m.alliance_id, 'Candidature introuvable.');
  await repo.deleteRequest(db, r.id);
  if (body.accept) {
    assert(!(await repo.membershipOf(db, r.player_id)), 'Ce joueur a déjà rejoint une autre alliance.');
    await repo.addMember(db, r.player_id, m.alliance_id, 'member', now);
    await repo.deleteRequestsOfPlayer(db, r.player_id);
    await repo.insertDelivery(db, r.player_id, { type: 'success', title: '🤝 Candidature acceptée', stats: { allianceJoined: 1 } }, `Bienvenue dans [${m.tag}] ${m.name} !`, now);
  } else {
    await repo.insertDelivery(db, r.player_id, { type: 'info', title: '✉️ Candidature refusée' }, `[${m.tag}] ${m.name} a décliné votre candidature.`, now);
  }
}

export async function updateSettings(db, playerId, body) {
  const m = await myMembership(db, playerId);
  assert(m.rank === 'leader', 'Seul le chef peut modifier l’alliance.');
  await repo.updateAlliance(db, m.alliance_id, censor(String(body.description || '').trim().slice(0, 400)), !!body.open);
}

export const RELATIONS = { war: 'Guerre', nap: 'Pacte de non-agression', ally: 'Alliance', neutral: 'Neutre' };
export async function setDiplomacy(db, playerId, body, now) {
  const m = await myMembership(db, playerId);
  assert(isStaff(m), 'Réservé au chef et aux officiers.');
  const target = Number(body.allianceId);
  const status = String(body.status);
  assert(RELATIONS[status], 'Relation inconnue.');
  assert(target !== m.alliance_id, 'Relation impossible avec votre propre alliance.');
  const other = await repo.allianceById(db, target);
  assert(other, 'Alliance introuvable.');
  await repo.setRelation(db, m.alliance_id, target, status, now);
  const msg = `[${m.tag}] ${m.name} déclare : ${RELATIONS[status].toLowerCase()} avec [${other.tag}] ${other.name}.`;
  await repo.insertChat(db, 'world', playerId, '📯 Héraut', msg, now);
  await repo.insertChat(db, `a:${target}`, playerId, '📯 Héraut', msg, now);
}

/** Don de ressources à un membre de l'alliance (taxe de 10 %, livré à son prochain chargement). */
export async function donate(db, playerId, state, body, now, ctx) {
  const m = await myMembership(db, playerId);
  const target = Number(body.playerId);
  const res = String(body.res);
  const qty = Number(body.qty);
  assert(target !== playerId, 'Vous ne pouvez pas vous faire un don.');
  assert(RESOURCES.includes(res), 'Ressource inconnue.');
  assert(intIn(qty, 10, 1e9), 'Quantité invalide (minimum 10).');
  const t = (await repo.membersOf(db, m.alliance_id)).find((x) => x.player_id === target);
  assert(t, 'Ce joueur n’est pas dans votre alliance.');
  pay(state, { [res]: qty });
  const net = Math.floor(qty * 0.9);
  bump(state, 'donated', qty);
  await repo.insertDelivery(db, target, { [res]: net, title: '🎁 Don d’un allié' }, `${state.name} vous offre ${net} ${RESOURCE_INFO[res].name.toLowerCase()}.`, now);
  ctx.notify('success', '🎁 Don envoyé', `${net} ${RESOURCE_INFO[res].name.toLowerCase()} partent vers ${t.name} (taxe 10 %).`);
}

export async function allianceDetails(db, playerId) {
  const m = await repo.membershipOf(db, playerId);
  if (!m) return null;
  const a = await repo.allianceById(db, m.alliance_id);
  const members = await repo.membersOf(db, m.alliance_id);
  return {
    id: a.id, name: a.name, tag: a.tag, description: a.description, open: !!a.open, myRank: m.rank, ranks: RANKS,
    members: members.map((x) => ({ playerId: x.player_id, name: x.name, rank: x.rank, score: x.score, lastSeen: x.updated_at, me: x.player_id === playerId })),
    score: members.reduce((s, x) => s + x.score, 0),
    requests: isStaff(m) ? (await repo.requestsOf(db, a.id)).map((r) => ({ id: r.id, playerId: r.player_id, name: r.name, score: r.score })) : [],
    relations: (await repo.relationsOf(db, a.id)).map((r) => {
      const mine = r.a_id === a.id;
      return { allianceId: mine ? r.b_id : r.a_id, name: mine ? r.b_name : r.a_name, tag: mine ? r.b_tag : r.a_tag, status: r.status, since: r.since };
    }),
  };
}

/* -------------------------------------------------------------------------- */
/*  Chat                                                                       */
/* -------------------------------------------------------------------------- */
const lastMessage = new Map();
export async function chatChannel(db, playerId, channel) {
  if (channel === 'world') return 'world';
  assert(channel === 'alliance', 'Canal inconnu.');
  const m = await myMembership(db, playerId);
  return `a:${m.alliance_id}`;
}
export async function postChat(db, playerId, state, body, now) {
  const channel = await chatChannel(db, playerId, String(body.channel || 'world'));
  const text = censor(String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, 280));
  assert(text.length >= 1, 'Message vide.');
  const last = lastMessage.get(playerId) || 0;
  assert(now - last >= 2500, 'Doucement, messager ! Attendez un instant entre deux messages.');
  lastMessage.set(playerId, now);
  const tag = state.alliance?.tag ? `[${state.alliance.tag}] ` : '';
  await repo.insertChat(db, channel, playerId, `${tag}${state.name}`.slice(0, 60), text, now);
  if (Math.random() < 0.05) await repo.pruneChat(db, channel);
}
export async function readChat(db, playerId, channelName, after) {
  const channel = await chatChannel(db, playerId, channelName);
  const rows = await repo.chatAfter(db, channel, Math.max(0, Number(after) || 0));
  // Filtré aussi à la lecture : anciens messages, noms d'auteurs, listes de mots mises à jour.
  return rows.reverse().map((r) => ({ id: r.id, author: r.author.startsWith('📯') ? r.author : cleanName(r.author), text: censor(r.text), at: r.created_at, me: r.player_id === playerId }));
}

/* -------------------------------------------------------------------------- */
/*  Hôtel des ventes                                                           */
/* -------------------------------------------------------------------------- */
const AUCTION_FEE = 0.05;
const AUCTION_HOURS = 48;

export async function listAuction(db, playerId, state, body, now, ctx) {
  const price = Number(body.price);
  assert(intIn(price, 1, 1e9), 'Prix invalide (en or).');
  assert((await repo.auctionsOfSeller(db, playerId)).length < 10, 'Dix lots maximum en vente simultanément.');
  let kind, payload, label;
  if (body.kind === 'item') {
    const i = (state.inventory || []).findIndex((it) => it.id === String(body.item));
    assert(i >= 0, 'Objet introuvable dans l’inventaire.');
    const [item] = state.inventory.splice(i, 1);
    kind = 'item'; payload = { item }; label = item.name;
  } else {
    const res = String(body.res);
    const qty = Number(body.qty);
    assert(RESOURCES.includes(res) && res !== 'gold', 'Ressource invalide (l’or sert de monnaie).');
    assert(intIn(qty, 10, 1e9), 'Quantité invalide (minimum 10).');
    pay(state, { [res]: qty });
    kind = 'res'; payload = { res, qty }; label = `${qty} ${RESOURCE_INFO[res].name.toLowerCase()}`;
  }
  await repo.insertAuction(db, { sellerId: playerId, sellerName: state.name, kind, payload: JSON.stringify(payload), price, now, expires: now + AUCTION_HOURS * 3600000 });
  ctx.notify('info', '🏦 Lot mis en vente', `${label} pour ${price} or (48 h, commission 5 % à la vente).`);
}

export async function buyAuction(db, playerId, state, auctionId, now, ctx) {
  const a = await repo.auctionForUpdate(db, Number(auctionId));
  assert(a && a.status === 'open' && a.expires_at > now, 'Ce lot n’est plus disponible.');
  assert(a.seller_id !== playerId, 'Vous ne pouvez pas acheter votre propre lot (retirez-le).');
  pay(state, { gold: a.price });
  const p = JSON.parse(a.payload);
  if (a.kind === 'item') giveItem(state, p.item, ctx);
  else state.resources[p.res] += p.qty;
  await repo.closeAuction(db, a.id, 'sold', playerId);
  const net = Math.floor(a.price * (1 - AUCTION_FEE));
  const label = a.kind === 'item' ? p.item.name : `${p.qty} ${RESOURCE_INFO[p.res].name.toLowerCase()}`;
  await repo.insertDelivery(db, a.seller_id, { gold: net, title: '🏦 Lot vendu', stats: { auctionsSold: 1 } }, `${label} vendu à ${state.name} : +${net} or (commission déduite).`, now);
  bump(state, 'trades');
  ctx.notify('success', '🏦 Achat conclu', `Vous obtenez ${label}.`);
}

export async function cancelAuction(db, playerId, auctionId, now) {
  const a = await repo.auctionForUpdate(db, Number(auctionId));
  assert(a && a.seller_id === playerId && a.status === 'open', 'Lot introuvable.');
  await repo.closeAuction(db, a.id, 'cancelled', null);
  await returnLot(db, a, 'Lot retiré de la vente : il vous est rendu.', now);
}
async function returnLot(db, a, reason, now) {
  const p = JSON.parse(a.payload);
  await repo.insertDelivery(db, a.seller_id, a.kind === 'item' ? { item: p.item, title: '🏦 Lot rendu' } : { [p.res]: p.qty, title: '🏦 Lot rendu' }, reason, now);
}
/** Rend les lots expirés à leurs vendeurs (appelé à la lecture de l'hôtel des ventes). */
export async function expireAuctions(db, now) {
  for (const a of await repo.expiredAuctions(db, now)) {
    await repo.closeAuction(db, a.id, 'expired', null);
    await returnLot(db, a, 'Votre lot n’a pas trouvé preneur en 48 h : il vous est rendu.', now);
  }
}
export async function auctionsView(db, playerId, now) {
  await expireAuctions(db, now);
  return (await repo.openAuctions(db, now)).map((a) => {
    const p = JSON.parse(a.payload);
    return {
      id: a.id, seller: a.seller_name, mine: a.seller_id === playerId, price: a.price, expiresIn: Math.ceil((a.expires_at - now) / 1000), kind: a.kind,
      ...(a.kind === 'item' ? { item: p.item, rarityColor: RARITIES[p.item.rarity]?.color } : { res: p.res, qty: p.qty, unit: Math.round((a.price / p.qty) * 1000) / 1000 }),
    };
  });
}
