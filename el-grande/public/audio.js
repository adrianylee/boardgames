const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

const noiseBufs = new WeakMap();
function noiseBuf(c) {
  let b = noiseBufs.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBufs.set(c, b);
  }
  return b;
}

function env(g, t, peak, dur, a) {
  const att = Math.min(a, dur * 0.5);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function tone(c, out, t, { f, dur = 0.2, type = "sine", gain = 0.2, to, a = 0.005, lp } = {}) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  env(g, t, gain, dur, a);
  if (lp) {
    const l = c.createBiquadFilter();
    l.type = "lowpass";
    l.frequency.value = lp;
    o.connect(l).connect(g);
  } else o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(c, out, t, { dur = 0.1, gain = 0.2, f = 2000, to, type = "bandpass", q = 1, a = 0.002 } = {}) {
  const src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noiseBuf(c);
  fl.type = type;
  fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (to) fl.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
  env(g, t, gain, dur, a);
  src.connect(fl).connect(g).connect(out);
  src.start(t, rnd(0, 2 - dur - 0.1));
  src.stop(t + dur + 0.05);
}

function pluck(c, out, t, midi, { gain = 0.1, dur = 1.3, bright = 1 } = {}) {
  const f = mtof(midi), g = c.createGain(), lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(Math.min(f * 7 * bright, 6500), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.4, 200), t + dur * 0.5);
  env(g, t, gain, dur, 0.003);
  const mix = [["sawtooth", f, 0.55], ["triangle", f * 2, 0.25], ["square", f * 1.003, 0.12]];
  for (const [type, fr, lv] of mix) {
    const o = c.createOscillator(), og = c.createGain();
    o.type = type;
    o.frequency.value = fr;
    og.gain.value = lv;
    o.connect(og).connect(lp);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  lp.connect(g).connect(out);
}

function brass(c, out, t, midi, { dur = 0.4, gain = 0.1, a = 0.05 } = {}) {
  const f = mtof(midi), g = c.createGain(), lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 1.2;
  lp.frequency.setValueAtTime(f * 1.3, t);
  lp.frequency.exponentialRampToValueAtTime(Math.min(f * 5, 5000), t + a + 0.08);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + a);
  g.gain.setValueAtTime(gain, t + Math.max(a, dur - 0.12));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  for (const det of [-5, 5]) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.detune.value = det;
    o.connect(lp);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  lp.connect(g).connect(out);
}

function flute(c, out, t, midi, dur, gain) {
  const f = mtof(midi), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
  lfo.frequency.value = 5 + Math.random();
  lg.gain.value = f * 0.004;
  lfo.connect(lg);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.14);
  g.gain.setValueAtTime(gain, t + Math.max(0.15, dur - 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  for (const [type, mul, lv] of [["sine", 1, 1], ["triangle", 2, 0.12]]) {
    const o = c.createOscillator(), og = c.createGain();
    o.type = type;
    o.frequency.value = f * mul;
    og.gain.value = lv;
    lg.connect(o.frequency);
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  lfo.start(t);
  lfo.stop(t + dur + 0.05);
  g.connect(out);
}

function clashAt(c, o, t, g = 1, f0 = 2300) {
  noise(c, o, t, { dur: 0.12, gain: 0.3 * g, f: 2800, type: "highpass" });
  [[1, 0.45], [1.47, 0.35], [2.09, 0.3], [2.76, 0.2]].forEach(([m, d], i) =>
    tone(c, o, t, { f: f0 * m, dur: d, gain: (0.09 - i * 0.015) * g, a: 0.002 }));
}

const SFX = {
  click: { dur: 0.1, run(c, o, t) {
    tone(c, o, t, { f: 1400, dur: 0.04, gain: 0.16 });
    noise(c, o, t, { dur: 0.015, gain: 0.25, f: 3000 });
  } },
  card: { dur: 0.25, run(c, o, t) {
    noise(c, o, t, { dur: 0.13, gain: 0.22, f: 1800, to: 5000, type: "highpass", a: 0.03 });
    noise(c, o, t + 0.1, { dur: 0.03, gain: 0.3, f: 2800, q: 2 });
  } },
  bid: { dur: 0.35, run(c, o, t) {
    tone(c, o, t, { f: 150, to: 55, dur: 0.22, gain: 0.5 });
    tone(c, o, t, { f: 320, to: 200, dur: 0.07, type: "triangle", gain: 0.2 });
    noise(c, o, t, { dur: 0.08, gain: 0.25, f: 500, type: "lowpass" });
  } },
  turn: { dur: 1.3, run(c, o, t) {
    [[1, 0.12, 1.1], [2, 0.05, 0.7], [2.76, 0.03, 0.5], [5.4, 0.015, 0.3]].forEach(([m, gn, d]) =>
      tone(c, o, t, { f: 784 * m, dur: d, gain: gn, a: 0.004 }));
  } },
  place: { dur: 0.5, run(c, o, t) {
    tone(c, o, t, { f: 260, to: 130, dur: 0.1, type: "triangle", gain: 0.3 });
    noise(c, o, t, { dur: 0.04, gain: 0.2, f: 1100, q: 2 });
    [0.13, 0.25, 0.37].forEach((at, i) =>
      noise(c, o, t + at, { dur: 0.07, gain: 0.07 - i * 0.015, f: 420, type: "lowpass" }));
  } },
  march: { dur: 1.7, run(c, o, t) {
    for (let i = 0; i < 6; i++) {
      const s = t + i * 0.25, w = i % 2 ? 0.15 : 0.22;
      noise(c, o, s, { dur: 0.1, gain: w, f: 700, to: 300, type: "lowpass" });
      tone(c, o, s, { f: 90, dur: 0.08, gain: w * 0.5 });
    }
    [[0, 0.22], [0.5, 0.2], [0.75, 0.1], [1, 0.22], [1.25, 0.1]].forEach(([at, gn]) =>
      tone(c, o, t + at, { f: 100, to: 55, dur: 0.3, gain: gn, lp: 260 }));
  } },
  clash: { dur: 0.6, run(c, o, t) { clashAt(c, o, t); } },
  fight: { dur: 1.4, run(c, o, t) {
    [[0, 1, 2300], [0.22, 0.8, 2700], [0.41, 0.9, 2000], [0.7, 1, 2500]].forEach(([at, g, f]) => clashAt(c, o, t + at, g, f));
    noise(c, o, t + 0.05, { dur: 0.35, gain: 0.16, f: 700, to: 1100, q: 4, a: 0.06 });
    noise(c, o, t + 0.45, { dur: 0.4, gain: 0.14, f: 500, to: 850, q: 4, a: 0.08 });
    noise(c, o, t + 0.9, { dur: 0.35, gain: 0.1, f: 800, to: 600, q: 3, a: 0.06 });
  } },
  castle: { dur: 1.5, run(c, o, t) {
    tone(c, o, t, { f: 80, to: 38, dur: 0.55, gain: 0.55 });
    noise(c, o, t, { dur: 0.3, gain: 0.3, f: 300, type: "lowpass" });
    [[59, 0.35, 0.18], [64, 0.5, 0.18], [68, 0.65, 0.18], [71, 0.8, 0.6]].forEach(([m, at, d]) =>
      brass(c, o, t + at, m, { dur: d, gain: 0.09, a: 0.03 }));
  } },
  gate: { dur: 1.9, run(c, o, t) {
    const osc = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain();
    osc.type = "sawtooth";
    for (let i = 0; i < 26; i++) osc.frequency.setValueAtTime(rnd(70, 120) + i * 3, t + i * 0.045);
    bp.type = "bandpass";
    bp.frequency.value = 380;
    bp.Q.value = 5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    osc.connect(bp).connect(g).connect(o);
    osc.start(t);
    osc.stop(t + 1.25);
    noise(c, o, t, { dur: 1.5, gain: 0.5, f: 140, type: "lowpass", a: 0.4 });
    tone(c, o, t + 1.25, { f: 60, to: 35, dur: 0.45, gain: 0.5 });
    noise(c, o, t + 1.25, { dur: 0.25, gain: 0.25, f: 220, type: "lowpass" });
  } },
  score: { dur: 1.8, run(c, o, t) {
    [64, 65, 68, 69, 71, 72, 74, 76].forEach((m, i) => pluck(c, o, t + i * 0.085, m, { gain: 0.12, dur: 0.9 }));
    tone(c, o, t + 0.75, { f: mtof(88), dur: 0.9, gain: 0.05 });
    tone(c, o, t + 0.75, { f: mtof(76), dur: 0.9, gain: 0.06, type: "triangle" });
  } },
  coin: { dur: 0.6, run(c, o, t) {
    tone(c, o, t, { f: 1568, dur: 0.25, gain: 0.12 });
    tone(c, o, t + 0.07, { f: 2093, dur: 0.4, gain: 0.12 });
    tone(c, o, t + 0.07, { f: 3136, dur: 0.2, gain: 0.03, type: "triangle" });
  } },
  king: { dur: 1.0, run(c, o, t) {
    brass(c, o, t, 71, { dur: 0.22, gain: 0.1, a: 0.03 });
    brass(c, o, t + 0.26, 76, { dur: 0.65, gain: 0.11, a: 0.04 });
    brass(c, o, t + 0.26, 64, { dur: 0.65, gain: 0.05, a: 0.05 });
  } },
  veto: { dur: 0.8, run(c, o, t) {
    brass(c, o, t, 45, { dur: 0.6, gain: 0.13, a: 0.02 });
    brass(c, o, t, 46, { dur: 0.6, gain: 0.09, a: 0.02 });
    tone(c, o, t, { f: 90, to: 45, dur: 0.2, gain: 0.3 });
  } },
  reveal: { dur: 1.0, run(c, o, t) {
    let at = 0;
    for (let i = 0; i < 12; i++) {
      noise(c, o, t + at, { dur: 0.018, gain: 0.3, f: 3200, q: 4 });
      tone(c, o, t + at, { f: 1600 + i * 40, dur: 0.02, gain: 0.07, type: "triangle" });
      at += 0.085 - 0.055 * (i / 11);
    }
    tone(c, o, t + at + 0.02, { f: 200, to: 120, dur: 0.14, type: "triangle", gain: 0.25 });
    noise(c, o, t + at + 0.02, { dur: 0.06, gain: 0.18, f: 800 });
  } },
  disc: { dur: 0.1, run(c, o, t) {
    noise(c, o, t, { dur: 0.02, gain: 0.55, f: 2200, q: 3 });
    tone(c, o, t, { f: 1800, dur: 0.03, gain: 0.14, type: "triangle" });
  } },
  error: { dur: 0.4, run(c, o, t) {
    tone(c, o, t, { f: 92, dur: 0.28, type: "sawtooth", gain: 0.18, lp: 400 });
    tone(c, o, t, { f: 98, dur: 0.28, type: "sawtooth", gain: 0.18, lp: 400 });
  } },
  win: { dur: 3.9, run(c, o, t) {
    [[64, 0, 0.14], [64, 0.17, 0.14], [71, 0.34, 0.28]].forEach(([m, at, d]) => brass(c, o, t + at, m, { dur: d, gain: 0.1, a: 0.02 }));
    [64, 68, 71, 76].forEach((m) => brass(c, o, t + 0.65, m, { dur: 1.3, gain: 0.06, a: 0.08 }));
    [0, 0.65].forEach((at) => {
      tone(c, o, t + at, { f: 90, to: 50, dur: 0.5, gain: 0.35 });
      noise(c, o, t + at, { dur: 0.3, gain: 0.2, f: 250, type: "lowpass" });
    });
    [76, 77, 80, 81, 83, 84, 86, 88].forEach((m, i) => pluck(c, o, t + 1.0 + i * 0.065, m, { gain: 0.08, dur: 1.0 }));
    [52, 59, 64, 68, 71, 76].forEach((m, i) => pluck(c, o, t + 1.7 + i * 0.035, m, { gain: 0.09, dur: 2.0 }));
  } },
};

const STEP = 60 / 76 / 2;
const PCS = new Set([9, 11, 0, 2, 4, 5, 7, 8]);
const CHORDS = [
  { root: 45, tones: [57, 60, 64, 69], pcs: [9, 0, 4] },
  { root: 43, tones: [55, 59, 62, 67], pcs: [7, 11, 2] },
  { root: 41, tones: [53, 57, 60, 65], pcs: [5, 9, 0] },
  { root: 40, tones: [52, 56, 59, 64], pcs: [4, 8, 11] },
];
for (const ch of CHORDS) {
  const clash = ch.root === 40 ? 7 : 8;
  ch.scale = [];
  for (let m = 60; m <= 88; m++) if (PCS.has(m % 12) && m % 12 !== clash) ch.scale.push(m);
}
const PLAIN = [0, 1, 2, 3];
const BRIDGE = [2, 3, 0, 3];
const RHYTHMS = {
  none: [[]],
  sparse: [[[0, 6]], [[0, 4], [4, 4]], [[2, 5]], []],
  medium: [[[0, 3], [3, 1], [4, 4]], [[0, 2], [2, 2], [4, 4]], [[0, 4], [4, 2], [6, 2]]],
  dense: [[[0, 3], [3, 1], [4, 2], [6, 2]], [[0, 1], [1, 1], [2, 2], [4, 4]]],
};
const SECTIONS = [
  { name: "intro", prog: PLAIN, arp: "slow", arpGain: 0.8, mel: "none", perc: 0, lo: 64, hi: 76 },
  { name: "verse", prog: PLAIN, arp: "full", arpGain: 1, mel: "sparse", perc: 0, lo: 64, hi: 76 },
  { name: "verse2", prog: PLAIN, arp: "full", arpGain: 1, mel: "medium", perc: 1, lo: 66, hi: 78 },
  { name: "bridge", prog: BRIDGE, arp: "strum", arpGain: 0.9, mel: "sparse", perc: 0, lo: 72, hi: 84 },
  { name: "full", prog: PLAIN, arp: "full", arpGain: 1, mel: "dense", perc: 2, lo: 67, hi: 81 },
  { name: "outro", prog: PLAIN, arp: "slow", arpGain: 0.7, mel: "sparse", perc: 0, lo: 64, hi: 76 },
];
const BARS_PER_SECTION = 8;
export const CYCLE_BARS = SECTIONS.length * BARS_PER_SECTION;
export const CYCLE_SECONDS = CYCLE_BARS * 8 * STEP;
const ARP_PATTERNS = [[0, 1, 2, 3, 2, 1, 2, 1], [0, 2, 1, 3, 1, 2, 3, 2], [0, 1, 2, 1, 3, 2, 1, 2]];

function impulse(c) {
  const len = Math.floor(c.sampleRate * 2.4), b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  return b;
}

function createMusic(c, dest, startAt, startBar = 0) {
  const bus = c.createGain(), dry = c.createGain(), verb = c.createConvolver(), wet = c.createGain();
  verb.buffer = impulse(c);
  wet.gain.value = 0.3;
  dry.connect(bus);
  dry.connect(verb);
  verb.connect(wet).connect(bus);
  bus.connect(dest);

  const drone = c.createGain(), dlp = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
  drone.gain.value = 0.05;
  dlp.type = "lowpass";
  dlp.frequency.value = 320;
  lfo.frequency.value = 0.06;
  lg.gain.value = 120;
  lfo.connect(lg).connect(dlp.frequency);
  const droneOscs = [[mtof(40), "sine", 1], [mtof(52), "triangle", 0.5], [mtof(47), "sine", 0.35]].map(([f, type, lv]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.value = lv;
    o.connect(g).connect(dlp);
    o.start(startAt);
    return o;
  });
  dlp.connect(drone).connect(dry);
  lfo.start(startAt);

  let step = startBar * 8, next = startAt, mel = 69, arpPat = ARP_PATTERNS[0], rhythm = [];
  const humanize = () => rnd(0, 0.014);

  function dum(t, g) {
    tone(c, dry, t, { f: 150, to: 70, dur: 0.2, gain: 0.22 * g });
    noise(c, dry, t, { dur: 0.04, gain: 0.08 * g, f: 600, type: "lowpass" });
  }
  function tak(t, g) {
    noise(c, dry, t, { dur: 0.05, gain: 0.1 * g, f: 2600, q: 1.5 });
    tone(c, dry, t, { f: 420, dur: 0.05, type: "triangle", gain: 0.05 * g });
  }
  function nextMelodyNote(ch, sec, forceChord) {
    const inRange = ch.scale.filter((m) => m >= sec.lo && m <= sec.hi);
    const chordTones = inRange.filter((m) => ch.pcs.includes(m % 12));
    let n;
    if (forceChord || Math.random() < 0.6) {
      const near = chordTones.filter((m) => Math.abs(m - mel) <= 7 && m !== mel);
      n = pick(near.length ? near : chordTones);
    } else {
      let i = inRange.reduce((b, m, k) => (Math.abs(m - mel) < Math.abs(inRange[b] - mel) ? k : b), 0);
      i = Math.min(inRange.length - 1, Math.max(0, i + pick([-2, -1, 1, 2])));
      n = inRange[i];
    }
    mel = n;
    return n;
  }

  function playStep(s, t) {
    const bar = Math.floor(s / 8) % CYCLE_BARS, k = s % 8;
    const sec = SECTIONS[Math.floor(bar / BARS_PER_SECTION)];
    const within = bar % BARS_PER_SECTION;
    const ch = CHORDS[sec.prog[Math.floor(within / 2)]];

    if (k === 0) {
      arpPat = pick(ARP_PATTERNS);
      rhythm = pick(RHYTHMS[sec.mel]);
      const forceChordAt = within % 2 === 1 ? rhythm.length - 1 : -1;
      rhythm.forEach(([at, len], i) => {
        if (Math.random() < 0.12) return;
        const n = nextMelodyNote(ch, sec, i === forceChordAt);
        flute(c, dry, t + at * STEP + humanize(), n, len * STEP * 1.05, 0.075);
      });
    }

    const ag = sec.arpGain;
    if (sec.arp === "full") {
      if (Math.random() > 0.1) pluck(c, dry, t + humanize(), ch.tones[arpPat[k]], { gain: (k === 0 ? 0.1 : 0.07) * ag, dur: 1.2 });
    } else if (sec.arp === "slow") {
      if (k % 2 === 0) pluck(c, dry, t + humanize(), ch.tones[arpPat[k]], { gain: (k === 0 ? 0.09 : 0.065) * ag, dur: 1.5 });
    } else if ([0, 3, 4, 6].includes(k)) {
      const up = k === 3 || k === 6;
      const order = up ? [...ch.tones].reverse() : ch.tones;
      order.forEach((m, i) => pluck(c, dry, t + i * 0.022, m, { gain: 0.055 * ag, dur: 0.9, bright: 1.2 }));
    }

    if (k === 0) pluck(c, dry, t, ch.root, { gain: 0.13, dur: 2.2, bright: 0.5 });
    if (k === 4 && sec.name !== "intro") pluck(c, dry, t + humanize(), ch.root + (Math.random() < 0.4 ? 7 : 0), { gain: 0.08, dur: 1.4, bright: 0.5 });

    if (sec.perc > 0) {
      if (k === 0) dum(t, 1);
      if (k === 4) dum(t, 0.6);
      if (k % 2 === 1 && Math.random() < 0.6) noise(c, dry, t + humanize(), { dur: 0.035, gain: 0.045, f: 7000, type: "highpass" });
      if (sec.perc > 1 && (k === 3 || k === 6) && Math.random() < 0.85) tak(t, 1);
    }
  }

  return {
    bus,
    advance(until) {
      while (next < until) {
        playStep(step, next);
        step++;
        next += STEP;
      }
    },
    dispose() {
      const t = c.currentTime;
      for (const o of [...droneOscs, lfo]) try { o.stop(t); } catch {}
      bus.disconnect();
    },
  };
}

function buildChain(c) {
  const sfxBus = c.createGain(), musicBus = c.createGain(), duck = c.createGain(), musicGain = c.createGain(), sfxGain = c.createGain();
  const mix = c.createGain(), comp = c.createDynamicsCompressor(), clip = c.createWaveShaper(), master = c.createGain();
  comp.threshold.value = -16;
  comp.knee.value = 18;
  comp.ratio.value = 4;
  comp.attack.value = 0.008;
  comp.release.value = 0.25;
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) curve[i] = 0.95 * Math.tanh((i / 1024 - 1) * 1.0);
  clip.curve = curve;
  clip.oversample = "2x";
  musicBus.connect(duck).connect(musicGain).connect(mix);
  sfxBus.connect(sfxGain).connect(mix);
  mix.connect(comp).connect(clip).connect(master).connect(c.destination);
  return { sfxBus, musicBus, duck, musicGain, sfxGain, master };
}

const MUSIC_TRIM = 0.7;
let ctx = null, chain = null, music = null, timer = null;
let wantMusic = false, masterVol = 1, musicVol = 0.5, sfxVol = 0.8;

function applyVolumes() {
  if (!chain) return;
  const t = ctx.currentTime;
  chain.musicGain.gain.setTargetAtTime(musicVol * MUSIC_TRIM, t, 0.03);
  chain.sfxGain.gain.setTargetAtTime(sfxVol, t, 0.03);
  chain.master.gain.setTargetAtTime(masterVol, t, 0.03);
}

function duckMusic(c, ch, dur) {
  const g = ch.duck.gain, t = c.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.setTargetAtTime(0.55, t, 0.03);
  g.setTargetAtTime(1, t + Math.min(dur, 1.2) * 0.6 + 0.1, 0.3);
}

function pump() {
  if (!music) return;
  music.advance(ctx.currentTime + 2);
  timer = setTimeout(pump, 250);
}

export const audio = {
  init() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch { ctx = null; return; }
    chain = buildChain(ctx);
    chain.musicGain.gain.value = musicVol * MUSIC_TRIM;
    chain.sfxGain.gain.value = sfxVol;
    chain.master.gain.value = masterVol;
    ctx.resume();
    if (wantMusic) this.startMusic();
  },
  play(name) {
    const def = SFX[name];
    if (!ctx || masterVol === 0 || sfxVol === 0 || !def) return;
    if (ctx.state === "suspended") ctx.resume();
    try {
      def.run(ctx, chain.sfxBus, ctx.currentTime + 0.005);
      duckMusic(ctx, chain, def.dur);
    } catch {}
  },
  startMusic() {
    wantMusic = true;
    if (!ctx || music) return;
    const t = ctx.currentTime;
    music = createMusic(ctx, chain.musicBus, t + 0.1);
    music.bus.gain.setValueAtTime(0.0001, t);
    music.bus.gain.linearRampToValueAtTime(1, t + 2.5);
    pump();
  },
  stopMusic() {
    wantMusic = false;
    if (!ctx || !music) return;
    const m = music, t = ctx.currentTime;
    music = null;
    clearTimeout(timer);
    m.bus.gain.cancelScheduledValues(t);
    m.bus.gain.setValueAtTime(m.bus.gain.value, t);
    m.bus.gain.linearRampToValueAtTime(0, t + 1.2);
    setTimeout(() => m.dispose(), 1500);
  },
  setMasterVolume(v) { masterVol = clamp01(v); applyVolumes(); },
  setMusicVolume(v) { musicVol = clamp01(v); applyVolumes(); },
  setSfxVolume(v) { sfxVol = clamp01(v); applyVolumes(); },
  getMusicVolume() { return musicVol; },
  getSfxVolume() { return sfxVol; },
};

export const SFX_NAMES = Object.keys(SFX);

export async function renderOffline({ sfx, music: musicSeconds, startBar = 0, dry = false, sampleRate = 44100 }) {
  const secs = musicSeconds ?? SFX[sfx].dur + 0.6;
  const c = new OfflineAudioContext(2, Math.ceil(sampleRate * secs), sampleRate);
  let out;
  if (dry) {
    out = c.createGain();
    out.gain.value = musicSeconds ? MUSIC_TRIM * musicVol : sfxVol;
    out.connect(c.destination);
  } else {
    const ch = buildChain(c);
    ch.musicGain.gain.value = musicVol * MUSIC_TRIM;
    ch.sfxGain.gain.value = sfxVol;
    out = musicSeconds ? ch.musicBus : ch.sfxBus;
  }
  if (musicSeconds) {
    const m = createMusic(c, out, 0, startBar);
    m.advance(musicSeconds);
  } else SFX[sfx].run(c, out, 0.005);
  const buf = await c.startRendering();
  const d = buf.getChannelData(0);
  let peak = 0, sum = 0, last = 0;
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > peak) peak = a;
    sum += d[i] * d[i];
    if (a > 0.001) last = i;
  }
  const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  return { peakDb: db(peak), rmsDb: db(Math.sqrt(sum / d.length)), length: last / sampleRate, seconds: secs };
}
