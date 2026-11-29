// Porkerface audio: everything is synthesized with Web Audio, no assets.
// createAudio({ context }) accepts an OfflineAudioContext for tests; then the
// scheduler is not timer driven and the caller advances it with _pump(seconds).

export function createAudio(options = {}) {
  const offline = !!options.context;
  const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
  let ctx = options.context || null;
  let built = false;
  let musicOn = true;
  let sfxOn = true;
  let wantName = null;
  let cur = null;
  let tv = 0;
  let iv = 0;
  let heartNext = 0;
  let offUntil = 0;
  let musicVol = 1, sfxVol = 1;
  let master, sfxBus, musicGain, mlp, trem, lfo, lfoAmp, dg, dlp, d1, d2, noiseBuf;

  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // ---------- synthesis primitives ----------

  function filt(n, [type, f, f1, q = 0.8], t, dur) {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + dur);
    n.connect(b);
    return b;
  }

  function lfoOn(param, t, dur, rate, depth) {
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    l.frequency.value = rate;
    lg.gain.value = depth;
    l.connect(lg);
    lg.connect(param);
    l.start(t);
    l.stop(t + dur + 0.05);
    l.onended = () => { l.disconnect(); lg.disconnect(); };
  }

  function tone(d, t, o) {
    const { type = 'sine', f = 440, f1 = f, dur = 0.2, vol = 0.3, a = 0.004, det = 0, fl, vib } = o;
    const os = ctx.createOscillator();
    const g = ctx.createGain();
    os.type = type;
    os.detune.value = det;
    os.frequency.setValueAtTime(f, t);
    if (f1 !== f) os.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(a, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    (fl ? filt(os, fl, t, dur) : os).connect(g);
    g.connect(d);
    if (vib) lfoOn(os.frequency, t, dur, vib[0], vib[1]);
    os.start(t);
    os.stop(t + dur + 0.05);
    os.onended = () => { os.disconnect(); g.disconnect(); };
  }

  // Held note with a plateau, for drones, cello and pads.
  function sustain(d, t, o) {
    const { type = 'sawtooth', f = 100, dur = 1, vol = 0.2, a = 0.3, rel = 0.4, fl, am, vib } = o;
    const os = ctx.createOscillator();
    const g = ctx.createGain();
    os.type = type;
    os.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, t + dur - rel);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    (fl ? filt(os, fl, t, dur) : os).connect(g);
    let tail = g;
    if (am) {
      const amg = ctx.createGain();
      amg.gain.value = 1 - am[1] / 2;
      lfoOn(amg.gain, t, dur, am[0], am[1] / 2);
      g.connect(amg);
      tail = amg;
    }
    tail.connect(d);
    if (vib) lfoOn(os.frequency, t, dur, vib[0], vib[1]);
    os.start(t);
    os.stop(t + dur + 0.05);
    os.onended = () => { os.disconnect(); g.disconnect(); };
  }

  function noise(d, t, o) {
    const { dur = 0.1, vol = 0.3, a = 0.002, fl = ['bandpass', 2000] } = o;
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(a, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    filt(s, fl, t, dur).connect(g);
    g.connect(d);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    s.onended = () => { s.disconnect(); g.disconnect(); };
  }

  // Two-operator FM: electric piano, music box, bells.
  function fm(d, t, o) {
    const { f, ratio = 1, idx = 1, idx1 = 0.05, dur = 0.5, vol = 0.2, a = 0.004, det = 0 } = o;
    const c = ctx.createOscillator();
    const m = ctx.createOscillator();
    const mg = ctx.createGain();
    const g = ctx.createGain();
    c.frequency.value = f;
    c.detune.value = det;
    m.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * idx, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(f * idx1, 0.01), t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    m.connect(mg);
    mg.connect(c.frequency);
    c.connect(g);
    g.connect(d);
    c.start(t);
    m.start(t);
    c.stop(t + dur + 0.05);
    m.stop(t + dur + 0.05);
    c.onended = () => { c.disconnect(); m.disconnect(); mg.disconnect(); g.disconnect(); };
  }

  // Karplus-Strong. Buffers are cached per integer delay length and re-pitched
  // with playbackRate, so repeated notes cost one source node.
  const ksCache = new Map();
  function ksBuffer(f, damp, soft) {
    const N = Math.max(2, Math.round(ctx.sampleRate / f));
    const key = `${N}|${damp}|${soft}`;
    let e = ksCache.get(key);
    if (!e) {
      const len = Math.floor(ctx.sampleRate);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const out = buf.getChannelData(0);
      const line = new Float32Array(N);
      for (let i = 0; i < N; i++) line[i] = Math.random() * 2 - 1;
      for (let p = 0; p < soft; p++) for (let i = N - 1; i > 0; i--) line[i] = (line[i] + line[i - 1]) / 2;
      let p = 0;
      for (let i = 0; i < len; i++) {
        const k = (p + 1) % N;
        const v = line[p];
        out[i] = v;
        line[p] = damp * 0.5 * (v + line[k]);
        p = k;
      }
      e = { buf, base: ctx.sampleRate / N };
      ksCache.set(key, e);
    }
    return e;
  }

  function pluck(d, t, f, o = {}) {
    const { vol = 0.3, damp = 0.996, dur = 0.9, lp = 5000, det = 0, soft = 0 } = o;
    const { buf, base } = ksBuffer(f, damp, soft);
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    const b = ctx.createBiquadFilter();
    s.buffer = buf;
    s.playbackRate.value = (f / base) * 2 ** (det / 1200);
    b.type = 'lowpass';
    b.frequency.value = lp;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(dur, 0.95));
    s.connect(b);
    b.connect(g);
    g.connect(d);
    s.start(t);
    s.stop(t + Math.min(dur, 0.95) + 0.05);
    s.onended = () => { s.disconnect(); g.disconnect(); };
  }

  // ---------- shared music voices ----------

  const hat = (d, t, v = 0.12, f = 7500, dur = 0.04) => noise(d, t, { dur, vol: v, a: 0.001, fl: ['highpass', f] });
  const swish = (d, t, v = 0.1, dur = 0.16) => noise(d, t, { dur, vol: v, a: dur * 0.4, fl: ['bandpass', 3200, null, 0.8] });
  const kick = (d, t, v = 0.3, f = 80) => tone(d, t, { f, f1: 40, dur: 0.22, vol: v, a: 0.003 });
  const wood = (d, t, f, v = 0.25) => {
    tone(d, t, { f, f1: f * 0.9, dur: 0.05, vol: v, a: 0.001 });
    noise(d, t, { dur: 0.03, vol: v * 0.6, a: 0.001, fl: ['bandpass', f * 1.4, null, 3] });
  };
  const bass = (d, t, m, vol = 0.4, dur = 0.5) => {
    const f = mtof(m);
    tone(d, t, { type: 'triangle', f, dur, vol, a: 0.012, fl: ['lowpass', 520, 220] });
    tone(d, t, { f: f * 2, dur: dur * 0.4, vol: vol * 0.25, a: 0.004 });
    noise(d, t, { dur: 0.03, vol: vol * 0.3, a: 0.001, fl: ['lowpass', 500] });
  };
  const epiano = (d, t, m, dur = 0.7, vol = 0.1) => {
    const f = mtof(m);
    fm(d, t, { f, ratio: 1, idx: 1.4, idx1: 0.15, dur, vol, a: 0.006 });
    fm(d, t, { f: f * 4, ratio: 1, idx: 0.3, idx1: 0.02, dur: 0.22, vol: vol * 0.18, a: 0.002 });
  };
  const honky = (d, t, m, dur = 0.35, vol = 0.08) => {
    const f = mtof(m);
    const off = ((m * 37) % 23) - 11;
    for (const c of [off * 2 - 14, off * 2 + 17, off * 2 + 1]) {
      tone(d, t, { type: 'sawtooth', f, det: c, dur, vol: vol * 0.55, a: 0.002, fl: ['lowpass', 3200, 700, 0.9] });
    }
    noise(d, t, { dur: 0.02, vol: vol * 0.5, a: 0.001, fl: ['bandpass', 2500, null, 1] });
  };
  const strum = (d, t, notes, up, vol) => {
    (up ? [...notes].reverse() : notes).forEach((m, i) =>
      pluck(d, t + i * 0.014, mtof(m), { vol, damp: 0.995, dur: 0.7, lp: 4200, soft: 1 }));
  };

  // Bass line: chord root on 1 and 3, chord tone or chromatic approach elsewhere.
  function walk(d, t, s, bar, prog, vol) {
    const [c1, c2] = prog[bar % prog.length];
    const ch = s < 8 ? c1 : c2;
    const side = Math.random() < 0.5 ? 1 : -1;
    let m;
    if (s === 0 || s === 8) m = ch.r;
    else if (s === 4) m = c2 !== c1 ? c2.r + side : ch.r + pick([ch.t3, ch.t5]);
    else {
      const next = prog[(bar + 1) % prog.length][0];
      m = next !== c2 ? next.r + side : ch.r + pick([ch.t5, 12]);
    }
    bass(d, t, m, vol);
  }

  // ---------- tracks ----------

  const ch = (r, t3, t5, v) => ({ r, t3, t5, v });
  const L_EM = ch(40, 3, 6, [52, 55, 58, 62]);
  const L_A = ch(45, 4, 7, [55, 59, 61, 64]);
  const L_A9 = ch(45, 4, 7, [55, 58, 61, 64]);
  const L_DM = ch(38, 3, 7, [53, 57, 60, 64]);
  const L_GM = ch(43, 3, 7, [53, 58, 62, 67]);
  const L_C = ch(48, 4, 7, [52, 55, 58, 64]);
  const L_F = ch(41, 4, 7, [52, 57, 60, 65]);
  const LOBBY = [[L_EM, L_EM], [L_A, L_A], [L_DM, L_DM], [L_DM, L_DM], [L_GM, L_GM], [L_C, L_C], [L_F, L_F], [L_EM, L_A9]];
  const LOBBY_MEL = [64, 65, 67, 69, 72, 74, 76];

  const P_AM = ch(33, 3, 7, [45, 52, 57, 60, 64]);
  const P_G = ch(31, 4, 7, [43, 50, 55, 59, 62]);
  const P_F = ch(29, 4, 7, [41, 48, 53, 57, 60]);
  const P_E = ch(28, 4, 7, [40, 47, 52, 56, 59]);
  const PEPPER = [P_AM, P_G, P_F, P_E];
  const PEP_TRUMPET = [[76, 72], [74, 71], [72, 69], [71, 68]];
  const PEP_ARP = [0, 2, 3, 4, 3, 2, 3, 1];
  const SON_CLAVE = new Set([0, 3, 6, 10, 12]);

  const Z_EM = ch(40, 3, 7, [64, 67, 71]);
  const Z_AM = ch(45, 3, 7, [64, 69, 72]);
  const Z_C = ch(48, 4, 7, [64, 67, 72]);
  const Z_B7 = ch(47, 4, 7, [63, 66, 69]);
  const PEST = [Z_EM, Z_EM, Z_AM, Z_EM, Z_C, Z_B7, Z_EM, Z_B7];
  const BOX_SCALE = [76, 78, 79, 81, 83, 84, 87, 88];

  const H_GM = ch(43, 3, 7, [55, 58, 62, 67]);
  const H_CM = ch(48, 3, 7, [60, 63, 67, 72]);
  const H_D7 = ch(50, 4, 7, [57, 60, 62, 66]);
  const HS = [[H_GM, H_GM], [H_GM, H_GM], [H_CM, H_CM], [H_GM, H_GM], [H_D7, H_D7], [H_CM, H_D7], [H_GM, H_GM], [H_D7, H_D7]];
  const HS_BLUES = [67, 70, 72, 73, 74, 77, 79];

  const TRACKS = {
    lobby: {
      bpm: 84, steps: 16, swing: 0.45, hatF: 8500,
      init(S) { S.mel = 0; },
      step(S, s, t, d) {
        const [c1, c2] = LOBBY[S.bar % 8];
        const c = s < 8 ? c1 : c2;
        if (s % 4 === 0) walk(d, t, s, S.bar, LOBBY, 0.42);
        if (s === 0 && Math.random() < 0.6) c.v.forEach((m) => epiano(d, t + rnd(0, 0.012), m, 1.6, 0.05));
        else if ((s === 6 && Math.random() < 0.6) || (s === 10 && Math.random() < 0.5) || (s === 14 && Math.random() < 0.25)) {
          c.v.forEach((m) => epiano(d, t + rnd(0, 0.01), m, 0.45, 0.055));
        }
        if (s % 2 === 0 && S.mel <= 0 && Math.random() < 0.16) {
          const m = pick(c.v) + 12 + pick([0, 0, 2]);
          epiano(d, t, m, 1.1, 0.075);
          epiano(d, t + 0.43, m, 0.9, 0.025);
          S.mel = 4;
        } else if (s % 2 === 0) S.mel--;
        if (s % 4 === 0) hat(d, t, 0.07, 7000, 0.06);
        if (s === 6 || s === 14) hat(d, t, 0.045, 7000, 0.05);
        if (s === 4 || s === 12) swish(d, t, 0.09);
        if (s === 0 && S.bar % 8 === 7 && Math.random() < 0.5) epiano(d, t + 1.4, pick(LOBBY_MEL), 1.2, 0.05);
      },
    },

    pepper: {
      bpm: 104, steps: 16, swing: 0, hatF: 4500,
      init(S) { S.sd = 60 / 104 / 4; },
      step(S, s, t, d) {
        const bar = S.bar % 4;
        const c = PEPPER[bar];
        const cycle = 64 * S.sd;
        if (bar === 0 && s === 0) {
          sustain(d, t, { f: mtof(33), dur: cycle + 0.9, vol: 0.1, a: 0.9, rel: 0.9, fl: ['lowpass', 190, null, 0.7], vib: [0.4, 0.8] });
          sustain(d, t, { type: 'sine', f: mtof(40), dur: cycle + 0.9, vol: 0.06, a: 0.9, rel: 0.9 });
        }
        const odd = s % 2 === 1;
        if (!odd || (iv > 0.5 && Math.random() < iv * 0.8)) {
          const i = PEP_ARP[(s >> 1) % 8];
          if (Math.random() > 0.08) {
            pluck(d, t, mtof(c.v[i] + (odd ? 12 : 0)), { vol: i === 0 ? 0.22 : 0.14, damp: 0.994, dur: 0.6, lp: 3200, soft: 1 });
          }
        }
        if (SON_CLAVE.has(s)) wood(d, t, 2400, 0.16);
        if (s === 14 && Math.random() < 0.4) for (let k = 0; k < 3; k++) noise(d, t + k * 0.03, { dur: 0.025, vol: 0.2, a: 0.001, fl: ['bandpass', 1900, null, 2.5] });
        if (s === 0 || s === 8) kick(d, t, 0.2, 70);
        if (bar === 3 && s === 12) strum(d, t, c.v, false, 0.17);
        if (bar === 3 && s === 14) strum(d, t, c.v, true, 0.1);
        if (bar === 1 && s === 0 && Math.random() < 0.3) strum(d, t, c.v, false, 0.12);
        if ((S.bar >> 2) % 2 === 1 && (s === 0 || s === 10) && Math.random() < 0.6) {
          const [hi, lo] = PEP_TRUMPET[bar];
          for (const m of [hi, lo]) {
            tone(d, t, { type: 'sawtooth', f: mtof(m), dur: s === 0 ? 0.6 : 0.25, vol: 0.05, a: 0.02, vib: [5.5, 3], fl: ['lowpass', 1200, 2600, 1.2] });
          }
        }
      },
    },

    pest: {
      bpm: 126, steps: 12, swing: 0, hatF: 6000,
      init(S) { S.sd = 60 / 126 / 4; S.box = 3; },
      step(S, s, t, d) {
        const bar = S.bar % 8;
        const c = PEST[bar];
        const crawl = bar % 4 === 1 || bar % 4 === 3;
        if (s === 0) {
          pluck(d, t, mtof(c.r), { vol: 0.3, damp: 0.99, dur: 0.5, lp: 900 });
          if (bar % 2 === 0) {
            sustain(d, t, { f: mtof(c.r), dur: 24 * S.sd + 0.3, vol: 0.1, a: 0.5, rel: 0.5, fl: ['lowpass', 300, null, 2.5], am: [34, 0.75], vib: [5, 1.5] });
          }
        }
        if (crawl && s % 2 === 0) {
          const i = s / 2;
          const m = bar % 4 === 3 ? 52 + i + (bar > 3 ? 12 : 0) : 70 - i;
          pluck(d, t, mtof(m), { vol: 0.13, damp: 0.988, dur: 0.22, lp: 2800 });
        } else if (!crawl && (s === 4 || s === 8)) {
          c.v.forEach((m) => pluck(d, t + rnd(0, 0.012), mtof(m), { vol: 0.07, damp: 0.985, dur: 0.16, lp: 3500 }));
        }
        if (s % 4 === 0 && Math.random() < [0.85, 0.35, 0.55][s / 4]) {
          const dir = Math.random() < 0.6 ? -1 : 1;
          S.box = clamp(S.box + dir * pick([1, 1, 2]), 0, 7);
          if (s === 0 && bar % 4 === 3) S.box = pick([0, 4]);
          const f = mtof(BOX_SCALE[S.box]);
          fm(d, t, { f, ratio: 5, idx: 0.5, idx1: 0.01, dur: 1.4, vol: 0.09, a: 0.002, det: rnd(-9, 9) });
        }
        if ((s === 0 && Math.random() < 0.3) || (s === 6 && Math.random() < 0.25)) {
          wood(d, t, 3200, 0.1);
        }
      },
    },

    hs: {
      bpm: 138, steps: 16, swing: 0.55, hatF: 7500,
      step(S, s, t, d) {
        const [c1, c2] = HS[S.bar % 8];
        const c = s < 8 ? c1 : c2;
        if (s % 4 === 0) walk(d, t, s, S.bar, HS, 0.42);
        if (s === 4 || s === 12) {
          c.v.slice(0, 3).forEach((m) => honky(d, t + rnd(0, 0.01), m, 0.3, 0.075));
          honky(d, t, c.v[0] - 12, 0.3, 0.07);
        } else if ((s === 2 || s === 10) && Math.random() < 0.35) {
          c.v.slice(1, 4).forEach((m) => honky(d, t, m, 0.2, 0.05));
        }
        if (s === 12 && Math.random() < 0.3) {
          for (let k = 0; k < 4; k++) honky(d, t + 0.19 + k * 0.07, pick(HS_BLUES), 0.2, 0.06);
        }
        if (S.bar % 8 === 7 && s === 12 && Math.random() < 0.5) {
          honky(d, t, c.v[3], 0.5, 0.08);
          honky(d, t, c.v[3] + 1, 0.5, 0.08);
        }
        if (s % 2 === 0 && Math.random() < 0.8) {
          const m = c.v[[1, 2, 3, 2][(s >> 1) % 4]] + 12;
          pluck(d, t, mtof(m), { vol: 0.1, damp: 0.99, dur: 0.3, lp: 7000 });
        }
        if (s === 4 || s === 12) {
          noise(d, t, { dur: 0.16, vol: 0.14, a: 0.02, fl: ['bandpass', 2800, null, 0.8] });
          tone(d, t, { f: 190, dur: 0.06, vol: 0.07 });
        }
        if (s === 0 || s === 8) kick(d, t, 0.18, 65);
        if (s % 4 === 0 || s === 6 || s === 14) hat(d, t, 0.05, 7500, 0.05);
      },
    },
  };

  // ---------- scheduler ----------

  function pump(horizon) {
    const S = cur;
    if (!S) return;
    const T = S.T;
    const sd = 60 / T.bpm / 4;
    while (S.next < horizon) {
      const s = S.s;
      const t = S.next + (T.swing && s % 4 === 2 ? T.swing * sd : 0) + rnd(-0.004, 0.004);
      T.step(S, s, Math.max(t, ctx.currentTime), S.out);
      if (iv > 0.3 && s % 2 === 1 && Math.random() < iv * 0.9) hat(S.out, t, 0.04 + 0.08 * iv, T.hatF);
      S.s = s + 1;
      if (S.s === T.steps) { S.s = 0; S.bar++; }
      S.next += sd;
    }
  }

  function heart(horizon, now) {
    if (iv < 0.05) { heartNext = Math.max(heartNext, now); return; }
    while (heartNext < horizon) {
      const v = 0.25 + 0.4 * iv;
      for (const [dt, k] of [[0, 1], [0.17, 0.7]]) {
        tone(musicGain, heartNext + dt, { f: 120, f1: 45, dur: 0.16, vol: v * k, a: 0.004, type: 'triangle' });
        tone(musicGain, heartNext + dt, { f: 60, f1: 38, dur: 0.2, vol: v * k * 0.8, a: 0.004 });
      }
      heartNext += 60 / (62 + 62 * iv);
    }
  }

  function tick() {
    if (!ctx || !built) return;
    const now = ctx.currentTime;
    const ahead = typeof document !== 'undefined' && document.hidden ? 1.2 : 0.15;
    iv += (tv - iv) * 0.08;
    if (!musicOn && now > offUntil) {
      if (cur) cur.next = now + 0.05;
      heartNext = now + 0.05;
      return;
    }
    if (cur && cur.next < now - 0.3) cur.next = now + 0.05;
    if (heartNext < now - 0.3) heartNext = now + 0.05;
    pump(now + ahead);
    heart(now + ahead, now);
  }

  function startTrack(name) {
    const now = ctx.currentTime;
    const fade = cur ? 1.5 : 0.6;
    if (cur) {
      const old = cur;
      old.out.gain.cancelScheduledValues(now);
      old.out.gain.setValueAtTime(Math.max(old.out.gain.value, 0.0001), now);
      old.out.gain.linearRampToValueAtTime(0, now + fade);
      if (!offline) setTimeout(() => old.out.disconnect(), (fade + 0.5) * 1000);
    }
    cur = null;
    const T = TRACKS[name];
    if (!T) return;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(1, now + fade);
    out.connect(trem);
    cur = { T, out, s: 0, bar: 0, next: now + 0.08 };
    if (T.init) T.init(cur);
  }

  function applyIntensity() {
    if (!built) return;
    const now = ctx.currentTime;
    const v = tv;
    const tc = 0.35;
    const depth = 0.45 * v;
    trem.gain.setTargetAtTime(1 - depth / 2, now, tc);
    lfoAmp.gain.setTargetAtTime(depth / 2, now, tc);
    lfo.frequency.setTargetAtTime(4.5 + 4 * v, now, tc);
    mlp.frequency.setTargetAtTime(9000 - 6500 * v, now, tc);
    mlp.Q.setTargetAtTime(0.7 + 1.6 * v, now, tc);
    dg.gain.setTargetAtTime(0.2 * v, now, tc);
    dlp.frequency.setTargetAtTime(160 + 700 * v, now, tc);
    d1.frequency.setTargetAtTime(55 + 14 * v, now, 1.2);
    d2.frequency.setTargetAtTime(82.4 + 21 * v, now, 1.2);
  }

  function build() {
    if (built) return;
    built = true;
    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.08;
    master = g(0.9);
    master.connect(comp);
    comp.connect(lim);
    lim.connect(ctx.destination);
    sfxBus = g(sfxOn ? 0.9 * sfxVol : 0);
    sfxBus.connect(master);
    musicGain = g(musicOn ? 0.22 * musicVol : 0);
    musicGain.connect(master);
    mlp = ctx.createBiquadFilter();
    mlp.type = 'lowpass';
    mlp.frequency.value = 9000;
    mlp.Q.value = 0.7;
    mlp.connect(musicGain);
    trem = g(1);
    trem.connect(mlp);
    lfo = ctx.createOscillator();
    lfo.frequency.value = 5;
    lfoAmp = g(0);
    lfo.connect(lfoAmp);
    lfoAmp.connect(trem.gain);
    lfo.start();
    dg = g(0);
    dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 160;
    d1 = ctx.createOscillator();
    d1.type = 'sawtooth';
    d1.frequency.value = 55;
    d2 = ctx.createOscillator();
    d2.frequency.value = 82.4;
    d1.connect(dlp);
    d2.connect(dlp);
    dlp.connect(dg);
    dg.connect(musicGain);
    d1.start();
    d2.start();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    applyIntensity();
    heartNext = ctx.currentTime + 0.05;
    if (!offline) {
      const loop = () => { setTimeout(loop, 25); try { tick(); } catch (e) { /* keep the clock alive */ } };
      loop();
    }
  }

  // ---------- sound effects ----------

  const FX = {
    cardSlide: (t, d) => noise(d, t, { dur: 0.17, vol: 0.5, a: 0.05, fl: ['bandpass', 1800, 4200, 1.2] }),
    cardFlip: (t, d) => {
      noise(d, t, { dur: 0.03, vol: 0.7, a: 0.001, fl: ['highpass', 3000] });
      noise(d, t + 0.045, { dur: 0.06, vol: 0.5, a: 0.001, fl: ['bandpass', 4500, 2500, 2] });
      tone(d, t + 0.045, { f: 700, f1: 300, dur: 0.05, vol: 0.2 });
    },
    cardDeal: (t, d) => {
      noise(d, t, { dur: 0.08, vol: 0.5, a: 0.015, fl: ['bandpass', 2600, 5200, 1] });
      tone(d, t + 0.065, { type: 'triangle', f: 210, f1: 110, dur: 0.08, vol: 0.4 });
      noise(d, t + 0.065, { dur: 0.04, vol: 0.4, fl: ['lowpass', 1500] });
    },
    shuffle: (t, d) => {
      for (let i = 0; i < 24; i++) {
        noise(d, t + i * 0.038 + rnd(0, 0.012), { dur: 0.05, vol: 0.3 + 0.2 * Math.sin((i / 24) * Math.PI), a: 0.002, fl: ['bandpass', rnd(2500, 5500), null, 1.5] });
      }
      tone(d, t + 0.96, { type: 'triangle', f: 190, f1: 100, dur: 0.09, vol: 0.35 });
    },
    coaster: (t, d) => {
      tone(d, t, { f: 330, f1: 160, dur: 0.09, vol: 1, a: 0.001 });
      noise(d, t, { dur: 0.05, vol: 0.9, a: 0.001, fl: ['bandpass', 1400, null, 1.5] });
    },
    coasterFlip: (t, d) => {
      noise(d, t, { dur: 0.15, vol: 0.4, a: 0.06, fl: ['bandpass', 700, 2800, 1.5] });
      tone(d, t + 0.15, { f: 420, f1: 190, dur: 0.08, vol: 0.55, a: 0.001 });
      noise(d, t + 0.15, { dur: 0.05, vol: 0.4, a: 0.001, fl: ['bandpass', 1600, null, 1.5] });
    },
    plate: (t, d) => {
      tone(d, t, { f: 2400, dur: 0.55, vol: 0.28, a: 0.001 });
      tone(d, t, { f: 3560, dur: 0.4, vol: 0.18, a: 0.001 });
      tone(d, t, { f: 5130, dur: 0.25, vol: 0.1, a: 0.001 });
      tone(d, t, { f: 180, f1: 120, dur: 0.08, vol: 0.4 });
      noise(d, t, { dur: 0.02, vol: 0.4, a: 0.001, fl: ['highpass', 4000] });
    },
    cup: (t, d) => {
      tone(d, t, { f: 430, f1: 300, dur: 0.14, vol: 1, a: 0.001 });
      tone(d, t, { type: 'triangle', f: 215, dur: 0.1, vol: 0.4, a: 0.001 });
      noise(d, t, { dur: 0.05, vol: 0.4, a: 0.001, fl: ['lowpass', 2200] });
    },
    cupLift: (t, d) => {
      noise(d, t, { dur: 0.32, vol: 0.4, a: 0.12, fl: ['bandpass', 600, 1900, 1.3] });
      tone(d, t, { f: 300, f1: 560, dur: 0.28, vol: 0.2, a: 0.1 });
      tone(d, t + 0.3, { f: 900, f1: 500, dur: 0.05, vol: 0.3, a: 0.001 });
    },
    chomp: (t, d) => {
      for (let i = 0; i < 2; i++) {
        const k = t + i * 0.13;
        noise(d, k, { dur: 0.1, vol: 0.8, a: 0.004, fl: ['lowpass', 1400, 300] });
        tone(d, k, { type: 'triangle', f: 150, f1: 70, dur: 0.11, vol: 0.55, a: 0.002 });
        noise(d, k + 0.07, { dur: 0.025, vol: 0.3, a: 0.001, fl: ['highpass', 3500] });
      }
    },
    crunch: (t, d) => {
      for (let i = 0; i < 8; i++) {
        noise(d, t + rnd(0, 0.18), { dur: 0.03, vol: rnd(0.35, 0.7), a: 0.001, fl: ['bandpass', rnd(2500, 6000), null, 0.9] });
      }
      noise(d, t, { dur: 0.16, vol: 0.5, a: 0.002, fl: ['lowpass', 900] });
    },
    sizzle: (t, d) => {
      noise(d, t, { dur: 0.95, vol: 0.2, a: 0.08, fl: ['highpass', 6500] });
      for (let i = 0; i < 30; i++) {
        noise(d, t + rnd(0, 0.9), { dur: 0.014, vol: rnd(0.2, 0.5), a: 0.001, fl: ['bandpass', rnd(3000, 8000), null, 2] });
      }
    },
    gulp: (t, d) => {
      tone(d, t, { f: 320, f1: 110, dur: 0.14, vol: 0.7, fl: ['lowpass', 900] });
      tone(d, t + 0.16, { f: 410, f1: 130, dur: 0.14, vol: 0.6, fl: ['lowpass', 900] });
      noise(d, t + 0.05, { dur: 0.12, vol: 0.2, a: 0.03, fl: ['lowpass', 500] });
    },
    fire: (t, d) => {
      noise(d, t, { dur: 1, vol: 0.9, a: 0.3, fl: ['lowpass', 300, 1800, 0.8] });
      tone(d, t, { type: 'sawtooth', f: 70, f1: 110, dur: 0.9, vol: 0.3, a: 0.2, fl: ['lowpass', 220] });
      for (let i = 0; i < 16; i++) noise(d, t + rnd(0.05, 0.95), { dur: 0.015, vol: rnd(0.3, 0.6), a: 0.001, fl: ['highpass', 1800] });
    },
    oink: (t, d) => {
      const p = rnd(0.9, 1.15);
      tone(d, t, { type: 'sawtooth', f: 230 * p, f1: 340 * p, dur: 0.13, vol: 0.5, a: 0.01, vib: [28, 12], fl: ['bandpass', 800, 1300, 3] });
      noise(d, t + 0.12, { dur: 0.07, vol: 0.45, a: 0.005, fl: ['bandpass', 1100, null, 2] });
      tone(d, t + 0.12, { type: 'sawtooth', f: 140 * p, f1: 95 * p, dur: 0.13, vol: 0.45, a: 0.005, fl: ['bandpass', 520, null, 4] });
    },
    squeal: (t, d) => {
      for (const k of [1, 1.5]) {
        tone(d, t, { type: 'sawtooth', f: 850 * k, f1: 2000 * k, dur: 0.6, vol: 0.2, a: 0.02, vib: [11, 60], fl: ['bandpass', 2400, null, 1.4] });
      }
    },
    hogshit: (t, d) => {
      kick(d, t, 0.9, 110);
      noise(d, t, { dur: 0.18, vol: 0.9, a: 0.001, fl: ['lowpass', 1800] });
      tone(d, t, { f: 80, f1: 38, dur: 0.45, vol: 0.9, a: 0.002 });
      const brass = (k, f, dur, vol) => {
        for (const m of [1, 1.26, 1.5, 2]) {
          tone(d, k, { type: 'sawtooth', f: f * m, dur, vol, a: 0.012, det: rnd(-6, 6), fl: ['lowpass', 700, 3800, 1.5] });
        }
      };
      brass(t, 196, 0.2, 0.16);
      brass(t + 0.22, 294, 0.7, 0.2);
      noise(d, t + 0.22, { dur: 0.15, vol: 0.6, a: 0.001, fl: ['lowpass', 1500] });
      tone(d, t + 0.22, { f: 90, f1: 40, dur: 0.4, vol: 0.8, a: 0.002 });
    },
    reveal: (t, d) => {
      noise(d, t, { dur: 0.55, vol: 0.5, a: 0.5, fl: ['bandpass', 300, 3500, 1.5] });
      fm(d, t + 0.55, { f: 660, ratio: 2.76, idx: 1.2, idx1: 0.05, dur: 1.1, vol: 0.4 });
      fm(d, t + 0.62, { f: 990, ratio: 2.76, idx: 0.8, idx1: 0.05, dur: 0.9, vol: 0.2 });
    },
    win: (t, d) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(d, t + i * 0.09, { type: 'sawtooth', f, dur: 0.26, vol: 0.2, a: 0.01, fl: ['lowpass', 3200] });
      });
      for (const f of [523.25, 659.25, 783.99, 1046.5]) {
        tone(d, t + 0.42, { type: 'sawtooth', f, dur: 0.95, vol: 0.14, a: 0.015, fl: ['lowpass', 3000, 1200] });
      }
      fm(d, t + 0.42, { f: 2093, ratio: 3, idx: 0.6, idx1: 0.02, dur: 1.2, vol: 0.14 });
    },
    lose: (t, d) => {
      [[311.1, 0.26], [293.7, 0.26], [277.2, 0.26]].forEach(([f, dur], i) => {
        tone(d, t + i * 0.3, { type: 'sawtooth', f, dur, vol: 0.3, a: 0.02, fl: ['lowpass', 900, 450, 2] });
      });
      tone(d, t + 0.9, { type: 'sawtooth', f: 261.6, f1: 170, dur: 0.9, vol: 0.32, a: 0.03, vib: [5, 4], fl: ['lowpass', 900, 300, 2] });
    },
    buzz: (t, d, pn) => {
      tone(d, t, { type: 'sawtooth', f: 175, f1: 150, dur: 0.8, vol: 0.4, a: 0.05, vib: [36, 22], fl: ['bandpass', 750, null, 2] });
      tone(d, t, { type: 'sawtooth', f: 350, dur: 0.8, vol: 0.12, a: 0.05, vib: [41, 30], fl: ['bandpass', 1400, null, 2] });
      noise(d, t, { dur: 0.8, vol: 0.12, a: 0.1, fl: ['bandpass', 2500, null, 1] });
      const base = pn.pan.value;
      pn.pan.setValueAtTime(clamp(base - 0.6, -1, 1), t);
      pn.pan.linearRampToValueAtTime(clamp(base + 0.6, -1, 1), t + 0.75);
    },
    skitter: (t, d) => {
      let k = 0;
      for (let i = 0; i < 20; i++) {
        k += i % 4 === 3 ? rnd(0.07, 0.12) : rnd(0.016, 0.034);
        noise(d, t + k, { dur: 0.014, vol: rnd(0.3, 0.55), a: 0.001, fl: ['bandpass', rnd(4500, 7500), null, 2.5] });
      }
    },
    hiss: (t, d) => {
      noise(d, t, { dur: 0.8, vol: 0.7, a: 0.12, fl: ['bandpass', 6500, 4000, 0.7] });
      noise(d, t, { dur: 0.8, vol: 0.25, a: 0.2, fl: ['lowpass', 700] });
    },
    stink: (t, d) => {
      tone(d, t, { type: 'sawtooth', f: 95, f1: 55, dur: 0.75, vol: 0.5, a: 0.04, vib: [26, 12], fl: ['lowpass', 320, 150, 1.5] });
      noise(d, t, { dur: 0.75, vol: 0.5, a: 0.05, fl: ['lowpass', 280] });
      noise(d, t + 0.25, { dur: 0.6, vol: 0.12, a: 0.2, fl: ['highpass', 4500] });
    },
    sting: (t, d) => {
      tone(d, t, { type: 'sawtooth', f: 1400, f1: 500, dur: 0.14, vol: 0.7, a: 0.002, fl: ['bandpass', 1800, null, 1.5] });
      tone(d, t, { f: 1900, dur: 0.4, vol: 0.25, a: 0.001 });
      tone(d, t, { f: 2860, dur: 0.3, vol: 0.09, a: 0.001 });
      noise(d, t, { dur: 0.05, vol: 0.5, a: 0.001, fl: ['highpass', 5000] });
    },
    pop: (t, d) => {
      tone(d, t, { f: 250, f1: 1100, dur: 0.07, vol: 1, a: 0.002 });
      noise(d, t, { dur: 0.025, vol: 0.4, a: 0.001, fl: ['bandpass', 3000, null, 1] });
      tone(d, t + 0.03, { f: 1700, dur: 0.06, vol: 0.12 });
    },
    click: (t, d) => {
      noise(d, t, { dur: 0.015, vol: 1, a: 0.001, fl: ['bandpass', 3800, null, 1.5] });
      tone(d, t, { f: 1500, f1: 1100, dur: 0.035, vol: 0.9, a: 0.001 });
    },
    vote: (t, d) => {
      tone(d, t, { type: 'triangle', f: 523.25, dur: 0.11, vol: 0.45 });
      tone(d, t + 0.09, { type: 'triangle', f: 783.99, dur: 0.2, vol: 0.45 });
      tone(d, t + 0.09, { f: 1568, dur: 0.15, vol: 0.08 });
    },
    tick: (t, d) => {
      noise(d, t, { dur: 0.03, vol: 1, a: 0.001, fl: ['bandpass', 1800, null, 6] });
      tone(d, t, { type: 'triangle', f: 1200, f1: 1000, dur: 0.045, vol: 0.9, a: 0.001 });
    },
    whoosh: (t, d) => {
      noise(d, t, { dur: 0.25, vol: 0.7, a: 0.22, fl: ['bandpass', 300, 3000, 1.2] });
      noise(d, t + 0.22, { dur: 0.3, vol: 0.5, a: 0.01, fl: ['bandpass', 3000, 350, 1.2] });
    },
    thud: (t, d) => {
      tone(d, t, { f: 130, f1: 45, dur: 0.4, vol: 1, a: 0.003 });
      noise(d, t, { dur: 0.12, vol: 0.6, a: 0.002, fl: ['lowpass', 400] });
    },
  };

  function playSfx(name, opts = {}) {
    if (!built || !sfxOn) return;
    const fn = FX[name];
    if (!fn) return;
    try {
      const g = ctx.createGain();
      g.gain.value = clamp(opts.vol ?? 1, 0, 1);
      const pn = ctx.createStereoPanner();
      pn.pan.value = clamp(opts.pan ?? 0, -1, 1);
      g.connect(pn);
      pn.connect(sfxBus);
      fn(ctx.currentTime + 0.005, g, pn);
    } catch (e) { /* audio must never break the game */ }
  }

  // ---------- public API ----------

  const api = {
    unlock() {
      try {
        if (!ctx) {
          if (!AC) return;
          ctx = new AC();
        }
        build();
        if (ctx.state === 'suspended') ctx.resume();
        if (wantName && !cur) startTrack(wantName);
      } catch (e) { /* unsupported or blocked: stay silent */ }
    },
    setMusic(on) {
      musicOn = !!on;
      if (!built) return;
      const now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setTargetAtTime(musicOn ? 0.22 * musicVol : 0, now, 0.2);
      offUntil = now + 1;
    },
    setSfx(on) {
      sfxOn = !!on;
      if (built) sfxBus.gain.setTargetAtTime(sfxOn ? 0.9 * sfxVol : 0, ctx.currentTime, 0.02);
    },
    // Volume sliders: 0 to 1, where 0 is the same as switching the channel off.
    setMusicVolume(v) { musicVol = clamp(Number(v) || 0, 0, 1); this.setMusic(musicVol > 0); },
    setSfxVolume(v) { sfxVol = clamp(Number(v) || 0, 0, 1); this.setSfx(sfxVol > 0); },
    get musicVolume() { return musicOn ? musicVol : 0; },
    get sfxVolume() { return sfxOn ? sfxVol : 0; },
    get music() { return musicOn; },
    // `sfx` is the effect function, so the toggle state lives on sfxOn.
    get sfxOn() { return sfxOn; },
    playTrack(name) {
      const n = TRACKS[name] ? name : null;
      if (n === wantName) return;
      wantName = n;
      if (built) try { startTrack(n); } catch (e) { /* ignore */ }
    },
    intensity(v) {
      tv = clamp(Number(v) || 0, 0, 1);
      try { applyIntensity(); } catch (e) { /* ignore */ }
    },
    sfx: playSfx,
  };
  if (offline) {
    build();
    api._pump = (until) => {
      iv = tv;
      pump(until);
      heart(until, 0);
    };
    api._names = { sfx: Object.keys(FX), tracks: Object.keys(TRACKS) };
  }
  return api;
}
