/**
 * ============================================================================
 *  Intégration du SDK CrazyGames v3 (https://sdk.crazygames.com/crazygames-sdk-v3.js)
 * ============================================================================
 *  • init() puis environment : 'crazygames' (en ligne), 'local' (outil QA,
 *    fausses pubs) ou 'disabled' (site Vercel : aucune pub, aucun bouton vidéo).
 *  • game.loadingStart/Stop, gameplayStart/Stop (pendant les pubs et menus),
 *    happytime() lors des moments de joie (succès, niveau, coffre, victoire).
 *  • ad.requestAd('rewarded') UNIQUEMENT, toujours à l'initiative du joueur ;
 *    son coupé et jeu en pause pendant la vidéo ; adError (bloqueur de pub,
 *    pas de publicité disponible) → aucune récompense, message clair, nouvel
 *    essai possible ; 'adsDisabled' (Basic Launch…) → boutons vidéo masqués.
 *  • user : connexion automatique au compte CrazyGames, liaison de la partie
 *    invitée, pseudo et avatar CrazyGames ; écoute des connexions en cours de jeu.
 *  • settings : muteAudio, disableChat.
 *  • language() : langue du joueur (SDK → navigateur → anglais par défaut).
 *  • storage : sauvegarde locale ; sur CrazyGames, module Data du SDK
 *    (synchronisé avec le compte du joueur, prêt pour les sauvegardes cloud).
 *  • Hors CrazyGames (site Vercel, tests) : tout fonctionne en repli, sans pub.
 * ============================================================================
 */
const SDK = () => window.CrazyGames?.SDK;
let env = 'disabled';
let playing = false;
const listeners = { mute: [], chat: [], auth: [], ads: [] };
/**
 * Vidéos récompensées coupées par CrazyGames pour cette session.
 *  • window.ARDENVAL_REWARDED === false : build « Basic Launch » (CrazyGames
 *    désactive toutes les pubs et exige qu'aucun bouton vidéo sans effet ne
 *    soit visible — https://docs.crazygames.com/requirements/ads/).
 *  • code d'erreur officiel 'adsDisabled' renvoyé par requestAd (Basic Launch,
 *    mode Kids, hors ligne…) : filet de sécurité si le build est mal réglé.
 * Les autres échecs (bloqueur, pas de pub disponible, délai) ne masquent rien :
 * le joueur voit un message clair et peut réessayer plus tard.
 */
let rewardedOff = typeof window !== 'undefined' && window.ARDENVAL_REWARDED === false;

export const platform = {
  get enabled() { return env === 'crazygames' || env === 'local'; },
  get env() { return env; },
  /** Vrai si les boutons vidéo peuvent être proposés (SDK actif et pubs non désactivées par CrazyGames). */
  get adsAvailable() { return this.enabled && !rewardedOff; },
  /** Code du dernier échec de vidéo récompensée : 'adblock' | 'unfilled' | 'adCooldown' | 'adsDisabled' | 'other' | 'sdk'. */
  lastAdError: null,
  // ?disablechat=1 : simule le réglage CrazyGames « disableChat » (tests).
  settings: { muteAudio: false, disableChat: typeof location !== 'undefined' && /[?&]disablechat=1/i.test(location.search) },

  async init() {
    const sdk = SDK();
    if (!sdk) return false;
    try {
      await sdk.init();
      env = sdk.environment || 'disabled';
    } catch { env = 'disabled'; return false; }
    if (!this.enabled) return false;
    try {
      Object.assign(this.settings, sdk.game.settings || {});
      sdk.game.addSettingsChangeListener?.((s) => {
        Object.assign(this.settings, s);
        listeners.mute.forEach((f) => f(!!s.muteAudio));
        listeners.chat.forEach((f) => f(!!s.disableChat));
      });
      sdk.user?.addAuthListener?.((user) => listeners.auth.forEach((f) => f(user)));
    } catch { /* paramètres facultatifs */ }
    return true;
  },
  on(evt, fn) { listeners[evt]?.push(fn); },

  /** Vrai sur crazygames.com (et dans l'outil de test local du SDK). */
  get isCrazyGames() { return this.enabled; },

  /** Informations système du SDK (null hors CrazyGames). */
  systemInfo() { try { return this.enabled ? SDK().user?.systemInfo || null : null; } catch { return null; } },

  /**
   * Langue du joueur : 'en' ou 'fr'. Ordre : choix enregistré du joueur,
   * paramètre d'adresse ?lang=, langue du SDK, langue du navigateur ;
   * anglais par défaut (exigence CrazyGames).
   */
  language() {
    const pick = (l) => (String(l || '').toLowerCase().startsWith('fr') ? 'fr' : String(l || '').toLowerCase().startsWith('en') ? 'en' : null);
    try { const saved = pick(localStorage.getItem('ardenval_lang')); if (saved) return saved; } catch { /* stockage indisponible */ }
    try { const q = pick(new URLSearchParams(location.search).get('lang')); if (q) return q; } catch { /* ignoré */ }
    const info = this.systemInfo();
    if (info) return pick(info.locale) || 'en';
    for (const l of navigator.languages || [navigator.language]) { const p = pick(l); if (p) return p; }
    return 'en';
  },
  /** true si le joueur a choisi sa langue lui-même (réglages ou ?lang=). */
  explicitLanguage() {
    try { if (localStorage.getItem('ardenval_lang')) return true; } catch { /* ignoré */ }
    try { return !!new URLSearchParams(location.search).get('lang'); } catch { return false; }
  },
  setLanguage(l) { try { localStorage.setItem('ardenval_lang', l === 'fr' ? 'fr' : 'en'); } catch { /* ignoré */ } },

  /**
   * Stockage clé → valeur. Sur CrazyGames : module Data du SDK (lié au compte,
   * futures sauvegardes cloud) ; ailleurs : localStorage ; en dernier recours :
   * mémoire. N'échoue jamais.
   */
  storage: {
    mem: new Map(),
    get(k) {
      try { if (platform.enabled && SDK().data) { const v = SDK().data.getItem(k); if (v !== null && v !== undefined) return v; } } catch { /* repli */ }
      try { const v = localStorage.getItem(k); if (v !== null) return v; } catch { /* repli */ }
      return this.mem.has(k) ? this.mem.get(k) : null;
    },
    set(k, v) {
      this.mem.set(k, String(v));
      try { if (platform.enabled && SDK().data) SDK().data.setItem(k, String(v)); } catch { /* repli */ }
      try { localStorage.setItem(k, String(v)); } catch { /* repli */ }
    },
    remove(k) {
      this.mem.delete(k);
      try { if (platform.enabled && SDK().data) SDK().data.removeItem(k); } catch { /* repli */ }
      try { localStorage.removeItem(k); } catch { /* repli */ }
    },
  },

  /** Bloqueur de publicité détecté (false hors CrazyGames). */
  async hasAdblock() { try { return this.enabled ? !!(await SDK().ad.hasAdblock()) : false; } catch { return false; } },

  /**
   * Publicité de mi-partie (réservée pour plus tard : le jeu n'en affiche
   * aucune aujourd'hui, seulement des vidéos récompensées choisies par le joueur).
   */
  midgame() { return Promise.resolve(false); },

  /**
   * Type d'appareil : 'desktop' | 'tablet' | 'mobile'. Sur CrazyGames, on
   * utilise l'information système du SDK (exigence : pas de détection du
   * toucher) ; ailleurs, le type de pointeur principal du navigateur.
   */
  deviceType() {
    try { if (this.enabled) { const t = SDK().user?.systemInfo?.device?.type; if (t) return t; } } catch { /* SDK indisponible */ }
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (!coarse) return 'desktop';
    return Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'mobile';
  },
  get touchControls() { return this.deviceType() !== 'desktop'; },

  loadingStart() { try { if (this.enabled) SDK().game.loadingStart(); } catch { /* ignoré */ } },
  loadingStop() { try { if (this.enabled) SDK().game.loadingStop(); } catch { /* ignoré */ } },
  gameplayStart() { if (playing) return; playing = true; try { if (this.enabled) SDK().game.gameplayStart(); } catch { /* ignoré */ } },
  gameplayStop() { if (!playing) return; playing = false; try { if (this.enabled) SDK().game.gameplayStop(); } catch { /* ignoré */ } },
  happytime() { try { if (this.enabled) SDK().game.happytime(); } catch { /* ignoré */ } },

  /** Compte CrazyGames connecté (ou null pour un invité CrazyGames). */
  async getUser() {
    try { if (!this.enabled || !SDK().user?.isUserAccountAvailable) return null; return await SDK().user.getUser(); } catch { return null; }
  },
  async getUserToken() { try { return await SDK().user.getUserToken(); } catch { return null; } },
  async showAuthPrompt() { try { return await SDK().user.showAuthPrompt(); } catch { return null; } },

  /**
   * Publicité récompensée. Résout true si la vidéo a été regardée jusqu'au bout,
   * false sinon (jamais d'exception) ; la raison est dans platform.lastAdError.
   * hooks.onStart / onEnd : couper le son, mettre en pause.
   */
  rewarded(hooks = {}) {
    return new Promise((resolve) => {
      this.lastAdError = null;
      if (!this.adsAvailable) { this.lastAdError = this.enabled ? 'adsDisabled' : 'sdk'; resolve(false); return; }
      const wasPlaying = playing;
      let done = false;
      const finish = (ok, err) => {
        if (done) return; done = true;
        if (!ok) {
          this.lastAdError = ['adblock', 'unfilled', 'adCooldown', 'adsDisabled'].includes(err) ? err : 'other';
          // Pubs désactivées par CrazyGames : plus aucun bouton vidéo pour cette session.
          if (err === 'adsDisabled' && !rewardedOff) { rewardedOff = true; listeners.ads.forEach((f) => { try { f(false); } catch { /* ignoré */ } }); }
        }
        try { hooks.onEnd?.(ok, err); } catch { /* ignoré */ }
        if (wasPlaying) this.gameplayStart();
        resolve(ok);
      };
      try {
        SDK().ad.requestAd('rewarded', {
          adStarted: () => { this.gameplayStop(); hooks.onStart?.(); },
          adFinished: () => finish(true),
          adError: (e) => finish(false, e?.code || 'other'),
        });
      } catch (e) { finish(false, e?.code || 'other'); }
    });
  },
};
