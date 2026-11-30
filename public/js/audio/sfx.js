/**
 * ============================================================================
 *  Bruitages synthétisés (Web Audio API, aucun fichier)
 * ============================================================================
 *  click (bois/métal), build (marteau), coin (pièces), sword (lame), crit,
 *  hit, chest (coffre + scintillement), victory, defeat, levelup, magic, error.
 *  Utilise le contexte audio partagé de ambient.js (même bouton muet).
 * ============================================================================
 */
import { sound } from './ambient.js';

let noiseBuf = null;
function noise(ac) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function tone(a, { f, f2, t = 0, dur = 0.12, type = 'triangle', vol = 0.25, attack = 0.004 }) {
  const { ac, bus } = a;
  const t0 = ac.currentTime + t;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(bus); o.start(t0); o.stop(t0 + dur + 0.02);
}
function burst(a, { t = 0, dur = 0.1, vol = 0.3, type = 'bandpass', freq = 2000, q = 1 }) {
  const { ac, bus } = a;
  const t0 = ac.currentTime + t;
  const s = ac.createBufferSource(); s.buffer = noise(ac);
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(bus); s.start(t0); s.stop(t0 + dur + 0.02);
}

const SFX = {
  click: (a) => { burst(a, { dur: 0.03, vol: 0.18, freq: 3200, q: 4 }); tone(a, { f: 620, f2: 380, dur: 0.06, type: 'square', vol: 0.05 }); },
  wood: (a) => { burst(a, { dur: 0.05, vol: 0.25, freq: 900, q: 6 }); tone(a, { f: 220, f2: 140, dur: 0.08, vol: 0.12 }); },
  build: (a) => { for (let i = 0; i < 3; i++) { burst(a, { t: i * 0.16, dur: 0.05, vol: 0.35, freq: 1800, q: 8 }); tone(a, { t: i * 0.16, f: 900, f2: 600, dur: 0.12, type: 'square', vol: 0.06 }); } },
  coin: (a) => { tone(a, { f: 1320, dur: 0.12, type: 'square', vol: 0.06 }); tone(a, { t: 0.07, f: 1760, dur: 0.22, type: 'square', vol: 0.06 }); },
  coins: (a) => { for (let i = 0; i < 6; i++) tone(a, { t: i * 0.05 + Math.random() * 0.03, f: 1500 + Math.random() * 900, dur: 0.12, type: 'square', vol: 0.04 }); },
  sword: (a) => { burst(a, { dur: 0.18, vol: 0.3, type: 'highpass', freq: 3000 }); tone(a, { t: 0.02, f: 2400, f2: 1800, dur: 0.25, type: 'sine', vol: 0.06 }); },
  hit: (a) => { burst(a, { dur: 0.08, vol: 0.35, freq: 600, q: 1 }); tone(a, { f: 160, f2: 60, dur: 0.12, type: 'sine', vol: 0.25 }); },
  crit: (a) => { burst(a, { dur: 0.25, vol: 0.45, freq: 800, q: 0.7 }); tone(a, { f: 120, f2: 40, dur: 0.3, type: 'sine', vol: 0.4 }); tone(a, { t: 0.03, f: 2600, f2: 2000, dur: 0.3, type: 'sine', vol: 0.08 }); },
  magic: (a) => { for (let i = 0; i < 5; i++) tone(a, { t: i * 0.06, f: 900 + i * 220, dur: 0.25, type: 'sine', vol: 0.06 }); },
  chest: (a) => { burst(a, { dur: 0.25, vol: 0.2, freq: 400, q: 2 }); tone(a, { t: 0.1, f: 180, f2: 260, dur: 0.25, vol: 0.12 }); [784, 988, 1175, 1568].forEach((f, i) => tone(a, { t: 0.35 + i * 0.08, f, dur: 0.4, type: 'triangle', vol: 0.09 })); },
  victory: (a) => { [523, 659, 784, 1047].forEach((f, i) => tone(a, { t: i * 0.11, f, dur: 0.45, type: 'sawtooth', vol: 0.07 })); },
  defeat: (a) => { [440, 392, 330, 262].forEach((f, i) => tone(a, { t: i * 0.16, f, dur: 0.5, type: 'triangle', vol: 0.09 })); },
  levelup: (a) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(a, { t: i * 0.08, f, dur: 0.35, type: 'square', vol: 0.05 })); tone(a, { t: 0.45, f: 1568, dur: 0.6, type: 'triangle', vol: 0.08 }); },
  error: (a) => { tone(a, { f: 220, dur: 0.12, type: 'square', vol: 0.06 }); tone(a, { t: 0.1, f: 160, dur: 0.18, type: 'square', vol: 0.06 }); },
};

/** Joue un bruitage (silencieux si le son est coupé ou pas encore autorisé). */
export function sfx(name) {
  if (sound.isMuted?.() || !sound.prefs.sfx) return;
  const a = sound.audio?.();
  if (!a || !SFX[name]) return;
  try { SFX[name](a); } catch { /* audio indisponible */ }
}
