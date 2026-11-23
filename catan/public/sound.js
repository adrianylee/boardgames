// Synthesised table sounds (Web Audio, no files), from faraway/public/sound.js with the shuffle and steal
// swishes of sea-salt-and-paper/public/sound.js. The dice clack and splash live in dice.js.
(() => {
  let ctx = null, on = localStorage.getItem("catan-sound") !== "off";
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.14, slide = 0, attack = 0.008 } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function water({ at = 0, dur = 0.4, gain = 0.25, from = 400, to = 2400, q = 1.2, type = "bandpass", swell = 0.35 } = {}) {
    const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * swell); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(c.destination); src.start(t);
  }
  const clink = (at = 0, f = 2400) => { water({ at, dur: 0.05, gain: 0.25, from: f, to: f * 1.1 }); tone(f * 0.7, { at, dur: 0.09, type: "triangle", gain: 0.07 }); };
  const sounds = {
    pick() { clink(0, 2800); },
    build() { tone(196, { dur: 0.12, type: "triangle", gain: 0.12, slide: -40 }); clink(0.05, 1600); },
    card() { water({ dur: 0.2, gain: 0.16, from: 900, to: 3400, swell: 0.25 }); },
    turn() { tone(880, { dur: 0.14, gain: 0.09 }); tone(1175, { at: 0.11, dur: 0.22, gain: 0.09 }); },
    bell() { [0, 0.18].forEach((s) => { tone(1046, { at: s, dur: 0.5, gain: 0.16 }); tone(1568, { at: s + 0.01, dur: 0.45, gain: 0.08 }); }); },
    bellSoft() { tone(1046, { dur: 0.4, gain: 0.05 }); },
    chat() { tone(880, { dur: 0.08, gain: 0.07 }); },
    shuffle() { [0, 0.07, 0.14, 0.21].forEach((at) => water({ at, dur: 0.12, gain: 0.14, from: 1500, to: 3800 })); },
    steal() { water({ dur: 0.6, gain: 0.3, from: 300, to: 2000, swell: 0.6 }); tone(220, { dur: 0.4, type: "triangle", gain: 0.06, slide: -80 }); },
    horn() { tone(98, { dur: 1.4, type: "sawtooth", gain: 0.06, attack: 0.15 }); tone(147, { dur: 1.4, type: "sawtooth", gain: 0.04, attack: 0.15 }); },
    error() { tone(220, { dur: 0.16, type: "triangle", gain: 0.08, slide: -60 }); },
    fanfare() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.6, type: "triangle", gain: 0.12 })); },
  };
  window.sfx = (name, delay = 0) => { if (!on) return; try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => sounds[name]?.(), delay); } catch {} };
  window.soundOn = () => on;
  window.toggleSound = () => { on = !on; localStorage.setItem("catan-sound", on ? "on" : "off"); if (on) sfx("pick"); return on; };
})();
