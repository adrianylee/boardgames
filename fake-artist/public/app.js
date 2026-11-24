// A Fake Artist Goes to New York client: seat and connection, landing and lobby, and the gallery table.
import { CATEGORIES } from "./categories.js";

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const W = 1000, H = 750, LINE_W = 7;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };
const seatKey = (code) => "fake-artist-seat-" + code;

let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastMsg = Date.now(), first = true;
let lastNudge = 0, nudgeAt = 0, overShown = -1, inking = null, panelKey = "", focusId = null, hoverId = null, revealHidden = false;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

// ---------- icons ----------
const svg = (d, sw = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  soundOn: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  soundOff: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
  exit: svg('<path d="M10 4H5v16h5"/><path d="M15 8l4 4-4 4M19 12H9"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  pen: svg('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>', 2.4),
  bell: svg('<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/>', 2.4),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  check: svg('<path d="M5 12l5 5L20 7"/>', 2.6),
};
$$("[data-icon]").forEach((el) => (el.innerHTML = ICON[el.dataset.icon]));

// ---------- seat and connection ----------
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  store.set(seatKey(j.code), j.token); store.set("fake-artist-last", j.code);
  history.replaceState(null, "", "/?room=" + j.code);
  connect();
}
const setConn = (on) => $$("[data-conn]").forEach((el) => el.classList.toggle("on", on));
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); setConn(true); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state);
    else if (m.type === "congrats") onCongrats(m);
    else if (m.type === "ink") onInk(m);
    else if (m.type === "error") { toast(esc(m.message), "bad"); submitting = false; renderConfirm(); }
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    setConn(false);
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is now open in another tab. Tabs in one browser share a seat, so use a private window or another browser for a second artist.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`);
    if (e.code === 4002) { store.del(seatKey(room)); return openModal(`<h2>Removed from the gallery</h2><p>The host removed you from this room.</p><div class="modal-foot"><a class="btn primary" href="/">Back to the start</a></div>`); }
    if (e.code === 1006 && retry > 2) post(`/api/${room}/resume`, { token: seat.token }).catch(() => { store.del(seatKey(room)); location.href = "/"; });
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
addEventListener("online", resync);
addEventListener("pageshow", resync);
const send = (a) => { if (ws?.readyState === 1) { ws.send(JSON.stringify(a)); return true; } toast("Reconnecting…", "bad"); return false; };

// ---------- landing ----------
let mode = "create";
const inviteOnly = () => !!room && !store.get(seatKey(room));
function setMode(m) {
  mode = m;
  $$("#entry [role=tab]").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === m)));
  $("#codeRow").hidden = m !== "join";
  $("#entryBtn").textContent = m === "join" ? "Join room" : "Create room";
  $("#homeErr").textContent = "";
}
function codeFrom(text) {
  const m = String(text).match(/room=([A-Za-z]{4})/);
  return (m ? m[1] : String(text)).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}
async function boot() {
  syncSound();
  const token = room && store.get(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); } catch { store.del(seatKey(room)); }
  }
  show("home");
  heroLoop();
  $("#nameInput").value = store.get("fake-artist-name") || "";
  if (inviteOnly()) {
    $("#entry .seg").hidden = true; $("#entryTitle").hidden = false; $("#newRoom").hidden = false;
    $("#homeEyebrow").textContent = `You are invited to room ${room}`;
    setMode("join");
    $("#codeInput").value = room; $("#codeInput").readOnly = true;
    ($("#nameInput").value ? $("#entryBtn") : $("#nameInput")).focus();
  } else {
    setMode("create");
    const last = store.get("fake-artist-last");
    if (last && store.get(seatKey(last))) { const r = $("#resume"); r.hidden = false; r.textContent = `Return to room ${last}`; r.href = `/?room=${last}`; }
  }
}
$$("#entry [role=tab]").forEach((t) => t.addEventListener("click", () => setMode(t.dataset.tab)));
$("#codeInput").addEventListener("input", (e) => { if (!e.target.readOnly) e.target.value = codeFrom(e.target.value); });
$("#entryForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = codeFrom($("#codeInput").value);
  $("#homeErr").textContent = "";
  if (!name) return ($("#homeErr").textContent = "Please enter a name.");
  if (mode === "join" && code.length !== 4) return ($("#homeErr").textContent = "Room codes are 4 letters.");
  store.set("fake-artist-name", name);
  const btn = $("#entryBtn"), label = btn.textContent;
  btn.disabled = true; btn.textContent = mode === "join" ? "Joining…" : "Creating…";
  try { enter(await post(mode === "join" ? `/api/${code}/join` : "/api/create", { name })); }
  catch (err) { $("#homeErr").textContent = err.message; }
  btn.disabled = false; btn.textContent = label;
});
function show(id) {
  for (const s of ["home", "lobby", "game"]) $("#" + s).hidden = s !== id;
  document.body.dataset.screen = id;
}

// ---------- sound ----------
let soundOn = store.get("fake-artist-sound") !== "off", actx = null;
function tone(f, at = 0, dur = 0.2, type = "sine", g = 0.07) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
function noise(at, dur, g = 0.12, f = 2400) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI); const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = "bandpass"; fl.frequency.value = f; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); } catch {} }
const sfx = {
  scratch: (ms = 500) => noise(0, ms / 1000, 0.09, 3200),
  turn: () => { tone(660, 0, 0.18, "triangle"); tone(990, 0.12, 0.3, "triangle"); },
  vote: () => { tone(220, 0, 0.08, "square", 0.04); tone(330, 0.03, 0.1, "triangle", 0.05); },
  nudge: () => [0, 0.2].forEach((a) => tone(1046, a, 0.45, "sine", 0.09)),
  reveal: () => { [392, 523, 659].forEach((f, i) => tone(f, i * 0.12, 0.35, "triangle", 0.07)); },
  sting: () => { tone(220, 0, 0.5, "sawtooth", 0.035); tone(207, 0.05, 0.5, "sawtooth", 0.03); },
  fanfare: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, i === 3 ? 0.8 : 0.2, "triangle", 0.08)); },
};
function syncSound() {
  $$("[data-act=sound]").forEach((b) => { b.setAttribute("aria-pressed", String(soundOn)); b.innerHTML = soundOn ? ICON.soundOn : ICON.soundOff; });
  $$("[data-act=leave]").forEach((b) => (b.innerHTML = ICON.exit));
}

// ---------- toasts, modal, rules ----------
function toast(msg, kind = "") {
  const t = document.createElement("div");
  t.className = "toast " + kind; t.innerHTML = msg;
  $("#toasts").append(t);
  setTimeout(() => (t.style.opacity = "0"), 3800); setTimeout(() => t.remove(), 4300);
}
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; $("#modalCard").querySelector("button, a")?.focus(); }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
const RULES = `<h2>How the exhibition works</h2>
<p>Each round one player is the <b>Question Master</b>. They pick a category from the list, which everyone sees, and type a secret title. Every other player is an artist, and one artist, picked at random, is secretly the <b>Fake Artist</b>: they see the category but not the title.</p>
<h3>Drawing</h3><ul><li>The Question Master picks who draws first. Turns then go round the table, twice.</li><li>On your turn draw <b>one continuous line</b>: press, drag, and release. Then submit it, or undo and try again.</li><li>The Question Master does not draw. Away players are skipped.</li></ul>
<h3>Voting</h3><ul><li>After two laps every artist points at who they think the Fake Artist is. Votes are secret until the last one is in.</li><li>The Fake Artist is caught only if they alone have the most votes. A tie, or the wrong person, and the fake escapes.</li><li>A caught Fake Artist gets one guess at the title. An exact match counts at once; anything else the Question Master judges.</li></ul>
<h3>Scoring</h3><ul><li>Fake escapes, or guesses the title: the Fake Artist and the Question Master score <b>2</b> each.</li><li>Fake caught and wrong: every other artist scores <b>1</b>.</li><li>First to the target score (5 by default) wins. A shared top score is a shared win.</li></ul>
<h3>Joining late</h3><p>Someone who joins mid-round watches it out without seeing the title, and is dealt in when the next round starts. The Question Master passes to the left each round.</p>
<div class="modal-foot"><button class="btn primary" data-act="close">Got it</button></div>`;

// ---------- reads of the server's frame ----------
const R = () => S.round;
const P = (id) => S.players.find((p) => p.id === id);
const colorOf = (id) => P(id)?.color ?? "#888";
const nameOf = (id) => (id === S.youId ? "You" : P(id)?.name ?? "Someone");
const who = (id) => `<span class="pn" style="--pc:${colorOf(id)}">${esc(nameOf(id))}</span>`;
const isQm = () => R()?.qm === S.youId;
const myTurn = () => S.phase === "play" && R()?.stage === "draw" && R().drawer === S.youId;
const lineNo = () => { const r = R(); return r.lines.length + r.skipped.length + 1; };

// ---------- state ----------
function onState(next) {
  const prev = S; S = next;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge && S.nudge.to.includes(S.youId)) {
    nudgeAt = Date.now(); sfx.nudge();
    toast(`${ICON.bell.replace("<svg", '<svg style="width:16px;height:16px;vertical-align:-3px;margin-right:6px"')}<b>${esc(P(S.nudge.from)?.name ?? "Someone")}</b> nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}. The gallery is waiting on you.`, "nudge");
    const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
  } else if (nid > lastNudge) nudgeAt = Date.now();
  lastNudge = nid;
  $$("[data-room]").forEach((e) => (e.textContent = S.code));
  if (S.phase === "lobby") { show("lobby"); renderLobby(); first = false; return; }
  show("game");
  narrate(prev);
  renderGame();
  first = false;
}

// Sounds and line animations for what changed since the last frame.
function narrate(prev) {
  const r = R(), pr = prev?.round;
  const sameRound = pr && r && pr.n === r.n && prev.games === S.games;
  if (!sameRound) { pending = null; submitting = false; revealHidden = false; focusId = null; anim = null; shown = r?.lines.length ?? 0; }
  if (sameRound && r.lines.length > shown) {
    const idx = r.lines.length - 1;
    if (r.lines[idx].by === S.youId) { pending = null; submitting = false; shown = r.lines.length; }
    else if (!first) startAnim(idx);
    else shown = r.lines.length;
  }
  if (!myTurn()) { if (pending && !submitting) pending = null; }
  if (first) return;
  const wasMine = prev && prev.phase === "play" && pr?.stage === "draw" && pr.drawer === S.youId;
  if (myTurn() && !wasMine) sfx.turn();
  if (r?.stage === "choose" && isQm() && pr?.stage !== "choose") sfx.turn();
  if (r?.stage === "vote" && pr?.stage === "draw") sfx.turn();
  if (r?.stage === "done" && pr?.stage !== "done") r.winner === "fake" ? sfx.sting() : sfx.reveal();
  if (r?.stage === "guess" && pr?.stage === "vote") sfx.reveal();
}

function renderGame() {
  const r = R();
  $("#chips").innerHTML = `<span class="chip">Round <b>${r?.n ?? "-"}</b></span><span class="chip">First to <b>${S.opts.target}</b></span>${r?.category ? `<span class="chip">Category <b>${esc(r.category)}</b></span>` : ""}`;
  $("#targetTag").textContent = `first to ${S.opts.target}`;
  renderTurnbar(); renderPlacard(); renderArtists(); renderHistory(); renderPanel(); renderReveal(); renderConfirm(); drawBase();
  if (S.phase === "over" && overShown !== S.games) {
    overShown = S.games;
    if (!first) { sfx.fanfare(); celebrate({ seed: 1 }); setTimeout(() => S.phase === "over" && openModal(finalHTML()), 1700); }
  }
}

function renderTurnbar() {
  const r = R(), bar = $("#turnbar"), wait = S.waiting ?? [];
  let pc = "var(--ink)", pen = "", big = "", sub = "", mine = false;
  if (S.phase === "over") {
    const w = S.winners;
    big = w.includes(S.youId) ? (w.length > 1 ? "You share the win!" : "You win the exhibition!") : `${w.map((id) => esc(P(id)?.name)).join(" & ")} ${w.length > 1 ? "share the win" : "wins the exhibition"}`;
    sub = "First to the target score. Congratulate them, or the host can hang a new show.";
    pc = colorOf(w[0]);
  } else if (S.you_out) {
    big = "You are watching this round"; sub = "You joined mid-round, so you will be dealt in when the next round starts.";
  } else if (r.stage === "choose") {
    pc = colorOf(r.qm); mine = isQm();
    big = mine ? "You are the Question Master" : `${esc(nameOf(r.qm))} is choosing a title`;
    sub = mine ? "Pick a category, type a secret title, and choose who draws first." : "The Question Master picks a category and a secret title.";
  } else if (r.stage === "draw") {
    pc = colorOf(r.drawer); mine = myTurn();
    pen = `<span class="pen ${inking === r.drawer || (mine && pending && !pending.done) ? "live" : ""}">${ICON.pen}</span>`;
    big = mine ? "Your turn. Draw one line." : `${esc(nameOf(r.drawer))} is drawing`;
    sub = mine ? (pending?.done ? "Happy with it? Submit the line, or undo and redraw." : "Press, drag and release. One continuous stroke.") : `Line ${Math.min(lineNo(), r.order.length)} of ${r.order.length}${r.youAreFake ? ". Blend in." : ""}`;
  } else if (r.stage === "vote") {
    const voter = r.dealt.includes(S.youId);
    mine = voter && !r.myVote;
    big = "Who is the Fake Artist?";
    sub = `${r.voted.length} of ${r.dealt.length} votes in.${voter ? (r.myVote ? " You can change your vote until the last one lands." : " Place your red dot.") : ""}`;
    pc = "var(--red)";
  } else if (r.stage === "guess") {
    pc = colorOf(r.fake); mine = r.fake === S.youId;
    big = mine ? "You were caught! Guess the title." : `${esc(nameOf(r.fake))} was caught!`;
    sub = mine ? "Name the title to steal the round." : "They get one guess at the title.";
  } else if (r.stage === "judge") {
    pc = colorOf(r.qm); mine = isQm();
    big = mine ? "Judge the guess" : `${esc(nameOf(r.qm))} is judging the guess`;
    sub = `The Fake Artist guessed "${esc(r.guess)}".`;
  } else if (r.stage === "done") {
    pc = colorOf(r.fake);
    big = outcomeLine(r);
    sub = "Anyone can hang the next canvas.";
  }
  const canNudge = S.phase === "play" && wait.length && !wait.includes(S.youId) && !S.you_out;
  const mineN = S.nudge && S.nudge.from === S.youId && Date.now() - nudgeAt < 2000;
  bar.className = "turnbar" + (mine ? " mine" : "");
  bar.style.setProperty("--pc", pc);
  bar.innerHTML = `${pen}<div><div class="big">${big}</div><div class="sub">${sub}</div></div><span class="grow"></span>${canNudge ? `<button class="btn small ${mine ? "" : "ghost"}" type="button" data-act="nudge" title="Nudge ${wait.map((id) => esc(P(id)?.name)).join(", ")}">${ICON.bell.replace("<svg", '<svg style="width:15px;height:15px"')}Nudge${mineN && S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}</button>` : ""}`;
  $("#frame").classList.toggle("live", S.phase === "play" && r?.stage === "draw");
  $("#frame").style.setProperty("--pc", pc);
  $("#paper").style.setProperty("--pc", pc);
  $("#paper").classList.toggle("can-draw", myTurn() && !pending);
}
function outcomeLine(r) {
  if (r.outcome === "caught") return `${esc(nameOf(r.fake))} ${r.fake === S.youId ? "were" : "was"} caught. The artists score!`;
  if (r.outcome === "guessed") return `${esc(nameOf(r.fake))} ${r.fake === S.youId ? "were" : "was"} caught, but guessed the title!`;
  if (r.outcome === "tie") return `A tied vote. ${esc(nameOf(r.fake))} slipped away!`;
  return `Wrong artist! ${esc(nameOf(r.fake))} ${r.fake === S.youId ? "were" : "was"} the fake.`;
}

function renderPlacard() {
  const r = R(), done = r?.stage === "done";
  const title = r?.word ? esc(r.word) : r?.category ? "? ? ?" : "Untitled";
  $("#placard").innerHTML = `<span class="ttl ${r?.word ? "" : "secret"}">${title}</span>
    <span class="meta">${r?.category ? `${esc(r.category)}` : "Category to be announced"}</span>
    <span class="meta">${r ? `Exhibition No. ${r.n} · curated by ${esc(nameOf(r.qm))}` : ""}</span>
    <span class="meta">${r ? `${r.lines.length} felt pen line${r.lines.length === 1 ? "" : "s"} on paper` : ""}</span>
    ${done || (r?.fake && isQm()) ? `<span class="meta">Fake: ${who(r.fake)}</span>` : ""}`;
}

function roleHTML() {
  const r = R();
  if (S.you_out) return `<div class="role"><div class="card-x">?</div><div><p class="muted">The title is hidden from you this round.</p><p>Category: <b>${esc(r.category ?? "being chosen")}</b></p></div></div>`;
  if (isQm()) return `<div class="role"><div class="card-x">QM</div><div><p class="muted">You are the Question Master. You do not draw.</p><div class="word">${esc(r.word)}</div><p>The Fake Artist is ${who(r.fake)}.</p></div></div>`;
  if (r.youAreFake) return `<div class="role"><div class="card-x fake">X</div><div><p class="muted">You are the Fake Artist. Nobody told you the title.</p><div class="word">${esc(r.category)}</div><p>Watch the others, draw something that fits, and do not get caught.</p></div></div>`;
  return `<div class="role"><div class="card-x">${esc((r.word ?? "?")[0].toUpperCase())}</div><div><p class="muted">The title, in ${esc(r.category)}:</p><div class="word">${esc(r.word)}</div><p>Show you know it, but not so clearly the fake can guess it.</p></div></div>`;
}

function renderPanel() {
  const r = R(), el = $("#panel");
  let key, html;
  if (S.phase === "over") {
    key = `over-${S.games}`;
    html = `<h3>${S.winners.map((id) => esc(nameOf(id))).join(" & ")} ${S.winners.length === 1 && S.winners[0] !== S.youId ? "wins" : "win"}!</h3>
      <p class="muted">${outcomeLine(r)} The title was <b>${esc(r.word)}</b>.</p>
      <div class="row"><button class="btn red cheer" type="button" data-act="cheer">Congratulate</button><button class="btn" type="button" data-act="final">Final standings</button>${S.isHost ? '<button class="btn primary" type="button" data-act="start">New exhibition</button>' : '<span class="muted">The host can start a new exhibition.</span>'}</div>`;
  } else if (r.stage === "choose" && isQm()) {
    key = `choose-${r.n}-${r.qm}`;
    if (panelKey === key) return;
    const opts = CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join("");
    html = `<h3>Choose the subject</h3><p class="muted">Everyone, the Fake Artist included, sees the category. Only the real artists see the title.</p>
      <form id="chooseForm" autocomplete="off"><div class="row">
        <label>Category<select id="catSel"><option value="">Pick from 100 categories…</option>${opts}</select></label>
        <button class="btn" type="button" data-act="randomcat">Surprise me</button>
      </div><div class="row" style="margin-top:10px">
        <label>Secret title<input id="wordInput" maxlength="40" placeholder="e.g. Giraffe"></label>
        <label>First to draw<select id="firstSel">${r.dealt.map((id) => `<option value="${id}">${esc(nameOf(id))}</option>`).join("")}</select></label>
        <button class="btn primary" type="submit">Hang the canvas</button>
      </div></form>`;
  } else if (r.stage === "choose") {
    key = `wait-${r.n}-${r.qm}`;
    html = `<h3>Fresh paper on the easel</h3><p class="muted">${esc(nameOf(r.qm))} is picking one of 100 categories and writing a title for the artists. One of you will be the Fake Artist.</p>`;
  } else if (r.stage === "draw") {
    key = `draw-${r.n}-${S.you_out}`;
    html = roleHTML();
  } else if (r.stage === "vote") {
    const voter = r.dealt.includes(S.youId);
    key = `vote-${r.n}-${r.myVote}-${r.voted.length}`;
    html = voter ? `<h3>Point at the Fake Artist</h3><p class="muted">The category was ${esc(r.category)}${r.youAreFake ? ". Point at someone else to cover your tracks." : `, the title ${esc(r.word)}.`}</p>
      <div class="votes">${r.dealt.filter((id) => id !== S.youId).map((id) => `<button class="vote ${r.myVote === id ? "mine" : ""}" type="button" data-vote="${id}" style="--pc:${colorOf(id)}"><i class="swatch"></i>${esc(nameOf(id))}${r.myVote === id ? '<i class="dot"></i>' : ""}</button>`).join("")}</div>`
      : `${roleHTML()}<p class="muted" style="margin-top:10px">The artists are voting.</p>`;
  } else if (r.stage === "guess" && r.fake === S.youId) {
    key = `guess-${r.n}`;
    if (panelKey === key) return;
    html = `<h3>One guess</h3><p class="muted">The category is ${esc(r.category)}. Name the title and you and the Question Master score 2 each.</p>
      <form id="guessForm" class="row" autocomplete="off"><label>Your guess<input id="guessInput" maxlength="40" placeholder="The title is…"></label><button class="btn primary" type="submit">Guess</button></form>`;
  } else if (r.stage === "judge" && isQm()) {
    key = `judge-${r.n}`;
    html = `<h3>Close enough?</h3><p>${who(r.fake)} guessed <b>"${esc(r.guess)}"</b>. Your title was <b>"${esc(r.word)}"</b>.</p>
      <div class="row"><button class="btn primary" type="button" data-judge="1">Count it</button><button class="btn" type="button" data-judge="0">Not it</button></div>`;
  } else if (r.stage === "guess" || r.stage === "judge") {
    key = `wait2-${r.n}-${r.stage}`;
    html = `${roleHTML()}<p class="muted" style="margin-top:10px">${r.stage === "guess" ? `${esc(nameOf(r.fake))} is guessing the title.` : `${esc(nameOf(r.qm))} is judging the guess "${esc(r.guess)}".`}</p>`;
  } else {
    key = `done-${r.n}-${focusId}`;
    const pts = Object.entries(r.points ?? {});
    html = `<h3>${outcomeLine(r)}</h3>
      <p class="muted">The title was <b>${esc(r.word)}</b>.${r.guess ? ` The fake guessed "${esc(r.guess)}".` : ""} ${pts.length ? pts.map(([id, n]) => `${who(id)} +${n}`).join(", ") : "Nobody scores."}</p>
      <p class="muted">${votesLine(r)}</p>
      <div class="row"><button class="btn" type="button" data-act="peek">${focusId ? "Show every line" : "Show the fake's lines"}</button><button class="btn" type="button" data-act="hidereveal">${revealHidden ? "Show the label" : "Look at the drawing"}</button><button class="btn primary" type="button" data-act="next">Next round</button></div>`;
  }
  if (key === panelKey && !["vote", "done", "draw"].includes(r?.stage)) return;
  panelKey = key; el.innerHTML = html;
  if ($("#wordInput")) $("#wordInput").focus();
  if ($("#guessInput")) $("#guessInput").focus();
}
const votesLine = (r) => {
  if (!r.votes) return "";
  const by = {};
  for (const [v, t] of Object.entries(r.votes)) (by[t] ??= []).push(v);
  return "Votes: " + Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([t, vs]) => `${who(t)} ${"<i class='dot' style='width:10px;height:10px;vertical-align:-1px'></i>".repeat(vs.length)}`).join(" · ");
};

function renderReveal() {
  const r = R(), el = $("#reveal");
  const on = S.phase !== "lobby" && r?.stage === "done";
  el.hidden = !on;
  if (!on) { el.dataset.k = ""; return; }
  el.classList.toggle("peek", revealHidden);
  const k = `${S.games}-${r.n}`;
  if (el.dataset.k === k) return;
  el.dataset.k = k;
  const caught = r.winner === "artists";
  el.innerHTML = `<div class="slip"><div class="k">The title was</div><div class="t">${esc(r.word)}</div>
    <div class="v">The Fake Artist was ${who(r.fake)}</div>
    <span class="stamp ${caught ? "caught" : "escaped"}">${caught ? "Forgery exposed" : r.outcome === "guessed" ? "Caught, but guessed it" : "The fake escaped"}</span></div>`;
}

function renderArtists() {
  const r = R(), wait = S.waiting ?? [], canNudge = S.phase === "play" && !wait.includes(S.youId) && !S.you_out;
  const done = r?.stage === "done" || S.phase === "over";
  $("#artists").innerHTML = S.players.map((p, i) => {
    const drawing = r?.stage === "draw" && r.drawer === p.id;
    const drew = r ? r.lines.filter((l) => l.by === p.id).length : 0;
    let status = p.colorName;
    if (p.away) status += " · away";
    else if (p.out) status += " · sitting out";
    else if (r?.qm === p.id) status += " · Question Master";
    else if (r?.stage === "draw" || (r?.stage === "vote" && !r.voted.includes(p.id))) status += ` · ${drew}/2 lines`;
    else if (r?.stage === "vote") status += " · voted";
    const fakeTag = r?.fake === p.id && (done || isQm() || r.stage === "guess" || r.stage === "judge");
    const tags = `${r?.qm === p.id && S.phase === "play" ? '<span class="role-tag">QM</span>' : ""}${fakeTag ? '<span class="role-tag x">Fake</span>' : ""}${p.id === S.youId && r?.youAreFake && !fakeTag ? '<span class="role-tag x">You: fake</span>' : ""}`;
    const nudge = canNudge && wait.includes(p.id) ? `<button class="nudge" type="button" data-act="nudge" title="Nudge ${esc(p.name)}">${ICON.bell}Nudge</button>` : "";
    const pips = Array.from({ length: S.opts.target }, (_, k) => `<i class="${k < p.score ? "on" : ""}"></i>`).join("");
    return `<li class="${drawing || wait.includes(p.id) ? "turn" : ""} ${p.away || !p.online ? "off" : ""} ${focusId === p.id ? "hl" : ""}" style="--pc:${p.color}" data-pid="${p.id}">
      <span class="swatch" title="${esc(p.colorName)}">${drawing ? ICON.pen : ""}</span>
      <span class="nm"><b>${esc(p.name)}${i === S.you ? " (you)" : ""}</b><small>${esc(status)}</small><span class="pips">${pips}</span></span>
      ${tags}${nudge}<span class="score">${p.score}</span></li>`;
  }).join("");
}

// ---------- canvas ----------
const base = $("#base"), inkC = $("#ink"), bctx = base.getContext("2d"), ictx = inkC.getContext("2d");
let pending = null, submitting = false, anim = null, shown = 0;
function fit() {
  const rect = base.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2.5);
  for (const c of [base, inkC]) {
    const w = Math.max(1, Math.round(rect.width * dpr)), h = Math.max(1, Math.round(rect.height * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    c.getContext("2d").setTransform(w / W, 0, 0, h / H, 0, 0);
  }
  drawBase(); drawInk();
}
new ResizeObserver(fit).observe($("#paper"));
// Midpoint quadratic smoothing keeps the stroke on the points the player drew, with no corners between samples.
function stroke(ctx, pts, color, { upto = pts.length / 2, width = LINE_W, alpha = 1 } = {}) {
  const n = Math.min(pts.length / 2, Math.max(1, Math.floor(upto)));
  if (n < 1) return;
  ctx.save();
  ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  if (n === 1) ctx.lineTo(pts[0] + 0.01, pts[1]);
  for (let i = 1; i < n - 1; i++) {
    const x = pts[i * 2], y = pts[i * 2 + 1];
    ctx.quadraticCurveTo(x, y, (x + pts[i * 2 + 2]) / 2, (y + pts[i * 2 + 3]) / 2);
  }
  if (n > 1) ctx.lineTo(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);
  ctx.stroke(); ctx.restore();
}
function drawLines(ctx, lines, { anim: a = null, focus = null, width = LINE_W } = {}) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore();
  lines.forEach((l, i) => {
    if (a && i > a.idx) return;
    const upto = a && i === a.idx ? a.p * (l.pts.length / 2) : undefined;
    stroke(ctx, l.pts, colorOf(l.by), { upto, width, alpha: focus && l.by !== focus ? 0.14 : 1 });
  });
}
function drawBase() {
  if (!S || S.phase === "lobby" || !R()) return;
  drawLines(bctx, R().lines, { anim, focus: (R().stage === "done" && hoverId) || focusId });
}
function drawInk() {
  ictx.save(); ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.clearRect(0, 0, inkC.width, inkC.height); ictx.restore();
  if (pending) stroke(ictx, pending.pts, colorOf(S.youId), { alpha: pending.done ? 0.92 : 1 });
}
function startAnim(idx) {
  const l = R().lines[idx];
  let len = 0;
  for (let i = 2; i < l.pts.length; i += 2) len += Math.hypot(l.pts[i] - l.pts[i - 2], l.pts[i + 1] - l.pts[i - 1]);
  shown = R().lines.length;
  sfx.scratch(Math.min(900, 250 + len * 0.6));
  if (REDUCED || document.hidden) { anim = null; return; }
  const dur = Math.min(1100, 260 + len * 0.7), t0 = performance.now(), n = R()?.n;
  anim = { idx, p: 0 };
  const tick = (now) => {
    if (!anim || R()?.n !== n) return;
    anim.p = Math.min(1, (now - t0) / dur);
    drawBase();
    if (anim.p < 1) requestAnimationFrame(tick); else { anim = null; drawBase(); }
  };
  requestAnimationFrame(tick);
}
const toWorld = (e) => { const r = inkC.getBoundingClientRect(); return [Math.max(0, Math.min(W, ((e.clientX - r.left) / r.width) * W)), Math.max(0, Math.min(H, ((e.clientY - r.top) / r.height) * H))]; };
inkC.addEventListener("pointerdown", (e) => {
  if (!S || !myTurn() || pending || submitting) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  e.preventDefault();
  inkC.setPointerCapture(e.pointerId);
  pending = { pts: toWorld(e), done: false, pid: e.pointerId };
  send({ type: "ink", on: true });
  $("#paper").classList.remove("can-draw");
  drawInk(); renderTurnbar();
});
inkC.addEventListener("pointermove", (e) => {
  if (!pending || pending.done || e.pointerId !== pending.pid) return;
  const batch = e.getCoalescedEvents?.();
  for (const ev of batch?.length ? batch : [e]) {
    const [x, y] = toWorld(ev), p = pending.pts;
    if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) >= 1.5 && p.length < 2990) p.push(x, y);
  }
  drawInk();
});
function endStroke(e) {
  if (!pending || pending.done || e.pointerId !== pending.pid) return;
  pending.done = true;
  send({ type: "ink", on: false });
  let len = 0; const p = pending.pts;
  for (let i = 2; i < p.length; i += 2) len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  if (len < 6) { pending = null; toast("That was a dot. Press, drag and release to draw a line."); }
  drawInk(); renderConfirm(); renderTurnbar();
}
inkC.addEventListener("pointerup", endStroke);
inkC.addEventListener("pointercancel", endStroke);
inkC.addEventListener("lostpointercapture", endStroke);
function renderConfirm() {
  const show = !!pending?.done && myTurn();
  $("#confirm").hidden = !show;
  $$("#confirm button").forEach((b) => (b.disabled = submitting));
  $("#paper").classList.toggle("can-draw", !!S && myTurn() && !pending);
  if (!pending) drawInk();
}
function undo() { if (!pending || submitting) return; pending = null; drawInk(); renderConfirm(); renderTurnbar(); }
function submit() {
  if (!pending?.done || submitting || !myTurn()) return;
  const pts = simplify(pending.pts, 0.8).map((v) => Math.round(v));
  if (send({ type: "draw", pts })) { submitting = true; renderConfirm(); }
}
// Ramer-Douglas-Peucker on a flat [x, y, x, y] list.
function simplify(pts, eps) {
  const n = pts.length / 2;
  if (n < 3) return pts;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = pts[a * 2], ay = pts[a * 2 + 1], bx = pts[b * 2], by = pts[b * 2 + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i * 2] - dx * pts[i * 2 + 1] + bx * ay - by * ax) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (best > eps) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
  return out;
}
function onInk(m) {
  inking = m.on ? m.from : null;
  if (S?.phase === "play") renderTurnbar();
}

// ---------- the log: past exhibitions ----------
const thumbs = new Map();
function thumb(h, w = 280) {
  const k = `${S.games}-${h.n}-${w}`;
  if (thumbs.has(k)) return thumbs.get(k);
  const c = document.createElement("canvas"); c.width = w; c.height = Math.round((w * H) / W);
  const ctx = c.getContext("2d"); ctx.fillStyle = "#fdfcf8"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
  for (const l of h.lines) stroke(ctx, l.pts, colorOf(l.by), { width: w < 400 ? 12 : LINE_W });
  const url = c.toDataURL("image/png");
  thumbs.set(k, url);
  return url;
}
const resultTag = (h) => h.winner === "artists" ? '<span class="res caught">Fake caught</span>' : h.outcome === "guessed" ? '<span class="res escaped">Caught, guessed it</span>' : '<span class="res escaped">Fake escaped</span>';
function renderHistory() {
  const list = [...(S.history ?? [])].reverse();
  const key = `${S.games}-${list.length}-${S.players.map((p) => p.name + p.color).join()}`;
  if ($("#history").dataset.k === key) return;
  $("#history").dataset.k = key;
  $("#history").innerHTML = list.length ? list.map((h) => `<li data-hist="${h.n}"><div class="thumb"><img alt="Drawing of ${esc(h.word)}" src="${thumb(h)}"></div>
    <div class="cap"><b>${esc(h.word)}</b>No. ${h.n} · ${esc(h.category)}<br>QM ${who(h.qm)}<br>Fake ${who(h.fake)}<br>${resultTag(h)}</div></li>`).join("")
    : '<li class="empty">Finished drawings hang here, with who was the Question Master and who was the fake.</li>';
}
function histModal(n) {
  const h = S.history.find((x) => x.n === n); if (!h) return;
  const by = {};
  for (const [v, t] of Object.entries(h.votes ?? {})) (by[t] ??= []).push(v);
  openModal(`<h2><em>${esc(h.word)}</em></h2><p class="muted">Exhibition No. ${h.n} · ${esc(h.category)}</p>
    <div class="big-view"><img alt="" src="${thumb(h, 900)}"></div>
    <p>Question Master ${who(h.qm)}. Fake Artist ${who(h.fake)}. ${resultTag(h)}${h.guess ? `. The fake guessed "${esc(h.guess)}"` : ""}.</p>
    <p class="muted">${Object.entries(by).map(([t, vs]) => `${who(t)} got ${vs.length} vote${vs.length > 1 ? "s" : ""}`).join(", ") || "No votes were cast."}</p>
    <div class="modal-foot"><button class="btn primary" data-act="close">Close</button></div>`);
}

// ---------- lobby ----------
const invite = () => new URL("/?room=" + S.code, location.origin).href;
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = invite();
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li class="${p.online ? "" : "off"}" style="--pc:${p.color}"><i class="swatch" title="${esc(p.colorName)}"></i><span class="nm">${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""} <em>· ${esc(p.colorName)}</em></span>${p.host ? '<span class="tag">Host</span>' : ""}${S.isHost && i !== S.you ? `<button class="link" type="button" data-remove="${p.id}">Remove</button>` : ""}</li>`).join("")
    + Array.from({ length: Math.max(0, S.max - S.players.length) }, () => '<li class="empty"><i class="swatch hollow"></i><span class="nm">Open seat</span></li>').join("");
  $("#lobbyOpts").innerHTML = `<div class="opt-row"><span class="opt-text"><b>Target score</b><small>First artist to reach it wins. The box says 5.</small></span>
    <span class="segs">${S.targets.map((t) => `<button type="button" data-target="${t}" aria-pressed="${S.opts.target === t}" ${S.isHost ? "" : "disabled"}>${t}</button>`).join("")}</span></div>
    <div class="opt-row"><span class="opt-text"><b>Colours</b><small>Dealt at random from ten pens chosen to tell apart, colour-blind friendly.</small></span></div>
    <div class="opt-row"><span class="opt-text"><b>Late arrivals</b><small>Join any time. They sit out the round in progress and are dealt in at the next.</small></span></div>`;
  const k = S.players.length, short = Math.max(0, S.min - k);
  $("#startBtn").hidden = !S.isHost;
  $("#startBtn").disabled = short > 0;
  $("#lobbyNote").textContent = S.isHost ? (short ? `You need ${short} more artist${short > 1 ? "s" : ""} (5 to 10 can play). Share the invite.` : "Everyone here? Open the exhibition.") : short ? `Waiting for ${short} more artist${short > 1 ? "s" : ""}, then for the host to start.` : "Waiting for the host to start.";
  $("#lobbyNote").classList.toggle("bad", short > 0 && S.isHost);
}
async function copyInvite(btn) {
  try {
    await navigator.clipboard.writeText(invite());
    const l = btn.querySelector(".lbl") ?? btn, old = l.textContent;
    l.textContent = "Copied!"; setTimeout(() => (l.textContent = old), 1500);
    toast("Invite link copied.");
  } catch {
    const i = $("#shareLink");
    if (i && !i.closest("[hidden]")) { i.select(); toast("Press Ctrl+C to copy the invite link."); } else toast("Copy the invite link from your address bar.", "bad");
  }
}

// ---------- end of game ----------
function finalHTML() {
  const rows = [...S.players].sort((a, b) => b.score - a.score);
  return `<h2>${S.winners.includes(S.youId) ? (S.winners.length > 1 ? "You share the win!" : "You win!") : `${S.winners.map((id) => esc(P(id)?.name)).join(" & ")} ${S.winners.length > 1 ? "share the win" : "wins"}!`}</h2>
    <ol class="standings">${rows.map((p) => `<li class="${S.winners.includes(p.id) ? "win" : ""}" style="--pc:${p.color}"><i class="swatch"></i>${esc(p.name)}${p.id === S.youId ? " (you)" : ""}<span class="score">${p.score}</span></li>`).join("")}</ol>
    <p class="muted">${S.history.length} canvas${S.history.length === 1 ? "" : "es"} hung. They stay in the log on the right.</p>
    <div class="modal-foot"><button class="btn red cheer" data-act="cheer">Congratulate</button>${S.isHost ? '<button class="btn primary" data-act="start">New exhibition</button>' : ""}<button class="btn" data-act="close">Close</button></div>`;
}
let presses = 0;
function onCongrats(m) {
  presses = m.n;
  const ribbons = m.n % 2 === 0;
  celebrate({ seed: m.n, ribbons, sound: ribbons ? "/confetti-pop-sound-effect.mp3" : "/confetti-pop.mp3" });
  for (const b of $$(".cheer")) {
    b.querySelector(".celebrate-count")?.remove();
    const badge = Object.assign(document.createElement("span"), { className: "celebrate-count", textContent: "×" + m.n });
    b.append(badge); setTimeout(() => badge.remove(), 2000);
  }
}
// The Wits & Wagers congratulate confetti, inked in the ten pen colours.
function celebrate({ seed = 0, ribbons = true, sound, colors = ["#d55e00", "#e69f00", "#0b5fb0", "#56b4e9", "#009e73", "#cc79a7", "#6a3d9a", "#e0322b"] } = {}) {
  if (sound && soundOn) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
  if (REDUCED) return;
  const width = innerWidth, height = innerHeight, layer = document.createElement("div");
  layer.className = "celebrate-layer"; layer.setAttribute("aria-hidden", "true"); document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement("i"), early = i % 4 === 0, dir = i % 8 === 0 ? -1 : 1;
    const origin = early ? width * (dir < 0 ? 0.1 : 0.9) : Math.random() * width, drift = early ? dir * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length]; layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => { const p = f / 20; return { transform: `translate(${origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase)}px,${height * (early ? 0.77 : 1.07) * p}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 }; });
    flake.animate(frames, { duration: early ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: "both" }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement("canvas"), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext("2d");
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = "round"; ink.lineJoin = "round"; layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => { const left = (i + seed) % 2 === 0; return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45), vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] }; });
      const start = performance.now(); let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000; if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
        ink.clearRect(0, 0, width, height); ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026; if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt; r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt; r.points.unshift({ x: r.x, y: r.y, time: age });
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

// ---------- landing hero: a giraffe drawn one line at a time ----------
const HERO = [
  ["#1d1d22", [300, 420, 360, 380, 520, 385, 640, 400, 665, 465, 600, 500, 420, 500, 330, 480, 300, 420]],
  ["#e69f00", [600, 410, 640, 320, 690, 200, 720, 140, 780, 128, 805, 160, 760, 178, 722, 196]],
  ["#0b5fb0", [385, 495, 372, 560, 368, 640]],
  ["#009e73", [440, 500, 446, 580, 440, 650]],
  ["#d55e00", [575, 500, 566, 570, 560, 645]],
  ["#cc79a7", [628, 488, 640, 560, 646, 638]],
  ["#6a3d9a", [420, 425, 450, 445, 480, 420, 520, 447, 560, 425, 592, 452]],
  ["#56b4e9", [305, 430, 262, 470, 250, 525]],
  ["#882255", [710, 140, 702, 100, 690, 92, 730, 132, 738, 98, 750, 92]],
];
function heroLoop() {
  const c = $("#heroCanvas"), ctx = c.getContext("2d");
  ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
  const t0 = performance.now(), per = 700;
  const frame = (now) => {
    if ($("#home").hidden) return;
    const t = REDUCED ? 1e9 : (now - t0) % (HERO.length * per + 2600);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.restore();
    HERO.forEach(([col, pts], i) => { const p = (t - i * per) / (per * 0.8); if (p > 0) stroke(ctx, pts, col, { upto: Math.min(1, p) * (pts.length / 2) + 1, width: 11 }); });
    if (!REDUCED) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ---------- input ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act],[data-vote],[data-judge],[data-target],[data-remove],[data-hist]");
  if (!t || t.disabled) return;
  if (t.dataset.vote) { send({ type: "vote", target: t.dataset.vote }); sfx.vote(); return; }
  if (t.dataset.judge) return send({ type: "judge", ok: t.dataset.judge === "1" });
  if (t.dataset.target) return send({ type: "opts", target: Number(t.dataset.target) });
  if (t.dataset.hist) return histModal(Number(t.dataset.hist));
  if (t.dataset.remove) {
    const p = P(t.dataset.remove);
    return openModal(`<h2>Remove ${esc(p?.name)}?</h2><p>They lose their seat and can rejoin with the invite link.</p><div class="modal-foot"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="removeok" data-id="${t.dataset.remove}">Remove</button></div>`);
  }
  switch (t.dataset.act) {
    case "close": return closeModal();
    case "retake": closeModal(); return connect();
    case "copy": return copyInvite(t);
    case "sound": soundOn = !soundOn; store.set("fake-artist-sound", soundOn ? "on" : "off"); return syncSound();
    case "rules": return openModal(RULES);
    case "leave": return openModal(`<h2>Leave the gallery?</h2><p>${S?.phase === "lobby" ? "You will give up your seat." : "Your seat stays yours. While you are away your turns are skipped. Open the invite link in this browser to come back."}</p><div class="modal-foot"><button class="btn" data-act="close">Stay</button><button class="btn primary" data-act="leaveok">Leave</button></div>`);
    case "leaveok": if (S?.phase === "lobby") { send({ type: "leave" }); store.del(seatKey(room)); } setTimeout(() => (location.href = "/"), 150); return;
    case "removeok": closeModal(); return send({ type: "kick", id: t.dataset.id });
    case "start": closeModal(); return send({ type: "start" });
    case "nudge": return send({ type: "nudge" });
    case "undo": return undo();
    case "submit": return submit();
    case "randomcat": { const sel = $("#catSel"); if (sel) sel.selectedIndex = 1 + Math.floor(Math.random() * CATEGORIES.length); return $("#wordInput")?.focus(); }
    case "next": return send({ type: "next", n: R()?.n });
    case "peek": focusId = focusId ? null : R()?.fake; revealHidden = !!focusId; renderReveal(); renderArtists(); renderPanel(); return drawBase();
    case "hidereveal": revealHidden = !revealHidden; renderReveal(); return renderPanel();
    case "cheer": return send({ type: "congrats" });
    case "final": return openModal(finalHTML());
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "chooseForm") {
    e.preventDefault();
    const category = $("#catSel").value, word = $("#wordInput").value.trim();
    if (!category) return toast("Pick a category first.", "bad");
    if (!word) return toast("Type the secret title.", "bad");
    send({ type: "choose", category, word, first: $("#firstSel").value });
  } else if (e.target.id === "guessForm") {
    e.preventDefault();
    const guess = $("#guessInput").value.trim();
    if (guess) send({ type: "guess", guess });
  }
});
$("#artists").addEventListener("mouseover", (e) => {
  const li = e.target.closest("[data-pid]");
  if (!S || R()?.stage !== "done" || !li || hoverId === li.dataset.pid) return;
  hoverId = li.dataset.pid; drawBase();
});
$("#artists").addEventListener("mouseleave", () => { if (hoverId) { hoverId = null; drawBase(); } });
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea") || !S) return;
  if (pending?.done && e.key === "Enter") { e.preventDefault(); submit(); }
  else if (pending?.done && (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z"))) { e.preventDefault(); undo(); }
});
setInterval(() => { if (S?.phase === "play" && S.nudge && Date.now() - nudgeAt > 2000 && Date.now() - nudgeAt < 2400) renderTurnbar(); }, 300);
boot();
