/**
 * Vue « Aventure » : accès direct au mode action (vue de côté).
 *  - Catacombes du château : toujours disponibles, au niveau du royaume.
 *  - Tous les lieux jouables déjà découverts sur la carte.
 */
import { adButton } from '../rewards.js';
import { POI_TYPES } from '/shared/gameData.js';
import { distanceFromCastle, formatDuration, mapCenter } from '/shared/rules.js';
import { esc } from '../ui.js';
import { playAction } from './map.js';

const PLAYABLE = { ruins: 'Ruines', dungeon: 'Donjon', enemy: 'Château ennemi', boss: 'Boss' };

function lvlClass(lvl, me) { return lvl > me + 4 ? 'bad' : lvl > me ? 'gold' : 'ok'; }

export function render(g) {
  const N = g.map.size;
  const wounded = g.hero.woundedFor;
  const places = g.map.pois
    .filter((p) => PLAYABLE[p.t] && !p.done && !p.known)
    .map((p) => ({ ...p, x: p.i % N, y: Math.floor(p.i / N) }))
    .sort((a, b) => a.lvl - b.lvl);
  const btn = (x, y, label = '🎮 Jouer') => (wounded
    ? `<button class="btn btn-sm" disabled>🩹 ${formatDuration(wounded)}</button>`
    : `<button class="btn btn-gold btn-sm" data-action="play" data-x="${x}" data-y="${y}">${label}</button>`);
  const c = mapCenter();

  return `
    <div class="section-head"><div><h2>🎮 Aventure</h2><p>Incarnez votre héros en vue de côté : courez, sautez, frappez et terrassez les monstres.</p></div></div>

    <section class="panel adventure-hero">
      <div class="adv-art">🕯️🏰🦇</div>
      <div style="flex:1">
        <h3>Catacombes du château</h3>
        <p class="muted" style="margin:.2rem 0 .6rem">Sous vos fondations grouillent squelettes, spectres et chauves-souris. Niveau adapté au vôtre (<b>niv. ${g.level}</b>). Rejouable à volonté, récompensé toutes les 10 minutes. Idéal pour apprendre les commandes.</p>
        ${wounded ? `<p class="bad">🩹 ${esc(g.hero.name)} est blessé : encore ${formatDuration(wounded)} de repos.</p>` : ''}
        ${btn(c, c, '🎮 Jouer maintenant')}
        ${adButton(g, 'key', 'Clé de donjon : récompense des catacombes immédiate')}
      </div>
    </section>

    <section class="panel" style="margin-top:1rem">
      <h3>🕹️ Commandes</h3>
      <div class="controls">
        <div><b>Ordinateur</b>
          <ul><li><kbd>←</kbd> <kbd>→</kbd> ou <kbd>Q</kbd> <kbd>D</kbd> : se déplacer</li>
          <li><kbd>Espace</kbd>, <kbd>Z</kbd> ou <kbd>↑</kbd> : sauter (maintenir pour sauter plus haut)</li>
          <li><kbd>J</kbd> ou <kbd>X</kbd> : frapper à l’épée</li>
          <li><kbd>K</kbd> ou <kbd>C</kbd> : lancer une hache (coûte 1 ♥)</li>
          <li><kbd>Échap</kbd> : pause</li></ul></div>
        <div><b>Téléphone</b> (tenez-le à l’horizontale)
          <ul><li>◀ ▶ en bas à gauche : se déplacer</li><li>⤒ : sauter · ⚔️ : frapper · 🪓 : hache</li><li>🏳️ : battre en retraite sans blessure</li></ul></div>
      </div>
      <p class="muted" style="margin:.4rem 0 0;font-size:.88rem">Brisez les chandelles : ♥ pour les haches, pièces d’or, viande pour vous soigner. Gare aux fosses à pics !</p>
    </section>

    <section class="panel" style="margin-top:1rem">
      <h3>🗺️ Lieux découverts jouables</h3>
      ${places.length ? `<div class="adv-list">${places.map((p) => `
        <div class="adv-item">
          <span class="adv-icon">${p.t === 'boss' ? p.boss.icon : POI_TYPES[p.t].icon}</span>
          <div style="flex:1;min-width:0"><b>${esc(p.name || p.boss?.name || PLAYABLE[p.t])}</b>
            <div class="muted" style="font-size:.85rem">${PLAYABLE[p.t]} · <span class="${lvlClass(p.lvl, g.level)}">niveau ${p.lvl}</span> · distance ${distanceFromCastle(p.x, p.y)}</div></div>
          ${btn(p.x, p.y)}
        </div>`).join('')}</div>`
    : '<p class="muted">Aucun pour l’instant. Explorez la carte (onglet 🗺️ Carte, cases « ? ») pour découvrir ruines, donjons, châteaux ennemis et repaires de boss : ils apparaîtront ici.</p>'}
      <p class="muted" style="font-size:.85rem;margin-bottom:0">Couleur du niveau : <span class="ok">vert</span> à votre portée · <span class="gold">orange</span> risqué · <span class="bad">rouge</span> très dangereux.</p>
    </section>`;
}

export const actions = {
  play: (el, ctx) => playAction(ctx, Number(el.dataset.x), Number(el.dataset.y)),
};
