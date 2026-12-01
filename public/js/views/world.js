/**
 * Vue « Monde » : titan (boss mondial), Terres disputées (territoires
 * d'alliance), guerre entre joueurs et Citadelle des Brumes (fin de jeu).
 */
import { get } from '../api.js';
import { esc, fmt, short, rewardHTML } from '../ui.js';
import { formatDuration } from '/shared/rules.js';
import { armyPicker } from '../armyPicker.js';
import { showBattle } from './map.js';
import { adButton } from '../rewards.js';
import { creatureSVG } from '../art/index.js';
import { ABILITIES } from '/shared/content/enemies.js';
import { cleanName } from '/shared/profanity.js';

let data = null;
const bonusText = (b) => Object.entries(b).map(([k, v]) => {
  const names = { prod: 'production', wood: 'bois', stone: 'pierre', food: 'nourriture', iron: 'fer', gold: 'or', crystal: 'cristal', atk: 'attaque', def: 'défense', hp: 'vie', loot: 'butin', heroXp: 'XP héros', market: 'commission', explore: 'exploration', riddle: 'énigmes', researchTime: 'recherche', atk_cavalry: 'atk cavalerie', atk_magic: 'atk mages', marchSpeed: 'vitesse' };
  return `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)} % ${names[k] || k}`;
}).join(', ');

export function render(g) {
  const c = g.citadel;
  const head = `<div class="section-head"><div><h2>🌍 Monde d’Ardenval</h2><p>Le monde partagé par tous les joueurs : titans, provinces disputées entre alliances et guerres entre royaumes.</p></div>
    <button class="btn btn-sm" data-action="reload-world">↻ Actualiser</button></div>
    <section class="panel world-banner"><div class="row">
      <span class="pill">${g.season.icon} ${g.season.name} <b>${g.season.desc}</b></span>
      <span class="pill">${g.worldEvent.icon} Événement mondial : <b>${g.worldEvent.name}</b> — ${g.worldEvent.desc} (fin dans <b data-countdown="${g.worldEvent.endsAt}">${formatDuration((g.worldEvent.endsAt - g.serverTime) / 1000)}</b>)</span>
    </div></section>`;
  if (!data) return `${head}<p class="muted">Chargement du monde…</p>`;
  const t = data.titan;
  const territories = data.territories;
  return `${head}
    <section class="panel titan ${t.dead ? 'dead' : ''}">
      <div class="row"><div class="titan-icon">${creatureSVG(`titan:${t.id}`, 84) || t.icon}</div><div style="flex:1">
        <h3 style="margin:0">Titan : ${esc(t.name)} <span class="lvl">· niveau ${t.level}</span></h3>
        <div class="titan-hp"><i style="width:${(t.hp / t.maxHp) * 100}%"></i><span>${fmt(t.hp)} / ${fmt(t.maxHp)} PV</span></div>
        <div class="muted" style="font-size:.88rem">Capacités : ${t.abilities.map((a) => ABILITIES[a]?.name || a).join(', ')} · Vos dégâts : <b>${fmt(t.myDamage)}</b>. Chaque assaut rapporte or et cristal ; à sa mort, tous les participants sont récompensés selon leurs dégâts, et le meilleur reçoit un <b>artefact</b>.</div>
      </div></div>
      ${t.dead ? `<p class="ok">💀 Le titan est tombé. Le suivant surgira dans <b>${formatDuration(t.respawnIn)}</b>.</p>`
    : g.level < g.unlocks.titan ? `<p class="muted">Niveau ${g.unlocks.titan} requis pour affronter un titan.</p>`
      : t.cooldown ? `<div class="row"><button class="btn" disabled>Troupes en récupération : ${formatDuration(t.cooldown)}</button>${adButton(g, 'key', 'Frapper à nouveau')}</div>`
        : '<button class="btn btn-danger" data-action="titan">⚔️ Attaquer le titan</button>'}
      ${t.ranking.length ? `<details><summary>🏆 Classement des dégâts</summary><ol class="mini-rank">${t.ranking.map((r) => `<li class="${r.me ? 'me' : ''}">${esc(r.name)} — <b>${fmt(r.damage)}</b></li>`).join('')}</ol></details>` : ''}
    </section>

    <section class="panel" style="margin-top:1rem">
      <h3>🗺️ Terres disputées</h3>
      <p class="muted">${g.alliance ? `Votre alliance <b>[${esc(g.alliance.tag)}]</b> peut conquérir des provinces : leurs bonus profitent à tous ses membres.` : 'Rejoignez une alliance (onglet Alliance) pour conquérir et tenir des provinces.'} Garnison = puissance des défenseurs.</p>
      <div class="provinces">${territories.map((p) => `
        <article class="province ${p.mine ? 'mine' : p.owner ? 'owned' : ''}" style="grid-column:${p.x + 1};grid-row:${p.y + 1}">
          <div class="prov-head"><span class="prov-icon">${p.icon}</span><b>${esc(p.name)}</b><span class="lvl">niv. ${p.level}</span></div>
          <div class="prov-owner">${p.owner ? `🏳️ [${esc(p.ownerTag)}] ${esc(p.ownerName)}` : '⚔️ Garnison libre'}</div>
          <div class="prov-bonus">${bonusText(p.bonus)}</div>
          <div class="prov-g">🛡️ ${short(p.garrison)}${p.mine ? ` / ${short(p.maxGarrison)}` : ''}</div>
          ${p.mine ? `<button class="btn btn-sm" data-action="reinforce" data-id="${p.id}">Renforcer</button>`
    : g.alliance ? (p.cooldown ? `<button class="btn btn-sm" disabled>${formatDuration(p.cooldown)}</button>` : `<button class="btn btn-sm btn-danger" data-action="province" data-id="${p.id}" ${g.level < p.level - 10 ? 'disabled title="Niveau insuffisant"' : ''}>Assiéger</button>`) : ''}
        </article>`).join('')}</div>
    </section>

    <section class="panel" style="margin-top:1rem">
      <h3>🏴 Guerre entre royaumes</h3>
      <p class="muted">Attaquez un royaume de force comparable (de la moitié au double de votre score). Butin : 10 % des réserves au-delà de la part protégée (20 % en guerre d’alliance). La cible reçoit 1 h de bouclier. Attaquer retire votre propre bouclier. ${g.pvp.shieldFor ? `<br>🛡️ <b>Votre bouclier : ${formatDuration(g.pvp.shieldFor)}</b>` : ''}</p>
      ${g.level < g.unlocks.pvp ? `<p class="muted">Niveau ${g.unlocks.pvp} requis.</p>` : data.targets.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Royaume</th><th>Alliance</th><th class="num">Score</th><th></th></tr></thead><tbody>
        ${data.targets.map((x) => `<tr><td><b>${esc(cleanName(x.name))}</b>${x.isBot ? ' 🤖' : ''}${x.war ? ' <span class="tag-war">GUERRE</span>' : ''}</td><td>${x.tag ? `[${esc(x.tag)}]` : '—'}</td><td class="num">${fmt(x.score)}</td>
        <td><button class="btn btn-sm btn-danger" data-action="pvp" data-id="${x.playerId}" data-name="${esc(x.name)}">Attaquer</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucune cible à votre mesure pour le moment.</p>'}
    </section>

    <section class="panel citadel ${c.unlocked ? '' : 'locked'}" style="margin-top:1rem">
      <h3>🌫️ Citadelle des Brumes <span class="lvl">· boss de fin de jeu, niveau ${c.level}</span></h3>
      <p class="muted">Trois phases : ${c.phases.join(' → ')}. Le <b>${creatureSVG('boss:sovereign', 34, 'title-ico')} ${esc(c.sovereign.name)}</b> (${fmt(c.sovereign.hp)} PV, souffle, terreur, régénération, invocations, drain) garde les derniers artefacts. Un assaut par semaine. Puissance estimée : <b class="bad">${fmt(c.power)}</b>.</p>
      ${!c.unlocked ? `<p class="bad">🔒 Apparaît au niveau 80 (vous êtes niveau ${g.level}).</p>`
    : c.readyIn ? `<button class="btn" disabled>Les brumes se reforment : ${formatDuration(c.readyIn)}</button>`
      : '<button class="btn btn-danger" data-action="citadel">🌫️ Assiéger la Citadelle</button>'}
      <p class="muted" style="font-size:.85rem">Récompense : ${rewardHTML({ crystal: 400 })} + un artefact unique + XP massive.</p>
    </section>`;
}

export async function load(ctx) {
  try { data = (await get('/world/overview')).result; } catch (e) { ctx.toast('error', 'Monde', e.message); }
  ctx.rerender();
}

const attackThen = (ctx, path, body) => async (payload) => {
  const out = await ctx.act(path, { ...body, payload });
  if (out?.result?.battle) showBattle(out.result.battle, ctx);
  load(ctx);
};

export const actions = {
  'reload-world': (el, ctx) => load(ctx),
  titan: (el, ctx) => armyPicker(ctx, { title: `${data.titan.icon} ${esc(data.titan.name)}`, subtitle: 'Infligez un maximum de dégâts en 16 manches. Le titan ne meurt pas d’un seul assaut : c’est un effort collectif.', enemyLabel: 'PV du titan', enemyPow: 0, goLabel: 'Frapper le titan', onGo: attackThen(ctx, '/world/titan/attack', {}) }),
  province: (el, ctx) => {
    const p = data.territories.find((x) => x.id === el.dataset.id);
    armyPicker(ctx, { title: `${p.icon} Siège de ${esc(p.name)}`, enemyPow: p.garrison, siege: Math.round(p.level / 5), enemyLabel: 'Garnison', onGo: attackThen(ctx, '/world/territory/attack', { id: p.id }) });
  },
  reinforce: (el, ctx) => ctx.prompt('Or à verser à la garnison (1 or = 0,6 puissance)', '1000', async (v) => { await ctx.act('/world/territory/reinforce', { id: el.dataset.id, gold: Math.floor(Number(v)) || 0 }); load(ctx); }),
  pvp: (el, ctx) => armyPicker(ctx, { title: `🏴 Attaquer ${el.dataset.name}`, subtitle: 'Leur armée exacte est inconnue : renseignez-vous auprès de vos alliés ! Le rempart adverse se perce avec des catapultes.', enemyPow: 0, enemyLabel: 'Défenseurs', siege: 5, onGo: attackThen(ctx, '/world/pvp/attack', { targetId: Number(el.dataset.id) }) }),
  citadel: (el, ctx) => armyPicker(ctx, { title: '🌫️ Citadelle des Brumes', subtitle: 'Trois phases enchaînées avec les survivants. Une seule tentative par semaine.', enemyPow: ctx.game().citadel.power, onGo: attackThen(ctx, '/game/citadel', {}) }),
};
