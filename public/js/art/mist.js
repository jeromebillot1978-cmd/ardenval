/**
 * Brume animée en arrière-plan (coût processeur quasi nul).
 * Une texture de brume est dessinée UNE fois sur un petit canvas (nuées de
 * dégradés radiaux), convertie en image, puis 3 calques la font défiler via
 * une animation CSS de `transform` (gérée par la carte graphique).
 */
export function mountMist() {
  if (document.getElementById('mist')) return;
  const W = 1024, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 70; i++) {
    // Les nuées touchent les bords en boucle : le motif se répète sans couture.
    const x = rnd() * W, y = H * (0.35 + rnd() * 0.55), r = 40 + rnd() * 110;
    for (const dx of [-W, 0, W]) {
      const g = c.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      g.addColorStop(0, `rgba(205,215,235,${0.10 + rnd() * 0.08})`);
      g.addColorStop(1, 'rgba(205,215,235,0)');
      c.fillStyle = g;
      c.fillRect(x + dx - r, y - r, r * 2, r * 2);
    }
  }
  const url = cv.toDataURL('image/png');
  const root = document.createElement('div');
  root.id = 'mist';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = ['m1', 'm2', 'm3'].map((k) => `<div class="mist-layer ${k}" style="background-image:url(${url})"></div>`).join('');
  document.body.prepend(root);
  // Pause quand l'onglet est caché (aucun travail en arrière-plan).
  document.addEventListener('visibilitychange', () => {
    root.querySelectorAll('.mist-layer').forEach((l) => { l.style.animationPlayState = document.hidden ? 'paused' : 'running'; });
  });
}
