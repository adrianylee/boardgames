function readVolume(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'on') return 1;
    if (saved === 'off') return 0;
    if (saved !== null && saved.trim() !== '') {
      const volume = Number(saved);
      if (volume >= 0 && volume <= 1) return volume;
    }
  } catch {}
  return fallback;
}
function saveVolume(key, volume) {
  try { localStorage.setItem(key, String(volume)); } catch {}
}

// The nudge bell bypasses the effects mix.
let AC = null, sfxVolume = readVolume('kom-sfx', 0), effectsGain = null;
addEventListener('pointerdown', () => {
  try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); else if (AC.state === 'suspended') AC.resume(); } catch {}
}, { capture: true });

function effectsBus() {
  if (!effectsGain) {
    effectsGain = AC.createGain();
    effectsGain.gain.value = sfxVolume;
    effectsGain.connect(AC.destination);
  }
  return effectsGain;
}
function tone(f, d = .08, type = 'square', v = .05, f2, output) {
  if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(output ?? effectsBus()); o.start(t); o.stop(t + d + .02);
}
function noise(d = .12, v = .12) {
  if (!AC) return; const n = AC.sampleRate * d, b = AC.createBuffer(1, n, AC.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(), g = AC.createGain(); g.gain.value = v; s.buffer = b; s.connect(g).connect(effectsBus()); s.start();
}
const seq = (notes, step = 70, type = 'square') => notes.forEach((f, i) => setTimeout(() => tone(f, .09, type, .05), i * step));
const SFX = {
  tick: () => tone(700 + Math.random() * 500, .025, 'square', .025),
  thunk: () => tone(160, .1, 'square', .07, 60),
  keep: () => tone(980, .05, 'square', .04, 1400),
  hit: () => { noise(.14, .16); tone(200, .14, 'square', .07, 50); },
  ko: () => seq([523, 392, 262, 196, 131], 110),
  vp: () => seq([784, 1046], 60),
  heal: () => seq([523, 659, 784], 55, 'triangle'),
  en: () => tone(1500, .06, 'square', .03, 2200),
  buy: () => seq([659, 784, 988, 1318], 55),
  enter: () => seq([392, 523, 659, 784, 1046], 80),
  turn: () => seq([440, 660], 80),
  win: () => seq([523, 659, 784, 1046, 784, 1046, 1318], 110),
  dash: () => { noise(.09, .05); tone(260, .12, 'square', .03, 720); },
  blast: () => { noise(.35, .2); tone(120, .35, 'sawtooth', .07, 40); },
  star: () => tone(1320 + Math.random() * 300, .05, 'square', .03, 1900),
  cube: () => tone(1700 + Math.random() * 300, .04, 'triangle', .04, 2400),
  wicked: () => seq([196, 185, 175, 330], 90, 'sawtooth'),
  sweep: () => { noise(.22, .07); seq([880, 660, 440], 45); },
  flip: () => tone(900, .03, 'square', .03, 500),
  leave: () => seq([659, 523, 392], 70)
};
export const sound = {
  get volume() { return sfxVolume; },
  setVolume(volume) {
    sfxVolume = volume;
    saveVolume('kom-sfx', volume);
    if (effectsGain) effectsGain.gain.value = volume;
  }
};
export const sfx = (name, delay = 0) => { if (!sfxVolume) return; if (delay > 0) setTimeout(() => SFX[name]?.(), delay); else SFX[name]?.(); };
export function bell() {
  tone(1568, .5, 'triangle', .09, undefined, AC?.destination);
  setTimeout(() => tone(2093, .7, 'triangle', .07, undefined, AC?.destination), 140);
}

// Soundtrack: a 4-bar loop per theme, sequenced on the audio clock. A theme change waits for the next bar.
// City prowls in A minor; Tokyo is the brighter, faster loop for a monster holding the city.
const bars = s => s.trim().split('|').map(b => b.trim().split(/\s+/));
const SONGS = {
  city: {
    bpm: 104, lead: 'triangle', leadV: .045, arpV: .018, bassV: .07,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]],
    bass: 'r . r . . . r . r . r . . . o .', arp: '0 . 1 . 2 . 1 . 0 . 1 . 2 . 1 .',
    drums: 'k . . . s . . . k . k . s . . .', hats: '. . h . . . h . . . h . . . h h',
    melody: bars(`69 . . 72 . . 76 . 74 . 72 . 71 . . . | 72 . . 69 . . 65 . 67 . 69 . . . . . |
                  71 . . 67 . . 62 . 67 . 71 . 74 . . . | 76 . . . 74 . 71 . 67 . . . 64 . . .`)
  },
  tokyo: {
    bpm: 106.4, lead: 'square', leadV: .035, arpV: .016, bassV: .075,
    chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]],
    bass: 'r o r o r o r o r o r o r o f o', arp: '. 0 . 1 . 2 . 1 . 0 . 1 . 2 . 1',
    drums: 'k . . . s . . k k . k . s . . .', hats: 'h . h h h . h h h . h h h . h h',
    melody: bars(`72 . 76 . 79 . 76 . 84 . 79 . 76 . 79 . | 74 . 79 . 83 . 79 . 86 . 83 . 79 . 74 . |
                  76 . 72 . 69 . 72 . 76 . 81 . 79 . 76 . | 77 . 76 . 74 . 72 . 74 . 76 . 77 . 79 .`)
  }
};
for (const s of Object.values(SONGS)) for (const k of ['bass', 'arp', 'drums', 'hats']) s[k] = s[k].split(' ');
const hz = m => 440 * 2 ** ((m - 69) / 12);
let musicVolume = readVolume('kom-music', 1), want = 'city', cur = null, step = 0, nextT = 0, timer = null, bus = null, hiss = null;

function note(m, t, d, type, v) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.value = hz(m);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(bus); o.start(t); o.stop(t + d + .02);
}
function drum(kind, t) {
  if (kind === 'k') {
    const o = AC.createOscillator(), g = AC.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + .12);
    g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.0001, t + .14);
    o.connect(g).connect(bus); o.start(t); o.stop(t + .16); return;
  }
  hiss ??= (() => { const b = AC.createBuffer(1, AC.sampleRate * .2, AC.sampleRate), c = b.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; return b; })();
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), d = kind === 's' ? .13 : .035;
  f.type = kind === 's' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 's' ? 1800 : 7000;
  g.gain.setValueAtTime(kind === 's' ? .14 : .05, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  s.buffer = hiss; s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + d + .02);
}
function playStep(song, i, t) {
  const bar = Math.floor(i / 16), k = i % 16, ch = song.chords[bar], len = 60 / song.bpm / 4;
  const b = song.bass[k], a = song.arp[k], lead = song.melody[bar][k];
  if (b !== '.') note(ch[0] - 12 + (b === 'o' ? 12 : b === 'f' ? 7 : 0), t, len * 1.6, 'square', song.bassV);
  if (a !== '.') note(ch[+a] + 12, t, len * .9, 'square', song.arpV);
  if (lead !== '.') note(+lead, t, len * 1.9, song.lead, song.leadV);
  if (song.drums[k] !== '.') drum(song.drums[k], t);
  if (song.hats[k] !== '.') drum('h', t);
}
function pump() {
  if (nextT < AC.currentTime) nextT = AC.currentTime + .05;
  while (nextT < AC.currentTime + .15) {
    if (step % 16 === 0 && cur !== want) { cur = want; step = 0; }
    const song = SONGS[cur];
    playStep(song, step, nextT);
    nextT += 60 / song.bpm / 4; step = (step + 1) % 64;
  }
}
function sync() {
  if (AC) AC.onstatechange ??= sync;
  const live = musicVolume > 0 && AC && AC.state === 'running';
  if (live && !timer) {
    bus ??= (() => { const g = AC.createGain(); g.gain.value = 0; g.connect(AC.destination); return g; })();
    cur = null; step = 0; nextT = 0; timer = setInterval(pump, 25); pump();
  } else if (!live && timer) {
    clearInterval(timer); timer = null;
  }
  if (bus) {
    bus.gain.cancelScheduledValues(AC.currentTime);
    bus.gain.setTargetAtTime(live ? .9 * musicVolume : 0, AC.currentTime, .03);
  }
}
addEventListener('pointerdown', () => setTimeout(sync, 50), { capture: true });
addEventListener('keydown', () => { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); else if (AC.state === 'suspended') AC.resume(); } catch {} setTimeout(sync, 50); }, { capture: true });
export const music = {
  get volume() { return musicVolume; },
  setVolume(volume) { musicVolume = volume; saveVolume('kom-music', volume); sync(); },
  theme(name) { want = SONGS[name] ? name : 'city'; sync(); }
};
