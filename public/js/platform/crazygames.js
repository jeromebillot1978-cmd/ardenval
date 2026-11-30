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
 *    pas de publicité disponible) → aucune récompense, message clair.
 *  • user : connexion automatique au compte CrazyGames, liaison de la partie
 *    invitée, pseudo et avatar CrazyGames ; écoute des connexions en cours de jeu.
 *  • settings : muteAudio, disableChat.
 * ============================================================================
 */
const SDK = () => window.CrazyGames?.SDK;
let env = 'disabled';
let playing = false;
const listeners = { mute: [], chat: [], auth: [] };

export const platform = {
  get enabled() { return env === 'crazygames' || env === 'local'; },
  get env() { return env; },
  get adsAvailable() { return this.enabled; },
  settings: { muteAudio: false, disableChat: false },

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
   * Publicité récompensée. Résout true si la vidéo a été regardée jusqu'au bout.
   * hooks.onStart / onEnd : couper le son, mettre en pause.
   */
  rewarded(hooks = {}) {
    return new Promise((resolve) => {
      if (!this.enabled) { resolve(false); return; }
      const wasPlaying = playing;
      let done = false;
      const finish = (ok, err) => {
        if (done) return; done = true;
        hooks.onEnd?.(ok, err);
        if (wasPlaying) this.gameplayStart();
        resolve(ok);
      };
      try {
        SDK().ad.requestAd('rewarded', {
          adStarted: () => { this.gameplayStop(); hooks.onStart?.(); },
          adFinished: () => finish(true),
          adError: (e) => finish(false, e?.code || e?.message || String(e || 'erreur')),
        });
      } catch (e) { finish(false, e?.message || 'sdk'); }
    });
  },
};
