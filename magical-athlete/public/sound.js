// Synthesised cartoon sounds and race music (Web Audio, no files). Nothing plays until the first user gesture.
(() => {
  function readVolume(key, fallback) {
    try {
      const saved = localStorage.getItem(key), level = Number(saved);
      return saved !== null && Number.isInteger(level) && level >= 0 && level <= 100 ? level : fallback;
    } catch { return fallback; }
  }
  function saveVolume(key, value) {
    try { localStorage.setItem(key, String(value)); } catch {}
  }
  let legacyLevel = 100;
  try { if (localStorage.getItem("ma-sound") === "off") legacyLevel = 0; } catch {}
  let effectsLevel = readVolume("ma-effects-volume", legacyLevel);
  let musicLevel = readVolume("ma-music-volume", legacyLevel);
  let ctx = null, effectsBus = null, gestured = false;
  const ac = () => {
    if (!gestured) return null;
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      effectsBus = ctx.createGain();
      effectsBus.gain.value = .9 * effectsLevel / 100;
      effectsBus.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  for (const ev of ["pointerdown", "keydown", "touchstart"]) addEventListener(ev, () => { gestured = true; syncMusic(); }, { capture: true, passive: true });

  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.12, slide = 0, out = effectsBus, filter = 0, vib = 0 } = {}) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let head = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filter; f.Q.value = 2; head = o.connect(f); }
    if (vib) { const l = ctx.createOscillator(), d = ctx.createGain(); l.frequency.value = vib; d.gain.value = freq * 0.03; l.connect(d).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
    head.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.1, gain = 0.2, freq = 2000, type = "bandpass", sweep = 0, out = effectsBus } = {}) {
    const t = ctx.currentTime + at, len = Math.max(1, Math.floor(ctx.sampleRate * dur)), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = type; f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
    g.gain.value = gain; src.connect(f).connect(g).connect(out); src.start(t);
  }
  const sounds = {
    roll() { for (let k = 0; k < 5; k++) noise({ at: k * 0.07, dur: 0.04, gain: 0.22, freq: 1500 + Math.random() * 1800 }); },
    hop() { tone(420, { dur: 0.09, type: "triangle", gain: 0.09, slide: 260 }); },
    back() { tone(520, { dur: 0.1, type: "triangle", gain: 0.09, slide: -260 }); },
    trip() { tone(300, { dur: 0.35, type: "sawtooth", gain: 0.07, slide: -220 }); noise({ at: 0.22, dur: 0.12, gain: 0.3, freq: 500, type: "lowpass" }); },
    pow() { tone(660, { dur: 0.08, type: "square", gain: 0.05 }); tone(990, { at: 0.07, dur: 0.14, type: "square", gain: 0.05 }); },
    warp() { tone(240, { dur: 0.4, gain: 0.08, slide: 1400 }); noise({ dur: 0.4, gain: 0.08, freq: 600, sweep: 3000 }); },
    out() { tone(440, { dur: 0.5, type: "sawtooth", gain: 0.07, slide: -380 }); },
    chip() { tone(1318, { dur: 0.09, gain: 0.08 }); tone(1760, { at: 0.07, dur: 0.16, gain: 0.07 }); },
    card() { noise({ dur: 0.25, gain: 0.2, freq: 2600 }); tone(523, { at: 0.12, dur: 0.3, type: "triangle", gain: 0.08 }); tone(784, { at: 0.26, dur: 0.4, type: "triangle", gain: 0.08 }); },
    finish() { [523, 659, 784, 1046].forEach((f, i) => tone(f, { at: i * 0.11, dur: 0.32, type: "triangle", gain: 0.1 })); },
    turn() { tone(660, { dur: 0.1, gain: 0.07 }); tone(880, { at: 0.09, dur: 0.18, gain: 0.07 }); },
    bell() { [0, 0.18].forEach((s) => { tone(1046, { at: s, dur: 0.5, gain: 0.15 }); tone(1568, { at: s + 0.01, dur: 0.45, gain: 0.07 }); }); },
    chat() { tone(880, { dur: 0.08, gain: 0.06 }); },
    click() { noise({ dur: 0.03, gain: 0.1, freq: 3500 }); },
    bounce() { tone(170, { dur: 0.38, gain: 0.14, slide: 620 }); tone(340, { at: 0.03, dur: 0.3, type: "triangle", gain: 0.06, slide: 900 }); },
    squelch() { noise({ dur: 0.32, gain: 0.32, freq: 700, type: "lowpass", sweep: -480 }); tone(150, { dur: 0.28, type: "sawtooth", gain: 0.06, slide: -90, filter: 420 }); noise({ at: 0.2, dur: 0.12, gain: 0.18, freq: 400, type: "lowpass" }); },
    crumble() { noise({ dur: 0.7, gain: 0.34, freq: 900, type: "lowpass", sweep: -760 }); tone(72, { dur: 0.6, gain: 0.16, slide: -30 }); for (let k = 0; k < 6; k++) noise({ at: 0.1 + k * 0.09, dur: 0.03, gain: 0.12, freq: 2200 + k * 300 }); },
    fall() { tone(1300, { dur: 0.75, gain: 0.07, slide: -1150 }); noise({ at: 0.7, dur: 0.18, gain: 0.3, freq: 300, type: "lowpass" }); },
    magnet() { tone(210, { dur: 0.55, gain: 0.1, vib: 18, slide: 230 }); tone(630, { dur: 0.5, type: "triangle", gain: 0.035, vib: 22 }); },
    scam() { tone(520, { dur: 0.17, type: "sawtooth", gain: 0.07, slide: 320, filter: 1800 }); tone(760, { at: 0.18, dur: 0.34, type: "sawtooth", gain: 0.07, slide: -300, filter: 1800 });
      [392, 494, 587].forEach((f) => tone(f, { at: 0.5, dur: 0.5, type: "square", gain: 0.035, filter: 2200 })); },
    build() { [0, 0.11, 0.22].forEach((s) => { noise({ at: s, dur: 0.05, gain: 0.26, freq: 1800 }); tone(180, { at: s, dur: 0.06, type: "square", gain: 0.05 }); }); },
    launch() { noise({ dur: 0.9, gain: 0.3, freq: 500, type: "lowpass", sweep: 1600 }); tone(110, { dur: 0.9, type: "sawtooth", gain: 0.07, slide: 500, filter: 900 }); },
    gavel() { [0, 0.16].forEach((s) => { noise({ at: s, dur: 0.05, gain: 0.4, freq: 900 }); tone(140, { at: s, dur: 0.12, type: "triangle", gain: 0.14, slide: -40 }); }); },
    taunt() { tone(660, { dur: 0.18, type: "triangle", gain: 0.08, slide: -120 }); tone(440, { at: 0.2, dur: 0.45, type: "triangle", gain: 0.08, slide: -180, vib: 7 }); },
    trap() { tone(900, { dur: 0.05, type: "square", gain: 0.05 }); noise({ at: 0.06, dur: 0.05, gain: 0.14, freq: 5000, type: "highpass" }); },
    snap() { noise({ dur: 0.06, gain: 0.3, freq: 4200, type: "highpass" }); tone(260, { dur: 0.22, type: "square", gain: 0.06, slide: -180, filter: 1200 }); },
  };
  // ---------- race music: one original loop per board ----------
  // A small tracker per theme. Each lead bar is a row of steps: a number is semitones above the key,
  // "." rests and "~" holds the note before. `chords` gives each bar's root for the bass.
  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  const THEMES = {
    mildMile: { name: "Stadium March", key: 60, bpm: 132, steps: 16, chords: [0, 5, 7, 0, 0, 5, 2, 7],
      lead: ["0 . 0 4 7 . 7 . 9 . 7 . 4 . 2 .", "5 . 5 9 12 . 9 . 7 ~ ~ . 5 . 4 .", "7 . 7 11 14 . 12 . 11 . 9 . 7 . 5 .", "4 . 7 . 12 ~ ~ . 11 . 7 . 12 ~ ~ .",
        "12 . 11 . 9 . 7 . 4 . 7 . 9 ~ ~ .", "9 . 12 . 14 . 12 . 9 ~ 5 . 4 . 5 .", "2 . 5 . 9 . 14 ~ ~ . 12 . 9 . 6 .", "7 ~ ~ . 11 ~ ~ . 14 . 12 . 11 . 7 ."],
      voice: { type: "sawtooth", gain: 0.06, filter: 1900 }, bass: "0 . . . 7 . . . 0 . . . 7 . 12 .", bassVoice: { type: "triangle", gain: 0.13 },
      drums: { kick: "x . . . x . . . x . . . x . . .", snare: "x . x x . . x . x . x x x . x x", hat: ". . x . . . x . . . x . . . x ." } },
    wildWilds: { name: "Night Run in the Wilds", key: 57, bpm: 122, steps: 16, chords: [0, -2, -4, -5],
      lead: ["0 . 3 . 7 . 10 . 7 . 3 . 5 . 3 .", "-2 . 2 . 5 . 9 . 5 . 2 . 3 . 2 .", "-4 . 0 . 3 . 8 . 7 . 3 . 0 . -2 .", "-5 . -1 . 2 . 7 . 6 . 2 ~ . -1 ."],
      voice: { type: "triangle", gain: 0.1, pluck: true }, bass: "0 . . 0 . . 7 . 0 . . 0 . . -5 .", bassVoice: { type: "sine", gain: 0.16 },
      drums: { kick: "x . . x . . x . x . . x . . x .", hat: "x x . x x . x x x x . x x . x x", tom: ". . . . . . . . . . . . x . x x" }, night: true },
    whirlyWorld: { name: "Portal Hop", key: 62, bpm: 140, steps: 16, chords: [0, 2, -3, -5], arp: [0, 7, 12, 16, 19, 16, 12, 7],
      lead: ["12 ~ ~ . 16 ~ 14 ~ 11 ~ ~ . 9 ~ ~ .", "14 ~ ~ . 18 ~ 16 ~ 14 ~ ~ . 11 ~ ~ .", "9 ~ ~ . 12 ~ 16 ~ 14 ~ ~ ~ 12 ~ ~ .", "7 ~ ~ . 11 ~ 14 ~ 19 ~ ~ ~ ~ ~ ~ ."],
      voice: { type: "sawtooth", gain: 0.05, filter: 2600, vib: 5.5 }, bass: "0 . 0 . 0 . 0 . 0 . 0 . 0 . 12 .", bassVoice: { type: "square", gain: 0.06, filter: 600 },
      drums: { kick: "x . . . x . . . x . . . x . . .", snare: ". . . . x . . . . . . . x . . .", hat: ". . x . . . x . . . x . . . x x" }, warp: true },
    // Six eighth notes to a 3/4 bar, with long-short eighths for the lurch of a fairground waltz.
    twistyTwirl: { name: "Carnival Twirl", key: 65, bpm: 176, steps: 6, waltz: true, chords: [0, 0, 7, 7, 5, 5, 7, 0],
      lead: ["0 ~ 4 7 . 9", "8 ~ 7 4 . 2", "-1 ~ 2 5 . 7", "6 ~ 5 2 . -1", "-3 ~ 0 5 . 9", "8 ~ 9 12 . 10", "7 ~ 6 7 . 11", "12 ~ ~ 7 . 0"],
      voice: { type: "square", gain: 0.045, filter: 3200, wobble: true }, bass: "0 . . . . .", bassVoice: { type: "triangle", gain: 0.15 },
      drums: { kick: "x . . . . .", hat: ". . x . x .", snare: ". . . . . x" } },
    // Octave leaps and a boing every other bar.
    bouncyBoulevard: { name: "Boing Boulevard", key: 67, bpm: 150, steps: 16, chords: [0, 5, 7, 0],
      lead: ["0 . 12 . 7 . 12 . 4 . 7 . 12 ~ . .", "5 . 17 . 12 . 9 . 5 . 9 . 12 ~ . .", "7 . 19 . 14 . 11 . 7 . 11 . 14 . 12 .", "12 . 7 . 4 . 7 . 0 ~ ~ . 12 . . ."],
      voice: { type: "square", gain: 0.05, filter: 2400, pluck: true }, bass: "0 . 12 . 0 . 12 . 0 . 12 . 0 . 12 .", bassVoice: { type: "triangle", gain: 0.13 },
      drums: { kick: "x . . . x . . . x . . . x . . .", snare: ". . . . x . . . . . . . x . . x", hat: "x . x . x . x . x . x . x . x ." }, boing: true },
    // A slow minor blues with every note sagging a semitone, and a squelch on the half bar.
    muddyMadness: { name: "Mud Stomp", key: 55, bpm: 88, steps: 16, chords: [0, 0, 5, 0, 7, 5, 0, 7],
      lead: ["0 ~ 3 . 5 6 7 ~ ~ . 5 . 3 ~ 0 .", "10 ~ ~ . 7 . 5 ~ 3 . 0 ~ ~ . . .", "5 ~ 8 . 10 11 12 ~ ~ . 10 . 8 ~ 5 .", "0 ~ 3 . 5 6 7 ~ 10 ~ 7 . 6 5 3 .",
        "7 ~ 10 . 12 ~ 10 . 7 . 6 ~ 5 . 3 .", "5 ~ ~ . 3 . 0 ~ -2 . 0 ~ ~ . . .", "0 ~ 3 . 5 6 7 ~ ~ . 5 . 3 ~ 0 .", "7 ~ ~ . 6 ~ ~ . 5 ~ ~ . 3 ~ 2 ~"],
      voice: { type: "sawtooth", gain: 0.05, filter: 800, slide: -1 }, bass: "0 . . 0 . . 7 . 0 . . 0 . 10 . 7", bassVoice: { type: "sawtooth", gain: 0.11, filter: 280 },
      drums: { kick: "x . . . . . x . x . . . . . . .", snare: ". . . . x . . . . . . . x . . ." }, sludge: true },
    // Phrygian, sparse and low, over a rockfall rumble at the top of every bar.
    crumblingCanyon: { name: "Canyon Rumble", key: 50, bpm: 96, steps: 16, chords: [0, 1, 0, -2],
      lead: ["0 ~ ~ ~ . . 1 ~ 3 ~ ~ . 1 ~ ~ .", "1 ~ ~ ~ . . 3 ~ 5 ~ 3 ~ 1 ~ ~ .", "0 ~ ~ ~ . . 7 ~ 8 ~ ~ ~ 7 ~ 5 .", "3 ~ 1 ~ 0 ~ ~ ~ ~ ~ ~ ~ . . . ."],
      voice: { type: "triangle", gain: 0.1, vib: 4 }, bass: "0 . . . . . . . 0 . . . . . 0 .", bassVoice: { type: "sawtooth", gain: 0.1, filter: 220 },
      drums: { kick: "x . . . . . . . . . . . . . . .", tom: "x . . . . . . . x . . x . . . .", hat: ". . . . . . . . . . . . x . x ." }, rumble: true },
    // Hijaz scale over a doumbek pattern.
    diceyDunes: { name: "Sand Caravan", key: 62, bpm: 112, steps: 16, chords: [0, 0, -2, 0],
      lead: ["7 . 8 7 4 . 5 4 1 ~ 0 . . . . .", "0 . 1 4 5 . 7 . 8 7 5 4 5 ~ ~ .", "10 . 8 7 8 . 7 5 4 ~ 5 . 4 . 1 .", "0 ~ ~ . 1 0 -2 0 1 ~ 4 ~ 0 ~ ~ ."],
      voice: { type: "square", gain: 0.04, filter: 2200, vib: 6 }, bass: "0 . . 0 . . 0 . 0 . . 0 . . . .", bassVoice: { type: "triangle", gain: 0.14 },
      drums: { kick: "x . . . . . . . x . . . . . . .", tom: ". . . . . . x . . . . . . . x .", hat: ". . x . x . . . . . x . x . . ." } },
    // Tiptoeing chromatic pizzicato with a "hee hee hee" at the end of the lap.
    griefingGauntlet: { name: "Mischief March", key: 57, bpm: 132, steps: 16, chords: [0, 5, 0, 7],
      lead: ["0 . 1 . 2 . 3 . 4 . . . 3 . 0 .", "5 . 6 . 7 . 8 . 7 . 5 . 4 . 3 .", "0 . 1 . 2 . 3 . 4 . 7 . 10 . 12 .", "11 . 10 . 9 . 8 . 7 . . . -5 . 0 ."],
      voice: { type: "triangle", gain: 0.11, pluck: true }, bass: "0 . . . 7 . . . 0 . . . 7 . . .", bassVoice: { type: "square", gain: 0.07, filter: 500 },
      drums: { kick: "x . . . . . . . x . . . . . . .", snare: ". . . . x . . . . . . . x . . .", hat: ". . x . . . x . . . x . . . x ." }, cackle: true },
    // A slow 3/4 in sixteenths: long sine notes, an open-fifth pad and a soft shimmer.
    magneticMeadows: { name: "Meadow Drift", key: 65, bpm: 92, steps: 12, chords: [0, 5, -3, 7, 0, 5, 2, 7], arp: [0, 7, 12, 16, 19, 16], arpVoice: { type: "sine", gain: 0.025 },
      lead: ["7 ~ ~ ~ 9 ~ 12 ~ ~ ~ ~ ~", "9 ~ ~ ~ 5 ~ 12 ~ ~ ~ 9 ~", "7 ~ ~ ~ 4 ~ 0 ~ ~ ~ 4 ~", "2 ~ ~ ~ 7 ~ 11 ~ ~ ~ ~ ~"],
      voice: { type: "sine", gain: 0.08, vib: 4.5 }, bass: "0 . . . 7 . . . 12 . . .", bassVoice: { type: "sine", gain: 0.11 },
      drums: { hat: ". . . . x . . . x . . ." }, pad: true },
  };
  const row = (r) => r.split(" ").map((t) => (t === "." ? null : t === "~" ? "~" : +t));
  for (const th of Object.values(THEMES)) {
    th.leadRows = th.lead.map(row); th.bassRow = row(th.bass);
    th.hits = Object.fromEntries(Object.entries(th.drums).map(([k, v]) => [k, v.split(" ").map((c) => c === "x")]));
    th.step = 60 / th.bpm / (th.waltz ? 2 : 4);
  }
  let musicGain = null, wanted = null, playing = null, timer = 0, step = 0, nextAt = 0;
  function playStep(th, k, t) {
    const out = musicGain, at = t - ctx.currentTime, beat = th.step, bar = Math.floor(k / th.steps) % th.chords.length, i = k % th.steps;
    const root = th.key + th.chords[bar], lead = th.leadRows[bar % th.leadRows.length], v = lead[i], h = th.hits;
    if (v != null && v !== "~") {
      let len = 1;
      while (lead[i + len] === "~") len++;
      const drift = th.voice.wobble ? Math.sin(k * 1.7) * 0.012 : 0;
      const f = mtof(th.key + v) * (1 + drift), sag = th.voice.slide ? mtof(th.key + v + th.voice.slide) - mtof(th.key + v) : 0;
      tone(f, { at, dur: th.voice.pluck ? 0.22 : beat * len * 0.92, type: th.voice.type, gain: th.voice.gain, filter: th.voice.filter, vib: th.voice.vib, slide: sag, out });
      if (th.voice.pluck) tone(mtof(th.key + v + 12), { at, dur: 0.08, type: "sine", gain: 0.03, out });
    }
    const b = th.bassRow[i];
    if (b != null && b !== "~") tone(mtof(root - 24 + b), { at, dur: beat * 1.6, type: th.bassVoice.type, gain: th.bassVoice.gain, filter: th.bassVoice.filter, out });
    if (th.waltz && (i === 2 || i === 4)) for (const n of [4, 7]) tone(mtof(root - 12 + n), { at, dur: beat * 0.8, type: "triangle", gain: 0.035, out });
    if (th.arp) tone(mtof(root + th.arp[i % th.arp.length]), { at, dur: beat * 0.7, type: th.arpVoice?.type ?? "square", gain: th.arpVoice?.gain ?? 0.022, filter: th.arpVoice ? 0 : 1800, out });
    if (th.pad && i === 0) for (const n of [0, 7, 12]) tone(mtof(root - 12 + n), { at, dur: beat * th.steps * 0.95, type: "sine", gain: 0.03, out });
    if (th.boing && i === 0 && bar % 2 === 1) tone(200, { at, dur: 0.32, type: "sine", gain: 0.05, slide: 520, out });
    if (th.sludge && (i === 0 || i === 8)) noise({ at, dur: 0.2, gain: 0.1, freq: 320, type: "lowpass", sweep: -220, out });
    if (th.rumble && i === 0) noise({ at, dur: beat * 8, gain: 0.16, freq: 110, type: "lowpass", out });
    if (th.rumble && i % 4 === 2 && (k * 5) % 7 < 2) noise({ at, dur: 0.03, gain: 0.05, freq: 2600, out });
    if (th.cackle && bar === 3 && i === 12) [0, 1, 2].forEach((c) => tone(mtof(th.key + 19 - c * 2), { at: at + c * beat * 0.7, dur: beat * 0.5, type: "square", gain: 0.03, filter: 2600, slide: -40, out }));
    if (h.kick?.[i]) tone(110, { at, dur: 0.16, type: "sine", gain: 0.22, slide: -70, out });
    if (h.snare?.[i]) noise({ at, dur: 0.09, gain: 0.12, freq: 1800, out });
    if (h.hat?.[i]) noise({ at, dur: 0.025, gain: 0.05, freq: 7000, type: "highpass", out });
    if (h.tom?.[i]) tone(150, { at, dur: 0.14, type: "sine", gain: 0.12, slide: -40, out });
    if (th.night) {
      // Crickets every few steps, and a two-note hoot on the last bar of each lap.
      if ((k * 7) % 5 === 0) for (let c = 0; c < 3; c++) tone(4200 + (k % 3) * 300, { at: at + c * 0.035, dur: 0.02, type: "sine", gain: 0.012, out });
      if (bar === 3 && i === 8) { tone(392, { at, dur: 0.32, type: "sine", gain: 0.05, slide: -30, out }); tone(349, { at: at + 0.4, dur: 0.5, type: "sine", gain: 0.05, slide: -40, out }); }
    }
    // A portal-like swoop up two octaves every other bar.
    if (th.warp && i === 12 && bar % 2 === 1) tone(mtof(root - 12), { at, dur: beat * 4, type: "sine", gain: 0.05, slide: mtof(root + 12) - mtof(root - 12), out });
  }
  function tick() {
    const th = THEMES[playing];
    if (!th || !ctx) return;
    while (nextAt < ctx.currentTime + 0.2) {
      try { playStep(th, step, nextAt); } catch {}
      nextAt += th.step * (th.waltz ? (step % 2 ? 0.92 : 1.08) : 1);
      step++;
    }
  }
  function stopMusic() {
    clearInterval(timer); timer = 0; playing = null;
    if (musicGain) { const g = musicGain; g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); setTimeout(() => g.disconnect(), 600); musicGain = null; }
  }
  function syncMusic() {
    const want = musicLevel && !document.hidden && THEMES[wanted] ? wanted : null;
    if (want === playing) return;
    stopMusic();
    if (!want || !ac()) return;
    musicGain = ctx.createGain(); musicGain.gain.value = .55 * .9 * musicLevel / 100; musicGain.connect(ctx.destination);
    playing = want; step = 0; nextAt = ctx.currentTime + 0.08;
    tick(); timer = setInterval(tick, 40);
  }
  document.addEventListener("visibilitychange", syncMusic);
  // The board whose loop should play, or null for silence. It starts once sound is on and someone has clicked.
  window.music = (board) => { wanted = board; syncMusic(); };
  window.musicNow = () => (playing ? { board: playing, name: THEMES[playing].name } : null);

  window.sfx = (name) => { if (!effectsLevel || !ac()) return; try { sounds[name]?.(); } catch {} };
  window.effectsVolume = () => effectsLevel;
  window.musicVolume = () => musicLevel;
  window.setEffectsVolume = (level) => {
    effectsLevel = level;
    saveVolume("ma-effects-volume", level);
    if (effectsBus) effectsBus.gain.setTargetAtTime(.9 * level / 100, ctx.currentTime, .015);
  };
  window.setMusicVolume = (level) => {
    musicLevel = level;
    saveVolume("ma-music-volume", level);
    if (musicGain) musicGain.gain.setTargetAtTime(.55 * .9 * level / 100, ctx.currentTime, .015);
    syncMusic();
  };
})();
