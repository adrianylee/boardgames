// Synthesised paper-and-sea sound set (Web Audio, no files).
(() => {
  let ctx = null, on = localStorage.getItem("ssp-sound") !== "off";
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, { at = 0, dur = 0.25, type = "sine", gain = 0.14, slide = 0 } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  // Filtered noise: the rustle of paper.
  function paper({ at = 0, dur = 0.12, gain = 0.22, freq = 3200, type = "bandpass" } = {}) {
    const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = 0.8; g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination); src.start(t);
  }
  const sounds = {
    card() { paper({ dur: 0.1 }); paper({ at: 0.05, dur: 0.08, freq: 5200, gain: 0.12 }); },
    discard() { paper({ dur: 0.14, freq: 2000 }); tone(160, { dur: 0.08, type: "triangle", gain: 0.08 }); },
    fold() { paper({ dur: 0.07, freq: 4200 }); paper({ at: 0.09, dur: 0.07, freq: 3000 }); paper({ at: 0.18, dur: 0.1, freq: 5200 }); },
    duo() { sounds.fold(); [659, 880].forEach((f, i) => tone(f, { at: 0.2 + i * 0.09, dur: 0.3, type: "triangle", gain: 0.1 })); },
    shuffle() { [0, 0.06, 0.12, 0.18, 0.24].forEach((at) => paper({ at, dur: 0.07, freq: 3800 + at * 4000, gain: 0.16 })); },
    steal() { paper({ dur: 0.25, freq: 1400, gain: 0.3 }); tone(300, { dur: 0.25, type: "sawtooth", gain: 0.06, slide: 300 }); },
    wave() { paper({ dur: 1.2, freq: 700, gain: 0.18, type: "lowpass" }); },
    stop() { [523, 392].forEach((f, i) => tone(f, { at: i * 0.16, dur: 0.4, type: "triangle", gain: 0.14 })); sounds.wave(); },
    lastChance() { [392, 494, 587, 784].forEach((f, i) => tone(f, { at: i * 0.11, dur: 0.35, type: "triangle", gain: 0.13 })); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.11, dur: 0.6, type: "triangle", gain: 0.12 })); sounds.wave(); },
    void() { tone(220, { dur: 0.5, type: "triangle", gain: 0.12, slide: -90 }); sounds.wave(); },
    turn() { tone(784, { dur: 0.14, gain: 0.09 }); tone(1047, { at: 0.11, dur: 0.22, gain: 0.09 }); },
  };
  window.sfx = (name, delay = 0) => { if (!on) return; try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => sounds[name]?.(), delay); } catch {} };
  window.soundOn = () => on;
  window.toggleSound = () => { on = !on; localStorage.setItem("ssp-sound", on ? "on" : "off"); if (on) sfx("fold"); return on; };
})();
