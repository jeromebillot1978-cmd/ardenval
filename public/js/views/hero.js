/**
 * Vue « Héros » : portrait personnalisable, classe, compétences, talents,
 * équipement, inventaire, forge et taverne (héros recrutables).
 */
import {
  HERO_CLASSES, TALENTS, TALENT_BRANCHES, ITEM_SLOTS, RARITIES, AFFIXES, ARTEFACTS, APPEARANCE, SKILLS, ITEM_BASES,
} from '/shared/gameData.js';
import { formatDuration } from '/shared/rules.js';
import { esc, fmt, dec, costHTML, need, openModal, closeModal, confirmBox } from '../ui.js';
import { portraitSVG } from '../portrait.js';

const pct = (v) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 1000) / 10} %`;
const MOD_NAMES = {
  heroAtk: 'Attaque du héros', heroDef: 'Défense du héros', heroHp: 'Vie du héros', ...Object.fromEntries(Object.entries(AFFIXES).map(([k, a]) => [k, a.name])),
  wood: 'Bois', food: 'Nourriture', pop: 'Population', riddle: 'Énigmes', researchTime: 'Durée des recherches',
};
const modsText = (mods) => Object.entries(mods || {}).map(([k, v]) => (k === 'pop' ? `+${v} population` : `${pct(v)} ${MOD_NAMES[k] || k}`)).join(' · ');

function itemHTML(it, actions = '') {
  const r = RARITIES[it.rarity];
  const extra = it.artefact ? ARTEFACTS[it.artefact]?.desc : modsText(it.mods);
  return `<div class="item" style="--rc:${r.color}">
    <div class="item-icon">${it.icon}</div>
    <div class="item-body"><div class="item-name" style="color:${r.color}">${esc(it.name)}</div>
    <div class="item-meta">${r.name} · ${ITEM_SLOTS[it.slot].name} · niv. ${it.level}</div>
    <div class="item-mods">${extra}</div></div>
    ${actions ? `<div class="item-actions">${actions}</div>` : ''}
  </div>`;
}

function talentsHTML(h) {
  return Object.entries(TALENT_BRANCHES).map(([bid, br]) => {
    const spent = Object.entries(h.talents).filter(([id]) => TALENTS[id]?.branch === bid).reduce((s, [, r]) => s + r, 0);
    const rows = Object.entries(TALENTS).filter(([, t]) => t.branch === bid).sort((a, b) => a[1].tier - b[1].tier).map(([id, t]) => {
      const rank = h.talents[id] || 0;
      const locked = spent < t.tier * 4;
      const can = !locked && rank < t.max && h.points > 0;
      return `<button class="talent ${rank ? 'has' : ''} ${locked ? 'locked' : ''}" data-action="talent" data-id="${id}" ${can ? '' : 'disabled'} title="${esc(t.desc)}">
        <span class="t-icon">${t.icon}</span><span class="t-name">${t.name}</span><span class="t-rank">${rank}/${t.max}</span>
        <span class="t-desc">${locked ? `🔒 ${t.tier * 4} points dans la branche` : t.desc}</span></button>`;
    }).join('');
    return `<div class="talent-col"><h4>${br.icon} ${br.name} <span class="muted">(${spent})</span></h4>${rows}</div>`;
  }).join('');
}

export function render(g, res) {
  const h = g.hero;
  const cls = HERO_CLASSES[h.cls];
  const skills = SKILLS[h.cls] || [];
  const inv = g.inventory || [];
  const tav = g.tavern || { offers: [], slots: 0 };
  return `
    <div class="section-head"><div><h2>🦸 Héros</h2><p>Votre champion gagne de l’expérience à chaque combat, apprend des compétences, porte de l’équipement et commande l’armée.</p></div></div>
    <div class="hero-layout">
      <section class="panel hero-sheet">
        <div class="hero-portrait">${portraitSVG(h.appearance, h.cls, 170)}</div>
        <div class="hero-id">
          <h3>${esc(h.name)} <button class="btn btn-sm btn-ghost" data-action="hero-rename2">✒️</button></h3>
          <div class="muted">${cls.icon} ${cls.name} · niveau <b>${h.level}</b> / ${h.levelCap}${h.woundedFor ? ` · <span class="bad">🩹 blessé ${formatDuration(h.woundedFor)}</span>` : ''}</div>
          <div class="xpbar" title="${fmt(h.xp)} / ${fmt(h.xpNext)} XP"><i style="width:${Math.min(100, (h.xp / h.xpNext) * 100)}%"></i></div>
          <div class="muted" style="font-size:.85rem">${fmt(h.xp)} / ${fmt(h.xpNext)} XP · plafond : niveau du royaume + 10</div>
          <div class="stats" style="margin-top:.6rem">
            <div>⚔️<b>${dec(h.stats.atk)}</b>Attaque</div><div>🛡️<b>${dec(h.stats.def)}</b>Défense</div>
            <div>❤️<b>${Math.round(h.stats.hp)}</b>Vie</div><div>📯<b>+${Math.round(h.aura * 100)} %</b>Aura</div>
          </div>
          <div class="row" style="margin-top:.6rem">
            <button class="btn btn-sm" data-action="appearance">🎨 Apparence</button>
            <button class="btn btn-sm" data-action="hero-class">🔄 Classe</button>
          </div>
        </div>
      </section>
      <section class="panel">
        <h3>✨ Compétences de ${cls.name}</h3>
        <div class="skills">${skills.map((k) => `<div class="skill ${h.level >= k.level ? 'on' : ''}"><span>${k.icon}</span><div><b>${k.name}</b> <span class="muted">niv. ${k.level}</span><br><small>${k.desc}</small></div></div>`).join('')}</div>
        <p class="muted" style="font-size:.85rem;margin:.6rem 0 0">Les compétences se déclenchent automatiquement en bataille et apparaissent dans les rapports.</p>
      </section>
    </div>

    <section class="panel" style="margin-top:1rem">
      <div class="row"><h3 style="margin:0">🌳 Talents</h3><span class="pill">Points disponibles <b>${h.points}</b></span><span class="spacer"></span>
        <button class="btn btn-sm btn-ghost" data-action="reset-talents" ${need(h.resetCost)}>Réinitialiser (${fmt(h.resetCost.gold)} 🪙)</button></div>
      <div class="talents">${talentsHTML(h)}</div>
    </section>

    <section class="panel" style="margin-top:1rem">
      <h3>🛡️ Équipement porté</h3>
      <div class="equip-grid">${Object.entries(ITEM_SLOTS).map(([slot, sd]) => {
    const it = h.equip?.[slot];
    return `<div class="equip-slot">${it ? itemHTML(it, `<button class="btn btn-sm btn-ghost" data-action="unequip" data-slot="${slot}">Retirer</button>`) : `<div class="item empty"><div class="item-icon">${sd.icon}</div><div class="item-body"><div class="item-name muted">${sd.name}</div><div class="item-meta">vide</div></div></div>`}</div>`;
  }).join('')}</div>
    </section>

    <section class="panel" style="margin-top:1rem">
      <div class="row"><h3 style="margin:0">🎒 Inventaire</h3><span class="pill">${inv.length} / 40</span></div>
      <div class="inv-grid">${inv.length ? inv.map((it) => itemHTML(it, `<button class="btn btn-sm btn-primary" data-action="equip" data-id="${it.id}" ${it.level > h.level + 5 ? 'disabled title="Niveau trop élevé"' : ''}>Équiper</button><button class="btn btn-sm btn-ghost" data-action="salvage" data-id="${it.id}">♻️</button>`)).join('') : '<p class="muted">Aucun objet. Les combats (surtout donjons, châteaux et boss) et la Forge en rapportent.</p>'}</div>
    </section>

    <section class="panel" style="margin-top:1rem">
      <h3>⚒️ Forge</h3>
      ${g.buildings.forge ? `<p class="muted">Fabriquez un objet de niveau ${g.level} dans l’emplacement choisi. Plus la Forge est haute, plus les objets rares sont fréquents.</p>
      ${costHTML(g.craftCost, res)}
      <div class="row">${Object.keys(ITEM_BASES).map((slot) => `<button class="btn btn-sm" data-action="craft" data-slot="${slot}" ${need(g.craftCost)}>${ITEM_SLOTS[slot].icon} ${ITEM_SLOTS[slot].name}</button>`).join('')}</div>`
    : '<p class="muted">Construisez une Forge (Hôtel de ville niv. 4) pour fabriquer de l’équipement.</p>'}
    </section>

    <section class="panel" style="margin-top:1rem">
      <h3>🍺 Taverne — compagnie de héros</h3>
      ${g.buildings.tavern ? `
        <p class="muted">Places en réserve : <b>${(g.heroRoster || []).length} / ${tav.slots}</b>. Nouveaux aventuriers dans <b data-countdown="${g.serverTime + tav.refreshIn * 1000}">${formatDuration(tav.refreshIn)}</b>.</p>
        <div class="grid">${(g.heroRoster || []).map((r) => `
          <article class="card"><div class="card-head"><div class="mini-portrait">${portraitSVG(r.appearance, r.cls, 56)}</div>
          <div style="flex:1"><div class="card-title">${esc(r.name)}</div><div class="lvl">${HERO_CLASSES[r.cls].icon} ${HERO_CLASSES[r.cls].name} · niv. ${r.level}</div></div></div>
          <div class="row"><button class="btn btn-sm btn-primary" data-action="switch-hero" data-id="${r.id}">Prendre le commandement</button><button class="btn btn-sm btn-ghost" data-action="dismiss-hero" data-id="${r.id}">Congédier</button></div></article>`).join('')}
        ${tav.offers.map((o) => `
          <article class="card"><div class="card-head"><div class="medallion">${HERO_CLASSES[o.cls].icon}</div>
          <div style="flex:1"><div class="card-title">${esc(o.name)}</div><div class="lvl">${HERO_CLASSES[o.cls].name} · niv. ${o.level}</div></div></div>
          <p class="card-desc">${HERO_CLASSES[o.cls].desc}</p>${costHTML(o.cost, res)}
          <button class="btn btn-sm btn-gold" data-action="recruit-hero" data-key="${o.key}" ${need(o.cost)}>Recruter</button></article>`).join('')}</div>`
    : '<p class="muted">Construisez une Taverne (Hôtel de ville niv. 4) pour recruter d’autres héros.</p>'}
    </section>`;
}

function appearanceModal(ctx) {
  const h = ctx.game().hero;
  const look = { ...h.appearance };
  const draw = (root) => {
    root.querySelector('#app-preview').innerHTML = portraitSVG(look, h.cls, 150);
    root.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', look[b.dataset.k] === b.dataset.v));
  };
  const labels = { skin: 'Peau', hair: 'Cheveux', hairStyle: 'Coiffure', beard: 'Barbe', cape: 'Cape', armor: 'Armure', emblem: 'Blason' };
  openModal(`<h2>🎨 Apparence du héros</h2><div class="app-editor"><div id="app-preview"></div><div class="stack">
    ${Object.entries(APPEARANCE).map(([k, opts]) => `<div><b>${labels[k]}</b><div class="swatches">${opts.map((v) => (v.startsWith('#')
    ? `<button class="swatch" data-k="${k}" data-v="${v}" style="background:${v}" aria-label="${v}"></button>`
    : `<button class="swatch txt" data-k="${k}" data-v="${v}">${v}</button>`)).join('')}</div></div>`).join('')}
    </div></div><div class="row" style="justify-content:flex-end;margin-top:1rem"><button class="btn btn-ghost" id="app-no">Annuler</button><button class="btn btn-primary" id="app-ok">Enregistrer</button></div>`, (root) => {
    draw(root);
    root.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { look[b.dataset.k] = b.dataset.v; draw(root); }));
    root.querySelector('#app-no').addEventListener('click', closeModal);
    root.querySelector('#app-ok').addEventListener('click', () => { closeModal(); ctx.act('/game/hero/appearance', { look }, 'Apparence enregistrée.'); });
  });
}

function classModal(ctx) {
  const h = ctx.game().hero;
  openModal(`<h2>🔄 Classe du héros</h2><p class="muted">Le premier changement est gratuit, les suivants coûtent ${fmt(500 * h.level)} or.</p>
    <div class="grid">${Object.entries(HERO_CLASSES).map(([id, c]) => `<article class="card ${id === h.cls ? 'selected' : ''}"><div class="card-head"><div class="medallion">${c.icon}</div><div><div class="card-title">${c.name}</div>
    <div class="lvl">atk ×${c.mult.atk} · déf ×${c.mult.def} · pv ×${c.mult.hp}</div></div></div><p class="card-desc">${c.desc}</p>
    <ul class="muted" style="font-size:.85rem">${SKILLS[id].map((k) => `<li>${k.icon} ${k.name} (niv. ${k.level})</li>`).join('')}</ul>
    ${id === h.cls ? '<b class="ok">Classe actuelle</b>' : `<button class="btn btn-sm btn-primary" data-cls="${id}">Choisir</button>`}</article>`).join('')}</div>`, (root) => {
    root.querySelectorAll('[data-cls]').forEach((b) => b.addEventListener('click', () => { closeModal(); ctx.act('/game/hero/class', { cls: b.dataset.cls }, 'Classe changée.'); }));
  });
}

export const actions = {
  'hero-rename2': (el, ctx) => ctx.prompt('Nom du héros', ctx.game().hero.name, (name) => ctx.act('/game/hero/rename', { name }, 'Héros renommé.')),
  talent: (el, ctx) => ctx.act('/game/hero/talent', { id: el.dataset.id }),
  'reset-talents': (el, ctx) => confirmBox('Réinitialiser les talents ?', 'Tous les points seront rendus contre de l’or.').then((ok) => ok && ctx.act('/game/hero/reset-talents', {}, 'Talents réinitialisés.')),
  equip: (el, ctx) => ctx.act('/game/hero/equip', { item: el.dataset.id }),
  unequip: (el, ctx) => ctx.act('/game/hero/unequip', { slot: el.dataset.slot }),
  salvage: (el, ctx) => confirmBox('Recycler cet objet ?', 'Il sera détruit contre du cristal et du fer.').then((ok) => ok && ctx.act('/game/hero/salvage', { item: el.dataset.id })),
  craft: (el, ctx) => ctx.act('/game/hero/craft', { slot: el.dataset.slot }),
  appearance: (el, ctx) => appearanceModal(ctx),
  'hero-class': (el, ctx) => classModal(ctx),
  'recruit-hero': (el, ctx) => ctx.act('/game/tavern/recruit', { key: el.dataset.key }),
  'switch-hero': (el, ctx) => ctx.act('/game/hero/switch', { id: el.dataset.id }, 'Nouveau commandant.'),
  'dismiss-hero': (el, ctx) => confirmBox('Congédier ce héros ?', 'Son équipement revient dans l’inventaire.').then((ok) => ok && ctx.act('/game/hero/dismiss', { id: el.dataset.id })),
};
