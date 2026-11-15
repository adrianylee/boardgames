// Spot It — table client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// 57 symbols (emoji glyphs, rendered with Noto Color Emoji): distinct shapes and colours.
const SYM = ["🍎", "🍌", "🍇", "🍉", "🍓", "🍒", "🍍", "🥕", "🌽", "🍄", "🌵", "🌲", "🌻", "🌹", "🍁", "🍀", "⭐", "🌙", "☀️", "⚡", "❄️", "🔥", "💧", "🌈", "☁️", "⛄", "🐶", "🐱", "🐭", "🐰", "🦊", "🐼", "🐸", "🐵", "🐔", "🐧", "🐢", "🐙", "🦋", "🐞", "🐝", "🦄", "🐳", "🦖", "👻", "💀", "🎃", "🎈", "🎁", "🔑", "💡", "⏰", "⚓", "🚀", "✏️", "🎸", "🎯"];
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, picks = [], soundOn = localStorage.getItem("si-sound") !== "off", skew = 0;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "si-seat-" + c;
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => { if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message)); };
  sock.onclose = (e) => { if (ws !== sock) return; if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`); retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("si-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => {
  e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  localStorage.setItem("si-name", name);
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
};

// ---------- sound ----------
let ctx = null;
function tone(f, at = 0, dur = 0.15, type = "sine", g = 0.1) { if (!soundOn) return; try { ctx ??= new AudioContext(); const t = ctx.currentTime + at, o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(ctx.destination); o.start(t); o.stop(t + dur); } catch {} }
const sfx = { good: () => { tone(880, 0, 0.12, "triangle"); tone(1320, 0.08, 0.18, "triangle"); }, other: () => tone(520, 0, 0.1, "triangle", 0.05), bad: () => tone(160, 0, 0.3, "square", 0.06), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.4, "triangle")) };
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("si-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); };

// ---------- card layout: symbols vary in size and rotation, seeded per card ----------
function rng(seed) { let x = seed * 2654435761 % 4294967296 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const layoutCache = new Map();
function layout(card) {
  if (layoutCache.has(card)) return layoutCache.get(card);
  const r = rng(card + 7), syms = [...S.cards[card]].sort(() => r() - 0.5), spin = r() * Math.PI * 2;
  const scales = [1.25, 1.12, 1.0, 0.92, 0.84, 0.76, 0.68, 0.6].sort(() => r() - 0.5);
  const out = syms.map((s, i) => {
    if (i === 0) return { s, x: 50 + (r() - 0.5) * 6, y: 50 + (r() - 0.5) * 6, k: Math.min(scales[i], 1.0), rot: r() * 360 - 180 };
    const a = spin + ((i - 1) / 7) * Math.PI * 2 + (r() - 0.5) * 0.35, rad = 31 + (r() - 0.5) * 6;
    return { s, x: 50 + rad * Math.cos(a), y: 50 + rad * Math.sin(a), k: scales[i], rot: r() * 360 - 180 };
  });
  layoutCache.set(card, out); return out;
}
function disc(card, size, attrs = "", cls = "") {
  if (card == null) return `<div class="disc empty ${cls}" style="width:${size}px;height:${size}px">empty</div>`;
  return `<div class="disc ${cls}" style="width:${size}px;height:${size}px" ${attrs}>${layout(card).map((l) => `<button class="sym" data-sym="${l.s}" style="left:${l.x}%;top:${l.y}%;--r:${l.rot}deg;font-size:${size * 0.2 * l.k}px;width:${size * 0.25 * l.k}px;height:${size * 0.25 * l.k}px" aria-label="${SYM[l.s]}">${SYM[l.s]}</button>`).join("")}</div>`;
}

// ---------- render ----------
function onState(next) {
  const prevPhase = S?.phase; S = next; skew = Date.now() - S.now;
  $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  if (!first) for (const e of evs) {
    if (["take", "drop", "gift", "potato", "triplet"].includes(e.t)) { if (e.by === S.you) sfx.good(); else sfx.other(); flash(SYM[e.sym], e.by); }
    if (e.t === "wrong" && e.by === S.you) { sfx.bad(); shake(); }
    if (e.t === "over") sfx.win();
    if (e.t === "roundEnd") toast(`${esc(S.players[e.loser].name)} is stuck with every card! Round ${e.round} ends.`);
  }
  first = false;
  if (S.phase !== "play") picks = [];
  render();
  if (S.phase === "over" && prevPhase === "play") showResult();
}
function flash(sym, by) { const f = document.createElement("div"); f.className = "flash"; f.innerHTML = `<span style="font-family:'Noto Color Emoji'">${sym}</span> ${by === S.you ? "You!" : esc(S.players[by].name)}`; $("#tbl").append(f); setTimeout(() => f.remove(), 900); }
function shake() { const el = document.querySelector(".seat.me .disc"); if (!el) return; el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3000); setTimeout(() => t.remove(), 3500); }
function modal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function render() {
  const g = S.games[S.game];
  $("#roomTag").textContent = `Room ${S.code}`; $("#modeTag").textContent = g.name + (S.game === "potato" && S.phase === "play" ? ` · round ${S.round}/${S.rounds}` : "");
  $("#lobbybar").innerHTML = S.phase === "play" ? (S.isHost ? `<button class="btn" data-act="stop">End game</button>` : "") :
    `<div class="gamepick">${Object.entries(S.games).map(([k, v]) => `<button class="gp ${k === S.game ? "sel" : ""}" data-game="${k}" ${S.isHost ? "" : "disabled"}><b>${v.name}</b><small>${v.goal}</small></button>`).join("")}</div>
     ${S.isHost ? `<button class="btn primary" data-act="start" ${S.players.length < 2 ? "disabled" : ""}>Start ${g.name}</button>` : "<span class='pill'>Waiting for the host…</span>"}
     <span class="invite"><input readonly value="${location.origin}/?room=${S.code}" aria-label="Invite link"><button class="btn" data-act="copy">Copy invite</button></span>`;
  const n = S.players.length, W = $("#tbl").clientWidth || 1100, H = $("#tbl").clientHeight || 700;
  const mine = Math.min(H * 0.27, W * 0.24, 240), other = Math.min(n > 5 ? 120 : 150, H * 0.19), centerSize = Math.min(H * 0.29, 260);
  const order = Array.from({ length: n }, (_, k) => (S.you + k + n) % n);
  let html = `<div class="felt"></div>`;
  if (S.phase !== "lobby") order.forEach((pi, k) => {
    const p = S.players[pi], a = Math.PI / 2 + (k / n) * Math.PI * 2, x = 50 + 40 * Math.cos(a), y = 47 + (k === 0 ? 38 : 38) * Math.sin(a);
    const me = pi === S.you, locked = p.lock > Date.now() - skew, size = me ? mine : other;
    const label = S.game === "potato" ? `${p.count} in hand · ${p.score} pts` : `${p.count}`;
    html += `<div class="seat ${me ? "me" : ""} ${locked ? "locked" : ""}" style="left:${x}%;top:${y}%">${me ? "" : `<span class="name" style="border-color:${p.color}">${esc(p.name)}<span class="cnt">${label}</span></span>`}
      ${S.game === "triplet" ? "" : disc(p.top, size, `data-player="${pi}"`)}${me ? `<span class="name">You<span class="cnt">${label}</span></span>` : ""}</div>`;
  });
  else html += `<div class="center"><p class="hint" style="max-width:420px">${esc(g.text)}</p><p class="hint"><b>${n}</b> player${n === 1 ? "" : "s"} at the table: ${S.players.map((p) => esc(p.name)).join(", ")}</p></div>`;
  if (S.phase !== "lobby") {
    if (S.game === "triplet") html += `<div class="boardgrid">${S.board.map((c, i) => disc(c, Math.min(130, H * 0.17), `data-board="${i}"`, picks.includes(i) ? "sel" : "")).join("")}</div>`;
    else if (S.center) html += `<div class="center">${disc(S.center.top, centerSize, 'data-center="1"')}<small>${S.game === "well" ? "The well" : "Centre pile"} · ${S.center.count}</small></div>`;
  }
  $("#tbl").innerHTML = html;
  $("#hint").textContent = S.phase === "play" ? g.text : S.phase === "over" ? "Game over — the host can pick the next mini-game." : "";
}
function showResult() {
  const r = S.result; if (!r) return;
  const lowWins = ["well", "gift", "potato"].includes(S.game);
  const rows = S.players.map((p, i) => [p, r.scores[i], i]).sort((a, b) => (lowWins ? a[1] - b[1] : b[1] - a[1]));
  modal(`<h2>${r.winners.includes(S.you) ? "You win!" : `${esc(S.players[r.winners[0]].name)} wins!`}</h2><p>${esc(S.games[S.game].name)} · ${esc(S.games[S.game].goal)}</p>
    <ul class="res">${rows.map(([p, v, i]) => `<li class="${r.winners.includes(i) ? "win" : ""}"><span>${esc(p.name)}</span><span>${v} card${v === 1 ? "" : "s"} · ${p.wins} win${p.wins === 1 ? "" : "s"} total</span></li>`).join("")}</ul>
    <div class="foot"><button class="btn primary" data-act="close">Back to the table</button></div>`);
}
window.addEventListener("resize", () => S && render());
setInterval(() => { if (S?.phase === "play" && S.players.some((p) => p.lock > Date.now() - skew - 2000)) render(); }, 500);
document.addEventListener("click", (e) => {
  const sym = e.target.closest(".sym");
  if (sym && S?.phase === "play") {
    const d = sym.closest(".disc"), s = Number(sym.dataset.sym);
    if (S.game === "triplet") { const i = Number(d.dataset.board); picks = picks.includes(i) ? picks.filter((x) => x !== i) : [...picks, i].slice(-3); if (picks.length === 3) { send({ type: "triplet", cards: picks }); picks = []; } render(); return; }
    const pl = d.dataset.player != null ? Number(d.dataset.player) : null;
    if (S.game === "tower" || S.game === "well") send({ type: "match", sym: s });
    else if (pl != null && pl !== S.you) send({ type: "match", sym: s, target: pl });
    else toast(S.game === "gift" ? "Tap the matching symbol on another player's card." : "Tap the shared symbol on another player's card.");
    sym.classList.add("hit"); return;
  }
  const gp = e.target.closest("[data-game]"); if (gp && !gp.disabled) return send({ type: "game", game: gp.dataset.game });
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; setTimeout(() => (b.textContent = "Copy invite"), 1400); }
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else if (a === "stop") { if (confirm("End this game now?")) send({ type: "stop" }); }
  else send({ type: a });
});
$("#soundBtn").classList.toggle("on", soundOn);
boot();
