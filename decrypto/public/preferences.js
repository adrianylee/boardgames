// Preferences stay local. The hourglass uses a sound served with the game.
const read = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
let muted = read("decrypto-muted", "false") === "true";
let theme = read("decrypto-theme", "dark");
let audio, output, ticking, timerUntil = 0, timerId = null;
let clockBuffer, clockLoad;
const soundButton = document.querySelector("#sound-toggle");
const themeButton = document.querySelector("#theme-toggle");
function refresh() {
  document.documentElement.dataset.theme = theme;
  soundButton.textContent = muted ? "♩×" : "♪";
  soundButton.setAttribute("aria-pressed", String(muted));
  soundButton.title = muted ? "Unmute sounds" : "Mute sounds";
  soundButton.setAttribute("aria-label", soundButton.title);
  themeButton.textContent = theme === "dark" ? "☀" : "☾";
  themeButton.setAttribute("aria-pressed", String(theme === "light"));
  themeButton.title =
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  themeButton.setAttribute("aria-label", themeButton.title);
}
function unlock() {
  if (muted) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audio) {
      audio = new Audio();
      output = audio.createGain();
      output.connect(audio.destination);
      audio.addEventListener?.("statechange", () => {
        if (audio.state === "running") scheduleTicks();
        else stopTicks();
      });
    }
    if (!clockLoad) {
      clockLoad = fetch("/ticking-clock.mp3")
        .then((response) => {
          if (!response.ok) throw new Error("Clock audio unavailable");
          return response.arrayBuffer();
        })
        .then((bytes) => audio.decodeAudioData(bytes))
        .then((buffer) => {
          clockBuffer = buffer;
          scheduleTicks();
        })
        .catch(() => { clockLoad = null; });
    }
    if (audio.state === "running") scheduleTicks();
    else audio.resume().then(scheduleTicks).catch(() => {});
  } catch {}
}
function stopTicks() {
  if (!ticking) return;
  ticking.stop();
  ticking.disconnect();
  ticking = null;
}
function scheduleTicks() {
  if (muted || ticking || !clockBuffer || audio?.state !== "running" || !timerId) return;
  const remaining = (timerUntil - performance.now()) / 1000;
  if (remaining <= 0) return;
  const duration = Math.min(5, remaining);
  ticking = audio.createBufferSource();
  ticking.buffer = clockBuffer;
  ticking.loop = clockBuffer.duration < 5;
  ticking.connect(output);
  ticking.start(
    audio.currentTime + (remaining - duration),
    (5 - duration) % clockBuffer.duration,
    duration,
  );
}
function setTimer(remaining, id) {
  const next = remaining > 0 ? id : null;
  if (timerId !== next) stopTicks();
  timerId = next;
  if (!timerId) return;
  timerUntil = performance.now() + remaining;
  scheduleTicks();
}
function cue(kind = "move") {
  if (muted || !audio || audio.state !== "running" || document.hidden) return;
  const tones =
    kind === "alert" ? [523, 659] : kind === "phase" ? [392, 523] : [440];
  try {
    tones.forEach((frequency, i) => {
      const oscillator = audio.createOscillator(),
        gain = audio.createGain(),
        at = audio.currentTime + i * 0.12;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.045, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
      oscillator.connect(gain);
      gain.connect(output);
      oscillator.start(at);
      oscillator.stop(at + 0.15);
    });
  } catch {}
}
document.addEventListener("pointerdown", unlock, { passive: true });
document.addEventListener("keydown", unlock);
soundButton.addEventListener("click", () => {
  muted = !muted;
  write("decrypto-muted", String(muted));
  if (output) output.gain.setValueAtTime(muted ? 0 : 1, audio.currentTime);
  if (muted) stopTicks();
  else unlock();
  refresh();
});
themeButton.addEventListener("click", () => {
  theme = theme === "dark" ? "light" : "dark";
  write("decrypto-theme", theme);
  refresh();
});
window.decryptoCue = cue;
window.decryptoTimer = setTimer;
refresh();
