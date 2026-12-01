/**
 * ============================================================================
 *  Confidentialité et conditions d'utilisation
 * ============================================================================
 *  Exigence CrazyGames : un jeu qui collecte des données personnelles au-delà
 *  des événements du SDK doit présenter une mention « Terms & Conditions » et/ou
 *  « Privacy Policy » aux nouveaux joueurs.
 *   • showLegalNotice() : bandeau discret au premier lancement (une seule fois).
 *   • openLegal()       : fenêtre complète, ouverte depuis le bandeau, ⚙️ Compte
 *                         ou tout élément [data-legal] (écran de connexion).
 *  Le texte existe en français et en anglais ; il n'est pas passé au traducteur
 *  automatique (data-noi18n) pour rester exact.
 * ============================================================================
 */
import { i18n } from './i18n/index.js';
import { openModal, closeModal } from './ui.js';
import { platform } from './platform/crazygames.js';

const CONTACT = 'jercat.bilman@gmail.com';
const UPDATED = { fr: '1er décembre 2026', en: 'December 1, 2026' };
const ACK_KEY = 'ardenval_legal_ok';
const VERSION = '2026-12-01';

const lang = () => (i18n.lang === 'fr' ? 'fr' : 'en');

const TEXT = {
  fr: {
    title: '📜 Confidentialité et conditions d’utilisation',
    notice: 'En jouant à Ardenval, vous acceptez les <a href="#" data-legal>conditions d’utilisation et la politique de confidentialité</a> : votre progression, votre pseudo et vos messages de chat sont enregistrés pour faire fonctionner le jeu.',
    read: 'Lire',
    ok: 'J’ai compris',
    close: 'Fermer',
    body: `
<p class="muted">Dernière mise à jour : ${UPDATED.fr}</p>

<h3>1. Qui sommes-nous ?</h3>
<p>Ardenval est un jeu gratuit créé et édité par <b>Jercat</b>, développeur indépendant (particulier). Contact : <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>

<h3>2. Politique de confidentialité</h3>
<p><b>Données enregistrées par le jeu</b> :</p>
<ul>
  <li><b>Compte</b> : sur CrazyGames, l’identifiant, le nom d’utilisateur et l’image de profil de votre compte CrazyGames (transmis par CrazyGames pour relier votre partie) ; sur le site du jeu, votre nom de seigneur et votre mot de passe, enregistré uniquement sous forme chiffrée (empreinte scrypt).</li>
  <li><b>Partie</b> : nom du royaume, progression, armée, alliances, rapports de combat, échanges au marché.</li>
  <li><b>Chat</b> : les messages que vous écrivez et votre pseudo, visibles par les autres joueurs. Seuls les 300 derniers messages de chaque canal sont conservés.</li>
  <li><b>Statistiques de jeu</b> : étapes du tutoriel, durée des sessions, vidéos récompensées demandées et regardées, plateforme utilisée. Elles servent uniquement à améliorer le jeu.</li>
  <li><b>Stockage sur votre appareil</b> : jeton de connexion, langue et réglages du son (stockage du navigateur ou module de sauvegarde de CrazyGames).</li>
  <li><b>Adresse IP</b> : utilisée un court instant, en mémoire, pour limiter les tentatives de connexion abusives ; elle n’est pas enregistrée.</li>
</ul>
<p><b>Pourquoi ?</b> Pour faire fonctionner le jeu (sauvegarde, multijoueur, classement, chat), le protéger (sécurité, modération du chat) et l’améliorer. Base légale : l’exécution du service que vous demandez en jouant, et l’intérêt légitime pour la sécurité et les statistiques.</p>
<p><b>Ce que nous ne faisons pas</b> : aucune vente ni location de vos données, aucune publicité ciblée par le jeu, aucun traceur publicitaire tiers. Sur CrazyGames, les éventuelles publicités vidéo sont fournies par CrazyGames, selon sa propre politique de confidentialité.</p>
<p><b>Prestataires techniques</b> : le serveur du jeu est hébergé par Vercel et la base de données par Supabase. Les polices d’écriture sont chargées depuis Google Fonts (votre navigateur contacte alors les serveurs de Google). Sur CrazyGames, la plateforme traite aussi des données selon ses propres règles.</p>
<p><b>Durée de conservation</b> : vos données sont conservées tant que votre partie existe. Elles sont supprimées sur simple demande.</p>
<p><b>Vos droits</b> : vous pouvez demander l’accès, la rectification ou la suppression de vos données, ou vous opposer à leur traitement, en écrivant à <a href="mailto:${CONTACT}">${CONTACT}</a> avec votre nom de seigneur. Vous pouvez aussi saisir la CNIL (<a href="https://www.cnil.fr" target="_blank" rel="noopener">cnil.fr</a>).</p>
<p><b>Mineurs</b> : si vous avez moins de 15 ans, demandez l’accord d’un parent avant de jouer avec un compte et d’utiliser le chat.</p>

<h3>3. Conditions d’utilisation</h3>
<ul>
  <li>Le jeu est gratuit. Il est fourni « en l’état » et peut évoluer, être interrompu ou s’arrêter.</li>
  <li><b>Règles de conduite</b> : restez courtois ; pas d’insultes, de harcèlement, de contenu haineux ou choquant ; ne partagez aucune information personnelle (adresse, téléphone, réseaux sociaux) ; pas de triche ni d’exploitation volontaire de bugs.</li>
  <li>Les messages et noms sont filtrés automatiquement. En cas d’abus, un message, un nom ou un compte peut être modifié ou supprimé.</li>
  <li>Les ressources, objets et récompenses du jeu n’ont aucune valeur réelle et ne peuvent pas être échangés contre de l’argent.</li>
  <li>Le jeu, ses textes, images et sons appartiennent à Jercat.</li>
  <li>Ces conditions sont soumises au droit français.</li>
</ul>`,
  },
  en: {
    title: '📜 Privacy Policy and Terms of Use',
    notice: 'By playing Ardenval, you accept the <a href="#" data-legal>Terms of Use and Privacy Policy</a>: your progress, nickname and chat messages are stored to run the game.',
    read: 'Read',
    ok: 'Got it',
    close: 'Close',
    body: `
<p class="muted">Last updated: ${UPDATED.en}</p>

<h3>1. Who are we?</h3>
<p>Ardenval is a free game created and published by <b>Jercat</b>, an independent developer (private individual). Contact: <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>

<h3>2. Privacy Policy</h3>
<p><b>Data stored by the game</b>:</p>
<ul>
  <li><b>Account</b>: on CrazyGames, the ID, username and profile picture of your CrazyGames account (sent by CrazyGames to link your game); on the game's website, your lord name and your password, stored only in encrypted form (scrypt hash).</li>
  <li><b>Game</b>: kingdom name, progress, army, alliances, battle reports, market trades.</li>
  <li><b>Chat</b>: the messages you write and your nickname, visible to other players. Only the last 300 messages of each channel are kept.</li>
  <li><b>Game statistics</b>: tutorial steps, session length, rewarded videos requested and watched, platform used. They are only used to improve the game.</li>
  <li><b>Storage on your device</b>: login token, language and sound settings (browser storage or CrazyGames' save module).</li>
  <li><b>IP address</b>: used briefly, in memory, to limit abusive login attempts; it is not stored.</li>
</ul>
<p><b>Why?</b> To run the game (saves, multiplayer, leaderboard, chat), to protect it (security, chat moderation) and to improve it. Legal basis: providing the service you request by playing, and legitimate interest for security and statistics.</p>
<p><b>What we don't do</b>: no selling or renting of your data, no targeted advertising by the game, no third-party ad trackers. On CrazyGames, any video ads are provided by CrazyGames under its own privacy policy.</p>
<p><b>Technical providers</b>: the game server is hosted by Vercel and the database by Supabase. Fonts are loaded from Google Fonts (your browser then contacts Google's servers). On CrazyGames, the platform also processes data under its own rules.</p>
<p><b>Retention</b>: your data is kept as long as your game exists. It is deleted on request.</p>
<p><b>Your rights</b>: you can request access to, correction or deletion of your data, or object to its processing, by writing to <a href="mailto:${CONTACT}">${CONTACT}</a> with your lord name. You can also contact the French data protection authority, the CNIL (<a href="https://www.cnil.fr" target="_blank" rel="noopener">cnil.fr</a>).</p>
<p><b>Minors</b>: if you are under 15, ask a parent's permission before playing with an account and using the chat.</p>

<h3>3. Terms of Use</h3>
<ul>
  <li>The game is free. It is provided "as is" and may change, be interrupted or stop.</li>
  <li><b>Code of conduct</b>: be polite; no insults, harassment, hateful or shocking content; do not share personal information (address, phone, social networks); no cheating or deliberate bug abuse.</li>
  <li>Messages and names are filtered automatically. In case of abuse, a message, a name or an account may be changed or deleted.</li>
  <li>In-game resources, items and rewards have no real value and cannot be exchanged for money.</li>
  <li>The game, its texts, images and sounds belong to Jercat.</li>
  <li>These terms are governed by French law.</li>
</ul>`,
  },
};

/** Fenêtre complète (confidentialité + conditions). */
export function openLegal() {
  const t = TEXT[lang()];
  openModal(`<div class="legal" data-noi18n><h2>${t.title}</h2>${t.body}
    <div class="row" style="justify-content:center;margin-top:1rem"><button class="btn btn-primary" data-legal-close>${t.close}</button></div></div>`, (root) => {
    root.querySelector('[data-legal-close]').addEventListener('click', closeModal);
  });
}

const acknowledged = () => { try { return platform.storage.get(ACK_KEY) === VERSION; } catch { return false; } };

/** Bandeau des nouveaux joueurs : affiché jusqu'à ce que le joueur clique « J'ai compris ». */
export function showLegalNotice() {
  if (acknowledged() || document.getElementById('legal-notice')) return;
  const t = TEXT[lang()];
  const bar = document.createElement('div');
  bar.id = 'legal-notice';
  bar.className = 'legal-notice';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', t.title.replace('📜 ', ''));
  bar.setAttribute('data-noi18n', '');
  bar.innerHTML = `<span>🛡️ ${t.notice}</span>
    <span class="legal-notice-actions"><button class="btn btn-sm btn-ghost" data-legal>${t.read}</button><button class="btn btn-sm btn-gold" data-legal-ok>${t.ok}</button></span>`;
  bar.querySelector('[data-legal-ok]').addEventListener('click', () => {
    try { platform.storage.set(ACK_KEY, VERSION); } catch { /* stockage indisponible : le bandeau reviendra */ }
    bar.remove();
  });
  document.body.appendChild(bar);
}

/** Tout élément [data-legal] (bandeau, écran de connexion, ⚙️ Compte) ouvre la fenêtre. */
export function bindLegalLinks() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-legal]');
    if (!el) return;
    e.preventDefault();
    openLegal();
  });
}
