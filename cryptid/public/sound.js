// Synthesised field sounds (Web Audio, no files): paper, stamps, wood clicks and a distant roar.
(() => {
  let ctx = null, on = localStorage.getItem("cryptid-sound") !== "off";
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.14, slide = 0 } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.1, gain = 0.2, freq = 2000, type = "bandpass" } = {}) {
    const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = type; f.frequency.value = freq; g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination); src.start(t);
  }
  const sounds = {
    tick() { noise({ dur: 0.03, gain: 0.12, freq: 3500 }); },
    page() { noise({ dur: 0.35, gain: 0.25, freq: 2500 }); noise({ at: 0.12, dur: 0.25, gain: 0.15, freq: 4200 }); },
    cube() { noise({ dur: 0.06, gain: 0.45, freq: 900 }); tone(140, { dur: 0.12, type: "triangle", gain: 0.16, slide: -40 }); },
    disc() { noise({ dur: 0.05, gain: 0.3, freq: 1800 }); tone(420, { dur: 0.12, type: "triangle", gain: 0.1 }); },
    ask() { tone(523, { dur: 0.12, gain: 0.07 }); tone(659, { at: 0.08, dur: 0.18, gain: 0.07 }); },
    search() { [0, 0.09, 0.18].forEach((at, k) => noise({ at, dur: 0.07, gain: 0.18, freq: 1200 + k * 300 })); tone(220, { at: 0.05, dur: 0.5, type: "triangle", gain: 0.06, slide: 110 }); },
    found() { noise({ dur: 1.2, gain: 0.35, freq: 220, type: "lowpass" }); tone(110, { dur: 1.1, type: "sawtooth", gain: 0.08, slide: -50 }); [392, 494, 587, 784].forEach((f, i) => tone(f, { at: 0.6 + i * 0.12, dur: 0.6, type: "triangle", gain: 0.1 })); },
    turn() { tone(660, { dur: 0.12, gain: 0.08 }); tone(880, { at: 0.1, dur: 0.2, gain: 0.08 }); },
    bell() { [0, 0.18].forEach((s) => { tone(1046, { at: s, dur: 0.5, gain: 0.15 }); tone(1568, { at: s + 0.01, dur: 0.45, gain: 0.07 }); }); },
    chat() { tone(880, { dur: 0.08, gain: 0.06 }); },
  };
  window.sfx = (name, delay = 0) => { if (!on) return; try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => sounds[name]?.(), delay); } catch {} };
  window.soundOn = () => on;
  window.toggleSound = () => { on = !on; localStorage.setItem("cryptid-sound", on ? "on" : "off"); if (on) sfx("disc"); return on; };
})();
