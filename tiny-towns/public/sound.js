// Tiny WebAudio cues. window.sfx(name) plays one; window.toggleSound() flips the saved preference.
(() => {
  let ctx = null, on = true;
  try { on = localStorage.getItem("tiny-towns-sound") !== "off"; } catch {}
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  const tone = (freq, dur = 0.14, type = "sine", vol = 0.07, at = 0) => {
    const c = ac(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  };
  const sounds = {
    pick: () => tone(520, 0.08, "triangle"),
    place: () => { tone(220, 0.12, "triangle", 0.09); tone(330, 0.1, "sine", 0.05, 0.05); },
    build: () => { tone(392, 0.12, "triangle"); tone(523, 0.12, "triangle", 0.07, 0.09); tone(659, 0.2, "triangle", 0.07, 0.18); },
    turn: () => { tone(660, 0.1); tone(880, 0.16, "sine", 0.06, 0.1); },
    bell: () => { tone(988, 0.5, "sine", 0.1); tone(1480, 0.4, "sine", 0.04, 0.02); tone(988, 0.5, "sine", 0.08, 0.3); },
    chat: () => tone(740, 0.07, "sine", 0.04),
    fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, "triangle", 0.08, i * 0.13)),
  };
  window.sfx = (name, delay = 0) => { if (!on) return; try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => sounds[name]?.(), delay); } catch {} };
  window.soundOn = () => on;
  window.toggleSound = () => { on = !on; try { localStorage.setItem("tiny-towns-sound", on ? "on" : "off"); } catch {} if (on) window.sfx("pick"); return on; };
})();
