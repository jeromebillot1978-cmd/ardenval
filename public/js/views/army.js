/**
 * Vue « Armée » : recrutement, forge (améliorations) et démobilisation.
 */
import { UNITS, UNIT_ORDER, UNIT_UPGRADE, RESOURCES } from '/shared/gameData.js';
import { unitStats, unitUpgradeCost, armyCount } from '/shared/rules.js';
import { fmt, costHTML, need, dec } from '../ui.js';

/** Nombre maximum recrutable avec les ressources et habitants actuels. */
export function maxRecruit(unitId, g, res) {
  const u = UNITS[unitId];
  let max = Math.max(0, g.villagers - 1);
  for (const r of RESOURCES) if (u.cost[r]) max = Math.min(max, Math.floor(res[r] / u.cost[r]));
  return Math.max(0, Math.min(500, max));
}

function unitCard(id, g, res) {
  const u = UNITS[id];
  const lvl = g.unitLevels[id];
  const s = unitStats(id, lvl);
  const locked = g.buildings.barracks < u.barracks;
  const nextLvl = lvl + 1;
  const upCost = unitUpgradeCost(nextLvl);
  const canForge = !locked && nextLvl <= UNIT_UPGRADE.maxLevel && nextLvl <= g.buildings.barracks;

  return `
    <article class="card ${locked ? 'locked' : ''}" data-unit="${id}">
      <div class="card-head">
        <div class="medallion">${u.icon}</div>
        <div style="flex:1"><div class="card-title">${u.name}</div><div class="lvl">Entraînement niv. ${lvl}${u.ranged ? ' · Tir à distance' : ''}</div></div>
        <div class="owned" title="Effectif">${fmt(g.army[id])}</div>
      </div>
      <p class="card-desc">${u.desc}</p>
      <div class="stats">
        <div>⚔️<b>${dec(s.atk)}</b>Attaque</div>
        <div>🛡️<b>${dec(s.def)}</b>Défense</div>
        <div>❤️<b>${s.hp.toFixed(0)}</b>Vie</div>
        <div>🌾<b>${u.upkeep}</b>/min</div>
      </div>
      <div class="card-foot">
        ${locked ? `<div class="effect">🔒 Caserne niveau ${u.barracks} requise</div>` : `
          <div class="row"><span class="muted">Coût unitaire (+1 habitant)</span></div>
          ${costHTML(u.cost, res)}
          <div class="row">
            <div class="qty">
              <button class="btn" data-action="qty" data-target="qty-${id}" data-d="-1">−</button>
              <input id="qty-${id}" data-keep type="number" min="1" value="5" />
              <button class="btn" data-action="qty" data-target="qty-${id}" data-d="1">+</button>
            </div>
            <button class="btn btn-sm" data-action="max" data-unit="${id}">Max</button>
            <span class="spacer"></span>
            <button class="btn btn-primary btn-sm" data-action="recruit" data-unit="${id}">Recruter</button>
          </div>
          <div class="row">
            ${canForge
    ? `<button class="btn btn-sm" data-action="upgrade-unit" data-unit="${id}" ${need(upCost)}>⚒️ Forge → niv. ${nextLvl}</button>${costHTML(upCost, res)}`
    : `<span class="muted" style="font-size:.85rem">⚒️ Forge : ${nextLvl > UNIT_UPGRADE.maxLevel ? 'niveau maximum' : `Caserne niv. ${nextLvl} requise`}</span>`}
          </div>
          ${g.army[id] > 0 ? `<button class="btn btn-sm btn-ghost" data-action="dismiss" data-unit="${id}">Démobiliser (la quantité choisie redevient habitants)</button>` : ''}
        `}
      </div>
    </article>`;
}

export function render(g, res) {
  const total = armyCount(g.army);
  return `
    <div class="section-head">
      <div><h2>⚔️ Armée</h2><p>Chaque soldat est formé à partir d’un habitant. L’armée défend le royaume contre les raids et part en expédition sur la carte.</p></div>
    </div>
    <section class="panel" style="margin-bottom:1rem">
      <div class="row" style="gap:1rem">
        <span class="pill">💪 Puissance <b>${fmt(g.armyPower)}</b></span>
        <span class="pill">🎖️ Soldats <b>${fmt(total)}</b></span>
        <span class="pill">👪 Habitants disponibles <b>${fmt(Math.max(0, g.villagers - 1))}</b></span>
        <span class="pill">🌾 Entretien <b>${dec(g.rateDetail.upkeep)}/min</b></span>
        <span class="pill">🧱 Bonus du mur en défense <b>+${Math.round(g.wallBonus * 100)} %</b></span>
        <span class="pill">⚔️ Caserne <b>niv. ${g.buildings.barracks}</b></span>
      </div>
      ${g.buildings.barracks === 0 ? '<p class="bad" style="margin:.7rem 0 0">Construisez une Caserne (onglet Royaume) pour recruter vos premiers soldats.</p>' : ''}
    </section>
    <div class="grid">${UNIT_ORDER.map((id) => unitCard(id, g, res)).join('')}</div>`;
}

export const actions = {
  recruit: (el, ctx) => ctx.act('/game/recruit', { unit: el.dataset.unit, count: ctx.intOf(`qty-${el.dataset.unit}`) }),
  'upgrade-unit': (el, ctx) => ctx.act('/game/upgrade-unit', { unit: el.dataset.unit }),
  dismiss: (el, ctx) => ctx.act('/game/dismiss', { unit: el.dataset.unit, count: Math.min(ctx.intOf(`qty-${el.dataset.unit}`), ctx.game().army[el.dataset.unit]) }, 'Troupes démobilisées.'),
  max: (el, ctx) => {
    const input = document.getElementById(`qty-${el.dataset.unit}`);
    input.value = Math.max(1, maxRecruit(el.dataset.unit, ctx.game(), ctx.res()));
  },
};
