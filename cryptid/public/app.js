// Cryptid: table client. Keeps the socket, renders the journal HUD from server state, and hands the
// map and each batch of events to the 3D Lantern table (scene.js).
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TERR = { water: "Water", mountain: "Mountain", forest: "Forest", swamp: "Swamp", desert: "Desert" };
const NUDGE_WINDOW = 1500;
const MAX_RETRIES = 6;

let S = null, ws = null, seat = null, lastSeq = 0, first = true, retry = 0, sel = null, dismissed = false;
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, retryT = 0, retryPaused = false, lastMsg = Date.now();
let table = null, tableKey = "", myNudge = { n: 0, at: 0, t: 0 };
let showMine = false;
try { showMine = localStorage.getItem("cryptid-shade") === "1"; } catch {}
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

// ---------- seat & connection ----------
const seatKey = (code) => "cryptid-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(j.error || "Something went wrong."), { status: r.status });
  return j;
}
const seatExpired = (err) => [403, 404, 410].includes(err.status);
function enter(j) {
  seat = j; room = j.code; retry = 0; retryPaused = false;
  localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect();
}
function endSeat() {
  localStorage.removeItem(seatKey(room));
  seat = null; ws = null;
  clearTimeout(retryT); retryT = 0;
  room = ""; S = null;
  history.replaceState(null, "", "/");
  dropTable(); closeModal();
  showHome("This expedition has closed. Start or join another table.");
}
function retrySocket(sock) {
  if (!seat || ws !== sock || retryPaused || retryT || document.hidden) return;
  if (retry >= MAX_RETRIES) {
    retryPaused = true;
    openModal('<h2>Connection lost</h2><p>Reconnect to your expedition when you are online.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Try again</button></div>');
    return;
  }
  const checkSeat = retry === 0;
  retryT = setTimeout(async () => {
    retryT = 0;
    const current = seat;
    if (!current || ws !== sock || retryPaused || document.hidden) return;
    retry++;
    if (checkSeat) {
      try { await post("/api/" + current.code + "/resume", { token: current.token }); }
      catch (err) {
        if (seat === current && ws === sock && seatExpired(err)) return endSeat();
      }
    }
    if (seat === current && ws === sock && !retryPaused && !document.hidden) connect();
  }, Math.min(8000, 600 * 2 ** retry));
}
function connect() {
  clearTimeout(retryT); retryT = 0;
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { lastMsg = Date.now(); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") { retry = 0; onState(m.state); } else if (m.type === "error") toast(esc(m.message), "bad");
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) {
      retryPaused = true;
      return openModal('<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Tabs in the same browser share one seat.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>');
    }
    if (e.code === 4002 || e.code === 4003) return endSeat();
    retrySocket(sock);
  };
}
setInterval(() => {
  const sock = ws;
  if (!seat || sock?.readyState !== 1) return;
  sock.send("ping");
  setTimeout(() => { if (ws === sock && sock.readyState === 1 && Date.now() - lastMsg > 12000) sock.close(); }, 6000);
}, 15000);
function resync() { if (!seat || document.hidden) return; if (!ws || ws.readyState > 1) retrySocket(ws); else if (ws.readyState === 1) ws.send(JSON.stringify({ type: "sync" })); }
document.addEventListener("visibilitychange", resync); window.addEventListener("online", resync); window.addEventListener("pageshow", resync);
window.addEventListener("pagehide", (e) => { if (!e.persisted) dropTable(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };

async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) {
    try { return enter(await post("/api/" + room + "/resume", { token })); }
    catch (err) {
      if (seatExpired(err)) {
        localStorage.removeItem(seatKey(room));
        room = ""; history.replaceState(null, "", "/");
      }
      return showHome(err.message);
    }
  }
  showHome();
}
function showHome(error = "") {
  show("home"); $("#nameInput").value = localStorage.getItem("cryptid-name") || "";
  $("#codeInput").value = room; $("#homeErr").textContent = error; syncSeatBtn();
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
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; document.body.dataset.screen = id; window.ambience?.(id === "game"); }

// ---------- state ----------
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const who = (i) => `<b class="pn" style="--pc:${S.players[i]?.color}">${pname(i)}</b>`;
const actor = () => LanternTable.actorOf(S);
const modeOf = (s) => {
  if (s.phase === "setup") return s.turn === s.you ? "setupCube" : "wait";
  if (s.phase !== "play") return "over";
  if (s.penalty === s.you) return "penaltyCube";
  if (s.search?.redo === s.you) return "searchDisc";
  if (s.penalty == null && !s.search && s.turn === s.you) return "turn";
  return "wait";
};
const mode = () => modeOf(S);
const hasCube = (i) => S.pieces[i].some((p) => p.k === "cube");
const hasPiece = (i, pi) => S.pieces[i].some((p) => p.p === pi);
const discOk = (i) => S.mySpaces.includes(i) && !hasCube(i) && !hasPiece(i, S.you);

function onState(next) {
  const prev = S;
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; lastSeq = 0; }
  if (prev?.phase !== S.phase) sel = null;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge && S.nudge.to === S.you) {
    sfx("bell"); toast(`${who(S.nudge.from)} nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}. It's your move.`, "nudge");
    shake($("#hud")); table?.shake();
  }
  lastNudge = nid;
  const cid = S.chat?.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  const evs = first ? [] : S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  render(evs, prev);
  first = false;
}

// ---------- the 3D table ----------
const mapKey = (s) => s.map ? JSON.stringify(s.map.structures) + s.map.terrain.join("") + s.players.length : "";
// A canvas whose context was force-lost cannot host a new renderer, so each table gets a fresh canvas.
function dropTable() { if (!table) return; table.destroy(); table = null; tableKey = ""; const c = $("#stage"); c.replaceWith(c.cloneNode(false)); }
function syncTable(evs, prev) {
  const key = mapKey(S);
  let batch = evs.length > 14 ? [] : evs;
  if (key !== tableKey) {
    dropTable();
    table = LanternTable.create($("#stage"), { onPick, onHover, onBeat });
    tableKey = key;
    const started = evs.some((e) => e.t === "start");
    table.load(S, started ? "full" : "short");
    batch = evs.filter((e) => e.t === "start");
  }
  syncView();
  requestAnimationFrame(syncFrame);
  const wasMine = prev && prev.phase !== "lobby" ? modeOf(prev) : null;
  table.update(S, batch).then(() => {
    const now = mode();
    if (now !== "wait" && now !== "over" && wasMine !== now) sfx("turn");
    if (S.phase === "over" && !dismissed && $("#modal").hidden) openModal(resultHTML());
  });
}
function syncView() {
  if (!table) return;
  const m = mode();
  const dim = m === "setupCube" || m === "penaltyCube" ? new Set(S.myCubeSpaces) : m === "searchDisc" ? new Set(S.mySpaces.filter(discOk)) : null;
  table.setView({ sel, dim, mine: showMine && S.phase !== "over" ? new Set(S.mySpaces) : null, interactive: S.phase !== "over" });
}
// The board fits into whatever the journal and team panels leave free.
function syncFrame() {
  if (!table || $("#game").hidden) return;
  const W = innerWidth, H = innerHeight, j = $("#journal").getBoundingClientRect(), t = $("#players").getBoundingClientRect(), top = $("#topBar").getBoundingClientRect();
  const sheet = j.top > H * 0.3;
  table.setFrame(sheet ? { left: 0, top: Math.max(top.bottom, t.bottom) + 4, right: W, bottom: j.top - 4 } : { left: t.right + 8, top: top.bottom, right: j.left - 8, bottom: H - 8 });
}
addEventListener("resize", () => requestAnimationFrame(syncFrame));
if (window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(syncFrame)); ro.observe($("#journal")); ro.observe($("#players")); }
function onPick(i) {
  if (!S || S.phase === "over") return;
  sel = i == null || sel === i ? null : i;
  sfx("tick"); syncView(); renderNow();
}
function onHover(i, x, y) {
  const tip = $("#maptip");
  if (i < 0 || !S?.map) { tip.hidden = true; return; }
  const pcs = S.pieces[i];
  tip.innerHTML = `<b>${spaceName(i)}</b>${pcs.length ? pcs.map((p) => `<span style="--pc:${S.players[p.p].color}"><i class="${p.k === "cube" ? "cubei" : "disci"} mini"></i>${pname(p.p)}: ${p.k === "cube" ? "not here" : "could be here"}</span>`).join("") : "<span class='muted'>No pieces yet</span>"}`;
  tip.hidden = false;
  let tx = x + 18, ty = y + 18;
  if (tx + tip.offsetWidth > innerWidth - 8) tx = x - tip.offsetWidth - 14;
  if (ty + tip.offsetHeight > innerHeight - 8) ty = y - tip.offsetHeight - 14;
  tip.style.left = tx + "px"; tip.style.top = ty + "px";
}
// Fired by the table when an event's animation reaches its moment.
function onBeat(e) {
  if (e.t === "start") { sfx("page"); banner("THE HUNT BEGINS", "Each expert places two cubes where the creature is not"); }
  else if (e.t === "question") sfx("ask");
  else if (e.t === "owe" && e.by === S.you) toast("Someone said no. Place one of <b>your</b> cubes on a space your clue rules out.", "bad");
  else if (e.t === "redo" && e.by === S.you) toast("You already had a disc there. Put a disc on another space your clue allows.");
  else if (e.t === "found") banner("FOUND IT", `${pname(e.by)} tracked down the cryptid`);
}

function banner(big, small) {
  const b = $("#banner"); $("#bannerBig").textContent = big; $("#bannerSmall").innerHTML = small;
  b.hidden = false; b.classList.remove("go"); void b.offsetWidth; b.classList.add("go");
  clearTimeout(banner.t); banner.t = setTimeout(() => { b.hidden = true; }, 2800);
}
function toast(msg, kind = "") {
  const t = document.createElement("div"); t.className = "toast " + kind; t.innerHTML = msg; $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), 4200); setTimeout(() => t.remove(), 4700);
}
function shake(el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }

// ---------- rendering ----------
function render(evs = [], prev = null) {
  if (!S) return;
  if (S.phase === "lobby") { dropTable(); show("lobby"); renderLobby(); closeModal(); dismissed = false; return; }
  show("game");
  $("#roomTag").textContent = `Expedition ${S.code} · ${S.players.length} experts${S.options.advanced ? " · advanced" : ""}`;
  renderClue(); renderNow(); renderPlayers(); renderLog(); renderChat(); renderLegend(); syncKey();
  syncTable(evs, prev);
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--pc:${p.color}" class="${p.online ? "" : "off"}"><i class="lamp"></i>${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? '<span class="tag">Leader</span>' : ""}</li>`).join("")
    + Array.from({ length: 5 - S.players.length }, () => '<li class="empty">Open seat</li>').join("");
  $("#advInput").checked = S.options.advanced; $("#advInput").disabled = !S.isHost;
  $("#startBtn").hidden = !S.isHost; $("#startBtn").disabled = S.players.length < 3;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 3 ? "Cryptid needs 3 to 5 players. Share the invite." : "Everyone here? Set out when ready.") : "Waiting for the expedition leader to set out…";
}
let legendKey = "";
function renderLegend() {
  const key = String(S.options.advanced);
  if (key === legendKey) return; legendKey = key;
  const sw = (k) => `<span><i class="sw t-${k}"></i>${TERR[k]}</span>`;
  const st = (cls) => `<i class="st ${cls}"></i>`;
  $("#legend").innerHTML = `<small>Key</small><div class="lg-grid">${Object.keys(TERR).map(sw).join("")}
    <span><i class="sw terr bear"></i>Bear territory</span><span><i class="sw terr cougar"></i>Cougar territory</span>
    <span>${st("stone")}Standing stone</span><span>${st("shack")}Abandoned shack</span>
    <span class="cols"><i class="dot c-white"></i><i class="dot c-green"></i><i class="dot c-blue"></i>${S.options.advanced ? '<i class="dot c-black"></i>' : ""}Structure colours</span>
    <span><i class="cubei mini"></i>Cube: <i>not</i> here</span><span><i class="disci mini"></i>Disc: <i>could</i> be here</span></div>`;
}
function renderClue() {
  $("#clueText").textContent = S.myClue?.text ?? "—";
  $("#showMine").checked = showMine;
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function renderNow() {
  const m = mode(), st = $("#status"), el = $("#actions"), title = $("#nowTitle");
  const where = sel != null ? `<span class="where">${spaceName(sel)}</span>` : "";
  el.innerHTML = "";
  $("#nowCard").classList.toggle("pulse", m !== "wait" && m !== "over");
  if (m === "setupCube") {
    title.textContent = `Setup · your cube (${S.players.length * 2 - S.setupLeft + 1} of ${S.players.length * 2})`;
    st.innerHTML = "Place a cube on a space where your clue says the creature <b>cannot</b> be. Dimmed spaces are not allowed. Pick somewhere that won't give your clue away.";
    el.innerHTML = `${where}<button class="btn primary" data-act="cube" ${sel != null && S.myCubeSpaces.includes(sel) ? "" : "disabled"}>Place cube here</button>`;
  } else if (m === "penaltyCube") {
    title.textContent = "You owe a cube";
    st.innerHTML = "Someone placed a cube on your turn, so you must place one of yours on a space your clue rules out.";
    el.innerHTML = `${where}<button class="btn primary" data-act="cube" ${sel != null && S.myCubeSpaces.includes(sel) ? "" : "disabled"}>Place cube here</button>`;
  } else if (m === "searchDisc") {
    title.textContent = "Search · place your disc";
    st.innerHTML = "You already had a disc on that space. Put a disc on another space your clue allows.";
    el.innerHTML = `${where}<button class="btn primary" data-act="searchDisc" ${sel != null && discOk(sel) ? "" : "disabled"}>Place disc here</button>`;
  } else if (m === "turn") {
    title.textContent = "Your turn";
    if (sel == null) st.innerHTML = "Pick a space on the map, then <b>question</b> one expert about it or <b>search</b> it.";
    else if (hasCube(sel)) st.innerHTML = `${spaceName(sel)} holds a cube, so no one may question or search it.`;
    else {
      st.innerHTML = `Could the creature be at <b>${spaceName(sel)}</b>?`;
      const qs = S.players.map((p, i) => i === S.you ? "" : `<button class="btn ask" style="--pc:${p.color}" data-act="question" data-target="${i}" ${hasPiece(sel, i) ? 'disabled title="They already have a piece here"' : ""}>Ask ${esc(p.name)}</button>`).join("");
      const can = S.mySpaces.includes(sel);
      el.innerHTML = `<div class="asks">${qs}</div><button class="btn primary" data-act="search" ${can ? "" : 'disabled title="Your own clue rules this space out"'}>Search here<small>${can ? "everyone answers in turn; all discs wins" : "your clue rules this space out"}</small></button>`;
    }
  } else if (m === "over") {
    title.textContent = "Expedition over";
    st.innerHTML = `${who(S.winner)} found the cryptid at ${spaceName(S.habitat)}.`;
    el.innerHTML = `<button class="btn" data-act="results">See everyone's clues</button>`;
  } else {
    const a = actor();
    title.textContent = "Waiting";
    st.innerHTML = S.phase === "setup" ? `${who(a)} is placing a setup cube.` : S.penalty != null ? `${who(a)} owes a cube.` : S.search?.redo != null ? `${who(a)} is placing a search disc.` : `${who(a)} is taking a turn.`;
  }
  renderNudge();
}
function renderNudge() {
  const w = actor(), n = $("#nudge");
  if (w < 0 || w === S.you || S.you < 0 || S.phase === "over") { n.innerHTML = ""; return; }
  const live = Date.now() - myNudge.at < NUDGE_WINDOW && myNudge.to === w;
  n.innerHTML = `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${live ? `<span class="nudgecount" aria-hidden="true">&times;${myNudge.n}</span>` : ""}</button>`;
}
function spaceName(i) {
  const t = S.map.terrain[i], a = S.map.animal[i], st = S.map.structures.find((s) => s.at === i);
  return `${TERR[t].toLowerCase()} (${String.fromCharCode(65 + (i % 12))}${Math.floor(i / 12) + 1})${a ? `, ${a} territory` : ""}${st ? `, ${st.colour} ${st.type === "stone" ? "standing stone" : "shack"}` : ""}`;
}
function renderPlayers() {
  const a = actor();
  $("#players").innerHTML = S.players.map((p, i) => `<li class="${i === a ? "turn" : ""} ${p.online ? "" : "off"}" style="--pc:${p.color}"><i class="lamp"></i><b>${esc(p.name)}${i === S.you ? " (you)" : ""}</b>
    <span class="cnt"><span title="cubes placed"><i class="mini cubei"></i>${p.cubes}</span><span title="discs placed"><i class="mini disci"></i>${p.discs}</span></span></li>`).join("");
}
function logLine(e) {
  switch (e.t) {
    case "start": return `<b>The expedition sets out.</b> ${who(e.by)} ${e.by === S.you ? "place" : "places"} the first cube.`;
    case "question": return `${who(e.by)} asked ${who(e.to)} about ${spaceName(e.at)}.`;
    case "piece": return e.why === "setup" ? `${who(e.by)} placed a setup cube on ${spaceName(e.at)}.`
      : e.why === "penalty" ? `${who(e.by)} placed a cube on ${spaceName(e.at)}.`
      : `${who(e.by)} placed a <b>${e.k === "cube" ? "cube: not there" : "disc: could be"}</b>.`;
    case "search": return `${who(e.by)} <b>searched</b> ${spaceName(e.at)}.`;
    case "owe": return `${who(e.by)} must place a cube.`;
    case "found": return `<b>${pname(e.by)} found the cryptid!</b>`;
    default: return "";
  }
}
const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 48;
function renderLog() {
  const fresh = !LOG.length, before = logSeq;
  for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  if (LOG.length > 500) LOG.splice(0, LOG.length - 500);
  const el = $("#log"), stick = fresh || atBottom(el);
  el.innerHTML = LOG.map((e) => {
    const l = logLine(e); if (!l) return "";
    const p = e.by != null && e.t !== "start" && S.players[e.by], typed = !fresh && e.seq > before ? " typed" : "";
    return p ? `<li class="pl${typed}" style="--pc:${p.color}">${l}</li>` : `<li class="${typed}">${l}</li>`;
  }).join("");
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
    <p><b>Your turn: question.</b> Pick any space and ask one expert. The table answers for them honestly: a disc if it fits their clue, a cube if not. If you get a cube, you must place one of your own cubes somewhere your clue rules out.</p>
    <p><b>Your turn: search.</b> Pick a space your own clue allows. You place a disc, then every other expert answers in order. The first cube stops the search and you owe a cube. If everyone places a disc, you've found the cryptid and win.</p>
    <h3>Clue types</h3><ul>
    <li>On one of two terrains · within 1 space of a terrain · within 1 space of either animal territory</li>
    <li>Within 2 spaces of a standing stone / abandoned shack · within 2 spaces of bear / cougar territory</li>
    <li>Within 3 spaces of a white / green / blue${S?.options?.advanced ? " / black" : ""} structure</li>
    ${S?.options?.advanced ? "<li><b>Advanced:</b> any of these may be negated, meaning the habitat is <i>not</i> there.</li>" : ""}
    <li>A space counts as zero spaces from itself.</li></ul>
    <p class="sub">The map is randomly generated for each game. Hover a space (or tap it) to read its full description.</p></div>
    <div class="modal-foot"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
}

// ---------- input ----------
document.addEventListener("click", (e) => {
  const tb = e.target.closest("[data-tab]"); if (tb) return setTab(tb.dataset.tab);
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "cube") { send({ type: S.phase === "setup" ? "setupCube" : "penaltyCube", at: sel }); sel = null; }
  else if (a === "question") { send({ type: "question", at: sel, target: Number(b.dataset.target) }); sel = null; }
  else if (a === "search") { send({ type: "search", at: sel }); sel = null; }
  else if (a === "searchDisc") { send({ type: "searchDisc", at: sel }); sel = null; }
  else if (a === "results") { dismissed = false; openModal(resultHTML()); }
  else if (a === "closeModal") { dismissed = true; closeModal(); }
  else if (a === "retake") { closeModal(); retry = 0; retryPaused = false; connect(); }
  else if (a === "nudge") {
    const now = Date.now(), w = actor();
    myNudge = { n: now - myNudge.at < NUDGE_WINDOW && myNudge.to === w ? myNudge.n + 1 : 1, at: now, to: w };
    send({ type: "nudge" }); renderNudge();
    clearTimeout(myNudge.t); myNudge.t = setTimeout(() => S && renderNudge(), NUDGE_WINDOW + 20);
  }
  else send({ type: a });
  if (S && S.phase !== "lobby") { syncView(); renderNow(); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#modal").hidden) { dismissed = true; closeModal(); } else if (sel != null) { sel = null; syncView(); renderNow(); } } });
$("#showMine").addEventListener("change", (e) => { showMine = e.target.checked; try { localStorage.setItem("cryptid-shade", showMine ? "1" : "0"); } catch {} syncView(); });
$("#rulesBtn").onclick = () => openModal(rulesHTML());
const syncKey = () => $("#keyBtn").setAttribute("aria-expanded", String(getComputedStyle($("#legend")).display !== "none"));
$("#keyBtn").onclick = () => { document.body.classList.toggle("legend-flip"); syncKey(); };
addEventListener("resize", syncKey);
for (const [id, read, set] of [["soundVolume", effectsVolume, setEffectsVolume], ["ambienceVolume", ambienceVolume, setAmbienceVolume]]) {
  const slider = $("#" + id);
  slider.value = String(read());
  slider.setAttribute("aria-valuetext", slider.value + "%");
  slider.addEventListener("input", () => {
    set(slider.valueAsNumber);
    slider.setAttribute("aria-valuetext", slider.value + "%");
  });
}
$("#advInput").onchange = (e) => send({ type: "option", advanced: e.target.checked });
$("#startBtn").onclick = () => send({ type: "start" });
$("#copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText($("#shareLink").value); $("#copyBtn").textContent = "Copied!"; } catch { $("#shareLink").select(); }
  setTimeout(() => { $("#copyBtn").textContent = "Copy invite"; }, 1500);
};
$("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const t = $("#chatInput").value.trim(); if (!t) return; send({ type: "chat", text: t }); $("#chatInput").value = ""; });
boot();
