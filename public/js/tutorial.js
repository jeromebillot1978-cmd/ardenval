/**
 * Tutoriel interactif : met en lumière les zones clés de l'interface.
 * S'affiche automatiquement à la première partie ; rejouable via « ❔ ».
 */
const STEPS = [
  { title: 'Bienvenue, Seigneur !', text: 'La Brume ronge les terres d’Ardenval. Ce guide vous présente l’essentiel en une minute ; relancez-le à tout moment avec ❔.' },
  { target: '.xp', title: 'Niveau du royaume (1 → 100)', text: 'Construire, explorer, combattre, résoudre des énigmes et accomplir des quêtes rapporte de l’XP. Chaque niveau renforce votre héros et débloque des niveaux d’Hôtel de ville.' },
  { target: '#resbar', title: 'Vos ressources', text: 'Bois, pierre, nourriture, fer, or et cristal sont produits en continu, même hors-ligne (jusqu’à 8 h). La barre montre le remplissage des entrepôts.' },
  { target: '#iso', view: 'kingdom', title: 'Votre royaume', text: 'Voici votre royaume en vue isométrique : habitants, saisons, météo et cycle jour/nuit réels. Les bâtiments grandissent aux niveaux 10 et 20. Touchez-en un pour l’améliorer.' },
  { target: '[data-building="sawmill"]', view: 'kingdom', title: 'Construire', text: 'Commencez par la Scierie, puis la Carrière. Les bâtiments ne peuvent dépasser l’Hôtel de ville que d’un niveau.' },
  { target: '[data-view="quests"]', title: 'Quêtes', text: '30 chapitres d’histoire en deux livres, 10 quêtes secondaires aux récompenses uniques et 3 défis par jour. Une pastille dorée signale une récompense à réclamer.' },
  { target: '[data-view="hero"]', title: 'Votre héros', text: 'Il gagne des niveaux (jusqu’à 100), apprend des compétences, porte un équipement trouvé ou forgé et se personnalise. La Taverne permet d’en recruter d’autres.' },
  { target: '[data-view="research"]', title: 'Recherche', text: '32 technologies en 4 branches : économie, militaire, exploration et arcanes. Construisez l’Académie (Hôtel de ville niv. 3).' },
  { target: '[data-view="army"]', title: 'Armée et héros', text: 'Neuf unités : paysans, archers, guerriers, lanciers, cavaliers, mages, catapultes et deux unités légendaires. Respectez le triangle tactique et emmenez votre héros : son aura renforce toute l’armée.' },
  { target: '[data-view="map"]', title: 'La grande carte', text: '41 × 41 cases dans la brume : mines, donjons, châteaux ennemis, royaumes alliés, boss légendaires et Pierres des énigmes. Le chiffre sur un lieu indique son niveau. Ruines, donjons, châteaux et boss se jouent aussi en mode action : votre héros court, saute et frappe !' },
  { target: '[data-view="adventure"]', title: 'Aventure (mode action)', text: 'Ici, vous incarnez votre héros en vue de côté : courez, sautez, frappez ! Les Catacombes du château sont jouables dès maintenant.' },
  { target: '[data-view="world"]', title: 'Le monde partagé', text: 'Titans communs à tous les joueurs, provinces disputées entre alliances et guerres entre royaumes. Rejoignez une alliance et discutez dans le Chat !' },
  { target: '#btn-bell', title: 'Restez vigilant', text: 'Festivals, catastrophes, marchands, raids : tout arrive ici. Quand un raid est annoncé, vous avez 2 minutes pour vous préparer.' },
  { title: 'À vous de régner !', text: 'Votre partie est sauvegardée automatiquement. Première mission : améliorez la Scierie au niveau 2. Bonne conquête !' },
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
