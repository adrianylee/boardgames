// Small synthesised sound set (Web Audio, no files): card flicks and soft chimes.
(() => {
  let ctx = null, on = localStorage.getItem("featherfield-sound") !== "off";
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.14, slide = 0 } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.08, gain = 0.2, freq = 3000 } = {}) {
    const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination); src.start(t);
  }
  const clink = (at = 0, f = 2400) => { noise({ at, dur: 0.05, gain: 0.3, freq: f }); tone(f * 0.7, { at, dur: 0.09, type: "triangle", gain: 0.07 }); };
  const sounds = {
    pick() { clink(0, 2800); },
    take() { [0, 0.07, 0.14].forEach((t, i) => clink(t, 2200 + i * 260)); },
    floor() { noise({ dur: 0.16, gain: 0.3, freq: 500 }); tone(140, { dur: 0.16, type: "triangle", gain: 0.12, slide: -50 }); },
    wall() { clink(0, 1800); tone(880, { at: 0.03, dur: 0.3, gain: 0.08 }); tone(1320, { at: 0.08, dur: 0.35, gain: 0.05 }); },
    round() { [392, 494, 587].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.6, type: "triangle", gain: 0.09 })); },
    turn() { tone(880, { dur: 0.14, gain: 0.09 }); tone(1175, { at: 0.11, dur: 0.22, gain: 0.09 }); },
    bell() { [0, 0.18].forEach((s) => { tone(1046, { at: s, dur: 0.5, gain: 0.16 }); tone(1568, { at: s + 0.01, dur: 0.45, gain: 0.08 }); }); },
    flip() { noise({ dur: 0.07, gain: 0.25, freq: 1400 }); tone(520, { at: 0.02, dur: 0.12, type: "triangle", gain: 0.06, slide: 180 }); },
    score() { tone(784, { dur: 0.16, gain: 0.08 }); tone(1175, { at: 0.06, dur: 0.24, gain: 0.07 }); },
    chat() { tone(880, { dur: 0.08, gain: 0.07 }); },
    fanfare() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.6, type: "triangle", gain: 0.12 })); },
  };
  window.sfx = (name, delay = 0) => { if (!on) return; try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => sounds[name]?.(), delay); } catch {} };
  // Machi Koro 2's six triangle clacks (Hz, start s, length s), stretched across the throw (duration / 1650). A late joiner hears only the clacks still to come.
  const CLACKS = [[210, 0, .07], [155, .20, .08], [230, .39, .06], [160, .75, .08], [260, 1.08, .06], [180, 1.34, .06]];
  window.sfxRoll = (duration, age = 0) => {
    if (!on) return;
    try {
      if (ac().state === "suspended") ctx.resume();
      for (const [freq, start, len] of CLACKS) {
        const at = start * duration / 1650 - age / 1000;
        if (at >= 0) { tone(freq, { at, dur: len, type: "triangle", gain: 0.1 }); noise({ at, dur: 0.03, gain: 0.12, freq: freq * 9 }); }
      }
    } catch {}
  };
  window.soundOn = () => on;
  window.toggleSound = () => { on = !on; localStorage.setItem("featherfield-sound", on ? "on" : "off"); if (on) sfx("pick"); return on; };
})();
