// Cryptid — table client. Renders server state, animates new pieces, and drives cube/question/search choices.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TERR = { water: "Water", mountain: "Mountain", forest: "Forest", swamp: "Swamp", desert: "Desert" };

let S = null, ws = null, seat = null, lastSeq = 0, first = true, retry = 0, sel = null, mapKey = "", dismissed = false;
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, nudgeAt = 0, retryT = 0, lastMsg = Date.now();
let showMine = false;
try { showMine = localStorage.getItem("cryptid-shade") === "1"; } catch {}
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

// ---------- seat & connection ----------
const seatKey = (code) => "cryptid-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message), "bad");
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Tabs in the same browser share one seat; use a private window or another browser for a second player.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => {
  if (!seat || ws?.readyState !== 1) return;
  ws.send("ping");
  setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000);
}, 15000);
function resync() { if (!seat || document.hidden) return; if (!ws || ws.readyState > 1) connect(); else if (ws.readyState === 1) ws.send(JSON.stringify({ type: "sync" })); }
document.addEventListener("visibilitychange", resync); window.addEventListener("online", resync); window.addEventListener("pageshow", resync);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };

async function boot() {
  syncSound();
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  show("home"); $("#nameInput").value = localStorage.getItem("cryptid-name") || ""; $("#codeInput").value = room; syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the expedition" : "Start an expedition"; };
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeatBtn(); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  $("#homeErr").textContent = "";
  if (code && code.length !== 4) return ($("#homeErr").textContent = "Expedition codes are 4 letters.");
  localStorage.setItem("cryptid-name", name); $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; }

// ---------- state ----------
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const who = (i) => `<b style="color:${S.players[i]?.color}">${pname(i)}</b>`;
const actor = () => S.phase === "setup" ? S.turn : S.phase === "play" ? (S.penalty ?? S.search?.redo ?? S.turn) : -1;
const mode = () => {
  if (S.phase === "setup") return S.turn === S.you ? "setupCube" : "wait";
  if (S.phase !== "play") return "over";
  if (S.penalty === S.you) return "penaltyCube";
  if (S.search?.redo === S.you) return "searchDisc";
  if (S.penalty == null && !S.search && S.turn === S.you) return "turn";
  return "wait";
};
const hasCube = (i) => S.pieces[i].some((p) => p.k === "cube");
const hasPiece = (i, pi) => S.pieces[i].some((p) => p.p === pi);

function onState(next) {
  const prev = S;
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; lastSeq = 0; }
  if (prev?.phase !== S.phase) sel = null;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to === S.you) { sfx("bell"); toast(`${who(S.nudge.from)} nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""} — it's your move.`); shake($("#game")); }
  }
  lastNudge = nid;
  const cid = S.chat?.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  render();
  const evs = S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  if (!first) animate(evs, prev);
  first = false;
}

// ---------- animation ----------
function animate(evs, prev) {
  let delay = 0;
  for (const e of evs) {
    const at = delay;
    if (e.t === "piece") { setTimeout(() => dropPiece(e), at); delay += e.why === "search" ? 420 : 120; }
    else if (e.t === "question") { setTimeout(() => sfx("ask"), at); }
    else if (e.t === "search") { setTimeout(() => { sfx("search"); ripple(e.at); }, at); delay += 350; }
    else if (e.t === "owe" && e.by === S.you) setTimeout(() => toast("Someone said no — now place one of <b>your</b> cubes where your clue rules the habitat out.", "bad"), at + 200);
    else if (e.t === "found") setTimeout(() => { sfx("found"); banner("FOUND IT", `${pname(e.by)} tracked down the cryptid`); revealHabitat(); }, at + 300);
    else if (e.t === "start") setTimeout(() => { sfx("page"); banner("THE HUNT BEGINS", "Each expert places two cubes where the creature is not"); }, at);
  }
  const wasMine = prev && prev.phase !== "lobby" && (() => { const p = S; S = prev; const r = mode(); S = p; return r; })();
  const now = mode();
  if (now !== "wait" && now !== "over" && wasMine !== now) sfx("turn", delay + 150);
}
function dropPiece(e) {
  const g = document.querySelector(`.hx[data-i="${e.at}"] .pcs`); if (!g) return;
  const last = g.lastElementChild; if (!last) return;
  last.classList.remove("new"); void last.getBBox?.(); last.classList.add("new");
  sfx(e.k === "cube" ? "cube" : "disc");
}
function ripple(i) {
  const [x, y] = MAP_GEO.center(i), layer = $("#pawnLayer"); if (!layer) return;
  const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", 10); c.setAttribute("class", "ripple");
  layer.append(c); setTimeout(() => c.remove(), 1400);
}
function revealHabitat() { document.querySelector(`.hx[data-i="${S.habitat}"]`)?.classList.add("habitat"); }
function banner(big, small) {
  const b = $("#banner"); $("#bannerBig").textContent = big; $("#bannerSmall").innerHTML = small;
  b.hidden = false; b.classList.remove("go"); void b.offsetWidth; b.classList.add("go");
  clearTimeout(banner.t); banner.t = setTimeout(() => { b.hidden = true; }, 2300);
}
function toast(msg, kind = "") {
  const t = document.createElement("div"); t.className = "toast " + kind; t.innerHTML = msg; $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), 4200); setTimeout(() => t.remove(), 4700);
}
function shake(el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }

// ---------- rendering ----------
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); closeModal(); mapKey = ""; dismissed = false; return; }
  show("game");
  $("#roomTag").textContent = `Expedition ${S.code} · ${S.players.length} experts${S.options.advanced ? " · advanced" : ""}`;
  renderMap(); renderClue(); renderNow(); renderPlayers(); renderLog(); renderChat();
  if (S.phase === "over" && !dismissed) setTimeout(() => { if (S.phase === "over" && !dismissed) openModal(resultHTML()); }, first ? 0 : 2400);
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--pc:${p.color}" class="${p.online ? "" : "off"}">${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? '<span class="tag">Leader</span>' : ""}</li>`).join("")
    + Array.from({ length: 5 - S.players.length }, () => '<li class="empty">Open seat</li>').join("");
  $("#advInput").checked = S.options.advanced; $("#advInput").disabled = !S.isHost;
  $("#startBtn").hidden = !S.isHost; $("#startBtn").disabled = S.players.length < 3;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 3 ? "Cryptid needs 3 to 5 players. Share the invite." : "Everyone here? Set out when ready.") : "Waiting for the expedition leader to set out…";
}
function renderMap() {
  const svg = $("#map"), key = JSON.stringify(S.map.structures) + S.map.terrain.join("");
  if (key !== mapKey) {
    mapKey = key; svg.setAttribute("viewBox", MAP_GEO.VB.join(" ")); svg.innerHTML = drawMap(S.map);
    $("#legend").innerHTML = Object.entries(TERR).map(([k, v]) => `<span><i class="sw t-${k}"></i>${v}</span>`).join("")
      + '<span><i class="sw terr bear"></i>Bear territory</span><span><i class="sw terr cougar"></i>Cougar territory</span><span><svg viewBox="-12 -14 24 26" class="lg"><polygon points="-4,-12 4,-12 10,-6 10,4 4,10 -4,10 -10,4 -10,-6"/></svg>Standing stone</span><span><svg viewBox="-13 -14 26 26" class="lg"><polygon points="0,-13 12,9 -12,9"/></svg>Abandoned shack</span>'
      + '<span><i class="sw cubei"></i>Cube: <i>not</i> here</span><span><i class="sw disci"></i>Disc: <i>could</i> be here</span>';
  }
  const m = mode(), mine = new Set(S.mySpaces), cubeOk = new Set(S.myCubeSpaces);
  const placing = m === "setupCube" || m === "penaltyCube";
  document.querySelectorAll(".hx").forEach((g) => {
    const i = Number(g.dataset.i), pcs = g.querySelector(".pcs"), sig = JSON.stringify(S.pieces[i]);
    if (pcs.dataset.sig !== sig) { pcs.dataset.sig = sig; pcs.innerHTML = piecesSVG(S.pieces[i], S.players); }
    g.classList.toggle("sel", sel === i);
    g.classList.toggle("mine", showMine && mine.has(i));
    g.classList.toggle("blocked", hasCube(i) && (m === "turn" || m === "searchDisc"));
    g.classList.toggle("dim", placing ? !cubeOk.has(i) : m === "searchDisc" ? !(mine.has(i) && !hasCube(i) && !hasPiece(i, S.you)) : false);
    g.classList.toggle("habitat", S.phase === "over" && S.habitat === i);
  });
  $("#pawnLayer").innerHTML = S.pawn != null && S.phase === "play" ? `<g transform="translate(${MAP_GEO.center(S.pawn).map((n) => n.toFixed(1)).join(" ")})">${PAWN}</g>` : "";
  $("#mapBox").classList.toggle("placing", placing);
}
function renderClue() {
  $("#clueText").textContent = S.myClue?.text ?? "—";
  $("#showMine").checked = showMine;
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function renderNow() {
  const m = mode(), st = $("#status"), el = $("#actions"), title = $("#nowTitle");
  const where = sel != null ? `<span class="where">${spaceName(sel)}</span>` : "";
  el.innerHTML = ""; $("#nowCard")?.classList.remove("pulse");
  const card = st.closest(".now"); card.classList.toggle("pulse", m !== "wait" && m !== "over");
  if (m === "setupCube") {
    title.textContent = `Setup · your cube (${S.players.length * 2 - S.setupLeft + 1} of ${S.players.length * 2})`;
    st.innerHTML = "Place a cube on a space where your clue says the creature <b>cannot</b> be. Faded spaces are ruled out. Pick somewhere that won't give your clue away.";
    el.innerHTML = `${where}<button class="btn primary" data-act="cube" ${sel != null && S.myCubeSpaces.includes(sel) ? "" : "disabled"}>Place cube here</button>`;
  } else if (m === "penaltyCube") {
    title.textContent = "You owe a cube";
    st.innerHTML = "Someone placed a cube on your turn, so you must place one of yours on a space your clue rules out.";
    el.innerHTML = `${where}<button class="btn primary" data-act="cube" ${sel != null && S.myCubeSpaces.includes(sel) ? "" : "disabled"}>Place cube here</button>`;
  } else if (m === "searchDisc") {
    title.textContent = "Search · place your disc";
    st.innerHTML = "You already had a disc on that space. Put a disc on another space your clue allows.";
    el.innerHTML = `${where}<button class="btn primary" data-act="searchDisc" ${sel != null && S.mySpaces.includes(sel) && !hasCube(sel) && !hasPiece(sel, S.you) ? "" : "disabled"}>Place disc here</button>`;
  } else if (m === "turn") {
    title.textContent = "Your turn";
    if (sel == null) st.innerHTML = "Pick a space on the map, then <b>question</b> one expert about it or <b>search</b> it.";
    else if (hasCube(sel)) st.innerHTML = "That space holds a cube — no one may question or search it.";
    else {
      st.innerHTML = `Could the creature be at ${spaceName(sel)}?`;
      const qs = S.players.map((p, i) => i === S.you ? "" : `<button class="btn ask" style="--pc:${p.color}" data-act="question" data-target="${i}" ${hasPiece(sel, i) ? 'disabled title="They already have a piece here"' : ""}>Ask ${esc(p.name)}</button>`).join("");
      const can = S.mySpaces.includes(sel);
      el.innerHTML = `<div class="asks">${qs}</div><button class="btn primary" data-act="search" ${can ? "" : 'disabled title="Your own clue rules this space out"'}>Search here<small>${can ? "everyone answers in turn — all discs wins" : "your clue rules this space out"}</small></button>`;
    }
  } else if (m === "over") {
    title.textContent = "Expedition over";
    st.innerHTML = `${who(S.winner)} found the cryptid.`;
    el.innerHTML = `<button class="btn" data-act="results">See everyone's clues</button>`;
  } else {
    const a = actor();
    title.textContent = "Waiting";
    st.innerHTML = S.phase === "setup" ? `${who(a)} is placing a setup cube.` : S.penalty != null ? `${who(a)} owes a cube.` : `${who(a)} is taking a turn.`;
  }
  const w = actor(), n = $("#nudge");
  if (w < 0 || w === S.you || S.you < 0 || S.phase === "over") { n.innerHTML = ""; return; }
  const nd = S.nudge, mine = nd && nd.from === S.you && nd.to === w && Date.now() - nudgeAt < 2000;
  n.innerHTML = `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${nd.count}</span>` : ""}</button>`;
}
function spaceName(i) {
  const t = S.map.terrain[i], a = S.map.animal[i], st = S.map.structures.find((s) => s.at === i);
  return `${TERR[t].toLowerCase()} (${String.fromCharCode(65 + (i % 12))}${Math.floor(i / 12) + 1})${a ? `, ${a} territory` : ""}${st ? `, ${st.colour} ${st.type === "stone" ? "standing stone" : "shack"}` : ""}`;
}
function renderPlayers() {
  const a = actor();
  $("#players").innerHTML = S.players.map((p, i) => `<li class="${i === a ? "turn" : ""} ${p.online ? "" : "off"}" style="--pc:${p.color}"><i class="dot"></i><b>${esc(p.name)}${i === S.you ? " (you)" : ""}</b>
    <span title="cubes placed"><i class="mini cubei"></i>${p.cubes}</span><span title="discs placed"><i class="mini disci"></i>${p.discs}</span></li>`).join("");
}
function logLine(e) {
  switch (e.t) {
    case "start": return `<b>The expedition sets out.</b> ${who(e.by)} places the first cube.`;
    case "question": return `${who(e.by)} asked ${who(e.to)} about ${spaceName(e.at)}.`;
    case "piece": return e.why === "setup" ? `${who(e.by)} placed a setup cube on ${spaceName(e.at)}.`
      : e.why === "penalty" ? `${who(e.by)} placed a cube on ${spaceName(e.at)}.`
      : `${who(e.by)} placed a <b>${e.k === "cube" ? "cube — not there" : "disc — could be"}</b>.`;
    case "search": return `${who(e.by)} <b>searched</b> ${spaceName(e.at)}.`;
    case "owe": return `${who(e.by)} must place a cube.`;
    case "found": return `<b>${pname(e.by)} found the cryptid!</b>`;
    case "turn": return "";
    default: return "";
  }
}
const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 48;
function renderLog() {
  const fresh = !LOG.length;
  for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  if (LOG.length > 500) LOG.splice(0, LOG.length - 500);
  const el = $("#log"), stick = fresh || atBottom(el);
  el.innerHTML = LOG.map((e) => { const l = logLine(e); if (!l) return ""; const p = e.by != null && e.t !== "start" && S.players[e.by]; return p ? `<li class="pl" style="--pc:${p.color}">${l}</li>` : `<li>${l}</li>`; }).join("");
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

// ---------- map hover ----------
$("#map").addEventListener("pointermove", (e) => {
  const g = e.target.closest?.(".hx"), tip = $("#maptip");
  if (!g || !S?.map || e.pointerType === "touch") { tip.hidden = true; return; }
  const i = Number(g.dataset.i), pcs = S.pieces[i];
  tip.innerHTML = `<b>${spaceName(i)}</b>${pcs.length ? pcs.map((p) => `<span style="--pc:${S.players[p.p].color}"><i class="${p.k === "cube" ? "cubei" : "disci"} mini"></i>${pname(p.p)}: ${p.k === "cube" ? "not here" : "could be here"}</span>`).join("") : "<span class='muted'>No pieces yet</span>"}${showMine || S.phase === "over" ? "" : ""}`;
  const box = $("#mapBox").getBoundingClientRect(); tip.hidden = false;
  let x = e.clientX - box.left + 16, y = e.clientY - box.top + 16;
  if (x + tip.offsetWidth > box.width) x = e.clientX - box.left - tip.offsetWidth - 12;
  if (y + tip.offsetHeight > box.height) y = e.clientY - box.top - tip.offsetHeight - 12;
  tip.style.left = x + "px"; tip.style.top = y + "px";
});
$("#map").addEventListener("pointerleave", () => { $("#maptip").hidden = true; });

// ---------- modals ----------
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
function resultHTML() {
  return `<h2>${S.winner === S.you ? "You found it!" : `${esc(S.players[S.winner].name)} found the cryptid`}</h2>
    <p class="sub">The habitat was ${spaceName(S.habitat)}. Here is what everyone knew:</p>
    <ul class="clues">${S.players.map((p, i) => `<li style="--pc:${p.color}"><b>${esc(p.name)}${i === S.winner ? " ★" : ""}</b><span>${esc(p.clue)}</span></li>`).join("")}</ul>
    <div class="modal-foot">${S.isHost ? '<button class="btn primary" data-act="rematch">New expedition</button>' : '<p class="sub">The leader can start a new expedition.</p>'}<button class="btn" data-act="closeModal">View the map</button></div>`;
}
function rulesHTML() {
  return `<h2>How to play</h2><div class="rules">
    <p><b>Goal.</b> Every expert holds one secret clue. Together the clues point to exactly one space: the creature's habitat. Be the first to search it.</p>
    <p><b>Pieces.</b> A <b>cube</b> means "not here, by my clue". A <b>disc</b> means "could be here". Pieces never leave the map, and no one may question, search or place on a space that holds a cube.</p>
    <p><b>Setup.</b> In turn order, each expert places a cube on a space their clue rules out, until everyone has placed two.</p>
    <p><b>Your turn: question.</b> Pick any space and ask one expert. The table answers for them honestly — a disc if it fits their clue, a cube if not. If you get a cube, you must place one of your own cubes somewhere your clue rules out.</p>
    <p><b>Your turn: search.</b> Pick a space your own clue allows. You place a disc, then every other expert answers in order. The first cube stops the search and you owe a cube. If everyone places a disc, you've found the cryptid and win.</p>
    <h3>Clue types</h3><ul>
    <li>On one of two terrains · within 1 space of a terrain · within 1 space of either animal territory</li>
    <li>Within 2 spaces of a standing stone / abandoned shack · within 2 spaces of bear / cougar territory</li>
    <li>Within 3 spaces of a white / green / blue${S?.options?.advanced ? " / black" : ""} structure</li>
    ${S?.options?.advanced ? "<li><b>Advanced:</b> any of these may be negated — the habitat is <i>not</i> there.</li>" : ""}
    <li>A space counts as zero spaces from itself.</li></ul>
    <p class="sub">The map is randomly generated for each game.</p></div>
    <div class="modal-foot"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
}

// ---------- input ----------
function syncSound() { $("#soundBtn").textContent = soundOn() ? "Sound on" : "Sound off"; }
document.addEventListener("click", (e) => {
  const tb = e.target.closest("[data-tab]"); if (tb) return setTab(tb.dataset.tab);
  const hx = e.target.closest(".hx");
  if (hx && S?.phase !== "over") { const i = Number(hx.dataset.i); sel = sel === i ? null : i; sfx("tick"); renderMap(); renderNow(); return; }
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "cube") { send({ type: S.phase === "setup" ? "setupCube" : "penaltyCube", at: sel }); sel = null; }
  else if (a === "question") { send({ type: "question", at: sel, target: Number(b.dataset.target) }); sel = null; }
  else if (a === "search") { send({ type: "search", at: sel }); sel = null; }
  else if (a === "searchDisc") { send({ type: "searchDisc", at: sel }); sel = null; }
  else if (a === "results") { dismissed = false; openModal(resultHTML()); }
  else if (a === "closeModal") { dismissed = true; closeModal(); }
  else if (a === "retake") { closeModal(); connect(); }
  else send({ type: a });
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#modal").hidden) { dismissed = true; closeModal(); } else if (sel != null) { sel = null; render(); } } });
$("#showMine").addEventListener("change", (e) => { showMine = e.target.checked; try { localStorage.setItem("cryptid-shade", showMine ? "1" : "0"); } catch {} renderMap(); });
$("#rulesBtn").onclick = () => openModal(rulesHTML());
$("#soundBtn").onclick = () => { toggleSound(); syncSound(); };
$("#advInput").onchange = (e) => send({ type: "option", advanced: e.target.checked });
$("#startBtn").onclick = () => send({ type: "start" });
$("#copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText($("#shareLink").value); $("#copyBtn").textContent = "Copied!"; } catch { $("#shareLink").select(); }
  setTimeout(() => { $("#copyBtn").textContent = "Copy invite"; }, 1500);
};
$("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const t = $("#chatInput").value.trim(); if (!t) return; send({ type: "chat", text: t }); $("#chatInput").value = ""; });
boot();
