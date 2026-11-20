// Castle Combo sound set, synthesised with Web Audio (no files): coins, keys, a messenger horn,
// card swishes and a fanfare. window.sfx(name, delayMs) plays one; toggleSound() mutes.
(() => {
  let ctx = null, on = true;
  try { on = localStorage.getItem("cc-sound") !== "off"; } catch {}
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, { at = 0, dur = 0.25, type = "sine", gain = 0.12, slide = 0, attack = 0.008 } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.2, gain = 0.15, from = 800, to = 3000, q = 1.1, type = "bandpass" } = {}) {
    const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(c.destination); src.start(t);
  }
  const bell = (at = 0, gain = 0.16) => { tone(880, { at, dur: 1.2, gain, attack: 0.003 }); tone(2210, { at, dur: 0.8, gain: gain * 0.35, attack: 0.003 }); tone(1320, { at, dur: 1, gain: gain * 0.45, attack: 0.003 }); };
  const sounds = {
    deal() { noise({ dur: 0.16, gain: 0.1, from: 1200, to: 3800 }); },
    buy() { noise({ dur: 0.18, gain: 0.12, from: 700, to: 2600 }); tone(784, { at: 0.2, dur: 0.18, type: "triangle", gain: 0.09 }); tone(1175, { at: 0.28, dur: 0.3, type: "triangle", gain: 0.08 }); },
    coin() { tone(1319, { dur: 0.16, type: "square", gain: 0.035 }); tone(1760, { at: 0.07, dur: 0.3, type: "square", gain: 0.035 }); },
    key() { [1568, 2093, 1760].forEach((f, i) => tone(f, { at: i * 0.05, dur: 0.22, type: "triangle", gain: 0.06 })); noise({ dur: 0.1, gain: 0.05, from: 4000, to: 6000, type: "highpass" }); },
    messenger() { tone(392, { dur: 0.3, type: "sawtooth", gain: 0.05, attack: 0.04 }); tone(523, { at: 0.22, dur: 0.4, type: "sawtooth", gain: 0.05, attack: 0.04 }); noise({ dur: 0.45, gain: 0.07, from: 300, to: 1800 }); },
    sweep() { noise({ dur: 0.35, gain: 0.12, from: 3000, to: 600 }); },
    close() { tone(110, { dur: 0.35, type: "square", gain: 0.1, slide: -40 }); noise({ dur: 0.12, gain: 0.2, from: 500, to: 200, type: "lowpass" }); },
    turn() { tone(988, { dur: 0.25, gain: 0.07 }); tone(1319, { at: 0.12, dur: 0.35, gain: 0.07 }); },
    end() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.11, dur: 0.55, type: "triangle", gain: 0.1 })); bell(0.55, 0.08); },
    nudge() { bell(0, 0.2); bell(0.32, 0.18); },
    nudgeSoft() { bell(0, 0.05); },
    chat() { tone(740, { dur: 0.12, gain: 0.05 }); },
    tick() { tone(660, { dur: 0.06, type: "triangle", gain: 0.05 }); },
  };
  window.sfx = (name, delay = 0) => {
    if (!on) return;
    try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => { try { sounds[name]?.(); } catch {} }, delay); } catch {}
  };
  window.soundOn = () => on;
  window.toggleSound = () => {
    on = !on;
    try { localStorage.setItem("cc-sound", on ? "on" : "off"); } catch {}
    if (on) sfx("tick");
    return on;
  };
})();
