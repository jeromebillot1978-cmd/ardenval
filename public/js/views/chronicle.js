/**
 * Vue « Chronique » : l'histoire du royaume, écrite au fil des exploits,
 * et les hauts faits (succès secrets).
 */
import { FEATS } from '/shared/gameData.js';
import { esc } from '../ui.js';

const date = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function render(g) {
  const got = new Set(g.feats || []);
  return `<div class="section-head"><div><h2>📖 Chronique du royaume</h2><p>Les scribes consignent chaque grand moment de « ${esc(g.name)} » : fondation, constructions majeures, conquêtes, titans, découvertes.</p></div></div>
    <section class="panel"><h3>🏆 Hauts faits (${got.size} / ${FEATS.length})</h3>
      <div class="feats">${FEATS.map((f) => (got.has(f.id)
    ? `<div class="feat on"><span>${f.icon}</span><div><b>${f.title}</b><br><small>${f.desc}</small></div></div>`
    : '<div class="feat"><span>❔</span><div><b>Haut fait secret</b><br><small>Continuez à jouer pour le découvrir…</small></div></div>')).join('')}</div>
    </section>
    <section class="panel" style="margin-top:1rem"><h3>📜 Annales</h3>
      <ol class="chronicle">${(g.chronicle || []).map((c) => `<li><span class="ch-icon">${c.icon}</span><div><div class="ch-date">${date(c.at)}</div><div>${esc(c.text)}</div></div></li>`).join('')}</ol>
    </section>`;
}
