/**
 * ============================================================================
 *  Vue « Exploration » : progression de la carte, régions, paliers,
 *  journal de découvertes, activités du jour et titres honorifiques
 * ============================================================================
 */
import { REGIONS, REGION_BOSSES } from '/shared/content/regions.js';
import { formatDuration } from '/shared/rules.js';
import { creatureSVG } from '../art/index.js';
import { adButton } from '../rewards.js';
import { fmt, esc } from '../ui.js';
import { locale } from '../i18n/index.js';

const time = (t) => {
  const d = new Date(t);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay ? d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
};

const rewardLabel = (r) => {
  const out = [];
  if (r.gold) out.push('🪙 or'); if (r.crystal) out.push('💎 cristal'); if (r.scouts) out.push(`🧭 +${r.scouts} éclaireurs`);
  if (r.item) out.push(`🎁 objet ${({ rare: 'rare', epic: 'épique', legendary: 'légendaire' })[r.item]}`);
  if (r.relic) out.push('🏺 relique'); if (r.title) out.push(`👑 « ${r.title} »`); if (r.hero) out.push(`🦸 ${r.hero.name}`); if (r.artefact) out.push('🌟 artefact');
  return out.join(' · ');
};

export function render(g) {
  const e = g.exploration;
  if (!e) return '<p class="muted">Chargement…</p>';
  const next = e.milestones.find((m) => !m.done);
  const scoutsBar = Math.round((Math.min(e.scouts, e.scoutsMax) / e.scoutsMax) * 100);
  const regions = e.regions.map((r) => {
    const R = REGIONS[r.id];
    const rb = REGION_BOSSES[r.id];
    return `<div class="region-card ${r.done ? 'done' : ''} ${r.seen ? '' : 'unseen'}" style="--rc:${R.color}">
      <div class="region-top"><span class="region-ico">${R.icon}</span><div><b>${r.seen ? R.name : 'Région inconnue'}</b><small>Niveaux ${R.levels[0]}–${R.levels[1]}</small></div>${r.done ? '<span class="pill gold">🏅 Conquise</span>' : ''}</div>
      <div class="bar"><i style="width:${r.pct}%;background:${R.color}"></i><span>${r.pct} % exploré</span></div>
      ${r.seen ? `<p class="muted region-amb">${esc(R.ambiance)}</p>` : '<p class="muted region-amb">Repoussez la brume pour découvrir cette région.</p>'}
      <div class="region-meta">
        <span title="Boss de région">${creatureSVG(rb.portrait, 28)} ${r.bossKills ? `<b class="ok">${esc(rb.name)} ×${r.bossKills}</b>` : `<span class="muted">${r.seen ? esc(rb.name) : '???'} · niv. ${rb.level}</span>`}</span>
        <span>🏛️ ${r.landmarks.found}/${r.landmarks.total} lieux · ${r.landmarks.cleared} accomplis</span>
      </div>
      <small class="muted">Conquête (85 % + boss) : ${rewardLabel(R.completion)}</small>
    </div>`;
  }).join('');
  const milestones = e.milestones.map((m) => `<div class="ms ${m.done ? 'on' : ''}" style="left:${m.pct}%"><i></i><span>${m.pct} %</span></div>`).join('');
  const journal = e.journal.length
    ? e.journal.map((j) => `<li><span class="ch-icon">${j.icon}</span><div><div class="ch-date">${time(j.at)}${j.region ? ` · ${REGIONS[j.region].icon} ${REGIONS[j.region].name}` : ''}</div><div>${esc(j.text)}</div></div></li>`).join('')
    : '<li class="muted">Votre journal est vide : explorez la brume pour écrire vos premières pages.</li>';
  const d = e.daily;
  return `<div class="section-head"><div><h2>🧭 Exploration</h2><p>Repoussez la brume, découvrez six régions, leurs lieux uniques et leurs boss. Chaque découverte rapporte quelque chose.</p></div>
      <div class="row"><button class="btn btn-gold" data-go-map>🗺️ Ouvrir la carte</button></div></div>

    <section class="panel explo-hero">
      <div class="explo-pct"><b>${e.pct} %</b><span>de la carte explorée</span></div>
      <div class="explo-track">${milestones}<div class="explo-fill" style="width:${Math.min(100, e.pct)}%"></div></div>
      ${next ? `<p class="muted">Prochain palier : <b>${next.pct} % — ${esc(next.label)}</b> · ${rewardLabel(next.reward)}</p>` : '<p class="ok">🌍 Toute la carte est connue. Vous êtes le Maître des Brumes.</p>'}
      <div class="explo-scouts">
        <div><b>🧭 Éclaireurs : ${e.scouts} / ${e.scoutsMax}</b>${e.scoutIn ? ` <span class="muted">· +1 dans <b data-countdown="${g.serverTime + e.scoutIn * 1000}">${formatDuration(e.scoutIn)}</b></span>` : ''}
          <div class="bar"><i style="width:${scoutsBar}%"></i></div>
          <small class="muted">Chaque exploration coûte un éclaireur. Ils reviennent seuls (1 toutes les 4 min) et tous d’un coup après 20 h d’absence.</small></div>
        ${e.scouts < 10 ? adButton(g, 'scouts', '+15 éclaireurs') : ''}
      </div>
    </section>

    ${d ? `<section class="panel explo-daily">
      <h3>☀️ Aujourd’hui <small class="muted">· renouvellement dans <b data-countdown="${g.serverTime + d.resetIn * 1000}">${formatDuration(d.resetIn)}</b></small></h3>
      <div class="daily-grid">
        <div class="daily-item ${d.bossDone ? 'done' : ''}"><span>🐲</span><div><b>Boss voyageur</b><small>${d.bossDone ? 'Vaincu ✔ — un autre arrive demain' : 'Il rôde sur vos terres : cherchez la couronne violette sur la carte.'}</small></div></div>
        <div class="daily-item ${d.treasuresLeft ? '' : 'done'}"><span>💰</span><div><b>Trésors du jour : ${d.treasuresLeft} restants</b><small>Trois coffres sur vos terres et un trésor caché dans la brume (lueur dorée).</small></div></div>
        <div class="daily-item"><span>🎲</span><div><b>Événements de carte</b><small>${(g.map.events || []).length} en cours · prochain dans ${formatDuration(e.nextEventIn)}</small></div></div>
      </div></section>` : ''}

    <section class="panel"><h3>🗺️ Régions (${e.regions.filter((r) => r.done).length} / 6 conquises)</h3><div class="regions-grid">${regions}</div></section>

    <div class="grid-2" style="margin-top:1rem">
      <section class="panel"><h3>📊 Bilan de l’explorateur</h3>
        <dl class="kv"><dt>Lieux uniques découverts</dt><dd>${fmt(e.stats.landmarks)}</dd><dt>Lieux accomplis</dt><dd>${fmt(e.stats.cleared)}</dd>
        <dt>Événements résolus</dt><dd>${fmt(e.stats.events)}</dd><dt>Boss de région vaincus</dt><dd>${fmt(e.stats.bosses)}</dd><dt>Trésors du jour</dt><dd>${fmt(e.stats.treasures)}</dd></dl>
        <h3 style="margin-top:1rem">👑 Titres honorifiques</h3>
        <div class="titles">${(g.titles || []).length ? g.titles.map((t) => `<span class="pill gold">${esc(t)}</span>`).join(' ') : '<span class="muted">Aucun titre pour l’instant : battez un boss de région ou atteignez un palier.</span>'}</div>
      </section>
      <section class="panel"><h3>📜 Journal de découvertes</h3><ol class="chronicle explo-journal">${journal}</ol></section>
    </div>`;
}

export function afterRender(root, ctx) {
  root.querySelector('[data-go-map]')?.addEventListener('click', () => ctx.go('map'));
}
