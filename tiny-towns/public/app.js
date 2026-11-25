// Tiny Towns client: seat and connection, landing and lobby, and the Glade Lanterns table driven by the server's view.
import { CARDS } from "./cards.js";
import { createGlade } from "./glade.js";

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const RES_LABEL = { wood: "Timber", wheat: "Gold Grain", brick: "Ember Clay", glass: "Dew Glass", stone: "Moon Stone" };
const RESOURCES = Object.keys(RES_LABEL);
const NAMES = {
  cottage: "Acorn Cottage", farm: "Barley Barn", granary: "Seed Silo", greenhouse: "Glasshouse Garden", orchard: "Berry Orchard",
  fountain: "Dewdrop Fountain", millstone: "Moss Millstone", shed: "Tool Shed", well: "Wishing Well",
  abbey: "Quiet Abbey", chapel: "Bellflower Chapel", cloister: "Fern Cloister", temple: "Hollow Temple",
  almshouse: "Kindly Almshouse", feast_hall: "Harvest Hall", inn: "Wayfarer Inn", tavern: "Thistle Tavern",
  bakery: "Crumb Bakery", market: "Burrow Market", tailor: "Thimble Tailor", theater: "Lantern Theater",
  bank: "Acorn Bank", factory: "Gear Mill", trading_post: "Crossroads Post", warehouse: "Stockpile",
  root_cellar: "Root Cellar", tithe_barn: "Tithe Barn", architects_guild: "Beaver Guildhall", cathedral_of_caterina: "Great Hollow",
  statue: "Mossy Statue", mine: "Glimmer Mine", parsonage: "Vicar's Burrow", cathedral: "Starglass Cathedral", schoolhouse: "Sapling School",
  gamblers_den: "Gamblers' Den", teahouse: "Dewleaf Teahouse", jeweler: "Glitter Jeweler", museum: "Curio Museum", oddity_shop: "Oddity Nook",
};
const TASK_TITLE = {
  guild: "Beaver Guildhall", grove: "Grove University", opaleyePick: "Opaleye's Watch", opaleyePlace: "Opaleye's Watch", petal: "The Petal Promenade",
  masonsSpend: "Masons' Guild", masons: "Masons' Guild", prism: "The Prism Forge", cathedral: "Starglass Cathedral", treasury: "The Treasury at Okaver", semaphore: "Southern Semaphore",
};
const bName = (id) => NAMES[id] ?? CARDS[id]?.name ?? id;
const resName = (r) => RES_LABEL[r] ?? r;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uniq = (list) => [...new Set(list)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let S = null, ws = null, seat = null, first = true, retry = 0, retryT = 0, lastMsg = Date.now(), connected = false;
let lastChat = 0, lastNudge = 0, nudgeAt = 0, chatSeen = 0, tab = "log", lastLogLen = 0, lastPhase = null, flowKey = "", wasMyTurn = false, endShown = false, endDismissed = false;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
let glade = null;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };

// ---------- seat and connection ----------
const seatKey = (code) => "tiny-towns-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  store.set(seatKey(j.code), j.token); store.set("tiny-towns-last", j.code);
  history.replaceState(null, "", "/?room=" + j.code);
  connect();
}
function setConn(on) { connected = on; $$("[data-conn]").forEach((el) => el.classList.toggle("on", on)); }
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const sock = (ws = new WebSocket(`${proto}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); setConn(true); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state);
    else if (m.type === "event") onEvents(m.events ?? []);
    else if (m.type === "error") toast(esc(m.message), "bad");
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    setConn(false);
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Tabs in the same browser share one seat, so use a private window or another browser to seat a second builder.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`);
    if (e.code === 4002) { store.del(seatKey(room)); return openModal(`<h2>Removed from the table</h2><p>The host removed you from this room.</p><div class="modal-foot"><a class="btn primary" href="/">Back to the start</a></div>`); }
    if (e.code === 1006 && retry > 2) probeSeat();
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
async function probeSeat() {
  try { await post(`/api/${room}/resume`, { token: seat.token }); } catch { store.del(seatKey(room)); location.href = "/"; }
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
const send = (a) => { if (window.__sink) return window.__sink(a); if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };
const play = (action) => send({ type: "play", action });

// ---------- landing ----------
let mode = "create";
const inviteOnly = () => !!room && !store.get(seatKey(room));
function setMode(m) {
  mode = m;
  $$("#entry [role=tab]").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === m)));
  $("#codeRow").hidden = m !== "join" || inviteOnly();
  $("#entryBtn").textContent = m === "join" ? "Join room" : "Create room";
  $("#homeErr").textContent = "";
}
function codeFrom(text) {
  const m = String(text).match(/room=([A-Za-z]{4})/) || String(text).match(/\/room\/([A-Za-z]{4})/);
  return (m ? m[1] : String(text)).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}
async function boot() {
  syncSound();
  const token = room && store.get(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); } catch { store.del(seatKey(room)); }
  }
  show("home");
  $("#nameInput").value = store.get("tiny-towns-name") || "";
  const last = store.get("tiny-towns-last");
  if (inviteOnly()) {
    $("#entry .seg").hidden = true; $("#entryTitle").hidden = false; $("#newRoom").hidden = false; $("#homeEyebrow").textContent = `You are invited to room ${room}`;
    $("#codeInput").value = room; $("#codeInput").readOnly = true; $("#codeRow").hidden = false;
    setMode("join"); $("#codeRow").hidden = false;
    $("#nameInput").focus();
    if ($("#nameInput").value) $("#entryBtn").focus();
  } else {
    setMode("create");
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
  store.set("tiny-towns-name", name);
  const btn = $("#entryBtn"), label = btn.textContent;
  btn.disabled = true; btn.textContent = mode === "join" ? "Joining…" : "Creating…";
  try { enter(await post(mode === "join" ? `/api/${code}/join` : "/api/create", { name })); }
  catch (err) { $("#homeErr").textContent = err.message; }
  btn.disabled = false; btn.textContent = label;
});
function show(id) {
  $("#home").hidden = id !== "home"; $("#lobby").hidden = id !== "lobby"; $("#game").hidden = id !== "game"; $("#removed").hidden = id !== "removed";
  document.body.dataset.screen = id;
}

// ---------- toasts, modal, rules ----------
function toast(msg, kind = "", ms = 3800) {
  const t = document.createElement("div");
  t.className = "toast " + kind; t.innerHTML = msg;
  $("#toasts").append(t);
  setTimeout(() => (t.style.opacity = "0"), ms); setTimeout(() => t.remove(), ms + 500);
}
// One-off table events from the server. They are live only: a seat that reconnects is never sent them again.
function onEvents(events) {
  if (S?.phase !== "game") return;
  for (const ev of events) {
    if (ev.kind !== "monument") continue;
    const builder = S.players[ev.player], card = CARDS[ev.monument];
    if (!builder || !card) continue;
    sfx("fanfare");
    toast(`<span class="mon-art">${modelImg(ev.monument)}</span><span class="mon-text"><b><span class="pn" style="--pc:${esc(builder.color)}">${esc(builder.name)}</span> built ${esc(bName(ev.monument))}!</b><small>${esc(monumentEffect(card))}</small></span>`, "monument", 5000);
    glade?.celebrate(builder.id);
    const btn = $(`.d-town[data-town="${CSS.escape(builder.id)}"]`);
    if (btn) { btn.classList.remove("celebrate"); void btn.offsetWidth; btn.classList.add("celebrate"); setTimeout(() => btn.classList.remove("celebrate"), 5000); }
  }
}
const monumentEffect = (card) => `${(card.scoring ?? "").split(". ")[0].replace(/[.]$/, "")}.`;
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; $("#modalCard").querySelector("button, a")?.focus(); }
function closeModal() { $("#modal").hidden = true; charterOpen = false; $("#modalCard").classList.remove("wide"); }
const RULES = `<h2>How Tiny Towns plays</h2>
<p><b>Each round</b> the Master Builder (the hammer) names a resource. Every builder places one of that resource on an empty square of their own 4 by 4 town, all at the same time.</p>
<p><b>Then build.</b> Arrange resources in the pattern on a building in the charter and they are replaced by that building. You may build as many as you can, or none, then end your round. The hammer passes on.</p>
<p><b>Score</b> when every town is full and cannot build. Cottages score only when fed, other buildings score by their cards, and every empty square costs 1 point.</p>
<p><b>Fortune.</b> Build in two or more patterns in a round to earn a coin, up to four. Spend one to place any resource instead of the named one.</p>
<p><b>Monuments.</b> Each builder is dealt two and keeps one. It is built like any building, once, with the same confirm and undo.</p>
<p class="muted">Click a glowing square to place or build. Confirm with Enter, undo with Escape. The town buttons look at any stump.</p>
<div class="modal-foot"><button class="btn primary" data-act="close">Got it</button></div>`;

// ---------- sound ----------
function syncSound() { $$("[data-act=sound]").forEach((b) => { const on = window.soundOn?.() ?? true; b.setAttribute("aria-pressed", String(on)); b.innerHTML = on ? ICON.soundOn : ICON.soundOff; }); $$("[data-act=leave]").forEach((b) => (b.innerHTML = ICON.exit)); }
const ICON = {
  soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4H5v16h5"/><path d="M15 8l4 4-4 4M19 12H9"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>',
};

// ---------- shared reads of the server's frame ----------
const G = () => S.game;
const P = (id) => S.players.find((p) => p.id === id);
const colorOf = (id) => P(id)?.color ?? "#888";
const nameOf = (id) => (id === S.youId ? "You" : P(id)?.name ?? "?");
const who = (id) => `<b class="pn" style="--pc:${colorOf(id)}">${esc(nameOf(id))}</b>`;
const verb = (id, base, third) => (id === S.youId ? base : third);
const me = () => G().players[S.youId];
const dot = (id) => `<i class="pdot" style="--pc:${colorOf(id)}"></i>`;
const cubeHTML = (res) => `<span class="tt-cube res-${res}"></span>`;
const patternHTML = (card) => {
  const h = Math.max(...card.cells.map((c) => c.r)) + 1, w = Math.max(...card.cells.map((c) => c.c)) + 1;
  return `<span class="tt-pat" style="--pw:${w};--ph:${h}">${card.cells.map((c) => `<i class="res res-${c.res}" style="grid-row:${c.r + 1};grid-column:${c.c + 1}"></i>`).join("")}</span>`;
};
const modelImg = (id, cls = "") => `<img class="model ${cls}" alt="" draggable="false" src="${ensureGlade().modelImage(id)}">`;
const cellText = (c) => `row ${c[0] + 1}, column ${c[1] + 1}`;

// ---------- hover details ----------
// One tooltip for every building and monument: charter chips, monument marks, and any building on any town.
const TYPE_LABEL = { feeder: "Feeder-type building", civic: "Civic-type building", chapel: "Chapel-type building", tavern: "Tavern-type building", shop: "Shop-type building", bank: "Bank-type building", monument: "Monument" };
const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
function scoreLine(id, seat, r, c) {
  const g = S?.game, sc = (g?.result ?? g?.projected)?.scores?.[seat], card = CARDS[id];
  if (!sc || !card || card.status === "unimplemented") return "";
  const rows = sc.rows.filter((x) => x.id === id);
  const row = r === undefined ? rows[0] : sc.rows.find((x) => x.r === r && x.c === c);
  if (!row) return "";
  const where = seat === S.youId ? "" : ` in ${esc(P(seat)?.name ?? "their")}'s town`;
  const grouped = id === "tavern" || id === "almshouse";
  const label = grouped && rows.length > 1 ? `All ${rows.length} ${esc(card.name)}s` : `This ${esc(card.name)}`;
  const vp = grouped ? rows.reduce((t, x) => t + x.vp, 0) : row.vp;
  return `<p class="tip-now"><b>${label}${where}: ${signed(vp)} VP</b>${grouped && rows.length > 1 ? " <small>(scored as a group)</small>" : row.note ? ` <small>(${esc(row.note)})</small>` : ""}</p>`;
}
function tipHTML(id, seat, r, c) {
  const card = CARDS[id];
  if (!card) return "";
  const themed = bName(id), plain = card.name;
  const badges = [card.pack === "fortune" ? "Fortune" : "", card.status === "unimplemented" ? "Not playable yet" : ""].filter(Boolean).map((b) => `<em>${b}</em>`).join("");
  return `<div class="tip-head"><b>${esc(themed)}</b>${themed !== plain ? `<small>${esc(plain)}</small>` : ""}</div>`
    + `<div class="tip-meta"><span class="tip-type" data-type="${card.type}">${TYPE_LABEL[card.type] ?? card.type}</span>${badges}</div>`
    + `<div class="tip-pat">${patternHTML(card)}</div>`
    + `<p class="tip-score">${esc(card.scoring)}</p>`
    + (card.clarification ? `<p class="tip-clar"><b>Rulebook</b> ${esc(card.clarification)}</p>` : "")
    + (card.unconfirmed ? `<p class="tip-note">Recalled, unconfirmed. Some values here were recalled or inferred, not yet checked against the card or the rulebook.</p>` : "")
    + (seat ? scoreLine(id, seat, r, c) : "");
}
const tip = document.createElement("div");
tip.id = "tip"; tip.setAttribute("role", "tooltip"); tip.hidden = true;
document.body.append(tip);
let tipKey = "", tipEl = null;
function hideTip() { tip.hidden = true; tipKey = ""; tipEl = null; }
// Shows the tooltip at a pointer position or beside an element, kept inside the window.
function showTip(html, key, at) {
  if (!html) return hideTip();
  if (key !== tipKey) { tip.innerHTML = html; tipKey = key; }
  tip.hidden = false;
  const vw = innerWidth, vh = innerHeight, w = tip.offsetWidth, h = tip.offsetHeight, M = 8;
  let x, y;
  if (at.rect) {
    x = at.rect.left; y = at.rect.bottom + M;
    if (y + h > vh - M) y = at.rect.top - M - h;
  } else {
    x = at.x + 16; y = at.y + 16;
    if (x + w > vw - M) x = at.x - 16 - w;
    if (y + h > vh - M) y = at.y - 16 - h;
  }
  tip.style.left = clamp(Math.round(x), M, Math.max(M, vw - w - M)) + "px";
  tip.style.top = clamp(Math.round(y), M, Math.max(M, vh - h - M)) + "px";
}
function tipForElement(el) {
  const id = el.dataset.tip;
  if (!id || !S) return;
  const seat = el.dataset.seat, key = [id, seat].join("|");
  tipEl = el;
  showTip(tipHTML(id, seat), key, { rect: el.getBoundingClientRect() });
}
document.addEventListener("pointerover", (e) => {
  if (e.pointerType === "touch") return;
  const el = e.target.closest?.("[data-tip]");
  if (el) tipForElement(el);
});
document.addEventListener("pointerout", (e) => {
  const el = e.target.closest?.("[data-tip]");
  if (el && el === tipEl && !el.contains(e.relatedTarget)) hideTip();
});
document.addEventListener("focusin", (e) => { const el = e.target.closest?.("[data-tip]"); if (el) tipForElement(el); });
document.addEventListener("focusout", (e) => { if (e.target === tipEl) hideTip(); });
document.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") { const el = e.target.closest?.("[data-tip]"); if (el) tipForElement(el); else hideTip(); } });
document.addEventListener("pointerup", (e) => { if (e.pointerType === "touch") hideTip(); });
document.addEventListener("pointercancel", hideTip);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !tip.hidden) { hideTip(); e.stopImmediatePropagation(); } }, true);
addEventListener("blur", hideTip);

// ---------- state ----------
function onState(next) {
  S = next;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to.includes(S.you)) {
      sfx("bell");
      toast(`<b>${esc(S.players[S.nudge.from]?.name ?? "Someone")}</b> nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}. It's your move.`);
      const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
    }
  }
  lastNudge = nid;
  recvAt = Date.now();
  if (S.removed) { show("removed"); renderKick(); first = false; return; }
  onKick();
  const cid = S.chat?.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  if (S.phase === "lobby") {
    lastPhase = "lobby"; endShown = false; endDismissed = false;
    show("lobby"); renderLobby(); renderChat(); first = false;
    return;
  }
  show("game");
  const g = G(), logLen = g.logLen;
  const fresh = lastPhase !== "game" || logLen < lastLogLen;
  ensureGlade();
  if (fresh) {
    resetUi(); pending = null; endShown = false; endDismissed = false; $(".tt-modal").hidden = true;
    glade.setTable(g.order.map((id) => ({ id, color: colorOf(id) })), S.you);
    lastLogLen = logLen; flowKey = ""; wasMyTurn = false; charterKey = "";
  }
  const events = g.log.map((e, i) => ({ ...e, idx: logLen - g.log.length + i })).filter((e) => e.idx >= lastLogLen);
  lastLogLen = logLen; lastPhase = "game";
  glade.sync(g, fresh ? [] : events);
  const key = JSON.stringify([g.phase, g.round, g.named, me()?.step, g.pending, me()?.grid, me()?.monument]);
  if (key !== flowKey) { flowKey = key; resetUi(); pending = null; }
  if (!fresh) narrate(events);
  const mine = myTurn();
  if (mine && !wasMyTurn) { glade.setView(S.youId); if (!first) sfx("turn"); }
  wasMyTurn = mine;
  renderAll();
  first = false;
}
const myTurn = () => (S.waiting ?? []).includes(S.youId);
function ensureGlade() {
  if (glade) return glade;
  glade = createGlade({ host: $("#stage"), canvas: $("#glade"), CARDS });
  glade.onTile = onTile;
  glade.onView = () => { hideTip(); if (S?.phase === "game") renderAll(); };
  glade.onHover = (h, ev) => {
    if (!h) { if (!tipEl) hideTip(); return; }
    tipEl = null;
    showTip(tipHTML(h.id, h.seat, h.r, h.c), [h.id, h.seat, h.r, h.c, S.game.projected?.scores?.[h.seat]?.total].join("|"), { x: ev.clientX, y: ev.clientY });
  };
  return glade;
}

// ---------- vote to kick ----------
const KICK_GRACE_MS = 15000;
let recvAt = 0, lastVote = 0, lastKickNotice = null, awayKey = "";
const gone = (id) => G()?.players[id]?.status === "left";
const awayFor = (i) => (S.players[i]?.awayMs == null ? null : S.players[i].awayMs + Date.now() - recvAt);
// A seat the table may put to a vote: in a running game, away past the grace period, not you, and no vote open (an open vote is answered on its card).
const kickable = (id) => {
  const i = S.players.findIndex((p) => p.id === id);
  if (S.phase !== "game" || G().phase === "ended" || id === S.youId || gone(id) || gone(S.youId)) return false;
  return awayFor(i) >= KICK_GRACE_MS && !S.kick?.vote;
};
const awayMark = (id, short = false) => (gone(id) ? `<em class="away left">left</em>` : P(id).online ? "" : `<em class="away" title="Disconnected">${short ? "offline" : "disconnected"}</em>`);
const kickChip = (id) => (kickable(id) ? `<span class="kickchip" role="button" tabindex="0" data-act="kick" data-id="${esc(id)}" title="Start a vote to remove ${esc(P(id).name)}">Vote to kick</span>` : "");
function onKick() {
  const k = S.kick ?? {}, vote = k.vote, note = k.notice;
  if (lastKickNotice === null) lastKickNotice = note?.id ?? 0;
  if (note && note.id > lastKickNotice && S.phase === "game") {
    lastKickNotice = note.id;
    const name = `<b class="pn" style="--pc:${colorOf(S.players[note.target]?.id)}">${esc(S.players[note.target]?.name ?? "A player")}</b>`;
    if (note.target === S.you) { /* the removed player sees the removed screen instead */ }
    else toast(note.kind === "removed" ? `${name} was removed` : note.kind === "cancelled" ? `${name} reconnected. The vote was cancelled.` : `The vote to remove ${name} failed.`, note.kind === "removed" ? "bad" : "");
  }
  if (vote && vote.id > lastVote) {
    if (!first && vote.target !== S.you) {
      sfx("bell");
      const side = $(".tt-side"); side.classList.remove("shake"); void side.offsetWidth; side.classList.add("shake");
    }
  }
  lastVote = Math.max(lastVote, vote?.id ?? 0);
  renderKick();
}
function renderKick() {
  const box = $("#kickbox"), vote = S.removed ? null : S.kick?.vote;
  if (!vote || S.phase !== "game") { box.innerHTML = ""; return; }
  const t = S.players[vote.target], name = `<b class="pn" style="--pc:${esc(t.color)}">${esc(t.name)}</b>`;
  const html = `<div class="kickcard" role="alert"><p>${name} disconnected. Vote to kick? <b class="tally">(${vote.yes}/${vote.needed})</b></p>`
    + `<small>${vote.needed} of ${vote.voters} connected players must agree.${vote.no ? ` ${vote.no} want to keep.` : ""}</small>`
    + (vote.canVote ? `<div class="kickbtns"><button type="button" class="btn small${vote.mine === "kick" ? " primary" : ""}" data-act="kickvote" data-vote="${vote.id}" data-choice="kick" ${vote.mine ? "disabled" : ""}>Kick</button><button type="button" class="btn small${vote.mine === "keep" ? " primary" : ""}" data-act="kickvote" data-vote="${vote.id}" data-choice="keep" ${vote.mine ? "disabled" : ""}>Keep</button></div>` : "")
    + `</div>`;
  if (box.innerHTML !== html) box.innerHTML = html;
}
setInterval(() => {
  if (!S || S.phase !== "game" || S.removed) return;
  const key = S.players.map((p) => (kickable(p.id) ? p.id : "")).join();
  if (key !== awayKey) { awayKey = key; renderStand(); renderTowns(); }
}, 500);

function narrate(events) {
  for (const ev of events) {
    if (ev.type === "name") { banner(`${nameOf(ev.player) === "You" ? "You name" : nameOf(ev.player) + " names"} ${resName(ev.resource)}`); }
    else if (ev.type === "complete") banner(`${nameOf(ev.player) === "You" ? "Your" : nameOf(ev.player) + "'s"} town is complete`);
    else if (ev.type === "build" && ev.player === S.youId) sfx("build");
    else if (ev.type === "place" && ev.player === S.youId) sfx("place");
  }
}
let bannerT = null;
function banner(text, ms = 1500) {
  const el = $(".tt-banner");
  el.textContent = text; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  clearTimeout(bannerT); bannerT = setTimeout(() => el.classList.remove("show"), ms);
}

// ---------- lobby ----------
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $$("[data-room]").forEach((e) => (e.textContent = S.code));
  $("#shareLink").value = invite();
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li class="${p.online ? "" : "off"}"><i class="pdot" style="--pc:${p.color}"></i><span class="nm">${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}</span>${p.host ? '<span class="tag">Host</span>' : ""}${S.isHost && i !== S.you ? `<button class="link" type="button" data-act="remove" data-i="${i}">Remove</button>` : ""}</li>`).join("")
    + Array.from({ length: Math.max(0, S.max - S.players.length) }, () => '<li class="empty"><i class="pdot hollow"></i><span class="nm">Open seat</span></li>').join("");
  const rows = [["fortune", "Fortune", "Coins, a chest of four, and the Fortune buildings and monuments."], ["monuments", "Monuments", "Everyone is dealt two monuments and secretly keeps one to build."]];
  const mode = S.opts.charter ?? "base", lock = S.isHost ? "" : "disabled";
  $("#lobbyOpts").innerHTML = `<div class="opt-row ${S.isHost ? "" : "locked"}"><span class="opt-text"><b>Buildings</b><small>${mode === "base" ? "The rulebook's first-game set." : mode === "random" ? "One random building of each type." : "Picked by the host."}</small></span>`
    + `<span class="mini-seg" role="group" aria-label="Buildings"><button type="button" data-act="charterMode" data-mode="base" aria-pressed="${mode === "base"}" ${lock}>Base set</button><button type="button" data-act="charterMode" data-mode="random" aria-pressed="${mode !== "base"}" ${lock}>Randomize</button></span></div>`
    + rows.map(([k, name, blurb]) => `<label class="opt-row ${S.isHost ? "" : "locked"}"><span class="opt-text"><b>${name}</b><small>${blurb}</small></span><input type="checkbox" role="switch" data-opt="${k}" ${S.opts[k] ? "checked" : ""} ${lock}></label>`).join("");
  $("#charterMode").textContent = { base: "base set", random: "randomized", custom: "edited by the host" }[mode] ?? "";
  $("#lobbyCharter").innerHTML = (S.opts.buildings ?? []).map((id) => charterChip(id)).join("")
    + (S.isHost ? `<span class="lc-tools"><button type="button" class="btn small" data-act="charterEdit">Edit charter</button><button type="button" class="btn small" data-act="charterRoll" title="Deal a new random charter">Re-roll</button></span>` : "");
  if (charterOpen) renderCharterEditor();
  $("#startBtn").hidden = !S.isHost;
  $("#startBtn").disabled = !!S.startError;
  $("#lobbyNote").textContent = S.isHost ? (S.startError ?? (S.players.length === 1 ? "Playing alone starts the Solo game. Share the invite for company." : "Everyone here? Start when ready.")) : "Waiting for the host to choose the house rules and start.";
  $("#lobbyNote").classList.toggle("bad", !!S.startError && S.isHost);
}
const TYPE_NAME = { cottage: "Cottage", feeder: "Feeder", civic: "Civic", chapel: "Chapel", tavern: "Tavern", shop: "Shop", bank: "Bank" };
const charterChip = (id, extra = "", act = "") => { const c = CARDS[id]; return `<button type="button" class="lc-card${extra}" ${act} data-tip="${id}" data-type="${c.type}"><span class="lc-art">${modelImg(id)}</span><span class="lc-body"><small>${TYPE_NAME[c.type]}${c.pack === "fortune" ? " · Fortune" : ""}</small><b>${esc(bName(id))}</b>${patternHTML(c)}</span></button>`; };
// The charter editor: every building the house rules allow, by type. The host swaps a slot by clicking; guests can look.
let charterOpen = false;
function renderCharterEditor() {
  if (S?.phase !== "lobby") { charterOpen = false; return; }
  const groups = S.charterChoices ?? {}, current = S.opts.buildings ?? [];
  const body = Object.entries(groups).map(([type, ids]) => `<section class="ce-type"><h3>${TYPE_NAME[type]}</h3><div class="ce-row">${ids.map((id) => charterChip(id, current.includes(id) ? " on" : "", S.isHost && !current.includes(id) ? `data-act="charterPick" data-b="${id}"` : "")).join("")}</div></section>`).join("");
  const card = $("#modalCard"), wasOpen = !$("#modal").hidden && card.classList.contains("wide"), top = card.scrollTop;
  const html = `<div class="ce"><h2>Town charter</h2><p class="muted">${S.isHost ? "Click a building to put it in its type's slot. The Cottage is always in." : "Only the host can change the charter."} Hover any card for its full text.</p><section class="ce-type"><h3>Cottage</h3><div class="ce-row">${charterChip("cottage", " on")}</div></section>${body}<div class="modal-foot">${S.isHost ? '<button class="btn" data-act="charterRoll">Re-roll</button><button class="btn" data-act="charterMode" data-mode="base">Use the base set</button>' : ""}<button class="btn primary" data-act="charterClose">Done</button></div></div>`;
  if (wasOpen) { card.innerHTML = html; card.scrollTop = top; return; }
  openModal(html);
  card.classList.add("wide");
}
const invite = () => new URL("/?room=" + S.code, location.origin).href;
async function copyInvite(btn) {
  try { await navigator.clipboard.writeText(invite()); const old = btn.textContent; if (btn.classList.contains("btn")) { btn.textContent = "Copied!"; setTimeout(() => (btn.textContent = old), 1500); } toast("Invite link copied."); }
  catch { const i = $("#shareLink"); if (i && !i.closest("[hidden]")) { i.select(); toast("Press Ctrl+C to copy the invite link."); } else toast("Copy the invite link from your address bar.", "bad"); }
}

// ---------- composer: how clicks and buttons become one legal action ----------
let ui = null, pending = null;
function resetUi() { ui = { route: "normal", sel: {}, building: null, clicks: [], at: undefined, choose: undefined }; }
resetUi();
const legalOf = (type) => S.legal.filter((a) => a.type === type);
const cellOfPlace = (a) => (a.swap ? a.swap.cell : a.cell);
const choiceKey = (v) => (v === undefined ? undefined : JSON.stringify(v));

// Narrows legal placements by route, then by each choice that still has more than one answer.
function placeFlow() {
  const all = legalOf("place");
  const routes = uniq(all.map((a) => a.via ?? "normal"));
  const route = routes.includes(ui.route) ? ui.route : routes.includes("normal") ? "normal" : routes[0];
  let cand = all.filter((a) => (a.via ?? "normal") === route);
  const fields = [["card", (a) => a.card], ["resource", (a) => a.resource], ["warehouse", (a) => a.warehouse?.join(",")], ["shop", (a) => a.shop?.join(",")], ["swap", (a) => (a.swap ? a.swap.resource : a.via === "warehouse" ? "(store)" : undefined)]];
  for (const [k, get] of fields) {
    const vals = uniq(cand.map(get)).filter((v) => v !== undefined);
    if (!vals.length) continue;
    if (ui.sel[k] !== undefined && vals.includes(ui.sel[k])) cand = cand.filter((a) => get(a) === ui.sel[k]);
    else if (vals.length > 1) return { route, routes, stage: k, options: vals, cand };
    else cand = cand.filter((a) => get(a) === vals[0]);
  }
  if (cand.length && cand.every((a) => !cellOfPlace(a))) return { route, routes, stage: "ready", ready: cand[0], cand };
  return { route, routes, stage: "cell", cand, cells: new Set(cand.map((a) => cellOfPlace(a).join(","))) };
}
function buildFlow() {
  if (!ui.building) return { stage: "pick", cells: new Set() };
  let cand = legalOf("build").filter((a) => a.building === ui.building);
  for (const c of ui.clicks) cand = cand.filter((a) => a.cells.some((x) => eq(x, c)));
  const sets = uniq(cand.map((a) => JSON.stringify(a.cells)));
  if (sets.length > 1) return { stage: "cells", cand, cells: new Set(cand.flatMap((a) => a.cells.map((c) => c.join(",")))) };
  if (ui.at !== undefined) cand = cand.filter((a) => eq(a.at, ui.at));
  const ats = uniq(cand.map((a) => JSON.stringify(a.at)));
  if (ats.length > 1) return { stage: "at", cand, cells: new Set(cand.map((a) => a.at.join(","))), pattern: new Set(cand[0].cells.map((c) => c.join(","))) };
  const chooses = uniq(cand.map((a) => choiceKey(a.choose)));
  if (chooses.length > 1) {
    if (ui.choose !== undefined && chooses.includes(ui.choose)) cand = cand.filter((a) => choiceKey(a.choose) === ui.choose);
    else return { stage: "choose", cand, options: chooses, cells: new Set() };
  }
  return cand.length ? { stage: "ready", ready: cand[0], cand, cells: new Set() } : { stage: "pick", cells: new Set() };
}

// Decisions opened by a card. Each names the action that resolves it and the fields to narrow, in the order the player answers.
// `building` is picked from chips, `cell` and `at` by clicking a square, `cells` by clicking the layout, `choose` and `coins` by buttons.
const TASK_FLOWS = {
  guild: { act: "guildReplace", keys: ["cell", "building", "choose"], extra: ["guildSkip"] },
  grove: { act: "grovePlace", keys: ["building", "cell", "choose"] },
  opaleyePick: { act: "opaleyePick", keys: ["building"], instant: true },
  opaleyePlace: { act: "opaleyePlace", keys: ["choose", "cell"] },
  petal: { act: "petalMark", keys: ["cell"] },
  masonsSpend: { act: "masonsSpend", keys: ["coins"], instant: true },
  masons: { act: "masonsPlace", keys: ["building", "choose", "cell"] },
  prism: { act: "prismBuild", keys: ["building", "cells", "at", "choose"], extra: ["prismSkip"] },
  cathedral: { act: "cathedralSwap", keys: ["cell", "choose"], extra: ["cathedralPay"] },
  treasury: { act: "treasuryBuild", keys: ["cell"], extra: ["treasurySkip"] },
  semaphore: { act: "semaphorePlace", keys: ["cell"], extra: ["semaphoreSkip"] },
};
const FIELD = {
  building: { get: (a) => a.building },
  cell: { get: (a) => a.cell?.join(","), board: true },
  at: { get: (a) => a.at?.join(","), board: true },
  choose: { get: (a) => choiceKey(a.choose) },
  coins: { get: (a) => (a.coins === undefined ? undefined : String(a.coins)) },
};
function narrow(cand, keys) {
  for (const key of keys) {
    if (key === "cells") {
      for (const c of ui.clicks) cand = cand.filter((a) => a.cells.some((x) => eq(x, c)));
      if (uniq(cand.map((a) => JSON.stringify(a.cells))).length > 1) return { stage: "cells", cand, cells: new Set(cand.flatMap((a) => a.cells.map((c) => c.join(",")))) };
      continue;
    }
    const { get, board } = FIELD[key], vals = uniq(cand.map(get)).filter((v) => v !== undefined);
    if (!vals.length) continue;
    if (ui.sel[key] !== undefined && vals.includes(ui.sel[key])) cand = cand.filter((a) => get(a) === ui.sel[key]);
    else if (vals.length > 1) return { stage: key, cand, options: vals, cells: board ? new Set(vals) : new Set() };
    else cand = cand.filter((a) => get(a) === vals[0]);
  }
  return cand.length ? { stage: "ready", ready: cand[0], cand, cells: new Set() } : { stage: "none", cand, cells: new Set() };
}
// The Master Builder taking from another player's Oddity Shop: pick the offer, then the square.
function oddityFlow() {
  const cand = legalOf("oddityTake").filter((a) => `${a.from}|${a.shop}` === ui.sel.offer);
  return { stage: "cell", cand, cells: new Set(cand.map((a) => a.cell.join(","))) };
}
function flow() {
  const g = G(), p = me(), kind = g.pending?.kind;
  if (!kind || !p) return null;
  if (TASK_FLOWS[kind]) return { kind, task: true, ...narrow(legalOf(TASK_FLOWS[kind].act), TASK_FLOWS[kind].keys) };
  if (kind === "name") return ui.sel.offer ? { kind: "oddity", ...oddityFlow() } : null;
  if (kind === "place") return { kind, ...placeFlow() };
  if (kind === "build") return { kind, ...buildFlow() };
  return null;
}
function setPending(action, pos) { pending = { action, pos }; sfx("pick"); renderAll(); }
// When the flow is down to one action: a pick that changes nothing on the board goes at once, anything else waits for Confirm.
function autoReady(pos) {
  const f = flow();
  if (f?.stage !== "ready") return renderAll();
  if (f.task && TASK_FLOWS[f.kind].instant) return play(f.ready);
  setPending(f.ready, pos);
}
function onTile(r, c, pos) {
  if (!S || (pending && pending.action.type !== "place") || !myTurn()) return;
  const f = flow(), key = `${r},${c}`;
  if (!f?.cells?.has(key)) return;
  if (f.kind === "place") {
    const a = f.cand.find((x) => eq(cellOfPlace(x), [r, c]));
    if (a) setPending(a, pos);
  } else if (f.kind === "oddity") {
    setPending(f.cand.find((a) => eq(a.cell, [r, c])), pos);
  } else if (f.kind === "build") {
    if (f.stage === "at") { ui.at = [r, c]; return autoReady(pos); }
    ui.clicks.push([r, c]);
    autoReady(pos);
  } else if (f.task) {
    if (f.stage === "cells") ui.clicks.push([r, c]);
    else ui.sel[f.stage] = key;
    autoReady(pos);
  }
}
function confirmPending() { if (!pending) return; const a = pending.action; pending = null; renderAll(); play(a); }
function undoPending() {
  if (!pending) return;
  const reset = pending.action.type !== "place";
  pending = null;
  if (reset) resetUi();
  renderAll();
}
function cancelFlow() { if (pending) return undoPending(); resetUi(); renderAll(); }
function chooseBuilding(id, pos) {
  const f = flow();
  if (f?.task) {
    if (!TASK_FLOWS[f.kind].keys.includes("building") || !legalOf(TASK_FLOWS[f.kind].act).some((a) => a.building === id)) return;
    pending = null; ui.sel = { ...ui.sel, building: id }; ui.clicks = [];
    return autoReady(pos);
  }
  if (me()?.step !== "build" || G().pending?.kind !== "build") return;
  if (ui.building === id) { resetUi(); pending = null; return renderAll(); }
  if (!legalOf("build").some((a) => a.building === id)) return;
  pending = null; resetUi(); ui.building = id; glade.setView(S.youId);
  autoReady(pos);
}

// ---------- rendering ----------
let charterKey = "";
function renderAll() {
  if (!S || S.phase === "lobby") return;
  renderHead(); renderCharter(); renderStand(); renderActions(); renderLog(); renderTowns(); renderGlade(); renderPick(); renderEnd(); placeBar();
  if (tipEl && !tipEl.isConnected) hideTip();
}
function renderHead() {
  const g = G();
  $$("[data-room]").forEach((e) => (e.textContent = S.code));
  $('[data-k="round"]').textContent = g.round;
  $('[data-k="mb"]').innerHTML = g.masterBuilder ? `<span style="color:${colorOf(g.masterBuilder)}">${esc(P(g.masterBuilder)?.name ?? "")}</span>` : "-";
  $('[data-k="namedCube"]').innerHTML = g.named ? cubeHTML(g.named) : "";
  const naming = g.phase === "name";
  $('[data-k="namedText"]').textContent = g.named ? `${resName(g.named)} named` : g.phase === "setup" ? "Choosing monuments" : naming ? `${nameOf(g.masterBuilder) === "You" ? "You are" : nameOf(g.masterBuilder) + " is"} choosing…` : g.phase === "ended" ? "Town complete" : "Nothing named";
  $(".tt-app").dataset.n = g.order.length;
}
function renderCharter() {
  const g = G(), p = me(), mon = typeof p?.monument === "string" ? p.monument : null;
  const ids = [...g.supply, ...(mon ? [mon] : [])];
  const counts = {};
  if (G().pending?.kind === "build") for (const a of legalOf("build")) { counts[a.building] ??= new Set(); counts[a.building].add(JSON.stringify(a.cells)); }
  const key = ids.join() + "|" + p?.monumentBuilt + "|" + JSON.stringify(Object.entries(counts).map(([k, v]) => [k, v.size])) + "|" + ui.building + "|" + G().pending?.kind;
  if (key === charterKey) return;
  charterKey = key;
  const box = $('[data-k="cards"]');
  box.innerHTML = ids.map((id) => {
    const c = CARDS[id], n = counts[id]?.size ?? 0, isMon = id === mon;
    const done = isMon && p.monumentBuilt;
    return `<button type="button" class="tt-card${n ? " ready" : ""}${ui.building === id ? " on" : ""}${isMon ? " mon" : ""}${done ? " built" : ""}" data-act="chip" data-b="${id}" data-tip="${id}" data-type="${c?.type}"><span class="tt-card-art">${modelImg(id)}</span><span class="tt-card-body"><b>${esc(bName(id))}</b>${c ? patternHTML(c) : ""}<small>${isMon ? (done ? "Built. " : "Your monument. ") : ""}${esc((c?.scoring ?? "").split(". ")[0])}.</small></span><span class="tt-count">${n || ""}</span></button>`;
  }).join("");
}
function stepLabel(id) {
  const g = G(), p = g.players[id];
  if (p.status === "left") return "Left the game";
  if (g.phase === "ended") return "Done";
  if (g.phase === "setup") return p.monument ? "Ready" : "Choosing";
  if (p.status === "complete") return "Town complete";
  if (p.tasks?.length) return "Deciding";
  if (g.phase === "name") return g.masterBuilder === id ? "Naming" : "Waiting";
  return { place: "Placing", build: "Building", guild: "Guild", grove: "Grove", done: "Ready" }[p.step] ?? "Waiting";
}
const coinPips = (n, cap = 4) => `<span class="coins" title="${n} of ${cap} coins">${Array.from({ length: cap }, (_, i) => i).map((i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
function monMark(id) {
  const p = G().players[id];
  if (!G().config.monuments || !p.monument) return "";
  const built = typeof p.monument === "string" && p.monumentBuilt;
  const label = built ? `${bName(p.monument)} built` : id === S.youId ? `Keeping ${bName(p.monument)}` : "Keeps a monument";
  if (typeof p.monument !== "string") return `<span class="monmark" title="${esc(label)}">&#9670;</span>`;
  return `<span class="monmark${built ? " built" : ""}" role="button" tabindex="0" aria-label="${esc(label)}" data-tip="${typeof p.monument === "string" ? p.monument : ""}" data-seat="${esc(id)}">&#9670;</span>`;
}
// The buildings waiting on a built Opaleye's Watch, as small models.
const opalMark = (id) => { const list = G().players[id].opaleye ?? []; return list.length ? `<span class="opal" title="On Opaleye's Watch">${list.map((b) => `<span class="opal-chip" data-tip="${b}" data-seat="${esc(id)}">${modelImg(b)}</span>`).join("")}</span>` : ""; };
function renderStand() {
  const g = G(), proj = g.result ?? g.projected, waiting = (S.waiting ?? []).filter((id) => id !== S.youId);
  const nudge = !myTurn() && waiting.length && g.phase !== "ended";
  const n = S.nudge, mineN = n && n.from === S.you && Date.now() - nudgeAt < 2000;
  $('[data-k="stand"]').innerHTML = `<h3>Standings${nudge ? `<button type="button" class="nudgebtn" data-act="nudge" title="Nudge ${waiting.length} slow builder${waiting.length > 1 ? "s" : ""}">${ICON.bell}Nudge${mineN ? `<span class="nudgecount">&times;${n.count}</span>` : ""}</button>` : ""}</h3>`
    + g.order.map((id) => `<div class="d-stand-row${g.masterBuilder === id ? " mb" : ""}${P(id).online && !gone(id) ? "" : " off"}">${dot(id)}<span class="d-stand-name">${esc(nameOf(id))}${awayMark(id) || `<small>${esc(stepLabel(id))}</small>`}</span>${kickChip(id)}${g.config.fortune ? coinPips(g.players[id].coins, g.players[id].coinCap) : ""}${opalMark(id)}${monMark(id)}<b>${proj.scores[id].total}</b><small>VP</small></div>`).join("");
}
function renderTowns() {
  const g = G(), proj = g.result ?? g.projected, order = [S.youId, ...g.order.filter((id) => id !== S.youId)], viewing = glade?.viewing;
  const el = $('[data-k="towns"]');
  el.dataset.n = g.order.length;
  el.innerHTML = order.map((id) => `<button type="button" class="d-town${id === S.youId ? " mine" : ""}${id === viewing ? " on" : ""}${P(id).online && !gone(id) ? "" : " off"}${kickable(id) ? " kickable" : ""}" data-act="town" data-town="${id}" aria-pressed="${id === viewing}">${dot(id)}<span class="d-town-name">${id === S.youId ? "You" : esc(nameOf(id))}${awayMark(id, true) || `<small>${id === viewing ? (id === S.youId ? "viewing" : "read-only") : "view town"}</small>`}</span>${kickChip(id)}<span class="d-town-vp"><b>${proj.scores[id].total}</b><small>VP</small></span></button>`).join("");
}
function renderGlade() {
  const f = flow();
  let cells = new Set();
  if (myTurn() && glade.viewing === S.youId && (!pending || pending.action.type === "place") && f?.cells) cells = f.cells;
  glade.setLegal(cells);
  glade.setGhost(ghostFor(pending?.action));
}

// Panel under the standings: what to do right now, as blocks, buttons and a short instruction.
const blocks = (list, act, field) => list.map((r) => `<button type="button" class="tt-name" data-act="${act}" data-field="${field}" data-val="${esc(r)}">${cubeHTML(r)}<span>${esc(resName(r))}</span></button>`).join("");
function turnRow(avatarHTML, title, sub) { return `<div class="d-turn">${avatarHTML}<span class="d-turn-text">${title}<small>${sub}</small></span></div>`; }
function describeAction(a) {
  const words = a.type.replace(/([A-Z])/g, " $1").toLowerCase().replace(/^./, (c) => c.toUpperCase());
  const bits = [];
  for (const [k, v] of Object.entries(a)) {
    if (k === "type") continue;
    if (Array.isArray(v) && v.length === 2 && v.every(Number.isInteger)) bits.push(`${k === "cell" ? "" : k + " "}${cellText(v)}`);
    else if (Array.isArray(v)) bits.push(`${k} ${v.map((x) => (Array.isArray(x) ? `(${x[0] + 1},${x[1] + 1})` : bName(x))).join(" ")}`);
    else if (v && typeof v === "object") bits.push(`${k} ${Object.entries(v).map(([x, y]) => `${x} ${Array.isArray(y) ? cellText(y) : bName(y)}`).join(", ")}`);
    else bits.push(`${k === "building" || k === "monument" ? "" : k + " "}${CARDS[v] ? bName(v) : RES_LABEL[v] ?? v}`);
  }
  return `${words}${bits.length ? ": " + bits.join(", ") : ""}`;
}
function renderActions() {
  const g = G(), p = me(), el = $('[data-k="actions"]'), f = flow(), pend = g.pending;
  const mb = g.masterBuilder, dotAv = (id) => `<span class="d-turn-av">${dot(id)}</span>`;
  let head = "", body = "", foot = "";
  const coins = g.config.fortune ? ` You hold ${p.coins} coin${p.coins === 1 ? "" : "s"}.` : "";
  const cancel = () => (ui.building || ui.route !== "normal" || Object.keys(ui.sel).length || ui.clicks.length ? '<button type="button" data-act="cancel">Cancel</button>' : "");
  el.classList.remove("is-naming", "is-pick");
  if (g.phase === "ended") {
    head = turnRow(`<span class="d-turn-block">${cubeHTML("wheat")}</span>`, "The town is complete.", "See the final tally.");
    foot = `<button type="button" data-act="tally" class="tt-primary">Final tally</button>${S.isHost ? '<button type="button" data-act="rematch">Play again</button>' : ""}`;
  } else if (g.phase === "setup") {
    head = legalOf("keepMonument").length ? turnRow(dotAv(S.youId), "Keep one monument.", "Pick on the table. You build it like any other building.") : turnRow(dotAv(S.youId), "Monument kept.", "Waiting for others to choose.");
  } else if (f?.task) {
    ({ head, body, foot } = taskPanel(f, pend, p, coins));
    foot += cancel();
    el.classList.add("is-pick");
  } else if (g.phase === "name") {
    if (mb === S.youId) {
      const offers = pend?.oddity ?? [];
      head = turnRow(dotAv(mb), "Your turn to name.", f?.kind === "oddity" ? "Click an empty square for the Oddity Shop resource." : offers.length ? "Name a resource, or first take one from an Oddity Shop." : "Pick the resource every town must place.");
      if (offers.length && f?.kind !== "oddity") body += `<div class="tt-generic">${offers.map((o) => `<button type="button" class="d-btn" data-act="offer" data-val="${esc(`${o.from}|${o.shop}`)}">${cubeHTML(o.resource)} Take ${esc(resName(o.resource))} from ${esc(nameOf(o.from))}'s Oddity Shop, +1 coin</button>`).join("")}</div>`;
      if (f?.kind !== "oddity") body += `<div class="tt-names">${blocks(pend?.resources ?? RESOURCES, "name", "resource")}</div>`;
      else foot = cancel();
      el.classList.add("is-naming");
    } else head = turnRow(dotAv(mb), `${esc(nameOf(mb))}'s turn to name.`, "Everyone places what they name.");
  } else {
    const named = g.named ? `${esc(resName(g.named))} named by ${esc(nameOf(mb))}.` : "Choose your resource.";
    const cube = g.named ? `<span class="d-turn-block">${cubeHTML(g.named)}</span>` : dotAv(S.youId);
    let sub = "Waiting for the others.";
    if (p.status !== "active") sub = "Your town is complete.";
    else if (f?.kind === "place") sub = pending ? "Confirm to lock it in, or undo." : { cell: "Click a glowing square on your stump.", ready: "Confirm to store it.", card: "Pick a resource card.", resource: "Choose the resource to place.", warehouse: "Choose a Warehouse.", shop: "Choose an Oddity Shop.", swap: "Store it, or swap one out." }[f.stage] ?? "Click a glowing square.";
    else if (f?.kind === "build") sub = pending ? "Confirm to build, or undo." : f.stage === "pick" ? "Pick a building in the charter, or end your round." : f.stage === "choose" ? "Choose the resource it will hold." : f.stage === "at" ? "Click where the building should stand." : "Click the glowing squares of the pattern.";
    if (f?.kind === "place" && petalOn(p)) sub += " Petal Promenade coins first.";
    head = turnRow(cube, named, sub + (p.status === "active" ? coins : ""));
    if (f?.kind === "place" && !pending) {
      if (f.routes.length > 1) body += `<div class="routes">${f.routes.map((r) => `<button type="button" class="d-btn${r === f.route ? " on" : ""}" data-act="route" data-route="${r}">${ROUTE_LABEL[r] ?? r}</button>`).join("")}</div>`;
      if (f.options) {
        if (["card", "resource"].includes(f.stage) || (f.stage === "swap" && f.options.some((o) => o !== "(store)"))) {
          body += `<div class="tt-names pick">${blocks(f.options.filter((o) => o !== "(store)"), "sel", f.stage)}${f.options.includes("(store)") ? `<button type="button" class="tt-name store" data-act="sel" data-field="swap" data-val="(store)"><span>Store it</span></button>` : ""}</div>`;
        } else body += `<div class="tt-generic">${f.options.map((o) => `<button type="button" class="d-btn" data-act="sel" data-field="${f.stage}" data-val="${esc(o)}">${f.stage === "warehouse" ? `Warehouse, ${cellText(o.split(",").map(Number))}` : f.stage === "shop" ? `Oddity Shop, ${cellText(o.split(",").map(Number))}` : esc(o === "(store)" ? "Store it" : o)}</button>`).join("")}</div>`;
      }
    } else if (f?.kind === "build" && !pending && f.stage === "choose") body += `<div class="tt-names pick">${choiceBlocks(f.options, "pickchoose")}</div>`;
    const inBuild = p.status === "active" && p.step === "build";
    foot = `${inBuild ? `<button type="button" data-act="done" class="tt-primary"${pending ? " disabled" : ""}>End my round</button>` : ""}${inBuild && legalOf("finishTown").length ? '<button type="button" data-act="finish">Finish town</button>' : ""}${cancel()}`;
  }
  el.innerHTML = `${head}${body}<div class="tt-buttons">${foot}</div>`;
}
const ROUTE_LABEL = { normal: "Place it", coin: "Spend a coin", factory: "Factory", warehouse: "Warehouse", cavern: "Cavern", oddity: "Oddity Shop", museum: "Museum: +1 coin", bondmaker: "On a Cottage" };
const petalOn = (p) => (p.boardCoins ?? []).some((b) => b.from === "petal");
// Resource choices as blocks. A Museum's choice is a pair, shown as two cubes.
const choiceBlocks = (keys, act) => keys.map((k) => { const v = JSON.parse(k), list = Array.isArray(v) ? v : [v]; return `<button type="button" class="tt-name" data-act="${act}" data-val="${esc(k)}"><span class="tt-pair">${list.map(cubeHTML).join("")}</span><span>${list.map((r) => esc(resName(r))).join(" + ")}</span></button>`; }).join("");
const chipRow = (ids) => `<div class="guild-pick">${ids.map((b) => `<button type="button" class="d-btn guild-chip" data-act="chip" data-b="${b}" data-tip="${b}">${modelImg(b)}<span>${esc(bName(b))}</span></button>`).join("")}</div>`;
const SKIP_LABEL = { guildSkip: "Done replacing", prismSkip: "Skip", treasurySkip: "No Cottage", semaphoreSkip: "No second resource", cathedralPay: "Pay 3 coins" };

// What a card's decision asks, in the right column: a title, the step, and the buttons that answer it.
function taskPanel(f, pend, p, coins) {
  const title = TASK_TITLE[f.kind] ?? f.kind, art = `<span class="d-turn-av task-art">${modelImg(TASK_ART[f.kind] ?? "cottage")}</span>`;
  const stage = pending ? "Confirm, or undo." : { building: "Pick a building.", cell: "Click a glowing square.", at: "Click where it should stand.", cells: "Click the glowing squares of the layout.", choose: "Choose the resource it holds.", coins: "How many coins?", ready: "Choose it below." }[f.stage] ?? "";
  const ask = {
    guild: () => `Replace up to ${pend.remaining} building${pend.remaining === 1 ? "" : "s"} with other charter buildings.`,
    grove: () => "Place any charter building on an empty square, free.",
    opaleyePick: () => `Put ${pend.remaining} more charter building${pend.remaining === 1 ? "" : "s"} on the card.${pend.chosen.length ? ` On it: ${pend.chosen.map(bName).join(", ")}.` : ""}`,
    opaleyePlace: () => `A neighbour built ${bName(pend.building)}. Yours goes on an empty square.`,
    petal: () => `Put a coin on ${pend.remaining} more empty square${pend.remaining === 1 ? "" : "s"}.`,
    masonsSpend: () => `Spend coins, then construct that many different buildings free.${coins}`,
    masons: () => `${pend.remaining} more to construct, each different.${pend.used.length ? ` Done: ${pend.used.map(bName).join(", ")}.` : ""}`,
    prism: () => `Your ${bName(pend.built)} shared cubes with another layout. Build a different building from it too.`,
    cathedral: () => `Spend 3 coins to keep it, or it becomes ${bName(pend.civic)}.${coins}`,
    treasury: () => "Your chest is full. Construct a free Cottage on any empty square.",
    semaphore: () => `Place a second ${resName(pend.resource)} on an empty square for a coin.`,
  }[f.kind]?.() ?? "";
  const head = turnRow(art, `${esc(title)}.`, `${esc(ask)} ${stage}`);
  let body = "";
  if (!pending) {
    if (f.stage === "building") body += chipRow(f.options);
    else if (f.stage === "choose") body += `<div class="tt-names pick">${choiceBlocks(f.options, "tsel")}</div>`;
    else if (f.stage === "coins") body += `<div class="tt-generic coins-pick">${f.options.map((n) => `<button type="button" class="d-btn" data-act="tsel" data-field="coins" data-val="${n}">${n === "0" ? "Spend nothing" : `Spend ${n}`}</button>`).join("")}</div>`;
    else if (f.stage === "ready") body += `<div class="tt-generic"><button type="button" class="d-btn d-go" data-act="ready">${esc(actionText(f.ready))}</button></div>`;
  }
  const extras = (TASK_FLOWS[f.kind].extra ?? []).filter((t) => legalOf(t).length);
  const foot = extras.map((t) => `<button type="button" data-act="act" data-i="${S.legal.findIndex((a) => a.type === t)}"${t === "cathedralPay" ? ' class="tt-primary"' : ""}>${SKIP_LABEL[t]}</button>`).join("");
  return { head, body, foot };
}
const TASK_ART = { guild: "architects_guild", grove: "grove_university", opaleyePick: "opaleyes_watch", opaleyePlace: "opaleyes_watch", petal: "petal_promenade", masonsSpend: "masons_guild", masons: "masons_guild", prism: "prism_forge", cathedral: "cathedral", treasury: "treasury_okaver", semaphore: "southern_semaphore" };

// ---------- confirm bar, placed beside the click that made the choice ----------
const heldText = (choose) => (choose === undefined ? "" : ` holding ${[].concat(choose).map((r) => esc(resName(r))).join(" and ")}`);
const offerOf = (a) => (G().pending?.oddity ?? []).find((o) => o.from === a.from && eq(o.shop, a.shop));
// The piece a waiting action would add to your town, drawn as a ghost until you confirm.
function ghostFor(a) {
  if (!a) return null;
  const pend = G().pending;
  if (a.type === "place") {
    const cell = cellOfPlace(a), res = a.via === "coin" || a.via === "factory" ? a.resource : G().named ?? a.resource ?? a.card;
    return cell && a.via !== "bondmaker" ? { kind: "cube", res: a.swap ? a.swap.resource : res, at: cell } : cell ? { kind: "cell", at: cell } : null;
  }
  if (a.type === "oddityTake") return { kind: "cube", res: offerOf(a)?.resource ?? "wood", at: a.cell };
  if (a.type === "semaphorePlace") return { kind: "cube", res: pend.resource, at: a.cell };
  if (a.type === "petalMark") return { kind: "cell", at: a.cell };
  if (a.type === "build" || a.type === "prismBuild") return { kind: "building", id: a.building, at: a.at, cells: a.cells };
  const id = a.building ?? { treasuryBuild: "cottage", opaleyePlace: pend?.building, cathedralSwap: pend?.civic }[a.type];
  return id && a.cell ? { kind: "building", id, at: a.cell, cells: [a.cell] } : null;
}
// One line saying what an action does, for the confirm bar and the buttons that pick it.
function actionText(a) {
  const pend = G().pending, at = a.cell ?? a.at;
  switch (a.type) {
    case "build": case "prismBuild": return `Build ${bName(a.building)}${heldText(a.choose)}`;
    case "guildReplace": return `Replace ${bName(me().grid[a.cell[0]][a.cell[1]]?.building)} with ${bName(a.building)}${heldText(a.choose)}`;
    case "grovePlace": case "masonsPlace": return `Place ${bName(a.building)}${heldText(a.choose)} free on ${cellText(at)}`;
    case "opaleyePlace": return `Place ${bName(pend.building)}${heldText(a.choose)} on ${cellText(at)}`;
    case "treasuryBuild": return `Construct a free ${bName("cottage")} on ${cellText(at)}`;
    case "cathedralSwap": return `Turn the Cathedral into ${bName(pend.civic)}${heldText(a.choose)}${eq(at, pend.cell) ? "" : ` on ${cellText(at)}`}`;
    case "semaphorePlace": return `Place a second ${resName(pend.resource)} on ${cellText(at)}, +1 coin`;
    case "petalMark": return `Put a Petal Promenade coin on ${cellText(at)}`;
    case "oddityTake": return `Take ${resName(offerOf(a)?.resource)} from ${nameOf(a.from)}'s Oddity Shop onto ${cellText(at)}, +1 coin`;
    default: return describeAction(a);
  }
}
function placeBar() {
  const bar = $(".d-confirm");
  if (!pending) { bar.hidden = true; return; }
  const a = pending.action, g = G();
  let html;
  if (a.type === "place") {
    const res = a.swap ? g.named : a.via === "coin" || a.via === "factory" ? a.resource : g.named ?? a.resource ?? a.card;
    const cell = cellOfPlace(a);
    const how = a.via === "coin" ? "Spend a coin to place" : a.via === "factory" ? "Factory: place" : a.via === "warehouse" ? (a.swap ? `Swap ${esc(resName(a.swap.resource))} out and store ${esc(resName(res))}, placing it` : "Store") : "Place";
    const text = a.via === "warehouse" && !a.swap ? `Store ${esc(resName(res))} in the Warehouse?`
      : a.via === "cavern" ? `Set ${esc(resName(res))} aside in the Cavern?`
      : a.via === "oddity" ? `Store ${esc(resName(res))} on your Oddity Shop?`
      : a.via === "museum" ? `Return ${esc(resName(res))} to the supply for 1 coin?`
      : a.via === "bondmaker" ? `Put ${esc(resName(res))} on your Cottage on ${cellText(cell)}?`
      : `${how}${a.swap ? "" : " " + esc(resName(res))} on ${cellText(cell)}?`;
    html = `<span class="d-what-cube">${cubeHTML(a.swap ? a.swap.resource : res)}</span><span>${text}</span>`;
  } else {
    const ghost = ghostFor(a);
    const art = ghost?.kind === "building" ? `<span class="d-what-art">${modelImg(ghost.id)}</span>` : ghost?.kind === "cube" ? `<span class="d-what-cube">${cubeHTML(ghost.res)}</span>` : "";
    html = `${art}<span>${esc(actionText(a))}?</span>${a.type === "build" || a.type === "prismBuild" ? patternHTML(CARDS[a.building]) : ""}`;
  }
  $('[data-d="what"]').innerHTML = html;
  bar.hidden = false;
  const host = $("#stage"), R = host.getBoundingClientRect(), w = bar.offsetWidth, h = bar.offsetHeight, M = 8, OFF = 16;
  let x, y;
  if (pending.pos) {
    const px = pending.pos.x - R.left, py = pending.pos.y - R.top;
    x = px + OFF; y = py + OFF;
    if (x + w > R.width - M) x = px - OFF - w;
    if (y + h > R.height - M) y = py - OFF - h;
  } else {
    const at = a.at ?? cellOfPlace(a) ?? a.cell, t = at && glade.tileXY(at[0], at[1]);
    if (t) { const px = t.x - R.left, py = t.y - R.top; x = px - w / 2; y = py - h - 26; if (y < M) y = py + 26; } else { x = (R.width - w) / 2; y = R.height - h - 16; }
  }
  bar.style.left = `${Math.round(clamp(x, M, Math.max(M, R.width - w - M)))}px`;
  bar.style.top = `${Math.round(clamp(y, M, Math.max(M, R.height - h - M)))}px`;
}

// ---------- monument pick: both dealt monuments, big, over the table ----------
function renderPick() {
  const g = G(), box = $(".tt-pick");
  if (g.phase !== "setup") { box.hidden = true; box.innerHTML = ""; return; }
  const keep = legalOf("keepMonument"), waiting = g.order.filter((id) => g.players[id].status !== "left" && !g.players[id].monument);
  const html = keep.length
    ? `<h2>Keep one monument</h2><p>You were dealt two. Keep one in secret and build it like any other building. The other goes back to the box.</p><div class="pick-cards">${keep.map((a) => { const c = CARDS[a.monument]; return `<article class="pick-card" data-tip="${a.monument}"><div class="pick-art">${modelImg(a.monument)}</div><h3>${esc(bName(a.monument))}${c.pack === "fortune" ? " <em>Fortune</em>" : ""}</h3>${patternHTML(c)}<p class="pick-score">${esc(c.scoring)}</p>${c.clarification ? `<p class="pick-clar"><b>Rulebook</b> ${esc(c.clarification)}</p>` : ""}<button type="button" class="btn primary" data-act="keep" data-m="${a.monument}">Keep ${esc(bName(a.monument))}</button></article>`; }).join("")}</div>`
    : `<h2>Waiting for others to choose</h2><p>Your monument is kept. Round 1 starts when everyone has chosen.</p><ul class="pick-wait">${g.order.map((id) => `<li>${dot(id)}<b>${esc(nameOf(id))}</b><small>${waiting.includes(id) ? "choosing…" : "ready"}</small></li>`).join("")}</ul>`;
  if (box.innerHTML !== html) box.innerHTML = html;
  box.hidden = false;
}
addEventListener("resize", () => { if (S?.phase === "game") placeBar(); });

// ---------- gazette and chat ----------
const WHY = { round: "for building twice", mine: "from the Mine", root_cellar: "from the Root Cellar", statue: "from the Statue", gamblers_den: "at the Gamblers' Den", teahouse: "from the Teahouse", museum: "from the Museum", oddity_shop: "from an Oddity Shop", jeweler: "from a Jeweler", caterinas_grotto: "from Caterina's Grotto", petal_promenade: "from the Petal Promenade", southern_semaphore: "from the Semaphore", shrine_windseed: "from the Windseed Shrine", change: "to change a resource", estival_festival: "on Estival Festival", masons_guild: "on Masons' Guild", cathedral: "on the Cathedral" };
const VIA = { coin: "(coin)", factory: "(Factory)", warehouse: "into the Warehouse", cavern: "in the Cavern", oddity: "on an Oddity Shop", museum: "back to the supply", bondmaker: "on a Cottage", semaphore: "again (Semaphore)", oddityTake: "from an Oddity Shop" };
const HOW = { grove: "free (Grove University)", masons: "free (Masons' Guild)", opaleye: "from Opaleye's Watch", treasury: "free (Treasury)", prism: "with the Prism Forge", cathedral: "in the Cathedral's place" };
function logLine(e) {
  const w = e.player ? who(e.player) : "";
  switch (e.type) {
    case "name": return `${w} ${verb(e.player, "name", "names")} ${esc(resName(e.resource))}`;
    case "place": return `${w} ${verb(e.player, "place", "places")} ${esc(resName(e.resource))}${VIA[e.via] ? ` ${VIA[e.via]}` : e.via && e.via !== "normal" ? ` (${esc(e.via)})` : ""}`;
    case "build": return CARDS[e.building]?.monument ? `<span class="gz-mon">${w} ${verb(e.player, "complete", "completes")} the monument ${esc(bName(e.building))}!</span>` : `${w} ${verb(e.player, "build", "builds")} ${esc(bName(e.building))}${HOW[e.how] ? ` ${HOW[e.how]}` : ""}`;
    case "replace": return `${w} ${verb(e.player, "swap", "swaps")} in ${esc(bName(e.building))}`;
    case "complete": return `${w}${e.player === S.youId ? "r" : "'s"} town is complete`;
    case "coin": return `${w} ${verb(e.player, "gain", "gains")} ${e.amount > 1 ? `${e.amount} coins` : "a coin"}${WHY[e.why] ? ` ${WHY[e.why]}` : ""}`;
    case "spend": return `${w} ${verb(e.player, "spend", "spends")} ${e.amount} coin${e.amount === 1 ? "" : "s"}${WHY[e.why] ? ` ${WHY[e.why]}` : ""}`;
    case "lose": return `${w} ${verb(e.player, "lose", "loses")} ${e.amount} coin${e.amount === 1 ? "" : "s"} to the Parsonage`;
    case "opaleyePick": return `${w} ${verb(e.player, "put", "puts")} ${esc(bName(e.building))} on Opaleye's Watch`;
    case "opaleye": return `${w} ${verb(e.player, "claim", "claims")} ${esc(bName(e.building))} from Opaleye's Watch`;
    case "cathedralSwap": return `${w}'${e.player === S.youId ? "re" : "s"} Cathedral becomes ${esc(bName(e.building))}`;

    case "left": return `${w} ${verb(e.player, "were", "was")} removed from the game`;
    case "end": return "The game ends";
    default: return `${w} ${esc(String(e.type).replace(/_/g, " "))}`.trim();
  }
}
let logHtml = "";
function renderLog() {
  const html = G().log.slice(-40).map((e) => `<li>${logLine(e)}</li>`).join("");
  if (html !== logHtml) { logHtml = html; $('[data-k="log"]').innerHTML = html; }
  fitLog(); renderChat();
}
const LOG_LINE = 17;
function fitLog() {
  const list = $('[data-k="log"]');
  if (list.hidden) return;
  const n = Math.max(1, Math.floor(list.clientHeight / LOG_LINE)), items = [...list.children];
  items.forEach((li, i) => { li.hidden = i < items.length - n; });
}
new ResizeObserver(() => fitLog()).observe($('[data-k="log"]'));
function renderChat() {
  const list = $("#chatList"), msgs = S?.chat ?? [];
  list.innerHTML = msgs.map((m) => `<li><b style="color:${esc(S.players[m.p]?.color ?? "#ccc")}">${esc(S.players[m.p]?.name ?? "?")}</b> ${esc(m.text)}</li>`).join("");
  if (tab === "chat") { chatSeen = msgs.at(-1)?.id ?? 0; list.scrollTop = list.scrollHeight; }
  const unread = tab === "chat" ? 0 : msgs.filter((m) => m.id > chatSeen && m.p !== S.you).length;
  const badge = $("#chatBadge"); badge.hidden = !unread; badge.textContent = unread;
}
function setTab(t) {
  tab = t;
  $$(".tabs [role=tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === t)));
  $('[data-k="log"]').hidden = t !== "log"; $("#chat").hidden = t !== "chat";
  if (t === "chat") { $("#chatInput").focus(); renderChat(); } else fitLog();
}
$$(".tabs [role=tab]").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
$("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const t = $("#chatInput").value.trim(); if (t) send({ type: "chat", text: t }); $("#chatInput").value = ""; });

// ---------- end of game ----------
function renderEnd() {
  const g = G(), modal = $(".tt-modal");
  if (g.phase !== "ended") { modal.hidden = true; return; }
  if (endShown) { return; }
  endShown = true;
  const res = g.result;
  modal.innerHTML = `<div class="tt-modal-card"><h2>${res.winners.map((id) => esc(P(id)?.name ?? "")).join(" and ")} ${res.winners.length > 1 ? "share" : "takes"} the crown</h2><div class="tt-tally">${res.ranking.map((id) => {
    const sc = res.scores[id];
    const lines = sc.rows.filter((r) => r.vp).map((r) => `${esc(bName(r.id))} ${r.vp > 0 ? "+" : ""}${r.vp}`);
    if (sc.coinVp) lines.push(`Coins +${sc.coinVp}`);
    return `<div class="tt-tally-row${res.winners.includes(id) ? " win" : ""}"><b>${dot(id)}${esc(nameOf(id) === "You" ? `You (${P(id).name})` : nameOf(id))}${res.left?.includes(id) ? '<em class="away left">left</em>' : ""}</b><span class="tt-tally-total">${sc.total} VP</span><small>${lines.join(", ") || "no scoring buildings"}. Bare squares ${sc.emptyPenalty}.</small></div>`;
  }).join("")}</div><div class="modal-foot">${S.isHost ? '<button type="button" data-act="rematch" class="tt-primary">Play again</button>' : '<span class="wait">The host can start a new game.</span>'}<button type="button" data-act="closeend">View the towns</button></div></div>`;
  if (!endDismissed) { modal.hidden = false; sfx("fanfare"); }
}

// ---------- input ----------
document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-act]");
  if (!t) return;
  const act = t.dataset.act, pos = ev.detail > 0 ? { x: ev.clientX, y: ev.clientY } : null;
  if (t.matches("button, a") && t.closest("#game, #lobby, #home, #modal, #kickbox") === null) return;
  switch (act) {
    case "copy": return copyInvite(t);
    case "sound": window.toggleSound(); return syncSound();
    case "rules": return openModal(RULES);
    case "close": return closeModal();
    case "charterMode": if (S?.isHost) send({ type: "opts", opts: { charter: t.dataset.mode } }); return;
    case "charterRoll": if (S?.isHost) send({ type: "charterRoll" }); return;
    case "charterPick": if (S?.isHost) send({ type: "charterPick", building: t.dataset.b }); return;
    case "charterEdit": charterOpen = true; return renderCharterEditor();
    case "charterClose": return closeModal();
    case "retake": closeModal(); return connect();
    case "leave": return openModal(`<h2>Leave the table?</h2><p>${S?.phase === "lobby" ? "You will give up your seat." : "Your seat stays reserved. Use the invite link in this browser to return."}</p><div class="modal-foot"><button class="btn" data-act="close">Stay</button><button class="btn primary" data-act="leaveok">Leave</button></div>`);
    case "leaveok": if (S?.phase === "lobby") { send({ type: "leave" }); store.del(seatKey(room)); } location.href = "/"; return;
    case "remove": { const p = S.players[+t.dataset.i]; return openModal(`<h2>Remove ${esc(p.name)}?</h2><p>They lose their seat and can rejoin with the invite link.</p><div class="modal-foot"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="removeok" data-i="${t.dataset.i}">Remove</button></div>`); }
    case "removeok": send({ type: "remove", index: +t.dataset.i }); return closeModal();
    case "nudge": return send({ type: "nudge" });
    case "kick": return send({ type: "kick", target: t.dataset.id });
    case "kickvote": return send({ type: "kickvote", vote: +t.dataset.vote, choice: t.dataset.choice });
    case "rematch": return send({ type: "rematch" });
    case "tally": endShown = false; endDismissed = false; return renderEnd();
    case "closeend": endDismissed = true; $(".tt-modal").hidden = true; return;
    case "town": glade.setView(t.dataset.town); return renderAll();
    case "keep": return play({ type: "keepMonument", monument: t.dataset.m });
    case "name": return play({ type: "name", resource: t.dataset.val });
    case "act": return play(S.legal[+t.dataset.i]);
    case "route": ui.route = t.dataset.route; ui.sel = {}; return autoReady(pos);
    case "sel": ui.sel[t.dataset.field] = t.dataset.val; return autoReady(pos);
    case "pickchoose": ui.choose = t.dataset.val; return autoReady(pos);
    case "tsel": ui.sel[t.dataset.field ?? "choose"] = t.dataset.val; return autoReady(pos);
    case "offer": ui.sel.offer = t.dataset.val; return renderAll();
    case "ready": { const f = flow(); if (f?.stage === "ready") setPending(f.ready, pos); return; }
    case "chip": if (!t.closest("#game")) return; if (glade.viewing !== S.youId) glade.setView(S.youId); return chooseBuilding(t.dataset.b, pos);
    case "done": return play({ type: "done" });
    case "finish": return play({ type: "finishTown" });
    case "cancel": return cancelFlow();
    case "confirm": return confirmPending();
    case "undo": return undoPending();
  }
});
document.addEventListener("change", (e) => {
  const o = e.target.closest("[data-opt]");
  if (o && S?.isHost) send({ type: "opts", opts: { ...S.opts, [o.dataset.opt]: o.checked } });
});
$("#startBtn").addEventListener("click", () => send({ type: "start" }));
$("#removedHome").addEventListener("click", () => store.del(seatKey(room)));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#modal").hidden && S?.phase !== "game") return closeModal();
  if (!S || S.phase !== "game") return;
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[role=button][data-act]")) { e.preventDefault(); e.target.click(); return; }
  if (e.key === "Enter" && pending && !e.target.closest("button, select, input, a, textarea")) { e.preventDefault(); confirmPending(); }
  else if (e.key === "Escape") { if (!$("#modal").hidden) closeModal(); else cancelFlow(); }
  else if (e.key === " " && e.target === document.body && G().pending?.kind === "build" && !pending) { e.preventDefault(); play({ type: "done" }); }
});
setInterval(() => { if (S?.phase === "game" && S.nudge && Date.now() - nudgeAt > 2000 && Date.now() - nudgeAt < 2300) renderStand(); }, 300);

// The stage holds the 3D canvas and the confirm bar; both exist before the first game frame.
$("#stage").insertAdjacentHTML("beforeend", `
  <div class="d-dof" aria-hidden="true"></div>
  <div class="d-dof d-dof-low" aria-hidden="true"></div>
  <div class="tt-pick" role="dialog" aria-label="Choose your monument" hidden></div>
  <div class="d-confirm" role="group" aria-label="Confirm your move" hidden>
    <span class="d-confirm-what" data-d="what"></span>
    <button type="button" class="d-btn d-go" data-act="confirm">Confirm <kbd>Enter</kbd></button>
    <button type="button" class="d-btn" data-act="undo">Undo <kbd>Esc</kbd></button>
  </div>`);
{
  const canvas = document.createElement("canvas"); canvas.id = "glade"; $("#stage").prepend(canvas);
}
window.__tt = { send, onEvents, push: onState, get S() { return S; }, get glade() { return glade; }, get pending() { return pending; }, get ui() { return ui; }, flow: () => flow() };
boot();
