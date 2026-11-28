/**
 * Tutoriel interactif : met en lumière les zones clés de l'interface.
 * S'affiche automatiquement à la première partie ; rejouable via « ❔ ».
 */
const STEPS = [
  { title: 'Bienvenue, Seigneur !', text: 'Ardenval vous appartient. Ce court guide vous présente l’essentiel en une minute. Vous pourrez le relancer à tout moment avec le bouton ❔.' },
  { target: '#resbar', title: 'Vos ressources', text: 'Bois, pierre, nourriture et or sont produits automatiquement, même quand vous êtes absent (jusqu’à 8 h). La barre indique le remplissage de vos entrepôts et la production par minute.' },
  { target: '[data-building="sawmill"]', view: 'kingdom', title: 'Construire et améliorer', text: 'Chaque bâtiment a 10 niveaux. Commencez par améliorer la Scierie, puis construisez la Carrière. Les autres bâtiments ne peuvent dépasser l’Hôtel de ville que d’un niveau : pensez à l’améliorer.' },
  { target: '#population-panel', view: 'kingdom', title: 'Votre population', text: 'Les habitants paient l’impôt et deviennent vos soldats. Gardez une production de nourriture positive : sans elle, les troupes désertent !' },
  { target: '[data-view="quests"]', title: 'Quêtes', text: 'Suivez la quête principale pour être guidé pas à pas et gagner de belles récompenses. Trois quêtes du jour sont renouvelées chaque matin.' },
  { target: '[data-view="army"]', title: 'Armée', text: 'Construisez la Caserne pour recruter Paysans, Archers, Épéistes puis Chevaliers. La forge améliore leurs statistiques.' },
  { target: '[data-view="map"]', title: 'La carte', text: 'Explorez la brume case par case : gisements à collecter, villages à rallier, ruines à fouiller et camps de brigands à détruire.' },
  { target: '#btn-bell', title: 'Restez vigilant', text: 'Événements aléatoires, raids ennemis, constructions terminées : tout arrive ici en temps réel. Quand un raid est annoncé, vous avez 2 minutes pour vous préparer.' },
  { title: 'À vous de régner !', text: 'Votre partie est sauvegardée automatiquement sur le serveur à chaque action. Première mission : améliorez la Scierie au niveau 2. Bonne conquête !' },
];

let i = 0;
let onDone = null;
let goView = null;

function place() {
  const step = STEPS[i];
  const spot = document.getElementById('tuto-spot');
  const card = document.getElementById('tuto-card');
  if (step.view && goView) goView(step.view);

  card.innerHTML = `
    <div class="tuto-steps">Étape ${i + 1} / ${STEPS.length}</div>
    <h3>${step.title}</h3><p>${step.text}</p>
    <div class="row">
      <button class="btn btn-sm" data-t="skip">Passer</button><span class="spacer"></span>
      ${i > 0 ? '<button class="btn btn-sm" data-t="prev">Retour</button>' : ''}
      <button class="btn btn-sm btn-primary" data-t="next">${i === STEPS.length - 1 ? 'Commencer' : 'Suivant'}</button>
    </div>`;

  // Laisse le temps à la vue de s'afficher avant de mesurer la cible.
  requestAnimationFrame(() => {
    const el = step.target && [...document.querySelectorAll(step.target)].find((e) => e.offsetParent !== null);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      const pad = 6;
      Object.assign(spot.style, { display: 'block', left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
      const cw = card.offsetWidth, ch = card.offsetHeight;
      let top = r.bottom + 14;
      if (top + ch > innerHeight - 10) top = Math.max(10, r.top - ch - 14);
      const left = Math.min(Math.max(10, r.left + r.width / 2 - cw / 2), innerWidth - cw - 10);
      Object.assign(card.style, { left: `${left}px`, top: `${top}px`, transform: 'none' });
    } else {
      Object.assign(spot.style, { display: 'block', left: '50%', top: '50%', width: '0px', height: '0px' });
      Object.assign(card.style, { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' });
    }
  });
}

function close() {
  document.getElementById('tuto').hidden = true;
  removeEventListener('resize', place);
  if (onDone) onDone();
}

/** Lance le tutoriel. */
export function startTutorial({ go, done }) {
  i = 0;
  goView = go;
  onDone = done;
  const box = document.getElementById('tuto');
  box.hidden = false;
  box.onclick = (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (!t) return;
    if (t === 'skip') return close();
    if (t === 'prev') i = Math.max(0, i - 1);
    if (t === 'next') { if (i === STEPS.length - 1) return close(); i += 1; }
    place();
  };
  addEventListener('resize', place);
  place();
}
