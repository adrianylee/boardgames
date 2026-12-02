// Alerts for a hub tab in the background: the tab title flashes, a soft chime plays, and, if the player opted in, a
// browser notification shows. One stored switch (hub-alerts) turns all of it off; notifications need their own opt-in
// on top, because the browser asks for permission.
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
let flashing = null, base = "", audio = null;

const chimeKey = "hub-chime-volume";
export function chimeVolume() {
  const stored = read(chimeKey), value = Number(stored);
  return stored !== null && Number.isInteger(value) && value >= 0 && value <= 100 ? value : 100;
}
export function setChimeVolume(value) {
  if (Number.isInteger(value) && value >= 0 && value <= 100) write(chimeKey, String(value));
}

export const alertsOn = () => read("hub-alerts") !== "off";
export function setAlerts(on) { write("hub-alerts", on ? "on" : "off"); if (!on) stop(); }

// "on", "off", "blocked" (the browser refuses) or "unsupported".
export function notifyState() {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && read("hub-notify") === "on" ? "on" : "off";
}
export async function setNotify(on) {
  if (on && "Notification" in window && Notification.permission !== "granted") await Notification.requestPermission();
  write("hub-notify", on ? "on" : "off");
  return notifyState();
}

function stop() {
  if (!flashing) return;
  clearInterval(flashing); flashing = null;
  document.title = base;
}
function chime() {
  const volume = chimeVolume() / 100;
  if (volume === 0) return;
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime;
    for (const [freq, at] of [[660, 0], [880, 0.16]]) {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = "sine"; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t + at);
      gain.gain.linearRampToValueAtTime(0.07 * volume, t + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001 * volume, t + at + 0.5);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + at); osc.stop(t + at + 0.55);
    }
  } catch {}
}

// Does nothing while the player is looking at the tab.
export function alertUser(text) {
  if (!alertsOn() || !document.hidden) return;
  if (!flashing) base = document.title;
  clearInterval(flashing);
  let on = false;
  const tick = () => { on = !on; document.title = on ? text : base; };
  tick(); flashing = setInterval(tick, 1000);
  chime();
  if (notifyState() === "on") try { new Notification("Board Games", { body: text, tag: "hub-alert", icon: "/favicon.svg" }).onclick = () => focus(); } catch {}
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) stop(); });
