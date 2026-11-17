// Synthesised cartoon sounds (Web Audio, no files). Nothing plays until the first user gesture.
(() => {
  let ctx = null, master = null, on = true, gestured = false;
  try { on = localStorage.getItem("ma-sound") !== "off"; } catch {}
  const ac = () => {
    if (!gestured) return null;
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination); }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  for (const ev of ["pointerdown", "keydown", "touchstart"]) addEventListener(ev, () => { gestured = true; }, { capture: true, passive: true });

  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.12, slide = 0 } = {}) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.1, gain = 0.2, freq = 2000, type = "bandpass", sweep = 0 } = {}) {
    const t = ctx.currentTime + at, len = Math.max(1, Math.floor(ctx.sampleRate * dur)), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = type; f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
    g.gain.value = gain; src.connect(f).connect(g).connect(master); src.start(t);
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
  window.sfx = (name) => { if (!on || !ac()) return; try { sounds[name]?.(); } catch {} };
  window.sfxOn = () => on;
  window.sfxToggle = () => { on = !on; try { localStorage.setItem("ma-sound", on ? "on" : "off"); } catch {} return on; };
})();
