// Ocean sound set, synthesised with Web Audio (no files): water swishes, splashes, bubbles,
// waves, a ship's bell and a foghorn.
(() => {
  let ctx = null, on = localStorage.getItem("ssp-sound") !== "off";
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, { at = 0, dur = 0.25, type = "sine", gain = 0.14, slide = 0, attack = 0.012 } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  // Noise through a sweeping filter: water moving.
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
  const bubble = (at, f = 600) => tone(f, { at, dur: 0.09, gain: 0.06, slide: f * 1.4, attack: 0.004 });
  const bubbles = (n = 5, at = 0, base = 420) => { for (let i = 0; i < n; i++) bubble(at + i * 0.045 + Math.random() * 0.03, base + Math.random() * 500); };
  const bell = (at = 0, gain = 0.16) => { tone(880, { at, dur: 1.4, gain, attack: 0.003 }); tone(2210, { at, dur: 0.9, gain: gain * 0.35, attack: 0.003 }); tone(1320, { at, dur: 1.1, gain: gain * 0.45, attack: 0.003 }); };
  const sounds = {
    card() { water({ dur: 0.28, gain: 0.18, from: 900, to: 3400, swell: 0.25 }); },                       // a swish of water
    discard() { water({ dur: 0.22, gain: 0.3, from: 2600, to: 500, type: "lowpass", swell: 0.08 }); bubbles(2, 0.06, 500); }, // small splash
    fold() { water({ dur: 0.35, gain: 0.14, from: 600, to: 1800 }); bubbles(3, 0.1); },
    duo() { bubbles(7, 0, 380); [659, 880].forEach((f, i) => tone(f, { at: 0.22 + i * 0.09, dur: 0.35, type: "triangle", gain: 0.08 })); },
    shuffle() { [0, 0.07, 0.14, 0.21].forEach((at) => water({ at, dur: 0.12, gain: 0.14, from: 1500, to: 3800 })); bubbles(4, 0.1); },
    steal() { water({ dur: 0.6, gain: 0.32, from: 300, to: 2000, swell: 0.6 }); tone(220, { dur: 0.4, type: "triangle", gain: 0.06, slide: -80 }); },
    wave() { water({ dur: 1.8, gain: 0.26, from: 250, to: 1400, type: "lowpass", swell: 0.55 }); },
    stop() { bell(0, 0.14); bell(0.45, 0.12); sounds.wave(); },
    lastChance() { tone(98, { dur: 1.6, type: "sawtooth", gain: 0.07, attack: 0.15 }); tone(147, { dur: 1.6, type: "sawtooth", gain: 0.05, attack: 0.15 }); sounds.wave(); }, // foghorn
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.6, type: "triangle", gain: 0.1 })); bell(0.5, 0.1); sounds.wave(); },
    void() { tone(110, { dur: 1.2, type: "sawtooth", gain: 0.06, attack: 0.1, slide: -30 }); sounds.wave(); },
    turn() { bubbles(3, 0, 700); tone(988, { at: 0.12, dur: 0.3, gain: 0.07 }); },
    // Nudge: two strokes of the ship's bell over a rolling wave (louder for the player being nudged).
    nudge() { bell(0, 0.2); bell(0.32, 0.18); water({ dur: 1.2, gain: 0.2, from: 300, to: 1500, type: "lowpass", swell: 0.5 }); },
    nudgeSoft() { bell(0, 0.06); },
  };
  window.sfx = (name, delay = 0) => { if (!on) return; try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => sounds[name]?.(), delay); } catch {} };
  window.soundOn = () => on;
  window.toggleSound = () => { on = !on; localStorage.setItem("ssp-sound", on ? "on" : "off"); if (on) sfx("card"); return on; };
})();
