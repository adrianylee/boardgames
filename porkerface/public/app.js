// Porkerface client: landing, lobby and table HUD. The server is the authority; scene.js animates its events in order
// and the HUD only offers moves once the last animation has finished, so nothing is revealed early.
import { createWorld, drawCoaster } from "./scene.js";
import { PIG_LOOKS, SEAT_COLORS } from "./pigs.js";
import { PESTS, claimName } from "./pests.js";

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const KEY = { name: "porkerface-name", seat: (c) => "porkerface-seat-" + c };
const KINDS = ["cockroach", "mosquito", "fly", "lice", "rat", "scorpion", "spider", "stinkbug"];
const EMOTES = [["laugh", "😂"], ["smug", "😏"], ["shock", "😱"], ["angry", "😡"], ["cry", "😭"], ["love", "😍"]];

const params = new URLSearchParams(location.search);
const urlRoom = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const inviteOf = (code) => new URL("/?room=" + code, location.origin).href;

let seat = null, ws = null, view = null, shownSeq = 0, queue = [], busy = false, retry = 0, tableKey = "";
let heatT;
let sel = { card: null, to: null, claim: null, cards: new Set(), bid: 1 };

const world = createWorld($("#world"), $("#labels"), {
  onLook: (yaw, pitch) => send({ type: "look", yaw, pitch }),
  onPick: (p) => picked(p),
  onBanner: (text) => banner(text, 3600),
  onHeat: (ms) => { document.body.classList.add("heat"); clearTimeout(heatT); heatT = setTimeout(() => document.body.classList.remove("heat"), ms); },
  name: (i) => view?.players[i]?.name ?? "A pig",
});
// A demo table behind the landing page: five pigs who are waiting for you to sit down.
world.setTable(PIG_LOOKS.map((l, i) => ({ name: l.breed, pig: i })), 0);

// ---------------------------------------------------------------- landing
function show(id) {
  for (const m of document.querySelectorAll("main.screen")) m.hidden = m.id !== id;
  document.body.dataset.screen = id;
  $("#copyInvite").hidden = $("#leaveBtn").hidden = $("#roomTag").hidden = id === "home";
}
let tab = urlRoom ? "join" : "create";
function setTab(t) {
  tab = t;
  for (const b of document.querySelectorAll("#entryTabs button")) b.setAttribute("aria-selected", String(b.dataset.tab === t));
  $("#codeRow").hidden = t !== "join";
  $("#entryGo").textContent = t === "join" ? "Join room" : "Create room";
  $("#entryErr").textContent = "";
}
for (const b of document.querySelectorAll("#entryTabs button")) b.onclick = () => setTab(b.dataset.tab);
$("#codeIn").addEventListener("input", (e) => {
  const v = e.target.value, m = v.match(/room=([A-Za-z]{4})/);
  e.target.value = (m ? m[1] : v).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
});
$("#nameIn").value = localStorage.getItem(KEY.name) ?? "";

async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
$("#entryForm").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("#nameIn").value.trim(), code = $("#codeIn").value, go = $("#entryGo"), err = $("#entryErr");
  if (!name) return (err.textContent = "Pick a name for your pig.");
  if (tab === "join" && !/^[A-Z]{4}$/.test(code)) return (err.textContent = "Room codes are 4 letters.");
  go.disabled = true;
  go.textContent = tab === "join" ? "Joining…" : "Creating…";
  try {
    localStorage.setItem(KEY.name, name);
    const s = await post(tab === "join" ? `/api/${code}/join` : "/api/create", { name });
    enter(s);
  } catch (x) {
    err.textContent = x.message;
  } finally {
    go.disabled = false;
    setTab(tab);
  }
};

function enter(s) {
  seat = s;
  localStorage.setItem(KEY.seat(s.code), s.token);
  history.replaceState(null, "", "/?room=" + s.code);
  $("#roomCode").textContent = s.code;
  connect();
}

async function boot() {
  if (urlRoom) {
    $("#codeIn").value = urlRoom;
    const token = localStorage.getItem(KEY.seat(urlRoom));
    if (token) {
      try { return enter({ ...(await post(`/api/${urlRoom}/resume`, { token })) }); }
      catch { localStorage.removeItem(KEY.seat(urlRoom)); }
    }
    // Invite mode: a join-only card with the code locked in.
    $("#entryTabs").hidden = true;
    $("#inviteHead").hidden = false;
    $("#newInstead").hidden = false;
    $("#codeIn").readOnly = true;
    setTab("join");
  } else {
    setTab("create");
    const last = Object.keys(localStorage).find((k) => k.startsWith("porkerface-seat-"));
    if (last) { const c = last.slice(-4); $("#resume").hidden = false; $("#resume").textContent = `Return to room ${c}`; $("#resume").href = "/?room=" + c; }
  }
  show("home");
  ($("#nameIn").value ? $("#entryGo") : $("#nameIn")).focus();
}

// ---------------------------------------------------------------- socket
function connect() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/api/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`);
  ws.onopen = () => { retry = 0; $("#roomTag").classList.add("live"); };
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.type === "state" || d.type === "error") { sentMove = false; $("#prompt").inert = false; }
    if (d.type === "state") onState(d.state);
    if (d.type === "error") toast(d.message);
    if (d.type === "emote") world.emote(d.from, d.e);
    if (d.type === "look") world.remoteLook(d.from, d.yaw, d.pitch);
  };
  ws.onclose = (e) => {
    $("#roomTag").classList.remove("live");
    if (e.code === 4002) { localStorage.removeItem(KEY.seat(seat.code)); toast("You were removed from the table."); return setTimeout(() => (location.href = "/"), 1500); }
    if (e.code === 4001) return toast("This seat opened in another tab.");
    setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
  };
}
const RELAY = new Set(["look", "emote"]);
let sentMove = false;
// A move locks the panel until the server answers, so a double-click never sends a stale second move.
const send = (a) => {
  if (ws?.readyState !== 1) return;
  ws.send(JSON.stringify(a));
  if (!RELAY.has(a.type) && view?.phase === "playing") { sentMove = true; $("#prompt").inert = true; }
};
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 25000);

function onState(v) {
  const first = !view, prev = view;
  view = v;
  const key = v.players.map((p) => p.pig + p.name).join("|") + "@" + v.me;
  if (first || key !== tableKey || (prev.phase === "lobby") !== (v.phase === "lobby")) {
    tableKey = key;
    world.setTable(v.players, v.me);
    world.reset(v);
    queue = [];
    shownSeq = v.seq;
    return render();
  }
  for (const e of v.events) if (e.seq > shownSeq) queue.push(e);
  shownSeq = Math.max(shownSeq, v.seq);
  pump();
  if (!busy) render();
}

async function pump() {
  if (busy) return;
  busy = true;
  render();
  while (queue.length) {
    world.fast = queue.length > 10 || document.hidden;
    const e = queue.shift();
    log(e);
    if (e.t === "start" || e.t === "lobby") { world.reset(view); queue = []; continue; }
    try { await world.play(e); } catch (x) { console.error(x); }
  }
  world.fast = false;
  await world.sync(view);
  busy = false;
  render();
}

// ---------------------------------------------------------------- HUD
const name = (i) => view.players[i]?.name ?? "?";
const isHost = () => view.me === view.host;
function render() {
  if (!view) return;
  $("#roomCode").textContent = view.code;
  if (view.phase === "lobby") { show("lobby"); renderLobby(); return; }
  show("table");
  if (!render.hinted) { render.hinted = true; setTimeout(() => $("#hint").classList.add("gone"), 9000); }
  renderStatus();
  const g = view.game;
  $("#modeChip").hidden = false;
  $("#modeChip").textContent = g.kind === "pepper" ? `Pepper · round ${g.round}` : `Pest Poker${g.royal ? " Royal" : ""}`;
  if (!$("#emotes").childElementCount) {
    for (const [e, icon] of EMOTES) {
      const b = document.createElement("button");
      b.textContent = icon; b.title = e; b.setAttribute("aria-label", e);
      b.onclick = () => send({ type: "emote", e });
      $("#emotes").append(b);
    }
  }
  if (busy) { $("#prompt").hidden = true; renderHand(false); world.setPickable({}); $("#over").hidden = true; return; }
  world.setKnown(view);
  if (view.phase === "over") return renderOver();
  $("#over").hidden = true;
  if (g.kind === "pepper") renderPepper(g); else renderPest(g);
}

function renderStatus() {
  const g = view.game;
  view.players.forEach((p, i) => {
    let text = "", turn = false, out = false;
    if (g?.kind === "pepper") {
      const s = g.seats[i];
      out = s.out;
      text = out ? "bacon" : `${s.hand + s.mat} coasters${s.plate ? " · plate ✓" : ""}${s.passed && g.stage === "bid" ? " · passed" : ""}`;
      if (g.bidder === i && g.stage === "bid") text += ` · bid ${g.bid}`;
      turn = g.turn === i || g.challenger === i && g.stage === "reveal" || g.chooser === i;
      if (g.stage === "setup" && !s.mat && !s.out) turn = true;
    } else if (g) {
      const counts = {};
      for (const c of g.table[i]) counts[c.k] = (counts[c.k] ?? 0) + 1;
      const worst = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      text = `${g.hands[i]} cards${worst ? ` · ${worst[1]}× ${PESTS[worst[0]].name}` : ""}`;
      turn = g.turn === i;
      out = g.loser === i;
    }
    if (p.bot) text = "🤖 " + text;
    else if (p.away) text = "away · " + text;
    world.status(i, text, { turn: turn && !busy, out, offline: !p.online });
  });
}

function prompt(html) {
  const el = $("#prompt");
  el.innerHTML = html;
  el.hidden = !html;
  return el;
}
const waitingText = (seats) => `Waiting for ${seats.map(name).join(", ")}…`;
const coasterImg = (() => {
  const cache = new Map();
  return (face, color) => {
    const k = face + color;
    if (!cache.has(k)) { const c = document.createElement("canvas"); c.width = c.height = 96; drawCoaster(c.getContext("2d"), 96, face, color); cache.set(k, c.toDataURL()); }
    return cache.get(k);
  };
})();

function renderPepper(g) {
  const me = view.me, s = g.seats[me], color = SEAT_COLORS[view.players[me].pig];
  renderHand(false);
  world.setPickable({});
  if (!s) return prompt("");
  const placeButtons = () => ["T", "P"].map((f) => {
    const n = s.myHand.filter((x) => x === f).length;
    return `<button class="coaster-btn" data-place="${f}" ${n ? "" : "disabled"}><img src="${coasterImg(f, color)}" alt=""><span>${f === "T" ? "Truffle" : "Pepper"} <small>×${n}</small></span></button>`;
  }).join("");
  const stepper = (lo, hi, label) => {
    sel.bid = Math.max(lo, Math.min(hi, sel.bid));
    return `<div class="stepper"><button data-step="-1" aria-label="Less">−</button><b id="bidN">${sel.bid}</b><button data-step="1" aria-label="More">+</button></div><button class="btn gold" data-bid>${label}</button>`;
  };
  let html = "";
  if (s.out) html = `<h3>You are bacon.</h3><p>Watch the rest of the table from above.</p>`;
  else if (g.stage === "setup") html = s.mat ? `<p>${waitingText(g.seats.flatMap((x, i) => (!x.out && !x.mat ? [i] : [])))}</p>`
    : `<h3>Put your first coaster face down</h3><div class="row">${placeButtons()}</div>`;
  else if (g.stage === "turns" && g.turn === me) {
    sel.bid = Math.max(1, sel.bid);
    html = `<h3>Your move</h3><p>${g.inPlay} coasters on the table.</p><div class="row">${s.hand ? placeButtons() + '<span class="or">or</span>' : ""}${stepper(1, g.inPlay, "Open the bidding")}</div>`;
  } else if (g.stage === "bid" && g.turn === me) {
    sel.bid = Math.max(g.bid + 1, sel.bid);
    html = `<h3>${esc(name(g.bidder))} bid ${g.bid}</h3><p>Raise, or pass and sit this round out.</p><div class="row">${g.bid < g.inPlay ? stepper(g.bid + 1, g.inPlay, "Raise") : ""}<button class="btn ghost" data-pass>Pass</button></div>`;
  } else if (g.stage === "reveal" && g.challenger === me) {
    const own = s.myMat.length - g.seats[me].shown.length;
    const targets = g.seats.flatMap((x, i) => (i !== me && x.mat - x.shown.length > 0 ? [i] : []));
    world.setPickable({ mat: own ? [me] : targets });
    html = `<h3>Flip ${g.bid - g.flips} more</h3><p>${own ? "Your own coasters come first." : "Pick a plate to flip its top coaster, or click it on the table."}</p><div class="row">${own
      ? `<button class="btn gold" data-flip="${me}">Flip my coaster</button>`
      : targets.map((i) => `<button class="btn seat-btn" style="--seat:${SEAT_COLORS[view.players[i].pig]}" data-flip="${i}">${esc(name(i))}</button>`).join("")}</div>`;
  } else if (g.stage === "discard" && g.chooser === me) {
    const own = Array.isArray(g.pool);
    const list = own ? g.pool : Array.from({ length: g.pool }, () => "back");
    const ch = g.challenger, chColor = SEAT_COLORS[view.players[ch].pig];
    html = `<h3>${own ? "Your own pepper! Choose a coaster to lose" : `${esc(name(ch))} is distracted by the spice. Remove one of their coasters`}</h3>
      <div class="row">${list.map((f, i) => `<button class="coaster-btn" data-discard="${i}"><img src="${coasterImg(f, chColor)}" alt="${f === "back" ? "Face-down coaster" : f === "T" ? "Truffle" : "Pepper"}"></button>`).join("")}</div>`;
  } else if (g.stage === "chooseStarter" && g.chooser === me) {
    html = `<h3>Pick who starts the next round</h3><div class="row">${g.seats.flatMap((x, i) => (x.out ? [] : [`<button class="btn seat-btn" style="--seat:${SEAT_COLORS[view.players[i].pig]}" data-starter="${i}">${esc(name(i))}</button>`])).join("")}</div>`;
  } else {
    const w = g.stage === "reveal" ? [g.challenger] : g.stage === "discard" || g.stage === "chooseStarter" ? [g.chooser] : [g.turn];
    html = `<p>${g.stage === "reveal" ? `${esc(name(g.challenger))} is flipping ${g.bid} coasters…` : waitingText(w.filter((x) => x !== null))}</p>`;
    if (s.myHand.length || s.myMat.length) html += `<div class="mine">${[...s.myMat.map((f) => [f, "down"]), ...s.myHand.map((f) => [f, "paw"])].map(([f, w2]) => `<img title="${w2 === "down" ? "On your plate" : "In your paw"}" class="${w2}" src="${coasterImg(f, color)}" alt="">`).join("")}</div>`;
  }
  const el = prompt(html);
  el.querySelectorAll("[data-place]").forEach((b) => (b.onclick = () => send({ type: "place", face: b.dataset.place })));
  el.querySelectorAll("[data-step]").forEach((b) => (b.onclick = () => {
    const lo = g.stage === "bid" ? g.bid + 1 : 1;
    sel.bid = Math.max(lo, Math.min(g.inPlay, sel.bid + Number(b.dataset.step)));
    el.querySelector("#bidN").textContent = sel.bid;
  }));
  el.querySelector("[data-bid]")?.addEventListener("click", () => send({ type: "bid", n: sel.bid }));
  el.querySelector("[data-pass]")?.addEventListener("click", () => send({ type: "pass" }));
  el.querySelectorAll("[data-flip]").forEach((b) => (b.onclick = () => send({ type: "flip", seat: Number(b.dataset.flip) })));
  el.querySelectorAll("[data-discard]").forEach((b) => (b.onclick = () => send({ type: "discard", i: Number(b.dataset.discard) })));
  el.querySelectorAll("[data-starter]").forEach((b) => (b.onclick = () => send({ type: "starter", seat: Number(b.dataset.starter) })));
}

function claimButtons(g, chosen) {
  const list = g.royal ? [...KINDS.filter((k) => k !== "spider"), "royal"] : KINDS;
  return `<div class="claims">${list.map((k) => `<button class="claim ${chosen === k ? "on" : ""}" data-claim="${k}" style="--pest:${k === "royal" ? "#f4c430" : PESTS[k].color}">${claimName(k)}</button>`).join("")}</div>`;
}
function seatButtons(seats, chosen) {
  return `<div class="row">${seats.map((i) => `<button class="btn seat-btn ${chosen === i ? "on" : ""}" style="--seat:${SEAT_COLORS[view.players[i].pig]}" data-to="${i}">${esc(name(i))}</button>`).join("")}</div>`;
}

function renderPest(g) {
  const me = view.me, o = g.offer;
  let html = "", handMode = false;
  world.setPickable({});
  if (g.turn === me && g.stage === "offer") {
    handMode = "one";
    const others = view.players.map((_, i) => i).filter((i) => i !== me);
    world.setPickable({ pig: others });
    html = `<h3>Your turn: slide a pest under the cup</h3><p>1. Pick a card below · 2. Pick a pig · 3. Say what it is (true or not).</p>
      ${seatButtons(others, sel.to)}${claimButtons(g, sel.claim)}
      <button class="btn gold" data-go ${sel.card !== null && sel.to !== null && sel.claim ? "" : "disabled"}>Slide the cup</button>`;
  } else if (g.turn === me && g.stage === "respond") {
    html = `<h3>${esc(name(o.from))} says: "It's a ${claimName(o.claim)}"</h3><div class="row">
      <button class="btn gold" data-call="1">It IS a ${claimName(o.claim)}</button>
      <button class="btn gold" data-call="0">It is NOT a ${claimName(o.claim)}</button>
      ${o.canPass ? `<button class="btn ghost" data-peek>Peek and pass it on</button>` : ""}</div>
      ${o.canPass ? "" : `<p class="small">Every other pig has seen it. You have to call.</p>`}`;
  } else if (g.turn === me && g.stage === "peeked") {
    const unseen = view.players.map((_, i) => i).filter((i) => i !== me && !o.seen.includes(i));
    world.setPickable({ pig: unseen });
    html = `<div class="peek"><img src="${world.cardImage(o.card)}" alt="${esc(o.card.k)}"><div><h3>You peeked: it's ${o.card.royal ? "a Royal " : ""}${PESTS[o.card.k].name}</h3>
      <p>Pass it to a pig who has not seen it, with your own claim.</p>${seatButtons(unseen, sel.to)}${claimButtons(g, sel.claim)}
      <button class="btn gold" data-pass ${sel.to !== null && sel.claim ? "" : "disabled"}>Pass it on</button></div></div>`;
  } else if (g.turn === me && g.stage === "special") {
    handMode = "special";
    html = `<h3>Special card! Place one ${claimName(g.special.claim)} from your hand, or any two other cards</h3>
      <button class="btn gold" data-place ${sel.cards.size ? "" : "disabled"}>Place ${sel.cards.size || ""} card${sel.cards.size === 1 ? "" : "s"}</button>`;
  } else {
    const who = name(g.turn);
    html = `<p>${g.stage === "respond" ? `${esc(who)} is deciding about ${esc(name(o.from))}'s "${claimName(o.claim)}"…` : g.stage === "peeked" ? `${esc(who)} peeked and is passing it on…` : `Waiting for ${esc(who)}…`}</p>`;
    if (o?.card) html += `<p class="small">You know it is ${o.card.royal ? "a Royal " : ""}${PESTS[o.card.k].name}.</p>`;
  }
  const el = prompt(html);
  renderHand(handMode);
  el.querySelectorAll("[data-to]").forEach((b) => (b.onclick = () => { sel.to = Number(b.dataset.to); render(); }));
  el.querySelectorAll("[data-claim]").forEach((b) => (b.onclick = () => { sel.claim = b.dataset.claim; render(); }));
  el.querySelector("[data-go]")?.addEventListener("click", () => { send({ type: "offer", card: sel.card, to: sel.to, claim: sel.claim }); clearSel(); });
  el.querySelectorAll("[data-call]").forEach((b) => (b.onclick = () => send({ type: "call", says: b.dataset.call === "1" })));
  el.querySelector("[data-peek]")?.addEventListener("click", () => { clearSel(); send({ type: "peek" }); });
  el.querySelector("[data-pass]")?.addEventListener("click", () => { send({ type: "pass", to: sel.to, claim: sel.claim }); clearSel(); });
  el.querySelector("[data-place]")?.addEventListener("click", () => { send({ type: "place", cards: [...sel.cards] }); clearSel(); });
}
function clearSel() { sel = { card: null, to: null, claim: null, cards: new Set(), bid: sel.bid }; }

function renderHand(mode) {
  const el = $("#hand"), g = view?.game;
  if (!g || g.kind !== "pest" || !g.myHand.length) { el.hidden = true; return; }
  el.hidden = false;
  const order = (c) => KINDS.indexOf(c.k) * 2 + (c.royal ? 1 : 0) + (c.sp ? 100 : 0);
  const cards = [...g.myHand].sort((a, b) => order(a) - order(b));
  el.classList.toggle("active", !!mode);
  el.innerHTML = cards.map((c, i) => {
    const on = mode === "one" ? sel.card === c.id : sel.cards.has(c.id);
    const disabled = mode === "special" && c.sp;
    const rot = (i - (cards.length - 1) / 2) * Math.min(4, 40 / cards.length);
    return `<button class="pcard ${on ? "on" : ""}" ${!mode || disabled ? "disabled" : ""} data-card="${c.id}" style="--r:${rot}deg"><img src="${world.cardImage(c)}" alt="${esc(c.royal ? "Royal " + c.k : c.k)}"></button>`;
  }).join("");
  el.querySelectorAll("[data-card]").forEach((b) => (b.onclick = () => {
    const id = Number(b.dataset.card);
    if (mode === "one") sel.card = sel.card === id ? null : id;
    else { if (sel.cards.has(id)) sel.cards.delete(id); else { if (sel.cards.size >= 2) sel.cards.clear(); sel.cards.add(id); } }
    render();
  }));
}

function picked(p) {
  const g = view?.game;
  if (!g || busy) return;
  if (p.kind === "mat") send({ type: "flip", seat: p.seat });
  if (p.kind === "pig") { sel.to = p.seat; render(); }
}

function renderOver() {
  const g = view.game, el = $("#over");
  prompt(""); renderHand(false); world.setPickable({});
  const title = g.kind === "pepper" ? `${esc(name(g.winner))} wins the truffle feast!` : `${esc(name(g.loser))} got eaten by pests.`;
  const sub = g.kind === "pepper" ? "Everyone else goes home hungry." : g.reason === "set" ? `Too many of one pest. Every other pig wins!` : `No cards left on their turn. Every other pig wins!`;
  const o = view.options;
  el.innerHTML = `<div class="card"><h2>${title}</h2><p>${sub}</p>${isHost() ? `
    <div class="modes small">
      <button data-mode="pepper" class="${o.mode === "pepper" ? "on" : ""}"><b>Pepper</b></button>
      <button data-mode="pest" data-royal="0" class="${o.mode === "pest" && !o.royal ? "on" : ""}"><b>Pest Poker</b></button>
      <button data-mode="pest" data-royal="1" class="${o.mode === "pest" && o.royal ? "on" : ""}"><b>Pest Poker Royal</b></button>
    </div>
    <div class="row"><button class="btn gold" data-again>Play again</button><button class="btn ghost" data-lobby>Back to lobby</button></div>`
    : `<p class="small">Waiting for the host to pick the next game.</p>`}</div>`;
  el.hidden = false;
  el.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => send({ type: "opts", mode: b.dataset.mode, ...(b.dataset.royal ? { royal: b.dataset.royal === "1" } : {}) })));
  el.querySelector("[data-again]")?.addEventListener("click", () => send({ type: "start" }));
  el.querySelector("[data-lobby]")?.addEventListener("click", () => send({ type: "lobby" }));
}

// ---------------------------------------------------------------- lobby
function renderLobby() {
  const host = isHost(), o = view.options;
  $("#lobbyCode").textContent = view.code;
  $("#shareIn").value = inviteOf(view.code);
  $("#modeChip").hidden = true;
  $("#seatList").innerHTML = view.players.map((p, i) => `<li class="${p.online ? "" : "offline"}" style="--seat:${SEAT_COLORS[p.pig]}">
      <span class="dot"></span><span class="who"><b>${esc(p.name)}</b>${i === view.me ? " (you)" : ""}<small>${PIG_LOOKS[p.pig].breed}${p.bot ? " · bot" : ""}</small></span>
      ${i === view.host ? '<span class="tag">Host</span>' : ""}${host && i !== view.me ? `<button class="quiet" data-kick="${i}">Remove</button>` : ""}</li>`).join("")
    + (view.players.length < 6 ? `<li class="open"><span class="dot"></span>Open seat</li>` : "");
  $("#seatList").querySelectorAll("[data-kick]").forEach((b) => (b.onclick = () => { if (confirm(`Remove ${name(Number(b.dataset.kick))}?`)) send({ type: "kick", seat: Number(b.dataset.kick) }); }));
  $("#addBot").hidden = !host || view.players.length >= 6;
  for (const b of document.querySelectorAll("#modePick button")) { b.classList.toggle("on", b.dataset.mode === o.mode); b.disabled = !host; }
  $("#pestOpts").hidden = o.mode !== "pest";
  $("#royalIn").checked = o.royal; $("#royalIn").disabled = !host;
  $("#loseIn").value = String(o.loseAt); $("#loseIn").disabled = !host;
  const n = view.players.length;
  $("#startBtn").hidden = !host;
  $("#startBtn").disabled = n < 3;
  $("#lobbyNote").textContent = !host ? "Waiting for the host to start." : n < 3 ? `You need 3 to 6 pigs. Share the invite or add a bot (${3 - n} more).` : "Everyone has a pig. Start when you are ready.";
}
$("#addBot").onclick = () => send({ type: "addBot" });
for (const b of document.querySelectorAll("#modePick button")) b.onclick = () => send({ type: "opts", mode: b.dataset.mode });
$("#royalIn").onchange = (e) => send({ type: "opts", royal: e.target.checked });
$("#loseIn").onchange = (e) => send({ type: "opts", loseAt: Number(e.target.value) });
$("#startBtn").onclick = () => send({ type: "start" });

// ---------------------------------------------------------------- banner, log, toasts, tools
let bannerT;
function banner(text, ms) {
  const b = $("#banner");
  b.textContent = text;
  b.hidden = false;
  b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
  clearTimeout(bannerT);
  bannerT = setTimeout(() => (b.hidden = true), ms);
}
function describe(e) {
  const n = (i) => esc(name(i));
  switch (e.t) {
    case "start": return e.mode === "pepper" ? `Pepper begins. ${n(e.starter)} starts.` : `Pest Poker begins. ${n(e.starter)} starts.`;
    case "place": return `${n(e.seat)} put a coaster down.`;
    case "bid": return `${n(e.seat)} bids ${e.n}.`;
    case "pass": return e.seat !== undefined ? `${n(e.seat)} passes.` : `${n(e.from)} → ${n(e.to)}: "${claimName(e.claim)}"`;
    case "challenge": return `${n(e.seat)} must flip ${e.n}.`;
    case "flip": return `${n(e.by)} flipped ${e.by === e.seat ? "their own" : n(e.seat) + "'s"} coaster: ${e.face === "P" ? "🌶️ pepper!" : "truffle"}`;
    case "spice": return `${n(e.seat)} is distracted by the spice. ${n(e.owner)} removes a coaster.`;
    case "discard": return `${n(e.seat)} lost a coaster (${e.left} left).`;
    case "eliminated": return `${n(e.seat)} ate every pepper and is bacon. 🥓`;
    case "success": return `${n(e.seat)} found only truffles!`;
    case "round": return `New round. ${n(e.starter)} starts.`;
    case "offer": return `${n(e.from)} → ${n(e.to)}: "${claimName(e.claim)}"`;
    case "peek": return `${n(e.seat)} peeks…`;
    case "call": return `${n(e.seat)}: "${e.says ? "It is" : "It's not"} ${claimName(e.claim)}". It was ${e.card.royal ? "a Royal " : ""}${PESTS[e.card.k].name}. ${n(e.to)} takes it.`;
    case "penalty": return `${n(e.seat)} takes a penalty card.`;
    case "special": return `${n(e.seat)} got a special card.`;
    case "placed": return `${n(e.seat)} placed ${e.cards.length} card${e.cards.length === 1 ? "" : "s"}.`;
    case "over": return e.winner !== undefined ? `${n(e.winner)} wins!` : `${n(e.loser)} loses!`;
    case "lobby": return "Back to the lobby.";
  }
  return "";
}
function log(e) {
  const text = describe(e);
  if (!text) return;
  const li = document.createElement("li");
  li.innerHTML = text;
  $("#log").append(li);
  while ($("#log").childElementCount > 6) $("#log").firstElementChild.remove();
}
let toastT;
function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2600); }

async function copyInvite(btn) {
  try { await navigator.clipboard.writeText(inviteOf(view.code)); const t = btn.querySelector(".txt") ?? btn; const old = t.textContent; t.textContent = "Copied!"; setTimeout(() => (t.textContent = old), 1500); }
  catch { $("#shareIn").select(); toast("Copy the invite link from your address bar."); }
}
$("#copyInvite").onclick = (e) => copyInvite(e.currentTarget);
$("#shareCopy").onclick = (e) => copyInvite(e.currentTarget);
$("#rulesBtn").onclick = () => $("#rules").showModal();
$("#leaveBtn").onclick = () => {
  if (!confirm("Leave this table?")) return;
  if (view?.phase === "lobby" && !isHost()) send({ type: "leave" });
  localStorage.removeItem(KEY.seat(view?.code ?? ""));
  location.href = "/";
};
addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea") || !view || view.phase === "lobby") return;
  const k = Number(e.key);
  if (k >= 1 && k <= EMOTES.length) send({ type: "emote", e: EMOTES[k - 1][0] });
});

boot();
