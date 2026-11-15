// Hot Streak — race-program client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
const FLIP_MS = 3000; // auto-flip pace (1.5 s base + 1.5 s)
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, LOG = [], logSeq = 0, auto = true, autoT = 0, picks = [];
let soundOn = localStorage.getItem("hs-sound") !== "off", musicOn = localStorage.getItem("hs-music") !== "off";
let lastNudge = 0, nudgeAt = 0, shown = "", trackKey = "", tokKey = "", prevRunners = null, lastFlipKey = "", sbqRace = 0;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "hs-seat-" + c;
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => { if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message)); };
  sock.onclose = (e) => { if (ws !== sock) return; if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`); retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("hs-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => { e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim(); localStorage.setItem("hs-name", name); try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; } };

// ---------- audio: effects + music ----------
let actx = null, sfxBus = null, musBus = null, noiseBuf = null;
function ac() {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    const master = actx.createGain(); master.gain.value = 0.9; master.connect(actx.destination);
    sfxBus = actx.createGain(); sfxBus.gain.value = soundOn ? 1 : 0; sfxBus.connect(master);
    musBus = actx.createGain(); musBus.gain.value = musicOn ? 0.45 : 0; musBus.connect(master);
    noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (actx.state === "suspended") actx.resume().catch(() => {});
  return actx;
}
["pointerdown", "keydown"].forEach((t) => document.addEventListener(t, () => ac(), { passive: true }));
const mf = (m) => 440 * 2 ** ((m - 69) / 12);
function O(bus, type, f0, f1, t, dur, g) { const o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + Math.min(0.012, dur / 4)); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(bus); o.start(t); o.stop(t + dur + 0.05); return o; }
function N(bus, t, dur, g, type = "bandpass", f = 1000, f1 = 0, q = 1, atk = 0.01) { const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q; v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + Math.min(atk, dur / 2)); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl).connect(v).connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); }
const fx = (fn) => (...a) => { if (!soundOn || !ac()) return; const t = actx.currentTime + 0.02; fn(t, ...a); };
const sfx = {
  steps: fx((t, n = 1) => { for (let i = 0; i < Math.min(n, 5); i++) { O(sfxBus, "triangle", 760, 260, t + i * 0.2, 0.07, 0.22); N(sfxBus, t + i * 0.2 + 0.09, 0.05, 0.12, "highpass", 2500); } }),
  card: fx((t) => { N(sfxBus, t, 0.07, 0.3, "highpass", 3200); N(sfxBus, t + 0.05, 0.05, 0.15, "bandpass", 1500); }),
  slip: fx((t) => { O(sfxBus, "sine", 1500, 170, t, 0.6, 0.18); N(sfxBus, t + 0.55, 0.22, 0.4, "lowpass", 500); O(sfxBus, "sine", 110, 50, t + 0.56, 0.25, 0.4); }),
  turn: fx((t) => { N(sfxBus, t, 0.4, 0.35, "bandpass", 300, 2600, 2.5, 0.15); O(sfxBus, "triangle", 300, 600, t + 0.05, 0.25, 0.08); }),
  swerve: fx((t) => { N(sfxBus, t, 0.32, 0.3, "bandpass", 2400, 500, 3, 0.05); O(sfxBus, "square", 900, 500, t, 0.12, 0.04); }),
  crash: fx((t) => { O(sfxBus, "sine", 150, 38, t, 0.4, 0.7); N(sfxBus, t, 0.35, 0.55, "lowpass", 900); O(sfxBus, "square", 260, 120, t, 0.12, 0.08); N(sfxBus, t + 0.05, 0.2, 0.2, "highpass", 4000); }),
  recover: fx((t) => { O(sfxBus, "triangle", 300, 900, t, 0.22, 0.14); O(sfxBus, "triangle", 600, 1200, t + 0.16, 0.18, 0.1); }),
  ko: fx((t) => { // bonk + sad trombone: the knockout sound
    O(sfxBus, "square", 900, 300, t, 0.14, 0.22); N(sfxBus, t, 0.1, 0.4, "lowpass", 1500);
    [392, 370, 349].forEach((f, i) => O(sfxBus, "sawtooth", f, 0, t + 0.3 + i * 0.32, 0.3, 0.07));
    const o = O(sfxBus, "sawtooth", 330, 0, t + 1.26, 1.0, 0.07), l = actx.createOscillator(), lg = actx.createGain(); l.frequency.value = 6; lg.gain.value = 9; l.connect(lg).connect(o.frequency); l.start(t + 1.26); l.stop(t + 2.3);
  }),
  whistle: fx((t) => { [0, 0.34].forEach((d, i) => { const o = O(sfxBus, "sine", 2900, 0, t + d, i ? 0.55 : 0.24, 0.12), l = actx.createOscillator(), lg = actx.createGain(); l.frequency.value = 32; lg.gain.value = 140; l.connect(lg).connect(o.frequency); l.start(t + d); l.stop(t + d + 0.6); }); }),
  finish: fx((t) => { [523, 659, 784].forEach((f, i) => O(sfxBus, "triangle", f, 0, t + i * 0.12, 0.16, 0.14)); O(sfxBus, "triangle", 1047, 0, t + 0.36, 0.7, 0.16); N(sfxBus, t, 1.8, 0.22, "bandpass", 1400, 0, 0.6, 0.4); }),
  go: fx((t) => { [0, 0.55, 1.1].forEach((d) => O(sfxBus, "square", 440, 0, t + d, 0.18, 0.07)); O(sfxBus, "square", 880, 0, t + 1.65, 0.55, 0.09); N(sfxBus, t + 1.65, 0.3, 0.7, "lowpass", 2400); N(sfxBus, t + 1.7, 2.2, 0.2, "bandpass", 1300, 0, 0.6, 0.6); }),
  fold: fx((t) => { N(sfxBus, t, 0.9, 0.35, "bandpass", 500, 1800, 1, 0.3); O(sfxBus, "sine", 100, 45, t + 1.05, 0.35, 0.6); N(sfxBus, t + 1.05, 0.25, 0.4, "lowpass", 600); }),
  ticket: fx((t) => { N(sfxBus, t, 0.2, 0.3, "bandpass", 2600, 1100, 2); }),
  flipTk: fx((t) => { N(sfxBus, t, 0.08, 0.25, "highpass", 2500); O(sfxBus, "triangle", 500, 900, t + 0.04, 0.1, 0.08); }),
  cash: fx((t) => { [1319, 1568, 2093].forEach((f, i) => O(sfxBus, "triangle", f, 0, t + i * 0.07, 0.22, 0.09)); }),
  bell: fx((t) => { [0, 0.22].forEach((d) => O(sfxBus, "sine", 1046, 0, t + d, 0.55, 0.15)); }),
  podium: fx((t) => { for (let i = 0; i < 28; i++) N(sfxBus, t + i * 0.05, 0.05, 0.05 + i * 0.006, "bandpass", 1800, 0, 1.2); N(sfxBus, t + 1.5, 1.6, 0.35, "highpass", 5000, 0, 0.7); [523, 659, 784, 1047].forEach((f, i) => O(sfxBus, "triangle", f, 0, t + 1.5 + i * 0.1, i === 3 ? 0.9 : 0.14, 0.14)); }),
};
// Music: pensive during betting, a galloping race theme (with crowd) during races. Plays for every player.
let musicMode = null, mStep = 0, mNext = 0;
const PENSIVE = { spb: 0.42, chords: [[45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]], [38, [57, 62, 65, 69]], [40, [56, 59, 64, 68]]] };
const RACE = { spb: 0.1, roots: [48, 53, 55, 48], pat: [0, -1, 1, -1, 2, -1, 1, 0, -1, 2, -1, 1, 3, -1, 2, -1] };
function playStep(mode, i, t) {
  if (mode === "pensive") {
    const [root, arp] = PENSIVE.chords[Math.floor(i / 8) % 4], k = i % 8;
    O(musBus, "triangle", mf(arp[[0, 1, 2, 3, 2, 1, 2, 1][k]]), 0, t, 0.9, 0.06);
    if (k === 0) { O(musBus, "sine", mf(root), 0, t, 3.3, 0.14); O(musBus, "sine", mf(root + 7), 0, t, 3.3, 0.04); }
    if (i % 16 === 6) O(musBus, "sine", mf(arp[3] + 12), 0, t, 1.4, 0.025);
  } else if (mode === "race") {
    const root = RACE.roots[Math.floor(i / 16) % 4], k = i % 16, b = i % 4;
    if (b === 0 || b === 2 || b === 3) O(musBus, "triangle", mf(root - 12 + (b === 0 ? 0 : 7)), 0, t, 0.09, 0.2);
    if (i % 8 === 0) O(musBus, "sine", 130, 45, t, 0.16, 0.4);
    if (i % 8 === 4) N(musBus, t, 0.11, 0.16, "bandpass", 1900, 0, 0.9);
    if (i % 2 === 0) N(musBus, t, 0.03, 0.06, "highpass", 7500);
    const p = RACE.pat[k]; if (p >= 0) O(musBus, "square", mf(root + 24 + [0, 4, 7, 12][p]), 0, t, 0.09, 0.035);
    if (k === 0) N(musBus, t, 1.7, 0.045, "bandpass", 900, 0, 0.7, 0.6); // crowd murmur
  }
}
setInterval(() => {
  if (!actx || !musicMode || !musicOn || actx.state !== "running") return;
  if (mNext < actx.currentTime - 0.2) mNext = actx.currentTime + 0.05;
  const spb = musicMode === "race" ? RACE.spb : PENSIVE.spb;
  while (mNext < actx.currentTime + 0.15) { playStep(musicMode, mStep++, mNext); mNext += spb; }
}, 30);
const setMusic = (mode) => { if (mode !== musicMode) { musicMode = mode; mStep = 0; mNext = 0; } };
function syncToggles() { $("#soundBtn").classList.toggle("on", soundOn); $("#musicBtn").classList.toggle("on", musicOn); if (actx) { sfxBus.gain.value = soundOn ? 1 : 0; musBus.gain.value = musicOn ? 0.45 : 0; } }
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("hs-sound", soundOn ? "on" : "off"); syncToggles(); };
$("#musicBtn").onclick = () => { musicOn = !musicOn; localStorage.setItem("hs-music", musicOn ? "on" : "off"); syncToggles(); };
syncToggles();

// ---------- helpers ----------
const mascot = (k) => window.MASCOTS[S.mascots[k]];
const accent = (k) => window.MASCOT_ACCENT[S.mascots[k]];
const art = (k, view = "-10 -16 140 200") => `<svg viewBox="${view}">${mascot(k).svg}</svg>`;
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const mname = (k) => esc(mascot(k)?.name ?? "?");
const money = (v) => (v < 0 ? `−$${-v}` : `$${v}`);
const ordinal = (n) => ["1st", "2nd", "3rd", "4th"][n];
const UNITS = 13 + 0.5 + 1; // 13 spaces + finish band + post-finish space
const xPct = (p) => (p >= S.track ? 14 : Math.min(13, p) - 0.5) / UNITS * 100;
const yPct = (lane) => ((lane + 0.5) / 4) * 100;
function cardHTML(c, cls = "", attrs = "") {
  if (c.k === "multi") return `<div class="rc multi ${cls}" ${attrs}><span class="word">All mascots</span><span class="big">${c.recover ? "↺" : (c.n > 0 ? "+" : "") + c.n}</span><span class="word">${c.recover ? "recover" : "no collisions"}</span></div>`;
  const big = c.k === "num" || c.k === "swerve" || c.k === "recover" ? c.n : c.k === "star" ? "★" : c.k === "fall" ? "⤵" : "⟲";
  const word = c.k === "num" ? "" : c.k === "star" ? "next star" : c.k === "fall" ? "fall down" : c.k === "turn" ? "turn around" : c.k === "swerve" ? `swerve ${c.dir === "L" ? "left" : "right"}` : "recover";
  return `<div class="rc ${c.start ? "start" : ""} ${cls}" style="--accent:${accent(c.m)}" ${attrs} title="${mname(c.m)}"><span class="face">${art(c.m)}</span><span class="big">${big}</span><span class="word">${word || esc(mascot(c.m).name.split(" ")[0])}</span></div>`;
}
const tkColor = (t) => (t.kind === "mascot" ? accent(t.m) : t.yes ? "#2f8a4e" : "#c8382a");
const tkLabel = (t) => (t.kind === "mascot" ? mname(t.m) : t.yes ? "YES" : "NO");
function ticketHTML(t, extra = "") {
  const isM = t.kind === "mascot", tiers = isM ? S.mascotTiers[t.tier] : S.sideTiers[t.tier];
  const row = (sd) => `<div class="row ${t.side ? (t.side === sd ? "on" : "off") : ""}"><span>${sd}</span>${isM ? tiers[sd].map((v, i) => `<b>${money(v)}</b><small>${ordinal(i)}</small>`).join(" ") : `<b>${money(tiers[sd][0])}</b><small>right</small> <b>${money(tiers[sd][1])}</b><small>wrong</small>`}</div>`;
  return `<div class="tk ${t.double ? "dbl" : ""}" style="--accent:${tkColor(t)}"><span class="s">${tkLabel(t)}</span>${isM ? `<i class="tf">${art(t.m)}</i>` : ""}<div class="body">${row("safe")}${row("risky")}${t.double ? `<div class="x2">×2 doubled</div>` : ""}${extra}</div></div>`;
}
function miniHTML(t) {
  const tiers = t.kind === "mascot" ? S.mascotTiers[t.tier][t.side] : S.sideTiers[t.tier][t.side];
  return `<span class="mini ${t.double ? "dbl" : ""}" style="--accent:${tkColor(t)}"><i></i><b>${tkLabel(t)}${t.double ? " ×2" : ""}</b><em class="${t.side}">${t.side}</em><small>${tiers.map(money).join(" / ")}</small></span>`;
}
const waitingIdx = () => (S.phase === "draft" ? S.draft.order[0] : S.phase === "submit" ? S.players.findIndex((p) => !p.submitted) : S.phase === "double" ? S.players.findIndex((p) => p.tickets.length && !p.tickets.some((t) => t.double)) : -1);
const canFlipTickets = () => ["draft", "double", "submit"].includes(S.phase) && !S.players[S.you]?.submitted;
const shake = (el) => { if (!el) return; el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); };
const replay = (el, cls, n) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; if (n) el.style.setProperty("--n", n); el.classList.add(cls); };
const tokEl = (k) => document.querySelector(`#toks .tok[data-r="${k}"]`);

// ---------- events → sounds, announcements, effects ----------
function placeOf(m) { return S.podium.filter((x) => x.how === "finish").findIndex((x) => x.m === m); }
function cardText(c) {
  if (c.k === "multi") return c.recover ? "Everybody back on their feet!" : c.n < 0 ? `Everybody steps back ${-c.n}!` : `Everybody surges ${c.n}!`;
  const n = mname(c.m);
  switch (c.k) {
    case "num": return c.n < 0 ? `${n} backpedals ${-c.n}` : `${n} dashes ${c.n}!`;
    case "star": return `${n} sprints for the next star!`;
    case "fall": return `${n} trips!`;
    case "turn": return `${n} spins around!`;
    case "swerve": return `${n} runs ${c.n} and swerves ${c.dir === "L" ? "left" : "right"}!`;
    case "recover": return `${n} dusts off and runs ${c.n}`;
  }
  return "";
}
function handleEvents(evs) {
  const items = [];
  const add = (p, title, m = null, sub = "") => items.push({ p, title, m, sub });
  for (const e of evs) {
    switch (e.t) {
      case "race": add(5, `Race ${e.n} of 3`, null, `Side bet: ${esc(S.sideBets[e.sideBet])}`); sfx.ticket(); break;
      case "drafted": add(2, `${pname(e.by)} took a ${e.ticket.side.toUpperCase()} ${tkLabel(e.ticket)} ticket`, e.ticket.kind === "mascot" ? e.ticket.m : null); sfx.ticket(); break;
      case "flipTicket": add(2, `${pname(e.by)} flipped a ${tkLabel(e.ticket)} ticket to ${e.ticket.side.toUpperCase()}`, e.ticket.kind === "mascot" ? e.ticket.m : null); sfx.flipTk(); break;
      case "doubled": add(2, `${pname(e.by)} doubled a ticket`); sfx.cash(); break;
      case "submitted": add(1, `${pname(e.by)} slipped a secret card into the deck`); sfx.card(); break;
      case "phase": add(4, e.phase === "double" ? "Final race: double one ticket!" : "Betting is closed!", null, e.phase === "double" ? "Wins and losses on it pay twice." : "Slip your secret cards into the race deck."); break;
      case "go": add(9, "And they're off!", null, `${e.size} cards in the race deck`); sfx.go(); break;
      case "flip": add(3, cardText(e.card), e.card.m); sfx.card(); break;
      case "fall": add(6, `${mname(e.m)} slips and falls!`, e.m, "One more fall and they're out."); sfx.slip(); break;
      case "turn": add(5, `${mname(e.m)} turns around!`, e.m, "Now running the wrong way."); sfx.turn(); break;
      case "swerve": add(4, `${mname(e.m)} swerves into lane ${e.lane + 1}`, e.m); sfx.swerve(); break;
      case "recover": add(4, `${mname(e.m)} is back up!`, e.m); sfx.recover(); break;
      case "collide": add(7, `CRASH! ${mname(e.m)} bowls over ${mname(e.hit)}`, e.hit); sfx.crash(); replay(tokEl(e.hit)?.querySelector(".hop"), "bump"); break;
      case "dq": add(10, e.why === "ko" ? `KNOCKED OUT! ${mname(e.m)} is done` : `OUT OF BOUNDS! ${mname(e.m)} is disqualified`, e.m); e.why === "ko" ? sfx.ko() : sfx.whistle(); break;
      case "finish": { const pl = placeOf(e.m); add(10, `${mname(e.m)} crosses the line${pl >= 0 ? ` in ${ordinal(pl)}` : ""}!`, e.m); sfx.finish(); break; }
      case "reshuffle": add(8, "Reshuffle! The track folds!", null, "Anyone left on the folded section is out of bounds."); sfx.fold(); break;
      case "noStar": add(3, `${mname(e.m)} has no star to run to`, e.m); break;
      case "skipCard": add(2, `${mname(e.m)}'s card, but they're out of the race`, e.m); break;
      case "payout": add(9, "The results are in!", e.places[0], `${mname(e.places[0])} wins race ${S.race}. Side bet: ${e.yes ? "YES" : "NO"}.`); sfx.cash(); break;
      case "over": add(9, "That's the meeting!", null, "Final results are posted."); break;
    }
  }
  if (items.length) announce(items);
}
let anT = 0;
function announce(items) {
  items.sort((a, b) => b.p - a.p);
  const h = items[0], rest = items.slice(1, 3).map((x) => x.title);
  const bgv = h.m != null ? mascot(h.m).bg : "#fff";
  $("#announce").innerHTML = `<div class="an ${h.p >= 8 ? "big" : ""}" style="--accent:${h.m != null ? accent(h.m) : "var(--red)"};--bg:${bgv}"><span class="af">${h.m != null ? art(h.m) : ""}</span><div><b>${h.title}</b>${h.sub ? `<small>${h.sub}</small>` : ""}${rest.map((r) => `<em>${r}</em>`).join("")}</div></div>`;
  clearTimeout(anT); const dur = S.phase === "race" ? FLIP_MS - 400 : 2400;
  anT = setTimeout(() => { const el = $("#announce .an"); if (!el) return; el.classList.add("out"); setTimeout(() => { if (el.isConnected && el.classList.contains("out")) el.remove(); }, 380); }, dur);
}

// ---------- state ----------
function onState(next) {
  const prevPhase = S?.phase;
  S = next; $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) { nudgeAt = Date.now(); if (S.nudge.to === S.you) { sfx.bell(); toast(`${pname(S.nudge.from)} nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}! It's your move.`); shake($("#game")); } }
  lastNudge = nid;
  if (S.phase !== "submit") picks = [];
  render();
  if (!first) handleEvents(evs);
  setMusic(["draft", "double", "submit"].includes(S.phase) ? "pensive" : S.phase === "race" ? "race" : null);
  const key = `${S.race}-${S.phase}`;
  if ((S.phase === "payout" || S.phase === "over") && shown !== key) {
    const html = S.phase === "over" ? overHTML() : payoutHTML(), isPay = S.phase === "payout", fresh = prevPhase === "race" && !first;
    shown = key; if (html) setTimeout(() => { openModal(html); if (isPay) sfx.podium(); }, fresh ? 2200 : 300);
  }
  first = false;
  clearTimeout(autoT);
  if (S.phase === "race" && S.isHost && auto) autoT = setTimeout(() => send({ type: "flip" }), FLIP_MS);
}
function render() {
  $("#mastTop").textContent = S.phase === "lobby" ? "Official program · gates open" : `Race ${S.race} of 3 · ${S.phase === "race" ? "they're off!" : S.phase === "draft" ? "betting window" : S.phase === "submit" ? "slip a card into the deck" : S.phase === "double" ? "pick a ticket to double" : S.phase === "payout" ? "payouts" : "final results"}`;
  $("#mastSide").textContent = S.sideBet != null && S.phase !== "lobby" ? `Side bet: ${S.sideBets[S.sideBet]}` : "";
  const w = waitingIdx(), nd = S.nudge, mine = nd && nd.from === S.you && Date.now() - nudgeAt < 2500;
  $("#nudge").innerHTML = w >= 0 && w !== S.you ? `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${mine && nd.count > 0 ? ` ×${nd.count}` : ""}</button>` : "";
  renderField(); renderTrack(); renderFlips(); renderPanel(); renderHand(); renderPlayers(); renderLog();
}
function renderField() {
  if (!S.mascots.length) { $("#field").innerHTML = `<h3>Today's field</h3><p>Four of twenty mascots are drawn at random when the game starts.</p>`; return; }
  $("#field").innerHTML = `<h3>Today's field</h3>` + [0, 1, 2, 3].map((k) => {
    const m = mascot(k), r = S.runners[k], pl = r?.done === "finish" ? placeOf(k) : -1;
    const st = !r ? "" : r.done === "dq" ? (r.why === "ko" ? "Knocked out" : "Out of bounds") : r.done === "finish" ? `Finished ${ordinal(pl) ?? ""}` : r.fallen ? "Fallen down" : r.face < 0 ? "Running backwards" : "";
    return `<div class="mc ${r?.done === "finish" ? "won" : ""}" style="--bg:${m.bg};--accent:${accent(k)}"><span class="art">${art(k)}</span><div><b>${esc(m.name)}</b><small>${esc(m.team)}</small>${st ? `<span class="st">${st}</span>` : ""}</div><span class="ln">${k + 1}</span></div>`;
  }).join("");
}
function buildTrackBg(oldBack) {
  let html = "", sp = 1;
  S.sections.forEach((n, i) => {
    const lo = sp; sp += n;
    const folded = S.back >= S.folds[i], fresh = folded && oldBack != null && oldBack < S.folds[i];
    let cells = "";
    for (let lane = 0; lane < 4; lane++) for (let c = 0; c < n; c++) cells += `<i class="sp l${lane} ${c === 0 ? "c0" : ""} ${S.stars.includes(lo + c) ? "star" : ""}"></i>`;
    html += `<div class="sec ${i === 1 ? "startsec" : ""} ${folded ? (fresh ? "fold-anim" : "folded") : ""}" style="flex:${n}"><div class="stub">folded</div><div class="flap"><div class="face front" style="grid-template-columns:repeat(${n},1fr)">${cells}</div><div class="face back"></div></div></div>`;
  });
  html += `<div class="fin" style="flex:.5" title="Finish line"></div><div class="sec post" style="flex:1" title="Past the finish"><div class="flap"><div class="face front" style="grid-template-columns:1fr">${[0, 1, 2, 3].map((l) => `<i class="sp l${l} star"></i>`).join("")}</div></div></div>`;
  $("#trackBg").innerHTML = html;
}
function renderTrack() {
  if (!S.mascots.length || !S.runners.length) { $("#trackBg").innerHTML = ""; $("#toks").innerHTML = ""; trackKey = tokKey = ""; return; }
  const key = `${S.race}:${S.back}`;
  if (key !== trackKey) { const [r0, b0] = trackKey.split(":"); buildTrackBg(!first && r0 === String(S.race) ? Number(b0) : null); trackKey = key; }
  const tk = `${S.race}:${S.mascots.join(",")}`;
  if (tk !== tokKey) { tokKey = tk; prevRunners = null; $("#toks").innerHTML = [0, 1, 2, 3].map((k) => `<div class="tok" data-r="${k}" style="--accent:${accent(k)}" title="${mname(k)}"><div class="hop"><div class="body">${art(k)}</div></div><i class="ring"></i><b class="medal"></b><i class="fx"></i></div>`).join(""); }
  let moved = 0;
  S.runners.forEach((r, k) => {
    const el = tokEl(k); if (!el) return;
    const prev = prevRunners?.[k], steps = prev ? Math.abs(r.pos - prev.pos) : 0, hop = el.querySelector(".hop");
    el.style.transitionDuration = `${(0.25 + steps * 0.24).toFixed(2)}s, .45s`;
    el.style.left = xPct(r.pos) + "%"; el.style.top = yPct(r.lane) + "%";
    el.querySelector(".body").style.transform = `scaleX(${r.face < 0 ? -1 : 1}) rotate(${r.fallen ? 90 : 0}deg)`;
    el.classList.toggle("won", r.done === "finish");
    const pl = r.done === "finish" ? placeOf(k) : -1; el.querySelector(".medal").textContent = pl >= 0 ? ordinal(pl) : "";
    if (prev && !first) {
      if (steps && !r.done) { replay(hop, "run", steps); moved = Math.max(moved, steps); }
      if (prev.face !== r.face && !r.done) replay(hop, "turnfx");
      if (!prev.fallen && r.fallen && !r.done) replay(hop, "slip");
      if (prev.lane !== r.lane && !r.done) replay(hop, "swerve");
      if (!prev.done && r.done === "finish") { replay(hop, "finishfx"); moved = Math.max(moved, steps); }
      if (!prev.done && r.done === "dq") { el.classList.add("dizzy"); replay(hop, r.why === "ko" ? "koed" : "oobed"); setTimeout(() => { el.classList.add("gone"); el.classList.remove("dizzy"); }, 1400); }
    } else el.classList.toggle("gone", r.done === "dq");
  });
  if (moved) sfx.steps(moved);
  prevRunners = S.runners.map((r) => ({ ...r }));
}
function renderFlips() {
  if (S.phase !== "race" && S.phase !== "payout") { $("#flips").innerHTML = ""; lastFlipKey = ""; return; }
  const last = S.flipped?.at(-1), fk = `${S.race}:${S.stats?.flips ?? 0}`, fresh = fk !== lastFlipKey; lastFlipKey = fk;
  $("#flips").innerHTML = `<div class="deck">${S.deckLeft}<small>cards left${S.burned ? ` · ${S.burned} burned` : ""}</small></div>${last ? cardHTML(last, fresh && !first ? "flipin" : "") : ""}${S.phase === "race" && S.isHost ? `<button class="btn" data-act="auto">${auto ? "Pause" : "Resume"}</button>${auto ? "" : `<button class="btn" data-act="flip">Flip one</button>`}` : ""}`;
}
function renderPanel() {
  const ph = S.phase, me = S.players[S.you];
  if (ph === "lobby" || ph === "over") { $("#panel").innerHTML = `<div class="box"><h2>${ph === "over" ? "That's the meeting!" : "Gates open"}</h2><p>${S.players.length} punter${S.players.length === 1 ? "" : "s"}: ${S.players.map((p) => esc(p.name)).join(", ")}. Everyone starts with $10.</p>${S.isHost ? `<button class="btn primary" data-act="start" ${S.players.length < 2 ? "disabled" : ""}>${ph === "over" ? "New meeting" : "Start the meeting"}</button>` : "<p>Waiting for the host…</p>"} <button class="btn" data-act="copy">Copy invite</button> ${ph === "over" ? `<button class="btn" data-act="results">Final results</button>` : ""}</div>`; return; }
  const betting = ph === "draft" || ph === "double" || ph === "submit", myTurn = ph === "draft" && S.draft.order[0] === S.you;
  const stack = (i) => {
    const st = S.stacks[i], top = st.tiers[0];
    if (top == null) return `<div class="tk empty" style="--accent:${st.kind === "mascot" ? accent(st.m) : st.yes ? "#2f8a4e" : "#c8382a"}"><span class="s">${st.kind === "mascot" ? mname(st.m) : st.yes ? "YES" : "NO"}</span><div class="body">All tickets taken</div></div>`;
    return ticketHTML({ kind: st.kind, m: st.m, yes: st.yes, tier: top }, `<div class="left">${st.tiers.length} left · ${["top", "middle", "bottom"][top]} ticket</div>${myTurn ? `<div class="acts"><button class="btn sm" data-draft="${i}" data-side="safe">Take safe</button><button class="btn sm primary" data-draft="${i}" data-side="risky">Take risky</button></div>` : ""}`);
  };
  const flipOk = canFlipTickets(), dblOk = ph === "double" && !me.tickets.some((t) => t.double);
  const mine = me?.tickets.length ? `<div class="mytk">${me.tickets.map((t, k) => ticketHTML(t, flipOk || dblOk ? `<div class="acts">${flipOk ? `<button class="btn sm" data-fliptk="${k}">Flip to ${t.side === "safe" ? "risky" : "safe"}</button>` : ""}${dblOk ? `<button class="btn sm gold" data-double="${k}">Double this</button>` : ""}</div>` : "")).join("")}</div>` : "";
  const msg = ph === "draft" ? (myTurn ? "Your pick: take the top ticket from any stack, safe or risky." : `${pname(S.draft.order[0])} is drafting (snake order).`) : ph === "double" ? (me.tickets.some((t) => t.double) ? "Waiting for the others to double a ticket." : "Final race! Double one ticket: wins and losses on it pay twice.") : ph === "submit" ? (me.submitted ? "Your card is in and your tickets are locked. Waiting for the others…" : "Choose a secret card from your hand to slip into the race deck. You can still flip tickets until you do.") : ph === "race" ? "And they're off! Cheer (or boo)." : "Payouts!";
  const popSbq = betting && sbqRace !== S.race; if (betting) sbqRace = S.race;
  $("#panel").innerHTML = `<div class="box"><h2>${ph === "race" ? "The race" : ph === "payout" ? "Payouts" : `Betting window · race ${S.race}`}</h2><p>${msg}</p>
    ${betting ? `<div class="mstacks">${[0, 1, 2, 3].map(stack).join("")}</div>
      <div class="siderow">${stack(4)}<div class="sbq ${popSbq ? "pop" : ""}"><small>Side bet · race ${S.race}</small><b>${esc(S.sideBets[S.sideBet])}</b><div class="arr"><em>◀ YES</em><em>NO ▶</em></div></div>${stack(5)}</div>` : ""}
    ${mine ? `<h3 class="subh">Your tickets</h3>${mine}` : ""}
    ${S.raceDeck && betting ? `<h3 class="subh">The race deck (face up until the start)</h3><div class="hand">${S.raceDeck.map((c) => cardHTML(c, "small")).join("")}</div>` : ""}</div>`;
}
function renderHand() {
  const me = S.players[S.you]; if (!me?.hand || S.phase === "lobby" || S.phase === "over") { $("#hand").innerHTML = ""; return; }
  const can = S.phase === "submit" && !me.submitted, need = S.players.length === 2 ? 2 : 1;
  $("#hand").innerHTML = `<h2>Your secret cards</h2>${me.hand.map((c) => `<button class="rcb" data-card="${c.id}" ${can ? "" : "disabled"}>${cardHTML(c, picks.includes(c.id) ? "sel" : "")}</button>`).join("")}${can ? `<button class="btn primary" data-act="submit" ${picks.length === need ? "" : "disabled"}>Slip ${need > 1 ? "them" : "it"} into the deck</button>` : ""}`;
}
function renderPlayers() {
  const w = waitingIdx();
  $("#players").innerHTML = S.players.map((p, i) => `<div class="pl ${i === w ? "turn" : ""}"><div class="top"><span>${esc(p.name)}${i === S.you ? " (you)" : ""} <small>${S.phase === "submit" ? (p.submitted ? "card in" : "choosing") : i === w ? "deciding…" : ""}</small></span><span class="cash">$${p.money}</span></div>${p.tickets.length ? `<div class="minis">${p.tickets.map(miniHTML).join("")}</div>` : ""}</div>`).join("");
}
function logLine(e) {
  const n = mname;
  switch (e.t) {
    case "race": return `<b>Race ${e.n}</b> — side bet: ${esc(S.sideBets[e.sideBet])}`;
    case "drafted": return `${pname(e.by)} took a ${e.ticket.side} ${tkLabel(e.ticket)} ticket.`;
    case "flipTicket": return `${pname(e.by)} flipped a ${tkLabel(e.ticket)} ticket to ${e.ticket.side}.`;
    case "doubled": return `${pname(e.by)} doubled a ticket.`;
    case "go": return "<b>3, 2, 1… GO!</b>";
    case "flip": return cardText(e.card);
    case "fall": return `${n(e.m)} falls down.`;
    case "turn": return `${n(e.m)} turns around.`;
    case "swerve": return `${n(e.m)} swerves to lane ${e.lane + 1}.`;
    case "collide": return `Collision! ${n(e.hit)} is knocked over.`;
    case "finish": return `<b>${n(e.m)} finishes!</b>`;
    case "dq": return `<b>${n(e.m)} DQ'd</b> (${e.why === "ko" ? "knocked out" : "out of bounds"}).`;
    case "reshuffle": return "Deck out — reshuffle and fold the track.";
    case "payout": return `Result: ${e.places.map((m) => n(m)).join(", ")}. Side bet: ${e.yes ? "YES" : "NO"}.`;
  }
  return "";
}
function renderLog() { for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; } const el = $("#log"); el.innerHTML = LOG.map(logLine).filter(Boolean).map((l) => `<li>${l}</li>`).join(""); el.scrollTop = el.scrollHeight; }
function payoutHTML() {
  const po = S.payouts; if (!po) return "";
  const layout = [3, 1, 0, 2], H = [150, 112, 84, 46], D = [1.6, 1.0, 0.55, 0.15];
  const conf = Array.from({ length: 26 }, (_, i) => `<i style="left:${4 + Math.random() * 92}%;background:${["#f2c230", "#c8382a", "#2f6b45", "#2d4f86", "#fff"][i % 5]};--d:${(2.1 + Math.random() * 0.6).toFixed(2)}s"></i>`).join("");
  return `<h2>Race ${S.race} results</h2><div class="podium"><div class="confetti">${conf}</div>${layout.map((i) => { const m = po.places[i], dq = S.runners[m]?.done === "dq"; return `<div class="pcol p${i} ${dq ? "dq" : ""}" style="--d:${D[i]}s"><span class="pm">${art(m)}</span><span class="nm">${mname(m)}${dq ? " (DQ)" : ""}</span><div class="blk" style="height:${H[i]}px"><b>${ordinal(i)}</b></div></div>`; }).join("")}</div>
    <p><b>Side bet:</b> ${esc(S.sideBets[S.sideBet])} — <b>${po.yes ? "YES" : "NO"}</b></p>
    <table class="pays">${po.pays.map((p) => `<tr><td>${pname(p.pi)}</td><td>${p.lines.map((l) => `${tkLabel(l.t)} (${l.t.side}${l.t.double ? ", ×2" : ""}): ${money(l.v)}`).join(" · ")}</td><td>${p.total >= 0 ? "+" : "−"}$${Math.abs(p.total)}</td></tr>`).join("")}</table>
    <div class="foot">${S.isHost ? `<button class="btn primary" data-act="next">${S.race >= 3 ? "Final results" : `On to race ${S.race + 1}`}</button>` : ""}<button class="btn" data-act="close">Close</button></div>`;
}
// Life outcomes (original text) by final bankroll.
const LIFE = [[0, "You leave with empty pockets and a strong opinion about mascots."], [5, "Enough for a lukewarm stadium pretzel. You eat it with dignity."], [10, "You end exactly where you started, which is its own kind of victory."], [15, "You buy a foam finger and wave it at strangers on the bus."], [20, "You frame your winning ticket. Guests are forced to admire it."], [30, "You treat the whole row to nachos and become a local legend."], [40, "You buy a tiny trophy for yourself. You earned it."], [55, "You start a newsletter about mascot racing. It has three loyal readers."], [70, "You buy a vintage mascot costume and wear it to brunch."], [90, "You are carried out of the stadium on the shoulders of a hot dog."], [120, "You have won so much that the mascots now bet on YOU."]];
const life = (v) => LIFE.filter(([m]) => v >= m).at(-1)[1];
function overHTML() {
  const rows = S.players.map((p, i) => [p, i]).sort((a, b) => b[0].money - a[0].money);
  return `<h2>Final results</h2><table class="pays">${rows.map(([p, i]) => `<tr><td><b>${pname(i)}</b></td><td>${esc(life(p.money))}</td><td>$${p.money}</td></tr>`).join("")}</table><div class="foot">${S.isHost ? `<button class="btn primary" data-act="start">New meeting</button>` : ""}<button class="btn" data-act="close">Close</button></div>`;
}
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 2600); setTimeout(() => t.remove(), 3100); }
document.addEventListener("click", (e) => {
  const d = e.target.closest("[data-draft]"); if (d) return send({ type: "draft", stack: Number(d.dataset.draft), side: d.dataset.side });
  const ft = e.target.closest("[data-fliptk]"); if (ft) return send({ type: "flipTicket", ticket: Number(ft.dataset.fliptk) });
  const db = e.target.closest("[data-double]"); if (db) return send({ type: "double", ticket: Number(db.dataset.double) });
  const cd = e.target.closest("[data-card]"); if (cd && !cd.disabled) { const id = cd.dataset.card, need = S.players.length === 2 ? 2 : 1; picks = picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id].slice(-need); renderHand(); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "submit") send({ type: "submit", cards: picks });
  else if (a === "auto") { auto = !auto; render(); clearTimeout(autoT); if (auto && S.phase === "race") send({ type: "flip" }); }
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "results") openModal(overHTML());
  else if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; }
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else if (a === "nudge") { send({ type: "nudge" }); nudgeAt = Date.now(); }
  else { send({ type: a }); if (a === "next" || a === "start") $("#modal").hidden = true; }
});
boot();
