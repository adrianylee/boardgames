// Azul — table client. Renders server state and animates the events that arrive with it.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const FLOOR = [-1, -1, -2, -2, -2, -3, -3];
const wallColor = (r, c) => COLORS[(c - r + 5) % 5];
const wallCol = (r, color) => (COLORS.indexOf(color) + r) % 5;

let S = null, ws = null, seat = null, lastSeq = 0, first = true, retry = 0, pick = null, dismissed = "";
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, nudgeAt = 0, retryT = 0, lastMsg = Date.now();
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

// ---------- seat & connection ----------
const seatKey = (code) => "azul-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  localStorage.setItem(seatKey(j.code), j.token);
  history.replaceState(null, "", "/?room=" + j.code);
  connect();
}
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const sock = (ws = new WebSocket(`${proto}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state);
    else if (m.type === "error") toast(esc(m.message), "bad");
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal("kicked", `<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Tabs in the same browser share one seat, so use a private window or another browser to seat a second player.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => {
  if (!seat || ws?.readyState !== 1) return;
  ws.send("ping");
  setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000);
}, 15000);
function resync() {
  if (!seat || document.hidden) return;
  if (!ws || ws.readyState > 1) connect();
  else if (ws.readyState === 1) ws.send(JSON.stringify({ type: "sync" }));
}
document.addEventListener("visibilitychange", resync);
window.addEventListener("online", resync);
window.addEventListener("pageshow", resync);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };

async function boot() {
  $("#homeMark").innerHTML = COLORS.map((c) => tileHTML(c)).join("");
  syncSound();
  const token = room && localStorage.getItem(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); }
  }
  show("home");
  $("#nameInput").value = localStorage.getItem("azul-name") || "";
  $("#codeInput").value = room;
  syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join table" : "Create table"; };
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeatBtn(); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  $("#homeErr").textContent = "";
  if (code && code.length !== 4) return ($("#homeErr").textContent = "Room codes are 4 letters.");
  localStorage.setItem("azul-name", name);
  $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); }
  catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; }

// ---------- state ----------
const me = () => S.players[S.you];
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const myTurn = () => S.phase === "play" && S.turn === S.you;

function onState(next) {
  const prev = S;
  const rects = snapshot();
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; lastSeq = 0; }
  if (!myTurn()) pick = null;
  if (pick && !srcTiles(pick.src).includes(pick.color)) pick = null;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to === S.you) {
      sfx("bell");
      toast(`<b>${esc(S.players[S.nudge.from]?.name ?? "Someone")}</b> nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""} — it's your move.`);
      const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
    }
  }
  lastNudge = nid;
  const cid = S.chat?.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  render();
  const evs = S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  if (!first) animate(evs, rects, prev);
  first = false;
}
// Where every tile on the market sits right now, so a take can fly from there.
function snapshot() {
  const out = {};
  document.querySelectorAll("[data-src] .tl[data-c]").forEach((el) => {
    const src = el.closest("[data-src]").dataset.src;
    (out[src] ??= []).push({ c: el.dataset.c, r: el.getBoundingClientRect(), html: el.outerHTML });
  });
  return out;
}
function srcTiles(src) { return src === "centre" ? S.centre : S.factories[src] ?? []; }

// ---------- animation ----------
function animate(evs, rects, prev) {
  let delay = 0;
  for (const e of evs) {
    if (e.t === "take") {
      setTimeout(() => flyTake(e, rects), delay);
      delay += 350;
    } else if (e.t === "scored") {
      setTimeout(() => scoreBursts(prev), delay);
    } else if (e.t === "round" && e.round > 1) {
      setTimeout(() => { sfx("round"); document.querySelectorAll(".fac .tl").forEach((t, i) => { t.style.animationDelay = i * 18 + "ms"; t.classList.add("new"); }); }, delay);
    }
  }
  if (prev && !(prev.phase === "play" && prev.turn === prev.you) && myTurn()) sfx("turn", delay + 150);
}
function flyTake(e, rects) {
  const from = (rects[String(e.src)] ?? []).filter((x) => x.c === e.color);
  const board = document.querySelector(`[data-p="${e.by}"]`);
  sfx(e.placed ? "take" : "floor");
  if (!board || !from.length) return;
  const targets = [];
  if (e.line !== "floor") targets.push(...[...board.querySelectorAll(`[data-line="${e.line}"] .tl:not(.empty)`)].slice(-e.placed));
  if (e.dropped) targets.push(...[...board.querySelectorAll(".floor .fl .tl:not(.first)")].slice(-e.dropped));
  from.forEach(({ r, html }, k) => {
    const dest = targets[k] ?? board;
    const d = dest.getBoundingClientRect(), lands = dest.classList.contains("tl");
    if (lands) dest.classList.add("incoming");
    const w = document.createElement("div");
    w.className = "flyer"; w.innerHTML = html;
    Object.assign(w.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    $("#fly").append(w);
    const dx = d.left + d.width / 2 - (r.left + r.width / 2), dy = d.top + d.height / 2 - (r.top + r.height / 2), sc = lands ? d.width / r.width : 0.4;
    w.animate([{ transform: "translate(0,0)" }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 50}px) scale(1.15) rotate(${k % 2 ? 10 : -10}deg)`, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(${sc})`, opacity: lands ? 1 : 0 }],
      { duration: 650, delay: k * 70, easing: "cubic-bezier(.3,.6,.3,1)", fill: "both" }).onfinish = () => {
      w.remove();
      if (lands) { dest.classList.remove("incoming"); dest.classList.add("new"); }
    };
  });
}
function scoreBursts() {
  const sum = S.summary; if (!sum) return;
  sum.players.forEach((row, i) => {
    const board = document.querySelector(`[data-p="${i}"]`); if (!board) return;
    row.placed.forEach((pl, k) => setTimeout(() => {
      const cell = board.querySelector(`.wall [data-rc="${pl.r}-${pl.c}"]`);
      if (cell) { cell.classList.remove("new"); void cell.offsetWidth; cell.classList.add("new"); floatAt(cell, "+" + pl.pts); }
      sfx("wall");
    }, 300 + k * 380));
    if (row.floor) setTimeout(() => { const f = board.querySelector(".floor"); if (f) floatAt(f, String(row.floor), true); sfx("floor"); }, 300 + row.placed.length * 380);
  });
  const longest = Math.max(...sum.players.map((r) => r.placed.length));
  setTimeout(() => { if (sum.final) sfx("fanfare"); renderModal(); }, 700 + longest * 380);
}
function floatAt(el, text, neg) {
  const r = el.getBoundingClientRect(), f = document.createElement("div");
  f.className = "float" + (neg ? " neg" : ""); f.textContent = text;
  f.style.left = r.left + r.width / 2 + "px"; f.style.top = r.top + r.height / 2 + "px";
  document.body.append(f); setTimeout(() => f.remove(), 1700);
}
function toast(msg, kind = "") {
  const t = document.createElement("div");
  t.className = "toast " + kind; t.innerHTML = msg;
  $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), 3800);
  setTimeout(() => t.remove(), 4300);
}

// ---------- rendering ----------
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); closeModal(); return; }
  show("game");
  $("#roomTag").textContent = `Room ${S.code} · ${S.players.length} players`;
  $("#roundTag").textContent = `Round ${S.round}`;
  $("#bagTag").textContent = `Bag ${S.bagCount}`;
  renderMarket();
  $("#me").innerHTML = S.you >= 0 ? boardHTML(me(), S.you, "me") : "";
  $("#opps").innerHTML = S.players.map((p, i) => (i === S.you ? "" : boardHTML(p, i, "mini"))).join("");
  renderStatus(); renderLog(); renderChat();
  if (!["scoring", "over"].includes(S.phase) || dismissed === S.phase + S.round) { if (["scoring"].includes(modalKind)) closeModal(); }
  else if (!S.events.some((e) => e.seq > lastSeq && e.t === "scored")) renderModal();
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--pc:${p.color}" class="${p.online ? "" : "off"}">${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? '<span class="tag">Host</span>' : ""}${p.bot ? `<span class="tag">Bot · ${p.bot === "hard" ? "Hard" : "Normal"}</span>${S.isHost ? `<button class="btn sm" type="button" data-rmbot="${i}">Remove</button>` : ""}` : ""}</li>`).join("")
    + Array.from({ length: 4 - S.players.length }, () => '<li class="empty">Open seat</li>').join("");
  $("#botRow").hidden = !S.isHost;
  for (const b of document.querySelectorAll("[data-addbot]")) b.disabled = S.players.length >= 4;
  $("#startBtn").hidden = !S.isHost;
  $("#startBtn").disabled = S.players.length < 2;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 2 ? "Share the invite — Azul needs 2 to 4 players." : "Everyone here? Start when ready.") : "Waiting for the host to start the game…";
}
function renderMarket() {
  const n = S.factories.length, can = myTurn();
  // Largest plates that touch neither the ring's edge, each other, nor the centre pile.
  const chord = 2 * Math.sin(Math.PI / n) * 0.94, fw = Math.min(29, chord * 49.5 / (1 + chord / 2));
  const rad = 49.5 - fw / 2, cw = 2 * (rad - fw / 2) * 0.76;
  const facs = S.factories.map((f, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return `<div class="fac ${f.length ? "" : "spent"} ${can ? "can" : ""}" data-src="${i}" style="--x:${(Math.cos(a) * rad).toFixed(1)}%;--y:${(Math.sin(a) * rad).toFixed(1)}%;--fw:${fw}%">${f.map((c) => tileHTML(c, pick && pick.src === String(i) && pick.color === c ? "pick" : "", `role="button" tabindex="${can ? 0 : -1}" aria-label="${COLOR_NAME[c]} tile on factory ${i + 1}"`)).join("")}</div>`;
  }).join("");
  const centre = (S.marker === "centre" ? FIRST_HTML : "") + [...S.centre].sort((a, b) => COLORS.indexOf(a) - COLORS.indexOf(b)).map((c) => tileHTML(c, pick && pick.src === "centre" && pick.color === c ? "pick" : "", `role="button" tabindex="${can ? 0 : -1}" aria-label="${COLOR_NAME[c]} tile in the centre"`)).join("");
  // Centre tiles stay large and only shrink once the pile would spill out of the gap between plates.
  const side = (cw / 100) * ($("#ring").offsetWidth || 540), count = S.centre.length + (S.marker === "centre" ? 1 : 0);
  let ts = 44;
  while (ts > 14 && Math.ceil(count / Math.max(1, Math.floor((side + 5) / (ts + 5)))) * (ts + 5) - 5 > side * 0.88) ts--;
  $("#ring").innerHTML = facs + `<div class="centre ${can ? "can" : ""}" data-src="centre" style="width:${cw.toFixed(1)}%;--ts:min(clamp(26px, 7vw, 44px), ${ts}px)">${centre}</div>`;
  const hint = $("#hint");
  if (!myTurn()) hint.innerHTML = S.phase === "play" ? `${pname(S.turn)} is choosing tiles.` : "";
  else if (!pick) hint.innerHTML = "<b>Your turn.</b> Click a colour on a factory or in the centre to take every tile of that colour.";
  else {
    const n2 = srcTiles(pick.src).filter((c) => c === pick.color).length;
    hint.innerHTML = `<b>${n2} ${COLOR_NAME[pick.color]}</b> selected. Click a highlighted pattern line on your board, or the floor line.`;
  }
}
function legalLines(p, color) {
  return [0, 1, 2, 3, 4].filter((r) => { const ln = p.lines[r]; return ln.n < r + 1 && (ln.c === null || ln.c === color) && !p.wall[r][wallCol(r, color)]; });
}
function boardHTML(p, i, mode) {
  const mine = i === S.you && mode === "me", legal = mine && pick ? legalLines(p, pick.color) : [];
  const lines = p.lines.map((ln, r) => {
    const cells = Array.from({ length: r + 1 }, (_, k) => (k >= r + 1 - ln.n ? tileHTML(ln.c) : '<span class="tl empty"></span>')).join("");
    return legal.includes(r) ? `<button class="line" data-line="${r}" data-place="${r}" aria-label="Place on line ${r + 1}">${cells}</button>` : `<div class="line" data-line="${r}">${cells}</div>`;
  }).join("");
  const wall = Array.from({ length: 5 }, (_, r) => `<div class="wrow">${Array.from({ length: 5 }, (_, c) => {
    const col = wallColor(r, c);
    return p.wall[r][c] ? tileHTML(col, "", `data-rc="${r}-${c}"`) : `<span class="tl ghost c-${col}" data-rc="${r}-${c}">${tileHTML(col).replace(/^<span[^>]*>|<\/span>$/g, "")}</span>`;
  }).join("")}</div>`).join("");
  const fl = FLOOR.map((v, k) => `<span class="fl">${p.floor[k] ? (p.floor[k] === "first" ? FIRST_HTML : tileHTML(p.floor[k])) : ""}<i>${v}</i></span>`).join("");
  const floor = mine && pick ? `<button class="floor" data-place="floor" aria-label="Drop on the floor line">${fl}</button>` : `<div class="floor">${fl}</div>`;
  const active = S.phase === "play" && S.turn === i;
  return `<section class="pb ${mode} ${active ? "turn" : ""} ${p.online ? "" : "off"}" data-p="${i}" style="--pc:${p.color}">
    <header><i class="dot"></i><b>${esc(p.name)}</b>${i === S.you ? "<em>(you)</em>" : ""}${p.bot ? `<em>(bot, ${p.bot})</em>` : ""}${active ? "<em>· choosing</em>" : ""}${p.online ? "" : "<em>· away</em>"}<span class="score">${p.score}<small>pts</small></span></header>
    <div class="pbody"><div class="lines">${lines}</div><div class="arrow" aria-hidden="true"></div><div class="wall">${wall}</div></div>${floor}</section>`;
}
function waitingOn() {
  if (S.phase === "play") return S.turn;
  if (S.phase === "scoring") return S.players.findIndex((p) => p.host);
  return -1;
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function renderStatus() {
  let t = "";
  if (S.phase === "play") t = myTurn() ? "Your turn — take tiles of one colour." : `Waiting for ${pname(S.turn)}.`;
  else if (S.phase === "scoring") t = S.isHost ? "Round scored. Begin the next round when everyone is ready." : "Round scored. Waiting for the host to begin the next round.";
  else if (S.phase === "over") t = `Game over — ${S.winners.map((i) => pname(i)).join(" & ")} ${S.winners.length > 1 ? "share the win" : S.winners[0] === S.you ? "win" : "wins"}.`;
  $("#status").innerHTML = t;
  const w = waitingOn(), el = $("#nudge");
  if (w < 0 || w === S.you || S.you < 0 || S.players[w].bot) { el.innerHTML = ""; return; }
  const n = S.nudge, mine = n && n.from === S.you && n.to === w && Date.now() - nudgeAt < 2000;
  el.innerHTML = `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${n.count}</span>` : ""}</button>`;
}
function logLine(e) {
  const w = e.by != null ? `<b>${pname(e.by)}</b>` : "";
  switch (e.t) {
    case "take": {
      const from = e.src === "centre" ? "the centre" : `factory ${Number(e.src) + 1}`;
      const where = e.line === "floor" ? "straight to the floor" : `to line ${e.line + 1}${e.dropped ? `, ${e.dropped} to the floor` : ""}`;
      return `${w} took ${e.n} ${COLOR_NAME[e.color]} from ${from} ${where}${e.first ? " and the first-player tile" : ""}.`;
    }
    case "round": return `<b>Round ${e.round}</b> — factories filled.`;
    case "scored": return e.final ? "<b>Final scoring.</b>" : `<b>Round ${e.round} scored.</b>`;
    default: return "";
  }
}
const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 48;
function renderLog() {
  const fresh = !LOG.length;
  for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  if (LOG.length > 400) LOG.splice(0, LOG.length - 400);
  const el = $("#log"), stick = fresh || atBottom(el);
  el.innerHTML = LOG.map((e) => { const l = logLine(e); if (!l) return ""; const p = e.by != null && S.players[e.by]; return p ? `<li class="pl" style="--pc:${p.color}">${l}</li>` : `<li>${l}</li>`; }).join("");
  if (stick) el.scrollTop = el.scrollHeight;
}
function renderChat() {
  const el = $("#chatList"), chat = S.chat ?? [], stick = atBottom(el);
  el.innerHTML = chat.map((m) => { const p = S.players[m.p]; return `<li class="pl" style="--pc:${p?.color ?? "#999"}"><b>${m.p === S.you ? "You" : esc(p?.name ?? "?")}</b> ${esc(m.text)}</li>`; }).join("") || '<li class="none">No messages yet.</li>';
  if (stick) el.scrollTop = el.scrollHeight;
  if (tab === "chat") chatSeen = chat.at(-1)?.id ?? chatSeen;
  const unread = chat.filter((m) => m.id > chatSeen && m.p !== S.you).length;
  $("#chatBadge").hidden = !unread; $("#chatBadge").textContent = unread;
}
function setTab(next) {
  tab = next;
  for (const b of document.querySelectorAll(".tabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  $("#log").hidden = tab !== "log"; $("#chat").hidden = tab !== "chat";
  const el = tab === "log" ? $("#log") : $("#chatList"); el.scrollTop = el.scrollHeight;
  if (S) renderChat();
}

// ---------- modals ----------
let modalKind = "";
function openModal(kind, html) { modalKind = kind; $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { modalKind = ""; $("#modal").hidden = true; }
function renderModal() {
  if (!["scoring", "over"].includes(S.phase) || dismissed === S.phase + S.round || !S.summary) return;
  const sum = S.summary, over = S.phase === "over";
  const cell = (v) => `<td class="${v > 0 ? "pos" : v < 0 ? "neg" : "zero"}">${v > 0 ? "+" : ""}${v}</td>`;
  const head = S.players.map((p) => `<th style="--pc:${p.color}">${esc(p.name)}</th>`).join("");
  const placed = sum.players.map((r) => `<td><div class="placed">${r.placed.map((pl) => `<span class="p">${tileHTML(pl.color)}+${pl.pts}</span>`).join("") || '<span class="zero">—</span>'}</div></td>`).join("");
  let rows = `<tr><th>Tiles placed</th>${placed}</tr><tr><th>Floor line</th>${sum.players.map((r) => cell(r.floor)).join("")}</tr>`;
  if (sum.final) rows += `<tr><th>Complete rows · 2 each</th>${sum.players.map((r) => cell(r.bonus.rows * 2)).join("")}</tr><tr><th>Complete columns · 7 each</th>${sum.players.map((r) => cell(r.bonus.cols * 7)).join("")}</tr><tr><th>All five of a colour · 10 each</th>${sum.players.map((r) => cell(r.bonus.colors * 10)).join("")}</tr>`;
  rows += `<tr class="tot"><th>Score</th>${sum.players.map((r) => `<td><small>${r.before} →</small> ${r.after}</td>`).join("")}</tr>`;
  const win = over ? `<p class="winner">${S.winners.map((i) => esc(S.players[i].name)).join(" & ")} ${S.winners.length > 1 ? "share the win" : "wins"}!</p>` : "";
  const foot = over ? (S.isHost ? '<button class="btn primary" data-act="rematch">New game</button>' : '<p class="sub">The host can set up a new game.</p>')
    : (S.isHost ? `<button class="btn primary" data-act="next">Begin round ${S.round + 1}</button>` : `<p class="sub">Waiting for the host to begin round ${S.round + 1}…</p>`);
  openModal("scoring", `<h2>${over ? "Final scoring" : `Round ${sum.round} scored`}</h2>${win}<div class="scorewrap"><table class="score-table"><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table></div>
    <div class="modal-foot">${foot}<button class="btn" data-act="closeScoring">View the table</button></div>`);
}
function rulesHTML() {
  return `<h2>How to play</h2><div class="rules">
    <p><b>Goal.</b> Draft tiles onto your pattern lines, then move finished lines onto your wall. The game ends after the round in which anyone completes a horizontal row of the wall.</p>
    <p><b>On your turn</b> take <b>every</b> tile of one colour from one factory (the rest go to the centre), or every tile of one colour from the centre. The first player to take from the centre also takes the first-player tile onto their floor line.</p>
    <p><b>Place them</b> on one pattern line. A line holds one colour, and not a colour already on that row of your wall. Tiles that do not fit fall to the floor line. You may also drop them all straight onto the floor.</p>
    <p><b>When the market is empty</b>, each full pattern line moves one tile to its matching wall space; the rest of that line goes to the lid. Lines that are not full stay for next round.</p>
    <h3>Scoring</h3><ul>
    <li>A tile with no neighbours scores 1. Otherwise score 1 per tile in the horizontal run it joins and 1 per tile in the vertical run.</li>
    <li>Floor line: −1, −1, −2, −2, −2, −3, −3. Your score never goes below 0.</li>
    <li>End of game: +2 per complete row, +7 per complete column, +10 per colour with all five placed.</li>
    <li>Ties are broken by the most complete rows; if still tied, the win is shared.</li></ul></div>
    <div class="modal-foot"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
}

// ---------- input ----------
function syncSound() { $("#soundBtn").textContent = soundOn() ? "Sound on" : "Sound off"; $("#soundBtn").setAttribute("aria-pressed", String(soundOn())); }
document.addEventListener("click", (e) => {
  const tb = e.target.closest("[data-tab]"); if (tb) return setTab(tb.dataset.tab);
  const tl = e.target.closest("[data-src] .tl[data-c]");
  if (tl && myTurn()) {
    const src = tl.closest("[data-src]").dataset.src, c = tl.dataset.c;
    pick = pick && pick.src === src && pick.color === c ? null : { src, color: c };
    sfx("pick"); return render();
  }
  const pl = e.target.closest("[data-place]");
  if (pl && pick) {
    const line = pl.dataset.place === "floor" ? "floor" : Number(pl.dataset.place);
    send({ type: "take", src: pick.src === "centre" ? "centre" : Number(pick.src), color: pick.color, line });
    pick = null; return;
  }
  const ab = e.target.closest("[data-addbot]");
  if (ab) return ab.disabled || send({ type: "addBot", level: ab.dataset.addbot });
  const rb = e.target.closest("[data-rmbot]");
  if (rb) return send({ type: "removeBot", seat: Number(rb.dataset.rmbot) });
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "closeModal") closeModal();
  else if (a === "closeScoring") { dismissed = S.phase + S.round; closeModal(); }
  else if (a === "retake") { closeModal(); connect(); }
  else send({ type: a });
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-src] .tl")) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape") { if (modalKind === "rules") closeModal(); else if (pick) { pick = null; render(); } }
});
$("#rulesBtn").onclick = () => openModal("rules", rulesHTML());
$("#soundBtn").onclick = () => { toggleSound(); syncSound(); };
$("#startBtn").onclick = () => send({ type: "start" });
$("#copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText($("#shareLink").value); $("#copyBtn").textContent = "Copied!"; } catch { $("#shareLink").select(); }
  setTimeout(() => { $("#copyBtn").textContent = "Copy invite"; }, 1500);
};
$("#chatForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("#chatInput").value.trim();
  if (!text) return;
  send({ type: "chat", text }); $("#chatInput").value = "";
});
boot();
