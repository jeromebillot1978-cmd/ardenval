/**
 * ============================================================================
 *  ARDENVAL — Immersion sonore (Web Audio API, aucun fichier audio)
 * ============================================================================
 *  • Musique générative et dynamique : le mode change selon l'écran, l'heure
 *    et les combats (royaume de jour : luth et flûte en ré dorien ; nuit : harpe
 *    lente ; carte/monde : marche aventureuse ; bataille : tambours en mineur).
 *  • Sons d'ambiance : oiseaux le jour, grillons la nuit, pluie, vent d'hiver,
 *    tonnerre pendant l'orage.
 *  • Voix des unités : synthèse vocale du navigateur (français), voix grave.
 *  • Fanfares de victoire et de défaite.
 *  Préférences (musique, ambiance, voix, volume) mémorisées sur l'appareil.
 *  Tout démarre au premier geste du joueur (règle des navigateurs).
 * ============================================================================
 */
import { tr, i18n, locale } from '../i18n/index.js';
const PREF_KEY = 'ardenval_sound';
const prefs = (() => {
  try { return { music: true, ambience: true, voices: true, sfx: true, muted: false, volume: 0.5, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; }
  catch { return { music: true, ambience: true, voices: true, sfx: true, muted: false, volume: 0.5 }; }
})();
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* ignoré */ } };

let ac = null, master, musicBus, ambBus, sfxBus, started = false;
let ducked = false;
/** Volume effectif : 0 si le joueur a coupé le son ou pendant une publicité. */
const outGain = () => (prefs.muted || ducked ? 0 : prefs.volume);
let mode = 'kingdom', weather = 'clear', isNight = false;
let nextNote = 0, step = 0, timer = null, rainNode = null, windNode = null;

function init() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  master = ac.createGain(); master.gain.value = outGain();
  const comp = ac.createDynamicsCompressor();
  master.connect(comp).connect(ac.destination);
  musicBus = ac.createGain(); musicBus.gain.value = prefs.music ? 0.32 : 0; musicBus.connect(master);
  ambBus = ac.createGain(); ambBus.gain.value = prefs.ambience ? 0.35 : 0; ambBus.connect(master);
  sfxBus = ac.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  // Réverbération simple (écho filtré) pour la musique
  const delay = ac.createDelay(); delay.delayTime.value = 0.28;
  const fb = ac.createGain(); fb.gain.value = 0.28;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  musicBus.connect(delay); delay.connect(lp).connect(fb).connect(delay); lp.connect(master);
  return ac;
}

/* ------------------------------ Instruments ------------------------------ */
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
function pluck(n, t, dur = 0.8, vol = 0.18, type = 'triangle') {
  const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
  o.type = type; o.frequency.value = midi(n);
  f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(musicBus); o.start(t); o.stop(t + dur + 0.05);
}
function flute(n, t, dur = 0.6, vol = 0.08) {
  const o = ac.createOscillator(), g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain();
  o.type = 'sine'; o.frequency.value = midi(n);
  v.frequency.value = 5.5; vg.gain.value = 3; v.connect(vg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.08); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicBus); o.start(t); v.start(t); o.stop(t + dur + 0.05); v.stop(t + dur + 0.05);
}
function pad(notes, t, dur, vol = 0.035) {
  for (const n of notes) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = (Math.random() - 0.5) * 12;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(musicBus); o.start(t); o.stop(t + dur + 0.05);
  }
}
function drum(t, vol = 0.35, f0 = 110) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(musicBus); o.start(t); o.stop(t + 0.32);
}
function noiseBuf(sec = 2) {
  const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function snare(t, vol = 0.12) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf(0.2);
  const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500;
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  s.connect(f).connect(g).connect(musicBus); s.start(t); s.stop(t + 0.2);
}

/* ------------------------------ Compositions ----------------------------- */
// Progressions (degrés en MIDI) : ré dorien, la mineur, mi phrygien.
const SONGS = {
  day:    { bpm: 96, chords: [[50, 57, 62, 65], [48, 55, 60, 64], [46, 53, 58, 62], [48, 55, 60, 67]], scale: [62, 64, 65, 67, 69, 71, 72, 74, 76] },
  night:  { bpm: 64, chords: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]], scale: [57, 59, 60, 62, 64, 67, 69, 72] },
  map:    { bpm: 112, chords: [[50, 57, 62, 66], [45, 52, 57, 61], [47, 54, 59, 62], [43, 50, 55, 59]], scale: [62, 64, 66, 67, 69, 71, 73, 74] },
  battle: { bpm: 132, chords: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 58], [40, 47, 52, 56]], scale: [57, 59, 60, 62, 64, 65, 68, 69] },
};
function currentSong() {
  if (mode === 'battle') return SONGS.battle;
  if (mode === 'map' || mode === 'world') return SONGS.map;
  return isNight ? SONGS.night : SONGS.day;
}
function schedule() {
  if (!ac || !prefs.music) return;
  const song = currentSong();
  const beat = 60 / song.bpm / 2; // croches
  while (nextNote < ac.currentTime + 0.4) {
    const bar = Math.floor(step / 16) % song.chords.length, pos = step % 16;
    const chord = song.chords[bar];
    if (pos === 0) pad(chord.slice(1), nextNote, beat * 16, mode === 'battle' ? 0.045 : 0.03);
    if (mode === 'battle') {
      if (pos % 4 === 0) drum(nextNote, 0.38, 90);
      if (pos % 8 === 4) snare(nextNote);
      if (pos % 2 === 0) pluck(chord[0] + 12, nextNote, 0.25, 0.1, 'sawtooth');
    } else if (song === SONGS.map) {
      if (pos % 4 === 0) drum(nextNote, 0.16, 70);
      if (pos % 2 === 0) pluck(chord[(pos / 2) % 4] + 12, nextNote, 0.5, 0.12);
      if (Math.random() < 0.25) flute(song.scale[Math.floor(Math.random() * song.scale.length)] + 12, nextNote, beat * 3);
    } else if (song === SONGS.night) {
      if (pos % 4 === 0) pluck(chord[(pos / 4) % 4] + 12, nextNote, 1.8, 0.1, 'sine');
      if (Math.random() < 0.08) pluck(song.scale[Math.floor(Math.random() * song.scale.length)] + 12, nextNote, 2.2, 0.06, 'sine');
    } else {
      if (pos % 2 === 0) pluck(chord[[0, 2, 1, 3, 2, 1, 3, 2][(pos / 2) % 8]] + 12, nextNote, 0.9, 0.12);
      if (pos % 4 === 2 && Math.random() < 0.55) flute(song.scale[Math.floor(Math.random() * song.scale.length)] + 12, nextNote, beat * 3.5);
    }
    nextNote += beat;
    step += 1;
  }
}

/* ------------------------------ Ambiances -------------------------------- */
function bird() {
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  const f = 2400 + Math.random() * 1800;
  o.type = 'sine'; o.frequency.setValueAtTime(f, t);
  for (let i = 0; i < 3; i++) o.frequency.exponentialRampToValueAtTime(f * (1.25 - (i % 2) * 0.35), t + 0.06 * (i + 1));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(ambBus); o.start(t); o.stop(t + 0.25);
}
function cricket() {
  // Grillon doux : sinusoïde modulée (l'ancienne onde carrée à 4,3 kHz grésillait).
  const t = ac.currentTime, f = 3600 + Math.random() * 500;
  for (let i = 0; i < 2; i++) {
    const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.type = 'sine'; o.frequency.value = f;
    lfo.frequency.value = 28; lg.gain.value = 0.0025; lfo.connect(lg).connect(g.gain);
    const s0 = t + i * 0.18;
    g.gain.setValueAtTime(0.0001, s0); g.gain.linearRampToValueAtTime(0.0035, s0 + 0.03); g.gain.linearRampToValueAtTime(0.0001, s0 + 0.12);
    o.connect(g).connect(ambBus); o.start(s0); lfo.start(s0); o.stop(s0 + 0.13); lfo.stop(s0 + 0.13);
  }
}
/** Bruit d'ambiance en boucle (pluie, vent) : filtré en douceur, volume qui ondule lentement. */
function loopNoise(kind, vol) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf(4); s.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'rain' ? 1400 : 600; lp.Q.value = 0.3;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = kind === 'rain' ? 250 : 80; hp.Q.value = 0.3;
  const g = ac.createGain(); g.gain.value = 0;
  g.gain.linearRampToValueAtTime(vol, ac.currentTime + 2.5); // fondu d'entrée, pas de « clac »
  const lfo = ac.createOscillator(), lg = ac.createGain();
  lfo.frequency.value = kind === 'rain' ? 0.13 : 0.07; lg.gain.value = vol * 0.45; lfo.connect(lg).connect(g.gain);
  if (kind === 'wind') { const fl = ac.createGain(); fl.gain.value = 220; lfo.connect(fl).connect(lp.frequency); }
  s.connect(hp).connect(lp).connect(g).connect(ambBus); s.start(); lfo.start();
  return { stop: () => {
    const t = ac.currentTime;
    try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 1.2); s.stop(t + 1.3); lfo.stop(t + 1.3); } catch { /* déjà arrêté */ }
  } };
}
function thunder() {
  const t = ac.currentTime, s = ac.createBufferSource(); s.buffer = noiseBuf(3);
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
  s.connect(f).connect(g).connect(ambBus); s.start(t); s.stop(t + 3);
}
function ambienceTick() {
  if (!ac || !prefs.ambience) return;
  const outdoor = mode === 'kingdom' || mode === 'map';
  if (outdoor && !isNight && weather !== 'rain' && weather !== 'storm' && Math.random() < 0.25) bird();
  if (outdoor && isNight && weather === 'clear' && Math.random() < 0.12) cricket(); // ≈ toutes les 8 s
  if (weather === 'storm' && Math.random() < 0.04) thunder();
}
function updateWeatherLoops() {
  if (!ac) return;
  const wantRain = prefs.ambience && (weather === 'rain' || weather === 'storm');
  const wantWind = prefs.ambience && (weather === 'snow' || weather === 'fog' || weather === 'storm');
  if (wantRain && !rainNode) rainNode = loopNoise('rain', 0.05);
  if (!wantRain && rainNode) { rainNode.stop(); rainNode = null; }
  if (wantWind && !windNode) windNode = loopNoise('wind', 0.05);
  if (!wantWind && windNode) { windNode.stop(); windNode = null; }
}

/* ------------------------------ Voix ------------------------------------- */
const LINES = {
  recruit: ['À vos ordres, Seigneur !', 'Pour Ardenval !', 'Prêts à servir !', 'Nous marcherons au combat !'],
  attack: ['À l’assaut !', 'Pour le royaume !', 'En avant !', 'Chargez !'],
  victory: ['Victoire !', 'L’ennemi est en déroute !', 'Gloire à Ardenval !'],
  defeat: ['Repli ! Repli !', 'Nous reviendrons plus forts…'],
  build: ['Travail terminé !', 'Le chantier est achevé, Seigneur.'],
  levelup: ['Votre renommée grandit !'],
  hero: ['Je suis prêt.', 'Qu’on m’apporte mon épée !'],
};
let lastVoice = 0;
export function say(kind) {
  if (ducked || prefs.muted || !prefs.voices || !('speechSynthesis' in window)) return;
  const now = Date.now();
  if (now - lastVoice < 2500) return;
  lastVoice = now;
  const list = LINES[kind]; if (!list) return;
  const u = new SpeechSynthesisUtterance(tr(list[Math.floor(Math.random() * list.length)]));
  u.lang = locale() === 'fr-FR' ? 'fr-FR' : 'en-GB';
  const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith(i18n.lang));
  if (v) u.voice = v;
  u.pitch = kind === 'hero' ? 0.9 : 0.7 + Math.random() * 0.3; u.rate = 1.05; u.volume = Math.min(1, prefs.volume * 1.6);
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/** Fanfare courte (victoire montante, défaite descendante). */
export function fanfare(win) {
  if (!ac || !prefs.music) return;
  const t = ac.currentTime + 0.05;
  const notes = win ? [62, 66, 69, 74, 78] : [69, 65, 62, 57];
  notes.forEach((n, i) => { pluck(n, t + i * 0.13, 0.6, 0.16, 'sawtooth'); flute(n + 12, t + i * 0.13, 0.4, 0.06); });
  if (win) pad([62, 66, 69], t + notes.length * 0.13, 1.6, 0.05);
}

/* ------------------------------ API publique ----------------------------- */
export const sound = {
  prefs,
  /** Démarre au premier geste du joueur. */
  start() {
    if (started) return;
    if (!init()) return;
    started = true;
    if (ac.state === 'suspended') ac.resume();
    nextNote = ac.currentTime + 0.2;
    timer = setInterval(() => { schedule(); }, 120);
    setInterval(ambienceTick, 900);
  },
  /** Contexte : écran affiché, météo et nuit (pour la musique dynamique). */
  setContext({ view, weatherNow, night } = {}) {
    if (view) mode = view === 'kingdom' || view === 'map' || view === 'world' ? view : mode === 'battle' ? 'battle' : 'kingdom';
    if (weatherNow) weather = weatherNow;
    if (night !== undefined) isNight = night;
    updateWeatherLoops();
  },
  /** Musique de bataille pendant quelques secondes, puis fanfare. */
  battle(win) {
    if (!ac) return;
    const prev = mode === 'battle' ? 'kingdom' : mode;
    mode = 'battle';
    say('attack');
    setTimeout(() => { fanfare(win); say(win ? 'victory' : 'defeat'); mode = prev; }, 2600);
  },
  set(key, value) {
    prefs[key] = value; savePrefs();
    if (!ac) return;
    master.gain.value = outGain();
    sfxBus.gain.value = prefs.sfx ? 0.8 : 0;
    musicBus.gain.value = prefs.music ? 0.32 : 0;
    ambBus.gain.value = prefs.ambience ? 0.35 : 0;
    updateWeatherLoops();
  },
};
void timer;

/** Coupe temporairement tout le son (publicité, réglage « muteAudio » de CrazyGames). */
sound.duck = (on) => {
  ducked = on;
  if (ac) master.gain.value = outGain();
  if (on && 'speechSynthesis' in window) speechSynthesis.cancel();
};
/** Bouton muet de l'en-tête : coupe TOUT (musique, ambiance, voix, bruitages) et mémorise le choix. */
sound.setMuted = (on) => {
  prefs.muted = !!on; savePrefs();
  if (ac) master.gain.value = outGain();
  if (on && 'speechSynthesis' in window) speechSynthesis.cancel();
};
/** Accès au contexte audio partagé (bruitages). Null tant que le joueur n'a pas touché l'écran. */
sound.audio = () => (ac ? { ac, bus: sfxBus } : null);
sound.isMuted = () => prefs.muted || ducked;
/** Onglet caché / jeu en arrière-plan : on suspend tout le moteur audio (aucun son ni calcul). */
sound.suspend = (on) => {
  if (!ac) return;
  try { if (on && ac.state === 'running') ac.suspend(); else if (!on && ac.state === 'suspended') ac.resume(); } catch { /* ignoré */ }
  if (on && 'speechSynthesis' in window) speechSynthesis.cancel();
};
