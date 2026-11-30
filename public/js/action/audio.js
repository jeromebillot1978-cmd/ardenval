/**
 * Sons du mode action, synthétisés avec la Web Audio API (aucun fichier).
 * Effets courts + une boucle musicale gothique originale (orgue en mineur).
 */
import { sound } from '../audio/ambient.js';

let ac = null;
let master = null;
// Muet si le joueur a coupé le son du mode action, le son du jeu, ou si CrazyGames l'exige (muteAudio, pub).
const gainNow = () => (audio.muted || sound.isMuted() ? 0 : 0.35);
let musicTimer = null;
const KEY = 'ardenval_mute';

export const audio = {
  get muted() { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } },
  set muted(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* ignoré */ } if (master) master.gain.value = gainNow(); },
  /** Onglet caché : suspend le son du mode action. */
  suspend(on) { if (!ac) return; try { if (on && ac.state === 'running') ac.suspend(); else if (!on && ac.state === 'suspended') ac.resume(); } catch { /* ignoré */ } },
};

function ctx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.connect(ac.destination);
  }
  master.gain.value = gainNow();
  if (ac.state === 'suspended' && !document.hidden) ac.resume();
  return ac;
}

function tone(freq, dur, type = 'square', vol = 0.3, slide = 0, delay = 0) {
  const a = ctx(); if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol = 0.3, freq = 1200) {
  const a = ctx(); if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.buffer = buf; s.connect(f).connect(g).connect(master); s.start();
}

export const sfx = {
  jump: () => tone(260, 0.12, 'square', 0.12, 260),
  swing: () => noise(0.08, 0.18, 2400),
  hit: () => { noise(0.07, 0.3, 900); tone(140, 0.08, 'square', 0.15, -60); },
  hurt: () => tone(180, 0.25, 'sawtooth', 0.22, -120),
  kill: () => { tone(330, 0.07, 'square', 0.12); tone(440, 0.07, 'square', 0.12, 0, 0.07); },
  pickup: () => { tone(880, 0.06, 'square', 0.1); tone(1320, 0.08, 'square', 0.1, 0, 0.06); },
  axe: () => tone(500, 0.1, 'triangle', 0.15, -200),
  candle: () => noise(0.1, 0.15, 3000),
  roar: () => { noise(0.6, 0.4, 300); tone(70, 0.6, 'sawtooth', 0.25, -30); },
  door: () => { tone(110, 0.3, 'square', 0.15); tone(165, 0.3, 'square', 0.12, 0, 0.15); },
  win: () => [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.25, 'square', 0.12, 0, k * 0.14)),
  lose: () => [392, 330, 262, 196].forEach((f, k) => tone(f, 0.35, 'triangle', 0.15, 0, k * 0.2)),
};

/** Boucle musicale : basse et arpège d'orgue en la mineur, tempo lent. */
export function startMusic(boss = false) {
  stopMusic();
  if (!ctx()) return;
  const bass = boss ? [110, 110, 104, 98] : [110, 87, 98, 82];
  const arp = boss ? [440, 523, 659, 622, 523, 440] : [440, 523, 659, 523, 494, 392];
  let step = 0;
  const beat = boss ? 0.18 : 0.26;
  musicTimer = setInterval(() => {
    if (audio.muted) { step++; return; }
    if (step % 6 === 0) tone(bass[Math.floor(step / 6) % bass.length], beat * 5.5, 'triangle', 0.13);
    tone(arp[step % arp.length] / 2, beat * 0.9, 'square', 0.035);
    step++;
  }, beat * 1000);
}
export function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }
