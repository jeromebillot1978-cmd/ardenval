/**
 * Fenêtre de choix des troupes, commune à toutes les attaques (carte, bandes
 * errantes, territoires, titan, joueurs, citadelle).
 */
import { UNITS, UNIT_ORDER } from '/shared/gameData.js';
import { unitStats, stackPower, formatDuration } from '/shared/rules.js';
import { esc, fmt, openModal, closeModal } from './ui.js';

export function sentPower(g, sent, withHero) {
  let p = 0;
  for (const [u, n] of Object.entries(sent)) if (n > 0) p += stackPower(unitStats(u, g.unitLevels[u] || 0, g.bonuses), n);
  p *= 1 + (g.hero.aura || 0);
  if (withHero) p += stackPower(g.hero.stats, 1);
  return Math.round(p);
}

/**
 * @param opts { title, subtitle, enemyPow, enemyLabel, goLabel, siege: wallLevel|null, onGo(payload) }
 */
export function armyPicker(ctx, opts) {
  const g = ctx.game();
  const owned = UNIT_ORDER.filter((u) => (g.army[u] || 0) > 0);
  const heroOk = !g.hero.woundedFor;
  if (!owned.length && !heroOk) {
    openModal('<h2>Aucune troupe disponible</h2><p>Recrutez des soldats dans l’onglet Armée (votre héros est blessé).</p><button class="btn btn-primary" data-go="army">Aller à l’Armée</button>', (root) => {
      root.querySelector('[data-go]').addEventListener('click', () => { closeModal(); ctx.go('army'); });
    });
    return;
  }
  openModal(`
    <h2>${opts.title}</h2>
    <p class="muted">${opts.subtitle || 'Choisissez vos troupes. Les survivants rentrent aussitôt au château.'}</p>
    <div class="stack">
      <label class="row hero-line"><input type="checkbox" id="send-hero" ${heroOk ? 'checked' : 'disabled'} style="width:auto"/>
        <span>🦸 ${esc(g.hero.name)} <span class="muted">niv. ${g.hero.level}</span> ${heroOk ? `<span class="muted">(aura +${Math.round(g.hero.aura * 100)} % atk · ${g.hero.skills.map((k) => k.icon).join(' ')})</span>` : `<span class="bad">blessé ${formatDuration(g.hero.woundedFor)}</span>`}</span></label>
      ${owned.map((u) => `
      <label class="row" style="justify-content:space-between">
        <span>${UNITS[u].icon} ${UNITS[u].name} <span class="muted">(${fmt(g.army[u])})</span></span>
        <span class="row"><input type="number" min="0" max="${g.army[u]}" value="${g.army[u]}" data-send="${u}" style="width:100px"/>
        <button type="button" class="btn btn-sm" data-allnone="${u}">Tout/0</button></span>
      </label>`).join('')}
    </div>
    ${opts.siege ? `<p class="muted" style="font-size:.88rem">🏰 Rempart ennemi niveau ${opts.siege} : <b id="pw-breach"></b>. Envoyez des 🪨 catapultes (et des 🧙 mages) pour ouvrir une brèche.</p>` : ''}
    <div class="power-compare">
      <div><div class="muted">Vos troupes</div><div class="big ok" id="pw-me">0</div></div>
      <div class="big">⚔️</div>
      <div><div class="muted">${opts.enemyLabel || 'Ennemis'}</div><div class="big bad">${opts.enemyPow ? fmt(opts.enemyPow) : '?'}</div></div>
    </div>
    <p id="pw-verdict" style="text-align:center;font-weight:700"></p>
    <div class="row" style="justify-content:flex-end">
      <button class="btn btn-ghost" id="atk-cancel">Annuler</button>
      <button class="btn btn-danger" id="atk-go">${opts.goLabel || 'Lancer l’assaut'}</button>
    </div>`, (root) => {
    const inputs = [...root.querySelectorAll('[data-send]')];
    const heroBox = root.querySelector('#send-hero');
    const read = () => Object.fromEntries(inputs.map((el) => [el.dataset.send, Math.max(0, Math.min(Number(el.max), Math.floor(Number(el.value) || 0)))]));
    const refreshPw = () => {
      const sent = read();
      const pw = sentPower(g, sent, heroBox.checked);
      root.querySelector('#pw-me').textContent = fmt(pw);
      const v = root.querySelector('#pw-verdict');
      if (opts.siege) {
        const pts = ((sent.catapult || 0) + (sent.mage || 0) * 0.15) * (1 + (g.bonuses.siege || 0));
        const breach = Math.min(1, pts / (opts.siege * 1.5 + 2));
        root.querySelector('#pw-breach').textContent = `brèche estimée ${Math.round(breach * 100)} %`;
      }
      if (!opts.enemyPow) { v.textContent = ''; return; }
      const r = pw / Math.max(1, opts.enemyPow);
      v.textContent = r >= 1.8 ? '✅ Victoire très probable' : r >= 1.2 ? '🟢 Avantage — quelques pertes' : r >= 0.9 ? '🟠 Combat incertain' : '🔴 Assaut très risqué';
      v.className = r >= 1.2 ? 'ok' : r >= 0.9 ? 'gold' : 'bad';
    };
    inputs.forEach((el) => el.addEventListener('input', refreshPw));
    heroBox.addEventListener('change', refreshPw);
    root.querySelectorAll('[data-allnone]').forEach((b) => b.addEventListener('click', () => {
      const el = root.querySelector(`[data-send="${b.dataset.allnone}"]`);
      el.value = Number(el.value) > 0 ? 0 : el.max;
      refreshPw();
    }));
    refreshPw();
    root.querySelector('#atk-cancel').addEventListener('click', closeModal);
    root.querySelector('#atk-go').addEventListener('click', () => {
      const payload = { army: read(), hero: heroBox.checked };
      closeModal();
      opts.onGo(payload);
    });
  });
}
