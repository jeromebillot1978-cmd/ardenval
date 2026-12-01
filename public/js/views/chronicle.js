/**
 * ============================================================================
 *  Vue « 📖 Chronique » : l'histoire unique de chaque royaume
 * ============================================================================
 *  Onglets : Récit · Décisions · Conséquences · Histoires · Héros · Boss ·
 *  Régions · Trésor royal (bâtiments spéciaux, emblèmes, bannières, titres) ·
 *  Hauts faits. Réputation royale toujours visible en tête.
 * ============================================================================
 */
import { FEATS } from '/shared/gameData.js';
import { HERO_CLASSES } from '/shared/content/heroes.js';
import { REGIONS, REGION_BOSSES } from '/shared/content/regions.js';
import { SPECIAL_BUILDINGS, EMBLEMS, COSMETICS, CATEGORIES, RARITY } from '/shared/content/kingdomEvents.js';
import { creatureSVG } from '../art/index.js';
import { openDecree } from '../royalEvents.js';
import { esc, fmt } from '../ui.js';
import { locale } from '../i18n/index.js';

let tab = 'story';
const date = (t) => new Date(t).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const TABS = [['story', '📜 Récit'], ['decisions', '⚖️ Décisions'], ['consequences', '🔮 Conséquences'], ['chains', '📖 Histoires'], ['heroes', '🦸 Héros'],
  ['bosses', '👹 Boss'], ['regions', '🗺️ Régions'], ['treasury', '👑 Trésor royal'], ['feats', '🏆 Hauts faits']];

function repGauge(ro) {
  const pct = (ro.rep + 100) / 2;
  return `<div class="rep-box" style="--tc:${ro.tier.color}">
    <div class="rep-head"><span class="rep-icon">${ro.tier.icon}</span><div><small>Réputation royale</small><b>${esc(ro.tier.name)}</b><span class="muted">${esc(ro.tier.desc)}</span></div><span class="rep-val">${ro.rep > 0 ? '+' : ''}${ro.rep}</span></div>
    <div class="rep-track">${ro.tiers.map((t) => `<span class="rep-mark ${t.id === ro.tier.id ? 'on' : ''}" style="left:${(t.min + 100) / 2}%;--mc:${t.color}" title="${t.name}">${t.icon}<em>${t.name}</em></span>`).join('')}<i style="left:${pct}%"></i></div>
  </div>`;
}

function entry(l) {
  const rar = l.rarity && l.rarity !== 'common' ? `<span class="ch-rar" style="--rc:${RARITY[l.rarity].color}">${RARITY[l.rarity].name}</span>` : '';
  return `<li class="kind-${l.kind}"><span class="ch-icon">${l.icon}</span><div>
    <div class="ch-date">${date(l.at)}${l.cat ? ` · ${CATEGORIES[l.cat]?.icon || ''} ${CATEGORIES[l.cat]?.name || ''}` : ''}${l.chapter ? ` · chapitre ${l.chapter}` : ''} ${rar}</div>
    <div><b>${esc(l.title)}</b>${l.choice ? ` — <i>« ${esc(l.choice)} »</i>` : ''}</div>
    <div>${esc(l.text)}</div>
    ${l.lines?.length ? `<div class="ch-lines">${l.lines.map((x) => `<span class="pill ${/^[−-]/.test(x) ? 'bad' : ''}">${esc(x)}</span>`).join('')}</div>` : ''}</div></li>`;
}
const listOr = (items, empty) => (items.length ? `<ol class="chronicle">${items.join('')}</ol>` : `<p class="muted">${empty}</p>`);

function body(g) {
  const ro = g.royal;
  switch (tab) {
    case 'decisions':
      return listOr(ro.log.filter((l) => ['decision', 'chain', 'expired'].includes(l.kind)).map(entry), 'Aucune décision encore : le conseil royal vous sollicitera bientôt.');
    case 'consequences':
      return `${ro.waiting ? `<p class="hint-line">🔮 ${ro.waiting} conséquence${ro.waiting > 1 ? 's' : ''} de vos choix ${ro.waiting > 1 ? 'sont' : 'est'} encore en chemin… nul ne sait lesquelles.</p>` : ''}
        ${listOr(ro.log.filter((l) => ['consequence', 'reputation'].includes(l.kind)).map(entry), 'Les conséquences de vos choix surviennent parfois des jours plus tard.')}`;
    case 'chains':
      return `<div class="chains-grid">${ro.chains.map((c) => `<div class="chain-card st-${c.status}">
        <span class="chain-ico">${c.icon}</span><div><b>${esc(c.name)}</b>
        <small>${c.status === 'unknown' ? 'Histoire encore inconnue' : c.status === 'done' ? 'Histoire achevée ✔' : c.status === 'lost' ? 'Histoire interrompue (décision oubliée)' : `Chapitre ${c.chapter} / ${c.chapters} en cours`}</small>
        <div class="chain-dots">${Array.from({ length: c.chapters }, (_, k) => `<i class="${k < c.chapter ? 'on' : ''}"></i>`).join('')}</div></div></div>`).join('')}</div>
        <h3 style="margin-top:1rem">Chapitres vécus</h3>${listOr(ro.log.filter((l) => l.kind === 'chain').map(entry), 'Aucun chapitre vécu pour l’instant.')}`;
    case 'heroes': {
      const all = [g.hero, ...(g.heroRoster || [])].filter(Boolean);
      return `<div class="heroes-met">${all.map((h, k) => `<div class="hero-met ${h.special ? 'special' : ''}"><span class="hm-ico">${HERO_CLASSES[h.cls]?.icon || '🦸'}</span><div><b>${esc(h.name)}</b><small>${HERO_CLASSES[h.cls]?.name || ''} · niveau ${h.level}${k === 0 ? ' · héros actif' : ''}</small>${h.special ? '<span class="pill gold">★ rencontré au fil de l’histoire</span>' : ''}</div></div>`).join('')}</div>
        <h3 style="margin-top:1rem">Rencontres marquantes</h3>${listOr(ro.log.filter((l) => (l.lines || []).some((x) => x.startsWith('héros spécial'))).map(entry), 'Les héros spéciaux se rencontrent lors des événements, des boss et des histoires en chapitres.')}`;
    }
    case 'bosses': {
      const regs = g.exploration?.regions || [];
      return `<p>Créatures terrassées au total : <b>${fmt(g.stats.bossesKilled || 0)}</b> · boss voyageurs : <b>${fmt(g.stats.dailyBossesKilled || 0)}</b></p>
        <div class="regions-grid">${regs.map((r) => { const b = REGION_BOSSES[r.id]; return `<div class="region-card ${r.bossKills ? 'done' : 'unseen'}" style="--rc:${REGIONS[r.id].color}">
          <div class="region-top">${creatureSVG(b.portrait, 40)}<div><b>${r.bossKills || r.seen ? esc(b.name) : '???'}</b><small>${REGIONS[r.id].name} · niv. ${b.level}</small></div>${r.bossKills ? `<span class="pill gold">×${r.bossKills}</span>` : ''}</div></div>`; }).join('')}</div>
        <h3 style="margin-top:1rem">Faits d’armes</h3>${listOr((g.chronicle || []).filter((c) => /terrass|vaincu|tombé|soumis/i.test(c.text)).map((c) => `<li><span class="ch-icon">${c.icon}</span><div><div class="ch-date">${date(c.at)}</div><div>${esc(c.text)}</div></div></li>`), 'Aucun boss vaincu pour l’instant.')}`;
    }
    case 'regions': {
      const regs = g.exploration?.regions || [];
      return `<div class="regions-grid">${regs.map((r) => `<div class="region-card ${r.done ? 'done' : ''} ${r.seen ? '' : 'unseen'}" style="--rc:${REGIONS[r.id].color}">
        <div class="region-top"><span class="region-ico">${REGIONS[r.id].icon}</span><div><b>${r.seen ? REGIONS[r.id].name : 'Région inconnue'}</b><small>${r.pct} % explorés</small></div>${r.done ? '<span class="pill gold">🏅 Conquise</span>' : ''}</div></div>`).join('')}</div>
        <p style="margin-top:.8rem"><button class="btn btn-gold" data-action="go" data-view="exploration">🧭 Journal d’exploration complet</button></p>`;
    }
    case 'treasury':
      return `<h3>🏛️ Bâtiments spéciaux (${ro.buildings.length} / ${Object.keys(SPECIAL_BUILDINGS).length})</h3>
        <div class="treasury">${Object.entries(SPECIAL_BUILDINGS).map(([id, b]) => (ro.buildings.includes(id)
    ? `<div class="tr-item on"><span>${b.icon}</span><b>${b.name}</b><small>${b.desc}</small></div>`
    : '<div class="tr-item"><span>❔</span><b>Merveille inconnue</b><small>Naît d’une décision royale…</small></div>')).join('')}</div>
        <h3>🛡️ Emblèmes (${ro.emblems.length} / ${Object.keys(EMBLEMS).length})</h3>
        <div class="treasury">${Object.entries(EMBLEMS).map(([id, e]) => (ro.emblems.includes(id)
    ? `<button class="tr-item on ${ro.emblem === id ? 'worn' : ''}" data-action="emblem" data-id="${id}"><span>${e.icon}</span><b>${e.name}</b><small>${ro.emblem === id ? 'Arboré ✔' : 'Arborer'}</small></button>`
    : '<div class="tr-item"><span>❔</span><b>Emblème inconnu</b></div>')).join('')}</div>
        <h3>🎨 Bannières (${ro.cosmetics.length} / ${Object.keys(COSMETICS).length})</h3>
        <div class="treasury">${Object.entries(COSMETICS).map(([id, c]) => (ro.cosmetics.includes(id)
    ? `<button class="tr-item on ${ro.banner === id ? 'worn' : ''}" data-action="banner" data-id="${id}" style="--bc:${c.color}"><span class="banner-swatch"></span><b>${c.name}</b><small>${ro.banner === id ? 'Hissée ✔' : 'Hisser'}</small></button>`
    : '<div class="tr-item"><span>❔</span><b>Bannière inconnue</b></div>')).join('')}</div>
        <h3>👑 Titres honorifiques</h3><div class="titles">${(g.titles || []).length ? g.titles.map((t) => `<span class="pill gold">${esc(t)}</span>`).join(' ') : '<span class="muted">Aucun titre pour l’instant.</span>'}</div>`;
    case 'feats': {
      const got = new Set(g.feats || []);
      return `<div class="feats">${FEATS.map((f) => (got.has(f.id)
        ? `<div class="feat on"><span>${f.icon}</span><div><b>${f.title}</b><br><small>${f.desc}</small></div></div>`
        : '<div class="feat"><span>❔</span><div><b>Haut fait secret</b><br><small>Continuez à jouer pour le découvrir…</small></div></div>')).join('')}</div>`;
    }
    default: { // Récit : annales mêlées aux décisions marquantes
      const items = [
        ...(g.chronicle || []).map((c) => ({ at: c.at, html: `<li><span class="ch-icon">${c.icon}</span><div><div class="ch-date">${date(c.at)}</div><div>${esc(c.text)}</div></div></li>` })),
        ...ro.log.filter((l) => l.kind !== 'expired' && (l.rarity !== 'common' || l.kind === 'consequence' || l.kind === 'chain')).map((l) => ({ at: l.at, html: entry(l) })),
      ].sort((a, b) => b.at - a.at).slice(0, 120).map((x) => x.html);
      return listOr(items, 'L’histoire de votre royaume commence à peine.');
    }
  }
}

export function render(g) {
  const ro = g.royal;
  if (!ro) return '<p class="muted">Chargement…</p>';
  return `<div class="section-head"><div><h2>📖 Chronique de « ${esc(g.name)} »</h2><p>Chaque royaume vit sa propre histoire : vos décisions, leurs conséquences, vos héros, vos victoires.</p></div>
      ${ro.pending.length ? `<div class="row"><button class="btn btn-gold" data-action="decree">📜 ${ro.pending.length} décision${ro.pending.length > 1 ? 's' : ''} en attente</button></div>` : ''}</div>
    <section class="panel">${repGauge(ro)}
      <div class="chron-stats"><span>⚖️ <b>${fmt(g.stats.royalDecisions || 0)}</b> décisions</span><span>🔮 <b>${fmt(g.stats.royalConsequences || 0)}</b> conséquences</span><span>📖 <b>${fmt(g.stats.chainsCompleted || 0)}</b> histoires achevées</span><span>🏛️ <b>${ro.buildings.length}</b> merveilles</span>
      ${ro.pending.length ? '' : `<span class="muted">⏳ prochaine affaire dans ~${Math.max(1, Math.round(ro.nextIn / 60))} min</span>`}</div></section>
    <nav class="chron-tabs">${TABS.map(([id, label]) => `<button class="chron-tab ${tab === id ? 'on' : ''}" data-action="tab" data-tab="${id}">${label}</button>`).join('')}</nav>
    <section class="panel">${body(g)}</section>`;
}

const rerender = (ctx) => { const v = document.getElementById('view'); if (v) v.innerHTML = render(ctx.game()); };
export const actions = {
  tab: (el, ctx) => { tab = el.dataset.tab; rerender(ctx); },
  decree: (el, ctx) => openDecree(ctx),
  go: (el, ctx) => ctx.go(el.dataset.view),
  emblem: async (el, ctx) => { const g = ctx.game(); await ctx.act('/game/royal/emblem', { id: g.royal.emblem === el.dataset.id ? null : el.dataset.id }); rerender(ctx); },
  banner: async (el, ctx) => { const g = ctx.game(); await ctx.act('/game/royal/banner', { id: g.royal.banner === el.dataset.id ? null : el.dataset.id }); rerender(ctx); },
};
