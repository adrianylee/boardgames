// Synthesised sound effects and a light, tense music loop (Web Audio, no files).
(() => {
  let ctx = null, sfxOn = localStorage.getItem("bb-sound") !== "off", musicOn = false, musicTimer = 0, step = 0, tension = 0;
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, { at = 0, dur = 0.2, type = "sine", gain = 0.12, slide = 0, out } = {}) {
    const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out ?? c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.1, gain = 0.2, freq = 2000, type = "bandpass" } = {}) {
    const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = type; f.frequency.value = freq; g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination); src.start(t);
  }
  const sounds = {
    click() { noise({ dur: 0.03, gain: 0.15, freq: 3500 }); },
    point() { tone(660, { dur: 0.1, gain: 0.07 }); tone(990, { at: 0.08, dur: 0.12, gain: 0.06 }); },
    snip() { noise({ dur: 0.05, gain: 0.5, freq: 5200 }); noise({ at: 0.06, dur: 0.05, gain: 0.4, freq: 4200 }); tone(1200, { at: 0.02, dur: 0.08, type: "triangle", gain: 0.05 }); },
    success() { [523, 784].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.25, type: "triangle", gain: 0.09 })); },
    miss() { tone(330, { dur: 0.25, type: "square", gain: 0.05, slide: -120 }); },
    tick() { tone(880, { dur: 0.3, type: "square", gain: 0.07, slide: -660 }); noise({ at: 0.02, dur: 0.12, gain: 0.25, freq: 600 }); },
    rewind() { tone(300, { dur: 0.35, gain: 0.08, slide: 500 }); },
    boom() { noise({ dur: 1.6, gain: 0.8, freq: 500, type: "lowpass" }); noise({ dur: 0.4, gain: 0.5, freq: 3000 }); tone(120, { dur: 1.2, type: "sawtooth", gain: 0.18, slide: -90 }); tone(60, { at: 0.05, dur: 1.4, gain: 0.3, slide: -35 }); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.11, dur: 0.5, type: "triangle", gain: 0.1 })); },
    unlock() { [784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.06, dur: 0.3, gain: 0.07 })); },
    turn() { tone(784, { dur: 0.12, gain: 0.08 }); tone(1046, { at: 0.1, dur: 0.2, gain: 0.08 }); },
    bell() { [0, 0.18].forEach((s) => { tone(1046, { at: s, dur: 0.5, gain: 0.14 }); tone(1568, { at: s + 0.01, dur: 0.45, gain: 0.07 }); }); },
    chat() { tone(880, { dur: 0.08, gain: 0.05 }); },
  };
  window.sfx = (name, delay = 0) => { if (!sfxOn) return; try { if (ac().state === "suspended") ctx.resume(); setTimeout(() => sounds[name]?.(), delay); } catch {} };
  window.soundOn = () => sfxOn;
  window.toggleSound = () => { sfxOn = !sfxOn; localStorage.setItem("bb-sound", sfxOn ? "on" : "off"); return sfxOn; };

  // Music: a muted bass pulse and clock tick; tempo and a high drone rise as the dial nears the skull.
  const BASS = [55, 55, 65.4, 55, 49, 49, 58.3, 49];
  function beat() {
    if (!musicOn) return;
    const c = ac(), bpm = 96 + tension * 18, spb = 60 / bpm / 2;
    const m = c.createGain(); m.gain.value = 0.5; m.connect(c.destination);
    if (step % 2 === 0) tone(BASS[(step / 2) % BASS.length], { dur: spb * 1.6, type: "triangle", gain: 0.09, out: m });
    noise({ dur: 0.02, gain: step % 4 === 0 ? 0.08 : 0.04, freq: 6000 });
    if (step % 16 === 0 && tension > 0) tone(880 + tension * 110, { dur: spb * 14, gain: 0.012 * tension, out: m });
    step++;
    musicTimer = setTimeout(beat, spb * 1000);
  }
  window.musicOn = () => musicOn;
  window.toggleMusic = () => { musicOn = !musicOn; clearTimeout(musicTimer); if (musicOn) { try { ac().resume(); } catch {} step = 0; beat(); } return musicOn; };
  window.setTension = (t) => { tension = Math.max(0, Math.min(4, t)); };
})();
