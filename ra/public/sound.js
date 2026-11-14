// Small synthesised sound set (Web Audio, no files).
(() => {
  let ctx = null, on = localStorage.getItem("ra-sound") !== "off";
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, { at = 0, dur = 0.25, type = "sine", gain = 0.18, slide = 0 } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.3, gain = 0.2, freq = 400 } = {}) {
    const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = "lowpass"; f.frequency.value = freq; g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination); src.start(t);
  }
  const sounds = {
    tile() { noise({ dur: 0.07, gain: 0.25, freq: 1800 }); tone(220, { dur: 0.09, type: "triangle", gain: 0.12 }); },
    ra() { [98, 147, 196, 294].forEach((f, i) => tone(f, { dur: 1.6, type: i ? "sine" : "triangle", gain: 0.16 / (i + 1) + 0.04 })); noise({ dur: 0.5, gain: 0.08, freq: 900 }); },
    bid() { tone(1320, { dur: 0.18, gain: 0.12 }); tone(1980, { at: 0.05, dur: 0.22, gain: 0.08 }); },
    pass() { tone(180, { dur: 0.14, type: "triangle", gain: 0.12, slide: -60 }); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.3, type: "triangle", gain: 0.13 })); },
    god() { [784, 988, 1175].forEach((f, i) => tone(f, { at: i * 0.06, dur: 0.5, gain: 0.09 })); },
    disaster() { noise({ dur: 0.9, gain: 0.4, freq: 180 }); tone(70, { dur: 0.8, type: "sawtooth", gain: 0.12, slide: -30 }); },
    discard() { noise({ dur: 0.35, gain: 0.2, freq: 600 }); },
    crate() { tone(392, { dur: 0.1, type: "square", gain: 0.05 }); tone(523, { at: 0.07, dur: 0.12, type: "square", gain: 0.05 }); },
    epoch() { [196, 247, 294, 392].forEach((f) => tone(f, { dur: 1.8, gain: 0.09 })); [392, 494, 587].forEach((f, i) => tone(f, { at: 0.5 + i * 0.14, dur: 0.9, type: "triangle", gain: 0.08 })); },
    bell() { [0, 0.18].forEach((s) => { tone(1046, { at: s, dur: 0.5, gain: 0.16 }); tone(1568, { at: s + 0.01, dur: 0.45, gain: 0.08 }); tone(2093, { at: s + 0.02, dur: 0.3, gain: 0.05 }); }); },
    chat() { tone(880, { dur: 0.08, gain: 0.07 }); },
    turn() { tone(880, { dur: 0.16, gain: 0.1 }); tone(1175, { at: 0.12, dur: 0.24, gain: 0.1 }); },
    fanfare() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.6, type: "triangle", gain: 0.13 })); },
  };
  window.sfx = (name, delay = 0) => {
    if (!on) return;
    try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => sounds[name]?.(), delay); } catch {}
  };
  window.soundOn = () => on;
  window.toggleSound = () => { on = !on; localStorage.setItem("ra-sound", on ? "on" : "off"); if (on) sfx("bid"); return on; };
})();
