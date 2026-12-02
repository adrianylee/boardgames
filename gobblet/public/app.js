// Gobblet table client. The server only ever sends the top doll of each stack.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const K = [0, 0.25, 0.52, 0.79, 1.06];
const SIZE = ["", "small", "medium", "large", "giant"];
const LINES = (() => { const L = []; for (let i = 0; i < 4; i++) { L.push([0, 1, 2, 3].map((j) => i * 4 + j)); L.push([0, 1, 2, 3].map((j) => j * 4 + i)); } L.push([0, 5, 10, 15], [3, 6, 9, 12]); return L; })();
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
const NUDGE_WINDOW = 1500;

const TEAM = [
  { color: "#c8102e", dark: "#5e0716", light: "#fff3e3", emb: '<g><circle cx="10" cy="10" r="3.2"/><circle cx="10" cy="4.6" r="3.4"/><circle cx="15.1" cy="8.3" r="3.4"/><circle cx="13.2" cy="14.4" r="3.4"/><circle cx="6.8" cy="14.4" r="3.4"/><circle cx="4.9" cy="8.3" r="3.4"/></g>' },
  { color: "#1f5fbf", dark: "#0b2554", light: "#eef4ff", emb: '<g stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"><path d="M10 1.5v17M2.6 5.75l14.8 8.5M2.6 14.25l14.8-8.5"/><path d="M7.4 2.9L10 5.2l2.6-2.3M7.4 17.1L10 14.8l2.6 2.3"/></g>' },
];
const emblem = (p, stroke = 0) => `<g fill="${TEAM[p].color}" color="${TEAM[p].color}" stroke="${TEAM[p].dark}" stroke-width="${stroke}">${TEAM[p].emb}</g>`;
const chip = (p) => `<svg class="em" viewBox="-2 -2 24 24" aria-hidden="true"><circle cx="10" cy="10" r="11" fill="${TEAM[p].light}" stroke="${TEAM[p].dark}" stroke-width="2"/><g transform="translate(2.5 2.5) scale(.75)">${emblem(p, p ? 0 : 1)}</g></svg>`;
function doll(p) {
  const t = TEAM[p];
  const top = p === 1
    ? `<path d="M50 -9 L69 12 Q74 18 72 27 L28 27 Q26 18 31 12Z" fill="#f2b705" stroke="${t.dark}" stroke-width="3.5" stroke-linejoin="round"/><circle cx="50" cy="6" r="4" fill="${t.color}"/>`
    : `<path d="M22 40 Q12 44 14 54 Q24 50 28 44Z M78 40 Q88 44 86 54 Q76 50 72 44Z" fill="${t.color}" stroke="${t.dark}" stroke-width="3"/>`;
  return `<svg viewBox="-12 -12 124 124">${top}<path d="M50 6C67 6 75 18 75 32C75 38 73 42 71 46C85 54 91 70 91 82C91 95 74 99 50 99C26 99 9 95 9 82C9 70 15 54 29 46C27 42 25 38 25 32C25 18 33 6 50 6Z" fill="${t.color}" stroke="${t.dark}" stroke-width="4"/>
    <ellipse cx="50" cy="31" rx="15.5" ry="14.5" fill="#ffe3cc" stroke="${t.dark}" stroke-width="2.5"/><path d="M35 27 Q50 14 65 27 Q58 21 50 21 Q42 21 35 27Z" fill="#7a3b10"/>
    <circle cx="44" cy="31" r="2" fill="#2a1a12"/><circle cx="56" cy="31" r="2" fill="#2a1a12"/><circle cx="41" cy="37" r="3" fill="#ff8fa3" opacity=".8"/><circle cx="59" cy="37" r="3" fill="#ff8fa3" opacity=".8"/><path d="M47 39 Q50 41.5 53 39" stroke="#c8102e" stroke-width="2" fill="none" stroke-linecap="round"/>
    <ellipse cx="50" cy="76" rx="${p ? 24 : 27}" ry="19" fill="${t.light}" stroke="${t.dark}" stroke-width="2.5"/>
    <g transform="translate(36 62) scale(1.4)">${emblem(p, p ? 0 : 1)}</g>
    <path d="M18 70 Q14 82 20 92 M82 70 Q86 82 80 92" stroke="#f2b705" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
}
const pcHTML = (x) => (x ? `<div class="pc k${x.s}">${doll(x.p)}</div>` : "");

// ---------- connection ----------
let S = null, ws = null, seat = null, retry = 0, retryT = 0, first = true, lastSeq = 0, sel = null;
let queue = [], animating = false, lastNudge = 0, nudgeAt = 0, soundOn = localStorage.getItem("gb-sound") !== "off";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "gb-seat-" + c;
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
  $("#hero").innerHTML = [[0, 0.62], [1, 0.82], [0, 1]].map(([p, h]) => `<span style="height:${h * 100}%">${doll(p)}</span>`).join("");
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("gb-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => { e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim(); localStorage.setItem("gb-name", name); try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; } };

// ---------- sound ----------
let actx = null;
function tone(f, at = 0, dur = 0.2, type = "sine", g = 0.08) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
function noise(at, dur, g = 0.2, f = 2000) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = "bandpass"; fl.frequency.value = f; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); } catch {} }
const sfx = {
  tok: () => { noise(0, 0.08, 0.5, 900); tone(240, 0, 0.12, "triangle", 0.1); },
  clack: () => { noise(0, 0.1, 0.6, 1800); tone(420, 0, 0.1, "triangle", 0.1); tone(300, 0.07, 0.14, "triangle", 0.08); },
  pop: () => { tone(520, 0, 0.08, "sine", 0.08); tone(880, 0.05, 0.12, "sine", 0.07); },
  turn: () => { tone(587, 0, 0.2, "triangle"); tone(880, 0.12, 0.3, "triangle"); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.5, "triangle", 0.09)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.4, "triangle", 0.07)),
  bell: () => [0, 0.2].forEach((a) => tone(1046, a, 0.5, "sine", 0.1)),
};
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("gb-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); };
$("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn));

// ---------- state ----------
const tos = (V, i) => V.cells[i];
const name = (V, i) => (i === V.you ? "You" : esc(V.players[i]?.name ?? "?"));
const who = (V, i) => `<span class="who">${chip(i)}${name(V, i)}</span>`;
const poss = (V, i) => (i === V.you ? "your" : `${esc(V.players[i]?.name ?? "?")}'s`);

function legal(V) {
  if (V.phase !== "play") return [];
  const p = V.turn, out = [], srcs = [];
  V.res[p].forEach((r, i) => { if (r.n) srcs.push(["r", i, r.s]); });
  V.cells.forEach((c, i) => { if (c?.p === p) srcs.push(["c", i, c.s]); });
  const threeOf = (to) => V.cells[to]?.p === 1 - p && LINES.some((l) => l.includes(to) && l.filter((i) => V.cells[i]?.p === 1 - p).length === 3);
  for (const [kind, i, s] of srcs) for (let to = 0; to < 16; to++) {
    if (kind === "c" && i === to) continue;
    const t = V.cells[to];
    if (t && t.s >= s) continue;
    if (t && kind === "r" && !threeOf(to)) continue;
    out.push([kind, i, to]);
  }
  return out;
}

function onState(next) {
  $("#home").hidden = true; $("#game").hidden = false;
  const nid = next.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now(); setTimeout(() => S && !animating && render(S), NUDGE_WINDOW + 50);
    if (next.nudge.to === next.you) {
      sfx.bell(); toast(`<b>${esc(next.players[next.nudge.from]?.name ?? "?")}</b> nudged you${next.nudge.count > 1 ? ` ×${next.nudge.count}` : ""}. It's your move!`);
      const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
    }
  }
  lastNudge = nid;
  if (first) { first = false; S = next; lastSeq = next.last?.seq ?? 0; render(S); return; }
  queue.push(next); pump();
}

async function pump() {
  if (animating) return;
  while (queue.length) {
    const next = queue.shift();
    if (next.last && next.last.seq > lastSeq && S) {
      animating = true; sel = null;
      try { await animate(S, next); } catch {}
      animating = false;
    }
    const wasPlaying = S?.phase === "play", seqChanged = (next.last?.seq ?? 0) !== lastSeq;
    lastSeq = next.last?.seq ?? lastSeq; S = next; render(S);
    if (S.phase === "over" && wasPlaying) (S.winner === S.you ? sfx.win : S.you >= 0 ? sfx.lose : sfx.win)();
    else if (S.phase === "play" && seqChanged && S.turn === S.you) sfx.turn();
  }
}

// ---------- render ----------
function render(V, busy = false) {
  $("#roomTag").textContent = `Room ${V.code}`;
  $("#scoreTag").innerHTML = V.players.length === 2 ? `${esc(V.players[0].name)} ${V.score[0]} – ${V.score[1]} ${esc(V.players[1].name)}` : "Waiting for a second player";
  $("#table").classList.toggle("flip", V.you === 1);
  [0, 1].forEach((p) => {
    const pl = V.players[p];
    $("#side" + p).innerHTML = `<div class="team ${V.phase === "play" && V.turn === p ? "now" : ""}">${chip(p)}<span>${pl ? esc(pl.name) : "Open seat"}${p === V.you ? " (you)" : ""}<small>${pl ? `<i class="dot ${pl.online ? "on" : ""}"></i>${["Rose", "Frost"][p]}${pl.bot ? ` <b class="btag">bot · ${pl.bot}</b>` : ""}` : "Share the room code"}</small></span></div>
      <div class="res">${V.res[p].map((r, i) => `<div class="slot" data-res="${i}" data-p="${p}">${r.n ? pcHTML({ p, s: r.s }) : ""}<div class="dots">${[0, 1, 2, 3].map((k) => `<i class="${k < r.n ? "on" : ""}"></i>`).join("")}</div></div>`).join("")}</div>`;
  });
  $("#board").innerHTML = V.cells.map((c, i) => `<div class="cell ${V.line?.includes(i) ? "win" : ""}" data-cell="${i}" role="gridcell" aria-label="${c ? `${["Rose", "Frost"][c.p]} ${SIZE[c.s]}` : "empty"}">${pcHTML(c)}</div>`).join("");
  if (V.phase === "over" && V.line) V.line.forEach((i) => $("#board").children[i].querySelector(".pc")?.classList.add("cheer"));
  $("#banner").innerHTML = V.phase === "over" && V.winner != null ? `<div>${chip(V.winner)}${V.winner === V.you ? "You win!" : `${esc(V.players[V.winner].name)} wins!`}</div>` : "";
  renderStatus(V);
  if (!busy) markPickable(V);
}

const botOf = (V) => { const i = V.players.findIndex((p) => p.bot); return i < 0 ? "" : ` <button class="btn" data-act="removeBot" data-seat="${i}">Remove bot</button>`; };

function renderStatus(V) {
  let st = "";
  const nd = V.nudge, mineN = nd && nd.from === V.you && Date.now() - nudgeAt < NUDGE_WINDOW;
  if (V.phase === "lobby") {
    const full = V.players.length >= 2, add = V.isHost ? `<span class="botrow">Add bot: ${["normal", "hard"].map((l) => `<button class="btn" data-act="addBot" data-level="${l}" ${full ? "disabled" : ""}>${l[0].toUpperCase() + l.slice(1)}</button>`).join("")}</span>` : "";
    st = !full ? `Send the room code <b>${V.code}</b> to a friend. <button class="btn" data-act="copy">Copy invite link</button> ${add}`
      : V.isHost ? `<button class="btn primary" data-act="start">Start the game</button>${botOf(V)} ${add}` : `Waiting for ${esc(V.players[0].name)} to start…`;
  } else if (V.phase === "play") {
    if (V.turn === V.you) st = sel ? "Now pick a square with a dashed ring." : "Your turn. Pick a doll from your shelf or the board.";
    else st = `${who(V, V.turn)} is thinking…${V.you >= 0 && !V.players[V.turn].bot ? ` <button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(V.players[V.turn].name)}${mineN && nd.count > 0 ? ` ×${nd.count}` : ""}</button>` : ""}`;
  } else {
    st = `${who(V, V.winner)} made four in a row.${V.you >= 0 ? ` <button class="btn primary" data-act="start">Play again</button>` : ""}${V.isHost ? botOf(V) : ""}`;
  }
  $("#status").innerHTML = st;
}

const cellEl = (i) => $("#board").children[i];
const slotEl = (p, i) => $("#side" + p).querySelectorAll(".slot")[i];
function markPickable(V) {
  document.querySelectorAll(".pick,.sel,.tgt").forEach((e) => e.classList.remove("pick", "sel", "tgt"));
  if (V.phase !== "play" || V.turn !== V.you || animating) return;
  const ms = legal(V);
  if (!sel) { ms.forEach(([k, i]) => (k === "r" ? slotEl(V.you, i) : cellEl(i)).classList.add("pick")); return; }
  (sel[0] === "r" ? slotEl(V.you, sel[1]) : cellEl(sel[1])).classList.add("sel", "pick");
  ms.filter(([k, i]) => k === sel[0] && i === sel[1]).forEach(([, , to]) => cellEl(to).classList.add("tgt"));
}

// ---------- animation ----------
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const A = (el, kf, o) => el.animate(kf, { fill: "forwards", easing: "ease-in-out", ...o }).finished;
const center = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };
function pop(text, x, y) {
  const el = document.createElement("div"); el.className = "pop"; el.textContent = text; el.style.left = x + "px"; el.style.top = y + "px";
  $("#fly").append(el);
  A(el, [{ transform: "translate(-50%,-50%) scale(.4)", opacity: 0 }, { transform: "translate(-50%,-90%) scale(1.1)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-150%) scale(1)", opacity: 0 }], { duration: 850, easing: "ease-out" }).then(() => el.remove());
}
function ripple(x, y, size) {
  const el = document.createElement("div"); el.className = "ring"; Object.assign(el.style, { left: x + "px", top: y + "px", width: size + "px", height: size + "px" });
  $("#fly").append(el);
  A(el, [{ transform: "translate(-50%,-50%) scale(.7)", opacity: 0.9 }, { transform: "translate(-50%,-50%) scale(1.35)", opacity: 0 }], { duration: 450, easing: "ease-out" }).then(() => el.remove());
}

async function animate(prev, next) {
  const L = next.last;
  const srcBox = L.kind === "r" ? slotEl(L.by, L.from) : cellEl(L.from);
  const srcPc = srcBox.querySelector(".pc");
  const src = center(srcPc || srcBox), cellW = cellEl(L.to).getBoundingClientRect().width;
  const size = cellW * K[L.s];
  const fl = document.createElement("div"); fl.className = "fly";
  Object.assign(fl.style, { left: src.x - size / 2 + "px", top: src.y - size / 2 + "px", width: size + "px", height: size + "px" });
  fl.innerHTML = `<div class="fi">${doll(L.by)}</div>`;
  $("#fly").append(fl);
  const fi = fl.firstChild;

  const mid = { ...prev, cells: prev.cells.slice(), res: prev.res.map((r) => r.slice()), turn: L.by, nudge: next.nudge };
  if (L.kind === "r") mid.res[L.by][L.from] = next.res[L.by][L.from];
  else mid.cells[L.from] = null;
  render(mid, true);

  await A(fi, [{ transform: "none" }, { transform: "translateY(-14%) scale(1.08)" }], { duration: 200 });
  if (L.revealed) {
    mid.cells[L.from] = L.revealed; render(mid, true);
    const rel = cellEl(L.from).querySelector(".pc");
    sfx.pop(); pop("pop!", src.x, src.y - size * 0.5);
    if (rel) await A(rel, [{ transform: "translate(-50%,-50%) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-50%) scale(1.06)", opacity: 1, offset: 0.7 }, { transform: "translate(-50%,-50%)" }], { duration: 380, easing: "ease-out" });
    await wait(100);
  }
  const dc = cellEl(L.to), c = center(dc), dst = { x: c.x, y: c.y }, dx = dst.x - src.x, dy = dst.y - src.y, dist = Math.hypot(dx, dy);
  await A(fl, [{ transform: "translate(0,0)" }, { transform: `translate(${dx / 2}px, ${dy / 2 - Math.min(80, 26 + dist * 0.16)}px)`, offset: 0.5 }, { transform: `translate(${dx}px, ${dy}px)` }], { duration: 380 + Math.min(300, dist * 0.45), easing: "cubic-bezier(.3,.1,.3,1)" });
  if (L.covered) {
    const vEl = dc.querySelector(".pc");
    if (vEl) A(vEl, [{ opacity: 1 }, { transform: "translate(-50%,-50%) scale(.55)", opacity: 0 }], { duration: 200, easing: "ease-in" });
    sfx.clack(); pop("clack!", dst.x, dst.y - size * 0.55); ripple(dst.x, dst.y, size);
    await A(fi, [{ transform: "translateY(-14%) scale(1.08)" }, { transform: "rotate(-7deg)" }, { transform: "rotate(5deg)" }, { transform: "rotate(-2deg)" }, { transform: "none" }], { duration: 420, easing: "ease-out" });
  } else {
    sfx.tok();
    await A(fi, [{ transform: "translateY(-14%) scale(1.08)" }, { transform: "scaleX(1.06) scaleY(.94)" }, { transform: "none" }], { duration: 240, easing: "ease-out" });
  }
  fl.remove();
}

// ---------- input ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b && !b.disabled) {
    const a = b.dataset.act;
    if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`).then(() => toast("Invite link copied."), () => toast(`Room code: <b>${S.code}</b>`)); }
    else if (a === "close") closeModal();
    else if (a === "retake") { closeModal(); connect(); }
    else if (a === "addBot") send({ type: a, level: b.dataset.level });
    else if (a === "removeBot") send({ type: a, seat: +b.dataset.seat });
    else send({ type: a });
    return;
  }
  if (!S || animating || S.phase !== "play" || S.turn !== S.you) return;
  const slot = e.target.closest(".slot.pick"), cell = e.target.closest(".cell");
  if (slot && +slot.dataset.p === S.you) { const i = +slot.dataset.res; sel = sel?.[0] === "r" && sel[1] === i ? null : ["r", i]; render(S); return; }
  if (!cell) return;
  const i = +cell.dataset.cell;
  if (sel && cell.classList.contains("tgt")) { send({ type: "move", from: sel, to: i }); sel = null; markPickable({ ...S, turn: -1 }); return; }
  if (cell.classList.contains("pick")) { sel = sel?.[0] === "c" && sel[1] === i ? null : ["c", i]; render(S); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sel) { sel = null; render(S); } });

function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").onclick = (e) => { if (e.target.id === "modal") closeModal(); };
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700); }
$("#rulesBtn").onclick = () => openModal(`<h2>How to play</h2><ul>
  <li>Each player has twelve dolls in four sizes, nested in three stacks on their shelf. Only the top doll of each shelf stack can be played.</li>
  <li>On your turn, either place a doll from your shelf on an empty square, or move one of your dolls already on the board to any other square.</li>
  <li>A bigger doll may close over any smaller doll, yours or your opponent's. A doll from the shelf may only cover an opponent's doll that is part of a line of three of theirs.</li>
  <li>Covered dolls are hidden. Only the top doll of a stack shows, so remember who is inside.</li>
  <li>Make a line of four of your dolls (row, column or diagonal) to win. If lifting a doll uncovers a line of four for your opponent, they win, unless your move also makes your own line.</li>
</ul><div class="foot"><button class="btn primary" data-act="close">Got it</button></div>`);
boot();
