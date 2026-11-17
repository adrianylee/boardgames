// Synthesised cartoon sounds and race music (Web Audio, no files). Nothing plays until the first user gesture.
(() => {
  let ctx = null, master = null, on = true, gestured = false;
  try { on = localStorage.getItem("ma-sound") !== "off"; } catch {}
  const ac = () => {
    if (!gestured) return null;
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination); }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  for (const ev of ["pointerdown", "keydown", "touchstart"]) addEventListener(ev, () => { gestured = true; syncMusic(); }, { capture: true, passive: true });

  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.12, slide = 0, out = master, filter = 0, vib = 0 } = {}) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let head = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filter; f.Q.value = 2; head = o.connect(f); }
    if (vib) { const l = ctx.createOscillator(), d = ctx.createGain(); l.frequency.value = vib; d.gain.value = freq * 0.03; l.connect(d).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
    head.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.1, gain = 0.2, freq = 2000, type = "bandpass", sweep = 0, out = master } = {}) {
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
      tone(mtof(th.key + v) * (1 + drift), { at, dur: th.voice.pluck ? 0.22 : beat * len * 0.92, type: th.voice.type, gain: th.voice.gain, filter: th.voice.filter, vib: th.voice.vib, out });
      if (th.voice.pluck) tone(mtof(th.key + v + 12), { at, dur: 0.08, type: "sine", gain: 0.03, out });
    }
    const b = th.bassRow[i];
    if (b != null && b !== "~") tone(mtof(root - 24 + b), { at, dur: beat * 1.6, type: th.bassVoice.type, gain: th.bassVoice.gain, filter: th.bassVoice.filter, out });
    if (th.waltz && (i === 2 || i === 4)) for (const n of [4, 7]) tone(mtof(root - 12 + n), { at, dur: beat * 0.8, type: "triangle", gain: 0.035, out });
    if (th.arp) tone(mtof(root + th.arp[i % th.arp.length]), { at, dur: beat * 0.7, type: "square", gain: 0.022, filter: 1800, out });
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
    const want = on && !document.hidden && THEMES[wanted] ? wanted : null;
    if (want === playing) return;
    stopMusic();
    if (!want || !ac()) return;
    musicGain = ctx.createGain(); musicGain.gain.value = 0.55; musicGain.connect(master);
    playing = want; step = 0; nextAt = ctx.currentTime + 0.08;
    tick(); timer = setInterval(tick, 40);
  }
  document.addEventListener("visibilitychange", syncMusic);
  // The board whose loop should play, or null for silence. It starts once sound is on and someone has clicked.
  window.music = (board) => { wanted = board; syncMusic(); };
  window.musicNow = () => (playing ? { board: playing, name: THEMES[playing].name } : null);

  window.sfx = (name) => { if (!on || !ac()) return; try { sounds[name]?.(); } catch {} };
  window.sfxOn = () => on;
  window.sfxToggle = () => { on = !on; try { localStorage.setItem("ma-sound", on ? "on" : "off"); } catch {} syncMusic(); return on; };
})();
