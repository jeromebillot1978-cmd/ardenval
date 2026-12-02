/**
 * ============================================================================
 *  Intégration du Playgama Bridge SDK (https://bridge.playgama.com/v2/stable/playgama-bridge.js)
 * ============================================================================
 *  Même interface que platform/crazygames.js : le build « playgama »
 *  (npm run build:playgama) remplace l'un par l'autre, le reste du jeu ne change pas.
 *
 *  • init() : bridge.initialize() avant le reste du jeu ; la page reste masquée
 *    jusque-là (classe pg-boot posée par le build).
 *  • Langue : choix du joueur, sinon bridge.platform.language, sinon anglais.
 *  • Appareil : bridge.device.type (jamais de détection du toucher).
 *  • Son et pause imposés par la plateforme (pubs, onglet caché) :
 *    événements AUDIO_STATE_CHANGED et PAUSE_STATE_CHANGED → écouteurs « mute ».
 *  • loadingStop() : premier écran jouable → message game_ready.
 *  • Vidéos récompensées : récompense uniquement dans l'état « rewarded ».
 *  • Pas de compte Playgama : partie invitée automatique (aucune connexion imposée).
 *  • La partie est sauvegardée sur le serveur d'Ardenval (API en CORS ouvert).
 * ============================================================================
 */
const B = () => (typeof window !== 'undefined' ? window.bridge : undefined);
let ready = false;
let playing = false;
let audioOff = false;
let pausedByPlatform = false;
const listeners = { mute: [], chat: [], auth: [], ads: [] };
const emitMute = () => listeners.mute.forEach((f) => { try { f(audioOff || pausedByPlatform); } catch { /* ignoré */ } });

export const platform = {
  get enabled() { return ready; },
  get env() { return ready ? 'playgama' : 'disabled'; },
  get adsAvailable() { return ready && !!B().advertisement.isRewardedSupported; },
  lastAdError: null,
  settings: { muteAudio: false, disableChat: false },

  async init() {
    const b = B();
    if (b) {
      try { await b.initialize(); ready = true; } catch { ready = false; }
    }
    document.documentElement.classList.remove('pg-boot');
    if (!ready) return false;
    try {
      audioOff = b.platform.isAudioEnabled === false;
      this.settings.muteAudio = audioOff;
      b.platform.on(b.EVENT_NAME.AUDIO_STATE_CHANGED, (on) => { audioOff = !on; this.settings.muteAudio = audioOff || pausedByPlatform; emitMute(); });
      b.platform.on(b.EVENT_NAME.PAUSE_STATE_CHANGED, (p) => {
        pausedByPlatform = !!p;
        this.settings.muteAudio = audioOff || pausedByPlatform;
        emitMute();
        if (p) this.gameplayStop(); else this.gameplayStart();
      });
    } catch { /* événements facultatifs */ }
    return true;
  },
  on(evt, fn) { listeners[evt]?.push(fn); },

  /** Les textes « compte CrazyGames » ne s'affichent pas sur Playgama. */
  get isCrazyGames() { return false; },
  systemInfo() { return null; },

  language() {
    const pick = (l) => (String(l || '').toLowerCase().startsWith('fr') ? 'fr' : String(l || '').toLowerCase().startsWith('en') ? 'en' : null);
    try { const saved = pick(localStorage.getItem('ardenval_lang')); if (saved) return saved; } catch { /* stockage indisponible */ }
    if (ready) return pick(B().platform.language) || 'en';
    return 'en';
  },
  explicitLanguage() {
    try { return !!localStorage.getItem('ardenval_lang'); } catch { return false; }
  },
  setLanguage(l) { try { localStorage.setItem('ardenval_lang', l === 'fr' ? 'fr' : 'en'); } catch { /* ignoré */ } },

  /** Petits réglages locaux (la partie elle-même est sur le serveur). N'échoue jamais. */
  storage: {
    mem: new Map(),
    get(k) {
      try { const v = localStorage.getItem(k); if (v !== null) return v; } catch { /* repli */ }
      return this.mem.has(k) ? this.mem.get(k) : null;
    },
    set(k, v) {
      this.mem.set(k, String(v));
      try { localStorage.setItem(k, String(v)); } catch { /* repli */ }
    },
    remove(k) {
      this.mem.delete(k);
      try { localStorage.removeItem(k); } catch { /* repli */ }
    },
  },

  async hasAdblock() { return false; },

  /** Interstitiel à une pause naturelle ; le Bridge décide de la fréquence. Résout toujours. */
  midgame() {
    return new Promise((resolve) => {
      const b = B();
      if (!ready || !b.advertisement.isInterstitialSupported) { resolve(false); return; }
      let done = false, opened = false;
      const finish = (ok) => {
        if (done) return; done = true; clearTimeout(timer);
        try { b.advertisement.off(b.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState); } catch { /* ignoré */ }
        resolve(ok);
      };
      const onState = (st) => { if (st === 'opened') opened = true; if (st === 'closed') finish(true); if (st === 'failed') finish(false); };
      const timer = setTimeout(() => { if (!opened) finish(false); }, 3000);
      try { b.advertisement.on(b.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState); b.advertisement.showInterstitial(); } catch { finish(false); }
    });
  },

  deviceType() {
    try { if (ready) { const t = B().device.type; if (t === 'mobile' || t === 'tablet') return t; return 'desktop'; } } catch { /* repli */ }
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (!coarse) return 'desktop';
    return Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'mobile';
  },
  get touchControls() { return this.deviceType() !== 'desktop'; },

  loadingStart() { try { if (ready) B().setGameLoadingProgress(10); } catch { /* ignoré */ } },
  /** Royaume affiché et jouable : on prévient la plateforme. */
  loadingStop() {
    try { if (ready) { B().setGameLoadingProgress(100); B().platform.sendMessage('game_ready'); } } catch { /* ignoré */ }
  },
  gameplayStart() { playing = true; },
  gameplayStop() { playing = false; },
  happytime() { try { if (ready) B().platform.sendMessage('player_got_achievement'); } catch { /* ignoré */ } },

  async getUser() { return null; },
  async getUserToken() { return null; },
  async showAuthPrompt() { return null; },

  /**
   * Vidéo récompensée. Résout true seulement si l'état « rewarded » a été atteint.
   * hooks.onStart / onEnd : couper le son, mettre en pause.
   */
  rewarded(hooks = {}) {
    return new Promise((resolve) => {
      this.lastAdError = null;
      if (!this.adsAvailable) { this.lastAdError = ready ? 'adsDisabled' : 'sdk'; resolve(false); return; }
      const b = B();
      let rewarded = false, started = false, done = false;
      const finish = () => {
        if (done) return; done = true;
        try { b.advertisement.off(b.EVENT_NAME.REWARDED_STATE_CHANGED, onState); } catch { /* ignoré */ }
        if (!rewarded) this.lastAdError = started ? 'other' : 'unfilled';
        try { hooks.onEnd?.(rewarded); } catch { /* ignoré */ }
        resolve(rewarded);
      };
      const onState = (st) => {
        if (st === 'opened' && !started) { started = true; try { hooks.onStart?.(); } catch { /* ignoré */ } }
        if (st === 'rewarded') rewarded = true;
        if (st === 'closed' || st === 'failed') finish();
      };
      try { b.advertisement.on(b.EVENT_NAME.REWARDED_STATE_CHANGED, onState); b.advertisement.showRewarded(); }
      catch { finish(); }
    });
  },
};
