import { store } from "./util.js";

let ctx = null, effectsBus = null, ambienceBus = null, noiseBuf = null, drone = null;
const legacyLevel = store.get("crew-sound", true) ? 100 : 0;
function loadLevel(key) {
  const level = store.get(key, legacyLevel);
  return Number.isInteger(level) && level >= 0 && level <= 100 ? level : legacyLevel;
}
let effectsLevel = loadLevel("crew-effects-volume");
let ambienceLevel = loadLevel("crew-ambience-volume");

// Browsers refuse to start audio before a user gesture, so the context is built on the first one.
export function initSound() {
  const unlock = () => {
    removeEventListener("pointerdown", unlock, true);
    removeEventListener("keydown", unlock, true);
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    effectsBus = ctx.createGain();
    effectsBus.gain.value = .55 * effectsLevel / 100;
    effectsBus.connect(ctx.destination);
    ambienceBus = ctx.createGain();
    ambienceBus.gain.value = .55 * ambienceLevel / 100;
    ambienceBus.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (ambienceLevel) startDrone();
  };
  addEventListener("pointerdown", unlock, true);
  addEventListener("keydown", unlock, true);
}

export const effectsVolume = () => effectsLevel;
export const ambienceVolume = () => ambienceLevel;
export function setEffectsVolume(level) {
  effectsLevel = level;
  store.set("crew-effects-volume", level);
  if (effectsBus) effectsBus.gain.setTargetAtTime(.55 * level / 100, ctx.currentTime, .015);
}
export function setAmbienceVolume(level) {
  ambienceLevel = level;
  store.set("crew-ambience-volume", level);
  if (!ambienceBus) return;
  ambienceBus.gain.setTargetAtTime(.55 * level / 100, ctx.currentTime, .015);
  if (level) startDrone();
  else stopDrone();
}

function env(g, t, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
function tone(type, f0, f1, t, dur, peak = 0.3, a = 0.008, out = effectsBus) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, a, peak, dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.05);
}
function noise(t, dur, filter, f0, f1, peak = 0.25, q = 1) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = filter; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, 0.01, peak, dur);
  s.connect(f).connect(g).connect(effectsBus);
  s.start(t); s.stop(t + dur + 0.05);
}
function echo(time = 0.22, fb = 0.38) {
  const d = ctx.createDelay(1), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  d.delayTime.value = time; g.gain.value = fb; lp.type = "lowpass"; lp.frequency.value = 1800;
  d.connect(lp).connect(g).connect(d);
  lp.connect(effectsBus);
  setTimeout(() => d.disconnect(), 4000);
  return d;
}

const SOUNDS = {
  click(t) { tone("sine", 880, 660, t, 0.05, 0.12); },
  bubble(t) { tone("sine", 260, 900, t, 0.09, 0.18); tone("sine", 420, 1200, t + 0.07, 0.07, 0.1); },
  ping(t, pos) {
    const f = { top: 1320, only: 990, bottom: 660 }[pos] ?? 880;
    const wet = echo(0.26, 0.42), g = ctx.createGain();
    g.gain.value = 1; g.connect(effectsBus); g.connect(wet);
    tone("sine", f, f * 0.98, t, 1.1, 0.32, 0.004, g);
    tone("sine", f * 2, f * 2, t, 0.25, 0.05, 0.004, g);
  },
  swish(t) { noise(t, 0.16, "bandpass", 700, 3200, 0.22, 1.4); },
  deal(t) { for (let i = 0; i < 5; i++) noise(t + i * 0.06, 0.09, "bandpass", 900, 3000, 0.12, 1.4); },
  trick(t) { tone("triangle", 330, 160, t, 0.12, 0.28); tone("sine", 240, 720, t + 0.08, 0.1, 0.16); tone("sine", 360, 1000, t + 0.16, 0.08, 0.1); },
  chime(t) { [784, 988, 1319, 1568].forEach((f, i) => tone("triangle", f, f, t + i * 0.075, 0.5, 0.16)); },
  thump(t) { tone("sine", 90, 38, t, 0.42, 0.55, 0.004); noise(t, 0.2, "lowpass", 400, 80, 0.2); },
  dive(t) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(48, t + 1.6);
    f.type = "lowpass"; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(140, t + 1.6);
    lfo.frequency.value = 7; lg.gain.value = 14; lfo.connect(lg).connect(o.frequency);
    env(g, t, 0.02, 0.22, 1.7);
    o.connect(f).connect(g).connect(effectsBus);
    o.start(t); lfo.start(t); o.stop(t + 1.8); lfo.stop(t + 1.8);
  },
  fanfare(t) {
    const notes = [[523, 0], [659, 0.13], [784, 0.26], [1047, 0.42], [784, 0.6], [1047, 0.72]];
    notes.forEach(([f, d], i) => {
      const dur = i === notes.length - 1 ? 0.9 : 0.2;
      tone("square", f, f, t + d, dur, 0.07, 0.01);
      tone("triangle", f / 2, f / 2, t + d, dur, 0.14, 0.01);
    });
    [523, 659, 784].forEach((f) => tone("sine", f, f, t + 0.72, 1.1, 0.07, 0.02));
  },
  tick(t) { tone("square", 1800, 1800, t, 0.025, 0.06, 0.002); },
  sub(t) { tone("sawtooth", 98, 92, t, 0.5, 0.12, 0.03); tone("sawtooth", 147, 140, t, 0.5, 0.06, 0.03); },
  buoy(t) { [520, 780, 1170].forEach((f, i) => tone("sine", f, f * 0.995, t, 1.4 - i * 0.3, 0.16 / (i + 1), 0.005)); },
  task(t) { tone("sine", 600, 900, t, 0.12, 0.12); },
};

export function play(name, arg) {
  if (!ctx || !effectsLevel || !SOUNDS[name]) return;
  if (ctx.state === "suspended") ctx.resume();
  SOUNDS[name](ctx.currentTime + 0.01, arg);
}

function startDrone() {
  if (drone || !ctx) return;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, ctx.currentTime);
  out.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 3);
  out.connect(ambienceBus);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 2;
  lp.connect(out);
  const nodes = [55, 82.4, 110.3].map((f, i) => { const o = ctx.createOscillator(); o.type = i === 2 ? "triangle" : "sine"; o.frequency.value = f; o.detune.value = i * 4; o.connect(lp); o.start(); return o; });
  const s = ctx.createBufferSource(), ng = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; ng.gain.value = 0.35; s.connect(ng).connect(lp); s.start();
  const lfo = ctx.createOscillator(), lg = ctx.createGain();
  lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg).connect(lp.frequency); lfo.start();
  drone = { out, nodes: [...nodes, s, lfo] };
}
function stopDrone() {
  if (!drone) return;
  const d = drone; drone = null;
  d.out.gain.cancelScheduledValues(ctx.currentTime);
  d.out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
  setTimeout(() => d.nodes.forEach((n) => n.stop()), 1500);
}
