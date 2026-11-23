// Catan table client: room connection (faraway pattern), home and lobby, and the game frames turned into
// the Low-Poly Archipelago scene, the HUD and the event animations. The protocol is catan/CONTRACT.md.
import { T, $, esc, ic, wait, cap, title, inkOn, P, color, nm, v, toast, floatOn, shake, holdAdd, flyIn, flyChip, flyCard, centerOf, targetFor, enqueue, resetQueue, queueBusy, bagSize, CARD_TEXT, cardName, TRACK_NAMES } from "./common.js";
import { setBoard, setNumbers, setColors, syncPieces, setBarbarian, setRegion, frameCamera, hexPos, vpos, toScreen, hopBuilding, knightSparkle, barbariansLand, onCameraStart, hasBoard, markerScreens, clearMarkers, TOP } from "./scene.js";
import { throwDice, dismissDice, warmDice } from "./dice.js";
import { renderHud, setHTML } from "./hud.js";
import { syncMarkers, renderDialog, renderSteal, stealResolve, holdFan } from "./act.js";
import { celebrate, POP, POP_STREAMERS } from "./celebrate.js";
import { geometry, generateBoard } from "./board.js";

const REGION_GAME = { x: 296, y: 72, w: 848, h: 600 }, REGION_LOBBY = { x: 500, y: 76, w: 924, h: 760 }, REGION_HOME = { x: 520, y: 40, w: 900, h: 800 };
const freshUI = () => ({ trade: { tab: "bank", give: null, get: null, oGive: {}, oGet: {}, counter: false }, log: [], bonus: new Set(), mode: null, local: null, pick: null, spBuild: false, spStatus: {}, barbShown: null, harbor: {} });
T.ui = freshUI();

/* ---------- seat & connection ---------- */
let ws = null, seat = null, retry = 0, retryT = 0, lastMsg = Date.now();
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (code) => "catan-seat-" + code;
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
    if (m.type === "board") T.B = m;
    else if (m.type === "state") onState(m.state, Date.now());
    else if (m.type === "error") { T.ui.pending = null; toast(esc(m.message), "x"); sfx("error"); render(); }
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) { toast("This seat was opened in another tab. Reload to play here.", "x"); return; }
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
T.send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "x"); };

/* ---------- home ---------- */
const nameOk = () => { const n = $("#nameInput").value.trim(); if (!n) { $("#homeErr").textContent = "Pick a name for the table."; $("#nameInput").focus(); } return n; };
async function seatAt(code) {
  const name = nameOk(); if (!name) return;
  if (code && code.length !== 4) { $("#homeErr").textContent = "Room codes are 4 letters."; return; }
  localStorage.setItem("catan-name", name);
  $("#homeErr").textContent = "";
  $$btns(true);
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); }
  catch (err) { $("#homeErr").textContent = err.message; }
  $$btns(false);
}
const $$btns = (d) => { $("#createBtn").disabled = d; $("#joinBtn").disabled = d; };
$("#homeCard").addEventListener("submit", (e) => { e.preventDefault(); seatAt(""); });
$("#joinBtn").addEventListener("click", () => seatAt($("#codeInput").value.trim().toUpperCase()));
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });
$("#codeInput").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); seatAt(e.target.value.trim()); } });

/* ---------- screens and the preview board ---------- */
let screen = null, previewKey = null;
function show(id) {
  if (screen === id) return;
  screen = id;
  for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id;
  setRegion(id === "game" ? REGION_GAME : id === "lobby" ? REGION_LOBBY : REGION_HOME);
}
/** A random board for the chosen options behind the home and lobby panels, built with the server's own generator. */
function preview(o = {}) {
  const key = `${!!o.seafarers}|${!!o.players56}|${!!o.fixedBoard}|${!!o.ck}`;
  if (key === previewKey && hasBoard()) return;
  previewKey = key; gameBuilt = null;
  try {
    const b = generateBoard({ seafarers: !!o.seafarers, players56: !!o.players56, fixedBoard: !!o.fixedBoard }, Math.random);
    const g = geometry(b.rows);
    const harbors = b.harbors.map((h) => { const e = g.edges[h.edge]; return { edge: h.edge, type: h.type, sea: e.hexes.find((id) => !g.hexes[id].land), land: e.hexes.find((id) => g.hexes[id].land) }; });
    setBoard({ ...g, harbors }, b.numbers, { ck: !!o.ck, seafarers: !!o.seafarers });
    setColors([]);
    syncPieces({ buildings: {}, roads: {}, knights: {}, robber: b.robber, pirate: b.pirate, merchant: null }, { animate: false });
  } catch (e) { console.error(e); }
}

/* ---------- lobby ---------- */
const DEFAULT_TARGET = (o) => (o.seafarers ? (o.ck ? 16 : 14) : o.ck ? 13 : 10);
function renderLobby() {
  const S = T.S, L = S.lobby, me = S.you, host = S.host === me, o = L.opts, [min, max] = L.seats, n = L.players.length;
  const custom = o.target !== DEFAULT_TARGET(o);
  const sw = (key, name, note, on, dis = !host) => `<div class="opt"><span>${name}<small>${note}</small></span><button class="sw ${on ? "on" : ""}" data-opt="${key}" ${dis ? "disabled" : ""} aria-label="Toggle ${name}"></button></div>`;
  const seats = L.players.map((p, i) => `<div class="seat" style="--pc:${p.color};--avi:${inkOn(p.color)}"><span class="av">${ic("settlement")}</span><b>${esc(p.name)}</b><small>${i === S.host ? "host" : ""}${i === me ? (i === S.host ? " · you" : "you") : ""}</small><span class="on ${S.online.includes(i) ? "yes" : ""}" title="${S.online.includes(i) ? "Online" : "Offline"}"></span></div>`).join("")
    + Array.from({ length: Math.max(0, max - n) }, () => `<div class="seat empty">Open seat</div>`).join("");
  const taken = new Set(L.players.filter((_, i) => i !== me).map((p) => p.color));
  const why = n < min ? (o.players56 ? `The 5–6 player board needs ${min - n} more player${min - n > 1 ? "s" : ""}.` : "Wait for at least one more player.") : n > max ? "Turn on 5–6 players for more than four." : host ? "Everyone in? Start when ready." : "The host starts the game.";
  setHTML($("#lobbyCard"), `<div class="lob-head"><div class="bigbrand"><div class="logo">${ic("island")}</div><div><b>Catan</b><small>Low-Poly Archipelago</small></div></div><div class="roomcode"><small>Room code</small><b>${esc(S.code)}</b></div></div>
    <div class="row" style="display:flex;gap:8px"><button class="btn" data-lob="copy" style="flex:1">${ic("copy")}Copy invite link</button><button class="btn" data-lob="sound">${ic(window.soundOn?.() ? "sound" : "mute")}</button></div>
    <div class="lob-sec"><div class="hdr"><span class="eyebrow">Players · ${n} of ${max}</span><span class="eyebrow">${min}–${max} seats</span></div><div class="seats">${seats}</div></div>
    <div class="lob-sec"><div class="hdr"><span class="eyebrow">Your colour</span></div><div class="swatches">${L.colors.map((c) => `<button class="swatch ${L.players[me]?.color === c ? "mine" : ""}" style="--pc:${c};--avi:${inkOn(c)}" data-color="${c}" ${taken.has(c) ? "disabled" : ""} title="${taken.has(c) ? "Taken" : "Pick this colour"}">${L.players[me]?.color === c ? ic("check") : ""}</button>`).join("")}</div></div>
    <div class="lob-sec"><div class="hdr"><span class="eyebrow">Game options${host ? " · you are the host" : " · set by the host"}</span></div>
      ${sw("seafarers", "Seafarers", "ships, islands, the pirate · a new random board every game", o.seafarers)}
      ${sw("ck", "Cities &amp; Knights", "commodities, knights, barbarians, progress cards", o.ck)}
      ${sw("players56", "5–6 players", "bigger board, special building phase", o.players56)}
      ${sw("fixedBoard", "Beginner board", "the printed starting layout (base game, 3–4)", o.fixedBoard, !host || o.seafarers || o.players56)}
      <div class="opt"><span>Victory points<small>${custom ? "custom target" : "default for these options"}</small></span><div class="stepper"><button data-target="-1" ${host && o.target > 5 ? "" : "disabled"}>−</button><b>${o.target}</b><button data-target="1" ${host && o.target < 25 ? "" : "disabled"}>+</button></div></div></div>
    <div class="lob-foot"><div class="note">${why}</div><div class="row"><button class="btn" data-lob="leave" ${n < 2 ? "disabled" : ""}>Leave</button>${host ? `<button class="btn primary big" data-lob="start" ${n >= min && n <= max ? "" : "disabled"}>Start the game</button>` : ""}</div></div>`);
  setHTML($("#lobbyTag"), `${ic("island")}<span><b>${o.seafarers ? "Seafarers" : "Base"} board${o.players56 ? " · 5–6" : ""}</b> · a preview, the real board is dealt when the game starts</span>`);
  preview(o);
}
$("#lobbyCard").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  const o = { ...T.S.lobby.opts }, custom = o.target !== DEFAULT_TARGET(o);
  if (b.dataset.opt) { o[b.dataset.opt] = !o[b.dataset.opt]; if (o.seafarers || o.players56) o.fixedBoard = false; if (!custom) delete o.target; T.send({ type: "opts", opts: o }); return; }
  if (b.dataset.target) { o.target += +b.dataset.target; T.send({ type: "opts", opts: o }); return; }
  if (b.dataset.color) { T.send({ type: "color", color: b.dataset.color }); return; }
  const a = b.dataset.lob;
  if (a === "copy") navigator.clipboard?.writeText(`${location.origin}/?room=${T.S.code}`).then(() => toast("Invite link copied.", "copy"), () => toast(`Room code ${T.S.code}`, "copy"));
  if (a === "sound") { window.toggleSound?.(); $("#lobbyCard")._html = null; render(); }
  if (a === "start") T.send({ type: "start" });
  if (a === "leave") { T.send({ type: "leave" }); localStorage.removeItem(seatKey(T.S.code)); setTimeout(() => { location.href = "/"; }, 250); }
});

/* ---------- frames ---------- */
let first = true, gameBuilt = null, numbersKey = null, lastSeq = 0, seenRoll = null, landing = null, localThrow = false;
let lastNudge = 0, lastCheer = 0, lastChat = 0, goShown = null;
function onState(S, receivedAt) {
  const prevGame = T.G;
  T.S = S; T.G = S.game; T.me = S.you;
  if (S.nudge && S.nudge.id !== lastNudge && !first) onNudge(S.nudge);
  lastNudge = S.nudge?.id ?? 0;
  if (S.cheer && S.cheer.id !== lastCheer && !first) onCheer(S.cheer);
  lastCheer = S.cheer?.id ?? 0;
  const cid = S.chat.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  T.ui.pending = null;
  if (!T.G) {
    if (prevGame) { resetGame(); }
    show("lobby"); first = false; render(); return;
  }
  const G = T.G;
  setColors(G.players.map((p) => p.color));
  const newGame = gameBuilt !== G.id;
  if (newGame) {
    if (!T.B || T.B.game !== G.id) { T.send({ type: "sync" }); first = false; return; }
    resetGame();
    show("game");
    gameBuilt = G.id; numbersKey = G.board.numbers.join();
    for (const e of G.events) { if (e.type === "islandBonus") T.ui.bonus.add(e.vertex); const l = say(e); if (l) T.ui.log.push(l); }
    setBoard(T.B.board, G.board.numbers, { ck: G.opts.ck, seafarers: G.opts.seafarers, barbarian: G.barbarian?.pos });
    lastSeq = G.seq;
    syncPieces(G.board, { animate: false, bonus: T.ui.bonus });
    seenRoll = S.dice ? `${G.id}:${S.dice.rollVersion}` : null;
    if (S.dice?.rolling) startThrow(S, receivedAt);
    if (G.winner != null) showGameOver(false);
  } else {
    show("game");
    if (G.board.numbers.join() !== numbersKey) { numbersKey = G.board.numbers.join(); setNumbers(G.board.numbers); }
    const rk = S.dice ? `${G.id}:${S.dice.rollVersion}` : null;
    if (rk && rk !== seenRoll) { seenRoll = rk; if (S.dice.rolling) startThrow(S, receivedAt); }
    const fresh = G.events.filter((e) => e.seq > lastSeq);
    if (fresh.length) lastSeq = fresh.at(-1).seq;
    if (G.seq < lastSeq) lastSeq = G.seq;
    fresh.forEach(handle);
    if (!T.syncHold) syncPieces(G.board, { animate: true, bonus: T.ui.bonus });
  }
  if (!T.syncHold && G.barbarian && T.ui.barbShown == null) setBarbarian(G.barbarian.pos, !newGame);
  T.rolling = !!S.dice?.rolling || localThrow;
  if (G.offer?.id !== prevGame?.offer?.id || G.offer == null) { T.ui.trade.counter = false; }
  if (G.turnPhase !== "special") { T.ui.spBuild = false; }
  first = false;
  render();
}
function startThrow(S, receivedAt) {
  localThrow = true; T.rolling = true;
  clearMarkers();
  landing = throwDice(S.dice, S.serverNow, receivedAt, S.game.opts.ck).then(() => { localThrow = false; T.rolling = !!T.S.dice?.rolling; render(); });
}
function resetGame() {
  resetQueue(); T.ui = freshUI(); T.syncHold = 0; goShown = null; localThrow = false; landing = null;
  dismissDice(true); clearMarkers();
  $("#attack").classList.remove("show", "hide"); $("#gameover").classList.remove("show"); $("#steal").classList.remove("show"); $("#steal").innerHTML = "";
  gameBuilt = null; previewKey = null;
}

/* ---------- nudges and cheers ---------- */
function onNudge(n) {
  const to = n.to.map((s) => (s === T.me ? "you" : esc(P(s)?.name))).join(", ");
  toast(`${nm(n.from)} nudged ${to}${n.count > 1 ? ` ×${n.count}` : ""}.`, "bell", color(n.to[0]));
  n.to.forEach((s) => shake($(`#p-${s}`)));
  if (n.to.includes(T.me)) { sfx("bell"); shake($("#hand")); } else sfx("bellSoft");
  if (n.from === T.me) { T.ui.nudgeShow = { to: n.to.length === 1 ? n.to[0] : null, count: n.count, at: Date.now() }; setTimeout(render, 1550); }
}
function onCheer(c) {
  const streamers = c.count % 2 === 0;
  celebrate({ seed: c.count, ribbons: streamers, sound: streamers ? POP_STREAMERS : POP });
  const b = $("#congratulate"); if (!b) return;
  b.querySelector(".celebrate-count")?.remove();
  const badge = Object.assign(document.createElement("span"), { className: "celebrate-count", textContent: "×" + c.count });
  b.append(badge); setTimeout(() => badge.remove(), 2000);
}

/* ---------- events: display holds, animations and log lines ---------- */
const entries = (b) => Array.isArray(b) ? Object.entries(b.reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {})) : Object.entries(b || {});
const bagText = (b) => entries(b).map(([k, n]) => `${n} ${k}`).join(", ") || "nothing";
const hexScreen = (h) => toScreen(hexPos(h, TOP + 0.5));
const bankEl = () => $("#bankIcon") || $("#trade");
const KIND = { road: "a road", ship: "a ship", settlement: "a settlement", city: "a city", wall: "a city wall", knight: "a knight" };
const PIECE_WORD = { robber: "the robber", pirate: "the pirate" };
/** One line for the log, or null. Text is HTML: names come through nm(), which escapes. */
function say(e) {
  const p = e.player, line = (text, seat = p) => ({ text, seat });
  switch (e.type) {
    case "turn": return line(`<b>${nm(p)}</b> ${v(p, "start", "starts")} turn ${e.turnNo}`, null);
    case "special": return line(`<b>${nm(p)}</b> ${v(p, "have", "has")} a special building go`);
    case "roll": return line(`${nm(p)} rolled <b>${e.total}</b>${e.event ? ` · ${e.event === "ship" ? "barbarian ship" : e.event + " gate"}` : ""}`);
    case "produce": { const by = {}; for (const g of e.gains || []) (by[g.player] ??= {})[g.item] = (by[g.player][g.item] || 0) + g.n;
      const parts = Object.entries(by).map(([s, b]) => `${nm(+s)} ${bagText(b)}`); return parts.length ? line(`Harvest: ${parts.join(" · ")}`, null) : line(`Nobody produces on ${e.total}`, null); }
    case "shortage": return line(`The bank is out of ${e.item}`, null);
    case "gain": return line(`${nm(p)} ${v(p, "take", "takes")} ${bagText(e.cards)}${e.why === "gold" ? " from the gold field" : e.why === "setup" ? " to start" : e.why === "aqueduct" ? " (aqueduct)" : ""}`);
    case "discard": return line(`${nm(p)} ${v(p, "discard", "discards")} ${bagSize(Object.fromEntries(entries(e.cards)))} cards`);
    case "robber": case "pirate": return line(`${nm(p)} ${v(p, "move", "moves")} ${PIECE_WORD[e.type]}`);
    case "steal": { const t = e.by ?? p, f = e.from ?? e.victim; return line(`${nm(t)} ${v(t, "steal", "steals")} ${e.card ? e.card : "a card"} from ${f === T.me ? "you" : nm(f)}`, t); }
    case "stealAim": return line(`${nm(e.by)} ${v(e.by, "reach", "reaches")} for ${e.from === T.me ? "your" : nm(e.from) + "'s"} hand`, e.by);
    case "stealShuffle": return line(`${nm(e.by)} ${v(e.by, "shuffle", "shuffles")} ${v(e.by, "your", "their")} hand`, e.by);
    case "build": return line(`${nm(p)} ${v(p, "build", "builds")} ${KIND[e.kind] || e.kind}`);
    case "moveShip": return line(`${nm(p)} ${v(p, "sail", "sails")} a ship`);
    case "remove": return line(`The Diplomat removes ${p === T.me ? "your" : nm(p) + "'s"} ${e.kind}`);
    case "islandBonus": return line(`${nm(p)} ${v(p, "settle", "settles")} a new island · <b>+2 VP</b>`);
    case "longestRoad": return p == null ? line(`Nobody holds the longest ${T.G?.opts.seafarers ? "trade route" : "road"} now`, null) : line(`${nm(p)} ${v(p, "take", "takes")} the longest ${T.G?.opts.seafarers ? "trade route" : "road"} (${e.length})`);
    case "largestArmy": return line(`${nm(p)} ${v(p, "take", "takes")} the largest army (${e.size})`);
    case "dev": return line(`${nm(p)} ${v(p, "buy", "buys")} a development card${e.card ? ` (${cardName(e.card)})` : ""}`);
    case "devPlay": return line(`${nm(p)} ${v(p, "play", "plays")} <b>${cardName(e.card)}</b>`);
    case "bankTrade": return line(`${nm(p)} ${v(p, "trade", "trades")} ${bagText(e.give)} for ${bagText(e.get)}`);
    case "offer": return line(`${nm(p)} ${v(p, "offer", "offers")} ${bagText(e.give)} for ${bagText(e.want)}`);
    case "counter": return line(`${nm(p)} ${v(p, "counter", "counters")}: ${bagText(e.give)} for ${bagText(e.want)}`);
    case "trade": return line(`${nm(p)} and ${e.with === T.me ? "you" : nm(e.with)} trade ${bagText(e.give)} for ${bagText(e.get)}`);
    case "give": return line(`${nm(p)} ${v(p, "give", "gives")} ${e.to === T.me ? "you" : nm(e.to)} ${e.cards ? bagText(e.cards) : `${e.count} card${e.count === 1 ? "" : "s"}`}`);
    case "win": return line(`<b>${nm(p)} ${v(p, "win", "wins")}</b> with ${e.vp} points`);
    case "barbarian": return line(`The barbarians sail closer (${e.pos} of 7)`, null);
    case "attack": return line(`Barbarians attack: ${e.strength} against ${e.defense} · ${e.win ? "Catan holds" : "cities fall"}`, null);
    case "defender": return line(`${nm(p)} ${v(p, "are", "is")} Defender of Catan · <b>+1 VP</b>`);
    case "pillage": return line(`The barbarians pillage ${p === T.me ? "your" : nm(p) + "'s"} city`);
    case "improve": return line(`${nm(p)} ${v(p, "build", "builds")} the ${TRACK_NAMES[e.track]?.[e.level - 1] || e.track}`);
    case "metropolis": return line(`${nm(p)} ${v(p, "raise", "raises")} the ${cap(e.track)} metropolis`);
    case "progressDraw": return line(`${nm(p)} ${v(p, "draw", "draws")} a ${e.track} card${e.card ? ` (${title(e.card)})` : ""}`);
    case "progressPlay": return line(`${nm(p)} ${v(p, "play", "plays")} <b>${title(e.card)}</b>`);
    case "progressDiscard": return line(`${nm(p)} ${v(p, "discard", "discards")} a progress card`);
    case "knight": {
      const A = { activate: "activates a knight", promote: "promotes a knight", move: "moves a knight", displace: "displaces a knight", displaced: "knight retreats", chase: "chases away the robber", place: "places a knight", desert: "loses a knight to the Deserter", warlord: "activates every knight" };
      return line(`${nm(p)} ${p === T.me ? (A[e.action] || e.action).replace(/s\b/, "") : A[e.action] || e.action}`);
    }
    case "numbers": return line(`The Inventor swaps two number tokens`, null);
    case "merchant": return line(`${nm(p)} ${v(p, "place", "places")} the merchant`);
    case "spy": return line(`${nm(p)} ${v(p, "spy", "spies")} on ${e.victim === T.me ? "you" : nm(e.victim)}${e.card ? ` and ${v(p, "take", "takes")} ${title(e.card)}` : ""}`);
    case "harbor": return e.traded ? line(`${nm(p)} ${v(p, "trade", "trades")} at the harbor with ${e.target === T.me ? "you" : nm(e.target)}`) : line(`${e.target === T.me ? "You have" : nm(e.target) + " has"} no commodity for ${p === T.me ? "your" : nm(p) + "’s"} harbor`);
  }
  return null;
}
function logLine(e) { const l = say(e); if (!l) return; T.ui.log.push(l); if (T.ui.log.length > 60) T.ui.log.splice(0, T.ui.log.length - 60); }

const ANIM = {
  async roll() { if (landing) await landing; },
  async produce(e) {
    for (const [i, g] of (e.gains || []).entries()) { hopBuilding(g.vertex); const from = hexScreen(g.hex); for (let k = 0; k < g.n; k++) flyIn(g.player, g.item, from, i * 110 + k * 90); }
    if (e.gains?.length) await wait(380);
  },
  async gain(e) {
    const from = e.vertex != null ? toScreen(vpos(e.vertex)) : e.hexes?.length ? hexScreen(e.hexes[0]) : centerOf(bankEl());
    entries(e.cards).forEach(([k, n], i) => { for (let j = 0; j < n; j++) flyIn(e.player, k, from, (i * 2 + j) * 90); });
    await wait(300);
  },
  async discard(e) {
    floatOn(e.player, `−${bagSize(Object.fromEntries(entries(e.cards)))}`);
    if (e.player === T.me) { let i = 0; entries(e.cards).forEach(([k, n]) => { for (let j = 0; j < n; j++) flyChip(centerOf(targetFor(T.me, k)), bankEl(), k, { delay: i++ * 70 }); }); }
    await wait(250);
  },
  async steal(e) { await stealResolve(e, e.card); },
  async stealAim(e) { if (e.from === T.me) toast(`${nm(e.by)} is reaching for your hand. Shuffle it!`, "sword", color(e.by)); },
  async build() { sfx("build"); },
  async bankTrade(e) {
    let i = 0; entries(e.give).forEach(([k, n]) => { for (let j = 0; j < n; j++) flyChip(centerOf(targetFor(e.player, k)), bankEl(), k, { delay: i++ * 80 }); });
    await wait(420);
    entries(e.get).forEach(([k, n]) => { for (let j = 0; j < n; j++) flyIn(e.player, k, centerOf(bankEl()), j * 90); });
    await wait(300);
  },
  async trade(e) {
    const a = e.player, b = e.with; let i = 0;
    entries(e.give).forEach(([k, n]) => { for (let j = 0; j < n; j++) flyIn(b, k, centerOf(targetFor(a, k)), i++ * 90); });
    entries(e.get).forEach(([k, n]) => { for (let j = 0; j < n; j++) flyIn(a, k, centerOf(targetFor(b, k)), i++ * 90); });
    sfx("card"); await wait(600);
  },
  async give(e) {
    const from = centerOf(targetFor(e.player)), cards = e.cards ? entries(e.cards) : [["?", e.count || 1]];
    let i = 0; cards.forEach(([k, n]) => { for (let j = 0; j < n; j++) flyIn(e.to, k === "?" ? null : k, from, i++ * 90); });
    await wait(400);
  },
  async dev(e) { sfx("card"); await flyCard({ dev: true, name: "Development" }, $('#build [data-build="dev"]') || $("#build"), e.player === T.me ? $("#pcards") : $(`#p-${e.player} .pcount`)); },
  async devPlay(e) { sfx("card"); toast(`${nm(e.player)} ${v(e.player, "play", "plays")} ${cardName(e.card)}.`, "dev", "#7b4a8f"); await flyCard({ dev: true, name: cardName(e.card), text: CARD_TEXT[e.card] }, e.player === T.me ? $("#pcards") : $(`#p-${e.player}`), null, { big: true }); },
  async progressDraw(e) { sfx("card"); await flyCard({ track: e.track, name: e.card ? title(e.card) : cap(e.track) }, $(`#tr-${e.track}`) || $("#impr"), e.player === T.me ? $("#pcards") : $(`#p-${e.player} .pcount`) || $(`#p-${e.player}`), { flip: true }); },
  async progressPlay(e) { sfx("card"); const tr = T.B?.rules?.progress?.[e.card]?.track || "science"; toast(`${nm(e.player)} ${v(e.player, "play", "plays")} ${title(e.card)}.`, tr, TCOLs(tr)); await flyCard({ track: tr, name: title(e.card), text: CARD_TEXT[e.card] }, e.player === T.me ? $("#pcards") : $(`#p-${e.player}`), null, { big: true }); },
  async barbarian(e) { T.ui.barbShown = e.pos; render(); await setBarbarian(e.pos); if (!T.syncHold) T.ui.barbShown = null; },
  async attack(e) { await attackSeq(e); },
  async defender(e) {
    if (e.player === T.me) { celebrate({ seed: 7, ribbons: true, sound: POP_STREAMERS }); toast("You are Defender of Catan! +1 victory point.", "shield", color(T.me)); }
    else toast(`${esc(P(e.player).name)} is Defender of Catan.`, "shield", color(e.player));
  },
  async longestRoad(e) { if (e.player != null) toast(`${nm(e.player)} ${v(e.player, "take", "takes")} the longest ${T.G.opts.seafarers ? "trade route" : "road"}.`, "road", color(e.player)); },
  async largestArmy(e) { toast(`${nm(e.player)} ${v(e.player, "take", "takes")} the largest army.`, "army", color(e.player)); },
  async metropolis(e) { toast(`${nm(e.player)} ${v(e.player, "raise", "raises")} the ${cap(e.track)} metropolis.`, "tower", color(e.player)); },
  async islandBonus(e) { T.ui.bonus.add(e.vertex); syncPieces(T.G.board, { animate: true, bonus: T.ui.bonus }); toast(`${nm(e.player)} ${v(e.player, "reach", "reaches")} a new island: +2 VP.`, "island", color(e.player)); },
  async offer(e) { if (e.player !== T.me) { T.ui.trade.tab = "players"; sfx("chat"); toast(`${esc(P(e.player).name)} offers a trade.`, "swap", color(e.player)); render(); } },
  async counter(e) { if (T.G.offer?.from === T.me) toast(`${esc(P(e.player).name)} sends a counter-offer.`, "swap", color(e.player)); },
  async turn(e) { T.ui.spStatus = {}; T.ui.spBuild = false; if (e.player === T.me) { sfx("turn"); toast("Your turn.", "dice", color(T.me)); } },
  async special(e) { if (e.player === T.me) { sfx("turn"); toast("Special building phase: build now or pass.", "improve", color(T.me)); } },
  async win() { await wait(400); showGameOver(true); },
};
const TCOLs = (tr) => ({ science: "#3e9a57", trade: "#e0aa1e", politics: "#3f74c9" })[tr];
/** Holds go on at once so hand counts do not jump ahead of the flying cards; the animation releases them. */
const HOLD = {
  produce: (e) => (e.gains || []).forEach((g) => holdAdd(g.player, g.item, g.n)),
  gain: (e) => entries(e.cards).forEach(([k, n]) => holdAdd(e.player, k, n)),
  steal: (e) => holdAdd(e.by ?? e.player, e.card, 1),
  bankTrade: (e) => entries(e.get).forEach(([k, n]) => holdAdd(e.player, k, n)),
  trade: (e) => { entries(e.get).forEach(([k, n]) => holdAdd(e.player, k, n)); entries(e.give).forEach(([k, n]) => holdAdd(e.with, k, n)); },
  give: (e) => e.cards ? entries(e.cards).forEach(([k, n]) => holdAdd(e.to, k, n)) : holdAdd(e.to, null, e.count || 1),
};
function handle(e) {
  HOLD[e.type]?.(e);
  if (e.type === "attack") { T.syncHold++; T.ui.attacking = true; }
  if (e.type === "steal") holdFan();
  if (e.type === "build" && T.G.turnPhase === "special") T.ui.spStatus[e.player] = "built";
  enqueue(async () => { logLine(e); render(); await ANIM[e.type]?.(e); });
}

/* ---------- barbarian attack ---------- */
async function attackSeq(r) {
  T.ui.attacking = true; T.ui.barbShown = 7; render();
  await setBarbarian(7);
  sfx("horn");
  const back = await barbariansLand();
  showAttack(r);
  await wait(1300);
  T.syncHold = Math.max(0, T.syncHold - 1);
  syncPieces(T.G.board, { animate: true, bonus: T.ui.bonus });
  (r.defenders || []).forEach(knightSparkle);
  await wait(2700);
  hideAttack();
  T.ui.barbShown = null; render();
  await back();
  setBarbarian(T.G.barbarian?.pos ?? 0, false);
  T.ui.attacking = false; render();
}
function showAttack(r) {
  const el = $("#attack"), names = (list) => list.map((s) => (s === T.me ? "you" : esc(P(s).name))).join(", ").replace(/, ([^,]*)$/, " and $1");
  const res = r.win ? (r.defenders?.length === 1 ? `Catan holds! ${r.defenders[0] === T.me ? "You are" : esc(P(r.defenders[0]).name) + " is"} Defender of Catan (+1 VP).` : r.defenders?.length ? "Catan holds! Tied defenders each draw a progress card." : "Catan holds!")
    : r.losers?.length ? `The barbarians pillage! ${cap(names(r.losers))} ${r.losers.length === 1 && r.losers[0] !== T.me ? "loses" : "lose"} a city.` : "The barbarians win, but find no city to pillage.";
  el.innerHTML = `<h2>Barbarians attack!</h2><div class="sub">The longship lands on the main island. All knights stand down afterwards.</div>
    <div class="duel"><div class="side b"><small>Barbarians</small><b class="num" id="aB">0</b><small>${r.strength} cities</small></div><div class="vsx">vs</div><div class="side k"><small>Knights</small><b class="num" id="aK">0</b><small>active strength</small></div></div>
    <div class="res ${r.win ? "win" : "lose"}" id="aR">${res}</div>
    <div class="contrib">${(r.contrib || []).map((c, i) => `<span style="--pc:${color(i)}"><i></i>${esc(P(i).name)} ${c}</span>`).join("")}</div>`;
  el.classList.remove("hide"); el.classList.add("show");
  const t0 = performance.now();
  const step = () => { const t = Math.min(1, (performance.now() - t0) / 900); $("#aB").textContent = Math.round(r.strength * t); $("#aK").textContent = Math.round(r.defense * t); if (t < 1) requestAnimationFrame(step); else $("#aR").classList.add("in"); };
  step();
}
function hideAttack() { const el = $("#attack"); el.classList.add("hide"); setTimeout(() => el.classList.remove("show", "hide"), 360); }

/* ---------- game over ---------- */
function showGameOver(burst) {
  const G = T.G; if (G.winner == null || goShown === G.id) return;
  goShown = G.id;
  const el = $("#gameover"), w = P(G.winner), host = T.S.host === T.me;
  const count = (s, type) => Object.values(G.board.buildings).filter((b) => b.owner === s && b.type === type).length;
  const plural = (k, one, many) => k + " " + (k === 1 ? one : many);
  const rows = [...G.players].sort((a, b) => b.vp - a.vp || (a.seat === G.winner ? -1 : 1));
  el.style.setProperty("--pc", w.color); el.style.setProperty("--avi", inkOn(w.color));
  el.innerHTML = `<div class="crown">${ic("politics")}</div><h2>${G.winner === T.me ? "You win!" : esc(w.name) + " wins!"}</h2>
    <div class="sub">First to ${G.target} victory points${G.opts.ck ? " · Cities &amp; Knights" : ""}${G.opts.seafarers ? " · Seafarers" : ""}${G.players.length > 4 ? " · 5–6 players" : ""}</div>
    <div class="stand">${rows.map((p, i) => `<div class="srow ${p.seat === G.winner ? "win" : ""}" style="--pc:${p.color};--avi:${inkOn(p.color)}"><span class="rk">${i + 1}</span><span class="av">${ic("settlement")}</span>
      <span><b>${esc(p.name)}</b><small>${plural(count(p.seat, "settlement"), "settlement", "settlements")} · ${plural(count(p.seat, "city"), "city", "cities")}${G.longestRoad?.owner === p.seat ? " · longest road" : ""}${G.largestArmy?.owner === p.seat ? " · largest army" : ""}${p.defender ? " · defender ×" + p.defender : ""}${p.islandBonus ? " · islands ×" + p.islandBonus : ""}</small></span><span class="pts num">${p.vp}<small>VP</small></span></div>`).join("")}</div>
    <div class="go-act"><button class="btn primary congratulate" id="congratulate">${ic("bell")}Congratulate</button>${host ? '<button class="btn" id="newGame">Back to the lobby</button>' : ""}</div>`;
  $("#congratulate").onclick = () => T.send({ type: "congratulate" });
  if ($("#newGame")) $("#newGame").onclick = () => T.send({ type: "rematch" });
  el.classList.add("show");
  dismissDice();
  if (burst) { sfx("fanfare"); celebrate({ seed: 1, ribbons: true, sound: POP_STREAMERS }); }
}

/* ---------- render ---------- */
let rq = false;
function render() { if (rq) return; rq = true; requestAnimationFrame(() => { rq = false; renderAll(); }); }
T.render = render;
function renderAll() {
  if (!T.S) return;
  if (!T.G) { renderLobby(); return; }
  if (screen !== "game" || gameBuilt !== T.G.id) return;
  renderHud(); syncMarkers(); renderDialog(); renderSteal();
}
onCameraStart.push(() => dismissDice());

async function boot() {
  await document.fonts.load("700 64px Fredoka").catch(() => {});
  warmDice();
  const token = room && localStorage.getItem(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); }
  }
  show("home");
  preview({ seafarers: Math.random() < 0.5 });
  $("#nameInput").value = localStorage.getItem("catan-name") || "";
  $("#codeInput").value = room;
}
boot();
window.__catan = { T, marks: markerScreens, frameCamera, queueBusy };

