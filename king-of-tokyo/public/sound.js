// Chiptune effects, muted by default. The nudge bell rings even when effects are off.
let AC = null, on = false;
try { on = localStorage.getItem('kom-sfx') === 'on'; } catch {}
addEventListener('pointerdown', () => {
  try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); else if (AC.state === 'suspended') AC.resume(); } catch {}
}, { capture: true });

function tone(f, d = .08, type = 'square', v = .05, f2) {
  if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .02);
}
function noise(d = .12, v = .12) {
  if (!AC) return; const n = AC.sampleRate * d, b = AC.createBuffer(1, n, AC.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(), g = AC.createGain(); g.gain.value = v; s.buffer = b; s.connect(g).connect(AC.destination); s.start();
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
  get on() { return on; },
  set(v) { on = v; try { localStorage.setItem('kom-sfx', v ? 'on' : 'off'); } catch {} if (v) SFX.buy(); }
};
export const sfx = (name, delay = 0) => { if (!on) return; if (delay > 0) setTimeout(() => SFX[name]?.(), delay); else SFX[name]?.(); };
export function bell() { tone(1568, .5, 'triangle', .09); setTimeout(() => tone(2093, .7, 'triangle', .07), 140); }
