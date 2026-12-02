// Egyptian Rat Screw — table client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const RN = { 1: "A", 11: "J", 12: "Q", 13: "K" }, SU = { S: "♠", H: "♥", D: "♦", C: "♣" };
const HAND = (c) => `<svg viewBox="0 0 24 24"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11h.5V3.5a1.5 1.5 0 0 1 3 0V11h.5V4.5a1.5 1.5 0 0 1 3 0V12h.5V7.5a1.5 1.5 0 0 1 3 0V15c0 4-3 7-7 7h-1c-3 0-4.5-1.5-6-3.5L4 14.5a1.5 1.5 0 0 1 2.3-1.9L8 14.5Z" fill="${c}" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg>`;

let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, skew = 0, G = null;
let LOG = [], landT = performance.now(), armed = false, lastPt = null, inZone = false, justFlipped = null, lastPv = -1;
let lastNudge = 0, nudgeCount = 0, nudgeT = 0, soundOn = localStorage.getItem("ers-sound") !== "off";
const CUR = new Map();
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "ers-seat-" + c;
const screen = (s) => { document.body.dataset.screen = s; };

async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state);
    else if (m.type === "cur") onCursor(m);
    else if (m.type === "error") toast(esc(m.message));
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4002) { localStorage.removeItem(seatKey(room)); return modal(`<h2>Removed</h2><p>The host removed you from this table.</p><div class="foot"><a class="btn primary" href="/">Home</a></div>`); }
    if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; screen("home");
  $("#nameInput").value = localStorage.getItem("ers-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  localStorage.setItem("ers-name", name);
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
};

// ---------- sound ----------
let actx = null;
function tone(f, at = 0, dur = 0.15, type = "sine", g = 0.1, f2 = 0) {
  if (!soundOn) return;
  try {
    actx ??= new AudioContext();
    const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur);
  } catch {}
}
function noise(dur = 0.08, g = 0.25) {
  if (!soundOn) return;
  try {
    actx ??= new AudioContext();
    const b = actx.createBuffer(1, actx.sampleRate * dur, actx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const s = actx.createBufferSource(), v = actx.createGain(); v.gain.value = g; s.buffer = b; s.connect(v).connect(actx.destination); s.start();
  } catch {}
}
const sfx = {
  flip: () => { noise(0.05, 0.12); tone(520, 0, 0.05, "triangle", 0.03); },
  slap: () => { noise(0.12, 0.5); tone(140, 0, 0.12, "square", 0.06, 60); },
  good: () => { tone(660, 0, 0.1, "triangle"); tone(990, 0.07, 0.18, "triangle"); },
  bad: () => { tone(220, 0, 0.18, "square", 0.06); tone(150, 0.14, 0.3, "sawtooth", 0.05); },
  take: () => [0, 0.05, 0.1, 0.15].forEach((t) => noise(0.04, 0.08 + t)),
  out: () => [523, 440, 349].forEach((f, i) => tone(f, i * 0.12, 0.25, "triangle", 0.06)),
  elim: () => { noise(0.4, 0.3); [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.15, 0.35, "sawtooth", 0.05)); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.45, "triangle", 0.08)),
  bell: () => { tone(1318, 0, 1.2, "sine", 0.12); tone(1760, 0, 0.9, "sine", 0.06); tone(2637, 0, 0.5, "sine", 0.03); },
};
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("ers-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); };

// ---------- helpers ----------
const now = () => Date.now() - skew;
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const P = (i) => `<b style="color:${S.players[i]?.color}">${pname(i)}</b>`;
const ruleName = (k) => (k === "challenge" ? "Challenge" : S.rules[k]?.[0] ?? k);
const secs = (ms) => (ms / 1000).toFixed(3);
const hold = (kind) => (S.hold?.kind === kind ? S.hold : null);
const awayLeft = (until) => Math.max(0, Math.ceil((until - now()) / 1000));
function cardHTML(c, cls = "", style = "") {
  if (!c) return `<div class="card back ${cls}" style="${style}"></div>`;
  if (c.r === 0) return `<div class="card joker ${cls}" style="${style}"><span class="ci tl">J<br>O<br>K<br>E<br>R</span><span class="cc">★</span><span class="ci br">J<br>O<br>K<br>E<br>R</span></div>`;
  const red = c.s === "H" || c.s === "D", r = RN[c.r] || c.r, face = c.r >= 11;
  return `<div class="card ${red ? "red" : ""} ${cls}" style="${style}"><span class="ci tl">${r}<i>${SU[c.s]}</i></span><span class="cc ${face ? "face" : ""}">${face ? `<span>${r}<small>${SU[c.s]}</small></span>` : SU[c.s]}</span><span class="ci br">${r}<i>${SU[c.s]}</i></span></div>`;
}
const tilt = (c) => (((c.id * 37) % 9) - 4) * 1.4;

// ---------- geometry: you sit at the bottom, everyone else around the circle ----------
function geom() {
  const el = $("#tbl"), W = el.clientWidth, H = el.clientHeight, cx = W / 2, cy = H / 2;
  const far = !!S.settings.farAway, sc = far ? 0.5 : 1, n = Math.max(2, S.players.length);
  const R = Math.min(W, H) / 2 - 16;
  const dw = Math.max(34, Math.min(84, R * 0.17, ((2 * Math.PI * R * 0.8) / n) * 0.45)) * sc, dh = dw * 1.4;
  const pw = Math.max(34, Math.min(84, R * 0.17)) * 1.6 * sc, ph = pw * 1.4;
  const rs = R - dh / 2 - 30;
  const rot = (S.you / n) * 2 * Math.PI;
  const angOf = (i) => Math.PI / 2 + (((i - S.you + n) % n) / n) * 2 * Math.PI;
  const dist = (a) => {
    if (!far) return rs;
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), mx = W / 2 - Math.max(dw / 2 + 26, 54), my = H / 2 - dh / 2 - 40;
    return Math.min(c > 1e-6 ? mx / c : 1e9, s > 1e-6 ? my / s : 1e9);
  };
  const seat = (i) => { const a = angOf(i), d = dist(a); return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d }; };
  return { W, H, cx, cy, R, dw, dh, pw, ph, far, n, rot, dist, seat, bw: dw + 46, bh: dh + 66 };
}
const inRect = (pt, r) => pt && pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
const myBox = () => { const s = G.seat(S.you); return { x: s.x - G.bw / 2, y: s.y - G.bh / 2 + 10, w: G.bw, h: G.bh }; };

// ---------- events ----------
function logLine(e) {
  switch (e.t) {
    case "join": return [`${P(e.p)} joined the table`, e.p];
    case "start": return [`▶ Round ${e.round} · ${e.cards} cards dealt`, null, "big"];
    case "slap": return [`${P(e.p)} slapped first · ${esc(ruleName(e.rule))} · ${secs(e.rt)}s`, e.p, "big"];
    case "slapLate": return [`${P(e.p)} slapped too · ${secs(e.rt)}s`, e.p];
    case "burn": return [`${P(e.p)} slapped wrong and burned ${e.n} card${e.n === 1 ? "" : "s"}`, e.p, "bad"];
    case "miss": return [`${P(e.p)} missed a slap-in · ${e.left} chance${e.left === 1 ? "" : "s"} left`, e.p, "bad"];
    case "take": return [`${P(e.p)} took the pile (${e.n} cards${e.how === "challenge" ? ", challenge" : ""})`, e.p];
    case "challengeWon": return [`${P(e.p)} won the face-card challenge`, e.p];
    case "out": return [`${P(e.p)} is out of cards · ${e.left} slap-in chance${e.left === 1 ? "" : "s"}`, e.p, "bad"];
    case "elim": return [`${P(e.p)} is eliminated`, e.p, "bad big"];
    case "back": return [`${P(e.p)} slapped back in!`, e.p, "big"];
    case "over": return [`🏆 ${P(e.p)} ${e.p === S.you ? "win" : "wins"} round ${S.round}!`, e.p, "big"];
    case "voteStart": return [`${P(e.p)} called a vote to end the round as a draw`, e.p, "big"];
    case "voteFailed": return ["The draw vote failed. Play on.", null];
    case "draw": return ["The table voted to end the round as a draw.", null, "big"];
    case "left": return [`${P(e.p)} disconnected`, e.p, "bad"];
    case "returned": return [`${P(e.p)} reconnected`, e.p];
    case "gone": return [`${P(e.p)} didn't return · ${e.n} cards dealt to ${e.to.map(P).join(", ")}`, e.p, "bad big"];
  }
  return null;
}
function onState(next) {
  const prevPhase = S?.phase;
  S = next; skew = Date.now() - S.now;
  $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  for (const e of evs) { const l = logLine(e); if (l) LOG.push(l); }
  if (LOG.length > 120) LOG.splice(0, LOG.length - 120);
  if (S.pv !== lastPv) {
    lastPv = S.pv; landT = performance.now();
    const me = S.players[S.you];
    armed = !!(me?.out && !me.elim && G && inRect(lastPt, myBox()));
  }
  if (!first) for (const e of evs) if (e.t === "flip") justFlipped = e.card.id;
  render();
  justFlipped = null;
  if (!first) for (const e of evs) effect(e);
  if (!first && S.nudge && S.nudge.id > lastNudge && S.nudge.to === S.you) {
    sfx.bell(); document.body.classList.remove("shake"); void document.body.offsetWidth; document.body.classList.add("shake");
    toast(`🔔 ${esc(S.players[S.nudge.from]?.name ?? "Someone")} nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}. Your turn!`);
  }
  lastNudge = S.nudge?.id ?? 0;
  if (S.phase === "over" && prevPhase === "play") setTimeout(showResult, 1100);
  if (S.phase !== "over" && !$("#modal").hidden && $("#modalCard").dataset.kind === "result") $("#modal").hidden = true;
  first = false;
}

// ---------- effects ----------
const pileC = () => ({ x: G.cx, y: G.cy });
function fly(html, w, from, to, o = {}) {
  const { dur = 320, delay = 0, s0 = 1, s1 = 1, r0 = 0, r1 = 0, fade = false } = o, h = w * 1.4;
  const el = document.createElement("div");
  el.className = "fly"; el.innerHTML = html;
  el.style.cssText = `--w:${w}px;width:${w}px;height:${h}px`;
  const T = (p, s, r) => `translate(${p.x - w / 2}px,${p.y - h / 2}px) rotate(${r}deg) scale(${s})`;
  el.style.transform = T(from, s0, r0);
  $("#fx").append(el);
  el.animate([{ transform: T(from, s0, r0), opacity: 1 }, { transform: T(to, s1, r1), opacity: fade ? 0 : 1 }], { duration: dur, delay, easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" });
  setTimeout(() => el.remove(), dur + delay + 50); // a hidden tab never fires onfinish
}
function fxEl(cls, html, pt, style = "", life = 2000) {
  const el = document.createElement("div");
  el.className = cls; el.innerHTML = html; el.style.cssText = `left:${pt.x}px;top:${pt.y}px;${style}`;
  $("#fx").append(el); setTimeout(() => el.remove(), life);
  return el;
}
const stamp = (kind, text, pt) => fxEl(`stamp ${kind}`, text, pt, "", 1950);
function shakePile() { const b = $("#pileBox"); if (b) { b.classList.remove("pileshake"); void b.offsetWidth; b.classList.add("pileshake"); } }
function shards(pt, color) {
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, d = 50 + Math.random() * 70;
    const el = fxEl("shard", "", pt, `background:${i % 3 ? color : "#fff"}`, 1000);
    el.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(${Math.random() * 540}deg) scale(.4)`, opacity: 0 }], { duration: 900, easing: "cubic-bezier(.1,.8,.3,1)", fill: "forwards" });
  }
}
function confetti() {
  const cols = ["#e2b13c", "#1a3166", "#c8323a", "#2f9e5b", "#fff"];
  for (let i = 0; i < 90; i++) {
    const el = document.createElement("div");
    el.className = "confetti";
    el.style.cssText = `left:${Math.random() * 100}vw;background:${cols[i % cols.length]};animation-duration:${1.8 + Math.random() * 1.8}s;animation-delay:${Math.random() * 0.6}s`;
    document.body.append(el); setTimeout(() => el.remove(), 4400);
  }
}
function effect(e) {
  if (!G) return;
  const sp = (i) => G.seat(i), col = (i) => S.players[i]?.color ?? "#333";
  const jitter = () => ({ x: G.cx + (Math.random() - 0.5) * G.pw * 0.6, y: G.cy + (Math.random() - 0.5) * G.ph * 0.4 });
  switch (e.t) {
    case "flip": sfx.flip(); fly(cardHTML(e.card), G.pw, sp(e.p), pileC(), { dur: 170, s0: G.dw / G.pw, r0: 0, r1: tilt(e.card) }); break;
    case "reveal": tone(523, 0, 0.12, "triangle", 0.07); tone(784, 0.1, 0.25, "triangle", 0.07); break;
    case "gone": {
      sfx.out();
      e.to.forEach((q, k) => { for (let j = 0; j < 3; j++) fly(cardHTML(null), G.dw, sp(e.p), sp(q), { dur: 520, delay: k * 120 + j * 60 }); });
      stamp("elim", "LEFT THE TABLE", sp(e.p));
      break;
    }
    case "left": toast(`${esc(S.players[e.p]?.name ?? "Someone")} disconnected · ${S.timing.away / 1000}s to rejoin`); break;
    case "voteStart": tone(660, 0, 0.15, "triangle", 0.06); tone(660, 0.2, 0.15, "triangle", 0.06); break;
    case "voteFailed": toast("The draw vote failed. Play on."); break;
    case "draw": toast("Round ended as a draw. Back to the lobby."); break;
    case "returned": toast(`${esc(S.players[e.p]?.name ?? "Someone")} is back`); break;
    case "burn": {
      sfx.bad();
      for (let k = 0; k < e.n; k++) fly(cardHTML(null), G.dw, sp(e.p), { x: G.cx - G.pw * 0.7, y: G.cy + G.ph * 0.25 }, { dur: 420, delay: k * 90, s1: 0.8, r1: -20, fade: true });
      stamp("burn", `BURN ${e.n}`, { x: sp(e.p).x, y: sp(e.p).y - G.dh * 0.6 });
      if (e.p === S.you) { const t = $("#tbl"); t.classList.remove("shake"); void t.offsetWidth; t.classList.add("shake"); }
      break;
    }
    case "slap": case "slapLate": case "miss": {
      const pt = jitter();
      sfx.slap(); shakePile();
      fxEl(`slaphand ${e.t === "slap" ? "" : "late"}`, HAND(col(e.p)), pt, "", e.t === "slap" ? 5200 : 1600);
      if (e.t === "slap") {
        fxEl("tlabel", `${pname(e.p)} ${secs(e.rt)}s`, pt, `--c:${col(e.p)}`, 1400);
      } else if (e.t === "slapLate") {
        const lead = hold("window")?.entries?.[0]?.rt ?? e.rt;
        fxEl("tlabel", `${pname(e.p)} +${secs(Math.max(0, e.rt - lead))}`, pt, `--c:${col(e.p)}`, 1400);
      } else {
        sfx.bad(); stamp("burn", `MISS · ${e.left} LEFT`, { x: sp(e.p).x, y: sp(e.p).y - G.dh * 0.6 });
      }
      break;
    }
    case "take": {
      sfx.take();
      const n = Math.min(10, Math.max(1, e.n));
      for (let k = 0; k < n; k++) fly(cardHTML(null), G.pw, { x: G.cx + (Math.random() - 0.5) * 16, y: G.cy + (Math.random() - 0.5) * 16 }, sp(e.p), { dur: 480, delay: k * 45, s1: G.dw / G.pw, r0: (Math.random() - 0.5) * 30 });
      if (e.p === S.you) sfx.good();
      break;
    }
    case "out": sfx.out(); stamp("out", "OUT OF CARDS", sp(e.p)); break;
    case "elim": sfx.elim(); shards(sp(e.p), col(e.p)); stamp("elim", "ELIMINATED", sp(e.p)); break;
    case "back": sfx.good(); stamp("back", "BACK IN!", sp(e.p)); break;
    case "challengeWon": tone(440, 0, 0.1, "triangle", 0.05); tone(660, 0.1, 0.16, "triangle", 0.05); break;
    case "over": sfx.win(); confetti(); stamp("back", `${pname(e.p).toUpperCase()} ${e.p === S.you ? "WIN" : "WINS"}!`, pileC()); break;
    case "start":
      toast(`Round ${e.round} · ${e.cards} cards dealt`);
      S.players.forEach((_, i) => { for (let k = 0; k < 3; k++) fly(cardHTML(null), G.dw, pileC(), sp(i), { dur: 380, delay: i * 50 + k * 110 }); });
      break;
    case "join": if (e.p !== S.you) toast(`${esc(S.players[e.p]?.name ?? "Someone")} joined`); break;
  }
}
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3000); setTimeout(() => t.remove(), 3500); }
function modal(html, kind = "") { $("#modalCard").innerHTML = html; $("#modalCard").dataset.kind = kind; $("#modal").hidden = false; }

// ---------- render ----------
function render() {
  screen(S.phase === "lobby" ? "lobby" : "game");
  $("#roomTag").textContent = `Room ${S.code}`;
  $("#roundTag").textContent = S.round ? `Round ${S.round}` : "Lobby";
  $("#rulePills").innerHTML = Object.keys(S.rules).filter((k) => S.settings.rules[k]).map((k) => `<span title="${esc(S.rules[k][1])}">${esc(S.rules[k][0])}</span>`).join("");
  $("#stopBtn").hidden = !(S.phase === "play" && !S.vote);
  const nudgeable = S.phase === "play" && !S.hold && S.turn >= 0 && S.turn !== S.you;
  $("#nudgeBtn").hidden = !nudgeable;
  G = geom();
  renderBoard(); renderLeader(); renderLog();
}
function renderBoard() {
  const g = G, me = S.players[S.you], play = S.phase === "play";
  const felt = `<div class="felt" style="left:${g.cx - g.R}px;top:${g.cy - g.R}px;width:${g.R * 2}px;height:${g.R * 2}px"></div>`;
  let h = felt;
  // Seats
  S.players.forEach((p, i) => {
    const { x, y } = g.seat(i), mine = i === S.you, turn = play && S.turn === i && !S.hold;
    const away = play && p.awayAt != null && p.count ? `<span class="away" data-until="${p.awayAt + S.timing.away}">Disconnected · ${awayLeft(p.awayAt + S.timing.away)}s</span>` : "";
    if (mine && play && p.out && !p.elim) h += `<div class="seatbox ${inRect(lastPt, myBox()) ? "armed" : ""}" id="mybox" style="left:${x}px;top:${y + 10}px;width:${g.bw}px;height:${g.bh}px"></div>`;
    const layers = p.count ? Math.min(5, Math.ceil(p.count / 6)) : 0;
    const deck = Array.from({ length: layers }, (_, k) => cardHTML(null, "", `left:${(layers - 1 - k) * 1.3}px;top:${(layers - 1 - k) * 1.3}px`)).join("");
    const can = mine && turn;
    const pips = play ? `<span class="pips" title="Slap-in chances">${Array.from({ length: S.settings.chances }, (_, k) => `<i class="${k < p.chances ? "" : "gone"}"></i>`).join("")}</span>` : "";
    const hint = mine && turn ? `<span class="hint go">Your turn · click your deck</span>`
      : mine && play && p.out && !p.elim ? `<span class="hint">Rest your cursor in your box to slap in</span>`
      : mine && p.elim && play ? `<span class="hint">Eliminated · spectating</span>` : "";
    h += `<div class="seat ${mine ? "me" : ""} ${turn ? "turn" : ""} ${p.out ? "out" : ""} ${p.elim && play ? "elim" : ""}" style="left:${x}px;top:${y + 10}px;--c:${p.color};--w:${g.dw}px">
      <div class="deck ${p.count ? "" : "none"} ${can ? "can" : ""}" ${can ? 'data-act="flip"' : ""}>${deck}</div>
      <span class="tag">${p.online ? "" : '<span class="off" title="Offline"></span>'}<span class="nm">${p.host ? "♛ " : ""}${mine ? "You" : esc(p.name)}</span>${play || S.phase === "over" ? `<span class="cnt">${p.count}</span>` : ""}</span>${pips}${hint}${away}</div>`;
  });
  // Pile: one squared-up stack; only the top card shows.
  const top = S.pile.top;
  let pile = "";
  if (!top) pile = `<div class="pile-empty" style="left:${g.cx - g.pw / 2}px;top:${g.cy - g.ph / 2}px;width:${g.pw}px;height:${g.ph}px"></div>`;
  else {
    const layers = Math.min(4, Math.ceil(S.pile.count / 8));
    for (let k = layers; k >= 1; k--) pile += `<div class="card under" style="--w:${g.pw}px;left:${g.cx - g.pw / 2 + k * 1.2}px;top:${g.cy - g.ph / 2 + k * 1.6}px"></div>`;
    pile += cardHTML(top, `pilecard ${top.id === justFlipped ? "arrive" : ""}`, `--w:${g.pw}px;left:${g.cx - g.pw / 2}px;top:${g.cy - g.ph / 2}px;transform:rotate(${tilt(top)}deg)`);
  }
  h += `<div id="pileBox" class="pilebox" style="left:0;top:0">${pile}</div>`;
  const hit = { x: g.cx - g.pw / 2 - 10, y: g.cy - g.ph / 2 - 14, w: g.pw + 20, h: g.ph + 28 };
  // No-hover zone: a square 130% the size of the old card-hugging zone, so side seats are as far from it as top and bottom.
  const side = 1.3 * (hit.h + g.pw * 0.7);
  g.zone = { x: g.cx - side / 2, y: g.cy - side / 2, w: side, h: side };
  if (play) {
    h += `<div class="pilehit" data-act="slap" style="left:${hit.x}px;top:${hit.y}px;width:${hit.w}px;height:${hit.h}px"></div>`;
    if (S.settings.noHover) h += `<div class="nohover" style="left:${g.zone.x}px;top:${g.zone.y}px;width:${side}px;height:${side}px"><b>NO HOVER</b></div>`;
  }
  const above = (S.settings.noHover ? g.zone.y : g.cy - g.ph / 2) - 16;
  const win = hold("window"), rev = hold("reveal");
  if (play && win) {
    const T = S.timing.window, left = Math.max(0, win.until - now()), r = Math.max(g.pw, g.ph) * 0.72, len = 2 * Math.PI * r;
    h += `<div class="ring" style="left:${g.cx - r}px;top:${g.cy - r}px;width:${r * 2}px;height:${r * 2}px"><svg viewBox="0 0 ${r * 2} ${r * 2}"><circle cx="${r}" cy="${r}" r="${r - 4}" style="stroke-dasharray:${len};--len:${len};animation-duration:${T}ms;animation-delay:-${T - left}ms"/></svg></div>`;
    h += `<div class="live" style="left:${g.cx}px;top:${above}px;transform:translate(-50%,-100%)"><h5>${(left / 1000).toFixed(1)}s</h5>${lbRows(win.entries)}</div>`;
  }
  if (play && rev) h += revealHTML(rev);
  if (play && S.vote) h += voteHTML(S.vote);
  if (S.phase === "over") {
    h += `<div class="badge win" style="left:${g.cx}px;top:${g.cy - g.ph / 2 - 16}px">🏆 ${P(S.winner)} ${S.winner === S.you ? "win" : "wins"} the round</div>`;
    h += `<div class="badge" style="left:${g.cx}px;top:${g.cy + g.ph / 2 + 50}px">${S.isHost ? `<button class="btn sm primary" data-act="start">Play again</button> <button class="btn sm" data-act="lobby">Change settings</button>` : "Waiting for the host…"}</div>`;
  }
  if (S.phase === "lobby") h += lobbyHTML();
  $("#board").innerHTML = h;
}
function lobbyHTML() {
  const st = S.settings, host = S.isHost, dis = host ? "" : "disabled";
  const sw = (key, on, title, sub, kind = "opt") => `<div class="optrow"><span><b>${title}</b><small>${sub}</small></span><button class="switch ${on ? "on" : ""}" data-${kind}="${key}" ${dis} aria-label="${title}"></button></div>`;
  const seg = (name, vals, cur) => `<span class="seg">${vals.map((v) => `<button data-${name}="${v}" class="${v === cur ? "on" : ""}" ${dis}>${v}</button>`).join("")}</span>`;
  return `<div class="lobby"><div class="lobbycard">
    <h2>${S.round ? `Round ${S.round + 1} setup` : "Table setup"}</h2>
    <p class="sub">${host ? "You're the host. Pick the rules for this round, then start." : "The host is choosing this round's rules."} 2–12 players.</p>
    <div class="plist">${S.players.map((p, i) => `<span style="--c:${p.color}"><i></i>${p.host ? "♛ " : ""}${esc(p.name)}${i === S.you ? " (you)" : ""}${host && i !== S.you ? `<button data-kick="${i}" title="Remove">×</button>` : ""}</span>`).join("")}</div>
    <div class="lgrid">
      <div><h4>Slappable patterns</h4><div class="rules">${Object.entries(S.rules).map(([k, [n, d]]) => `<button class="rulechip ${st.rules[k] ? "on" : ""}" data-rule="${k}" ${dis}><b>${esc(n)}</b><small>${esc(d)}</small></button>`).join("")}</div></div>
      <div><h4>Table</h4><div class="opts">
        ${sw("twoDecks", st.twoDecks, "Two decks", "Shuffle two full decks together.")}
        ${sw("noHover", st.noHover, "No hover", "A red box surrounds the pile. Entering it counts as a slap.")}
        ${sw("farAway", st.farAway, "Far Away", "Cards are 50% smaller and decks sit as far from the pile as possible.")}
        <div class="optrow"><span><b>Slap-in chances</b><small>Tries to slap back in once you're out. Wrong slaps cost one.</small></span>${seg("chances", [1, 2, 3, 4, 5], st.chances)}</div>
        <div class="optrow"><span><b>Burn on a wrong slap</b><small>Cards that go under the pile.</small></span>${seg("burn", [1, 2, 3], st.burn)}</div>
      </div></div>
    </div>
    <div class="lfoot">
      <span class="invite"><input readonly value="${location.origin}/?room=${S.code}" aria-label="Invite link"><button class="btn sm" data-act="copy">Copy invite</button></span>
      ${host ? `<button class="btn primary" data-act="start" ${S.players.length < 2 ? "disabled" : ""}>${S.players.length < 2 ? "Waiting for players…" : "Deal the cards"}</button>` : `<span class="wait">Waiting for the host…</span>`}
    </div></div></div>`;
}
function voteHTML(v) {
  const mine = v.yes.includes(S.you) ? "yes" : v.no.includes(S.you) ? "no" : null;
  return `<div class="votebar"><div class="rbanner" style="--c:var(--lapis)"><b>End as a draw?</b>
    <span>${pname(v.by)} called a vote · ${v.yes.length} of ${v.need} yes needed · <i data-vuntil="${v.until}">${awayLeft(v.until)}s</i></span>
    <div class="vbtns">${mine ? `<em>You voted ${mine === "yes" ? "to end it" : "to keep playing"}</em>` : `<button class="btn sm gold" data-vote="yes">Yes, end it</button><button class="btn sm" data-vote="no">Keep playing</button>`}</div></div></div>`;
}
const FACE_NAME = { 11: "Jack", 12: "Queen", 13: "King", 1: "Ace" };
function revealTitle(h) {
  const who = pname(h.winner), you = h.winner === S.you, takes = `${who} ${you ? "take" : "takes"} ${h.count} card${h.count === 1 ? "" : "s"}`;
  if (h.rule) return `<b>${esc(ruleName(h.rule))}!</b><span>${takes} · ${secs(h.entries[0].rt)}s</span>`;
  if (h.face) return `<b>${you ? "Your" : `${who}'s`} ${FACE_NAME[h.face]} wins it!</b><span>${takes}</span>`;
  return `<b>Last card standing</b><span>${takes}</span>`;
}
function revealHTML(h) {
  const g = G, cards = h.cards, k = cards.length, avail = Math.min(g.W * 0.86, 720);
  const cw = Math.max(34, Math.min(g.pw * 1.05, avail / (1 + 0.45 * (k - 1)))), step = cw * 0.45;
  const ms = h.ms ?? S.timing.reveal, elapsed = ms - Math.max(0, h.until - now());
  return `<div class="reveal" style="left:${g.cx}px;top:${g.cy}px;animation-duration:${ms}ms;animation-delay:-${elapsed}ms">
    <div class="rbanner" style="--c:${S.players[h.winner]?.color}">${revealTitle(h)}</div>
    <div class="rstack" style="width:${cw + step * (k - 1)}px;height:${cw * 1.4}px">${cards.map((c, j) => cardHTML(c, "", `--w:${cw}px;left:${j * step}px;top:0`)).join("")}</div>
  </div>`;
}
function lbRows(entries) {
  if (!entries?.length) return "";
  const lead = entries[0].rt;
  return entries.map((e, k) => `<div class="lbrow ${k ? "" : "win"}" style="--c:${S.players[e.p]?.color}"><span class="dot"></span><span>${k + 1}. ${pname(e.p)}</span><span class="t">${k ? `+${secs(e.rt - lead)}` : `${secs(e.rt)}s`}</span></div>`).join("");
}
function renderLeader() {
  const sets = [];
  const win = hold("window");
  if (win) sets.push(`<div class="lbset live"><h4><span>● Live · ${esc(ruleName(win.rule))}</span><span>reaction</span></h4>${lbRows(win.entries)}</div>`);
  for (const sl of S.slaps.slice().reverse()) sets.push(`<div class="lbset"><h4><span>#${sl.id} · ${esc(ruleName(sl.rule))}</span><span>${pname(sl.entries[0].p)} won</span></h4>${lbRows(sl.entries)}</div>`);
  $("#leader").innerHTML = sets.join("") || `<p class="lbempty">Every correct slap shows here. The fastest time wins the pile and everyone else sees how far behind they were, to the thousandth.</p>`;
}
function renderLog() {
  const el = $("#log"), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
  el.innerHTML = LOG.map(([h, by, cls]) => `<li class="${cls || ""}" style="--c:${by != null ? S.players[by]?.color : "var(--ink)"}"><i></i><span>${h}</span></li>`).join("");
  if (atEnd || first) el.scrollTop = el.scrollHeight;
}
function showResult() {
  if (S.phase !== "over") return;
  const rows = S.players.map((p, i) => [p, i]).sort((a, b) => b[0].wins - a[0].wins);
  modal(`<img src="/rat.svg" alt="" style="width:70px"><h2>${S.winner === S.you ? "You win!" : `${esc(S.players[S.winner].name)} wins!`}</h2><p>Round ${S.round} · every card is in one hand.</p>
    <ul class="res">${rows.map(([p, i]) => `<li class="${i === S.winner ? "win" : ""}"><span style="color:${p.color}">● ${esc(p.name)}</span><span>${p.wins} round win${p.wins === 1 ? "" : "s"}</span></li>`).join("")}</ul>
    <div class="foot">${S.isHost ? `<button class="btn primary" data-act="start">Play again</button><button class="btn" data-act="lobby">Change settings</button>` : ""}<button class="btn" data-act="close">Close</button></div>`, "result");
}

// ---------- cursors: shared as (angle, distance relative to the seat ring) so they line up for every viewer ----------
let curSent = 0, curPending = null;
function sendCursor(pt) {
  if (!G || !S || S.you < 0) return;
  let msg;
  if (!pt) msg = { type: "cur", a: null, k: null };
  else {
    const dx = pt.x - G.cx, dy = pt.y - G.cy, av = Math.atan2(dy, dx), a = av + G.rot;
    msg = { type: "cur", a: Math.atan2(Math.sin(a), Math.cos(a)), k: Math.hypot(dx, dy) / G.dist(av) };
  }
  const t = performance.now();
  clearTimeout(curPending);
  if (t - curSent >= 40) { curSent = t; send(msg); } else curPending = setTimeout(() => { curSent = performance.now(); send(msg); }, 40 - (t - curSent));
}
function onCursor(m) {
  if (!S || !G || m.p === S.you || !S.players[m.p]) return;
  let el = CUR.get(m.p);
  if (!el) { el = document.createElement("div"); el.className = "cur"; $("#cursors").append(el); CUR.set(m.p, el); }
  const p = S.players[m.p];
  if (el.dataset.c !== p.color || el.dataset.n !== p.name) { el.dataset.c = p.color; el.dataset.n = p.name; el.style.setProperty("--c", p.color); el.innerHTML = `${HAND(p.color)}<b>${esc(p.name)}</b>`; }
  if (m.a == null) { el.hidden = true; return; }
  const av = m.a - G.rot, r = m.k * G.dist(av);
  const x = Math.max(0, Math.min(G.W - 20, G.cx + Math.cos(av) * r)), y = Math.max(0, Math.min(G.H - 20, G.cy + Math.sin(av) * r));
  el.hidden = false;
  el.style.transform = `translate(${x - 10}px,${y - 4}px)`;
}

// ---------- input ----------
function slap() {
  if (!S || S.phase !== "play") return;
  const me = S.players[S.you];
  if (me.elim) return toast("You're eliminated. Enjoy the show!");
  send({ type: "slap", pv: S.pv, rt: Math.round(performance.now() - landT), fromBox: armed });
}
const tblEl = $("#tbl");
tblEl.addEventListener("mousemove", (e) => {
  const r = tblEl.getBoundingClientRect();
  lastPt = { x: e.clientX - r.left, y: e.clientY - r.top };
  sendCursor(lastPt);
  if (!S || !G || S.phase !== "play") return;
  const box = $("#mybox"), me = S.players[S.you];
  if (box) box.classList.toggle("armed", !!(me.out && !me.elim && inRect(lastPt, myBox())));
  if (S.settings.noHover && G.zone) {
    const z = inRect(lastPt, G.zone);
    if (z && !inZone) slap();
    inZone = z;
  }
});
tblEl.addEventListener("mouseleave", () => { lastPt = null; inZone = false; sendCursor(null); });
tblEl.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || !S || S.phase !== "play") return;
  if (e.target.closest('[data-act="slap"]')) { e.preventDefault(); if (!S.settings.noHover) slap(); }
  else if (e.target.closest('[data-act="flip"]')) { e.preventDefault(); send({ type: "flip" }); }
});
window.addEventListener("resize", () => { if (S) render(); });
setInterval(() => {
  if (S?.phase !== "play") return;
  const win = hold("window"), l = document.querySelector(".live h5");
  if (win && l) l.textContent = `${(Math.max(0, win.until - now()) / 1000).toFixed(1)}s`;
  for (const el of document.querySelectorAll(".away[data-until]")) el.textContent = `Disconnected · ${awayLeft(Number(el.dataset.until))}s`;
  for (const el of document.querySelectorAll("[data-vuntil]")) el.textContent = `${awayLeft(Number(el.dataset.vuntil))}s`;
}, 100);

$("#nudgeBtn").onclick = () => {
  send({ type: "nudge" });
  nudgeCount++;
  $("#nudgeBtn").textContent = `🔔 Nudge ×${nudgeCount}`;
  clearTimeout(nudgeT);
  nudgeT = setTimeout(() => { nudgeCount = 0; $("#nudgeBtn").textContent = "🔔 Nudge"; }, 1500);
};
$("#stopBtn").onclick = () => send({ type: "vote", on: true });
document.addEventListener("click", (e) => {
  if (!S) return;
  const t = e.target;
  const rule = t.closest("[data-rule]"); if (rule && !rule.disabled) return send({ type: "rule", key: rule.dataset.rule, on: !S.settings.rules[rule.dataset.rule] });
  const opt = t.closest("[data-opt]"); if (opt && !opt.disabled) return send({ type: "opt", key: opt.dataset.opt, on: !S.settings[opt.dataset.opt] });
  const ch = t.closest("[data-chances]"); if (ch && !ch.disabled) return send({ type: "chances", n: Number(ch.dataset.chances) });
  const bn = t.closest("[data-burn]"); if (bn && !bn.disabled) return send({ type: "burn", n: Number(bn.dataset.burn) });
  const kk = t.closest("[data-kick]"); if (kk) return send({ type: "kick", p: Number(kk.dataset.kick) });
  const vt = t.closest("[data-vote]"); if (vt) return send({ type: "vote", on: vt.dataset.vote === "yes" });
  const b = t.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "slap" || a === "flip") return;
  if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; setTimeout(() => (b.textContent = "Copy invite"), 1400); }
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else { if (a === "start" || a === "lobby") $("#modal").hidden = true; send({ type: a }); }
});
$("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn));
boot();
