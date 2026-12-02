// @ts-check
const KEY = "party-plaza-volume";

/** Each cue is a list of notes: [startSec, freqHz, durSec, wave, gain, endFreqHz?]. */
/** @type {Record<string, [number, number, number, OscillatorType, number, number?][]>} */
const CUES = {
  click: [[0, 660, 0.05, "square", 0.05]],
  tick: [[0, 520, 0.09, "triangle", 0.18]],
  go: [[0, 784, 0.1, "triangle", 0.2], [0.09, 1046, 0.22, "triangle", 0.22]],
  join: [[0, 523, 0.08, "sine", 0.15], [0.08, 784, 0.12, "sine", 0.15]],
  ping: [[0, 1318, 0.12, "sine", 0.14], [0.1, 1760, 0.14, "sine", 0.1]],
  alert: [[0, 330, 0.12, "sawtooth", 0.08], [0.14, 330, 0.12, "sawtooth", 0.08]],
  pickup: [[0, 880, 0.06, "square", 0.06, 1320]],
  drop: [[0, 660, 0.12, "triangle", 0.12, 330]],
  hit: [[0, 220, 0.14, "square", 0.1, 110]],
  reveal: [[0, 440, 0.25, "sine", 0.12, 880]],
  tag: [[0, 988, 0.08, "square", 0.08], [0.08, 740, 0.08, "square", 0.08], [0.16, 494, 0.2, "square", 0.08]],
  dash: [[0, 300, 0.16, "sawtooth", 0.06, 900]],
  grab: [[0, 180, 0.3, "sawtooth", 0.09, 90]],
  down: [[0, 330, 0.15, "triangle", 0.16], [0.15, 196, 0.35, "triangle", 0.16]],
  revive: [[0, 392, 0.1, "sine", 0.15], [0.1, 523, 0.1, "sine", 0.15], [0.2, 784, 0.2, "sine", 0.15]],
  recharge: [[0, 440, 0.18, "square", 0.05, 990]],
  warn: [[0, 70, 0.22, "sine", 0.22], [0.25, 70, 0.18, "sine", 0.18]],
  bank: [[0, 659, 0.08, "triangle", 0.16], [0.08, 988, 0.16, "triangle", 0.16]],
  capture: [[0, 494, 0.1, "square", 0.1], [0.1, 262, 0.28, "square", 0.1, 196]],
  respawn: [[0, 523, 0.12, "sine", 0.12, 1046]],
  near: [[0, 98, 0.18, "sine", 0.2], [0.2, 131, 0.18, "sine", 0.2]],
  win: [[0, 523, 0.12, "triangle", 0.2], [0.12, 659, 0.12, "triangle", 0.2], [0.24, 784, 0.12, "triangle", 0.2], [0.36, 1046, 0.35, "triangle", 0.22]],
  lose: [[0, 392, 0.2, "triangle", 0.18], [0.2, 330, 0.2, "triangle", 0.18], [0.4, 262, 0.4, "triangle", 0.18]],
};

/** @type {AudioContext | null} */
let ctx = null;
/** @type {GainNode | null} */
let mix = null;
let volume = (() => {
  try {
    const saved = localStorage.getItem(KEY);
    if (/^(?:[0-9]{1,2}|100)$/.test(saved ?? "")) return Number(saved);
    return localStorage.getItem("party-plaza-sound") === "off" ? 0 : 100;
  } catch { return 100; }
})();

export const getVolume = () => volume;

/** @param {number} value */
export function setVolume(value) {
  if (!Number.isInteger(value) || value < 0 || value > 100 || value === volume) return;
  volume = value;
  try { localStorage.setItem(KEY, String(volume)); } catch {}
  if (mix && ctx) mix.gain.setTargetAtTime(volume / 100, ctx.currentTime, 0.015);
}

/** Browsers start audio only after a gesture; call this from any click or key handler. */
export function unlock() {
  if (volume === 0) return;
  if (!ctx) {
    try {
      const context = new AudioContext();
      const output = context.createGain();
      output.gain.value = volume / 100;
      output.connect(context.destination);
      ctx = context;
      mix = output;
    } catch { return; }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
}

/** @param {string} name */
export function play(name) {
  const notes = CUES[name];
  if (!volume || !notes) return;
  unlock();
  if (!ctx || !mix || ctx.state !== "running") return;
  const t0 = ctx.currentTime + 0.01;
  for (const [at, freq, dur, wave, gain, endFreq] of notes) {
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t0 + at);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + at + dur);
    amp.gain.setValueAtTime(0.0001, t0 + at);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + at + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    osc.connect(amp).connect(mix);
    osc.start(t0 + at);
    osc.stop(t0 + at + dur + 0.02);
  }
}

export const CUE_NAMES = Object.keys(CUES);
