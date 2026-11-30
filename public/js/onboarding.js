/**
 * ============================================================================
 *  Tutoriel guidé des premières minutes (≈ 60 s, piloté par le serveur)
 * ============================================================================
 *   1. 🎁 Cadeau de bienvenue              → première récompense en < 10 s
 *   2. ⚔️ Combat JOUABLE (héros contre 3 brigands, vue de côté) → < 15 s
 *   3. 🪚 Construction guidée de la Scierie → terminée en 2 s
 *   4. 🏹 Recrutement de 5 archers          → caserne déjà construite
 *   5. ❓ Première énigme                   → < 90 s
 *   6. 🧰 Coffre du débutant + objet rare
 *  Une carte « coach » en bas d'écran, gros boutons, flèche lumineuse sur
 *  l'élément à toucher. Aucun survol nécessaire. « Passer » toujours visible.
 * ============================================================================
 */
import { platform } from './platform/crazygames.js';
import { esc, openModal, closeModal, rewardHTML } from './ui.js';
import { rewardReveal, confetti, trackClient } from './rewards.js';

let api = null;   // { ctx, go, showBattle }
let busy = false;
let lastStep = null;

const STEPS = {
  gift: { icon: '🎁', title: 'Bienvenue, Seigneur !', text: 'Le conseil du royaume vous offre un cadeau pour bien commencer.', button: 'Ouvrir le cadeau' },
  build: { icon: '🪚', title: 'Construisez !', text: 'Améliorez la Scierie : le chantier ne dure que quelques secondes.', button: 'Améliorer la Scierie', view: 'kingdom', target: '[data-building="sawmill"] [data-action="build"]' },
  recruit: { icon: '🏹', title: 'Levez une armée', text: 'Recrutez 5 archers à la Caserne.', button: 'Recruter 5 archers', view: 'army', target: '[data-unit="archer"] [data-action="recruit"]' },
  battle: { icon: '⚔️', title: 'Des pillards aux portes !', text: 'Trois brigands attaquent le château. Prenez le contrôle de votre héros et repoussez-les !', button: '⚔️ Combattre !', alt: 'Combat automatique' },
  riddle: { icon: '❓', title: 'La Pierre des énigmes', text: 'Un gardien pose une question. Bonne réponse : cristal et or !', button: 'Écouter l’énigme' },
  chest: { icon: '🧰', title: 'Coffre du débutant', text: 'Bravo ! Ouvrez votre coffre : ressources, cristal et une arme rare.', button: 'Ouvrir le coffre' },
};

function coach() {
  let el = document.getElementById('coach');
  if (!el) {
    el = document.createElement('div');
    el.id = 'coach';
    el.className = 'coach';
    document.body.appendChild(el);
    el.addEventListener('click', onClick);
  }
  return el;
}
function hide() { document.getElementById('coach')?.remove(); document.querySelectorAll('.coach-target').forEach((x) => x.classList.remove('coach-target')); }

/** Appelé à chaque mise à jour de l'état. */
export function updateOnboarding(g) {
  const ob = g?.onboarding;
  if (!api || !ob || ob.done || !ob.name || document.body.classList.contains('action-open')) { hide(); return; }
  const s = STEPS[ob.name];
  const total = Object.keys(STEPS).length;
  if (lastStep !== ob.name) { lastStep = ob.name; trackClient('tutorial_view', ob.name); if (s.view && api.view() !== s.view) api.go(s.view); }
  const el = coach();
  const job = ob.name === 'build' && g.queue.find((q) => q.building === 'sawmill');
  const btn = job ? `<button class="btn btn-lg" disabled>⏳ Chantier en cours… <b data-countdown="${job.end}">${job.remaining} s</b></button>` : `<button class="btn btn-gold btn-lg" data-coach="go">${s.button}</button>`;
  el.innerHTML = `<div class="coach-card">
      <div class="coach-icon">${s.icon}</div>
      <div class="coach-body"><div class="coach-step">Étape ${ob.step + 1} / ${total}</div><b>${s.title}</b><p>${s.text}</p></div>
      <div class="coach-actions">${btn}
      ${s.alt && !job ? `<button class="btn btn-sm" data-coach="auto">${s.alt}</button>` : ''}
      <button class="btn btn-ghost btn-sm" data-coach="skip">Passer</button></div>
      <div class="coach-progress"><i style="width:${(ob.step / total) * 100}%"></i></div></div>`;
  // Flèche lumineuse sur l'élément à toucher (après le rendu de la vue).
  requestAnimationFrame(() => {
    document.querySelectorAll('.coach-target').forEach((x) => x.classList.remove('coach-target'));
    if (s.target) { const t = document.querySelector(s.target); if (t) t.classList.add('coach-target'); }
  });
}

async function onClick(e) {
  const b = e.target.closest('[data-coach]');
  if (!b || busy) return;
  const g = api.ctx.game();
  const name = g.onboarding?.name;
  busy = true;
  try {
    if (b.dataset.coach === 'skip') { await api.ctx.act('/game/onboarding', { action: 'skip' }); hide(); return; }
    switch (name) {
      case 'gift': {
        const out = await api.ctx.act('/game/onboarding', { action: 'claim' });
        if (out) { platform.happytime(); rewardReveal('🎁 Cadeau de bienvenue', out.result.reward, null, '', { chest: true }); }
        break;
      }
      case 'build': {
        if (api.view() !== 'kingdom') api.go('kingdom');
        if (!g.queue.some((q) => q.building === 'sawmill')) await api.ctx.act('/game/build', { building: 'sawmill' });
        document.querySelector('[data-building="sawmill"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      }
      case 'recruit': {
        if (api.view() !== 'army') api.go('army');
        await api.ctx.act('/game/recruit', { unit: 'archer', count: 5 });
        break;
      }
      case 'battle': {
        // Repli accessible : bataille automatique (sans contrôle du héros).
        if (b.dataset.coach === 'auto') {
          const out = await api.ctx.act('/game/onboarding', { action: 'battle' });
          if (out?.result?.battle) { platform.happytime(); api.showBattle(out.result.battle); }
          break;
        }
        const out = await api.ctx.act('/game/onboarding', { action: 'battle-start' });
        const run = out?.result?.run;
        if (!run) break;
        hide();
        api.ctx.pausePolling?.(true);
        trackClient('tutorial_fight', 'start');
        (await import('./action/index.js')).startActionRun(run, async (res) => {
          api.ctx.pausePolling?.(false);
          const end = await api.ctx.act('/game/onboarding', { action: 'battle-end', runId: run.id, won: !!res.won, kills: res.kills });
          const r = end?.result;
          if (r?.won) {
            platform.happytime(); confetti();
            trackClient('tutorial_fight', 'win');
            rewardReveal('🏆 Première victoire !', r.loot, null, `<p class="muted">Les pillards fuient en ${r.time} s ! Construisez maintenant votre royaume pour lever une armée.</p>`);
          } else {
            trackClient('tutorial_fight', 'retry');
            openModal(`<h2>${res.retreat ? '🏳️ Retraite' : '💪 Encore un effort !'}</h2><p>Avancez avec <b>→</b> (ou ▶) et frappez avec <b>J / X</b> (ou ⚔️). Les brigands sont lents : frappez-les avant qu’ils ne frappent.</p>
              <div class="row" style="justify-content:flex-end"><button class="btn btn-primary" data-close>Réessayer</button></div>`, (r2) => r2.querySelector('[data-close]').addEventListener('click', closeModal));
          }
          updateOnboarding(api.ctx.game());
        });
        break;
      }
      case 'riddle': {
        const out = await api.ctx.act('/game/onboarding', { action: 'riddle-open' });
        if (out?.result?.quiz) riddle(out.result.quiz);
        break;
      }
      case 'chest': {
        const out = await api.ctx.act('/game/onboarding', { action: 'claim' });
        if (out) {
          platform.happytime();
          rewardReveal('🧰 Coffre du débutant', out.result.reward, out.result.item,
            '<p class="muted">Vous savez combattre, construire, recruter et répondre aux énigmes. Suivez maintenant l’<b>objectif</b> affiché en haut de l’écran : il vous guide pas à pas.</p>', { chest: true });
          hide();
          api.go('kingdom');
        }
        break;
      }
      default: break;
    }
  } finally { busy = false; }
}

function riddle(q) {
  openModal(`<h2>❓ ${esc(q.category)} · facile</h2><p class="quiz-q">${esc(q.question)}</p>
    <div class="quiz-choices">${q.choices.map((c) => `<button class="btn btn-lg" data-ans="${esc(c)}">${esc(c)}</button>`).join('')}</div>`, (root) => {
    root.querySelectorAll('[data-ans]').forEach((btn) => btn.addEventListener('click', async () => {
      closeModal();
      const out = await api.ctx.act('/game/onboarding', { action: 'riddle-answer', answer: btn.dataset.ans });
      const a = out?.result?.answer;
      if (!a) return;
      if (a.correct) { confetti(); platform.happytime(); }
      openModal(`<h2>${a.correct ? '✅ Bonne réponse !' : '❌ Pas tout à fait…'}</h2><p>Réponse : <b>${esc(a.answer)}</b>. ${esc(a.why || '')}</p><p>${rewardHTML(a.reward)}</p>
        <button class="btn btn-primary" data-close>Continuer</button>`, (r2) => r2.querySelector('[data-close]').addEventListener('click', closeModal));
    }));
  });
}

export function initOnboarding(deps) { api = deps; }
