// WebAudio sound effects + procedural BGM: tiny synthesized blips and a
// minor-key arpeggio/pad loop, lazy context, mutable, gesture-started.
let ctx = null;
let muted = false;

function ac() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch (e) { return null; }
}
function tone(freq, dur, type, vol, delay, slideTo) {
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + (delay || 0);
  const o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol || 0.12, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol, delay, freq) {
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900; f.Q.value = 0.8;
  const g = c.createGain(); g.gain.setValueAtTime(vol || 0.15, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}

export function setMuted(m) {
  muted = !!m;
  if (muted) haltBgm();
  else if (bgmDesired) startBgm(bgmDesired);
}
export function isMuted() { return muted; }
export function click() { tone(660, 0.06, 'triangle', 0.07); }
export function select() { tone(880, 0.09, 'triangle', 0.1); tone(1320, 0.12, 'sine', 0.07, 0.05); }
export function move() { noise(0.16, 0.05, 0, 500); tone(220, 0.14, 'sine', 0.05, 0, 330); }
export function hit() { noise(0.14, 0.22, 0, 1400); tone(160, 0.16, 'square', 0.1, 0, 70); }
export function crit() { noise(0.22, 0.26, 0, 2200); tone(1180, 0.24, 'sawtooth', 0.09, 0, 240); tone(1560, 0.3, 'triangle', 0.1, 0.06); }
export function miss() { noise(0.18, 0.1, 0, 2600); tone(900, 0.16, 'sine', 0.05, 0, 420); }
export function heal() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'sine', 0.09, i * 0.09)); }
export function levelup() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, i * 0.1)); }
export function victory() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.55, 'triangle', 0.13, i * 0.16)); tone(1047, 0.9, 'triangle', 0.13, 0.68); }
export function defeat() { [392, 370, 349, 262].forEach((f, i) => tone(f, 0.6, 'sine', 0.12, i * 0.22)); }
export function coin() { tone(1568, 0.1, 'square', 0.06); tone(2093, 0.22, 'square', 0.06, 0.07); }
export function phaseHorn() { tone(196, 0.42, 'sawtooth', 0.07); tone(294, 0.5, 'sawtooth', 0.07, 0.14); tone(392, 0.62, 'triangle', 0.1, 0.3); }

// ---------- BGM: procedural minor-key loops (title + battle) ----------
// A lookahead scheduler plays eighth-note arpeggios over a soft pad and
// bass root. Starts only after a user gesture (autoplay policy); the
// desired theme defaults to 'title' and can be switched with startBgm().
let bgmDesired = 'title'; // theme wanted once audio is unlocked
let bgmKind = null; // theme actually scheduling
let bgmTimer = null;
let bgmGain = null;
let bgmStep = 0;
let bgmNextAt = 0;

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
// Chord roots/tones as MIDI: A minor colour (Am F Dm E / Am Am F E).
const THEMES = {
  title: {
    bpm: 72, arpVol: 0.045, padVol: 0.028, bassVol: 0.05, wave: 'triangle',
    chords: [
      { root: 45, tones: [57, 60, 64, 69] }, // Am
      { root: 41, tones: [53, 57, 60, 65] }, // F
      { root: 50, tones: [57, 62, 65, 69] }, // Dm
      { root: 40, tones: [52, 56, 59, 64] }, // E
    ],
    pattern: [0, 1, 2, 3, 2, 1, 2, 3], // gentle rise and fall
    bassSteps: [0, 4],
  },
  battle: {
    bpm: 116, arpVol: 0.04, padVol: 0.02, bassVol: 0.062, wave: 'square',
    chords: [
      { root: 45, tones: [57, 60, 64, 69] }, // Am
      { root: 45, tones: [57, 60, 64, 72] }, // Am (lifted)
      { root: 41, tones: [53, 57, 60, 65] }, // F
      { root: 40, tones: [52, 56, 59, 68] }, // E
    ],
    pattern: [0, 2, 1, 3, 0, 2, 3, 2], // driving, syncopated feel
    bassSteps: [0, 2, 4, 6],
  },
};

function bgmNote(freq, at, dur, type, vol, glideTo) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.04, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(bgmGain);
  o.start(at); o.stop(at + dur + 0.05);
}

function scheduleStep(step, at) {
  const theme = THEMES[bgmKind];
  const bar = Math.floor(step / 8) % theme.chords.length;
  const beat = step % 8;
  const chord = theme.chords[bar];
  const eighth = 60 / theme.bpm / 2;
  if (beat === 0) { // pad: whole-bar chord, two detuned triangles
    for (const m of chord.tones.slice(0, 3)) {
      bgmNote(midi(m - 12), at, eighth * 8.4, 'triangle', theme.padVol);
      bgmNote(midi(m - 12) * 1.004, at, eighth * 8.4, 'sine', theme.padVol * 0.7);
    }
  }
  if (theme.bassSteps.includes(beat)) {
    bgmNote(midi(chord.root), at, eighth * 1.9, 'sine', theme.bassVol);
  }
  const toneIdx = theme.pattern[beat];
  const lift = (bgmKind === 'battle' && bar === 3 && beat >= 6) ? 12 : 0;
  bgmNote(midi(chord.tones[toneIdx] + lift), at, eighth * 1.7, theme.wave, theme.arpVol);
  if (bgmKind === 'title' && beat === 6) { // sparse high ember ping
    bgmNote(midi(chord.tones[3] + 12), at, eighth * 3, 'sine', theme.arpVol * 0.55);
  }
}

function bgmTick() {
  if (!ctx || !bgmKind) return;
  const eighth = 60 / THEMES[bgmKind].bpm / 2;
  if (bgmNextAt < ctx.currentTime - 0.12) bgmNextAt = ctx.currentTime + 0.05; // was suspended
  while (bgmNextAt < ctx.currentTime + 0.45) {
    scheduleStep(bgmStep, Math.max(bgmNextAt, ctx.currentTime + 0.02));
    bgmStep++;
    bgmNextAt += eighth;
  }
}

function haltBgm() {
  if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  bgmKind = null;
  if (ctx && bgmGain) {
    const now = ctx.currentTime;
    bgmGain.gain.cancelScheduledValues(now);
    bgmGain.gain.setValueAtTime(bgmGain.gain.value, now);
    bgmGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
  }
}

// Start (or switch) the BGM theme: 'title' | 'battle'. Safe to call before
// any user gesture — playback then begins on the first pointer/key press.
export function startBgm(kind) {
  bgmDesired = THEMES[kind] ? kind : 'title';
  if (muted) return;
  const c = ac();
  if (!c) return;
  if (bgmKind === bgmDesired && bgmTimer) return;
  haltBgm();
  if (!bgmGain) {
    bgmGain = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2600;
    bgmGain.connect(lp).connect(c.destination);
  }
  const now = c.currentTime;
  bgmGain.gain.cancelScheduledValues(now);
  bgmGain.gain.setValueAtTime(0.0001, now);
  bgmGain.gain.linearRampToValueAtTime(0.9, now + 0.8); // note vols are low
  bgmKind = bgmDesired;
  bgmStep = 0;
  bgmNextAt = now + 0.06;
  bgmTick();
  bgmTimer = setInterval(bgmTick, 160);
}

export function stopBgm() {
  bgmDesired = null;
  haltBgm();
}
export function currentBgm() { return bgmKind; }

// Unlock audio on the first user gesture and begin the desired theme.
if (typeof window !== 'undefined' && window.addEventListener) {
  const unlock = () => {
    if (!muted && bgmDesired) startBgm(bgmDesired);
    else if (!muted) ac();
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}
