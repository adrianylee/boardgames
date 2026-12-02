// Castle Combo table client. Plain JS, no build step.
// Layout of this file: state, connection, helpers, render per region, event animations, actions.
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (lo, hi, v) => Math.max(lo, Math.min(hi, v));
const LOCS = ["castle", "village"];
const LOC_NAME = { castle: "Castle", village: "Village" };
const isPurse = (c) => c.score.k === "purse";
const other = (loc) => (loc === "castle" ? "village" : "castle");
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

// ---------- state ----------
let S = null, ws = null, seat = null, retry = 0, connected = false;
let first = true, lastSeq = 0, lastNudge = 0, nudgeAt = 0;
// pick: the card being bought. step is "choice" (buy or face down), "alt" (which half of an A OR B ability),
// "neighbor", "discard" (a card of the other row) or "cell". alt, neighbor and discard hold the answers so far.
let pick = null;
let modal = null;            // { kind: "opp", p } or { kind: "results" }
let resultsDismissed = false, celebrated = false;
let chatOpen = false, chatSeen = 0, pawnLoc = null;
const cardById = new Map();  // every card object ever seen, so log lines can name cards that already left the table
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

const me = () => S.players[S.you];
const myTurn = () => S.phase === "play" && S.turn === S.you;
const pname = (i) => esc(S.players[i]?.name ?? "Someone");
const cname = (id) => cardById.get(id)?.name;

// ---------- seat and connection ----------
const seatKey = (code) => "cc-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) {
  seat = j; room = j.code; store.set(seatKey(j.code), j.token);
  history.replaceState(null, "", "/?room=" + j.code);
  connect();
}
function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`);
  ws.onopen = () => { retry = 0; connected = true; if (S) renderBar(); };
  ws.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message), "bad");
  };
  ws.onclose = (e) => {
    connected = false; if (S) renderBar();
    if (e.code === 4001) return toast("This seat was opened in another tab.", "bad");
    setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 25000);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };

async function boot() {
  $("#backdrop").innerHTML = Art.backdrop();
  $("#pawn").innerHTML = Art.pawn();
  const token = room && store.get(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); }
    catch { store.del(seatKey(room)); }
  }
  show("home");
  $("#nameInput").value = store.get("cc-name") || "";
  $("#codeInput").value = room; syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join table" : "Create table"; };
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeatBtn(); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  $("#homeErr").textContent = "";
  if (code && code.length !== 4) return ($("#homeErr").textContent = "Room codes are 4 letters.");
  store.set("cc-name", name); $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; }

// ---------- incoming state ----------
function absorb(s) {
  for (const loc of LOCS) { s.display[loc].forEach((c) => cardById.set(c.id, c)); if (s.discards[loc].top) cardById.set(s.discards[loc].top.id, s.discards[loc].top); }
  for (const p of s.players) for (const e of p.tableau) if (e.card) cardById.set(e.card.id, e.card);
}
function onState(next) {
  const prev = S, snap = !first && prev?.phase === "play" ? snapshot() : null;
  S = next; absorb(S);
  handleNudge();
  const evs = first ? [] : S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  if (pick && (!myTurn() || S.display[pick.loc]?.[pick.slot]?.id !== pick.id)) pick = null;
  if (S.phase !== "over") { resultsDismissed = false; celebrated = false; if (modal?.kind === "results") modal = null; }
  render();
  if (first && S.phase === "over") openResults(true);
  if (!first && S.phase !== "lobby" && evs.length && evs.length <= 24) play(evs, snap, prev);
  else if (S.phase !== "lobby") { syncPawn(true); if (!first && evs.some((e) => e.t === "end")) endFx(0); }
  if (!first && myTurn() && (prev.phase !== "play" || prev.turn !== S.you)) sfx("turn", 300);
  chatSound(); sizeResults();
  first = false;
}
function handleNudge() {
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to === S.you) {
      sfx("nudge");
      toast(`<b>${pname(S.nudge.from)}</b> is nudging you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}. Your move!`);
      const g = $("#game"); g.classList.remove("rock"); void g.offsetWidth; g.classList.add("rock");
    } else sfx("nudgeSoft");
    setTimeout(() => S && renderBar(), 1600);
  }
  lastNudge = nid;
}

// ---------- render ----------
// Replace a region's markup only when it changed, so unchanged card art keeps its nodes and animations.
function put(el, html) { if (el.__html !== html) { el.__html = html; el.innerHTML = html; } }
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); modal = null; renderModal(); return; }
  const wasHidden = $("#game").hidden;
  show("game");
  renderBar(); renderOpps(); renderRows(); renderKeys(); renderDetail(); renderLog(); renderHud(); renderGrid(); renderModal(); renderChat();
  if (wasHidden) fit();
  document.title = (myTurn() ? "(Your turn) " : "") + "Castle Combo";
}

// Lobby
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  const seats = S.players.map((p, i) => `<li style="--pc:${p.color}"><i class="dot">${esc(p.name.slice(0, 1).toUpperCase())}</i><b>${esc(p.name)}</b>${i === S.you ? '<span class="you">you</span>' : ""}${p.host ? '<span class="tag">Host</span>' : ""}${p.bot ? `<span class="tag bot">Bot &middot; ${p.bot === "hard" ? "Hard" : "Normal"}</span>` : ""}<span class="live${p.online ? " on" : ""}" title="${p.online ? "Online" : "Offline"}"></span>${p.bot && S.isHost ? `<button class="btn small" type="button" data-act="removeBot" data-seat="${i}">Remove</button>` : ""}</li>`);
  while (seats.length < 5) seats.push('<li class="empty">Waiting for a player…</li>');
  put($("#lobbyPlayers"), seats.join(""));
  $("#lobbyCount").textContent = `${S.players.length} of 5`;
  const start = $("#startBtn"), n = S.players.length;
  start.hidden = !S.isHost; start.disabled = n < 2;
  $("#botBar").hidden = !S.isHost;
  for (const b of $$("#botBar button")) b.disabled = n >= 5;
  $("#lobbyNote").textContent = S.isHost ? (n < 2 ? "Share the invite link or add a bot. You need at least 2 players to start." : "Everyone here? Start when you are ready.") : "Waiting for the host to start the game…";
}

// Top bar
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
const CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';
const SPK_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SPK_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function unreadChat() { return (S.chat ?? []).filter((m) => m.id > chatSeen && m.p !== S.you).length; }
function renderBar() {
  $("#roomTag").textContent = S.code;
  const t = $("#turnBanner");
  let text, mine = false;
  if (S.phase === "over") text = S.winners.length > 1 ? `Game over. ${S.winners.map(pname).join(" and ")} share the win!` : `Game over. ${pname(S.winners[0])} wins!`;
  else if (myTurn()) { mine = true; text = S.keyUsed ? "Your turn: buy a card" : "Your turn: spend a key or buy a card"; }
  else text = `${pname(S.turn)} is choosing…`;
  t.className = "banner" + (mine ? " mine" : "");
  put(t, text);
  const waiting = S.phase === "play" && S.turn !== S.you && !S.players[S.turn].bot ? S.turn : -1;
  const n = S.nudge, badge = n && n.from === S.you && n.to === waiting && Date.now() - nudgeAt < 1500 ? `<span class="nudgecount" aria-hidden="true">&times;${n.count}</span>` : "";
  const unread = !chatOpen ? unreadChat() : 0;
  put($("#tools"), [
    !connected ? '<span class="offline">Reconnecting…</span>' : "",
    waiting >= 0 ? `<button class="tool nudgebtn" data-act="nudge" title="Nudge ${esc(S.players[waiting].name)}">${BELL}<span class="tl">Nudge</span>${badge}</button>` : "",
    S.phase === "over" ? '<button class="tool" data-act="results" title="Show the final scores">Results</button>' : "",
    `<button class="tool" data-act="chat" title="Chat">${CHAT}${unread ? `<span class="unread">${unread}</span>` : ""}</button>`,
    `<button class="tool" data-act="sound" data-party-setting="Sound" title="${soundOn() ? "Mute sounds" : "Unmute sounds"}" aria-pressed="${soundOn()}">${soundOn() ? SPK_ON : SPK_OFF}</button>`,
  ].join(""));
}

// Tableau grids. Coordinates are relative (the first card is 0,0) and can be negative, so each grid
// shows a window: the cards plus every cell a card could still go. The box is a fixed 3x3 of cells and the
// window shrinks inside it when it is larger than 3 wide or tall, so the grid's pixel size never changes.
const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function potentialCells(tab) {  // mirrors legalCells in src/engine.js, so the window is the same on every turn
  if (!tab.length) return [{ r: 0, c: 0 }];
  const has = (r, c) => tab.some((e) => e.r === r && e.c === c), seen = new Set(), out = [];
  for (const e of tab) for (const [dr, dc] of ADJ) {
    const r = e.r + dr, c = e.c + dc, k = r + "," + c;
    if (seen.has(k) || has(r, c)) continue;
    const rs = [...tab.map((x) => x.r), r], cs = [...tab.map((x) => x.c), c];
    if (Math.max(...rs) - Math.min(...rs) < 3 && Math.max(...cs) - Math.min(...cs) < 3) { seen.add(k); out.push({ r, c }); }
  }
  return out;
}
// o: { cls, ext (window cells beyond the cards), legal (clickable cells), target (pulse), badge(entry) }
function gridHTML(tab, o = {}) {
  const ext = o.ext ?? potentialCells(tab), at = new Map(tab.map((e) => [e.r + "," + e.c, e]));
  const all = [...tab, ...ext];
  const r0 = Math.min(...all.map((x) => x.r)), r1 = Math.max(...all.map((x) => x.r));
  const c0 = Math.min(...all.map((x) => x.c)), c1 = Math.max(...all.map((x) => x.c));
  const legal = new Set((o.legal ?? []).map((x) => x.r + "," + x.c));
  const pos = (r, c) => `grid-row:${r - r0 + 1};grid-column:${c - c0 + 1}`;
  const cells = tab.map((e) => `<div class="tcell" data-r="${e.r}" data-c="${e.c}" style="${pos(e.r, e.c)}">${e.faceDown ? Art.faceDownCard(e.card) : Art.card(e.card, { stored: isPurse(e.card) ? e.gold : undefined })}${o.badge ? o.badge(e) : ""}</div>`);
  for (const x of ext) {
    const k = x.r + "," + x.c;
    if (at.has(k)) continue;
    const can = legal.has(k);
    cells.push(`<div class="tcell empty${can ? " legal" : ""}${can && o.target ? " target" : ""}" data-r="${x.r}" data-c="${x.c}" style="${pos(x.r, x.c)}"${can ? ' role="button" tabindex="0" aria-label="Place the card here"' : ""}></div>`);
  }
  return `<div class="tgrid ${o.cls ?? ""}"><div class="tin" style="--cols:${c1 - c0 + 1};--rows:${r1 - r0 + 1}">${cells.join("")}</div></div>`;
}

const discHTML = (p) => LOCS.filter((l) => p.discounts[l] > 0).map((l) => `<span class="disc" title="${LOC_NAME[l]} cards cost ${p.discounts[l]} less">${Art.banner(l)}<b>&minus;${p.discounts[l]}</b></span>`).join("");
function scoreTip(p) {
  const s = p.score; if (!s) return "";
  const cards = s.cards.reduce((a, c) => a + c.pts, 0);
  return `Cards ${cards} + keys ${s.keys} = ${s.total}${s.stored ? `. Gold stored on purse cards: ${s.stored}` : ""}`;
}

// Opponents
function renderOpps() {
  const n = S.players.length, order = [];
  for (let k = 1; k < n; k++) order.push((S.you + k) % n);
  put($("#opps"), order.map((i, k) => {
    const p = S.players[i], turn = S.phase === "play" && S.turn === i;
    const side = n >= 3 ? (k === 0 ? "left" : k === n - 2 ? "right" : "") : "";
    return `<div class="opp${turn ? " turn" : ""}${p.online ? "" : " off"}" data-opp="${i}" data-p="${i}" style="--pc:${p.color}" role="button" tabindex="0" title="See ${esc(p.name)}'s castle">
      <div class="mini">${gridHTML(p.tableau, { cls: "g-opp" })}</div>
      <div class="oinfo">
        <div class="oname"><span class="dot"></span><b>${esc(p.name)}</b>${p.bot ? '<span class="tag bot">Bot</span>' : ""}<span class="live${p.online ? " on" : ""}" title="${p.online ? "Online" : "Offline"}"></span></div>
        <div class="ostats"><span class="stat gold" title="Gold">${Art.coin()}<b>${p.gold}</b></span><span class="stat keys" title="Keys">${Art.key()}<b>${p.keys}</b></span>${discHTML(p)}</div>
        <div class="oscore" title="${esc(scoreTip(p))}"><b>${p.score?.total ?? 0}</b><small>pts</small></div>
        ${turn ? '<div class="flag go">Playing</div>' : side ? `<div class="flag">${side} neighbour</div>` : ""}
      </div></div>`;
  }).join(""));
}

// Market
function renderRows() {
  put($("#rows"), LOCS.map((loc) => {
    const closed = S.closed[loc], prices = S.prices?.[loc] ?? [], d = S.discards[loc];
    const slots = [0, 1, 2].map((i) => {
      const c = S.display[loc][i];
      return c ? `<div class="slot" data-slot="${i}" data-loc="${loc}">${Art.card(c, { price: prices[i] })}</div>` : '<div class="slot empty"></div>';
    }).join("");
    return `<div class="mrow ${loc}${closed ? " closed" : ""}" data-loc="${loc}">
      <span class="rtag">${LOC_NAME[loc]}</span>
      <div class="pile deck${S.decks[loc] ? "" : " void"}" data-loc="${loc}" title="${LOC_NAME[loc]} deck">${S.decks[loc] ? Art.back(loc, `<span class="pcount">${S.decks[loc]}</span>`) : ""}</div>
      <div class="pile disc${d.top ? "" : " void"}" data-loc="${loc}" title="${LOC_NAME[loc]} discard pile">${d.top ? Art.card(d.top) + `<span class="pcount">${d.n}</span>` : ""}</div>
      <div class="slots">${slots}</div>
      ${closed ? '<div class="stamp">CLOSED</div>' : ""}
    </div>`;
  }).join(""));
  syncRows();
}
// Classes that change without the cards changing, so a card lifting animates instead of being rebuilt.
function syncRows() {
  const canAct = myTurn();
  for (const row of $$(".mrow")) {
    const loc = row.dataset.loc, discarding = pick?.step === "discard" && pick.discardLoc === loc;
    const active = loc === S.messenger && !(pick?.step === "discard");
    row.classList.toggle("active", active || discarding); row.classList.toggle("dim", !active && !discarding);
    row.classList.toggle("pickdiscard", discarding);
    for (const slot of $$(".slot[data-slot]", row)) {
      const n = Number(slot.dataset.slot), mine = pick?.loc === loc && pick?.slot === n;
      const can = (active && canAct) || (discarding && !mine);
      slot.classList.toggle("can", can);
      slot.classList.toggle("dpick", discarding && !mine);
      slot.classList.toggle("sel", mine);
      if (can) { slot.setAttribute("role", "button"); slot.tabIndex = 0; } else { slot.removeAttribute("role"); slot.removeAttribute("tabindex"); }
    }
  }
}
function syncPawn(instant) {
  const loc = S.messenger, row = $(`.mrow.${loc}`), p = $("#pawn");
  if (!row) return;
  pawnLoc = loc;
  const y = row.offsetTop + (row.offsetHeight - p.offsetHeight) / 2;
  p.classList.toggle("jump", !!instant);
  p.style.transform = `translateY(${y}px)`;
  if (instant) { void p.offsetWidth; p.classList.remove("jump"); }
}
function slidePawn(loc) {
  const row = $(`.mrow.${loc}`), p = $("#pawn");
  if (!row) return;
  pawnLoc = loc;
  p.style.transform = `translateY(${row.offsetTop + (row.offsetHeight - p.offsetHeight) / 2}px)`;
}

// Key actions
function renderKeys() {
  const el = $("#keys");
  if (S.phase !== "play") return put(el, "");
  const m = me(), turn = myTurn(), loc = S.messenger;
  let why = "";
  if (!turn) why = "Wait for your turn.";
  else if (S.keyUsed) why = "You already used a key this turn.";
  else if (m.keys < 1) why = "You have no keys.";
  const canMove = !why && !S.closed[other(loc)];
  const moveWhy = why || (S.closed[other(loc)] ? `The ${LOC_NAME[other(loc)]} is closed.` : "");
  put(el, `
    <button class="btn key" data-act="move" ${canMove ? "" : "disabled"} title="${esc(canMove ? `Move the messenger to the ${LOC_NAME[other(loc)]}` : moveWhy)}">${Art.move(other(loc))}<span>Move messenger<small>${Art.key()} 1 key${canMove ? "" : moveWhy ? ` &middot; ${esc(moveWhy)}` : ""}</small></span></button>
    <button class="btn key" data-act="refresh" ${why ? "disabled" : ""} title="${esc(why || "Discard these 3 cards and draw 3 new ones")}"><svg viewBox="0 0 24 24" class="ic" fill="none" stroke="#14121c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/></svg><span>Refresh these 3 cards<small>${Art.key()} 1 key${why ? ` &middot; ${esc(why)}` : ""}</small></span></button>`);
}

// Inspector: the card you are buying, or a short guide
function neighbours() {
  const n = S.players.length, me_ = S.you;
  return [{ i: (me_ + 1) % n, side: "Left" }, { i: (me_ + n - 1) % n, side: "Right" }];
}
const chosen = (c) => (pick.alt ? c.alt : c.ability);
const needsNeighbour = (c) => chosen(c).some((e) => e.k === "per" && e.from === "neighbor") && S.players.length >= 3;
// The row to discard from, when it still has a card to pick (the bought card has already left its row).
function discardLoc(c) {
  const ef = chosen(c).find((e) => e.k === "discard");
  if (!ef) return null;
  const left = S.display[ef.loc].length - (ef.loc === pick.loc ? 1 : 0);
  return left > 0 ? ef.loc : null;
}
const STEPS = ["choice", "alt", "neighbor", "discard", "cell"];
function needed(step, c) {
  if (pick.faceDown) return step === "choice" || step === "cell";
  return { choice: () => true, alt: () => !!c.alt, neighbor: () => needsNeighbour(c), discard: () => !!discardLoc(c), cell: () => true }[step]();
}
function renderDetail() {
  const el = $("#detail");
  $("#inspector").classList.toggle("picking", !!pick && S.phase === "play");
  if (!pick || S.phase !== "play") {
    const loc = S.messenger;
    let guide;
    if (S.phase === "over") guide = "<p>The game is over. Open <b>Results</b> to see the final scores.</p>";
    else if (myTurn()) guide = `<p><b>Your turn.</b> The messenger is at the <b>${LOC_NAME[loc]}</b>. Click one of its cards to buy it${me().keys && !S.keyUsed ? ", or spend a key first to move the messenger or refresh the cards." : "."}</p>`;
    else guide = `<p><b>${pname(S.turn)}</b> is choosing a card at the <b>${LOC_NAME[loc]}</b>.</p>`;
    const prog = S.players.map((p) => `<div class="prog" style="--pc:${p.color}"><span><i class="dot"></i>${esc(p.name)}</span><span class="pips">${Array.from({ length: 9 }, (_, k) => `<i${k < p.tableau.length ? " class='on'" : ""}></i>`).join("")}</span></div>`).join("");
    return put(el, `<h3>The court</h3>${guide}<h4>Cards in each castle</h4>${prog}`);
  }
  const c = S.display[pick.loc][pick.slot], price = S.prices[pick.loc][pick.slot], gold = me().gold;
  let body;
  if (pick.step === "choice") {
    const can = gold >= price;
    body = `<button class="btn primary" data-act="buy" ${can ? "" : "disabled"}>Buy for ${price} gold${can ? "" : `<small>You need ${price - gold} more gold</small>`}</button>
      <button class="btn" data-act="facedown">Take face down<small>+6 gold, +2 keys. It scores nothing.</small></button>`;
  } else if (pick.step === "alt") {
    body = `<p class="ask">Choose one</p><div class="opts">${[c.ability, c.alt].map((list, i) => `<button class="btn opt" data-alt="${i}">${Art.effectsHTML(list)}</button>`).join('<span class="or">or</span>')}</div>`;
  } else if (pick.step === "neighbor") {
    body = `<p class="ask">Count which neighbour?</p><div class="two">${neighbours().map((x) => `<button class="btn" data-nb="${x.i}">${x.side}<small>${pname(x.i)}</small></button>`).join("")}</div>`;
  } else if (pick.step === "discard") {
    body = `<p class="ask pulse">Pick a card to discard from the ${LOC_NAME[pick.discardLoc]} row. You gain its cost in gold.</p>`;
  } else {
    body = `<p class="ask pulse">Click a glowing cell in your castle to place ${pick.faceDown ? "it face down" : esc(c.name)}.</p>`;
  }
  put(el, `<h3>${esc(c.name)}</h3>
    <div class="dcard">${Art.card(c, { price })}</div>
    <p><b>Ability.</b> ${esc(Art.abilityText(c))}</p>
    <p><b>Scores.</b> ${esc(Art.scoreText(c.score))}</p>
    <p class="price">Price ${Art.coin()}<b>${price}</b>${price < c.cost ? ` <s>${c.cost}</s>` : ""}</p>
    ${body}
    <button class="btn ghost" data-act="cancel">${pick.step === "choice" ? "Cancel" : "Back"}</button>`);
}

// Activity log
function logItems() {
  const out = [];
  for (const e of S.events) {
    if (["refill"].includes(e.t)) continue;
    const prev = out.at(-1);
    if (e.t === "gain" && prev?.t === "gain" && prev.reason === e.reason && prev.gold === e.gold && prev.keys === e.keys) { prev.who.push(e.player); continue; }
    if (e.t === "purse" && prev?.t === "purse" && prev.player === e.player) { prev.gold += e.gold; prev.cards.push(e.card); continue; }
    out.push(e.t === "gain" ? { ...e, who: [e.player] } : e.t === "purse" ? { ...e, cards: [e.card] } : e);
  }
  return out.slice(-6);
}
function logLine(e) {
  const p = (i) => `<b>${pname(i)}</b>`;
  switch (e.t) {
    case "start": return `The game begins. ${p(e.first)} goes first.`;
    case "key": return `${p(e.player)} spent a key to ${e.mode === "move" ? "move the messenger" : "refresh the cards"}.`;
    case "buy": { const n = cname(e.card); return e.faceDown ? `${p(e.player)} took ${n ? `<b>${esc(n)}</b>` : "a card"} face down.` : `${p(e.player)} bought <b>${esc(n ?? "a card")}</b> for ${e.paid} gold.`; }
    case "gain": {
      const what = [e.gold ? `${e.gold} gold` : "", e.keys ? `${e.keys} key${e.keys > 1 ? "s" : ""}` : ""].filter(Boolean).join(" and ");
      const who = e.who.length === S.players.length && e.who.length > 1 ? "Everyone" : e.who.map(p).join(", ");
      return `${who} gained ${what}.`;
    }
    case "purse": return e.cards.length === 1 ? `${p(e.player)} stored ${e.gold} gold on <b>${esc(cname(e.cards[0]) ?? "a purse")}</b>.` : `${p(e.player)} stored ${e.gold} gold on ${e.cards.length} purses.`;
    case "discard": return `${p(e.player)} discarded <b>${esc(cname(e.card) ?? "a card")}</b> from the ${LOC_NAME[e.loc]} row.`;
    case "messenger": return `The messenger goes to the ${LOC_NAME[e.to]}.`;
    case "close": return `The ${LOC_NAME[e.loc]} is closed.`;
    case "end": return "Game over.";
  }
  return "";
}
function renderLog() {
  const items = logItems().reverse();
  put($("#log"), `<h4>Activity</h4><ul>${items.map((e) => `<li>${logLine(e)}</li>`).join("")}</ul>`);
}

// Your HUD and castle
function renderHud() {
  const p = me();
  put($("#hud"), `<div class="hudname" style="--pc:${p.color}"><span class="dot"></span><b>${esc(p.name)}</b><small>you</small></div>
    <div class="hudstats"><span class="stat gold" title="Gold">${Art.coin()}<b>${p.gold}</b></span><span class="stat keys" title="Keys">${Art.key()}<b>${p.keys}</b></span>${discHTML(p)}</div>
    <div class="hudscore" title="${esc(scoreTip(p))}"><b>${p.score?.total ?? 0}</b><small>points</small></div>`);
  $("#mine").classList.toggle("turn", myTurn());
}
function renderGrid() {
  put($("#grid"), gridHTML(me().tableau, { cls: "g-mine", legal: S.legal, target: pick?.step === "cell" }));
}

// Chat
function renderChat() {
  const box = $("#chat"); box.hidden = !chatOpen || S.phase === "lobby";
  const log = $("#chatLog"), atEnd = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
  put(log, (S.chat ?? []).map((m) => `<p><b style="color:${S.players[m.p]?.color ?? "inherit"}">${pname(m.p)}</b> ${esc(m.text)}</p>`).join("") || '<p class="empty">No messages yet.</p>');
  if (chatOpen) { if (atEnd) log.scrollTop = log.scrollHeight; chatSeen = Math.max(chatSeen, S.chat?.at(-1)?.id ?? 0); }
}
let chatLen = 0;
function chatSound() {
  const len = S?.chat?.at(-1)?.id ?? 0;
  if (!first && len > chatLen && S.chat.at(-1).p !== S.you) sfx("chat");
  chatLen = len;
}

// ---------- fitting the table to one screen ----------
// Card sizes come from the room left in #stage. Height extras (padding, labels, buttons) are measured,
// so each pass solves for the card width that makes the region just fit, then the widths are scaled to fit across.
function fit() {
  if ($("#game").hidden) return;
  const root = document.documentElement.style, W = innerWidth, H = innerHeight, mobile = W <= 700;
  root.setProperty("--ow", (mobile ? 26 : H < 800 ? 38 : 46) + "px");
  if (mobile) {
    root.setProperty("--mw", clamp(54, 110, (W - 20 - 16 - 36 - 36) / 4.4) + "px");
    root.setProperty("--tw", clamp(60, 110, (W - 44 - 20) / 3) + "px");
    root.setProperty("--bw", clamp(60, 110, (W - 60) / 3.3) + "px");
    return syncPawn(true);
  }
  const st = $("#stage"), cs = getComputedStyle(st), gap = parseFloat(cs.columnGap) || 0;
  const availH = st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const availW = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  let mw = 120, tw = 80;
  const set = () => { root.setProperty("--mw", mw + "px"); root.setProperty("--tw", tw + "px"); };
  for (let pass = 0; pass < 4; pass++) {
    set();
    const m = $("#market").offsetHeight, o = $("#mine").offsetHeight;
    mw = clamp(56, 175, (availH - (m - 2.8 * mw)) / 2.8);
    tw = clamp(50, 122, (availH - (o - 4.2 * tw)) / 4.2);
    set();
    const widths = $("#market").offsetWidth + $("#mine").offsetWidth + $("#inspector").offsetWidth + 2 * gap;
    if (widths > availW) {
      const grow = 4.44 * mw + 3 * tw, fixed = widths - grow, s = (availW - fixed) / grow;
      if (s < 1) { mw *= s; tw *= s; }
    }
  }
  set();
  root.setProperty("--bw", clamp(60, 120, (H - 260) / 4.2) + "px");
  syncPawn(true);
}
new ResizeObserver(() => requestAnimationFrame(fit)).observe($("#stage"));
addEventListener("resize", () => requestAnimationFrame(fit));

// ---------- event animations ----------
// The DOM already shows the final state. Each event schedules decorations on a shared clock `t`: cards
// are FLIP-animated from where they used to be, targets are held invisible until a card lands on them,
// and bubbles rise from the HUD or panel of whoever gained something.
const fxLayer = () => $("#fx");
const later = (ms, fn) => setTimeout(fn, ms);
const was = (snap, id) => snap?.cards.get(String(id));
function snapshot() {
  const cards = new Map();
  for (const el of $$("#rows .slot .cc-card")) cards.set(el.dataset.id, { rect: el.getBoundingClientRect(), html: el.outerHTML });
  return { cards };
}
function holdHidden(el, ms) { if (el && ms > 0) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms }); }
function fly(html, from, to, delay, dur = 450, spin = -3) {
  const el = document.createElement("div");
  el.className = "fly"; el.innerHTML = html;
  Object.assign(el.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px" });
  fxLayer().append(el);
  const s = to.width / from.width, dx = to.left - from.left, dy = to.top - from.top;
  const a = el.animate([
    { transform: "none" },
    { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 28}px) scale(${((1 + s) / 2) * 1.08}) rotate(${spin}deg)`, offset: 0.55 },
    { transform: `translate(${dx}px,${dy}px) scale(${s})` },
  ], { duration: dur, delay, easing: "cubic-bezier(.25,.8,.3,1)", fill: "both" });
  a.finished.then(() => el.remove(), () => el.remove());
}
function cellEl(p, r, c) {
  const sel = `.tcell[data-r="${r}"][data-c="${c}"]`;
  return p === S.you ? $(`#grid ${sel}`) : $(`.opp[data-p="${p}"] ${sel}`);
}
const statEl = (p, res) => (p === S.you ? $(`#hud .stat.${res}`) : $(`.opp[data-p="${p}"] .stat.${res}`)) ?? $("#bar");
function bubble(p, html, res, delay) {
  if (reduced()) return;
  const anchor = statEl(p, res); if (!anchor) return;
  const r = anchor.getBoundingClientRect(), b = document.createElement("div");
  b.className = `bubble ${res}`; b.innerHTML = html;
  b.style.left = r.left + r.width / 2 + "px"; b.style.top = r.top + "px";
  fxLayer().append(b);
  b.animate([
    { transform: "translate(-50%,6px) scale(.5)", opacity: 0 },
    { transform: "translate(-50%,-14px) scale(1.2)", opacity: 1, offset: 0.2 },
    { transform: "translate(-50%,-48px) scale(1)", opacity: 1, offset: 0.7 },
    { transform: "translate(-50%,-70px) scale(1)", opacity: 0 },
  ], { duration: 1300, delay, fill: "both", easing: "ease-out" }).finished.then(() => b.remove(), () => b.remove());
}
function pop(el, delay) { if (el && !reduced()) el.animate([{ transform: "scale(1)" }, { transform: "scale(1.45) rotate(-8deg)" }, { transform: "scale(1)" }], { duration: 420, delay, easing: "ease-out" }); }

function play(evs, snap, prev) {
  if (!evs.length) return syncPawn(true);
  const rm = reduced();
  let t = 0, gains = false, loc = prev?.messenger ?? S.messenger;
  const settle = () => { if (gains) { t += 380; gains = false; } };
  for (const e of evs) {
    if (e.t !== "gain") settle();
    switch (e.t) {
      case "start": sfx("deal"); break;
      case "key": {
        sfx("key", t); bubble(e.player, `&minus;1 ${Art.key()}`, "keys", t); pop(statEl(e.player, "keys"), t);
        if (e.mode === "refresh" && !rm) {
          const target = $(`.pile.disc[data-loc="${loc}"]`)?.getBoundingClientRect(), old = prev?.display[loc] ?? [];
          old.forEach((c, i) => { const s = was(snap, c.id); if (s && target) fly(s.html, s.rect, target.width ? target : s.rect, t + i * 80, 380, 6 - i * 5); });
          holdHidden($(`.pile.disc[data-loc="${loc}"] .cc-card`), t + 2 * 80 + 380);
          sfx("sweep", t + 60);
          t += 260 + 160;
        } else t += 180;
        break;
      }
      case "buy": t = buyFx(e, snap, prev, loc, t); break;
      case "gain": gainFx(e, t); gains = true; break;
      case "purse": t = purseFx(e, t); break;
      case "discard": t = discardFx(e, snap, t); break;
      case "messenger": { const to = e.to, at = t; later(at, () => slidePawn(to)); sfx("messenger", at); loc = to; t += 120; break; }
      case "refill": dealFx(e, t); t += rm ? 0 : 200; break;
      case "close": closeFx(e.loc, t); sfx("close", t); break;
      case "end": endFx(t); break;
    }
  }
  settle();
  later(t + 900, () => S && syncPawn(false));
}
function buyFx(e, snap, prev, loc, t) {
  const src = was(snap, e.card), tgt = cellEl(e.player, e.r, e.c), rm = reduced();
  sfx("buy", t + (rm ? 0 : 380));
  if (e.paid) bubble(e.player, `&minus;${e.paid} ${Art.coin()}`, "gold", t + 150);
  if (rm || !src || !tgt) return t + 200;
  const to = tgt.getBoundingClientRect();
  fly(src.html, src.rect, to, t, 480, -4);
  holdHidden(tgt, t + 480);
  // Cards that were beside the bought one slide over to close the gap once it has left.
  for (const c of prev?.display[loc] ?? []) {
    if (c.id === e.card) continue;
    const s = was(snap, c.id), el = $(`#rows .mrow[data-loc="${loc}"] .cc-card[data-id="${c.id}"]`);
    if (!s || !el) continue;
    const n = el.getBoundingClientRect(), dx = s.rect.left - n.left, dy = s.rect.top - n.top;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 300, delay: t + 260, easing: "ease-out", fill: "backwards" });
  }
  return t + 460;
}
function gainFx(e, t) {
  if (e.gold) { bubble(e.player, `+${e.gold} ${Art.coin()}`, "gold", t); pop(statEl(e.player, "gold"), t + 200); sfx("coin", t); }
  if (e.keys) { bubble(e.player, `+${e.keys} ${Art.key()}`, "keys", t + (e.gold ? 160 : 0)); pop(statEl(e.player, "keys"), t + 200); sfx("key", t + (e.gold ? 160 : 0)); }
}
// Gold from the supply drops onto a purse card, from the owner's gold counter.
function purseFx(e, t) {
  const card = (e.player === S.you ? $("#grid") : $(`.opp[data-p="${e.player}"]`))?.querySelector(`.cc-card[data-id="${e.card}"]`);
  sfx("coin", t);
  if (!card || reduced()) return t;
  const to = card.getBoundingClientRect(), from = (statEl(e.player, "gold") ?? card).getBoundingClientRect();
  const el = document.createElement("div");
  el.className = "bubble gold coinfly"; el.innerHTML = `+${e.gold} ${Art.coin()}`;
  el.style.left = from.left + from.width / 2 + "px"; el.style.top = from.top + "px";
  fxLayer().append(el);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height * 0.35 - from.top;
  el.animate([
    { transform: "translate(-50%,0) scale(.6)", opacity: 0 },
    { transform: `translate(calc(-50% + ${dx * 0.4}px),${dy * 0.4 - 46}px) scale(1.2)`, opacity: 1, offset: 0.35 },
    { transform: `translate(calc(-50% + ${dx}px),${dy}px) scale(.9)`, opacity: 1, offset: 0.85 },
    { transform: `translate(calc(-50% + ${dx}px),${dy}px) scale(.5)`, opacity: 0 },
  ], { duration: 900, delay: t, fill: "both", easing: "ease-in-out" }).finished.then(() => el.remove(), () => el.remove());
  const badge = card.querySelector(".cc-stored");
  pop(badge, t + 700); holdHidden(badge, t + 600);
  return t + 220;
}
// The discarded card sweeps to its row's discard pile; the gold it pays arrives as the gain event that follows.
function discardFx(e, snap, t) {
  const src = was(snap, e.card), pile = $(`.pile.disc[data-loc="${e.loc}"]`);
  sfx("sweep", t);
  if (reduced() || !src || !pile) return t + 120;
  const target = pile.getBoundingClientRect();
  fly(src.html, src.rect, target.width ? target : src.rect, t, 420, 8);
  holdHidden(pile.querySelector(".cc-card"), t + 420);
  return t + 460;
}
function dealFx(e, t) {
  sfx("deal", t);
  if (reduced()) return;
  const row = $(`#rows .mrow[data-loc="${e.loc}"]`); if (!row) return;
  e.cards.forEach((id, i) => {
    const slot = $(`.cc-card[data-id="${id}"]`, row)?.closest(".slot"); if (!slot) return;
    slot.animate([
      { transform: "translateY(-34px) rotateY(90deg) scale(.8)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ], { duration: 460, delay: t + i * 110, easing: "cubic-bezier(.2,.9,.3,1.15)", fill: "backwards" });
  });
}
function closeFx(loc, t) {
  const el = $(`#rows .mrow[data-loc="${loc}"] .stamp`);
  if (el && !reduced()) el.animate([{ transform: "translate(-50%,-50%) rotate(-12deg) scale(3)", opacity: 0 }, { transform: "translate(-50%,-50%) rotate(-12deg) scale(1)", opacity: 1 }], { duration: 380, delay: t + 200, easing: "cubic-bezier(.3,1.4,.5,1)", fill: "backwards" });
}
function endFx(t) {
  later(t + 650, () => { if (S?.phase !== "over") return; sfx("end"); openResults(); });
}

// ---------- confetti (celebrate() from the confetti-celebrate skill, without its sound clip) ----------
function celebrate({ seed = 0, ribbons = true, colors = ["#ffde3a", "#e2402f", "#3d8ff0", "#33a845", "#9150d8"] } = {}) {
  if (reduced()) return;
  const width = innerWidth, height = innerHeight, layer = document.createElement("div");
  layer.className = "celebrate-layer"; layer.setAttribute("aria-hidden", "true"); document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement("i"), leavesEarly = i % 4 === 0, direction = i % 8 === 0 ? -1 : 1;
    const origin = leavesEarly ? width * (direction < 0 ? 0.1 : 0.9) : Math.random() * width;
    const drift = leavesEarly ? direction * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => {
      const p = f / 20;
      return { transform: `translate(${origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase)}px,${height * (leavesEarly ? 0.77 : 1.07) * p}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 };
    });
    flake.animate(frames, { duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: "both" }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement("canvas"), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext("2d");
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = "round"; ink.lineJoin = "round"; layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => {
        const left = (i + seed) % 2 === 0;
        return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45), vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] };
      });
      const start = performance.now();
      let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000;
        if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05);
        previous = now;
        ink.clearRect(0, 0, width, height); ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026;
          if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt;
          r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt;
          r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - 0.36) r.points.pop();
          ink.strokeStyle = colors[i % colors.length]; ink.lineWidth = r.thickness; ink.beginPath();
          r.points.forEach((pt, j) => {
            const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13);
            if (j === 0) ink.moveTo(pt.x, pt.y); else ink.lineTo(pt.x + curl, pt.y + curl * 0.4);
          });
          ink.stroke();
        });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}

// ---------- modals ----------
const CROWN = '<svg viewBox="0 0 32 24" class="crown" aria-label="Winner"><path d="M3 20L1 5l8 7 7-10 7 10 8-7-2 15z" fill="#ffde3a" stroke="#14121c" stroke-width="2.4" stroke-linejoin="round"/><circle cx="16" cy="16" r="2" fill="#e2402f"/></svg>';
function openModal(m) { modal = m; renderModal(); }
function closeModal(byUser = true) { if (!modal) return; if (byUser && modal.kind === "results") resultsDismissed = true; modal = null; renderModal(); }
function openResults(instant) {
  if (!S?.results || resultsDismissed && !instant) return;
  openModal({ kind: "results" });
  if (!celebrated && !instant) { celebrated = true; celebrate({ ribbons: S.winners.includes(S.you) }); }
}
function renderModal() {
  const box = $("#modal"), card = $("#modalCard");
  if (!modal || !S || S.phase === "lobby") { box.hidden = true; card.__html = ""; return; }
  box.hidden = false; card.className = "panel modal-card m-" + modal.kind;
  put(card, modal.kind === "opp" ? oppModalHTML() : resultsHTML());
}
function oppModalHTML() {
  const p = S.players[modal.p];
  return `<button class="x" data-act="closeModal" aria-label="Close">&times;</button>
    <h2 style="--pc:${p.color}"><span class="dot"></span>${esc(p.name)}'s castle</h2>
    <div class="ostats big"><span class="stat" title="Gold">${Art.coin()}<b>${p.gold}</b></span><span class="stat" title="Keys">${Art.key()}<b>${p.keys}</b></span>${discHTML(p)}<span class="oscore"><b>${p.score?.total ?? 0}</b><small>pts</small></span></div>
    ${gridHTML(p.tableau, { cls: "g-big" })}
    <p class="hint">${p.tableau.length} of 9 cards. ${p.tableau.some((e) => e.faceDown) && S.phase !== "over" ? "Face-down cards stay hidden until the game ends." : ""}</p>`;
}
function resultsHTML() {
  const rs = S.results, win = new Set(S.winners);
  const order = rs.map((_, i) => i).sort((a, b) => rs[b].total - rs[a].total || rs[b].gold - rs[a].gold);
  const top = rs[order[0]].total, tied = rs.filter((r) => r.total === top).length > 1;
  const title = win.size > 1 ? `${[...win].map(pname).join(" and ")} share the win!` : `${pname([...win][0])} wins!`;
  const cols = order.map((i, rank) => {
    const r = rs[i], p = S.players[i], pts = new Map(r.cards.map((c) => [c.id, c]));
    const badge = (e) => {
      const c = e.faceDown ? null : pts.get(e.card.id); if (!c) return e.faceDown ? '<span class="ptsbadge zero">0</span>' : "";
      return `<span class="ptsbadge">${c.pts}</span>`;
    };
    const cards = r.cards.reduce((a, c) => a + c.pts, 0);
    return `<div class="rcol${win.has(i) ? " win" : ""}" style="--pc:${p.color}">
      <div class="rhead">${win.has(i) ? CROWN : `<span class="rank">${rank + 1}</span>`}<b>${esc(p.name)}</b></div>
      ${gridHTML(p.tableau, { cls: "g-res", ext: [], badge })}
      <div class="rsum">
        <div><span>Cards</span><b>${cards}</b></div>
        <div><span>${Art.key()} Keys</span><b>${r.keys}</b></div>
        <div class="rtotal"><span>Total</span><b>${r.total}</b></div>
        <div class="rgold"><span>${Art.coin()} Gold left over</span><b>${r.gold}</b>${r.stored ? `<small>${r.stored} more gold stored on purse cards</small>` : ""}</div>
      </div></div>`;
  }).join("");
  const foot = S.isHost
    ? '<button class="btn primary" data-act="rematch">Rematch</button>'
    : '<span class="waiting">Waiting for the host to start a rematch…</span>';
  return `<button class="x" data-act="closeModal" aria-label="Close and look at the table">&times;</button>
    <h2 class="big">Game over</h2><p class="winline">${title}</p>
    <div class="rcols n${rs.length}">${cols}</div>
    ${tied ? '<p class="hint">Tied on points: the most gold left over (not stored on purse cards) wins, and players still tied share the win.</p>' : ""}
    <div class="mfoot">${foot}<button class="btn" data-act="closeModal">Look at the table</button></div>`;
}
function sizeResults() {
  const n = S?.results?.length ?? 2, W = innerWidth, H = innerHeight;
  const byWidth = ((W - 80 - (n - 1) * 14) / n - 34) / 3, byHeight = (H - 350) / 4.2;
  document.documentElement.style.setProperty("--rw", (W <= 700 ? clamp(44, 80, (W - 90) / 3.4) : clamp(38, 96, Math.min(byWidth, byHeight))) + "px");
}
addEventListener("resize", sizeResults);

// ---------- actions ----------
function toast(msg, kind = "") {
  const t = document.createElement("div"); t.className = "toast " + kind; t.innerHTML = msg; $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), 3600); setTimeout(() => t.remove(), 4100);
}
function selectSlot(slotEl) {
  if (!myTurn()) return;
  const slot = Number(slotEl.dataset.slot);
  if (pick?.step === "discard") {
    if (slotEl.dataset.loc !== pick.discardLoc || (pick.loc === pick.discardLoc && slot === pick.slot)) return;
    pick.discard = pick.loc === pick.discardLoc && slot > pick.slot ? slot - 1 : slot;
    return advance();
  }
  if (slotEl.dataset.loc !== S.messenger) return;
  const c = S.display[S.messenger][slot];
  if (!c) return;
  if (pick?.slot === slot) return cancelPick();
  pick = { loc: S.messenger, slot, id: c.id, step: "choice", faceDown: null, alt: null, neighbor: null, discard: null, discardLoc: null };
  sfx("tick"); refreshPick();
}
function refreshPick() { syncRows(); renderDetail(); renderGrid(); }
function cancelPick() { if (!pick) return; pick = null; refreshPick(); }
// Move to the next step this card still needs, after the current one has been answered.
function advance() {
  const c = S.display[pick.loc][pick.slot];
  for (const step of STEPS.slice(STEPS.indexOf(pick.step) + 1)) {
    if (!needed(step, c)) continue;
    if (step === "discard") pick.discardLoc = discardLoc(c);
    if (step === "cell" && S.legal.length === 1) return submit(S.legal[0]);
    pick.step = step; refreshPick();
    if (step === "cell" && innerWidth <= 700) $("#mine").scrollIntoView({ block: "nearest", behavior: "smooth" });
    return;
  }
}
function backStep() {
  if (!pick) return;
  if (pick.step === "choice") return cancelPick();
  const c = S.display[pick.loc][pick.slot];
  let i = STEPS.indexOf(pick.step) - 1;
  while (i > 0 && !needed(STEPS[i], c)) i--;
  const to = STEPS[i];
  if (to === "choice") Object.assign(pick, { faceDown: null, alt: null, neighbor: null, discard: null });
  if (to === "alt") Object.assign(pick, { alt: null, neighbor: null, discard: null });
  if (to === "neighbor") Object.assign(pick, { neighbor: null, discard: null });
  if (to === "discard") pick.discard = null;
  pick.step = to; refreshPick();
}
function choose(faceDown) { pick.faceDown = faceDown; advance(); }
function submit(cell) {
  const a = { type: "buy", slot: pick.slot, faceDown: !!pick.faceDown, r: cell.r, c: cell.c };
  if (pick.alt) a.alt = true;
  if (pick.neighbor != null) a.neighbor = pick.neighbor;
  if (pick.discard != null) a.discard = pick.discard;
  pick = null; refreshPick();
  send(a);
}
function useKey(mode) { cancelPick(); send({ type: "key", mode }); }

document.addEventListener("click", (e) => {
  const t = e.target;
  if (t.closest("#modal")) {
    if (t === $("#modal")) return closeModal();
  }
  const b = t.closest("[data-act]");
  if (b && !b.disabled) {
    switch (b.dataset.act) {
      case "buy": return choose(false);
      case "facedown": return choose(true);
      case "cancel": return backStep();
      case "move": return useKey("move");
      case "refresh": return useKey("refresh");
      case "nudge": return send({ type: "nudge" });
      case "chat": chatOpen = !chatOpen; if (chatOpen) { chatSeen = S.chat?.at(-1)?.id ?? 0; setTimeout(() => $("#chatInput").focus(), 0); } renderChat(); return renderBar();
      case "sound": toggleSound(); return renderBar();
      case "results": resultsDismissed = false; return openResults(true);
      case "closeModal": return closeModal();
      case "rematch": return send({ type: "rematch" });
      case "addBot": return send({ type: "addBot", level: b.dataset.level });
      case "removeBot": return send({ type: "removeBot", seat: Number(b.dataset.seat) });
    }
  }
  if (!S || S.phase === "lobby") return;
  const nb = t.closest("[data-nb]");
  if (nb && pick) { pick.neighbor = Number(nb.dataset.nb); return advance(); }
  const alt = t.closest("[data-alt]");
  if (alt && pick) { pick.alt = alt.dataset.alt === "1"; return advance(); }
  const slot = t.closest(".slot[data-slot]");
  if (slot) return selectSlot(slot);
  const cell = t.closest(".tcell.legal");
  if (cell) { if (pick?.step === "cell") submit({ r: Number(cell.dataset.r), c: Number(cell.dataset.c) }); return; }
  const opp = t.closest("[data-opp]");
  if (opp) return openModal({ kind: "opp", p: Number(opp.dataset.opp) });
  if (pick && !t.closest("#inspector") && !t.closest("#keys") && pick.step !== "discard") cancelPick();
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"]')) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape") { if (modal) closeModal(); else if (chatOpen) { chatOpen = false; renderChat(); renderBar(); } else backStep(); }
});
$("#startBtn").onclick = () => send({ type: "start" });
$("#copyBtn").onclick = async () => {
  const btn = $("#copyBtn");
  try { await navigator.clipboard.writeText($("#shareLink").value); btn.textContent = "Copied!"; } catch { $("#shareLink").select(); }
  setTimeout(() => { btn.textContent = "Copy invite link"; }, 1500);
};
$("#shareLink").onfocus = (e) => e.target.select();
$("#chatForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("#chatInput"), text = input.value.trim();
  if (text) send({ type: "chat", text });
  input.value = "";
});

boot();
