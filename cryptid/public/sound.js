// Synthesised night sounds (Web Audio, no files): lantern whooshes, wooden discs, stone cubes, and a
// quiet clearing ambience (wind, crickets, a distant owl). Nothing plays until the first user gesture.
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
  try { if (localStorage.getItem("cryptid-sound") === "off") legacyLevel = 0; } catch {}
  let effectsLevel = readVolume("cryptid-effects-volume", legacyLevel);
  let ambienceLevel = readVolume("cryptid-ambience-volume", legacyLevel);
  let ctx = null, effectsBus = null, ambienceBus = null, gestured = false, amb = null, wantAmb = false;
  const ac = () => {
    if (!gestured) return null;
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      effectsBus = ctx.createGain();
      effectsBus.gain.value = effectsLevel / 100;
      effectsBus.connect(ctx.destination);
      ambienceBus = ctx.createGain();
      ambienceBus.gain.value = ambienceLevel / 100;
      ambienceBus.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  const unlock = () => { if (gestured) return; gestured = true; ac(); syncAmbience(); };
  for (const ev of ["pointerdown", "keydown", "touchstart"]) addEventListener(ev, unlock, { capture: true, passive: true });

  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.14, slide = 0, out } = {}) {
    const c = ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out ?? effectsBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.1, gain = 0.2, freq = 2000, type = "bandpass", sweep = 0, q = 1, out } = {}) {
    const c = ctx, t = c.currentTime + at, len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
    g.gain.value = gain;
    src.connect(f).connect(g).connect(out ?? effectsBus); src.start(t);
  }
  const sounds = {
    tick() { noise({ dur: 0.03, gain: 0.1, freq: 3500 }); },
    page() { noise({ dur: 0.35, gain: 0.22, freq: 2500 }); noise({ at: 0.12, dur: 0.25, gain: 0.14, freq: 4200 }); },
    type() { noise({ dur: 0.018, gain: 0.05, freq: 5200 }); },
    whoosh() { noise({ dur: 0.55, gain: 0.16, freq: 420, sweep: 1600, q: 2.5 }); tone(660, { at: 0.05, dur: 0.4, gain: 0.025, slide: 220 }); },
    flame() { noise({ dur: 0.4, gain: 0.14, freq: 300, type: "lowpass" }); tone(392, { at: 0.08, dur: 0.35, gain: 0.04 }); tone(523, { at: 0.18, dur: 0.4, gain: 0.035 }); },
    disc() { noise({ dur: 0.05, gain: 0.3, freq: 1800 }); tone(420, { dur: 0.12, type: "triangle", gain: 0.1 }); tone(880, { at: 0.02, dur: 0.3, gain: 0.03 }); },
    cube() { noise({ dur: 0.08, gain: 0.5, freq: 700 }); tone(110, { dur: 0.22, type: "triangle", gain: 0.2, slide: -50 }); noise({ at: 0.04, dur: 0.45, gain: 0.16, freq: 500, type: "lowpass" }); },
    ask() { tone(523, { dur: 0.12, gain: 0.07 }); tone(659, { at: 0.08, dur: 0.18, gain: 0.07 }); },
    owe() { tone(330, { dur: 0.25, type: "triangle", gain: 0.08 }); tone(262, { at: 0.18, dur: 0.4, type: "triangle", gain: 0.08 }); },
    search() { [0, 0.09, 0.18].forEach((at, k) => noise({ at, dur: 0.07, gain: 0.16, freq: 1200 + k * 300 })); tone(220, { at: 0.05, dur: 0.5, type: "triangle", gain: 0.06, slide: 110 }); },
    rise() { noise({ dur: 2.4, gain: 0.12, freq: 160, type: "lowpass", sweep: 500 }); tone(82, { dur: 2.6, type: "triangle", gain: 0.07, slide: 41 }); tone(330, { at: 1.6, dur: 1.2, gain: 0.03 }); tone(494, { at: 1.9, dur: 1.2, gain: 0.025 }); },
    found() { noise({ dur: 1.2, gain: 0.3, freq: 220, type: "lowpass" }); tone(110, { dur: 1.1, type: "sawtooth", gain: 0.06, slide: -50 }); [392, 494, 587, 784].forEach((f, i) => tone(f, { at: 0.6 + i * 0.12, dur: 0.6, type: "triangle", gain: 0.09 })); },
    swarm() { for (let k = 0; k < 26; k++) tone(1800 + Math.random() * 2400, { at: k * 0.06 + Math.random() * 0.05, dur: 0.18, gain: 0.018 }); },
    turn() { tone(660, { dur: 0.12, gain: 0.08 }); tone(880, { at: 0.1, dur: 0.2, gain: 0.08 }); },
    bell() { [0, 0.18].forEach((s) => { tone(1046, { at: s, dur: 0.5, gain: 0.15 }); tone(1568, { at: s + 0.01, dur: 0.45, gain: 0.07 }); }); },
    chat() { tone(880, { dur: 0.08, gain: 0.06 }); },
  };

  // Night ambience: looped lowpassed wind, cricket chirps and an occasional owl, all very quiet.
  function startAmbience() {
    const c = ac(); if (!c || amb) return;
    const bus = c.createGain(); bus.gain.setValueAtTime(0.0001, c.currentTime); bus.gain.exponentialRampToValueAtTime(1, c.currentTime + 2); bus.connect(ambienceBus);
    const len = c.sampleRate * 4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 3; }
    const wind = c.createBufferSource(), lp = c.createBiquadFilter(), wg = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    wind.buffer = buf; wind.loop = true; lp.type = "lowpass"; lp.frequency.value = 420; wg.gain.value = 0.035;
    lfo.frequency.value = 0.07; lg.gain.value = 0.02; lfo.connect(lg).connect(wg.gain);
    wind.connect(lp).connect(wg).connect(bus); wind.start(); lfo.start();
    const timers = [];
    const chirp = () => { if (!amb) return; const n = 2 + Math.floor(Math.random() * 3), f = 4200 + Math.random() * 600; for (let k = 0; k < n; k++) tone(f, { at: k * 0.07, dur: 0.045, gain: 0.006, out: bus }); timers[0] = setTimeout(chirp, 600 + Math.random() * 1800); };
    const owl = () => { if (!amb) return; tone(392, { dur: 0.32, gain: 0.018, slide: -24, out: bus }); tone(370, { at: 0.5, dur: 0.5, gain: 0.016, slide: -20, out: bus }); timers[1] = setTimeout(owl, 22000 + Math.random() * 30000); };
    amb = { bus, wind, lfo, timers };
    timers[0] = setTimeout(chirp, 800); timers[1] = setTimeout(owl, 9000);
  }
  function stopAmbience() {
    if (!amb) return;
    const { bus, wind, lfo, timers } = amb; amb = null; timers.forEach(clearTimeout);
    try { const t = ctx.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t); bus.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); wind.stop(t + 0.7); lfo.stop(t + 0.7); } catch {}
  }
  function syncAmbience() { if (ambienceLevel && wantAmb && gestured && !document.hidden) startAmbience(); else stopAmbience(); }
  document.addEventListener("visibilitychange", syncAmbience);

  window.sfx = (name, delay = 0) => {
    if (!effectsLevel || document.hidden || !ac()) return;
    const play = () => { try { sounds[name]?.(); } catch {} };
    if (delay) setTimeout(play, delay); else play();
  };
  window.ambience = (want) => { wantAmb = want; syncAmbience(); };
  window.effectsVolume = () => effectsLevel;
  window.ambienceVolume = () => ambienceLevel;
  window.setEffectsVolume = (level) => {
    effectsLevel = level;
    saveVolume("cryptid-effects-volume", level);
    if (effectsBus) effectsBus.gain.setTargetAtTime(level / 100, ctx.currentTime, .015);
  };
  window.setAmbienceVolume = (level) => {
    ambienceLevel = level;
    saveVolume("cryptid-ambience-volume", level);
    if (ambienceBus) ambienceBus.gain.setTargetAtTime(level / 100, ctx.currentTime, .015);
    syncAmbience();
  };
})();
