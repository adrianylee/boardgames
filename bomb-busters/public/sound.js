// Synthesised bomb-squad sound effects and a tense music loop (Web Audio, no files).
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
  let legacyEffects = 100;
  try { if (localStorage.getItem("bb-sound") === "off") legacyEffects = 0; } catch {}
  let effectsLevel = readVolume("bb-effects-volume", legacyEffects);
  let musicLevel = readVolume("bb-music-volume", 0);
  let ctx = null, effectsBus = null, musicBus = null, musicTimer = 0, step = 0, tension = 0;
  function ac() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      effectsBus = ctx.createGain();
      effectsBus.gain.value = effectsLevel / 100;
      effectsBus.connect(ctx.destination);
      musicBus = ctx.createGain();
      musicBus.gain.value = .9 * musicLevel / 100;
      musicBus.connect(ctx.destination);
    }
    return ctx;
  }
  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.12, slide = 0, out } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out ?? effectsBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.1, gain = 0.2, freq = 2000, type = "bandpass", q = 1, out } = {}) {
    const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    src.connect(f).connect(g).connect(out ?? effectsBus); src.start(t);
  }
  // A short burning-fuse crackle.
  const fuse = (at = 0, dur = 0.5) => { for (let k = 0; k < dur * 30; k++) noise({ at: at + k / 30 + Math.random() * 0.02, dur: 0.02, gain: 0.08 + Math.random() * 0.1, freq: 3000 + Math.random() * 3000 }); };
  const sounds = {
    click() { noise({ dur: 0.025, gain: 0.18, freq: 4200, q: 4 }); },
    // Successful cuts: blue = clean snip and a "disarmed" chirp; yellow = snip and a caution warble; red = snip, heavy thunk, steam hiss.
    cutBlue() { sounds.snip(); tone(1568, { at: 0.07, dur: 0.07, type: "square", gain: 0.04 }); tone(2093, { at: 0.15, dur: 0.12, type: "square", gain: 0.04 }); },
    cutYellow() { sounds.snip(); [880, 1175, 880, 1175].forEach((f, i) => tone(f, { at: 0.08 + i * 0.07, dur: 0.07, type: "triangle", gain: 0.06 })); },
    cutRed() { sounds.snip(); tone(95, { at: 0.05, dur: 0.45, type: "sine", gain: 0.3, slide: -45 }); noise({ at: 0.08, dur: 0.6, gain: 0.14, freq: 5200, type: "highpass" }); tone(700, { at: 0.3, dur: 0.4, type: "triangle", gain: 0.05, slide: -380 }); },
    // Wrong guess: a two-tone error klaxon.
    wrong() { tone(415, { dur: 0.17, type: "square", gain: 0.07 }); tone(311, { at: 0.2, dur: 0.38, type: "square", gain: 0.07 }); noise({ dur: 0.3, gain: 0.12, freq: 300, type: "lowpass" }); },
    // Pointing at a wire: the bomb's countdown beeps twice.
    point() { tone(1760, { dur: 0.06, type: "square", gain: 0.05 }); tone(1760, { at: 0.14, dur: 0.06, type: "square", gain: 0.05 }); },
    // Wire cutters: a sharp snap with a spark.
    snip() { noise({ dur: 0.03, gain: 0.6, freq: 6000, q: 3 }); noise({ at: 0.035, dur: 0.05, gain: 0.35, freq: 2600 }); noise({ at: 0.04, dur: 0.12, gain: 0.08, freq: 8000, type: "highpass" }); },
    // Defused: the timer chirps down and powers off.
    defused() { [1320, 990, 660].forEach((f, i) => tone(f, { at: i * 0.07, dur: 0.1, type: "square", gain: 0.045 })); tone(440, { at: 0.24, dur: 0.35, gain: 0.06, slide: -300 }); },
    // Wrong wire: an alarm buzzer.
    buzz() { tone(140, { dur: 0.32, type: "sawtooth", gain: 0.09 }); tone(147, { dur: 0.32, type: "square", gain: 0.05 }); },
    // Detonator ticks forward: a heavy clock tick with a warning beep.
    tick() { noise({ dur: 0.04, gain: 0.5, freq: 1800, q: 6 }); tone(980, { at: 0.08, dur: 0.18, type: "square", gain: 0.08 }); tone(980, { at: 0.3, dur: 0.18, type: "square", gain: 0.08 }); },
    rewind() { tone(300, { dur: 0.35, type: "triangle", gain: 0.08, slide: 600 }); noise({ dur: 0.3, gain: 0.05, freq: 1200 }); },
    boom() { fuse(0, 0.25); noise({ at: 0.25, dur: 2.2, gain: 0.95, freq: 380, type: "lowpass" }); noise({ at: 0.25, dur: 0.5, gain: 0.55, freq: 2600 }); tone(110, { at: 0.25, dur: 1.4, type: "sawtooth", gain: 0.2, slide: -80 }); tone(48, { at: 0.27, dur: 1.8, gain: 0.35, slide: -28 }); for (let k = 0; k < 8; k++) noise({ at: 0.6 + k * 0.12 + Math.random() * 0.1, dur: 0.08, gain: 0.12, freq: 900 + Math.random() * 900 }); },
    win() { tone(660, { dur: 0.1, type: "square", gain: 0.05 }); tone(880, { at: 0.12, dur: 0.1, type: "square", gain: 0.05 }); [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: 0.3 + i * 0.11, dur: 0.5, type: "triangle", gain: 0.1 })); },
    // Equipment ready: a device powering up.
    unlock() { tone(220, { dur: 0.3, type: "sawtooth", gain: 0.04, slide: 880 }); tone(1320, { at: 0.28, dur: 0.12, type: "square", gain: 0.04 }); },
    // Your turn: a fuse catches.
    fuse() { fuse(0, 0.45); tone(1175, { at: 0.05, dur: 0.08, type: "square", gain: 0.04 }); },
    arm() { tone(440, { dur: 0.08, type: "square", gain: 0.05 }); tone(660, { at: 0.1, dur: 0.08, type: "square", gain: 0.05 }); tone(880, { at: 0.2, dur: 0.2, type: "square", gain: 0.05 }); },
    card() { noise({ dur: 0.06, gain: 0.15, freq: 1500 }); },
    // Nudge: a bomb's proximity alarm.
    alarm() { for (let k = 0; k < 4; k++) tone(k % 2 ? 1400 : 1900, { at: k * 0.12, dur: 0.1, type: "square", gain: 0.07 }); },
    chat() { tone(1500, { dur: 0.05, type: "square", gain: 0.03 }); },
  };
  window.sfx = (name, delay = 0) => { if (!effectsLevel) return; try { if (ac().state === "suspended") ctx.resume().catch(() => {}); setTimeout(() => sounds[name]?.(), delay); } catch {} };
  window.effectsVolume = () => effectsLevel;
  window.setEffectsVolume = (level) => {
    effectsLevel = level;
    saveVolume("bb-effects-volume", level);
    if (effectsBus) effectsBus.gain.setTargetAtTime(level / 100, ctx.currentTime, .015);
  };

  // Music: a driving bass line up front, a quiet clock tick behind it; tempo rises as the dial nears the skull.
  const BASS = [55, 55, 65.4, 55, 73.4, 65.4, 49, 58.3];
  const LEAD = [220, 0, 261.6, 0, 246.9, 0, 196, 0, 220, 0, 293.7, 261.6, 246.9, 0, 196, 0];
  function beat() {
    if (!musicLevel) return;
    const bpm = 104 + tension * 16, spb = 60 / bpm / 2;
    if (step % 2 === 0) { const f = BASS[(step / 2) % BASS.length]; tone(f, { dur: spb * 1.7, type: "sawtooth", gain: 0.06, out: musicBus }); tone(f, { dur: spb * 1.7, type: "triangle", gain: 0.16, out: musicBus }); }
    const ld = LEAD[step % LEAD.length]; if (ld) tone(ld, { dur: spb * 0.9, type: "triangle", gain: 0.05, out: musicBus });
    if (step % 4 === 0) noise({ dur: 0.08, gain: 0.12, freq: 120, type: "lowpass", out: musicBus });
    noise({ dur: 0.015, gain: step % 4 === 0 ? 0.018 : 0.009, freq: 6000, out: musicBus });
    if (step % 16 === 0 && tension > 1) tone(880 + tension * 110, { dur: spb * 14, gain: 0.008 * tension, out: musicBus });
    step++;
    musicTimer = setTimeout(beat, spb * 1000);
  }
  function startMusic() {
    if (!musicLevel || musicTimer) return;
    try {
      const context = ac();
      const start = () => {
        if (!musicLevel || musicTimer || context.state !== "running") return;
        step = 0;
        beat();
      };
      if (context.state === "running") start();
      else context.resume().then(start).catch(() => {});
    } catch {}
  }
  for (const event of ["pointerdown", "keydown", "touchend"]) {
    addEventListener(event, startMusic, { capture: true, passive: true });
  }
  window.musicVolume = () => musicLevel;
  window.setMusicVolume = (level) => {
    musicLevel = level;
    saveVolume("bb-music-volume", level);
    if (musicBus) musicBus.gain.setTargetAtTime(.9 * level / 100, ctx.currentTime, .015);
    if (level) startMusic();
    else { clearTimeout(musicTimer); musicTimer = 0; }
  };
  window.setTension = (t) => { tension = Math.max(0, Math.min(4, t)); };
})();
