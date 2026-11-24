// Dutch Blitz client. S is the server's latest word. Your own plays apply at once on top of S (the `pending` list) and
// fall away when the server confirms them, or snap back if it refuses them because someone else got there first.
import { DECKS, MIN_PLAYERS, MAX_PLAYERS, moveError, applyMove, dutchTarget, fitsDutch, fitsPost, valueOf, setsFor } from "./rules.js";
import { spriteSVG, cardHTML, backHTML, motifSVG, figureSVG, SEAT, SUIT, cardLabel } from "./art.js";

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const IDLE = 20000, TARGETS = [50, 75, 100, 150];
const seatKey = (c) => "db-seat-" + c;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
let seat = null, ws = null, S = null, ack = 0, nseq = 0, offset = 0, lastSeq = 0, lastNudge = 0, pending = [];
let sel = null, drag = null, resultsAt = 0, overShown = -1, idleKey = "", pingTimer = 0, retry = 0, hideResults = false;
let soundOn = localStorage.getItem("db-sound") !== "off";

const serverNow = () => Date.now() + offset;
const me = () => S?.players[S.you];
const seatColor = (p) => SEAT[p.deck] ?? SEAT[0];
const inviteURL = () => new URL("/?room=" + (S?.code ?? room), location.origin).href;

// ---------- sound ----------
let ac = null;
function tone(f, at = 0, dur = 0.12, type = "triangle", vol = 0.08) {
  if (!soundOn) return;
  try {
    ac ??= new AudioContext();
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch {}
}
const sfx = {
  play: () => { tone(660, 0, 0.07, "square", 0.04); tone(990, 0.04, 0.08, "triangle", 0.05); },
  other: () => tone(520, 0, 0.05, "triangle", 0.025),
  flip: () => [0, 0.035, 0.07].forEach((a, i) => tone(300 + i * 60, a, 0.05, "sawtooth", 0.02)),
  buzz: () => { tone(140, 0, 0.18, "sawtooth", 0.06); tone(110, 0.08, 0.2, "square", 0.04); },
  beep: (hi) => tone(hi ? 1046 : 660, 0, hi ? 0.35 : 0.15, "square", 0.05),
  blitz: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.22, "square", 0.05)),
  nudge: () => [0, 0.2].forEach((a) => tone(1046, a, 0.45, "sine", 0.09)),
  ready: () => tone(880, 0, 0.1, "triangle", 0.05),
};

// ---------- boot ----------
$("#sprite").innerHTML = spriteSVG();
syncSound();
parade();
hero();

async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  showHome();
}
function enter(j) {
  seat = j; room = j.code;
  localStorage.setItem(seatKey(j.code), j.token);
  localStorage.setItem("db-last", j.code);
  history.replaceState(null, "", "/?room=" + j.code);
  connect();
}
function show(id) {
  for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id;
  document.body.dataset.screen = id;
  const seated = id !== "home";
  $("#roomPill").hidden = !seated; $("#copyTop").hidden = !seated; $("#leaveBtn").hidden = !seated;
  if (!seated) $("#chips").innerHTML = "";
}

// ---------- landing ----------
let mode = "create";
function showHome() {
  show("home");
  $("#nameInput").value = localStorage.getItem("db-name") || "";
  const invite = !!room;
  $("#seg").hidden = invite; $("#entryTitle").hidden = !invite; $("#newInstead").hidden = !invite;
  if (invite) {
    mode = "join";
    $("#codeChip").hidden = false;
    $("#codeChip").innerHTML = `Room <b>${esc(room)}</b>`;
    $("#codeRow").hidden = true;
    $("#roomPill").hidden = false; $("#roomCode").textContent = room; $("#conn").hidden = true;
  } else setMode("create");
  syncSeatBtn();
  const last = localStorage.getItem("db-last");
  const rl = $("#resumeLink");
  rl.hidden = invite || !last || !localStorage.getItem(seatKey(last));
  if (!rl.hidden) { rl.href = "/?room=" + last; rl.textContent = `Return to room ${last}`; }
  ($("#nameInput").value ? $("#seatBtn") : $("#nameInput")).focus();
}
function setMode(m) {
  mode = m;
  $("#tabCreate").setAttribute("aria-selected", m === "create");
  $("#tabJoin").setAttribute("aria-selected", m === "join");
  $("#codeRow").hidden = m !== "join"; $("#codeChip").hidden = true;
  $("#homeErr").textContent = "";
  syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = mode === "create" ? "Create room" : "Join room"; };
$("#tabCreate").addEventListener("click", () => setMode("create"));
$("#tabJoin").addEventListener("click", () => { setMode("join"); $("#codeInput").focus(); });
function codeFrom(v) {
  v = v.trim();
  try { const u = new URL(v); return (u.searchParams.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); } catch {}
  return v.toUpperCase().replace(/[^A-Z]/g, "");
}
$("#codeInput").addEventListener("input", (e) => { if (!/^https?:/i.test(e.target.value)) e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = room || codeFrom($("#codeInput").value);
  const err = $("#homeErr"); err.textContent = "";
  if (!name) return (err.textContent = "Enter your name.");
  if (mode === "join" && code.length !== 4) return (err.textContent = "Room codes are 4 letters.");
  localStorage.setItem("db-name", name);
  const b = $("#seatBtn"); b.disabled = true; b.textContent = mode === "create" ? "Creating…" : "Joining…";
  try { enter(await post(mode === "create" ? "/api/create" : `/api/${code}/join`, { name })); }
  catch (x) { err.textContent = x.message; }
  b.disabled = false; syncSeatBtn();
});

function hero() {
  const picks = [[0, 0, 7], [1, 2, 4], [5, 3, 10]];
  const at = (i, html) => `<div class="hc" style="left:${i * 96}px;top:${[30, 0, 34, 50][i]}px;transform:rotate(${[-10, 0, 9, 15][i]}deg)">${html}</div>`;
  $("#hero").innerHTML = picks.map(([d, c, v], i) => at(i, cardHTML(d * 40 + c * 10 + v - 1))).join("") + at(3, backHTML(4));
}
function parade() {
  $("#parade").innerHTML = Array.from({ length: 8 }, (_, i) => figureSVG(i % 2 === 0, SUIT[[0, 2, 1, 3][i % 4]], "")).join("");
  $$("#parade svg").forEach((s, i) => (s.style.animationDelay = `-${(i * 0.37) % 1}s`));
}

// ---------- socket ----------
function connect() {
  try { ws?.close(); } catch {}
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`);
  ws.onopen = () => { retry = 0; setConn(true); clearInterval(pingTimer); pingTimer = setInterval(() => ws?.readyState === 1 && ws.send("ping"), 25000); };
  ws.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m);
    else if (m.type === "error") onError(m);
    else if (m.type === "congrats") onCongrats(m);
  };
  ws.onclose = (e) => {
    setConn(false);
    pending = [];
    if (e.code === 4001) return toast("This seat was opened in another tab.", "bad");
    if (e.code === 4002) { localStorage.removeItem(seatKey(room)); toast("You were removed from the table.", "bad"); S = null; room = ""; history.replaceState(null, "", "/"); return showHome(); }
    setTimeout(async () => {
      try { await post(`/api/${room}/resume`, { token: seat.token }); connect(); }
      catch { localStorage.removeItem(seatKey(room)); S = null; showHome(); $("#homeErr").textContent = "That table has closed."; }
    }, Math.min(4000, 400 * 2 ** retry++));
  };
}
function setConn(on) { $("#conn").classList.toggle("off", !on); $("#conn").title = on ? "Connected" : "Reconnecting…"; }
function send(a) { if (ws?.readyState !== 1) { toast("Reconnecting…", "bad"); return false; } ws.send(JSON.stringify(a)); return true; }

function onState(m) {
  const first = !S;
  const prevWood = S && me()?.wood.top;
  S = m.state; ack = m.ack; offset = S.now - Date.now();
  if (S.you < 0) return;
  pending = pending.filter((p) => p.n > ack);
  const fresh = first ? [] : S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  if (first && (S.phase === "scored" || S.phase === "over")) resultsAt = 0;
  for (const e of fresh) {
    if (e.t === "deal") { hideResults = false; sel = null; }
    if (e.t === "go") { stamp("GO!", "go"); sfx.beep(true); }
    if (e.t === "blitz") {
      const p = S.players[e.by];
      stamp("BLITZ!", "blitz", `${p ? p.name : "Someone"} is out`);
      sfx.blitz(); resultsAt = Date.now() + 1700; hideResults = false;
      setTimeout(render, 1750);
    }
  }
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge && S.nudge.to === S.you) {
    sfx.nudge();
    toast(`<b>${esc(S.players[S.nudge.from]?.name ?? "Someone")}</b> nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}. ${S.phase === "play" ? "Keep playing!" : "Press Ready!"}`, "nudge");
    const g = document.querySelector("main:not([hidden]), #game:not([hidden])"); g?.classList.remove("shake"); void g?.offsetWidth; g?.classList.add("shake");
  }
  lastNudge = nid;
  if (S.phase === "over" && overShown !== S.rounds.length) {
    overShown = S.rounds.length;
    if (!first) setTimeout(() => celebrate({ seed: 1, ribbons: true }), 1700);
  }
  render();
  if (prevWood !== me().wood.top && me().wood.top != null && !first) $("#mine [data-from='wood']")?.classList.add("flipin");
  for (const e of fresh) if (e.t === "dutch" && e.by !== S.you) flyOther(e);
}
function onError(m) {
  const i = m.n == null ? -1 : pending.findIndex((p) => p.n === m.n);
  if (i >= 0) {
    const card = pending[i].m.card;
    pending.splice(i, 1);
    render();
    $(`#mine [data-card="${card}"]`)?.classList.add("bounce");
    sfx.buzz();
  }
  toast(esc(m.message), "bad");
}

// ---------- drawn state ----------
const stackOf = (x) => (x.top == null ? [] : [...Array(Math.max(0, x.n - (x.next != null ? 2 : 1))).fill(-1), ...(x.next != null ? [x.next] : []), x.top]);
function drawn() {
  const v = me();
  const piles = S.piles.map((p) => ({ id: p.id, cards: [...p.cards] }));
  const mine = { blitz: stackOf(v.blitz), posts: v.posts.map((p) => [...p]), wood: stackOf(v.wood) };
  for (const p of pending) if (!moveError(mine, piles, p.m)) applyMove(mine, piles, p.m, -p.n);
  return { mine, piles };
}

// Read-only handle for test drivers (test/browser-driver.js).
window.__db = { S: () => S, drawn: () => drawn(), pending: () => pending };

// ---------- render ----------
function render() {
  if (!S || S.you < 0) return;
  $("#roomCode").textContent = S.code; $("#conn").hidden = false;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); return; }
  show("game");
  renderGame();
}

function renderLobby() {
  const n = S.players.length, host = S.isHost, mine = me();
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = inviteURL();
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li class="${p.online ? "" : "off"}">
      <i class="dot" style="background:${seatColor(p)}"></i>${motifSVG(p.deck)}
      <span class="who">${esc(p.name)}${i === S.you ? " (you)" : ""}</span>
      ${i === S.host ? '<span class="tag">Host</span>' : ""}
      ${p.ready ? '<span class="tag ok">Ready</span>' : `<span class="tag wait">${p.online ? "Not ready" : "Away"}</span>`}
      ${!p.ready && p.online && i !== S.you ? `<button class="nudge" data-nudge="${i}" type="button">Nudge</button>` : ""}
      ${host && i !== S.you ? `<button class="rm" data-remove="${i}" type="button" aria-label="Remove ${esc(p.name)}">Remove</button>` : ""}</li>`).join("")
    + (n < MAX_PLAYERS ? '<li class="open">Open seat</li>' : "");
  $("#targetCtl").innerHTML = `<select id="targetSel" aria-label="Target score" ${host ? "" : "disabled"}>${TARGETS.map((t) => `<option value="${t}" ${t === S.options.target ? "selected" : ""}>${t} points</option>`).join("")}</select>`;
  const sets = setsFor(Math.max(n, 2));
  $("#setsNote").textContent = sets === 2
    ? `${n} players: both sets are in play. Set II (Windmill, Lantern, Churn, Barn) has teal striped backs and a II stamp on every card.`
    : "Up to 4 players use one set: Pump, Carriage, Pail and Plow. From 5 players the teal second set joins.";
  $("#deckRow").innerHTML = DECKS.map((d, i) => backHTML(i, "mini", `title="${d.name} (set ${d.set === 2 ? "II" : "I"})" style="opacity:${S.players.some((p) => p.deck === i) || (i < 4 && sets === 1) ? 1 : 0.35}"`)).join("");
  const ready = S.players.filter((p) => p.ready).length;
  $("#readyBtn").textContent = mine.ready ? "Not ready" : "I'm ready";
  $("#readyBtn").classList.toggle("primary", !mine.ready);
  $("#readyBtn").classList.toggle("yes", mine.ready);
  $("#startBtn").hidden = !host; $("#startBtn").disabled = n < MIN_PLAYERS;
  $("#lobbyNote").textContent = n < MIN_PLAYERS ? `You need ${MIN_PLAYERS} to ${MAX_PLAYERS} players. Share the invite.`
    : `${ready} of ${n} ready. The round starts with a 3-second countdown once everyone here is ready.${host ? " Start now skips anyone not ready." : ""}`;
  chips();
}
$("#lobbyPlayers").addEventListener("click", (e) => {
  const nd = e.target.closest("[data-nudge]"); if (nd) return send({ type: "nudge", to: +nd.dataset.nudge });
  const rm = e.target.closest("[data-remove]");
  if (rm) { const p = S.players[+rm.dataset.remove]; if (p && confirm(`Remove ${p.name} from the table?`)) send({ type: "remove", seat: +rm.dataset.remove }); }
});
$("#targetCtl").addEventListener("change", (e) => send({ type: "opts", target: +e.target.value }));
$("#readyBtn").addEventListener("click", () => { sfx.ready(); send({ type: "ready", on: !me().ready }); });
$("#startBtn").addEventListener("click", () => send({ type: "start" }));
async function copyInvite(btn) {
  try { await navigator.clipboard.writeText(inviteURL()); toast("Invite link copied."); if (btn) { const t = btn.textContent; btn.textContent = "Copied!"; setTimeout(() => (btn.textContent = t), 1500); } }
  catch { $("#shareLink")?.select(); toast("Copy the invite link from your address bar."); }
}
$("#copyBtn").addEventListener("click", (e) => copyInvite(e.currentTarget));
$("#copyTop").addEventListener("click", () => copyInvite());

function chips() {
  const c = [];
  if (S.round) c.push(`<span class="pip on">Round ${S.round}</span>`);
  c.push(`<span class="pip">To ${S.options.target}</span>`);
  if (S.sets === 2) c.push('<span class="pip">2 sets</span>');
  $("#chips").innerHTML = c.join("");
}

function idleSet() {
  if (S.phase !== "play") return new Set();
  const dt = Date.now() + offset - S.now;
  return new Set(S.players.map((p, i) => (p.online && p.quiet + dt >= IDLE ? i : -1)).filter((i) => i >= 0));
}

function renderGame() {
  chips();
  const D = drawn(), you = S.you, idle = idleSet();
  idleKey = [...idle].join(",");
  // Opponents: everything they have face up, kept small.
  $("#opps").innerHTML = S.players.map((p, i) => i === you ? "" : `<div class="opp ${p.online ? "" : "off"}" data-seat="${i}" style="--seat:${seatColor(p)}">
      <div class="hd">${motifSVG(p.deck)}<span class="who">${esc(p.name)}</span>
        ${!p.online ? '<span class="tag wait">Away</span>' : idle.has(i) ? `<button class="nudge" data-nudge="${i}" type="button">Nudge</button>` : ""}
        <span class="cnt" title="Total score">${p.total}</span></div>
      <div class="row">
        <div class="grp"><small>BLITZ</small>${p.blitz.top == null ? `<div class="slot mini" style="--cw:var(--mw)"></div>` : cardHTML(p.blitz.top, "mini", 'data-osrc="blitz"')}<span class="cnt">${p.blitz.n}</span></div>
        <span class="sep"></span>
        <div class="grp"><small>POST</small><div class="postrow">${p.posts.map((q, k) => cardHTML(q.at(-1), "mini", `data-osrc="post${k}"`)).join("")}</div></div>
        <span class="sep"></span>
        <div class="grp"><small>WOOD</small>${p.wood.top == null ? backHTML(p.deck, "mini", 'data-osrc="wood"') : cardHTML(p.wood.top, "mini", 'data-osrc="wood"')}<span class="cnt">${p.hand}</span></div>
      </div></div>`).join("");

  // The shared Dutch piles, in fixed slots so nothing jumps while people race.
  const pl = D.piles;
  $("#piles").innerHTML = pl.map((p) => {
    const t = p.cards.at(-1), done = valueOf(t) === 10;
    return `<div class="pile ${done ? "done" : ""}" data-pile="${p.id}" ${p.id < 0 ? 'data-temp="1"' : ""}>${p.cards.length > 1 ? cardHTML(p.cards.at(-2), "under") : ""}${cardHTML(t)}<span class="cnt ct">${p.cards.length}</span></div>`;
  }).join("") + `<div class="slot newpile" data-newpile="1">${pl.length ? "Drop a 1 to start a pile" : "Play any 1 to start a Dutch pile"}</div>`;

  // Your own piles.
  const v = me(), m = D.mine, live = S.phase === "play";
  const handN = v.hand, woodN = m.wood.length;
  const srcAttr = (from, fi, card) => `data-from="${from}" ${fi != null ? `data-fi="${fi}"` : ""} data-card="${card}"`;
  $("#mine").style.setProperty("--seat", seatColor(v));
  $("#mine").innerHTML = `<div class="hd">${motifSVG(v.deck)}<span>${esc(v.name)} · ${DECKS[v.deck].name} deck</span>
      <span class="hint">Click a card to send it to the middle. Drag it to build on a Post pile. Space turns three.</span></div>
    <div class="area">
      <div class="zone"><small>POST PILES</small><div class="posts">${m.posts.map((q, k) => `<div class="post" data-post="${k}">${q.map((c, j) => cardHTML(c, j === q.length - 1 && live && c >= 0 ? "live" : "", j === q.length - 1 ? srcAttr("post", k, c) : "")).join("") || '<div class="slot"></div>'}</div>`).join("")}</div></div>
      <div class="zone"><small>BLITZ <span class="blitzcount">${m.blitz.length} left</span></small><div class="stack">${m.blitz.length > 1 ? backHTML(v.deck, "depth") : ""}${m.blitz.length ? cardHTML(m.blitz.at(-1), live && m.blitz.at(-1) >= 0 ? "live" : "", srcAttr("blitz", null, m.blitz.at(-1))) : '<div class="slot"></div>'}</div></div>
      <div class="zone"><small>WOOD</small><div class="stack">${woodN > 1 ? backHTML(v.deck, "depth") : ""}${woodN ? cardHTML(m.wood.at(-1), live && m.wood.at(-1) >= 0 ? "live" : "", srcAttr("wood", null, m.wood.at(-1))) : '<div class="slot"></div>'}</div></div>
      <div class="zone"><small>HAND ${handN}</small>
        <button class="hand" id="handBtn" type="button" ${live && (handN || woodN) ? "" : "disabled"} aria-label="${handN ? "Turn three cards" : "Turn the Wood pile over"}"><div class="stack">${handN ? backHTML(v.deck) : '<div class="slot"></div>'}${handN ? `<span class="cnt ct">${handN}</span>` : ""}</div></button></div>
      <div class="zone wood-tools"><small>&nbsp;</small>
        <button class="btn yes" id="flipBtn" type="button" ${live && (handN || woodN) ? "" : "disabled"}>${handN ? "Turn 3" : "Turn over Wood"}</button>
        ${live && !handN && woodN > 1 ? '<button class="btn sm" id="shiftBtn" type="button" title="When nobody can play: move the top Wood card to the bottom">Stuck? Top card to bottom</button>' : ""}
      </div>
    </div>`;
  if (sel) { const el = $(`#mine [data-card="${sel.card}"]`); if (el) { el.classList.add("sel"); markTargets(sel); } else sel = null; }

  renderSide();
  renderStamp();
  renderResults();
}

function renderSide() {
  const v = me(), you = S.you;
  const left = Math.max(0, Math.ceil((S.goAt - serverNow()) / 1000));
  const status = {
    countdown: ["GET SET", `Round ${S.round} starts in ${left}…`],
    play: ["GO GO GO", v.blitz.n ? `${v.blitz.n} Blitz card${v.blitz.n === 1 ? "" : "s"} to go. Empty your Blitz pile to win the round.` : "Blitz!"],
    scored: ["ROUND OVER", `${S.players[S.blitzBy]?.name ?? "Someone"} called Blitz. Press Ready for round ${S.round + 1}.`],
    over: ["GAME OVER", `${S.winners.map((i) => S.players[i]?.name).join(" and ")} win${S.winners.length === 1 ? "s" : ""}!`],
  }[S.phase] ?? ["", ""];
  $("#now").innerHTML = `<div class="cap">${status[0]}</div><div class="status">${esc(status[1])}</div>${(S.phase === "scored" || S.phase === "over") && hideResults ? '<button class="btn sm" id="showResults" type="button">Show scores</button>' : ""}`;
  const order = S.players.map((p, i) => i);
  $("#scores").innerHTML = `<tr><th>Player</th><th title="Your cards on Dutch piles this round">Dutch</th><th title="Cards left in Blitz pile">Blitz</th><th>Total</th></tr>`
    + order.map((i) => { const p = S.players[i]; return `<tr class="${i === you ? "me" : ""}"><td><i class="dot" style="background:${seatColor(p)};width:11px;height:11px"></i> ${esc(p.name)}</td><td>+${p.dutch}</td><td class="${p.blitz.n ? "neg" : ""}">${p.blitz.n ? "−" + 2 * p.blitz.n : 0}</td><td class="tot">${p.total}</td></tr>`; }).join("");
  $("#history").innerHTML = S.rounds.length ? `<table><tr><th>Player</th>${S.rounds.map((r) => `<th>R${r.round}</th>`).join("")}</tr>${S.players.map((p, i) => `<tr><td>${esc(p.name)}</td>${S.rounds.map((r) => { const x = r.rows[i]; return `<td>${x ? (x.pts > 0 ? "+" : "") + x.pts : "–"}</td>`; }).join("")}</tr>`).join("")}</table>`
    : '<p class="sub">Each round: +1 for every one of your cards on the Dutch piles, −2 for every card left in your Blitz pile.</p>';
}

let stampTimer = 0, stampKey = "";
function stamp(text, cls = "", small = "") {
  clearTimeout(stampTimer);
  stampKey = "fx";
  $("#stamp").innerHTML = `<div><b class="${cls}">${esc(text)}</b>${small ? `<small>${esc(small)}</small>` : ""}</div>`;
  stampTimer = setTimeout(() => { stampKey = ""; $("#stamp").innerHTML = ""; renderStamp(); }, cls === "blitz" ? 1700 : 800);
}
function renderStamp() {
  if (stampKey === "fx") return;
  if (S?.phase === "countdown") {
    const left = Math.max(1, Math.ceil((S.goAt - serverNow()) / 1000));
    if (stampKey !== "c" + left) { stampKey = "c" + left; $("#stamp").innerHTML = `<div><b>${left}</b><small>Round ${S.round}: get ready</small></div>`; sfx.beep(false); }
  } else if (stampKey) { stampKey = ""; $("#stamp").innerHTML = ""; }
}

function renderResults() {
  const ov = $("#roundOverlay");
  const showIt = (S.phase === "scored" || S.phase === "over") && !hideResults && Date.now() >= resultsAt && S.rounds.length;
  ov.hidden = !showIt;
  if (!showIt) return;
  const r = S.rounds.at(-1), over = S.phase === "over", by = S.players[r.by];
  const rows = S.players.map((p, i) => ({ p, i, x: r.rows[i] ?? { dutch: 0, left: 0, pts: 0 } })).sort((a, b) => b.p.total - a.p.total);
  const notReady = S.players.map((p, i) => ({ p, i })).filter(({ p }) => !p.ready);
  const v = me();
  $("#results").innerHTML = `<h2>${over ? `${esc(S.winners.map((i) => S.players[i]?.name).join(" & "))} win${S.winners.length === 1 ? "s" : ""}!` : `Blitz! Round ${r.round}`}</h2>
    <p class="verdict">${esc(by?.name ?? "Someone")} emptied their Blitz pile.${over ? ` The game was played to ${S.options.target}.` : ` First to ${S.options.target} wins.`}</p>
    <table><tr><th>Player</th><th>Dutch +1</th><th>Blitz left −2</th><th>Round</th><th>Total</th></tr>
    ${rows.map(({ p, i, x }) => `<tr class="${over && S.winners.includes(i) ? "win" : ""}"><td><i class="dot" style="background:${seatColor(p)}"></i> ${esc(p.name)}${i === S.you ? " (you)" : ""}</td><td>+${x.dutch}</td><td>${x.left ? "−" + 2 * x.left : 0}</td><td>${x.pts > 0 ? "+" : ""}${x.pts}</td><td><b>${p.total}</b></td></tr>`).join("")}</table>
    <div class="foot">${over
      ? `<button class="btn primary" id="cheerBtn" type="button">Congratulate</button>${S.isHost ? '<button class="btn yes" id="againBtn" type="button">New game</button>' : '<span class="sub">The host can start a new game.</span>'}`
      : `<button class="btn ${v.ready ? "yes" : "primary"} big" id="readyRound" type="button">${v.ready ? "Ready ✓" : "Ready for next round"}</button>${S.isHost ? '<button class="btn" id="startRound" type="button">Start now</button>' : ""}`}
      <button class="btn" id="hideRes" type="button">See the table</button></div>
    ${over ? "" : `<div class="waiting">${notReady.length ? "Waiting for: " + notReady.map(({ p, i }) => `${esc(p.name)}${i !== S.you && p.online ? ` <button class="nudge" data-nudge="${i}" type="button">Nudge</button>` : ""}`).join(" ") : "Everyone is ready."}</div>`}`;
}
$("#results").addEventListener("click", (e) => {
  const id = e.target.closest("button")?.id, nd = e.target.closest("[data-nudge]");
  if (nd) return send({ type: "nudge", to: +nd.dataset.nudge });
  if (id === "readyRound") { sfx.ready(); send({ type: "ready", on: !me().ready }); }
  if (id === "startRound") send({ type: "start" });
  if (id === "hideRes") { hideResults = true; render(); }
  if (id === "cheerBtn") send({ type: "congrats" });
  if (id === "againBtn") send({ type: "again" });
});
$("#now").addEventListener("click", (e) => { if (e.target.id === "showResults") { hideResults = false; render(); } });
$("#opps").addEventListener("click", (e) => { const nd = e.target.closest("[data-nudge]"); if (nd) send({ type: "nudge", to: +nd.dataset.nudge }); });

// ---------- playing cards ----------
function srcOf(el) { return { card: +el.dataset.card, from: el.dataset.from, fi: el.dataset.fi != null ? +el.dataset.fi : undefined }; }
function targetsFor(src) {
  const D = drawn(), out = { piles: [], posts: [], fresh: valueOf(src.card) === 1 };
  for (const p of D.piles) if (p.id > 0 && !moveError(D.mine, D.piles, { ...src, to: "dutch", ti: p.id })) out.piles.push(p.id);
  D.mine.posts.forEach((_, k) => { if (!moveError(D.mine, D.piles, { ...src, to: "post", ti: k })) out.posts.push(k); });
  return out;
}
function markTargets(src) {
  const t = targetsFor(src);
  t.piles.forEach((id) => $(`#piles [data-pile="${id}"]`)?.classList.add("can"));
  t.posts.forEach((k) => $(`#mine [data-post="${k}"]`)?.classList.add("can"));
  $("#dutch").classList.toggle("can", t.fresh);
  return t;
}
function clearTargets() { $$(".can, .hover").forEach((el) => el.classList.remove("can", "hover")); $("#dutch").classList.remove("can", "hover-new"); }

function doMove(src, to, ti, fromEl) {
  const m = { card: src.card, from: src.from, fi: src.fi, to, ti };
  const D = drawn(), err = moveError(D.mine, D.piles, m);
  if (err) { fromEl?.classList.add("bounce"); sfx.buzz(); toast(esc(err), "bad"); return; }
  const from = fromEl?.getBoundingClientRect();
  const n = ++nseq;
  pending.push({ n, m });
  if (!send({ type: "play", ...m, n })) { pending.pop(); return; }
  sel = null;
  sfx.play();
  render();
  const dest = to === "dutch" ? $(`#piles [data-pile="${valueOf(m.card) === 1 ? -n : ti}"] .card:last-of-type`) : $(`#mine [data-post="${ti}"] .card:last-child`);
  if (from && dest) fly(m.card, from, dest, 150);
}
function fly(card, fromRect, destEl, ms) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const to = destEl.getBoundingClientRect();
  const f = document.createElement("div");
  f.innerHTML = cardHTML(card);
  const el = f.firstElementChild;
  el.classList.add("flyer");
  el.style.cssText += `;left:${to.left}px;top:${to.top}px;--cw:${to.width}px`;
  document.body.append(el);
  destEl.style.visibility = "hidden";
  const dx = fromRect.left - to.left, dy = fromRect.top - to.top, s = fromRect.width / to.width;
  el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${s})` }, { transform: "translate(0,0) rotate(-4deg) scale(1.08)", offset: 0.8 }, { transform: "none" }], { duration: ms, easing: "cubic-bezier(.3,.7,.4,1)" })
    .finished.finally(() => { el.remove(); destEl.style.visibility = ""; });
}
function flyOther(e) {
  const opp = $(`#opps [data-seat="${e.by}"]`), dest = $(`#piles [data-pile="${e.pile}"] .card:last-of-type`);
  if (!dest) return;
  const src = opp && ($(`[data-osrc="${e.from === "post" ? "post" + e.fi : e.from}"]`, opp) ?? opp);
  sfx.other();
  if (src) fly(e.card, src.getBoundingClientRect(), dest, 260);
}

// Pointer handling: a quick click sends the card to the middle (or selects it when it can only go on a Post pile);
// a drag drops it wherever you let go.
document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || S?.phase !== "play") return;
  const el = e.target.closest("#mine .card.live");
  if (el) { drag = { el, src: srcOf(el), x: e.clientX, y: e.clientY, on: false }; e.preventDefault(); return; }
  const tgt = sel && e.target.closest("#piles [data-pile], #mine [data-post], #dutch");
  if (tgt) { dropOn(tgt, sel, $(`#mine [data-card="${sel.card}"]`)); e.preventDefault(); }
});
document.addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
    drag.on = true; sel = null; $$(".sel").forEach((x) => x.classList.remove("sel"));
    const r = drag.el.getBoundingClientRect();
    drag.ghost = drag.el.cloneNode(true); drag.ghost.classList.add("ghost"); drag.ghost.classList.remove("live");
    drag.ghost.style.setProperty("--cw", r.width + "px");
    drag.dx = drag.x - r.left; drag.dy = drag.y - r.top;
    document.body.append(drag.ghost); drag.el.classList.add("dragging-src");
    markTargets(drag.src);
  }
  if (!drag.on) return;
  drag.ghost.style.left = e.clientX - drag.dx + "px"; drag.ghost.style.top = e.clientY - drag.dy + "px";
  $$(".hover").forEach((x) => x.classList.remove("hover"));
  const under = document.elementFromPoint(e.clientX, e.clientY)?.closest("#piles [data-pile].can, #mine [data-post].can");
  under?.classList.add("hover");
  $("#dutch").classList.toggle("hover-new", !under && $("#dutch").classList.contains("can") && !!document.elementFromPoint(e.clientX, e.clientY)?.closest("#dutch"));
});
document.addEventListener("pointerup", (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.on) {
    d.ghost.remove(); d.el.classList.remove("dragging-src");
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest("#piles [data-pile], #mine [data-post], #dutch");
    clearTargets();
    if (under) dropOn(under, d.src, d.el, true); else render();
    return;
  }
  // A click.
  if (sel && sel.card === d.src.card) { sel = null; clearTargets(); render(); return; }
  const D = drawn(), t = dutchTarget(d.src.card, D.piles.filter((p) => p.id > 0));
  if (t) return doMove(d.src, "dutch", t.ti, d.el);
  const tg = targetsFor(d.src);
  if (!tg.posts.length) { d.el.classList.remove("bounce"); void d.el.offsetWidth; d.el.classList.add("bounce"); sfx.buzz(); toast("That card has nowhere to go yet.", "bad"); return; }
  if (tg.posts.length === 1 && d.src.from !== "post") return doMove(d.src, "post", tg.posts[0], d.el);
  sel = d.src; clearTargets(); render();
});
document.addEventListener("pointercancel", () => { if (drag?.on) { drag.ghost.remove(); drag.el.classList.remove("dragging-src"); clearTargets(); } drag = null; });
function dropOn(under, src, fromEl, fromDrag = false) {
  const pile = under.closest("[data-pile]"), postEl = under.closest("[data-post]");
  if (pile && !pile.dataset.temp && +pile.dataset.pile > 0 && valueOf(src.card) !== 1) return doMove(src, "dutch", +pile.dataset.pile, fromEl);
  if (postEl) { if (+postEl.dataset.post === src.fi && src.from === "post") { sel = null; return render(); } return doMove(src, "post", +postEl.dataset.post, fromEl); }
  if (under.closest("#dutch")) {
    if (valueOf(src.card) === 1) return doMove(src, "dutch", null, fromEl);
    const t = dutchTarget(src.card, drawn().piles.filter((p) => p.id > 0));
    if (t && !fromDrag) return doMove(src, "dutch", t.ti, fromEl);
    if (pile) return doMove(src, "dutch", +pile.dataset.pile, fromEl);
  }
  sel = null; render();
}
function flip() {
  if (S?.phase !== "play") return;
  const v = me(); if (!v.hand && !v.wood.n) return;
  sel = null;
  send({ type: "flip", n: ++nseq }); sfx.flip();
}
$("#mine").addEventListener("click", (e) => {
  if (e.target.closest("#handBtn, #flipBtn")) flip();
  if (e.target.closest("#shiftBtn")) send({ type: "shift", n: ++nseq });
});
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select") || !S) return;
  if (e.code === "Space" && S.phase === "play") { e.preventDefault(); flip(); }
  if (e.key === "Escape") { if (!$("#modal").hidden) closeModal(); else if (sel) { sel = null; render(); } }
});

// Clock: the countdown, GO, and who has gone quiet long enough to nudge.
setInterval(() => {
  if (!S || S.phase === "lobby") return;
  if (S.phase === "countdown") {
    renderStamp();
    const left = Math.max(0, Math.ceil((S.goAt - serverNow()) / 1000));
    const st = $("#now .status"); if (st) st.textContent = `Round ${S.round} starts in ${left}…`;
    if (serverNow() > S.goAt + 400) send({ type: "sync" });
  }
  if (S.phase === "play" && !drag && [...idleSet()].join(",") !== idleKey) render();
  if ((S.phase === "scored" || S.phase === "over") && $("#roundOverlay").hidden && !hideResults && resultsAt && Date.now() >= resultsAt) render();
}, 150);

// ---------- toasts, modal, banner tools ----------
function toast(html, kind = "") {
  const t = document.createElement("div");
  t.className = "toast " + kind; t.innerHTML = html;
  $("#toasts").append(t);
  while ($("#toasts").children.length > 4) $("#toasts").firstElementChild.remove();
  setTimeout(() => t.remove(), 3800);
}
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; $("#modalCard [data-close]")?.focus(); }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" || e.target.closest("[data-close]")) closeModal(); });
function syncSound() { const b = $("#soundBtn"); b.setAttribute("aria-pressed", soundOn); b.title = b.ariaLabel = soundOn ? "Sound on" : "Sound off"; }
$("#soundBtn").addEventListener("click", () => { soundOn = !soundOn; localStorage.setItem("db-sound", soundOn ? "on" : "off"); syncSound(); });
$("#rulesBtn").addEventListener("click", () => openModal(rulesHTML()));
$("#leaveBtn").addEventListener("click", () => { try { ws?.close(); } catch {} });

function rulesHTML() {
  const c = (d, col, v) => cardHTML(d * 40 + col * 10 + v - 1);
  return `<h2 id="modalTitle">How to play Dutch Blitz</h2>
  <p>Nobody takes turns. Everyone plays at the same time, as fast as they can, from their own 40-card deck.</p>
  <h3>Your piles</h3>
  <ul><li><b>Blitz pile</b>: 10 cards, only the top one showing. Empty it to end the round.</li>
  <li><b>Post piles</b>: three face-up cards (five with two players). Build them down, one less each time, alternating boy cards (red, blue) and girl cards (yellow, green). When one empties, the top Blitz card fills it at once.</li>
  <li><b>Hand and Wood pile</b>: press Space or click your hand to turn three cards; the third lands on top of your Wood pile. Only the top Wood card can be played. When your hand runs out, turn the Wood pile over and go again, unshuffled.</li></ul>
  <div class="cards-demo">${c(0, 0, 7)}${c(0, 2, 6)}${c(0, 1, 5)}<span class="sub" style="align-self:center">A Post pile: 7, 6, 5 alternating boy and girl.</span></div>
  <h3>Dutch piles in the middle</h3>
  <p>Any 1 starts a new Dutch pile. Anyone can add the next card of the same colour, 2 up to 10, from their Blitz, Post or Wood pile. A pile that reaches 10 is done. Click a card to send it to the middle; drag it to choose a Post pile.</p>
  <div class="cards-demo">${c(0, 3, 1)}${c(2, 3, 2)}${c(5, 3, 3)}<span class="sub" style="align-self:center">Any deck can build on any pile.</span></div>
  <p>If two players race for the same spot, the table takes whichever card arrives first and the other card goes straight back where it came from.</p>
  <h3>Stuck?</h3>
  <p>If nobody can play, turn through your whole hand, then use <b>Top card to bottom</b> to move the top Wood card to the bottom so a new card comes up next time round.</p>
  <h3>Blitz and scoring</h3>
  <p>The moment someone plays their last Blitz card the round stops. Each player scores +1 for each of their own cards on the Dutch piles and −2 for each card still in their Blitz pile. Everyone presses Ready for the next round. The first round that takes anyone to the target (75 by default) ends the game, and the highest total wins; a tie shares the win.</p>
  <h3>Five to eight players</h3>
  <p>The base box holds four decks (Pump, Carriage, Pail, Plow), enough for four. From five players a second set joins: Windmill, Lantern, Churn and Barn, with teal striped backs and a II stamp on every card. Every deck has its own picture, so every card still scores for its owner. The rules do not change: there are simply more 1s, so more Dutch piles open in the middle.</p>
  <div class="cards-demo">${backHTML(0)}${backHTML(4)}${c(4, 0, 4)}</div>
  <h3>Away players</h3>
  <p>If someone drops out mid-round their cards stay frozen where they are, and the round still ends when anyone calls Blitz. They pick up where they left off when they come back.</p>
  <p><button class="btn" data-close type="button">Close</button></p>`;
}

// ---------- congratulate confetti (from the confetti-celebrate skill, in this table's inks) ----------
function onCongrats(m) {
  const ribbons = m.n % 2 === 0;
  celebrate({ seed: m.n, ribbons, sound: ribbons ? "/confetti-pop-sound-effect.mp3" : "/confetti-pop.mp3" });
  const b = $("#cheerBtn");
  if (b) {
    b.querySelector(".celebrate-count")?.remove();
    const badge = Object.assign(document.createElement("span"), { className: "celebrate-count", textContent: "×" + m.n });
    b.append(badge); setTimeout(() => badge.remove(), 2000);
  }
}
function celebrate({ seed = 0, ribbons = true, sound, colors = ["#ffc72c", "#ff4fa0", "#1faa59", "#2f5fe0", "#ec3b2f"] } = {}) {
  if (sound && soundOn) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const width = innerWidth, height = innerHeight;
  const layer = document.createElement("div");
  layer.className = "celebrate-layer"; layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement("i");
    const leavesEarly = i % 4 === 0, direction = i % 8 === 0 ? -1 : 1;
    const origin = leavesEarly ? width * (direction < 0 ? 0.1 : 0.9) : Math.random() * width;
    const drift = leavesEarly ? direction * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => {
      const p = f / 20, x = origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase), y = height * (leavesEarly ? 0.77 : 1.07) * p;
      return { transform: `translate(${x}px,${y}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 };
    });
    flake.animate(frames, { duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: "both" })
      .finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement("canvas"), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext("2d");
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = "round"; ink.lineJoin = "round"; layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => {
        const left = (i + seed) % 2 === 0;
        return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45),
          vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] };
      });
      const start = performance.now(); let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000;
        if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
        ink.clearRect(0, 0, width, height); ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026; if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt;
          r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt;
          r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - 0.36) r.points.pop();
          ink.strokeStyle = colors[i % colors.length]; ink.lineWidth = r.thickness; ink.beginPath();
          r.points.forEach((pt, j) => { const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13); if (j === 0) ink.moveTo(pt.x, pt.y); else ink.lineTo(pt.x + curl, pt.y + curl * 0.4); });
          ink.stroke();
        });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}

// Start last, once every binding above exists.
boot();
