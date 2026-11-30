/**
 * Vue « Royaume » : bâtiments, chantiers et population.
 */
import { BUILDINGS, BUILDING_ORDER, UNITS, GAME, RESOURCE_INFO } from '/shared/gameData.js';
import { buildingCost, buildingTime, buildingRate, formatDuration, maxAllowedLevel, buildingUnlocked } from '/shared/rules.js';
import { esc, fmt, costHTML, need, timerBar, rate, dec } from '../ui.js';
import { rewardsStrip, adButton } from '../rewards.js';
import { buildingIcon, resIcon } from '../art/index.js';
import { mountIso, updateIso, isoEnv, WEATHER_LABEL, SEASON_LABEL } from '../iso/kingdom.js';

/** Texte décrivant l'effet du niveau actuel → niveau suivant. */
function effectText(id, lvl, g) {
  const next = lvl + 1;
  const b = BUILDINGS[id];
  if (b.produces) {
    const r = RESOURCE_INFO[b.produces];
    return `${resIcon(b.produces, 20)} ${dec(buildingRate(id, lvl))}/min → <b>${dec(buildingRate(id, next))}/min</b>`;
  }
  switch (id) {
    case 'townhall': {
      const capNext = Math.round(1200 * Math.pow(1.5, next - 1));
      if (next > g.maxTownhall) return `Niveau max. actuel : ${g.maxTownhall} (augmente avec le niveau du royaume)`;
      const unlocks = Object.entries(BUILDINGS).filter(([, x]) => x.unlock?.townhall === next).map(([, x]) => `${x.icon} ${x.name}`);
      return `Entrepôts ${fmt(g.storageCap)} → <b>${fmt(capNext)}</b> · Population +15 · Impôt +2 🪙/min${next === 5 ? ' · <b>2ᵉ chantier</b>' : ''}${next === 15 ? ' · <b>3ᵉ chantier</b>' : ''}${unlocks.length ? ` · Débloque : <b>${unlocks.join(', ')}</b>` : ''}`;
    }
    case 'barracks': case 'magetower': case 'workshop': {
      const unlock = Object.values(UNITS).find((u) => u.req?.[id] === next);
      return `Entraînement des unités jusqu’au niveau <b>${next}</b>${unlock ? ` · Débloque : <b>${unlock.icon} ${unlock.name}</b>` : ''}`;
    }
    case 'houses': return `Population +${lvl * 12} → <b>+${next * 12}</b> · impôt +${lvl * 3} % → <b>+${next * 3} %</b>`;
    case 'academy': return `Recherches −${lvl * 3} % de durée → <b>−${next * 3} %</b> · technologies de niveau ${next}`;
    case 'forge': return `Fabrication d’objets ; chance de rareté ${lvl ? 'accrue' : 'de base'} → <b>accrue (niv. ${next})</b>`;
    case 'tavern': {
      const slots = (l) => (l >= 15 ? 4 : l >= 10 ? 3 : l >= 5 ? 2 : l >= 1 ? 1 : 0);
      return `Places de héros en réserve : ${slots(lvl)} → <b>${slots(next)}</b>`;
    }
    case 'market': {
      const fee = (l) => Math.round(Math.max(0.04, 0.2 - 0.008 * l) * 1000) / 10;
      return `Commission ${lvl ? fee(lvl) : 20} % → <b>${fee(next)} %</b> · 🪙 ${dec(buildingRate(id, lvl))} → <b>${dec(buildingRate(id, next))}/min</b>`;
    }
    case 'wall': return `Défense et vie des défenseurs +${lvl * 8} % → <b>+${next * 8} %</b>`;
    default: return '';
  }
}

/** Carte d'un bâtiment. */
function buildingCard(id, g, res) {
  const b = BUILDINGS[id];
  const lvl = g.buildings[id];
  const job = g.queue.find((q) => q.building === id);
  const maxed = lvl >= b.maxLevel;
  const next = lvl + 1;
  const thLock = next > maxAllowedLevel(g, id);
  const unlocked = buildingUnlocked(g, id);
  const slotsFull = g.queue.length >= g.buildSlots;
  let foot;

  if (job) {
    foot = `
      <div class="row"><span>🔨 Niveau ${job.level} en construction</span><span class="spacer"></span><b data-countdown="${job.end}">${formatDuration(job.remaining)}</b></div>
      ${timerBar(job.start, job.end)}
      <div class="row">${job.remaining > 30 ? adButton(g, 'speedup', 'Accélérer −50 %', `data-building="${id}"`, 'btn-ad btn-sm') : ''}
      <button class="btn btn-sm btn-ghost" data-action="cancel-build" data-id="${id}">Annuler (remboursé à 80 %)</button></div>`;
  } else if (maxed) {
    foot = `<div class="effect ok">✔ Niveau maximum atteint</div>`;
  } else {
    const cost = buildingCost(id, next);
    const reason = !unlocked ? `Hôtel de ville niv. ${b.unlock.townhall} requis` : thLock ? (id === 'townhall' ? `Niveau de royaume ${Math.ceil((next - 2) / 0.4)} requis` : `Hôtel de ville niv. ${next - 1} requis`) : slotsFull ? 'Chantier(s) occupé(s)' : '';
    foot = `
      <div class="effect">${effectText(id, lvl, g)}</div>
      ${costHTML(cost, res)}
      <div class="row">
        <span class="muted">⏱ ${formatDuration(buildingTime(id, next, g))}</span><span class="spacer"></span>
        ${reason
    ? `<button class="btn btn-sm" disabled>${reason}</button>`
    : `<button class="btn btn-primary btn-sm" data-action="build" data-id="${id}" ${need(cost)}>${lvl ? `Améliorer → ${next}` : 'Construire'}</button>`}
      </div>`;
  }

  return `
    <article class="card ${lvl === 0 && !job ? 'locked' : ''}" data-building="${id}">
      <div class="card-head">
        ${buildingIcon(id, 58)}
        <div><div class="card-title">${b.name}</div><div class="lvl">${lvl ? `Niveau ${lvl} / ${b.maxLevel}` : 'Non construit'}</div></div>
      </div>
      <p class="card-desc">${b.desc}</p>
      <div class="card-foot">${foot}</div>
    </article>`;
}

export function render(g, res) {
  return `
    <div class="section-head">
      <div><h2>🏰 ${esc(g.name)}</h2><p>Chantiers : ${g.queue.length} / ${g.buildSlots} · Entrepôts : ${fmt(g.storageCap)} par ressource${g.titles.length ? ` · Titres : ${g.titles.map(esc).join(', ')}` : ''}</p></div>
    </div>
    <div class="iso-wrap"><canvas id="iso" aria-label="Vue de votre royaume : touchez un bâtiment"></canvas>
      <div class="iso-hud" id="iso-hud"></div><div class="iso-tip" id="iso-tip" hidden></div></div>
    <div id="kingdom-body">${bodyHTML(g, res)}</div>`;
}

function hudHTML(g) {
  const e = isoEnv();
  const h = Math.floor(e.hour), m = String(Math.floor((e.hour % 1) * 60)).padStart(2, '0');
  return `<span>${e.day > 0.5 ? '🌞' : '🌙'} ${h}:${m}</span><span>${SEASON_LABEL[e.season]}</span><span>${e.day < 0.4 && e.weather === 'clear' ? '🌙 Nuit claire' : WEATHER_LABEL[e.weather]}</span><span>${g.worldEvent.icon} ${esc(g.worldEvent.name)}</span>`;
}

export function afterRender(root, ctx) {
  const cv = root.querySelector('#iso');
  if (!cv) return;
  const tip = root.querySelector('#iso-tip');
  root.querySelector('#iso-hud').innerHTML = hudHTML(ctx.game());
  mountIso(cv, ctx.game(), (id) => actions['city-building']({ dataset: { id } }), (id, ev) => {
    if (!id) { tip.hidden = true; return; }
    const g = ctx.game();
    const job = g.queue.find((q) => q.building === id);
    tip.innerHTML = `<b>${BUILDINGS[id].icon} ${BUILDINGS[id].name}</b> · ${g.buildings[id] ? `niv. ${g.buildings[id]}` : 'non construit'}${job ? ' · 🔨 en chantier' : ''}`;
    const r = cv.getBoundingClientRect();
    tip.style.left = `${ev.clientX - r.left + 12}px`; tip.style.top = `${ev.clientY - r.top + 12}px`;
    tip.hidden = false;
  });
}

/** Mise à jour sans recréer la vue isométrique (synchronisation toutes les 6 s). */
export function refresh(root, g, res, ctx) {
  const body = root.querySelector('#kingdom-body');
  if (!body || !root.querySelector('#iso')) return false;
  updateIso(g);
  root.querySelector('#iso-hud').innerHTML = hudHTML(g);
  const typing = body.contains(document.activeElement) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName);
  if (!typing) {
    const keep = root.querySelector('#vil-qty')?.value;
    body.innerHTML = bodyHTML(g, res);
    if (keep && root.querySelector('#vil-qty')) root.querySelector('#vil-qty').value = keep;
  }
  ctx.tick();
  return true;
}

function bodyHTML(g, res) {
  const d = g.rateDetail;
  const room = g.popCap - g.population;
  return `${rewardsStrip(g)}

    <div class="grid" style="margin-bottom:1rem">
      <section class="panel stack" id="population-panel">
        <h3>👪 Population</h3>
        <dl class="kv">
          <dt>Habitants</dt><dd>${fmt(g.villagers)}</dd>
          <dt>Soldats</dt><dd>${fmt(g.population - g.villagers)}</dd>
          <dt>Population</dt><dd>${fmt(g.population)} / ${fmt(g.popCap)}</dd>
        </dl>
        <p class="muted" style="margin:0;font-size:.88rem">Les habitants paient l’impôt (0,15 🪙/min chacun), mangent 0,1 🌾/min et sont formés en soldats. +1 habitant toutes les ${GAME.villagerGrowthSeconds} s tant que la nourriture est positive.</p>
        <div class="row">
          <div class="qty">
            <button class="btn" data-action="qty" data-target="vil-qty" data-d="-5">−</button>
            <input id="vil-qty" data-keep type="number" min="1" value="5" />
            <button class="btn" data-action="qty" data-target="vil-qty" data-d="5">+</button>
          </div>
          <button class="btn btn-primary btn-sm" data-action="villagers" ${room <= 0 ? 'disabled' : ''}>Accueillir (15 🌾 / habitant)</button>
        </div>
      </section>

      <section class="panel stack">
        <h3>📊 Économie (par minute)</h3>
        <dl class="kv">
          <dt>🪵 Bois</dt><dd>${rate(g.rates.wood)}</dd>
          <dt>🪨 Pierre</dt><dd>${rate(g.rates.stone)}</dd>
          <dt>🔩 Fer</dt><dd>${rate(g.rates.iron)}</dd>
          <dt>💠 Cristal</dt><dd>${rate(g.rates.crystal)} <small class="muted">(max ${fmt(g.crystalCap)})</small></dd>
          <dt>🌾 Récoltes</dt><dd class="ok">+${dec(d.foodProd)}</dd>
          <dt>&nbsp;&nbsp;– habitants</dt><dd class="bad">−${dec(d.villagerFood)}</dd>
          <dt>&nbsp;&nbsp;– entretien armée</dt><dd class="bad">−${dec(d.upkeep)}</dd>
          <dt>🌾 Nourriture nette</dt><dd class="${g.rates.food < 0 ? 'bad' : 'ok'}">${rate(g.rates.food)}</dd>
          <dt>🪙 Or (impôt + marché)</dt><dd>${rate(g.rates.gold)}</dd>
        </dl>
        ${Object.values(d.income).some((v) => v > 0) ? `<p class="muted" style="margin:0;font-size:.85rem">Dont revenus des mines, vassaux et routes : ${['wood', 'stone', 'food', 'iron', 'gold', 'crystal'].filter((r) => d.income[r] > 0).map((r) => `${RESOURCE_INFO[r].icon} +${dec(d.income[r])}`).join(' · ')} /min</p>` : ''}
        ${g.bonuses.prod ? `<p class="muted" style="margin:0;font-size:.85rem">Bonus de production actifs : ${g.bonuses.prod > 0 ? '+' : ''}${Math.round(g.bonuses.prod * 100)} %.</p>` : ''}
      </section>
    </div>

    <div class="grid" id="buildings">${BUILDING_ORDER.map((id) => buildingCard(id, g, res)).join('')}</div>`;
}

export const actions = {
  'city-building': (el) => {
    const card = document.querySelector(`[data-building="${el.dataset.id}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.remove('flash');
    void card.offsetWidth;
    card.classList.add('flash');
  },
  build: (el, ctx) => ctx.act('/game/build', { building: el.dataset.id }),
  'cancel-build': (el, ctx) => ctx.act('/game/build/cancel', { building: el.dataset.id }),
  villagers: (el, ctx) => ctx.act('/game/villagers', { count: ctx.intOf('vil-qty') }, 'Nouveaux habitants accueillis.'),
};
