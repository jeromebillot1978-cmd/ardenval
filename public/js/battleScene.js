/**
 * ============================================================================
 *  Combat animé (avant chaque rapport de bataille)
 * ============================================================================
 *  Les deux armées se font face (portraits, effectifs, barres de vie).
 *  Chaque manche (Volée, Charge, Mêlée…) : barres qui baissent, chiffres de
 *  dégâts flottants, coups critiques avec secousse et gros chiffres,
 *  capacités spéciales annoncées, bruitages. Bannière finale de victoire ou
 *  de défaite. « Passer » toujours disponible. Durée : 2 à 5 secondes.
 * ============================================================================
 */
import { openModal } from './ui.js';
import { stackArt } from './art/index.js';
import { portraitSVG } from './portrait.js';
import { floatText, shake, burst } from './fx.js';
import { sfx } from './audio/sfx.js';
import { say } from './audio/ambient.js';
import { locale, numberFormat } from './i18n/index.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = { format: (n) => numberFormat().format(n) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sideHTML(side, units, initial, hero, who) {
  return `<div class="bs-side ${who}">
    <div class="bs-title">${who === 'me' ? '⚔️ Vos troupes' : '☠️ Ennemis'}</div>
    ${units.map((u) => {
    const art = u.id === 'hero' && hero ? `<span class="bs-hero">${portraitSVG(hero.appearance, hero.cls, 34)}</span>` : stackArt(u.id, 38, u.icon);
    return `<div class="bs-unit ${u.boss ? 'boss' : ''}" data-u="${esc(u.id)}">${art}
        <div class="bs-info"><div class="bs-name">${esc(u.name)} <b class="bs-count">${u.boss ? '' : `×${nf.format(initial[u.id] || 0)}`}</b></div>
        <div class="hpbar ${who === 'me' ? 'ally' : ''}"><b></b><i></i></div></div></div>`;
  }).join('')}</div>`;
}

/** Joue l'animation d'une bataille ; la promesse se résout à la fin (ou au clic sur « Passer »). */
export async function playBattleScene(battle, { hero } = {}) {
  const fights = battle.gauntlet ? battle.gauntlet : battle.rounds ? [battle] : [];
  if (!fights.length || !fights.some((f) => f.rounds?.length)) return;
  let skip = false;
  let root;
  await new Promise((r) => openModal('<div class="bs" id="bs"></div>', (el) => { root = el; r(); }));
  const stage = root.querySelector('#bs');
  stage.closest('.modal-card')?.classList.add('bs-card');

  for (const [fi, f] of fights.entries()) {
    if (skip) break;
    const A = f.attacker, D = f.defender;
    const left = { ...A.initial }, right = { ...D.initial };
    stage.innerHTML = `
      ${fights.length > 1 ? `<div class="bs-floor">Salle ${fi + 1} / ${fights.length}</div>` : ''}
      <div class="bs-round" id="bs-round">Les armées se font face…</div>
      <div class="bs-field">${sideHTML('A', A.units, A.initial, hero, 'me')}<div class="bs-vs">VS</div>${sideHTML('D', D.units, D.initial, hero, 'foe')}</div>
      <div class="bs-log" id="bs-log"></div>
      <div class="bs-actions"><button class="btn btn-ghost btn-sm" id="bs-skip">Passer ⏭</button></div>`;
    stage.querySelector('#bs-skip').addEventListener('click', () => { skip = true; });
    const setBar = (who, id, frac) => {
      const row = stage.querySelector(`.bs-side.${who} [data-u="${CSS.escape(id)}"]`);
      if (!row) return;
      const f2 = Math.max(0, Math.min(1, frac));
      row.querySelector('.hpbar i').style.transform = `scaleX(${f2})`;
      row.querySelector('.hpbar b').style.transform = `scaleX(${f2})`;
      row.classList.toggle('dead', f2 <= 0);
      return row;
    };
    const setCount = (who, id, n) => { const el = stage.querySelector(`.bs-side.${who} [data-u="${CSS.escape(id)}"] .bs-count`); if (el && el.textContent) el.textContent = `×${nf.format(Math.max(0, n))}`; };
    sfx('sword');
    if (fi === 0) say('attack');
    await sleep(skip ? 0 : 450);
    const totalA = Math.max(1, A.powerBefore), totalD = Math.max(1, D.powerBefore);
    const n = f.rounds.length;
    for (const [ri, r] of f.rounds.entries()) {
      if (skip) break;
      stage.querySelector('#bs-round').textContent = `Manche ${r.round} — ${r.phase}`;
      const center = (who) => {
        const box = stage.querySelector(`.bs-side.${who}`)?.getBoundingClientRect();
        return box ? [box.left + box.width / 2, box.top + box.height / 2] : [innerWidth / 2, innerHeight / 2];
      };
      // Dégâts infligés par chaque camp, affichés sur la cible
      const critA = r.attackerDamage > totalD * 0.3, critD = r.defenderDamage > totalA * 0.3;
      if (r.attackerDamage > 0) { const [x, y] = center('foe'); floatText(x, y, `−${nf.format(r.attackerDamage)}`, critA ? 'crit' : 'dmg'); if (critA) { burst(x, y, 'blood', 16); } }
      if (r.defenderDamage > 0) { const [x, y] = center('me'); setTimeout(() => floatText(x, y, `−${nf.format(r.defenderDamage)}`, critD ? 'crit foe' : 'dmg foe'), 140); }
      if (critA || critD) { shake(stage.closest('.modal-card'), 7); sfx('crit'); } else sfx('hit');
      for (const [id, k] of Object.entries(r.defenderLosses || {})) right[id] = (right[id] ?? 0) - k;
      for (const [id, k] of Object.entries(r.attackerLosses || {})) left[id] = (left[id] ?? 0) - k;
      for (const u of D.units) {
        const frac = u.boss ? 1 - (ri + 1) / n * (1 - (D.remaining[u.id] ? (u.hpLeft ?? 0) / u.hp : 0)) : (right[u.id] ?? 0) / Math.max(1, D.initial[u.id]);
        setBar('foe', u.id, frac); setCount('foe', u.id, right[u.id]);
      }
      for (const u of A.units) { setBar('me', u.id, (left[u.id] ?? 0) / Math.max(1, A.initial[u.id])); setCount('me', u.id, left[u.id]); }
      // Capacités spéciales (souffle, terreur, soin…)
      const special = (r.log || []).slice(0, 2);
      if (special.length) {
        const log = stage.querySelector('#bs-log');
        log.innerHTML = special.map((l) => `<div class="bs-line">${esc(l)}</div>`).join('');
        if (special.some((l) => /Souffle|Boule|Foudre|Soigne|Invoque/.test(l))) sfx('magic');
      }
      await sleep(Math.max(320, 1500 / Math.max(3, n)));
    }
    // Fin de l'affrontement : valeurs finales exactes
    for (const u of D.units) { setBar('foe', u.id, u.boss ? (D.remaining[u.id] ? (u.hpLeft ?? 0) / u.hp : 0) : D.remaining[u.id] / Math.max(1, D.initial[u.id])); setCount('foe', u.id, D.remaining[u.id]); }
    for (const u of A.units) { setBar('me', u.id, A.remaining[u.id] / Math.max(1, A.initial[u.id])); setCount('me', u.id, A.remaining[u.id]); }
    if (!skip && fi < fights.length - 1 && f.winner === 'attacker') await sleep(500);
  }
  // Bannière finale
  const win = (battle.winner || fights.at(-1).winner) === 'attacker';
  const banner = document.createElement('div');
  banner.className = `bs-banner ${win ? 'win' : 'lose'}`;
  banner.innerHTML = win ? '<span>🏆</span> VICTOIRE' : '<span>💀</span> DÉFAITE';
  stage.appendChild(banner);
  const br = banner.getBoundingClientRect();
  if (win) { burst(br.left + br.width / 2, br.top + br.height / 2, 'gold', 26); sfx('victory'); } else sfx('defeat');
  say(win ? 'victory' : 'defeat');
  await sleep(skip ? 500 : 1300);
}
