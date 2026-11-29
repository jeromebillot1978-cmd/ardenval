/**
 * ============================================================================
 *  ARDENVAL — Point d'entrée du navigateur
 * ============================================================================
 *  - Connexion / compte invité / chargement automatique de la partie
 *  - Rendu des vues et délégation des clics (data-action)
 *  - Barre de ressources animée (interpolation locale, 4 fois par seconde)
 *  - Minuteur global : comptes à rebours, barres de chantier, coûts payables
 *  - Suivi en direct par interrogation régulière (/api/poll, compatible Vercel)
 * ============================================================================
 */
import { RESOURCES, RESOURCE_INFO, ENEMIES } from '/shared/gameData.js';
import { formatDuration, canAfford } from '/shared/rules.js';
import { auth, get, post } from './api.js';
import { store } from './store.js';
import { esc, fmt, short, rate, toast, openModal, closeModal, confirmBox } from './ui.js';
import { startTutorial } from './tutorial.js';
import { sound, say } from './audio/ambient.js';
import { isoEnv } from './iso/kingdom.js';
import * as kingdom from './views/kingdom.js';
import * as adventure from './views/adventure.js';
import * as army from './views/army.js';
import * as map from './views/map.js';
import * as quests from './views/quests.js';
import * as market from './views/market.js';
import * as reports from './views/reports.js';
import * as achievements from './views/achievements.js';
import * as ranking from './views/ranking.js';
import * as hero from './views/hero.js';
import * as research from './views/research.js';
import * as world from './views/world.js';
import * as alliance from './views/alliance.js';
import * as chat from './views/chat.js';
import * as chronicle from './views/chronicle.js';

const VIEWS = { kingdom, adventure, hero, army, research, map, world, alliance, chat, quests, market, reports, achievements, chronicle, ranking };
/** Vues qui ne se redessinent pas à chaque synchronisation (données chargées à part). */
const STATIC_VIEWS = new Set(['reports', 'ranking', 'chat', 'alliance', 'world']);

const $ = (s) => document.querySelector(s);
let busy = false;
let lastRefresh = 0;
let timers = [];

/* ========================================================================== */
/*  Contexte transmis aux vues                                                */
/* ========================================================================== */
const ctx = {
  game: () => store.game,
  res: () => store.liveResources(),
  rerender: () => renderView(),
  tick: () => tickTimers(false),
  /** Suspend le suivi en direct pendant un niveau d'action (fluidité). */
  pausePolling: (v) => { pollPaused = v; },
  /** Petite fenêtre de saisie (renommer…). */
  prompt(title, value, onOk) {
    openModal(`<h2>${esc(title)}</h2><form id="pr-form" class="stack"><input id="pr-in" maxlength="40" value="${esc(value)}"/>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" id="pr-no">Annuler</button><button class="btn btn-primary">Valider</button></div></form>`, (root) => {
      const input = root.querySelector('#pr-in');
      input.focus(); input.select();
      root.querySelector('#pr-no').addEventListener('click', closeModal);
      root.querySelector('#pr-form').addEventListener('submit', (e) => { e.preventDefault(); const v = input.value.trim(); closeModal(); if (v) onOk(v); });
    });
  },
  go: (v) => navigate(v),
  toast,
  val: (id) => document.getElementById(id)?.value,
  intOf: (id) => Math.max(1, Math.floor(Number(document.getElementById(id)?.value) || 1)),
  /**
   * Envoie une action au serveur, met à jour l'état, affiche le résultat.
   * @param successMsg  message de succès optionnel
   * @param showMessage affiche result.message renvoyé par le serveur
   */
  async act(path, body = {}, successMsg = null, showMessage = false) {
    if (busy) return null;
    busy = true;
    try {
      const out = await post(path, body);
      store.setGame(out.state);
      if (successMsg) toast('success', successMsg);
      if (path === '/game/recruit') say('recruit');
      if (out.result?.battle) sound.battle(out.result.battle.winner === 'attacker');
      if (showMessage && out.result?.message) toast('success', 'Carte', out.result.message);
      if (out.result?.battle) reports.invalidate();
      setTimeout(() => poll(), 150); // affiche tout de suite les notifications liées à l'action
      return out;
    } catch (e) {
      toast('error', 'Action impossible', e.message);
      return null;
    } finally {
      busy = false;
    }
  },
};

/* ========================================================================== */
/*  Authentification                                                          */
/* ========================================================================== */
let authMode = 'login';

function showAuth() {
  stopGame();
  $('#game-screen').hidden = true;
  $('#auth-screen').hidden = false;
  hideLoader();
}

function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll('.auth-tab').forEach((t) => t.classList.toggle('active', t.dataset.mode === mode));
  document.querySelector('.register-only').hidden = mode !== 'register';
  $('#auth-submit').textContent = mode === 'login' ? 'Se connecter' : 'Fonder mon royaume';
  $('#auth-form [name=password]').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('#auth-error').textContent = '';
}

function bindAuth() {
  document.querySelectorAll('.auth-tab').forEach((t) => t.addEventListener('click', () => setAuthMode(t.dataset.mode)));
  $('#btn-guest').addEventListener('click', async () => {
    try {
      const out = await post('/auth/guest');
      auth.token = out.token;
      await enterGame(out.player);
    } catch (e) { console.error(e); $('#auth-error').textContent = e.message; }
  });
  $('#auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = Object.fromEntries(f.entries());
    try {
      auth.token = null; // nouveau compte indépendant d'un éventuel invité
      const out = await post(authMode === 'login' ? '/auth/login' : '/auth/register', body);
      auth.token = out.token;
      await enterGame(out.player);
    } catch (err) { $('#auth-error').textContent = err.message; }
  });
}

/* ========================================================================== */
/*  Démarrage de la partie                                                    */
/* ========================================================================== */
async function enterGame(player) {
  store.player = player;
  const { state } = await get('/game/state');
  store.setGame(state);
  $('#auth-screen').hidden = true;
  $('#game-screen').hidden = false;
  buildResbar();
  renderChrome();
  navigate(store.view, true);
  await poll(true); // mémorise la dernière notification sans la rejouer
  timers.push(setInterval(updateResbar, 250));
  timers.push(setInterval(tickTimers, 1000));
  // Suivi en direct : toutes les 6 s quand l'onglet est visible.
  timers.push(setInterval(() => { if (!document.hidden) poll(); }, 6000));
  hideLoader();
  if (!state.tutorialDone) setTimeout(runTutorial, 400);
}

function stopGame() {
  timers.forEach(clearInterval);
  timers = [];
}

/** Récupère l'état complet depuis le serveur. */
function refresh() {
  return poll();
}

function hideLoader() {
  const l = $('#loader');
  if (!l) return;
  l.classList.add('hide');
  setTimeout(() => l.remove(), 500);
}

/* ========================================================================== */
/*  Rendu                                                                     */
/* ========================================================================== */
store.subscribe(() => {
  if ($('#game-screen').hidden) return;
  renderChrome();
  if (STATIC_VIEWS.has(store.view)) return;
  // Les vues qui savent se mettre à jour elles-mêmes (carte) évitent un rendu complet.
  const v = VIEWS[store.view];
  if (v.refresh && v.refresh($('#view'), store.game, store.liveResources(), ctx)) return;
  renderView();
});

/** En-tête, bandeaux, pastille de quête. */
function renderChrome() {
  const g = store.game;
  $('#kingdom-name').textContent = g.name;
  $('#player-name').textContent = store.player?.username || '';
  $('#score').textContent = fmt(g.score);
  $('#lvl').textContent = g.level;
  $('#xpbar').style.width = g.xpNext ? `${Math.min(100, (g.xp / g.xpNext) * 100)}%` : '100%';
  $('#xptext').textContent = g.xpNext ? `${fmt(g.xp)} / ${fmt(g.xpNext)} XP` : 'Niveau maximal';
  const qs = g.quests;
  const questReady = (qs.main && qs.main.done) || qs.daily.some((d) => d.done && !d.claimed) || qs.side.some((d) => d.done && !d.claimed);
  $('#quest-dot').hidden = !questReady;
  renderBanners(g);
  updateResbar();
}

function renderBanners(g) {
  let html = '';
  if (g.buffs.length) {
    html += `<div class="buffs">${g.buffs.map((b) => {
      const good = Object.values(b.mods).every((v) => v > 0);
      return `<span class="buff ${good ? 'good' : 'bad'}" title="${esc(b.title)}">${b.icon} ${esc(b.title)} · <b data-countdown="${g.serverTime + b.remaining * 1000}">${formatDuration(b.remaining)}</b></span>`;
    }).join('')}</div>`;
  }
  if (g.pendingRaid) {
    const enemies = Object.entries(g.pendingRaid.army).map(([u, n]) => `${ENEMIES[u].icon} ${n}`).join(' · ');
    html += `<div class="banner banner-danger"><span style="font-size:1.6rem">🚩</span>
      <div class="grow"><b>Raid en approche !</b> Arrivée dans <b data-countdown="${g.serverTime + g.pendingRaid.eta * 1000}">${formatDuration(g.pendingRaid.eta)}</b>
      — puissance ennemie ≈ <b>${fmt(g.pendingRaid.power)}</b> (vous : ${fmt(g.armyPower)}, mur +${Math.round(g.wallBonus * 100)} %)<br><span class="muted">${enemies}</span></div>
      <button class="btn btn-sm btn-danger" data-nav="army">Renforcer l’armée</button></div>`;
  }
  if (g.merchantOffer) {
    const o = g.merchantOffer;
    html += `<div class="banner banner-gold"><span style="font-size:1.6rem">🐫</span>
      <div class="grow"><b>${esc(o.by || 'Marchand ambulant')} :</b> ${fmt(o.getAmount)} ${RESOURCE_INFO[o.get].icon} contre ${fmt(o.giveAmount)} ${RESOURCE_INFO[o.give].icon}
      — repart dans <b data-countdown="${o.expires}">${o.remaining} s</b></div>
      <button class="btn btn-sm btn-gold" data-nav="market">Voir l’offre</button></div>`;
  }
  $('#banners').innerHTML = html;
}

/** Construit la barre de ressources (une fois). */
function buildResbar() {
  $('#resbar').innerHTML = RESOURCES.map((r) => `
    <div class="res" title="${RESOURCE_INFO[r].name}">
      <span class="res-icon">${RESOURCE_INFO[r].icon}</span>
      <div class="res-main" style="flex:1">
        <div class="res-val" id="rv-${r}">0</div>
        <div class="res-sub" id="rs-${r}"></div>
        <div class="res-bar" style="--c:${RESOURCE_INFO[r].color}"><i id="rb-${r}"></i></div>
      </div>
    </div>`).join('') + `
    <div class="res" title="Population (habitants + soldats) / maximum"><span class="res-icon">👪</span>
      <div class="res-main"><div class="res-val" id="rv-pop">0</div><div class="res-sub">Population</div></div></div>
    <div class="res" title="Puissance militaire"><span class="res-icon">💪</span>
      <div class="res-main"><div class="res-val" id="rv-power">0</div><div class="res-sub">Puissance</div></div></div>`;
}

/** Met à jour les compteurs de ressources (interpolation locale). */
function updateResbar() {
  const g = store.game;
  if (!g || !document.getElementById('rv-wood')) return;
  const res = store.liveResources();
  for (const r of RESOURCES) {
    const v = $(`#rv-${r}`);
    v.textContent = short(res[r]);
    const cap = r === 'crystal' ? (g.crystalCap || g.storageCap) : g.storageCap;
    v.classList.toggle('full', res[r] >= cap);
    $(`#rs-${r}`).innerHTML = `${rate(g.rates[r])} · max ${short(cap)}`;
    $(`#rs-${r}`).classList.toggle('bad', g.rates[r] < 0);
    $(`#rb-${r}`).style.width = `${Math.min(100, (res[r] / cap) * 100)}%`;
  }
  $('#rv-pop').textContent = `${fmt(g.population)} / ${fmt(g.popCap)}`;
  $('#rv-power').textContent = short(g.armyPower);
}

/** Redessine la vue active en conservant les saisies en cours. */
function renderView() {
  const g = store.game;
  if (!g) return;
  const root = $('#view');
  // Sauvegarde des champs marqués data-keep et du focus.
  const kept = {};
  root.querySelectorAll('[data-keep]').forEach((i) => { kept[i.id] = i.value; });
  const focusId = document.activeElement?.id;

  root.innerHTML = VIEWS[store.view].render(g, store.liveResources());

  for (const [id, v] of Object.entries(kept)) { const i = document.getElementById(id); if (i) i.value = v; }
  if (focusId) document.getElementById(focusId)?.focus();
  VIEWS[store.view].afterRender?.(root, ctx);
  tickTimers(false);
}

/** Change d'onglet. */
function navigate(view, initial = false) {
  if (!VIEWS[view]) view = 'kingdom';
  store.view = view;
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  renderView();
  const env = isoEnv();
  sound.setContext({ view, weatherNow: env.weather, night: env.day < 0.4 });
  if (!initial) window.scrollTo({ top: 0, behavior: 'smooth' });
  VIEWS[view].load?.(ctx);
}

/* ========================================================================== */
/*  Minuteur global (1 s)                                                     */
/* ========================================================================== */
function tickTimers(allowRefresh = true) {
  const g = store.game;
  if (!g) return;
  const now = store.now();
  let expired = false;

  document.querySelectorAll('[data-countdown]').forEach((el) => {
    const left = (Number(el.dataset.countdown) - now) / 1000;
    if (left <= 0) expired = true;
    el.textContent = left > 0 ? formatDuration(left) : 'terminé…';
  });
  document.querySelectorAll('[data-start][data-end]').forEach((el) => {
    const s = Number(el.dataset.start), e = Number(el.dataset.end);
    el.style.width = `${Math.min(100, Math.max(0, ((now - s) / (e - s)) * 100))}%`;
  });

  // Coûts et boutons : couleur/activation selon les ressources du moment.
  const res = store.liveResources();
  document.querySelectorAll('.cost[data-res]').forEach((el) => {
    el.classList.toggle('missing', res[el.dataset.res] < Number(el.dataset.amt));
  });
  document.querySelectorAll('[data-need]').forEach((el) => {
    el.disabled = !canAfford(res, JSON.parse(el.dataset.need));
  });

  // Un chantier / raid / gisement arrive à échéance : synchronisation.
  if (allowRefresh && expired && Date.now() - lastRefresh > 3000) refresh();
}

/* ========================================================================== */
/*  Suivi en direct (interrogation régulière, compatible Vercel)              */
/* ========================================================================== */
let lastNotifId = 0;
let polling = false;
let pollPaused = false;

/**
 * Interroge le serveur : il fait avancer le royaume (événements, raids,
 * chantiers) et renvoie l'état à jour + les notifications apparues depuis
 * la dernière fois, affichées aussitôt en toasts.
 */
async function poll(silent = false) {
  if (!auth.token || polling || pollPaused) return;
  polling = true;
  lastRefresh = Date.now();
  try {
    const out = await get(`/poll?after=${lastNotifId}`);
    // Ignore une réponse plus ancienne que l'état déjà affiché (action entre-temps).
    if (!store.game || out.state.serverTime >= store.game.serverTime) store.setGame(out.state);
    store.unread = out.unread;
    if (lastNotifId && !silent) {
      for (const n of out.notifications) {
        toast(n.type, n.title, n.message, n.type === 'danger' ? 8000 : 4500);
        if (/Construction terminée/.test(n.title)) say('build');
        else if (/^⭐ Niveau/.test(n.title)) say('levelup');
      }
      if (!$('#drawer').hidden) out.notifications.forEach(prependNotif);
      if (out.notifications.length) {
        reports.invalidate();
        if (store.view === 'reports') reports.load(ctx);
      }
    }
    lastNotifId = Math.max(lastNotifId, out.lastId);
    renderUnread();
  } catch { /* hors-ligne : nouvel essai au prochain cycle */ }
  polling = false;
}

/* ========================================================================== */
/*  Notifications (tiroir)                                                    */
/* ========================================================================== */
function renderUnread() {
  const b = $('#unread');
  b.hidden = store.unread <= 0;
  b.textContent = store.unread > 99 ? '99+' : store.unread;
  if (store.unread > 0) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
}
const notifHTML = (n) => `<div class="notif n-${n.type} ${n.read ? '' : 'unread'}">
  <time>${new Date(n.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time>
  <b>${esc(n.title)}</b><div class="muted">${esc(n.message)}</div></div>`;
function prependNotif(n) { $('#drawer-list').insertAdjacentHTML('afterbegin', notifHTML(n)); }

async function openDrawer() {
  $('#drawer').hidden = false;
  $('#drawer-list').innerHTML = '<p class="muted">Chargement…</p>';
  try {
    const { notifications } = await get('/notifications');
    $('#drawer-list').innerHTML = notifications.length ? notifications.map(notifHTML).join('') : '<p class="muted">Aucune nouvelle pour le moment.</p>';
    await post('/notifications/read');
    store.unread = 0;
    renderUnread();
  } catch (e) { $('#drawer-list').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
}

/* ========================================================================== */
/*  Menu du compte                                                            */
/* ========================================================================== */
function openAccount() {
  const p = store.player;
  openModal(`
    <h2>⚙️ Compte</h2>
    <p>Connecté en tant que <b>${esc(p.username)}</b>${p.isGuest ? ' <span class="pill">invité</span>' : ''}.</p>
    ${p.isGuest ? `
      <section class="panel stack" style="margin-bottom:1rem">
        <b>💾 Protégez votre royaume</b>
        <span class="muted" style="font-size:.9rem">En tant qu’invité, votre partie est liée à ce navigateur. Créez un compte pour la retrouver partout (votre progression est conservée).</span>
        <form id="f-upgrade" class="stack">
          <input name="username" placeholder="Nom de seigneur" required minlength="3" maxlength="20" autocomplete="username" />
          <input name="password" type="password" placeholder="Mot de passe (4 caractères min.)" required minlength="4" autocomplete="new-password" />
          <button class="btn btn-gold">Créer mon compte</button>
        </form>
      </section>` : ''}
    <section class="panel stack" style="margin-bottom:1rem">
      <b>🎵 Son et immersion</b>
      <label class="row"><input type="checkbox" data-snd="music" ${sound.prefs.music ? 'checked' : ''} style="width:auto"/> Musique dynamique</label>
      <label class="row"><input type="checkbox" data-snd="ambience" ${sound.prefs.ambience ? 'checked' : ''} style="width:auto"/> Sons d’ambiance (oiseaux, pluie, grillons, orage)</label>
      <label class="row"><input type="checkbox" data-snd="voices" ${sound.prefs.voices ? 'checked' : ''} style="width:auto"/> Voix des unités</label>
      <label class="row">Volume <input type="range" min="0" max="1" step="0.05" value="${sound.prefs.volume}" id="snd-vol" style="flex:1"/></label>
    </section>
    <section class="panel stack" style="margin-bottom:1rem">
      <b>✒️ Renommer le royaume</b>
      <form id="f-rename" class="row"><input name="name" value="${esc(store.game.name)}" maxlength="40" style="flex:1" /><button class="btn">Renommer</button></form>
    </section>
    <div class="row">
      <button class="btn btn-danger btn-sm" id="b-reset">Recommencer une partie</button>
      <span class="spacer"></span>
      <button class="btn btn-sm" id="b-logout">${p.isGuest ? 'Quitter' : 'Se déconnecter'}</button>
    </div>`, (root) => {
    root.querySelectorAll('[data-snd]').forEach((el) => el.addEventListener('change', () => { sound.start(); sound.set(el.dataset.snd, el.checked); }));
    root.querySelector('#snd-vol').addEventListener('input', (e) => { sound.start(); sound.set('volume', Number(e.target.value)); });
    root.querySelector('#f-upgrade')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const out = await post('/auth/register', Object.fromEntries(new FormData(e.target).entries()));
        store.player = out.player;
        closeModal();
        toast('success', 'Compte créé', 'Votre royaume est désormais lié à votre compte.');
        renderChrome();
      } catch (err) { toast('error', 'Création impossible', err.message); }
    });
    root.querySelector('#f-rename').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (await ctx.act('/game/rename', { name: new FormData(e.target).get('name') }, 'Royaume renommé.')) closeModal();
    });
    root.querySelector('#b-reset').addEventListener('click', async () => {
      if (await confirmBox('Recommencer ?', 'Votre royaume actuel sera <b>définitivement</b> remplacé par un nouveau, avec une nouvelle carte.', 'Recommencer', true)) {
        await ctx.act('/game/reset', {}, 'Nouvelle partie commencée.');
      }
    });
    root.querySelector('#b-logout').addEventListener('click', async () => {
      if (p.isGuest && !(await confirmBox('Quitter ?', 'Sans compte, vous ne pourrez plus retrouver ce royaume invité depuis un autre navigateur. Il reste accessible ici tant que vous ne vous déconnectez pas.', 'Quitter quand même', true))) return;
      try { await post('/auth/logout'); } catch { /* ignoré */ }
      auth.token = null;
      closeModal();
      location.reload();
    });
  });
}

/* ========================================================================== */
/*  Tutoriel                                                                  */
/* ========================================================================== */
function runTutorial() {
  startTutorial({
    go: (v) => { if (store.view !== v) navigate(v, true); },
    done: () => { if (!store.game.tutorialDone) ctx.act('/game/tutorial-done'); },
  });
}

/* ========================================================================== */
/*  Événements globaux                                                        */
/* ========================================================================== */
function bindGlobal() {
  $('#nav').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]');
    if (b) navigate(b.dataset.view);
  });
  $('#banners').addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]');
    if (b) navigate(b.dataset.nav);
  });

  // Délégation : un seul écouteur pour tous les boutons data-action des vues.
  $('#view').addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const name = el.dataset.action;
    if (name === 'qty') {
      const input = document.getElementById(el.dataset.target);
      input.value = Math.max(1, (Math.floor(Number(input.value)) || 0) + Number(el.dataset.d));
      return;
    }
    const handler = VIEWS[store.view].actions?.[name];
    if (handler) handler(el, ctx);
  });

  $('#btn-bell').addEventListener('click', openDrawer);
  $('#drawer-close').addEventListener('click', () => { $('#drawer').hidden = true; });
  $('#btn-menu').addEventListener('click', openAccount);
  $('#btn-help').addEventListener('click', runTutorial);
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); $('#drawer').hidden = true; }
  });
  // Retour sur l'onglet : synchronisation immédiate.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && store.game) poll(); });
  window.addEventListener('session-expired', () => { auth.token = null; showAuth(); });
}

/* ========================================================================== */
/*  Lancement                                                                 */
/* ========================================================================== */
async function boot() {
  bindAuth();
  bindGlobal();
  if (!auth.token) return showAuth();
  try {
    const { player } = await get('/auth/me');
    await enterGame(player);
  } catch {
    auth.token = null;
    showAuth();
  }
}

boot();

/* Son : démarre au premier geste (règle des navigateurs) et suit la météo du royaume. */
addEventListener('pointerdown', () => sound.start(), { once: true });
addEventListener('keydown', () => sound.start(), { once: true });
setInterval(() => { const e = isoEnv(); sound.setContext({ weatherNow: e.weather, night: e.day < 0.4 }); }, 60000);
