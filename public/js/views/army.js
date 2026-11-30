/**
 * Vue « Armée » : recrutement, forge (améliorations) et démobilisation.
 */
import { UNITS, UNIT_ORDER, UNIT_UPGRADE, RESOURCES, UNIT_CLASSES, HERO } from '/shared/gameData.js';
import { unitStats, unitUpgradeCost, armyCount, unitLock } from '/shared/rules.js';
import { BUILDINGS } from '/shared/gameData.js';
import { unitIcon } from '../art/index.js';
import { portraitSVG } from '../portrait.js';
import { fmt, costHTML, need, dec, esc } from '../ui.js';
import { formatDuration } from '/shared/rules.js';

/** Nombre maximum recrutable avec les ressources et habitants actuels. */
export function maxRecruit(unitId, g, res) {
  const cost = g.unitCosts?.[unitId] || UNITS[unitId].cost;
  let max = Math.max(0, g.villagers - 1);
  for (const r of RESOURCES) if (cost[r]) max = Math.min(max, Math.floor(res[r] / cost[r]));
  return Math.max(0, Math.min(500, max));
}

function unitCard(id, g, res) {
  const u = UNITS[id];
  const lvl = g.unitLevels[id] || 0;
  const s = unitStats(id, lvl, g.bonuses);
  const lockMsg = unitLock(g, id);
  const locked = !!lockMsg;
  const nextLvl = lvl + 1;
  const upCost = unitUpgradeCost(nextLvl);
  const trainer = BUILDINGS[u.trainBy];
  const canForge = !locked && nextLvl <= UNIT_UPGRADE.maxLevel && nextLvl <= (g.buildings[u.trainBy] || 0);
  const cost = g.unitCosts?.[id] || u.cost;

  return `
    <article class="card ${locked ? 'locked' : ''}" data-unit="${id}">
      <div class="card-head">
        ${unitIcon(id, 58)}
        <div style="flex:1"><div class="card-title">${u.name}${u.legendary ? ' <span class="tag-legend">Légendaire</span>' : ''}</div><div class="lvl">${UNIT_CLASSES[u.cls].icon} ${UNIT_CLASSES[u.cls].name} · entraînement niv. ${lvl}</div></div>
        <div class="owned" title="Effectif">${fmt(g.army[id] || 0)}</div>
      </div>
      <p class="card-desc">${u.desc}</p>
      <div class="stats">
        <div>⚔️<b>${dec(s.atk)}</b>Attaque</div>
        <div>🛡️<b>${dec(s.def)}</b>Défense</div>
        <div>❤️<b>${s.hp.toFixed(0)}</b>Vie</div>
        <div>🌾<b>${u.upkeep}</b>/min</div>
      </div>
      <div class="card-foot">
        ${locked ? `<div class="effect">🔒 ${lockMsg}</div>` : `
          <div class="row"><span class="muted">Coût unitaire (+1 habitant)</span></div>
          ${costHTML(cost, res)}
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
    ? `<button class="btn btn-sm" data-action="upgrade-unit" data-unit="${id}" ${need(upCost)}>🎯 Entraînement → niv. ${nextLvl}</button>${costHTML(upCost, res)}`
    : `<span class="muted" style="font-size:.85rem">🎯 Entraînement : ${nextLvl > UNIT_UPGRADE.maxLevel ? 'niveau maximum' : `${trainer.name} niv. ${nextLvl} requis`}</span>`}
          </div>
          ${(g.army[id] || 0) > 0 ? `<button class="btn btn-sm btn-ghost" data-action="dismiss" data-unit="${id}">Démobiliser (la quantité choisie redevient habitants)</button>` : ''}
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
        ${g.bonuses.atk || g.bonuses.def ? `<span class="pill">✨ Bonus actifs <b>atk +${Math.round(g.bonuses.atk * 100)} % · déf +${Math.round(g.bonuses.def * 100)} %</b></span>` : ''}
        <span class="pill">⚔️ Caserne <b>niv. ${g.buildings.barracks}</b></span>
        ${g.buildings.magetower ? `<span class="pill">🔮 Tour des mages <b>niv. ${g.buildings.magetower}</b></span>` : ''}
        ${g.buildings.workshop ? `<span class="pill">🛠️ Atelier <b>niv. ${g.buildings.workshop}</b></span>` : ''}
      </div>
      ${g.buildings.barracks === 0 ? '<p class="bad" style="margin:.7rem 0 0">Construisez une Caserne (onglet Royaume) pour recruter vos premiers soldats.</p>' : ''}
    </section>
    ${heroCard(g)}
    <section class="panel" style="margin-bottom:1rem">
      <h3>🔺 Triangle tactique</h3>
      <div class="row">
        <span class="pill">🐎 Cavalerie ▶ 🏹 Tireurs <b>×1,5</b></span>
        <span class="pill">🏹 Tireurs ▶ 🛡️ Infanterie <b>×1,25</b></span>
        <span class="pill">🛡️ Infanterie ▶ 🐎 Cavalerie <b>×1,35</b></span>
        <span class="pill">🔱 Lanciers ▶ 🐎 Cavalerie <b>×2,2</b></span>
        <span class="pill">🔮 Mages ▶ 🛡️ Infanterie / 💀 Morts-vivants <b>×1,25 / ×1,35</b></span>
        <span class="pill">🐎 Cavalerie ▶ 🔮 Mages / 🪨 Engins <b>×1,5 / ×1,6</b></span>
        <span class="pill">⭐ Héros ▶ 👑 Boss <b>×1,25</b></span>
      </div>
      <p class="muted" style="margin:.5rem 0 0;font-size:.88rem">Tireurs, mages et catapultes ouvrent le combat par une volée ; la cavalerie frappe à +50 % lors de la charge. Les catapultes (et un peu les mages) percent les remparts des châteaux ennemis. Adaptez votre armée à l’ennemi, visible sur la carte avant l’attaque.</p>
    </section>
    <div class="grid">${UNIT_ORDER.map((id) => unitCard(id, g, res)).join('')}</div>`;
}

export const actions = {
  'hero-rename': (el, ctx) => {
    ctx.prompt('Nom du héros', ctx.game().hero.name, (name) => ctx.act('/game/hero/rename', { name }, 'Héros renommé.'));
  },
  recruit: (el, ctx) => ctx.act('/game/recruit', { unit: el.dataset.unit, count: ctx.intOf(`qty-${el.dataset.unit}`) }),
  'upgrade-unit': (el, ctx) => ctx.act('/game/upgrade-unit', { unit: el.dataset.unit }),
  dismiss: (el, ctx) => ctx.act('/game/dismiss', { unit: el.dataset.unit, count: Math.min(ctx.intOf(`qty-${el.dataset.unit}`), ctx.game().army[el.dataset.unit]) }, 'Troupes démobilisées.'),
  max: (el, ctx) => {
    const input = document.getElementById(`qty-${el.dataset.unit}`);
    input.value = Math.max(1, maxRecruit(el.dataset.unit, ctx.game(), ctx.res()));
  },
};

/** Résumé du héros (fiche complète dans l'onglet Héros). */
function heroCard(g) {
  const h = g.hero;
  return `
    <section class="panel hero-card" style="margin-bottom:1rem">
      <div class="card-head">
        <div class="hero-mini">${portraitSVG(h.appearance, h.cls, 56)}</div>
        <div style="flex:1">
          <div class="card-title">${esc(h.name)} <span class="lvl">· niveau ${h.level}</span></div>
          <div class="muted" style="font-size:.9rem">Aura de commandement : <b class="gold">+${Math.round(h.aura * 100)} % d’attaque</b> · compétences : ${h.skills.map((k) => `${k.icon} ${k.name}`).join(', ') || '—'}</div>
        </div>
        <button class="btn btn-sm btn-gold" data-nav="hero">🦸 Fiche du héros</button>
      </div>
      <div class="stats" style="margin-top:.6rem">
        <div>⚔️<b>${dec(h.stats.atk)}</b>Attaque</div><div>🛡️<b>${dec(h.stats.def)}</b>Défense</div>
        <div>❤️<b>${Math.round(h.stats.hp)}</b>Vie</div><div>${h.woundedFor ? `🩹<b class="bad">${formatDuration(h.woundedFor)}</b>Blessé` : '✅<b class="ok">Prêt</b>Statut'}</div>
      </div>
    </section>`;
}
