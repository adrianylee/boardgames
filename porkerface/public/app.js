// Porkerface client: landing, lobby and table HUD. The server is the authority; scene.js animates its events in order
// and the HUD only offers moves once the last animation has finished, so nothing is revealed early.
import { createWorld, drawCoaster } from "./scene.js";
import { PIG_LOOKS, SEAT_COLORS } from "./pigs.js";
import { PESTS, claimName } from "./pests.js";
import { LOOK } from "./pestcards.js";
import { pestIconUrl } from "./pesticons.js";
import { createAudio } from "./audio.js";
import { fontsReady } from "./cardart.js";
import { rankName } from "./mode-hs.js";

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const KEY = { name: "porkerface-name", seat: (c) => "porkerface-seat-" + c, music: "porkerface-music-vol", sfx: "porkerface-sfx-vol", gfx: "porkerface-graphics" };
const KINDS = ["cockroach", "mosquito", "fly", "lice", "rat", "scorpion", "spider", "stinkbug"];
const EMOTES = [["laugh", "😂"], ["smug", "😏"], ["shock", "😱"], ["angry", "😡"], ["cry", "😭"], ["love", "😍"]];
const GESTURES = [["point", "👉", "Point"], ["shake", "🙅", "Shake head"], ["nod", "🙆", "Nod"], ["wave", "👋", "Wave"], ["roll", "🙄", "Roll eyes"]];
const MAX = { pepper: 6, pest: 6, hs: 10 };
const MODE_NAME = { pepper: "Pepper", pest: "Pest Poker", hs: "Hogshit" };
const RANK_SHORT = ["JKR", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

const params = new URLSearchParams(location.search);
const urlRoom = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const inviteOf = (code) => new URL("/?room=" + code, location.origin).href;

// Every time in the game state is on the server's clock; `skew` turns it into this computer's clock.
let seat = null, ws = null, view = null, shownSeq = 0, queue = [], busy = false, retry = 0, tableKey = "", skew = 0;
const serverNow = () => Date.now() + skew;
let sel = { cards: new Set(), to: null, claim: null, rank: null, bid: 1 }, raisedFor = null;

const audio = createAudio();
const stored = (key, fallback) => { const v = Number(localStorage.getItem(key)); return localStorage.getItem(key) === null || Number.isNaN(v) ? fallback : v; };
const settings = { music: stored(KEY.music, 70), sfx: stored(KEY.sfx, 80), gfx: stored(KEY.gfx, 2) };
audio.setMusicVolume(settings.music / 100);
audio.setSfxVolume(settings.sfx / 100);
addEventListener("pointerdown", () => audio.unlock(), { passive: true });
addEventListener("keydown", () => audio.unlock(), { passive: true });

const world = createWorld($("#world"), $("#labels"), {
  onLook: (yaw, pitch, zoom) => send({ type: "look", yaw, pitch, zoom }),
  onPick: (p) => picked(p),
  onBanner: (text) => banner(text, 3600),
  onTension: (v) => audio.intensity(v),
  onHeat: (on) => document.body.classList.toggle("heat", on),
  onHit: () => { document.body.classList.remove("hit"); void document.body.offsetWidth; document.body.classList.add("hit"); },
  sfx: (name, opt) => audio.sfx(name, opt),
  name: (i) => view?.players[i]?.name ?? "A pig",
});
// A demo table behind the landing page: pigs waiting for you to sit down.
world.setGraphics(settings.gfx);
world.setTable(PIG_LOOKS.map((l, i) => ({ name: l.breed, pig: i, color: i })), 0);
fontsReady().then(() => {
  const coaster = document.createElement("canvas");
  coaster.width = coaster.height = 160;
  drawCoaster(coaster.getContext("2d"), 160, "P", SEAT_COLORS[0]);
  $("#tilePepper").src = coaster.toDataURL();
  $("#tilePest").src = world.cardImage({ k: "cockroach" });
  $("#tileHs").src = world.cardImage({ r: 13, s: 0 });
});

// ---------------------------------------------------------------- landing
function show(id) {
  for (const m of document.querySelectorAll("main.screen")) m.hidden = m.id !== id;
  document.body.dataset.screen = id;
  $("#copyInvite").hidden = $("#leaveBtn").hidden = $("#roomTag").hidden = id === "home";
  audio.playTrack(id === "table" && view?.game ? view.game.kind : "lobby");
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
    enter(await post(tab === "join" ? `/api/${code}/join` : "/api/create", { name }));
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
      try { return enter(await post(`/api/${urlRoom}/resume`, { token })); }
      catch { localStorage.removeItem(KEY.seat(urlRoom)); }
    }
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
  ws.onopen = () => { retry = 0; $("#roomTag").classList.add("live"); if (world.handRaised) ws.send(JSON.stringify({ type: "hold", up: true })); };
  ws.onmessage = (m) => {
    if (m.data === "pong") return;
    const d = JSON.parse(m.data);
    if (d.type === "state" || d.type === "error") $("#prompt").inert = false;
    if (d.type === "state") { if (d.now) skew = d.now - Date.now(); onState(d.state); }
    if (d.type === "error") toast(d.message);
    if (d.type === "emote") world.emote(d.from, d.e);
    if (d.type === "gesture") world.gesture(d.from, d.g, d.yaw, d.pitch);
    if (d.type === "look") world.remoteLook(d.from, d.yaw, d.pitch, d.zoom);
    if (d.type === "hold") world.setHold(d.from, d.up);
  };
  ws.onclose = (e) => {
    $("#roomTag").classList.remove("live");
    if (e.code === 4002) { localStorage.removeItem(KEY.seat(seat.code)); toast("You were removed from the table."); return setTimeout(() => (location.href = "/"), 1500); }
    if (e.code === 4001) return toast("This seat opened in another tab.");
    setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
  };
}
const RELAY = new Set(["look", "emote", "gesture", "hold"]);
// A move locks the panel until the server answers, so a double-click never sends a stale second move.
function send(a) {
  if (ws?.readyState !== 1) return;
  ws.send(JSON.stringify(a));
  if (!RELAY.has(a.type) && view?.phase === "playing") $("#prompt").inert = true;
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 25000);

function onState(v) {
  const first = !view, prev = view;
  view = v;
  const key = v.players.map((p) => p.pig + ":" + p.color + p.name).join("|") + "@" + v.me;
  if (first || key !== tableKey || (prev.phase === "lobby") !== (v.phase === "lobby")) {
    tableKey = key;
    world.setTable(v.players, v.me);
    world.reset(v);
    queue = [];
    shownSeq = v.seq;
    if (prev && prev.phase !== "lobby" && v.phase === "lobby" && v.results) showResults(v.results);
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
    if (e.t === "start" || e.t === "lobby") { world.reset(view); queue = []; clearSel(); setRaised(false); continue; }
    try { await world.play(e, view); } catch (x) { console.error(x); }
  }
  world.fast = false;
  await world.sync(view);
  busy = false;
  render();
}

// ---------------------------------------------------------------- your hooves: Space raises your cards, clicks pick them
function setRaised(up) {
  document.body.classList.toggle("cards-up", up);
  if (world.handRaised === up) return;
  world.raiseHand(up);
  send({ type: "hold", up });
  audio.sfx("cardFlip", { vol: 0.35 });
  if (view) renderFixedButtons();
}
function selecting() {
  const g = view?.game;
  if (!g || busy || view.phase !== "playing") return null;
  const me = view.me;
  if (g.kind === "pepper" && (g.stage === "setup" ? !g.seats[me].mat && !g.seats[me].out : g.stage === "turns" && g.turn === me && g.seats[me].hand)) return "one";
  if (g.kind === "pest" && g.turn === me && g.stage === "offer") return "one";
  if (g.kind === "pest" && g.turn === me && g.stage === "special") return "two";
  if (g.kind === "hs" && g.turn === me && ["lead", "play", "choose"].includes(g.stage)) return "many";
  return null;
}
function picked(p) {
  if (!view?.game || busy) return;
  if (p.kind === "mat") send({ type: "flip", seat: p.seat });
  if (p.kind === "pig") { sel.to = p.seat; render(); }
  if (p.kind === "hand") {
    const how = selecting();
    if (!how) return;
    const k = p.seat;
    if (sel.cards.has(k)) sel.cards.delete(k);
    else {
      if (how === "one") sel.cards.clear();
      if (how === "two" && sel.cards.size >= 2) sel.cards.clear();
      sel.cards.add(k);
    }
    audio.sfx("click");
    render();
  }
}
function clearSel() { sel = { cards: new Set(), to: null, claim: null, rank: null, bid: sel.bid }; }

// ---------------------------------------------------------------- HUD
const name = (i) => view.players[i]?.name ?? "?";
const isHost = () => view.me === view.host;
const colorOf = (i) => SEAT_COLORS[view.players[i]?.color ?? 0];
function render() {
  if (!view) return;
  renderFixedButtons();
  $("#roomCode").textContent = view.code;
  if (view.phase === "lobby") { show("lobby"); renderLobby(); world.setHand(view, new Set(), false); return; }
  show("table");
  if (!render.hinted) { render.hinted = true; setTimeout(() => $("#hint").classList.add("gone"), 12000); }
  renderStatus();
  const g = view.game;
  $("#modeChip").hidden = false;
  $("#modeChip").textContent = g.kind === "pepper" ? `Pepper · round ${g.round}` : g.kind === "pest" ? `Pest Poker${g.royal ? " Royal" : ""}` : `Hogshit${g.standard ? " · Standard" : ""}${g.decks > 1 ? " · 2 decks" : ""}${g.jokers ? " · Jokers" : ""}`;
  renderTools();
  if (busy) { $("#prompt").hidden = true; world.setHand(view, sel.cards, false); world.setPickable({}); $("#over").hidden = true; return; }
  const how = selecting();
  if (how && raisedFor === null) { raisedFor = view.seq; setRaised(true); }
  if (!how && raisedFor !== null) { raisedFor = null; setRaised(false); }
  for (const k of [...sel.cards]) if (!handKeys().has(k)) sel.cards.delete(k);
  world.setHand(view, sel.cards, !!how);
  if (view.phase === "over") return renderOver();
  $("#over").hidden = true;
  if (g.kind === "pepper") renderPepper(g);
  else if (g.kind === "pest") renderPest(g);
  else renderHs(g);
}
function handKeys() {
  const g = view.game;
  if (g.kind === "pepper") return new Set((g.seats[view.me]?.myHand ?? []).map((_, i) => "c" + i));
  return new Set((g.myHand ?? []).map((c) => c.id));
}

function renderStatus() {
  renderFixedButtons();
  const g = view.game;
  view.players.forEach((p, i) => {
    let text = "", turn = false, out = false;
    if (g?.kind === "pepper") {
      const s = g.seats[i];
      out = s.out;
      text = out ? "bacon" : `${s.hand + s.mat} coasters${s.plate ? " · plate ✓" : ""}${s.passed && g.stage === "bid" ? " · passed" : ""}`;
      if (g.bidder === i && g.stage === "bid") text += ` · bid ${g.bid}`;
      turn = g.turn === i || (g.challenger === i && g.stage === "reveal") || g.chooser === i;
      if (g.stage === "setup" && !s.mat && !s.out) turn = true;
    } else if (g?.kind === "pest") {
      const counts = {};
      for (const c of g.table[i]) counts[c.k] = (counts[c.k] ?? 0) + 1;
      const worst = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      text = `${g.hands[i]} cards${worst ? ` · ${worst[1]}× ${PESTS[worst[0]].name}` : ""}`;
      turn = g.turn === i;
      out = g.loser === i;
    } else if (g?.kind === "hs") {
      const place = g.finished.indexOf(i);
      text = place >= 0 ? `out · #${place + 1} 🏆` : `${g.hands[i]} cards`;
      if (g.last?.seat === i) text += ` · claims ${g.last.n} ${rankName(g.last.claim, g.last.n)}`;
      turn = g.turn === i && g.stage !== "vote";
      out = place >= 0;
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
const waitingText = (seats) => `Waiting for ${seats.map((i) => esc(name(i))).join(", ")}…`;
const coasterImg = (() => {
  const cache = new Map();
  return (face, color) => {
    const k = face + color;
    if (!cache.has(k)) { const c = document.createElement("canvas"); c.width = c.height = 96; drawCoaster(c.getContext("2d"), 96, face, color); cache.set(k, c.toDataURL()); }
    return cache.get(k);
  };
})();
const secondsLeft = (at) => Math.max(0, Math.ceil((at - serverNow()) / 1000));
let countdownT;
function countdown() { clearTimeout(countdownT); countdownT = setTimeout(() => { if (!busy) render(); }, 1000); }
const pickHint = (what) => `<p class="small">Click ${what} in your hooves to pick it, click again to put it back. Space raises or lowers your hand.</p>`;

function renderPepper(g) {
  const me = view.me, s = g.seats[me], color = colorOf(me);
  world.setPickable({});
  if (!s) return prompt("");
  const chosen = [...sel.cards][0], face = chosen !== undefined ? s.myHand[Number(String(chosen).slice(1))] : null;
  const placeBtn = `<button class="btn gold" data-place ${face ? "" : "disabled"}>${face ? `Put the ${face === "T" ? "truffle" : "pepper"} down` : "Pick a coaster"}</button>`;
  const stepper = (lo, hi, label) => {
    sel.bid = Math.max(lo, Math.min(hi, sel.bid));
    return `<div class="stepper"><button data-step="-1" aria-label="Less">−</button><b id="bidN">${sel.bid}</b><button data-step="1" aria-label="More">+</button></div><button class="btn gold" data-bid>${label}</button>`;
  };
  let html = "";
  if (s.out) html = `<h3>You are bacon.</h3><p>Watch the rest of the table from above.</p>`;
  else if (g.stage === "setup") html = s.mat ? `<p>${waitingText(g.seats.flatMap((x, i) => (!x.out && !x.mat ? [i] : [])))}</p>`
    : `<h3>Put your first coaster face down</h3>${pickHint("a coaster")}<div class="row">${placeBtn}</div>`;
  else if (g.stage === "turns" && g.turn === me) {
    sel.bid = Math.max(1, sel.bid);
    html = `<h3>Your move</h3><p>${g.inPlay} coasters on the table.</p><div class="row">${s.hand ? placeBtn + '<span class="or">or</span>' : ""}${stepper(1, g.inPlay, "Open the bidding")}</div>`;
  } else if (g.stage === "bid" && g.turn === me) {
    sel.bid = Math.max(g.bid + 1, sel.bid);
    html = `<h3>${esc(name(g.bidder))} bid ${g.bid}</h3><p>Raise, or pass and sit this round out.</p><div class="row">${g.bid < g.inPlay ? stepper(g.bid + 1, g.inPlay, "Raise") : ""}<button class="btn ghost" data-pass>Pass</button></div>`;
  } else if (g.stage === "reveal" && g.challenger === me) {
    const own = s.myMat.length - g.seats[me].shown.length;
    const targets = g.seats.flatMap((x, i) => (i !== me && x.mat - x.shown.length > 0 ? [i] : []));
    world.setPickable({ mat: own ? [me] : targets });
    html = `<h3>Flip ${g.bid - g.flips} more</h3><p>${own ? "Your own coasters come first." : "Pick a plate to flip its top coaster, or click it on the table."}</p><div class="row">${own
      ? `<button class="btn gold" data-flip="${me}">Flip my coaster</button>`
      : targets.map((i) => `<button class="btn seat-btn" style="--seat:${colorOf(i)}" data-flip="${i}">${esc(name(i))}</button>`).join("")}</div>`;
  } else if (g.stage === "discard") {
    const ch = g.challenger, left = secondsLeft(g.discardAt);
    countdown();
    if (g.chooser === me) {
      const own = Array.isArray(g.pool), list = own ? g.pool : Array.from({ length: g.pool }, () => "back");
      html = `<h3>${own ? "Your own pepper! Choose a coaster to lose" : `${esc(name(ch))} is distracted by the spice. Remove one of their coasters`}</h3>
        <p class="small">${left}s before one is picked at random</p>
        <div class="row">${list.map((f, i) => `<button class="coaster-btn" data-discard="${i}"><img src="${coasterImg(f, colorOf(ch))}" alt="${f === "back" ? "Face-down coaster" : f === "T" ? "Truffle" : "Pepper"}"></button>`).join("")}</div>`;
    } else html = `<h3>${ch === me ? "You are chugging water!" : `${esc(name(ch))} is chugging water…`}</h3><p>${esc(name(g.chooser))} is picking a coaster to throw away. ${left}s</p>`;
  } else if (g.stage === "chooseStarter" && g.chooser === me) {
    html = `<h3>Pick who starts the next round</h3><div class="row">${g.seats.flatMap((x, i) => (x.out ? [] : [`<button class="btn seat-btn" style="--seat:${colorOf(i)}" data-starter="${i}">${esc(name(i))}</button>`])).join("")}</div>`;
  } else {
    const w = g.stage === "reveal" ? [g.challenger] : g.stage === "chooseStarter" ? [g.chooser] : [g.turn];
    html = `<p>${g.stage === "reveal" ? `${esc(name(g.challenger))} is flipping ${g.bid} coasters…` : waitingText(w.filter((x) => x !== null && x !== undefined))}</p>`;
  }
  const el = prompt(html);
  el.querySelector("[data-place]")?.addEventListener("click", () => { send({ type: "place", face }); clearSel(); });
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
  return `<div class="row">${seats.map((i) => `<button class="btn seat-btn ${chosen === i ? "on" : ""}" style="--seat:${colorOf(i)}" data-to="${i}">${esc(name(i))}</button>`).join("")}</div>`;
}

function renderPest(g) {
  const me = view.me, o = g.offer;
  let html = "";
  world.setPickable({});
  const card = [...sel.cards][0];
  if (g.turn === me && g.stage === "offer") {
    const others = view.players.map((_, i) => i).filter((i) => i !== me);
    world.setPickable({ pig: others });
    html = `<h3>Your turn: slide a pest under the cup</h3>${pickHint("a card")}
      ${seatButtons(others, sel.to)}${claimButtons(g, sel.claim)}
      <button class="btn gold" data-go ${card !== undefined && sel.to !== null && sel.claim ? "" : "disabled"}>Slide the cup</button>`;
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
    html = `<h3>Special card! Place one ${claimName(g.special.claim)} from your hand, or any two other cards</h3>${pickHint("one or two cards")}
      <button class="btn gold" data-place ${sel.cards.size ? "" : "disabled"}>Place ${sel.cards.size || ""} card${sel.cards.size === 1 ? "" : "s"}</button>`;
  } else {
    const who = name(g.turn);
    html = `<p>${g.stage === "respond" ? `${esc(who)} is deciding about ${esc(name(o.from))}'s "${claimName(o.claim)}"…` : g.stage === "peeked" ? `${esc(who)} peeked and is passing it on…` : `Waiting for ${esc(who)}…`}</p>`;
    if (o?.card) html += `<p class="small">You know it is ${o.card.royal ? "a Royal " : ""}${PESTS[o.card.k].name}.</p>`;
  }
  const el = prompt(html);
  el.querySelectorAll("[data-to]").forEach((b) => (b.onclick = () => { sel.to = Number(b.dataset.to); render(); }));
  el.querySelectorAll("[data-claim]").forEach((b) => (b.onclick = () => { sel.claim = b.dataset.claim; render(); }));
  el.querySelector("[data-go]")?.addEventListener("click", () => { send({ type: "offer", card, to: sel.to, claim: sel.claim }); clearSel(); });
  el.querySelectorAll("[data-call]").forEach((b) => (b.onclick = () => send({ type: "call", says: b.dataset.call === "1" })));
  el.querySelector("[data-peek]")?.addEventListener("click", () => { clearSel(); send({ type: "peek" }); });
  el.querySelector("[data-pass]")?.addEventListener("click", () => { send({ type: "pass", to: sel.to, claim: sel.claim }); clearSel(); });
  el.querySelector("[data-place]")?.addEventListener("click", () => { send({ type: "place", cards: [...sel.cards] }); clearSel(); });
}

function rankButtons(chosen) {
  return `<div class="claims ranks">${RANK_SHORT.slice(1).map((r, i) => `<button class="claim ${chosen === i + 1 ? "on" : ""}" data-rank="${i + 1}" style="--pest:#f2c65a">${r}</button>`).join("")}</div>`;
}
function renderHs(g) {
  const me = view.me, out = g.finished.includes(me), n = sel.cards.size;
  world.setPickable({});
  const call = "";
  const lastWarn = g.finishing && g.finishing.seat !== me ? `<p class="claim-line warn">${esc(name(g.finishing.seat))} is on their last cards! Playing on top lets them out.</p>` : "";
  const claimLine = lastWarn + (g.last ? `<p class="claim-line">${esc(name(g.last.seat))} claims <b>${g.last.n} ${rankName(g.last.claim, g.last.n)}</b> · ${g.pile} in the stack</p>` : g.pile ? `<p class="claim-line">${g.pile} in the stack</p>` : "");
  const locked = serverNow() < g.lockUntil;
  if (locked) setTimeout(() => { if (!busy) render(); }, g.lockUntil - serverNow() + 30);
  let html = "";
  if (g.stage === "vote") {
    countdown();
    const voted = g.vote.mine !== null;
    html = `<h3>${esc(name(g.finished.at(-1)))} is out of cards! Keep playing?</h3><p class="small">Majority wins · ${secondsLeft(g.vote.at)}s · ${g.vote.cast.length} voted</p>
      ${voted ? `<p>You voted ${g.vote.mine ? "to keep playing" : "to stop"}.</p>` : `<div class="row"><button class="btn gold" data-vote="1">Keep playing</button><button class="btn ghost" data-vote="0">Back to the lobby</button></div>`}`;
  } else if (out) html = `<h3>You're out! 🏆</h3><p>Spectating from above.</p>${claimLine}<div class="row"></div>`;
  else if (g.finishing?.seat === me) html = `${claimLine}<h3>Those were your last cards…</h3><p>You are out once the next pig plays on top without calling it.</p><div class="row">${call}</div>`;
  else if (g.turn === me) {
    const go = (label) => `<button class="btn gold" data-play ${n && !locked ? "" : "disabled"}>${locked ? "…" : n ? label : "Click cards to play"}</button>`;
    if (g.stage === "lead") html = `${claimLine}<h3>You lead: pick cards, then name the rank</h3>${pickHint("cards")}${rankButtons(sel.rank)}<div class="row">${go(sel.rank ? `Play ${n || ""} as ${rankName(sel.rank, Math.max(1, n))}` : "Name a rank")}${call}</div>`;
    else if (g.stage === "choose") html = `${claimLine}<h3>Everyone passed. Add more ${rankName(g.rank, 2)}, or bin the stack for good</h3><div class="row">${go(`Add ${n || ""} ${rankName(g.rank, Math.max(1, n))}`)}<button class="btn ghost" data-discard>Bin the stack</button>${call}</div>`;
    else html = `${claimLine}<h3>${g.standard ? `Your turn: play ${rankName(g.rank, 2)}` : `Play ${rankName(g.rank, 2)} or pass`}</h3>${pickHint("cards")}<div class="row">${go(`Play ${n || ""} ${rankName(g.rank, Math.max(1, n))}`)}${g.standard ? "" : `<button class="btn ghost" data-pass>Pass</button>`}${call}</div>`;
  } else html = `${claimLine}<p>${waitingText([g.turn])}${g.standard ? ` (they owe ${rankName(g.rank, 2)})` : g.rank ? ` (${rankName(g.rank, 2)} round)` : ""}</p><div class="row">${call}</div>`;
  const el = prompt(html);
  el.querySelectorAll("[data-rank]").forEach((b) => (b.onclick = () => { sel.rank = Number(b.dataset.rank); render(); }));
  el.querySelector("[data-play]")?.addEventListener("click", () => {
    if (g.stage === "lead" && !sel.rank) return toast("Name a rank first.");
    send({ type: "play", cards: [...sel.cards], ...(g.stage === "lead" ? { rank: sel.rank } : {}) });
    clearSel();
  });
  el.querySelector("[data-pass]")?.addEventListener("click", () => send({ type: "pass" }));
  el.querySelector("[data-discard]")?.addEventListener("click", () => send({ type: "discard" }));
  el.querySelectorAll("[data-vote]").forEach((b) => (b.onclick = () => send({ type: "vote", yes: b.dataset.vote === "1" })));
}
const canCall = (g = view?.game) => g?.kind === "hs" && view.phase === "playing" && !!g.last && g.last.seat !== view.me && !g.finished.includes(view.me) && g.stage !== "vote";
function callHogshit() { if (canCall() && !busy) send({ type: "bs" }); }
$("#hsBtn").onclick = callHogshit;
$("#viewBtn").onclick = () => setRaised(!world.handRaised);
// The HOGSHIT button and the view-cards button live outside the prompt, so they never move or vanish mid-turn.
function renderFixedButtons() {
  const g = view?.game, table = view?.phase === "playing" || view?.phase === "over";
  $("#hsBtn").hidden = !(table && g?.kind === "hs" && !g.finished.includes(view.me));
  $("#hsBtn").disabled = !canCall() || busy;
  const holding = table && handKeys().size > 0;
  $("#viewBtn").hidden = !holding || world.handRaised;
}

function renderOver() {
  const g = view.game, el = $("#over");
  prompt(""); world.setPickable({});
  let title, sub;
  if (g.kind === "pepper") { title = `${esc(name(g.winner))} wins the truffle feast!`; sub = "Everyone else goes home hungry."; }
  else if (g.kind === "pest") { title = `${esc(name(g.loser))} got eaten by pests.`; sub = g.reason === "set" ? "Too many of one pest. Every other pig wins!" : "No cards left to play. Every other pig wins!"; }
  else { title = `${esc(name(g.loser))} is left holding the hogshit.`; sub = "Finished: " + g.finished.map((i, k) => `${k + 1}. ${esc(name(i))}`).join(" · "); }
  const o = view.options, n = view.players.length;
  const modeBtn = (mode, royal, label) => `<button data-mode="${mode}" ${royal !== undefined ? `data-royal="${royal ? 1 : 0}"` : ""} class="${o.mode === mode && (royal === undefined || o.royal === royal) ? "on" : ""}" ${n > MAX[mode] ? "disabled title='Too many pigs for this game'" : ""}><b>${label}</b></button>`;
  el.innerHTML = `<div class="card"><h2>${title}</h2><p>${sub}</p>${isHost() ? `
    <div class="modes small four">${modeBtn("pepper", undefined, "Pepper")}${modeBtn("pest", false, "Pest Poker")}${modeBtn("pest", true, "Pest Royal")}${modeBtn("hs", undefined, "Hogshit")}</div>
    <div class="row"><button class="btn gold" data-again>Play again</button><button class="btn ghost" data-lobby>Back to lobby</button></div>`
    : `<p class="small">Waiting for the host to pick the next game.</p>`}</div>`;
  el.hidden = false;
  el.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => send({ type: "opts", mode: b.dataset.mode, ...(b.dataset.royal ? { royal: b.dataset.royal === "1" } : {}) })));
  el.querySelector("[data-again]")?.addEventListener("click", () => send({ type: "start" }));
  el.querySelector("[data-lobby]")?.addEventListener("click", () => send({ type: "lobby" }));
}
function showResults(r) {
  if (r?.kind !== "hs") return;
  banner(`The table voted to stop. ${r.finished.map((i, k) => `${k + 1}. ${view.players[i]?.name ?? "?"}`).join("  ")}`, 6000);
}

// A two-tap button in place of a confirm dialog: the first tap arms it for three seconds, the second does it.
function armed(btn, label, run) {
  if (btn.dataset.armed === "1") { btn.dataset.armed = ""; run?.(); return true; }
  const old = btn.textContent;
  btn.dataset.armed = "1";
  btn.textContent = label;
  setTimeout(() => { btn.dataset.armed = ""; btn.textContent = old; }, 3000);
  return false;
}

// ---------------------------------------------------------------- lobby
function renderLobby() {
  const host = isHost(), o = view.options, n = view.players.length, max = MAX[o.mode];
  $("#lobbyCode").textContent = view.code;
  $("#shareIn").value = inviteOf(view.code);
  $("#modeChip").hidden = true;
  $("#seatList").innerHTML = view.players.map((p, i) => `<li class="${p.online ? "" : "offline"}" style="--seat:${SEAT_COLORS[p.color]}">
      <span class="dot"></span><span class="who"><b>${esc(p.name)}</b>${i === view.me ? " (you)" : ""}<small>${PIG_LOOKS[p.pig].breed}${p.bot ? " · bot" : ""}</small></span>
      ${i === view.host ? '<span class="tag">Host</span>' : ""}${host && i !== view.me ? `<button class="quiet" data-kick="${i}">Remove</button>` : ""}</li>`).join("")
    + (n < max ? `<li class="open"><span class="dot"></span>Open seat (${n}/${max})</li>` : "");
  $("#seatList").querySelectorAll("[data-kick]").forEach((b) => {
    const seat = Number(b.dataset.kick);
    b.onclick = () => (view.players[seat]?.bot ? send({ type: "kick", seat }) : armed(b, "Sure?", () => send({ type: "kick", seat })));
  });
  $("#addBot").hidden = !host || n >= max;
  for (const b of document.querySelectorAll("#modePick button")) {
    const tooMany = n > MAX[b.dataset.mode];
    b.classList.toggle("on", b.dataset.mode === o.mode);
    b.disabled = !host || tooMany;
    b.title = tooMany ? `${MODE_NAME[b.dataset.mode]} seats ${MAX[b.dataset.mode]} pigs at most` : "";
  }
  $("#pestOpts").hidden = o.mode !== "pest";
  $("#hsOpts").hidden = o.mode !== "hs";
  $("#royalIn").checked = o.royal; $("#royalIn").disabled = !host;
  $("#loseIn").value = String(o.loseAt); $("#loseIn").disabled = !host;
  $("#standardIn").checked = o.standard; $("#standardIn").disabled = !host;
  $("#jokersIn").checked = o.jokers; $("#jokersIn").disabled = !host;
  $("#decksIn").checked = o.decks === 2; $("#decksIn").disabled = !host;
  $("#startBtn").hidden = !host;
  $("#startBtn").disabled = n < 3 || n > max;
  $("#lobbyNote").textContent = !host ? "Waiting for the host to start." : n < 3 ? `You need 3 to ${max} pigs. Share the invite or add a bot (${3 - n} more).` : "Everyone has a pig. Start when you are ready.";
}
$("#addBot").onclick = () => send({ type: "addBot" });
for (const b of document.querySelectorAll("#modePick button")) b.onclick = () => send({ type: "opts", mode: b.dataset.mode });
$("#royalIn").onchange = (e) => send({ type: "opts", royal: e.target.checked });
$("#loseIn").onchange = (e) => send({ type: "opts", loseAt: Number(e.target.value) });
$("#standardIn").onchange = (e) => send({ type: "opts", standard: e.target.checked });
$("#jokersIn").onchange = (e) => send({ type: "opts", jokers: e.target.checked });
$("#decksIn").onchange = (e) => send({ type: "opts", decks: e.target.checked ? 2 : 1 });
$("#startBtn").onclick = () => send({ type: "start" });

// ---------------------------------------------------------------- emotes, gestures, sound, keys
function renderTools() {
  const pestMode = view?.game?.kind === "pest", royal = !!view?.game?.royal;
  $("#index").hidden = !pestMode;
  if ($("#index").dataset.royal !== String(royal)) { $("#index").dataset.royal = royal; $("#indexCards").innerHTML = ""; }
  if (!pestMode) $("#index").classList.remove("open");
  // One emote menu: the faces, then in Pest Poker one button per pest, all the same round buttons.
  const menu = $("#emotes"), want = pestMode ? "pest" : "plain";
  if (menu.dataset.mode === want) return;
  menu.dataset.mode = want;
  menu.innerHTML = "";
  for (const [e, icon] of EMOTES) {
    const b = document.createElement("button");
    b.textContent = icon; b.title = e; b.setAttribute("aria-label", e);
    b.onclick = () => send({ type: "emote", e });
    menu.append(b);
  }
  if (pestMode) for (const k of KINDS) {
    const b = document.createElement("button");
    b.className = "pest"; b.title = PESTS[k].name; b.setAttribute("aria-label", PESTS[k].name);
    b.innerHTML = `<img src="${pestIconUrl(k, LOOK[k].icon)}" alt="">`;
    b.onclick = () => send({ type: "emote", e: "pest:" + k });
    menu.append(b);
  }
  const g = document.createElement("button");
  g.className = "gesture-btn"; g.textContent = "✋"; g.title = "Gestures (G)"; g.setAttribute("aria-label", "Gestures");
  g.onclick = () => toggleGestures();
  menu.append(g);
  if ($("#gestures").childElementCount) return;
  $("#gestures").innerHTML = GESTURES.map(([k, icon, label], i) => `<button data-gesture="${k}"><span>${icon}</span>${label}<kbd>${i + 1}</kbd></button>`).join("");
  $("#gestures").querySelectorAll("[data-gesture]").forEach((b) => (b.onclick = () => doGesture(b.dataset.gesture)));
}
function toggleGestures(force) {
  const el = $("#gestures");
  el.hidden = !(force ?? el.hidden);
}
function doGesture(g) {
  toggleGestures(false);
  const { yaw, pitch } = world.look();
  world.gesture(view.me, g);
  send({ type: "gesture", g, yaw, pitch });
}
// Settings: music and sound sliders and the graphics level, kept on this device.
function syncSettings() {
  $("#musicVol").value = settings.music; $("#musicOut").textContent = settings.music + "%";
  $("#sfxVol").value = settings.sfx; $("#sfxOut").textContent = settings.sfx + "%";
  for (const b of document.querySelectorAll("#gfxPick button")) { b.classList.toggle("on", Number(b.dataset.gfx) === settings.gfx); b.setAttribute("aria-pressed", String(Number(b.dataset.gfx) === settings.gfx)); }
}
// The Index: a key to every Pest Poker card in this game, on a tab at the right edge, drawn on first open.
function toggleIndex() {
  const box = $("#indexCards");
  if (!box.childElementCount) {
    const extra = view?.game?.royal ? [...KINDS.filter((k) => k !== "spider").map((k) => ({ k, royal: true })), { k: "joker" }, { k: "blank" }] : [];
    box.innerHTML = [...KINDS.map((k) => ({ k })), ...extra].map((c) => `<figure><img src="${world.cardImage(c)}" alt=""><figcaption>${c.royal ? "Royal " : ""}${PESTS[c.k].name}</figcaption></figure>`).join("");
  }
  const open = $("#index").classList.toggle("open");
  $("#indexTab").setAttribute("aria-expanded", open);
}
$("#indexTab").onclick = toggleIndex;
syncSettings();
$("#settingsBtn").onclick = () => { syncSettings(); $("#settings").showModal(); };
$("#musicVol").oninput = (e) => { settings.music = Number(e.target.value); audio.unlock(); audio.setMusicVolume(settings.music / 100); localStorage.setItem(KEY.music, settings.music); syncSettings(); };
$("#sfxVol").oninput = (e) => { settings.sfx = Number(e.target.value); audio.unlock(); audio.setSfxVolume(settings.sfx / 100); localStorage.setItem(KEY.sfx, settings.sfx); syncSettings(); };
$("#sfxVol").onchange = () => audio.sfx("cardFlip");
for (const b of document.querySelectorAll("#gfxPick button")) b.onclick = () => {
  settings.gfx = Number(b.dataset.gfx);
  localStorage.setItem(KEY.gfx, settings.gfx);
  world.setGraphics(settings.gfx);
  if (view) { tableKey = ""; onState(view); }
  syncSettings();
};

addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea") || !view || view.phase === "lobby") return;
  if (e.code === "Space") { e.preventDefault(); setRaised(!world.handRaised); return; }
  if (e.key === "g" || e.key === "G") { toggleGestures(); return; }
  if (e.key === "Escape") { toggleGestures(false); return; }
  if (e.key === "h" || e.key === "H") { callHogshit(); return; }
  if (e.key === "+" || e.key === "=") { world.zoomBy(0.15); return; }
  if (e.key === "-" || e.key === "_") { world.zoomBy(-0.15); return; }
  const k = Number(e.key);
  if (!$("#gestures").hidden && k >= 1 && k <= GESTURES.length) { doGesture(GESTURES[k - 1][0]); return; }
  if (k >= 1 && k <= EMOTES.length) send({ type: "emote", e: EMOTES[k - 1][0] });
});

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
    case "start": return `${MODE_NAME[e.mode]} begins. ${n(e.starter)} starts.`;
    case "place": return `${n(e.seat)} put a coaster down.`;
    case "bid": return `${n(e.seat)} bids ${e.n}.`;
    case "pass": return e.seat !== undefined ? `${n(e.seat)} passes.` : `${n(e.from)} → ${n(e.to)}: "${claimName(e.claim)}"`;
    case "challenge": return `${n(e.seat)} must flip ${e.n}.`;
    case "flip": return `${n(e.by)} flipped ${e.by === e.seat ? "their own" : n(e.seat) + "'s"} coaster: ${e.face === "P" ? "🌶️ pepper!" : "truffle"}`;
    case "spice": return `${n(e.seat)} is distracted by the spice. ${n(e.owner)} removes a coaster.`;
    case "discard": return `${n(e.seat)} lost a coaster (${e.left} left)${e.auto ? ", picked at random" : ""}.`;
    case "eliminated": return `${n(e.seat)} ate every pepper and is bacon. 🥓`;
    case "success": return `${n(e.seat)} found only truffles!`;
    case "round": return `New round. ${n(e.starter)} starts.`;
    case "offer": return `${n(e.from)} → ${n(e.to)}: "${claimName(e.claim)}"`;
    case "peek": return `${n(e.seat)} peeks…`;
    case "call": return `${n(e.seat)}: "${e.says ? "It is" : "It's not"} ${claimName(e.claim)}". It was ${e.card.royal ? "a Royal " : ""}${PESTS[e.card.k].name}. ${n(e.to)} takes it.`;
    case "penalty": return `${n(e.seat)} takes a penalty card.`;
    case "special": return `${n(e.seat)} got a special card.`;
    case "placed": return `${n(e.seat)} placed ${e.cards.length} card${e.cards.length === 1 ? "" : "s"}.`;
    case "hsplay": return `${n(e.seat)}: "${e.n} ${rankName(e.claim, e.n)}" (${e.left} left)`;
    case "hspass": return `${n(e.seat)} passes.`;
    case "hogshit": return `${n(e.by)} yells HOGSHIT at ${n(e.target)}! ${e.truthful ? "It was true." : "It was a lie."} ${n(e.taker)} takes ${e.n}.`;
    case "binned": return `${n(e.seat)} bins the stack (${e.n} cards gone).`;
    case "lastcards": return `${n(e.seat)} is on their last cards!`;
    case "finished": return `${n(e.seat)} is out! #${e.place}`;
    case "voted": return `Vote: ${e.yes} keep playing, ${e.no} stop. ${e.go ? "Play on!" : "Back to the lobby."}`;
    case "over": return e.winner !== undefined ? `${n(e.winner)} wins!` : e.loser !== undefined && e.loser !== null ? `${n(e.loser)} loses!` : "Game over.";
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
  if (!armed($("#leaveBtn"), "✓?")) return;
  if (view?.phase === "lobby" && !isHost()) send({ type: "leave" });
  localStorage.removeItem(KEY.seat(view?.code ?? ""));
  location.href = "/";
};

boot();
