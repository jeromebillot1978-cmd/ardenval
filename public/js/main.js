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
import { RESOURCES, RESOURCE_INFO, ENEMIES, BUILDINGS } from '/shared/gameData.js';
const BUILDING_NAMES = () => Object.fromEntries(Object.entries(BUILDINGS).map(([k, b]) => [k, b.name]));
import { formatDuration, canAfford } from '/shared/rules.js';
import { auth, get, post, apiFlags } from './api.js';
import { store } from './store.js';
import { esc, fmt, short, rate, toast, openModal, closeModal, confirmBox } from './ui.js';
import { startTutorial } from './tutorial.js';
import { sound, say } from './audio/ambient.js';
import { isoEnv } from './iso/kingdom.js';
import { platform } from './platform/crazygames.js';
import { bindLegalLinks, showLegalNotice } from './legal.js';
import { watchAd, dailyModal, rewardReveal, trackClient, adButton, removeAdButtons, SESSION } from './rewards.js';
import { initOnboarding, updateOnboarding } from './onboarding.js';
import * as stats from './views/stats.js';
import { showBattle } from './views/map.js';
import { mountMist } from './art/mist.js';
import { sfx } from './audio/sfx.js';
import { burstAt, pulse } from './fx.js';
import { audio as actionAudio } from './action/audio.js';
import { resIcon, iconSVG } from './art/index.js';
import * as kingdom from './views/kingdom.js';
import * as adventure from './views/adventure.js';
import * as army from './views/army.js';
import * as map from './views/map.js';
import * as quests from './views/quests.js';
import { goalText } from './views/quests.js';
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
import * as exploration from './views/exploration.js';
import { openDecree, updateDecreeButton } from './royalEvents.js';
import { EMBLEMS, COSMETICS } from '/shared/content/kingdomEvents.js';
import { locale, i18n, I18N_COMPLETE, installTranslator } from './i18n/index.js';

const VIEWS = { kingdom, adventure, hero, army, research, map, world, alliance, chat, quests, market, reports, achievements, chronicle, exploration, ranking, stats };
/** Vues qui ne se redessinent pas à chaque synchronisation (données chargées à part). */
const STATIC_VIEWS = new Set(['reports', 'ranking', 'chat', 'alliance', 'world', 'stats']);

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
    // Une action déjà en cours : on attend brièvement au lieu d'ignorer le geste du joueur.
    for (let i = 0; busy && i < 40; i++) await new Promise((r) => setTimeout(r, 100));
    if (busy) return null;
    busy = true;
    try {
      const out = await post(path, body);
      store.setGame(out.state);
      if (successMsg) toast('success', successMsg);
      if (path === '/game/recruit') { say('recruit'); sfx('sword'); burstAt(document.querySelector(`[data-unit="${body.unit}"]`), 'spark', 12); }
      if (path === '/game/build') { sfx('build'); const card = document.querySelector(`[data-building="${body.building}"]`); burstAt(card, 'dust', 18); pulse(card); }
      if (path === '/game/research') { sfx('magic'); burstAt(document.querySelector(`[data-action="research"][data-id="${body.id}"]`)?.closest('.card'), 'magic', 16); }
      if (path === '/game/upgrade-unit') { sfx('build'); burstAt(document.querySelector(`[data-unit="${body.unit}"]`), 'spark', 14); }
      if (path === '/game/explore') sfx('wood');
      if (path === '/game/claim' && out.result) {
        platform.happytime();
        rewardReveal('📜 Récompense de quête', out.result, null, adButton(out.state, 'double', 'Doubler la récompense'));
      }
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
  timers.push(setInterval(updateResbar, document.documentElement.classList.contains('lite') ? 1000 : 250));
  timers.push(setInterval(tickTimers, 1000));
  // Suivi en direct : toutes les 8 s quand l'onglet est visible (aucune requête en arrière-plan).
  timers.push(setInterval(() => { if (!document.hidden) poll(); }, 8000));
  hideLoader();
  platform.loadingStop();
  platform.gameplayStart();
  showLegalNotice(); // mention confidentialité / conditions pour les nouveaux joueurs (exigence CrazyGames)
  initOnboarding({ ctx, go: (v) => navigate(v, true), view: () => store.view, showBattle: (b) => showBattle(b, ctx) });
  updateOnboarding(store.game);
  // L'ancien tour guidé n'est plus lancé automatiquement : le coach des premières minutes le remplace (❔ le relance).
  if (!state.tutorialDone) post('/game/tutorial-done').catch(() => {}); // silencieux : ne bloque pas les actions du joueur
  trackClient('platform', platform.env);
  timers.push(setInterval(() => { if (!document.hidden) trackClient('session'); }, 60000));
  applyPlatformUI();
  if (state.login?.claimable && state.onboarding?.done) setTimeout(() => dailyModal(ctx), 800);
}

/** Adapte l'interface à la plateforme (CrazyGames : pas de connexion externe, préférences). */
function applyPlatformUI() {
  document.body.classList.toggle('cg', platform.enabled);
  // Chat coupé par la plateforme (CrazyGames « disableChat ») : bouton caché,
  // plus aucun message lu ni envoyé (le serveur est prévenu par un en-tête),
  // descriptions d'alliance écrites par les joueurs masquées.
  apiFlags.chatDisabled = !!platform.settings.disableChat;
  const chatBtn = document.querySelector('#nav [data-view="chat"]');
  if (chatBtn && apiFlags.chatDisabled) chatBtn.hidden = true;
  if (apiFlags.chatDisabled && store.view === 'chat' && store.game) navigate('kingdom');
  if (store.game) applyNavUnlocks(store.game);
  const admin = ['jercat'].includes(String(store.player?.username || '').toLowerCase());
  const statsBtn = document.querySelector('#nav [data-view="stats"]');
  if (statsBtn) statsBtn.hidden = !admin;
  if (platform.settings.muteAudio) sound.duck(true);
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
  updateOnboarding(store.game);
  if (STATIC_VIEWS.has(store.view)) return;
  // Les vues qui savent se mettre à jour elles-mêmes (carte) évitent un rendu complet.
  const v = VIEWS[store.view];
  if (v.refresh && v.refresh($('#view'), store.game, store.liveResources(), ctx)) return;
  renderView();
});

/**
 * Objectif en cours toujours visible (après le tutoriel) : chapitre de la
 * quête principale, prochain but et récompense. Un clic ouvre les quêtes.
 */
function renderObjective(g) {
  const el = document.getElementById('objective');
  if (!el) return;
  const m = g.quests?.main;
  const show = m && g.onboarding?.done && store.view !== 'quests';
  el.hidden = !show;
  if (!show) return;
  const goal = m.goals.find((x) => !x.done) || m.goals[0];
  const ready = m.done;
  const html = `<span class="obj-ico">${ready ? '🎁' : '🎯'}</span><span class="obj-txt"><b>${ready ? 'Récompense prête !' : `Objectif · ${esc(m.title)}`}</b>
    <span>${ready ? 'Réclamez-la dans Quêtes' : `${esc(goalText(goal))} — ${fmt(goal.progress)} / ${fmt(goal.value)}`}</span></span>
    <span class="obj-bar"><i style="width:${Math.round((Math.min(goal.progress, goal.value) / Math.max(1, goal.value)) * 100)}%"></i></span>`;
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  el.classList.toggle('ready', !!ready);
}

/**
 * Interface débutant : au départ, seuls Royaume, Aventure, Carte, Quêtes et
 * Inventaire sont visibles ; les autres menus apparaissent avec la progression
 * (un message et une pastille « nouveau » les signalent).
 */
const NAV_UNLOCK = {
  army: (g) => g.onboarding?.done || (g.stats?.battlesWon || 0) > 0,
  reports: (g) => g.onboarding?.done,
  research: (g) => g.level >= 4 || (g.buildings.academy || 0) > 0,
  market: (g) => g.level >= 3 || (g.buildings.market || 0) > 0,
  achievements: (g) => g.level >= 3,
  exploration: (g) => g.level >= 3,
  chronicle: (g) => g.level >= 3,
  ranking: (g) => g.level >= 3,
  alliance: (g) => g.level >= (g.unlocks?.alliance || 3),
  chat: (g) => g.level >= (g.unlocks?.alliance || 3),
  world: (g) => g.level >= (g.unlocks?.titan || 5),
};
let navSeen = null;
function applyNavUnlocks(g) {
  if (!navSeen) { try { navSeen = new Set(JSON.parse(localStorage.getItem('ardenval_nav') || '[]')); } catch { navSeen = new Set(); } }
  const fresh = [];
  let extras = 0;
  for (const b of document.querySelectorAll('#nav button[data-view]')) {
    const v = b.dataset.view;
    if (v === 'stats') { if (!b.hidden && b.classList.contains('nav-extra')) extras++; continue; }
    if (v === 'chat' && platform.settings.disableChat) { b.hidden = true; continue; }
    const rule = NAV_UNLOCK[v];
    const open = !rule || !!rule(g);
    b.hidden = !open;
    if (open && b.classList.contains('nav-extra')) extras++;
    if (open && rule && !navSeen.has(v)) { navSeen.add(v); fresh.push(b); }
  }
  const more = document.getElementById('nav-more');
  if (more) more.style.visibility = extras ? '' : 'hidden';
  if (fresh.length) {
    try { localStorage.setItem('ardenval_nav', JSON.stringify([...navSeen])); } catch { /* ignoré */ }
    // Pas d'annonce au tout premier chargement d'un royaume déjà avancé.
    if (navAnnounce) for (const b of fresh) { b.classList.add('nav-new'); toast('success', '🔓 Nouveau menu', `${b.querySelector('span').textContent} ${b.querySelector('b').textContent} est maintenant disponible.`); }
  }
  navAnnounce = true;
}
let navAnnounce = false;

/** En-tête, bandeaux, pastille de quête. */
function renderChrome() {
  const g = store.game;
  $('#kingdom-name').textContent = g.name;
  // Emblème et bannière débloqués par les événements du royaume
  const em = g.royal?.emblem && EMBLEMS[g.royal.emblem];
  $('#kingdom-emblem').hidden = !em;
  if (em) { $('#kingdom-emblem').textContent = em.icon; $('#kingdom-emblem').title = em.name; }
  const bn = g.royal?.banner && COSMETICS[g.royal.banner];
  document.querySelector('.topbar')?.style.setProperty('--banner', bn ? bn.color : 'transparent');
  updateDecreeButton(g.onboarding && !g.onboarding.done ? null : g);
  renderObjective(g);
  applyNavUnlocks(g);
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
      <span class="res-icon">${resIcon(r, 30)}</span>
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
// Écritures DOM seulement si la valeur change (évite un recalcul de mise en page 4 fois par seconde).
const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
const setHTML = (el, v) => { if (el && el.dataset.h !== v) { el.dataset.h = v; el.innerHTML = v; } };
const setWidth = (el, v) => { if (el && el.style.width !== v) el.style.width = v; };
function updateResbar() {
  const g = store.game;
  if (!g || !document.getElementById('rv-wood')) return;
  const res = store.liveResources();
  for (const r of RESOURCES) {
    const v = $(`#rv-${r}`);
    setText(v, short(res[r]));
    const cap = r === 'crystal' ? (g.crystalCap || g.storageCap) : g.storageCap;
    if (v.classList.contains('full') !== res[r] >= cap) v.classList.toggle('full', res[r] >= cap);
    const sub = $(`#rs-${r}`);
    setHTML(sub, `${rate(g.rates[r])} · max ${short(cap)}`);
    if (sub.classList.contains('bad') !== g.rates[r] < 0) sub.classList.toggle('bad', g.rates[r] < 0);
    setWidth($(`#rb-${r}`), `${Math.round(Math.min(100, (res[r] / cap) * 100))}%`);
  }
  setText($('#rv-pop'), `${fmt(g.population)} / ${fmt(g.popCap)}`);
  setText($('#rv-power'), short(g.armyPower));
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
  document.querySelector(`#nav [data-view="${view}"]`)?.classList.remove('nav-new');
  if (!VIEWS[view]) view = 'kingdom';
  store.view = view;
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  renderView();
  const env = isoEnv();
  sound.setContext({ view, weatherNow: env.weather, night: env.day < 0.4 });
  if (!initial) window.scrollTo({ top: 0, behavior: 'smooth' });
  VIEWS[view].load?.(ctx);
  if (store.game) renderObjective(store.game);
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
    setText(el, left > 0 ? formatDuration(left) : 'terminé…');
  });
  document.querySelectorAll('[data-start][data-end]').forEach((el) => {
    const s = Number(el.dataset.start), e = Number(el.dataset.end);
    setWidth(el, `${Math.round(Math.min(100, Math.max(0, ((now - s) / (e - s)) * 100)) * 10) / 10}%`);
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
  if (allowRefresh && expired && Date.now() - lastRefresh > 1200) refresh();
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
      const guided = store.game?.onboarding && !store.game.onboarding.done;
      for (const n of out.notifications) {
        // Pendant le tutoriel, les fenêtres de récompense suffisent : seuls les dangers et succès s'affichent.
        if (!guided || n.type === 'danger' || n.type === 'achievement') toast(n.type, n.title, n.message, n.type === 'danger' ? 8000 : 4500);
        if (/Construction terminée/.test(n.title)) {
          say('build'); sfx('coin');
          const id = Object.entries(BUILDING_NAMES()).find(([, nm]) => n.message.includes(nm))?.[0];
          if (id) { const card = document.querySelector(`[data-building="${id}"]`); burstAt(card, 'spark', 20); pulse(card); }
        }
        else if (/^⭐ Niveau/.test(n.title)) { say('levelup'); platform.happytime(); levelUpModal(); }
        else if (n.type === 'achievement') platform.happytime();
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
  <time>${new Date(n.created_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</time>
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
    ${platform.isCrazyGames ? `<p class="muted">Votre progression est liée à votre compte CrazyGames${store.game.profile?.username ? ` (<b>${esc(store.game.profile.username)}</b>)` : ''} et sauvegardée automatiquement.</p>` : ''}
    ${p.isGuest && !platform.enabled ? `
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
      <b>🌐 Langue / Language</b>
      <div class="row" data-noi18n>
        <button class="btn btn-sm ${i18n.lang === 'en' ? 'btn-gold' : ''}" data-lang="en">🇬🇧 English</button>
        <button class="btn btn-sm ${i18n.lang === 'fr' ? 'btn-gold' : ''}" data-lang="fr">🇫🇷 Français</button>
      </div>
    </section>
    <section class="panel stack" style="margin-bottom:1rem">
      <b>✒️ Renommer le royaume</b>
      <form id="f-rename" class="row"><input name="name" value="${esc(store.game.name)}" maxlength="40" style="flex:1" /><button class="btn">Renommer</button></form>
    </section>
    <section class="panel stack" style="margin-bottom:1rem">
      <b>📜 Confidentialité et conditions</b>
      <span class="muted" style="font-size:.9rem">Données enregistrées, vos droits et les règles du jeu. Pour supprimer vos données : jercat.bilman@gmail.com</span>
      <div class="row"><button class="btn btn-sm" data-legal>Lire la politique de confidentialité et les conditions</button></div>
    </section>
    <div class="row">
      <button class="btn btn-danger btn-sm" id="b-reset">Recommencer une partie</button>
      <span class="spacer"></span>
      ${platform.enabled ? '' : `<button class="btn btn-sm btn-ghost" id="b-switch">Autre compte</button><button class="btn btn-sm" id="b-logout">${p.isGuest ? 'Quitter' : 'Se déconnecter'}</button>`}
    </div>`, (root) => {
    root.querySelectorAll('[data-snd]').forEach((el) => el.addEventListener('change', () => { sound.start(); sound.set(el.dataset.snd, el.checked); }));
    root.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.lang === i18n.lang) return;
      platform.setLanguage(b.dataset.lang);
      location.reload();
    }));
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
    root.querySelector('#b-switch')?.addEventListener('click', () => { closeModal(); showAuth(); });
    root.querySelector('#b-logout')?.addEventListener('click', async () => {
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

  // Boutons vidéo et récompenses : partout (vues, fenêtres, coach).
  document.addEventListener('click', async (e) => {
    const ad = e.target.closest('[data-ad]');
    if (ad && !ad.disabled) {
      closeModal();
      const out = await watchAd(ctx, ad.dataset.ad, ad.dataset.building ? { building: ad.dataset.building } : {});
      if (out && ad.dataset.ad === 'chest') rewardReveal('🎁 Coffre bonus', out.result.reward, out.result.item, '', { chest: true });
      else if (out && ad.dataset.ad === 'double') rewardReveal('📺 Récompense doublée', out.result.reward);
      return;
    }
    const rw = e.target.closest('[data-reward]');
    if (rw) {
      if (rw.dataset.reward === 'daily') dailyModal(ctx);
      if (rw.dataset.reward === 'chest') {
        const out = await ctx.act('/game/chest', {});
        if (out) { platform.happytime(); rewardReveal('🧰 Coffre gratuit', out.result.reward, out.result.item, '', { chest: true }); }
      }
    }
    const more = e.target.closest('#nav-more');
    if (more) openMoreMenu();
  });
  // Bouton muet (exigence CrazyGames) : coupe tout, immédiatement, et s'en souvient.
  const muteBtn = $('#btn-mute');
  const paintMute = () => {
    const m = !!sound.prefs.muted;
    muteBtn.textContent = m ? '🔇' : '🔊';
    muteBtn.classList.toggle('muted', m);
    muteBtn.setAttribute('aria-pressed', String(m));
    muteBtn.title = m ? 'Activer le son' : 'Couper le son';
  };
  muteBtn.addEventListener('click', () => {
    sound.start();
    const m = !sound.prefs.muted;
    sound.setMuted(m);
    actionAudio.muted = m;
    paintMute();
    if (!m) sfx('click');
  });
  actionAudio.muted = !!sound.prefs.muted;
  paintMute();
  // Petits bruits d'interface : bois pour la navigation, métal pour les boutons.
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#btn-mute')) return;
    if (e.target.closest('.nav button, .more-item')) sfx('wood');
    else if (e.target.closest('.btn:not(:disabled), .icon-btn, .reward-tile, .talent:not(:disabled)')) sfx('click');
  }, { passive: true });
  $('#btn-bell').addEventListener('click', openDrawer);
  $('#drawer-close').addEventListener('click', () => { $('#drawer').hidden = true; });
  $('#btn-menu').addEventListener('click', openAccount);
  $('#btn-help').addEventListener('click', runTutorial);
  $('#decree-btn').addEventListener('click', () => openDecree(ctx));
  $('#objective').addEventListener('click', () => navigate('quests'));
  // Hauteurs réelles de l'en-tête et de la barre de ressources (positions collantes exactes).
  const measureBars = () => {
    const top = document.querySelector('.topbar'), res = document.getElementById('resbar');
    if (top) document.documentElement.style.setProperty('--top-h', `${top.offsetHeight}px`);
    if (res) document.documentElement.style.setProperty('--res-h', `${res.offsetHeight}px`);
    const obj = document.getElementById('objective');
    document.documentElement.style.setProperty('--obj-h', obj && !obj.hidden ? `${obj.offsetHeight + 6}px` : '0px');
  };
  addEventListener('resize', measureBars);
  new ResizeObserver(measureBars).observe(document.querySelector('.topbar'));
  new ResizeObserver(measureBars).observe(document.getElementById('resbar'));
  new ResizeObserver(measureBars).observe(document.getElementById('objective'));
  // Infobulles du menu (utile quand il est réduit à des icônes).
  document.querySelectorAll('#nav button').forEach((b) => { if (!b.title) b.title = b.querySelector('b')?.textContent || ''; });
  // Conformité CrazyGames : Espace et flèches ne font pas défiler la page (sauf dans un champ de saisie).
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(e.code)) {
      if (e.code === 'Space' && t && t.tagName === 'BUTTON') return; // activation clavier d'un bouton
      e.preventDefault();
    }
  }, { passive: false });
  // Pas de menu contextuel (appui long sur mobile) en dehors des champs.
  window.addEventListener('contextmenu', (e) => { if (!['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) e.preventDefault(); });
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); $('#drawer').hidden = true; }
  });
  // Retour sur l'onglet : synchronisation immédiate.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && store.game) poll(); });
  window.addEventListener('session-expired', () => { auth.token = null; stopGame(); if (platform.enabled) quickGuest(); else showAuth(); });
}

/* ========================================================================== */
/*  Lancement                                                                 */
/* ========================================================================== */
/** Connexion automatique au compte CrazyGames (liaison de la partie invitée). */
async function crazyAuth() {
  const user = await platform.getUser();
  if (!user) return false;
  const token = await platform.getUserToken();
  if (!token) return false;
  try {
    const out = await post('/auth/crazygames', { token, guestToken: auth.token });
    auth.token = out.token;
    await enterGame(out.player);
    return true;
  } catch (e) { console.warn('CrazyGames :', e.message); return false; }
}

/** Démarrage instantané : partie invitée créée sans formulaire (première récompense en < 30 s). */
async function quickGuest() {
  try {
    const out = await post('/auth/guest');
    auth.token = out.token;
    await enterGame(out.player);
  } catch (e) { console.error(e); showAuth(); }
}

async function boot() {
  mountMist();
  const brand = document.querySelector('.brand-icon');
  if (brand) brand.innerHTML = iconSVG('building', 'townhall', 42);
  bindAuth();
  bindGlobal();
  bindLegalLinks();
  await platform.init();
  platform.loadingStart();
  // Langue : anglais par défaut, français si le joueur/le SDK/le navigateur est en français.
  i18n.lang = (I18N_COMPLETE || platform.explicitLanguage()) ? platform.language() : 'fr';
  installTranslator();
  platform.on('mute', (m) => sound.duck(m));
  if (platform.settings.muteAudio) sound.duck(true); // son coupé par CrazyGames dès l'arrivée
  apiFlags.chatDisabled = !!platform.settings.disableChat;
  platform.on('chat', () => applyPlatformUI());
  // CrazyGames a désactivé les pubs (Basic Launch…) : plus aucun bouton vidéo visible.
  platform.on('ads', () => { removeAdButtons(); if (store.game) ctx.rerender(); });
  // Connexion à CrazyGames en cours de partie : on relie le royaume au compte.
  platform.on('auth', async (user) => { if (user && store.player && !store.player.platform) { stopGame(); await crazyAuth(); } });
  if (platform.enabled && await crazyAuth()) return;
  if (!auth.token) return quickGuest();
  try {
    const { player } = await get('/auth/me');
    await enterGame(player);
  } catch {
    auth.token = null;
    if (platform.enabled) return quickGuest();
    showAuth();
  }
}

/** Fenêtre de montée de niveau : ce qui vient d'être débloqué. */
function levelUpModal() {
  const g = store.game;
  // Pas de fenêtre pendant le tutoriel guidé ni par-dessus une autre fenêtre (le toast suffit).
  if (!g || $('#modal').hidden === false || (g.onboarding && !g.onboarding.done)) return;
  const L = g.level;
  const unlocks = [];
  if (L === g.unlocks.alliance) unlocks.push('🤝 Les alliances (onglet Alliance)');
  if (L === g.unlocks.titan) unlocks.push('🐲 Les titans du monde (onglet Monde)');
  if (L === g.unlocks.pvp) unlocks.push('🏴 Les attaques entre royaumes');
  if (L === 80) unlocks.push('🌫️ La Citadelle des Brumes');
  sfx('levelup');
  rewardReveal(`⭐ Niveau ${L} !`, {}, null, `<p>Hôtel de ville jusqu’au niveau <b>${g.maxTownhall}</b>.</p>${unlocks.length ? `<p><b>Nouveau :</b><br>${unlocks.join('<br>')}</p>` : ''}`);
}

/** Menu « Plus » de la barre de navigation mobile. */
function openMoreMenu() {
  const items = [...document.querySelectorAll('#nav button[data-view].nav-extra')].filter((b) => !b.hidden);
  openModal(`<h2>☰ Menu</h2><div class="more-grid">${items.map((b) => `<button class="more-item ${b.classList.contains('nav-new') ? 'nav-new' : ''}" data-go="${b.dataset.view}">${b.innerHTML}</button>`).join('')}</div>`, (root) => {
    root.querySelectorAll('[data-go]').forEach((x) => x.addEventListener('click', () => { closeModal(); navigate(x.dataset.go); }));
  });
}

boot();

/* Pause CrazyGames : onglet caché = pas de jeu en cours. */
document.addEventListener('visibilitychange', () => {
  // Onglet caché : arrêt du son, de la boucle de jeu et signal « gameplayStop » à CrazyGames.
  sound.suspend(document.hidden);
  actionAudio.suspend(document.hidden);
  if (document.hidden) platform.gameplayStop(); else if (store.game) platform.gameplayStart();
});
// Focus clavier : un clic dans le jeu (iframe CrazyGames) lui donne le clavier.
addEventListener('pointerdown', () => { try { if (!document.hasFocus()) window.focus(); } catch { /* ignoré */ } }, { passive: true });
// Rotation de l'écran : on redessine tout une fois la nouvelle taille connue.
addEventListener('orientationchange', () => setTimeout(() => dispatchEvent(new Event('resize')), 250));
void SESSION;

/* Son : démarre au premier geste (règle des navigateurs) et suit la météo du royaume. */
addEventListener('pointerdown', () => sound.start(), { once: true });
addEventListener('keydown', () => sound.start(), { once: true });
setInterval(() => { const e = isoEnv(); sound.setContext({ weatherNow: e.weather, night: e.day < 0.4 }); }, 60000);
