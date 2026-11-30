/**
 * ============================================================================
 *  Mode action : fenêtre plein écran, clavier, commandes tactiles
 * ============================================================================
 *  Clavier (AZERTY et QWERTY) :
 *    ← → ou Q/D/A : se déplacer · Espace, ↑, Z ou W : sauter
 *    J ou X : frapper · K ou C : lancer une hache · Échap ou P : pause
 *  Mobile : croix directionnelle et boutons à l'écran (multi-touches).
 * ============================================================================
 */
import { platform } from '../platform/crazygames.js';
import { createGame } from './game.js';
import { audio } from './audio.js';

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', ArrowUp: 'jump', KeyZ: 'jump', KeyW: 'jump',
  KeyJ: 'attack', KeyX: 'attack', Enter: 'attack',
  KeyK: 'sub', KeyC: 'sub', ArrowDown: 'sub',
};

/**
 * Lance une partie.
 * @param run       session renvoyée par le serveur
 * @param onFinish  appelé avec le résultat { won, retreat, kills, gold, time, bossDamage }
 */
export function startActionRun(run, onFinish) {
  const root = document.createElement('div');
  root.className = 'action-overlay';
  // Contrôles tactiles selon le type d'appareil (SDK CrazyGames sur CrazyGames).
  if (platform.touchControls) root.classList.add('has-touch');
  root.innerHTML = `
    <div class="action-top">
      <b class="action-title">⚔️ ${escapeHtml(run.name)} <span>· niveau ${run.lvl}</span></b>
      <div class="action-buttons">
        <button class="icon-btn" data-a="pause" title="Pause (Échap)">⏸️</button>
        <button class="icon-btn" data-a="mute" title="Son">${audio.muted ? '🔇' : '🔊'}</button>
        <button class="btn btn-sm btn-danger" data-a="quit" title="Battre en retraite">🏳️<span class="quit-label"> Battre en retraite</span></button>
      </div>
    </div>
    <div class="action-stage"><canvas width="480" height="272" class="action-canvas"></canvas></div>
    <p class="rotate-hint">📱↻ Tournez votre téléphone à l’horizontale pour un écran plus grand</p>
    <p class="action-help">← → / Q D : bouger · Espace / Z / ↑ : sauter · J / X : frapper · K / C : hache (coûte 1 ♥) · Échap : pause</p>
    <div class="touch">
      <div class="pad"><button data-k="left" aria-label="Gauche">◀</button><button data-k="right" aria-label="Droite">▶</button></div>
      <div class="acts"><button data-k="sub" class="t-sub" aria-label="Hache">🪓</button><button data-k="attack" class="t-atk" aria-label="Frapper">⚔️</button><button data-k="jump" class="t-jump" aria-label="Sauter">⤒</button></div>
    </div>`;
  document.body.appendChild(root);
  document.body.classList.add('action-open');

  let finished = false;
  const game = createGame(root.querySelector('canvas'), run, (result) => {
    if (finished) return;
    finished = true;
    cleanup();
    onFinish(result);
  });

  const down = (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') { game.togglePause(); e.preventDefault(); return; }
    const k = KEYS[e.code];
    if (!k) return;
    e.preventDefault();
    if (!game.input[k]) game.input.pressed[k] = true;
    game.input[k] = true;
  };
  const up = (e) => { const k = KEYS[e.code]; if (k) { game.input[k] = false; e.preventDefault(); } };
  addEventListener('keydown', down);
  addEventListener('keyup', up);
  // Perte du focus (clic hors de la fenêtre CrazyGames) ou onglet caché : touches relâchées et pause.
  const pauseNow = () => { if (!game.isPaused?.()) game.togglePause(); };
  const blur = () => { for (const k of ['left', 'right', 'jump', 'attack', 'sub']) game.input[k] = false; pauseNow(); };
  const vis = () => { if (document.hidden) blur(); };
  addEventListener('blur', blur);
  document.addEventListener('visibilitychange', vis);
  // Le canvas prend le focus clavier dès l'ouverture (indispensable dans une iframe).
  const cvs = root.querySelector('canvas'); cvs.tabIndex = 0; setTimeout(() => { try { window.focus(); cvs.focus({ preventScroll: true }); } catch { /* ignoré */ } }, 50);

  // Commandes tactiles (plusieurs doigts à la fois)
  root.querySelectorAll('[data-k]').forEach((b) => {
    const k = b.dataset.k;
    const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* pointeur synthétique */ } if (!game.input[k]) game.input.pressed[k] = true; game.input[k] = true; b.classList.add('on'); };
    const off = (e) => { e.preventDefault(); game.input[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  root.querySelector('[data-a="pause"]').addEventListener('click', (e) => { e.currentTarget.textContent = game.togglePause() ? '▶️' : '⏸️'; });
  root.querySelector('[data-a="mute"]').addEventListener('click', (e) => { audio.muted = !audio.muted; e.currentTarget.textContent = audio.muted ? '🔇' : '🔊'; });
  root.querySelector('[data-a="quit"]').addEventListener('click', () => game.retreat());

  function cleanup() {
    game.stop();
    removeEventListener('keydown', down);
    removeEventListener('keyup', up);
    removeEventListener('blur', blur);
    document.removeEventListener('visibilitychange', vis);
    root.remove();
    document.body.classList.remove('action-open');
  }

  game.start();
  // Outil de test : accès au moteur avec ?debug dans l'adresse.
  if (location.search.includes('debug')) window.__actionGame = game;
  return game;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
