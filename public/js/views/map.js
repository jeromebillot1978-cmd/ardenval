/**
 * Vue « Carte » : grille 15 × 15 avec brouillard de guerre, panneau de case,
 * exploration, collecte, expéditions militaires, villages et ruines.
 */
import { TILE_TYPES, RESOURCE_INFO, UNITS, UNIT_ORDER, ENEMY_UNITS } from '/shared/gameData.js';
import { exploreCost, enemyPower, villageArmy, unitStats, stackPower, distanceFromCastle, formatDuration } from '/shared/rules.js';
import { fmt, costHTML, need, openModal, closeModal, esc } from '../ui.js';
import { battleHTML } from './reports.js';

let sel = null; // case sélectionnée { x, y }

const FLAVOR = {
  plains: 'Des prairies ondulantes où paissent quelques chevaux sauvages.',
  forest: 'Une forêt dense de chênes et de pins. Les bûcherons y rêvent de fortune.',
  hills: 'Des collines rocailleuses, balayées par le vent.',
  mountain: 'Des pics infranchissables, couronnés de neige.',
  lake: 'Un lac aux eaux sombres et paisibles.',
};

/** Armée ennemie lisible. */
function enemyList(army) {
  return Object.entries(army).map(([u, n]) => `<span class="pill">${ENEMY_UNITS[u].icon} ${n} ${ENEMY_UNITS[u].name}</span>`).join(' ');
}

/** Puissance d'une sélection de troupes du joueur. */
function sentPower(sent, g) {
  let p = 0;
  for (const [u, n] of Object.entries(sent)) if (n > 0) p += stackPower(unitStats(u, g.unitLevels[u]), n);
  return Math.round(p);
}

function tileHTML(t, i, g) {
  const x = i % g.map.size, y = Math.floor(i / g.map.size);
  const isSel = sel && sel.x === x && sel.y === y;
  if (t.hidden) {
    return `<button class="tile fog ${t.frontier ? 'frontier' : ''} ${isSel ? 'sel' : ''}" data-action="tile" data-x="${x}" data-y="${y}" aria-label="Case inconnue ${x + 1},${y + 1}"></button>`;
  }
  const info = TILE_TYPES[t.t];
  let icon = info.icon;
  if (t.t === 'resource') icon = RESOURCE_INFO[t.res].icon;
  if (t.t === 'camp' && t.done) icon = '🔥';
  if (t.t === 'village' && t.done) icon = t.done === 'allied' ? '🤝' : '🏳️';
  const lvl = (t.t === 'camp' && !t.done) || (t.t === 'village' && !t.done) ? `<span class="tl">${t.lvl}</span>` : '';
  const ready = t.t === 'resource' && t.ready ? 'ready' : '';
  return `<button class="tile ${t.done ? 'done' : ''} ${ready} ${isSel ? 'sel' : ''}" style="--tc:${info.color}" data-action="tile" data-x="${x}" data-y="${y}" aria-label="${info.name} ${x + 1},${y + 1}">${icon}${lvl}</button>`;
}

/** Panneau d'information et d'action de la case sélectionnée. */
function panelHTML(g, res) {
  if (!sel) {
    return `<h3>🧭 Exploration</h3>
      <p class="muted">Touchez une case. Les cases marquées <b>?</b> sont à la portée de vos éclaireurs.</p>
      <dl class="kv"><dt>Cases explorées</dt><dd>${g.map.tiles.filter((t) => !t.hidden).length} / ${g.map.tiles.length}</dd>
      <dt>Camps détruits</dt><dd>${g.stats.campsDestroyed || 0}</dd><dt>Villages ralliés</dt><dd>${g.stats.villages || 0}</dd></dl>`;
  }
  const { x, y } = sel;
  const t = g.map.tiles[y * g.map.size + x];
  const coord = `<span class="muted">(${x + 1}, ${y + 1}) · distance ${distanceFromCastle(x, y)}</span>`;

  if (t.hidden) {
    if (!t.frontier) return `<h3>🌫️ Terres inconnues</h3>${coord}<p class="muted">Trop loin : explorez d’abord les cases voisines.</p>`;
    const cost = exploreCost(x, y);
    return `<h3>🌫️ Terres inconnues</h3>${coord}
      <p class="muted">Envoyez des éclaireurs découvrir ce qui se cache dans la brume.</p>
      ${costHTML(cost, res)}
      <button class="btn btn-gold" data-action="explore" ${need(cost)}>🧭 Explorer</button>`;
  }

  const info = TILE_TYPES[t.t];
  const head = `<h3>${info.icon} ${info.name}${t.lvl ? ` — niveau ${t.lvl}` : ''}</h3>${coord}`;

  switch (t.t) {
    case 'castle':
      return `${head}<p class="muted">Le cœur de ${esc(g.name)}. Vos éclaireurs partent d’ici.</p>`;
    case 'resource': {
      const r = RESOURCE_INFO[t.res];
      return `${head}<p>Gisement de <b>${r.name.toLowerCase()}</b> : ${r.icon} <b>${fmt(t.amt)}</b> par collecte.</p>
        ${t.ready
    ? '<button class="btn btn-gold" data-action="collect">Collecter</button>'
    : `<p class="muted">Régénération : <b data-countdown="${g.serverTime + t.readyIn * 1000}">${formatDuration(t.readyIn)}</b></p>`}`;
    }
    case 'camp': {
      if (t.done) return `${head}<p class="ok">🔥 Camp détruit. Ces terres sont pacifiées.</p>`;
      const ep = enemyPower(t.army);
      return `${head}<p class="muted">Des brigands rançonnent la région. Détruisez leur camp pour un riche butin.</p>
        <p>${enemyList(t.army)}</p>
        <dl class="kv"><dt>Puissance ennemie</dt><dd class="bad">${fmt(ep)}</dd><dt>Votre puissance</dt><dd>${fmt(g.armyPower)}</dd></dl>
        <button class="btn btn-danger" data-action="attack-modal" data-mode="attack">⚔️ Attaquer</button>`;
    }
    case 'village': {
      if (t.done) return `${head}<p class="ok">${t.done === 'allied' ? '🤝 Village allié : il vous verse un tribut en or.' : '🏳️ Village annexé : il renforce votre production.'}</p>`;
      const allyCost = { gold: 150 * t.lvl, food: 100 * t.lvl };
      const army = villageArmy(t.lvl);
      return `${head}<p class="muted">Un village libre. Ralliez-le par la diplomatie ou soumettez-le par les armes.</p>
        <div class="panel stack" style="padding:.7rem">
          <b>🤝 Alliance</b><span class="muted" style="font-size:.88rem">+${6 * t.lvl} % d’or et +${5 * t.lvl} population max.</span>
          ${costHTML(allyCost, res)}
          <button class="btn btn-primary btn-sm" data-action="ally" ${need(allyCost)}>Proposer une alliance</button>
        </div>
        <div class="panel stack" style="padding:.7rem;margin-top:.6rem">
          <b>🏳️ Annexion</b><span class="muted" style="font-size:.88rem">+${4 * t.lvl} % de production (bois, pierre, nourriture) et butin.</span>
          <p style="margin:0">${enemyList(army)} · puissance <b class="bad">${fmt(enemyPower(army))}</b></p>
          <button class="btn btn-danger btn-sm" data-action="attack-modal" data-mode="annex">Attaquer le village</button>
        </div>`;
    }
    case 'ruins': {
      if (t.done) return `${head}<p class="muted">Ces ruines ont déjà été fouillées.</p>`;
      const cost = { food: 30 * t.lvl, gold: 10 * t.lvl };
      return `${head}<p class="muted">Des vestiges d’un ancien royaume. Trésor… ou spectres ? Votre armée servira d’escorte en cas d’embuscade.</p>
        ${costHTML(cost, res)}
        <button class="btn btn-gold" data-action="search" ${need(cost)}>🔦 Fouiller</button>`;
    }
    default:
      return `${head}<p class="muted">${FLAVOR[t.t] || ''}</p>`;
  }
}

export function render(g, res) {
  return `
    <div class="section-head"><div><h2>🗺️ Terres d’Ardenval</h2><p>Explorez, récoltez, combattez et étendez votre influence.</p></div></div>
    <div class="map-wrap">
      <div>
        <div class="map" id="map" style="grid-template-columns:repeat(${g.map.size},1fr)">${g.map.tiles.map((t, i) => tileHTML(t, i, g)).join('')}</div>
        <div class="legend">
          ${['forest', 'hills', 'plains', 'mountain', 'lake'].map((k) => `<span><i style="background:${TILE_TYPES[k].color}"></i>${TILE_TYPES[k].name}</span>`).join('')}
          <span>🏘️ Village</span><span>🏚️ Ruines</span><span>⛺ Camp</span><span>💎 Gisement</span>
        </div>
      </div>
      <aside class="panel stack tile-panel" id="tile-panel">${panelHTML(g, res)}</aside>
    </div>`;
}

/** Fenêtre de composition de l'armée avant une attaque. */
function attackModal(mode, ctx) {
  const g = ctx.game();
  const t = g.map.tiles[sel.y * g.map.size + sel.x];
  const enemy = mode === 'annex' ? villageArmy(t.lvl) : t.army;
  const ep = enemyPower(enemy);
  const owned = UNIT_ORDER.filter((u) => g.army[u] > 0);
  if (!owned.length) {
    openModal(`<h2>Aucune troupe</h2><p>Recrutez des soldats dans l’onglet Armée avant de partir en expédition.</p>
      <button class="btn btn-primary" data-go="army">Aller à l’Armée</button>`, (root) => {
      root.querySelector('[data-go]').addEventListener('click', () => { closeModal(); ctx.go('army'); });
    });
    return;
  }
  const { x, y } = sel;
  openModal(`
    <h2>${mode === 'annex' ? '🏳️ Annexer le village' : '⚔️ Attaquer le camp'}</h2>
    <p class="muted">Choisissez les troupes envoyées. Les survivants rentrent aussitôt.</p>
    <div class="stack">${owned.map((u) => `
      <label class="row" style="justify-content:space-between">
        <span>${UNITS[u].icon} ${UNITS[u].name} <span class="muted">(${g.army[u]})</span></span>
        <input type="number" min="0" max="${g.army[u]}" value="${g.army[u]}" data-send="${u}" style="width:100px" />
      </label>`).join('')}</div>
    <div class="power-compare">
      <div><div class="muted">Vos troupes</div><div class="big ok" id="pw-me">0</div></div>
      <div class="big">⚔️</div>
      <div><div class="muted">Ennemis</div><div class="big bad">${fmt(ep)}</div></div>
    </div>
    <p id="pw-verdict" style="text-align:center;font-weight:700"></p>
    <div class="row" style="justify-content:flex-end">
      <button class="btn btn-ghost" id="atk-cancel">Annuler</button>
      <button class="btn btn-danger" id="atk-go">Lancer l’assaut</button>
    </div>`, (root) => {
    const inputs = [...root.querySelectorAll('[data-send]')];
    const read = () => Object.fromEntries(inputs.map((i) => [i.dataset.send, Math.max(0, Math.min(Number(i.max), Math.floor(Number(i.value) || 0)))]));
    const refresh = () => {
      const p = sentPower(read(), g);
      root.querySelector('#pw-me').textContent = fmt(p);
      const ratio = p / Math.max(1, ep);
      const v = root.querySelector('#pw-verdict');
      v.textContent = ratio >= 1.6 ? '✅ Victoire très probable' : ratio >= 1.1 ? '🟡 Avantage léger — pertes à prévoir' : ratio >= 0.8 ? '🟠 Combat incertain' : '🔴 Assaut très risqué';
      v.className = ratio >= 1.1 ? 'ok' : ratio >= 0.8 ? 'gold' : 'bad';
    };
    inputs.forEach((i) => i.addEventListener('input', refresh));
    refresh();
    root.querySelector('#atk-cancel').addEventListener('click', closeModal);
    root.querySelector('#atk-go').addEventListener('click', async () => {
      const army = read();
      closeModal();
      const out = await ctx.act('/game/map-action', { x, y, action: mode, army });
      if (out?.result?.battle) showBattle(out.result.battle, ctx);
    });
  });
}

/** Affiche le résultat d'une bataille dans la modale. */
export function showBattle(battle, ctx) {
  openModal(`${battleHTML(battle, 'attacker')}
    <div class="row" style="justify-content:flex-end;margin-top:1rem">
      <button class="btn" data-go="reports">Voir les rapports</button>
      <button class="btn btn-primary" data-close>Continuer</button>
    </div>`, (root) => {
    root.querySelector('[data-close]').addEventListener('click', closeModal);
    root.querySelector('[data-go]').addEventListener('click', () => { closeModal(); ctx.go('reports'); });
  });
}

export const actions = {
  tile: (el, ctx) => { sel = { x: Number(el.dataset.x), y: Number(el.dataset.y) }; ctx.rerender(); },
  explore: (el, ctx) => ctx.act('/game/explore', sel),
  collect: (el, ctx) => ctx.act('/game/map-action', { ...sel, action: 'collect' }, null, true),
  ally: (el, ctx) => ctx.act('/game/map-action', { ...sel, action: 'ally' }),
  search: async (el, ctx) => {
    const out = await ctx.act('/game/map-action', { ...sel, action: 'search' }, null, true);
    if (out?.result?.battle) showBattle(out.result.battle, ctx);
  },
  'attack-modal': (el, ctx) => attackModal(el.dataset.mode, ctx),
};
