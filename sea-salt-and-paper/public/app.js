// Sea Salt & Paper — table client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let lastNudge = 0, nudgeAt = 0;
let S = null, ws = null, seat = null, lastSeq = 0, first = true, sel = [], keepId = null, retry = 0, modalKind = "", dismissed = "", prevHand = new Set(), prevTops = [null, null], pileMoves = false;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

// ---------- seat & connection ----------
const seatKey = (code) => "ssp-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`);
  ws.onopen = () => { retry = 0; };
  ws.onmessage = (e) => { if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "error") toast(m.message, "bad"); };
  ws.onclose = (e) => { if (e.code === 4001) return toast("This seat was opened in another tab.", "bad"); setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 25000);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };
async function boot() {
  await Themes.init();
  syncHubSettings();
  Themes.onchange = () => { syncHubSettings(); render(); if (modalKind === "settings") openModal("settings", settingsHTML()); };
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  show("home"); $("#nameInput").value = localStorage.getItem("ssp-name") || ""; $("#codeInput").value = room; syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join table" : "Create table"; };
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeatBtn(); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  $("#homeErr").textContent = "";
  if (code && code.length !== 4) return ($("#homeErr").textContent = "Room codes are 4 letters.");
  localStorage.setItem("ssp-name", name); $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; }

// ---------- state ----------
const me = () => S.players[S.you];
const myTurn = () => S.phase === "play" && S.turn === S.you;
const pname = (i) => (i === S.you ? "You" : esc(S.players[i].name));
function duoKind(a, b) {
  if (!a || !b) return null;
  const pair = (x, y) => (a.t === x && b.t === y) || (a.t === y && b.t === x);
  if (a.t === b.t && ["crab", "boat", "fish"].includes(a.t)) return a.t;
  if (pair("shark", "swimmer")) return "shark";
  if (S.options?.salt && pair("swimmer", "jellyfish")) return "jellyfish";
  if (S.options?.salt && pair("lobster", "crab")) return "lobster";
  if (S.myEffects?.includes("rodeo") && a.t === b.t && (a.t === "swimmer" || a.t === "shark")) return a.t === "swimmer" ? "rodeoSwim" : "rodeoShark";
  return null;
}
// A selection of 2 cards (a duo) or 3 (a duo plus a starfish, with Extra Salt).
function selectionKind() {
  const hand = me().hand ?? [], cards = sel.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
  if (cards.length === 2) return { kind: duoKind(cards[0], cards[1]), trio: false };
  if (cards.length === 3 && S.options?.salt) {
    const star = cards.find((c) => c.t === "starfish"); if (!star) return null;
    const rest = cards.filter((c) => c !== star);
    return { kind: duoKind(rest[0], rest[1]), trio: true };
  }
  return null;
}
const DUO_TEXT = { crab: ["Play crab duo", "search a discard pile"], boat: ["Play boat duo", "take another turn"], fish: ["Play fish duo", "draw from the deck"], shark: ["Play shark + swimmer", "steal a card"],
  jellyfish: ["Play swimmer + jellyfish", "sting your opponents"], lobster: ["Play lobster + crab", "look at the top 5 cards"], rodeoSwim: ["Play swimmer pair", "look at a hand and swap a card"], rodeoShark: ["Play shark pair", "steal a played pair"] };
const duoText = (kind) => { const fx = S.myEffects ?? [], t = DUO_TEXT[kind]; if (!t) return t; if (kind === "crab" && fx.includes("hermit")) return [t[0], "take one card from each discard pile"]; if (kind === "fish" && fx.includes("sunfish")) return [t[0], "draw two cards from the deck"]; return t; };
function onState(next) {
  const prev = S;
  S = next;
  const hand = S.you >= 0 ? me().hand ?? [] : [];
  sel = sel.filter((id) => hand.some((c) => c.id === id));
  if (!myTurn() || S.step !== "play") sel = [];
  if (S.step !== "keep") keepId = null;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to === S.you) {
      sfx("nudge");
      toast(`🔔 <b>${esc(S.players[S.nudge.from]?.name ?? "Someone")}</b> rang the ship's bell${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""} — your move!`);
      const g = $("#game"); g.classList.remove("rock"); void g.offsetWidth; g.classList.add("rock");
    } else sfx("nudgeSoft");
  }
  lastNudge = nid;
  const evs = S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  // A discard pile's new top card animates in only for the player whose move put it there (and at the
  // start of a round). Everyone else's table just updates.
  pileMoves = !first && evs.some((e) => e.by === S.you || e.t === "round");
  render();
  if (!first) {
    // In the same task as the render, so a card that is about to fly is hidden before it is painted.
    Themes.kit()?.onEvents?.(evs, S);
    play(evs);
    if (prev && !(prev.phase === "play" && prev.turn === prev.you) && myTurn()) sfx("turn", 500);
  }
  first = false;
  prevHand = new Set(hand.map((c) => c.id));
  prevTops = S.discards.map((d) => d.top?.id ?? null);
}
function play(evs) {
  let delay = 0;
  for (const e of evs) { setTimeout(() => playOne(e), delay); delay += 320; }
}
function playOne(e) {
  const who = e.by != null ? pname(e.by) : "";
  switch (e.t) {
    case "drawDeck": sfx("card"); break;
    case "keep": case "takeDiscard": sfx(e.t === "keep" ? "discard" : "card"); break;
    case "duo": { sfx("duo"); const pair = DUO_TEXT[e.kind][0].replace(/^Play s/, "S"); banner(CARD_INFO[e.kind] ? CARD_INFO[e.kind][0] + " duo!" : pair + "!", `${who} — ${DUO_TEXT[e.kind][1]}`); break; }
    case "fishDraw": sfx("card"); if (prevEvent(e)?.t === "fishDraw") fxToast(e, "sunfish", "drew two cards from the deck"); break;
    case "crabTake": sfx("card"); toast(`${who} took a card from a discard pile.`); break;
    case "steal": { sfx("steal"); shake(e.from); const cn = e.card ? `<b>${esc(CARD_INFO[e.card.t][0])}</b>${COLORS[e.card.c] ? ` (${esc(COLORS[e.card.c][1].toLowerCase())})` : ""}` : "a card"; if (e.from === S.you) toast(`🦈 ${who} stole your ${cn}!`, "bad"); else if (e.by === S.you) toast(`You stole ${cn} from ${pname(e.from)}.`); else toast(`${who} stole a card from ${pname(e.from)}!`, "bad"); break; }
    case "stealAim": sfx("duo"); if (e.from === S.you) toast(`${who} ${e.by === S.you ? "are" : "is"} choosing a card from your hand — shuffle it!`, "bad"); break;
    case "shuffle": sfx("shuffle"); document.querySelectorAll(".fan .fancard").forEach((c, k) => c.animate([{ translate: "0 0" }, { translate: `${(k - 3) * -22}px -40px`, offset: 0.3 }, { translate: `${(k - 3) * 18}px -10px`, offset: 0.6 }, { translate: "0 0" }], { duration: 600, delay: k * 25, easing: "cubic-bezier(.4,0,.2,1)" })); break;
    case "extraTurn": toast(`${who} sail${e.by === S.you ? "" : "s"} on — another turn.`); break;
    case "stop": sfx("stop"); banner("STOP!", `${who} end${e.by === S.you ? "" : "s"} the round`); break;
    case "lastChance": sfx("lastChance"); banner("Last chance!", `${who} bet${e.by === S.you ? "" : "s"} — everyone else gets one more turn`); break;
    case "roundEnd": if (e.type === "void") { sfx("void"); } else { sfx("win"); confetti(); } break;
    case "mermaids": sfx("win"); banner(e.n === 3 ? "Three mermaids!" : "Four mermaids!", `${who} win${e.by === S.you ? "" : "s"} the game${e.n === 3 ? ` · ${evn("mermaids3")}` : ""}`); confetti(); break;
    case "round": banner("Round " + e.n, e.event ? `Event: ${S.eventInfo[e.event].name}` : "Shuffle up and deal", true); sfx("fold"); break;
    case "sting": sfx("steal"); if (e.who.includes(S.you)) toast(`🪼 ${who} stung you: next turn you can only draw the top card.`, "bad"); else banner("Sting!", `${who} played a jellyfish`); break;
    case "drawTop": sfx("card"); break;
    case "lobsterTake": sfx("card"); break;
    case "hermitTake": sfx("card"); if (prevEvent(e)?.t !== "hermitTake") fxToast(e, "hermit", "took the top card of each discard pile"); break;
    case "angelTake": sfx("card"); fxToast(e, "angelfish", "took a discard of the matching colour"); break;
    case "dolphins": sfx("card"); fxToast(e, "dolphins", "discarded a collection card and drew a bonus card"); break;
    case "swapDone": sfx("steal"); shake(e.from); fxToast(e, "rodeo", `swapped a card with ${e.from === S.you ? "you" : pname(e.from)}`, e.from === S.you ? "bad" : ""); break;
    case "swapSkip": fxToast(e, "rodeo", "looked at a hand and kept their cards"); break;
    case "pairSteal": sfx("steal"); shake(e.from); fxToast(e, "rodeo", `took a played pair from ${e.from === S.you ? "you" : pname(e.from)}`, "bad"); break;
    case "reef": sfx("fold"); fxToast(e, "reef", "hid a shell in the coral reef — immune to attacks"); break;
    case "eventWon": sfx("fold"); flyEvent(e); toast(`<b>${evn(e.event)}</b> goes to ${e.by === S.you ? "you" : who} (${S.eventInfo[e.event].award} points). Its rule now applies to ${e.by === S.you ? "you" : "them"}.`); break;
    case "eventLost": toast(`${who} ${e.by === S.you ? "lose" : "loses"} <b>${evn(e.event)}</b>.`); break;
    case "eventChoice": toast(`${who} already ${e.by === S.you ? "hold" : "holds"} an event card and ${e.by === S.you ? "choose" : "chooses"} which to keep.`); break;
    case "eventDiscard": toast(`<b>${evn(e.event)}</b> is discarded: tied for ${S.eventInfo[e.event].award} points.`); break;
  }
}
const evn = (k) => esc(S.eventInfo[k].name);
const prevEvent = (e) => S.events.find((x) => x.seq === e.seq - 1);
// An Extra Pepper rule just changed what happened: say which card did it.
function fxToast(e, key, what, kind = "") {
  if (S.event !== key && S.players[e.by]?.event !== key) return;
  toast(`<b>${evn(key)}</b>: ${e.by === S.you ? "you" : pname(e.by)} ${what}.`, kind);
}
// A won event card flies to its new holder: from the award line of the round results into their row
// when the results are open, otherwise from the table's event spot to their place at the table.
// Every seat sees it.
function flyEvent(e) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const inModal = !$("#modal").hidden && modalKind === "result";
  const to = inModal ? $(`.res[data-rp="${e.by}"] .evcard.held`) : e.by === S.you ? $("#played .evcard.held") : $(`.opp[data-p="${e.by}"] .evcard.held`);
  const from = (inModal ? $(".evaward .evcard") : $("#table .evpile")) ?? to;
  if (!to || !from) return;
  to.style.visibility = "hidden";
  // The result rows drop in one after another: measure once they have settled.
  setTimeout(() => {
    if (!to.isConnected) return;
    to.scrollIntoView({ block: "nearest" });
    flyFrom(from.getBoundingClientRect(), to);
  }, inModal ? 900 : 0);
}
function flyFrom(a, to) {
  const b = to.getBoundingClientRect();
  if (!b.width) { to.style.visibility = ""; return; }
  const g = to.cloneNode(true);
  g.classList.add("evflight");
  g.style.cssText = `position:fixed;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;margin:0;z-index:70;pointer-events:none`;
  g.style.visibility = "";
  document.body.append(g);
  const s = Math.max(a.width / b.width, 0.6), dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
  const lift = Math.min(0, a.top - b.top) - 60;
  const fly = g.animate([
    { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(-6deg)`, opacity: 0.4 },
    { transform: `translate(${dx * 0.5}px,${dy * 0.5 + lift}px) scale(${(s + 1) / 2 * 1.15}) rotate(4deg)`, opacity: 1, offset: 0.5 },
    { transform: "none", opacity: 1 },
  ], { duration: 1100, easing: "cubic-bezier(.3,.1,.25,1)", fill: "both" });
  const land = () => { to.style.visibility = ""; g.remove(); to.animate([{ transform: "scale(1.12)", outline: "4px solid var(--accent2)" }, { transform: "none", outline: "0px solid transparent" }], { duration: 700, easing: "ease-out" }); };
  Promise.race([fly.finished, new Promise((r) => setTimeout(r, 1800))]).then(land, land);
}

// ---------- effects ----------
function banner(big, small, calm) {
  const b = $("#banner");
  $("#bannerBig").textContent = big; $("#bannerSmall").innerHTML = small;
  b.hidden = false; b.classList.toggle("calm", !!calm); b.classList.remove("go"); void b.offsetWidth; b.classList.add("go");
  clearTimeout(banner.t); banner.t = setTimeout(() => { b.hidden = true; }, 1900);
}
function toast(msg, kind = "") {
  const t = document.createElement("div"); t.className = "toast " + kind; t.innerHTML = msg; $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), 3600); setTimeout(() => t.remove(), 4100);
}
function shake(i) { document.querySelector(`[data-p="${i}"]`)?.animate([{ transform: "none" }, ...[-8, 8, -8, 8, -8, 8].map((x) => ({ transform: `translateX(${x}px) rotate(${x / 8}deg)` })), { transform: "none" }], { duration: 600 }); }
function confetti() {
  const box = $("#confetti"), colors = Object.values(COLORS).map((c) => c[0]);
  for (let i = 0; i < 46; i++) {
    const s = document.createElement("i");
    s.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-delay:${Math.random() * 0.5}s;animation-duration:${1.8 + Math.random() * 1.4}s;--r:${Math.random() * 720 - 360}deg;--x:${Math.random() * 160 - 80}px`;
    box.append(s); setTimeout(() => s.remove(), 3800);
  }
}

// ---------- render ----------
// Replace a region's markup only when it changed: rebuilding unchanged card art on every update cost
// whole frames and replayed entry animations on every seat.
function put(el, html) { if (el.__html !== html) { el.__html = html; el.innerHTML = html; } }
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); if (modalKind !== "settings") closeModal(); return; }
  show("game");
  $("#roomTag").textContent = `Room ${S.code} · round ${S.round} · first to ${S.target}`;
  put($("#score"), S.players.map((p, i) => `<div class="srow ${i === S.you ? "me" : ""}"><span>${pname(i)}${p.online ? "" : " <em>(away)</em>"}${p.event ? ` <i class="evchip" title="${esc(S.eventInfo[p.event].text)}">${esc(S.eventInfo[p.event].name)}</i>` : ""}${p.reef ? ` <i class="evchip reef" title="Shell in the coral reef: immune to attacks">reef</i>` : ""}</span><b>${p.score}</b><div class="bar"><i style="width:${Math.min(100, (p.score / S.target) * 100)}%"></i></div></div>`).join(""));
  put($("#opps"), S.players.map((p, i) => (i === S.you ? "" : oppHTML(p, i))).join(""));
  renderTable(); renderHand(); renderActions(); renderLog(); renderModal();
  requestAnimationFrame(() => fitNames());
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--pc:${p.color}"><i>${esc(p.name[0].toUpperCase())}</i>${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? "<span>Host</span>" : ""}</li>`).join("")
    + Array.from({ length: 4 - S.players.length }, () => '<li class="empty">Open seat</li>').join("");
  $("#lobbyTarget").textContent = S.target ? `With ${S.players.length} players, the first to ${S.target} points wins.` : "2 to 4 players.";
  $("#saltInput").checked = !!S.options?.salt; $("#pepperInput").checked = !!S.options?.pepper; $("#saltInput").disabled = $("#pepperInput").disabled = !S.isHost;
  $("#startBtn").hidden = !S.isHost; $("#startBtn").disabled = S.players.length < 2;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 2 ? "Share the invite to fill the table." : "Start when everyone is here.") : "Waiting for the host to start…";
}
function miniCards(cards) { return cards.map((c) => cardHTML(c, "mini")).join(""); }
// The Extra Pepper card a player holds, face up in front of them.
const heldHTML = (p) => (p.event ? eventHTML(p.event, S.eventInfo[p.event], "held") : "");
function oppHTML(p, i) {
  const active = S.phase === "play" && S.turn === i, caller = S.lastChance?.caller === i;
  const hand = p.hand ? `<div class="ohand open">${miniCards(p.hand)}</div>` : `<div class="ohand">${backHTML(p.handCount)}</div>`;
  return `<div class="opp ${active ? "turn" : ""} ${p.online ? "" : "off"}" data-p="${i}" style="--pc:${p.color}">
    <div class="oname"><i>${esc(p.name[0].toUpperCase())}</i>${esc(p.name)}${caller ? '<span class="flag">Last chance</span>' : ""}${S.stung?.includes(i) ? '<span class="flag">Stung</span>' : ""}${p.reef ? '<span class="flag">Reef</span>' : ""}${active ? '<span class="flag go">Playing</span>' : ""}<b>${p.score}</b></div>
    ${hand}<div class="oplayed">${heldHTML(p)}${p.played.map((d) => `<div class="duo">${miniCards(d)}</div>`).join("")}</div>
    <small>${p.handCount} card${p.handCount === 1 ? "" : "s"} in hand · ${p.played.length} duo${p.played.length === 1 ? "" : "s"}${p.hand ? ` · ${p.pts} pts` : ""}</small></div>`;
}
function renderTable() {
  const canDraw = myTurn() && S.step === "draw", stung = myTurn() && S.stung?.includes(S.you), crabPick = myTurn() && S.step === "crab" && S.crab.pile == null;
  const pile = (k) => {
    const d = S.discards[k], click = (canDraw && !stung && d.n) || (crabPick && d.n), fresh = pileMoves && d.top && d.top.id !== prevTops[k];
    return `<div class="pile ${click ? "can" : ""}" ${click ? `data-pile="${k}" role="button" tabindex="0"` : ""}>${d.top ? cardHTML(d.top, fresh ? "new" : "") : '<div class="card empty"></div>'}<small>${k ? "Right" : "Left"} discard · ${d.n}</small></div>`;
  };
  const deck = `<div class="pile deck ${S.deckCount <= 8 ? "low" : ""} ${canDraw && S.deckCount ? "can" : ""}" ${canDraw && S.deckCount ? 'data-act="drawDeck" role="button" tabindex="0"' : ""}><span class="back big"></span><b aria-hidden="true">${S.deckCount}<i>left</i></b><small>${stung ? "Stung: draw 1" : "Draw pile"}</small><span class="deckleft" aria-live="polite">${S.deckCount} card${S.deckCount === 1 ? "" : "s"} left</span></div>`;
  const ev = S.options?.pepper ? `<div class="pile evpile">${S.event ? eventHTML(S.event, S.eventInfo[S.event], "current") + `<span class="evcap">Applies to everyone this round · ${S.eventInfo[S.event].award === "most" ? "Highest" : "Lowest"} score keeps it</span>` : '<div class="evcard empty"><b>No event</b></div>'}<small>This round's event</small></div>` : "";
  put($("#table"), ev + pile(0) + deck + pile(1));
  $("#table").classList.toggle("withev", !!ev);
}
function renderHand() {
  if (S.you < 0) return;
  const p = me(), hand = p.hand ?? [], can = myTurn() && S.step === "play";
  put($("#handTitle"), `Your hand · <b>${p.pts}</b> point${p.pts === 1 ? "" : "s"}${p.pts >= S.threshold ? " — enough to end the round" : ""}`);
  put($("#hand"), hand.length ? hand.map((c) => cardHTML(c, `${sel.includes(c.id) ? "sel" : ""} ${!first && !prevHand.has(c.id) ? "new" : ""} ${can ? "can" : ""}`, can ? 'role="button" tabindex="0" data-hand="1"' : "")).join("") : '<p class="hint">No cards yet.</p>');
  layoutHand();
  put($("#played"), heldHTML(p) + (p.played.length ? p.played.map((d) => `<div class="duo">${miniCards(d)}</div>`).join("") : '<p class="hint">No duos yet.</p>'));
}
// The hand is one flat row of overlapping cards that stays inside its box. The card under the pointer,
// or with keyboard focus, opens and shows its whole face without the row growing. Where two whole
// cards fit with slivers beside them ("spread"), its column widens to a whole card and the others
// close up. Where they do not ("raise"), the row keeps an even spread, the open card is drawn on top,
// and the cards after it stack the other way so each still shows its right edge. Sizes come from a
// ResizeObserver, so laying out the hand never reads layout during a render.
let handWidth = 0, cardWidth = 177, cardHeight = 246, handGeom = null;
const handOpen = { pointer: -1, focus: -1 };
function layoutHand() {
  const el = $("#hand"), cards = el.querySelectorAll(":scope > .card"), n = cards.length;
  if (!n || !handWidth) { el.style.removeProperty("--cols"); handGeom = null; return; }
  const cw = cardWidth, gap = 10, sliver = 12, tilt = (2 * Math.PI) / 180;
  // Half the width an end card covers about its column's centre: tilted 2 degrees (Craft Table), grown
  // 5 percent by the hover lift, plus a margin. `room` is the width the columns may take.
  const reach = ((cw / 2) * Math.cos(tilt) + (cardHeight / 2) * Math.sin(tilt)) * 1.05 + 10;
  const room = Math.max(cw, handWidth - 2 * reach + cw), even = n > 1 ? Math.min(cw + gap, (room - cw) / (n - 1)) : 0, rest = even * 0.85;
  // The open column is exactly one card wide: a card opened from the right slides left by the open
  // column less a sliver, and any gap there would leave the pointer over nothing.
  const closed = n > 2 ? Math.min(cw + gap, (room - 2 * cw) / (n - 2)) : cw + gap;
  const mode = n > 1 && room >= 2 * cw && closed >= sliver ? "spread" : "raise";
  const step = mode === "spread" ? closed : even, wide = mode === "spread" ? Math.max(cw, closed) : even;
  const k = Math.min(handOpen.pointer >= 0 ? handOpen.pointer : handOpen.focus, n - 1), px = (v) => `${Math.max(0, v).toFixed(1)}px`;
  // The last card always shows whole, so opening it keeps the layout that widens the card before it,
  // and it does not slide out from under the pointer.
  const w = mode === "spread" && k === n - 1 ? n - 2 : k;
  const tracks = [...Array.from({ length: n - 1 }, (_, i) => px(k < 0 ? rest : i === w ? wide : step)), `${cw}px`];
  el.style.setProperty("--cols", tracks.join(" "));
  cards.forEach((c, i) => { c.style.zIndex = k < 0 ? "" : i === k ? n + 1 : i > k && mode === "raise" ? n - (i - k) : i + 1; });
  handGeom = { n, k, mode, cw, step, wide, rest, left: (handWidth - ((n - 2) * step + wide + cw)) / 2, restLeft: (handWidth - ((n - 1) * rest + cw)) / 2 };
}
// The topmost card at x (from the hand's left edge) in the layout with card k open (-1: at rest),
// read from the target layout rather than the animating one. Once card k opens under the pointer it
// stays the answer, so moving cards never re-target a still pointer and the hand cannot flicker.
function handCardAt(x, k) {
  const g = handGeom, idx = (v) => Math.max(0, Math.min(g.n - 1, Math.floor(v)));
  if (g.n === 1) return 0;
  if (k < 0) return idx((x - g.restLeft) / g.rest);
  if (g.mode === "spread" && k === g.n - 1) return x < g.left + (k - 1) * g.step + g.wide ? Math.min(k - 1, idx((x - g.left) / g.step)) : k;
  const at = g.left + k * g.step;
  if (x < at) return idx((x - g.left) / g.step);
  if (x <= at + g.cw) return k;
  return Math.max(k, g.mode === "raise" ? idx(k + Math.ceil((x - at - g.cw) / g.step)) : idx((x - g.left - g.wide + g.step) / g.step));
}
function openHandCard(which, k) { if (handOpen[which] !== k) { handOpen[which] = k; layoutHand(); } }
$("#hand").addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch" || !handGeom) return;
  const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
  // From rest, the card hit in the rest layout may sit elsewhere once open; settle on the card that is
  // under the pointer in its own open layout (two steps at most).
  let k = handGeom.k;
  for (let i = 0, next; i < 4 && (next = handCardAt(x, k)) !== k; i++) k = next;
  openHandCard("pointer", k);
});
$("#hand").addEventListener("pointerleave", () => openHandCard("pointer", -1));
$("#hand").addEventListener("focusin", (e) => { const c = e.target.closest(".card"); if (c) openHandCard("focus", [...$("#hand").children].indexOf(c)); });
$("#hand").addEventListener("focusout", (e) => { if (!e.currentTarget.contains(e.relatedTarget)) openHandCard("focus", -1); });
new ResizeObserver(([e]) => {
  const w = Math.floor(e.contentRect.width), cs = getComputedStyle(document.documentElement), cw = parseFloat(cs.getPropertyValue("--card-w")) || 177, ch = parseFloat(cs.getPropertyValue("--card-h")) || 246;
  // Next frame: re-laying out the hand changes its height, which would notify this observer again.
  if (w !== handWidth || cw !== cardWidth || ch !== cardHeight) { handWidth = w; cardWidth = cw; cardHeight = ch; requestAnimationFrame(() => { if (S && S.phase !== "lobby") layoutHand(); }); }
}).observe($("#hand"));
// The End turn bar is replaced only when it changes, so its pulse runs on without restarting.
function renderActions() { put($("#endbar"), turnHTML() ?? ""); }
function turnHTML() {
  const el = $("#actions"), t = $("#turnTitle"), st = $("#status");
  $("#turnCard")?.classList.remove("pulse");
  if (S.phase !== "play") { t.textContent = S.phase === "over" ? "Game over" : "Round over"; st.textContent = ""; el.innerHTML = '<button class="btn" data-act="showResult">Show results</button>' + (S.phase === "roundEnd" && !S.isHost ? nudgeHTML(S.players.findIndex((p) => p.host)) : ""); return; }
  if (!myTurn()) {
    t.textContent = S.step === "stealPick" && S.steal?.target === S.you ? `${S.players[S.turn].name} is stealing from you` : `${S.players[S.turn].name}'s turn`;
    st.textContent = S.lastChance ? `Last chance: ${S.players[S.lastChance.caller].name} bet on their hand.` : S.stung?.includes(S.you) ? "You were stung: next turn you can only draw the top card." : "Waiting…";
    el.innerHTML = S.you >= 0 ? nudgeHTML(S.turn) : ""; return;
  }
  const stung = S.stung?.includes(S.you);
  t.textContent = S.lastChance ? "Your last turn" : "Your turn";
  if (S.step === "draw") { st.textContent = stung ? "You were stung by a jellyfish: click the deck to draw its top card. That's all this turn." : "Take a card: click the deck to draw two and keep one, or take the top of a discard pile."; el.innerHTML = ""; $("#turnCard")?.classList.add("pulse"); return; }
  if (S.step !== "play") { st.textContent = "Finish your action."; el.innerHTML = ""; return; }
  const next = esc(S.players[(S.turn + 1) % S.players.length].name);
  // Ending the turn is the move left when no duo can be played from the hand (or you were stung):
  // then the button glows a soft red.
  const hand = me().hand ?? [], done = stung || !hand.some((a, i) => hand.some((b, j) => j > i && duoKind(a, b)));
  const endBtn = `<button class="btn endturn half ${done ? "done" : ""}" data-act="endTurn">End turn<small>pass to ${S.extraTurns ? "your extra turn" : next}</small></button>`;
  $("#turnCard")?.classList.add("pulse");
  if (stung) {
    st.textContent = "Stung: you cannot play cards or end the round this turn.";
    el.innerHTML = "";
    return `<button class="btn duo half" disabled>Play a duo<small>not while stung</small></button>${endBtn}`;
  }
  const k = selectionKind(), txt = k?.kind ? duoText(k.kind) : null;
  const canEnd = me().pts >= S.threshold && !S.lastChance, noStop = S.myEffects?.includes("diodon");
  const shells = (me().hand ?? []).filter((c) => c.t === "shell");
  const reef = S.myEffects?.includes("reef") && !me().reef && shells.length ? `<button class="btn" data-act="reef" data-id="${shells[0].id}">Hide a shell in the reef<small>immune to attacks · that shell scores 0</small></button>` : "";
  st.textContent = "Select two cards to play a duo" + (S.options?.salt ? " (add a starfish for a trio)" : "") + ", or end your turn." + (S.extraTurns ? ` You have ${S.extraTurns} extra turn${S.extraTurns > 1 ? "s" : ""} coming.` : "");
  el.innerHTML = `${S.lastChance ? "" : `<button class="btn" data-act="stop" ${canEnd && !noStop ? "" : "disabled"}>Stop<small>${noStop ? "Diodon Fish: only Last chance" : canEnd ? "everyone scores their cards now" : `needs ${S.threshold} points${S.myEffects?.includes("chest") ? " (Treasure Chest)" : ""}`}</small></button>
    <button class="btn" data-act="lastChance" ${canEnd ? "" : "disabled"}>Last chance<small>${canEnd ? "bet your hand stays the best" : `needs ${S.threshold} points`}</small></button>`}${reef}`;
  return `<button class="btn duo half" data-act="duo" ${txt ? "" : "disabled"}>${txt ? (k.trio ? "Play starfish trio" : txt[0]) : "Play a duo"}<small>${txt ? (k.trio ? "+2 points · no effect" : txt[1]) : sel.length >= 2 ? "those cards are not a duo" : "select two matching cards"}</small></button>${endBtn}`;
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/><path d="M2 21q2.5-2 5 0t5 0 5 0 5 0"/></svg>';
function nudgeHTML(w) {
  if (w < 0 || w === S.you) return "";
  const n = S.nudge, mine = n && n.from === S.you && n.to === w && Date.now() - nudgeAt < 2000;
  return `<button class="btn nudgebtn" data-act="nudge" title="Ring the ship's bell">${BELL}Nudge ${esc(S.players[w].name)}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${n.count}</span>` : ""}<small>ring the ship's bell</small></button>`;
}
function logLine(e) {
  const w = e.by != null ? `<b>${pname(e.by)}</b>` : "";
  switch (e.t) {
    case "drawDeck": return `${w} drew from the deck.`;
    case "keep": return `${w} discarded ${CARD_INFO[e.card.t][0]}.`;
    case "takeDiscard": return `${w} took ${CARD_INFO[e.card.t][0]} from a discard pile.`;
    case "duo": return `${w} played ${e.trio ? "a starfish trio" : "a duo"} (${(DUO_TEXT[e.kind]?.[0] ?? "").replace(/^Play /, "")}).`;
    case "crabTake": return `${w} searched a discard pile.`;
    case "steal": return `${w} stole ${e.card ? `<b>${esc(CARD_INFO[e.card.t][0].toLowerCase())}</b>` : "a card"} from ${pname(e.from)}.`;
    case "stealAim": return `${w} reached for ${pname(e.from)}'s hand.`;
    case "shuffle": return `${w} shuffled their hand.`;
    case "extraTurn": return `${w} took another turn.`;
    case "stop": return `${w} said <b>STOP</b>.`;
    case "lastChance": return `${w} called <b>LAST CHANCE</b>.`;
    case "roundEnd": return e.type === "void" ? "<b>The deck ran out — no one scores.</b>" : "<b>Round scored.</b>";
    case "round": return `<b>Round ${e.n} begins.</b>`;
    case "mermaids": return `${w} collected ${e.n === 3 ? "three" : "all four"} mermaids!`;
    case "sting": return `${w} stung ${e.who.map(pname).join(" & ") || "nobody"} with a jellyfish.`;
    case "drawTop": return `${w} was stung and drew the top card.`;
    case "lobsterTake": return `${w} looked at the top five cards and kept one.`;
    case "hermitTake": return `${w} took the top of a discard pile.`;
    case "swapDone": return `${w} swapped a card with ${pname(e.from)}.`;
    case "swapSkip": return `${w} looked at a hand without swapping.`;
    case "pairSteal": return `${w} stole a played pair from ${pname(e.from)}.`;
    case "reef": return `${w} hid a shell in the coral reef.`;
    case "angelTake": return `${w} took a matching discard (Angelfish).`;
    case "dolphins": return `${w} drew a bonus card (Dolphins).`;
    case "eventWon": return `${w} won <b>${esc(S.eventInfo[e.event].name)}</b> (${S.eventInfo[e.event].award} points) and keeps it in front of ${e.by === S.you ? "you" : "them"}.`;
    case "eventChoice": return `${w} must choose which event card to keep.`;
    case "eventLost": return `${w} lost <b>${esc(S.eventInfo[e.event].name)}</b>.`;
    case "eventDiscard": return `<b>${esc(S.eventInfo[e.event].name)}</b> was discarded (tie).`;
    default: return "";
  }
}
function renderLog() { $("#log").innerHTML = S.events.slice(-9).reverse().map(logLine).filter(Boolean).map((l) => `<li>${l}</li>`).join(""); }

// ---------- modals ----------
function openModal(kind, html) { modalKind = kind; put($("#modalCard"), html); $("#modal").hidden = false; }
function closeModal() { modalKind = ""; $("#modal").hidden = true; put($("#modalCard"), ""); }
function renderModal() {
  if (myTurn() && S.step === "keep") return openModal("keep", keepHTML());
  if (myTurn() && S.step === "crab" && S.crab.pile != null) return openModal("crab", crabHTML());
  if (myTurn() && S.step === "steal") return openModal("steal", stealHTML());
  if (S.step === "stealPick" && S.steal && (myTurn() || S.steal.target === S.you)) return openModal("steal", stealPickHTML());
  if (myTurn() && S.step === "lobster" && S.lobster) return openModal("lobster", `<h2>Lobster + crab</h2><p>The top five cards of the deck. Keep one; the rest are shuffled back.</p><div class="pickrow wrap">${S.lobster.map((c) => cardHTML(c, "can", `data-lobster="${c.id}" role="button" tabindex="0"`)).join("")}</div>`);
  if (myTurn() && S.step === "swap") return openModal("swap", swapHTML());
  if (myTurn() && S.step === "pairSteal") return openModal("pairSteal", `<h2>Shark pair</h2><p>Take a pair an opponent has played. It joins your played cards without its effect.</p>${S.pairTargets.map((i) => `<h3>${esc(S.players[i].name)}</h3><div class="pickrow wrap">${S.players[i].played.map((g, k) => (g.length === 2 ? `<button class="pairpick" data-pair="${i}:${k}">${miniCards(g)}</button>` : "")).join("")}</div>`).join("")}`);
  if (myTurn() && S.step === "angel") return openModal("angel", `<h2>The Angelfish</h2><p>Both discard piles show the same colour. Take one of them.</p><div class="pickrow">${S.discards.map((d, k) => `<button class="dpile" data-angel="${k}"><span class="dstack">${cardHTML(d.top)}</span><small>${k ? "Right" : "Left"} pile</small></button>`).join("")}</div>`);
  if (S.phase === "roundEnd" && S.eventChoice?.player === S.you) return openModal("eventChoice", `<h2>Choose your event card</h2><p>You can only keep one event card. Which one stays in front of you?</p><div class="pickrow">${S.eventChoice.cards.map((k) => `<button class="evpick" data-keepev="${k}">${eventHTML(k, S.eventInfo[k])}</button>`).join("")}</div>`);
  const key = S.phase + S.round;
  if ((S.phase === "roundEnd" || S.phase === "over") && dismissed !== key) return openModal("result", resultHTML());
  if (["keep", "crab", "steal", "result", "lobster", "swap", "pairSteal", "angel", "eventChoice"].includes(modalKind)) closeModal();
}
function keepHTML() {
  const empty = S.discards.map((d) => !d.n), forced = empty[0] !== empty[1] ? (empty[0] ? 0 : 1) : null;
  const other = keepId == null ? null : S.drawn.find((c) => c.id !== keepId);
  // The two discard piles as they look on the table; click one to drop the other card on it.
  const pile = (k) => {
    const d = S.discards[k], off = keepId == null || (forced != null && forced !== k);
    return `<button class="dpile ${off ? "off" : ""}" data-keep-pile="${k}" ${off ? "disabled" : ""} aria-label="Discard onto the ${k ? "right" : "left"} pile">
      <span class="dstack">${d.top ? cardHTML(d.top, "under") : '<span class="card empty"></span>'}${other && !off ? cardHTML(other, "ghost") : ""}</span>
      <small>${k ? "Right" : "Left"} pile · ${d.n} card${d.n === 1 ? "" : "s"}${forced === k ? " · must be filled" : ""}</small></button>`;
  };
  return `<h2>You drew two cards</h2><p>Keep one. The other goes face up on a discard pile${forced != null ? " — it must go on the empty one" : ""}.</p>
    <div class="keepwrap"><div class="keepcol"><h3>1 · Keep</h3><div class="pickrow">${S.drawn.map((c) => cardHTML(c, `can ${keepId === c.id ? "sel" : ""} ${keepId == null ? "new" : ""}`, `data-keep="${c.id}" role="button" tabindex="0"`)).join("")}</div></div>
    ${keepHandHTML()}
    <div class="keepdis"><h3>2 · Discard onto</h3><div class="pickrow piles">${pile(0)}${pile(1)}</div></div></div>
    <p class="hint">${keepId == null ? "Click the card you want to keep." : `Now click the pile where the ${CARD_INFO[other.t][0].toLowerCase()} goes.`}</p>`;
}
// Your hand inside the keep picker, so the two drawn cards can be compared with it.
function keepHandHTML() {
  const hand = me().hand ?? [];
  return `<div class="keephand"><h3>Your hand · ${me().pts} point${me().pts === 1 ? "" : "s"}</h3>${hand.length ? `<div class="keephand-row" style="--n:${hand.length}">${hand.map((c) => cardHTML(c)).join("")}</div>` : '<p class="hint">No cards yet.</p>'}</div>`;
}
let swapMine = null;
function swapHTML() {
  if (S.swap.target == null) return `<h2>Swimmer pair</h2><p>Choose whose hand to look at. You may then swap one of your cards with one of theirs.</p><div class="btnrow">${S.stealTargets.map((i) => `<button class="btn primary" data-swapto="${i}">${esc(S.players[i].name)}<small>${S.players[i].handCount} cards</small></button>`).join("")}</div>`;
  const them = S.players[S.swap.target];
  return `<h2>${esc(them.name)}'s hand</h2><p>${swapMine == null ? "First click one of your cards to give." : "Now click the card you want from their hand."}</p>
    <h3>Yours</h3><div class="pickrow wrap">${(me().hand ?? []).map((c) => cardHTML(c, `can ${swapMine === c.id ? "sel" : ""}`, `data-swapmine="${c.id}" role="button" tabindex="0"`)).join("")}</div>
    <h3>Theirs</h3><div class="pickrow wrap">${(S.swap.hand ?? []).map((c) => cardHTML(c, swapMine == null ? "" : "can", swapMine == null ? "" : `data-swaptheirs="${c.id}" role="button" tabindex="0"`)).join("")}</div>
    <div class="btnrow"><button class="btn ghost" data-act="swapSkip">Don't swap</button></div>`;
}
function crabHTML() {
  return `<h2>Crab duo</h2><p>Take any one card from this discard pile.</p><div class="pickrow wrap">${S.crab.cards.map((c) => cardHTML(c, "can", `data-crab="${c.id}" role="button" tabindex="0"`)).join("")}</div>`;
}
function stealHTML() {
  return `<h2>Shark + swimmer</h2><p>Choose whose hand to steal from. Their cards will be laid face down for you to pick one.</p><div class="btnrow">${S.stealTargets.map((i) => `<button class="btn primary" data-steal="${i}">${esc(S.players[i].name)}<small>${S.players[i].handCount} cards in hand</small></button>`).join("")}</div>`;
}
// The victim's hand, fanned out face down. The thief picks a card; the victim may shuffle.
function stealPickHTML() {
  const st = S.steal, thief = myTurn(), n = st.n, mid = (n - 1) / 2;
  const fan = Array.from({ length: n }, (_, k) => {
    const rot = (k - mid) * Math.min(9, 60 / Math.max(1, n)), lift = Math.abs(k - mid) * Math.abs(k - mid) * 1.6;
    return `<button class="fancard" style="--r:${rot}deg;--y:${lift}px;--k:${k}" ${thief ? `data-steal-slot="${k}"` : "disabled"} aria-label="Card ${k + 1} of ${n}"><span class="back big"></span></button>`;
  }).join("");
  const head = thief ? `Pick a card from ${esc(S.players[st.target].name)}'s hand` : `${esc(S.players[S.turn].name)} is stealing a card from you`;
  const sub = thief ? `The cards are face down. ${esc(S.players[st.target].name)} can shuffle them while you choose.` : "Shuffle your hand as often as you like until they pick.";
  return `<h2>${head}</h2><p>${sub}</p><div class="fan" data-shuffles="${st.shuffles}">${fan}</div>
    ${thief ? "" : '<div class="btnrow"><button class="btn primary" data-act="shuffleHand">Shuffle my hand<small>scramble the order</small></button></div>'}`;
}
function resultHTML() {
  const r = S.result, over = S.phase === "over";
  const head = r.type === "void" ? "The deck ran out" : r.type === "mermaids" ? (S.events.findLast((e) => e.t === "mermaids")?.n === 3 ? "Three mermaids!" : "Four mermaids!") : r.type === "stop" ? `${pname(r.caller)} said STOP` : `${pname(r.caller)} called LAST CHANCE — ${r.success ? "and won the bet" : "and lost the bet"}`;
  const sub = r.type === "void" ? "The round ends with no scoring." : r.type === "mermaids" ? `${pname(r.caller)} win${r.caller === S.you ? "" : "s"} the game outright.` : r.type === "stop" ? "Everyone scores the points on their cards."
    : r.success ? "The caller scores their cards plus their colour bonus. Everyone else scores only their colour bonus." : "The caller scores only their colour bonus. Everyone else scores their cards.";
  const rows = S.players.map((p, i) => {
    const row = r.rows[i], cards = [...(p.hand ?? []), ...p.played.flat()];
    return `<div class="res ${over && S.winners.includes(i) ? "won" : ""}" data-rp="${i}" style="--pc:${p.color};--d:${i}"><div class="reshead"><b>${esc(p.name)}</b><span>${row.pts} card pts · colour bonus ${row.colorBonus}</span>${heldHTML(p)}<strong>+${row.gained}</strong><em>${p.score}</em></div>
      <div class="rescards">${miniCards(cards) || '<span class="hint">no cards</span>'}</div><div class="lines">${row.lines.map((l) => `<span>${l.label} <b>${l.pts}</b></span>`).join("")}</div></div>`;
  }).join("");
  const foot = over ? `<p class="winner">${S.winners.map((i) => esc(S.players[i].name)).join(" & ")} win${S.winners.length > 1 || S.winners[0] === S.you && false ? "" : "s"} the game!</p>${S.isHost ? '<button class="btn primary" data-act="rematch">New game</button>' : '<p class="hint">The host can set up a new game.</p>'}`
    : S.isHost ? '<button class="btn primary" data-act="nextRound">Next round</button>' : '<p class="hint">Waiting for the host to start the next round…</p>';
  return `<h2>${head}</h2><p>${sub}</p>${awardHTML()}${rows}<div class="btnrow">${foot}<button class="btn ghost" data-act="closeResult">View the table</button></div>`;
}
// Extra Pepper: where this round's event card went, from the events after the round ended.
function awardHTML() {
  const end = S.events.findLastIndex((e) => e.t === "roundEnd");
  if (end < 0 || !S.options?.pepper) return "";
  const after = S.events.slice(end + 1), lost = after.filter((e) => e.t === "eventLost");
  const won = after.findLast((e) => e.t === "eventWon"), pick = after.find((e) => e.t === "eventChoice"), gone = after.find((e) => e.t === "eventDiscard");
  const key = won?.event ?? pick?.event ?? gone?.event;
  const lostLine = lost.map((e) => `${pname(e.by)} ${e.by === S.you ? "lose" : "loses"} <b>${evn(e.event)}</b>.`).join(" ");
  if (!key) return lostLine ? `<p class="evaward-lost">${lostLine}</p>` : "";
  const info = S.eventInfo[key], dir = info.award === "most" ? "the most" : "the fewest";
  const text = won ? `<b>${evn(won.event)}</b> goes to <b>${won.by === S.you ? "you" : pname(won.by)}</b>, with ${dir} points. It stays in front of ${won.by === S.you ? "you" : "them"} and its rule applies to ${won.by === S.you ? "you" : "them"} while ${won.by === S.you ? "you keep" : "they keep"} ${dir} points.`
    : pick ? `${pick.by === S.you ? "You have" : pname(pick.by) + " has"} ${dir} points and already ${pick.by === S.you ? "hold" : "holds"} an event card: ${pick.by === S.you ? "choose" : "they choose"} which one to keep.`
    : `<b>${evn(key)}</b> is discarded: players tied for ${dir} points.`;
  return `<div class="evaward">${eventHTML(key, info)}<p>${text}${lostLine ? " " + lostLine : ""}</p></div>`;
}
// The lobby hub draws these settings in its own menu and presses them here (shared/party/embed.js); they are never shown.
function syncHubSettings() {
  $("#hubSettings").innerHTML = `<div data-party-setting="Table theme" data-party-group="Theme">${Themes.pickerHTML()}</div><button type="button" data-act="hubSound" data-party-setting="Sound" aria-pressed="${soundOn()}"></button>`;
}
const volumeKey = "party-volume:sea-salt-and-paper";
function currentVolume() {
  if (!soundOn()) return 0;
  try { return Number(localStorage.getItem(volumeKey) ?? 100); } catch { return 100; }
}
document.addEventListener("input", (event) => {
  const input = event.target;
  if (input.id !== "effects-volume") return;
  const value = input.value;
  try { localStorage.setItem(volumeKey, value); } catch {}
  window.dispatchEvent(new StorageEvent("storage", { key: volumeKey, newValue: value }));
  if (Number(value) > 0 && !soundOn()) { toggleSound(); syncHubSettings(); }
  input.nextElementSibling.textContent = input.value + "%";
  input.setAttribute("aria-valuetext", input.value + "%");
});
function settingsHTML() {
  return `<h2>Settings</h2><h3>Theme</h3>${Themes.pickerHTML()}<p class="hint">Your choice is saved on this device.</p>
    <label class="effects-volume"><span>Effects volume</span><input id="effects-volume" type="range" min="0" max="100" value="${currentVolume()}" aria-valuetext="${currentVolume()}%"><output aria-hidden="true">${currentVolume()}%</output></label>
    <div class="btnrow"><button class="btn primary" data-act="closeModal">Done</button></div>`;
}
function rulesHTML() {
  return `<h2>How to play</h2><div class="rules">
    <p><b>Your turn.</b> First take a card: draw two from the deck, keep one and discard the other onto either pile (an empty pile must be filled) — or take the top card of a discard pile.</p>
    <p><b>Then</b> you may play duos face up for their effect: <b>Crabs</b> search a discard pile and take any card · <b>Boats</b> take another turn · <b>Fish</b> draw the top deck card · <b>Shark + swimmer</b> steal a random card from an opponent.</p>
    <p><b>Ending the round.</b> With ${S?.threshold ?? 7}+ points on your cards (hand and played) you may say <b>Stop</b> — everyone scores their cards — or <b>Last chance</b>: everyone else takes one more turn. If your points are still the highest (ties count), you score your cards plus your colour bonus and the others score only their colour bonus. If not, you score only your colour bonus and they score their cards.</p>
    <p><b>Colour bonus</b> is 1 point per card of the colour you have most of. If the deck runs out, the round ends with no scoring.</p>
    <h3>Card points</h3><ul>
    <li>Each pair of crabs, boats or fish, and each shark + swimmer: 1 (played or not)</li>
    <li>Shells 0/2/4/6/8/10 · Octopuses 0/3/6/9/12 · Penguins 1/3/5 · Sailors 0/5</li>
    <li>Lighthouse 1 per boat · Shoal 1 per fish · Penguin colony 2 per penguin · Captain 3 per sailor</li>
    <li>Mermaids: 1 per card of your largest colour; a second mermaid counts your second colour, and so on. Mermaids are white. All four mermaids win the game instantly.</li></ul>
    <p><b>Winning.</b> First to 40 / 35 / 30 points with 2 / 3 / 4 players. Ties go to whoever scored more in the last round.</p>
    ${S?.options?.salt ? `<h3>Extra Salt</h3><ul><li><b>Swimmer + jellyfish</b> (1 point): on their next turn opponents may only draw the top card of the deck — no duos, no ending the round.</li>
      <li><b>Lobster + crab</b> (1 point): look at the top 5 cards of the deck, keep one, shuffle the rest back.</li><li><b>Cast of crabs</b>: 1 point per crab (it is not a crab).</li>
      <li><b>Seahorse</b>: fills a missing octopus, shell, penguin or sailor in a collection you have started.</li><li><b>Starfish</b>: play with a duo as a trio worth 3 — the duo's effect is cancelled.</li></ul>` : ""}
    ${S?.options?.pepper ? `<h3>Extra Pepper</h3><p>Each round reveals an event that applies to everyone. After scoring, the event goes to the player with the most (▲) or fewest (▼) points — a tie discards it. Its rule then applies only to that player while they stay in that position. You can hold one event at a time.</p>
      <ul>${Object.values(S.eventInfo).map((e) => `<li><b>${e.name}</b> ${e.award === "most" ? "▲" : "▼"} — ${e.text}</li>`).join("")}</ul>` : ""}</div>
    <div class="btnrow"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
}

// ---------- input ----------
document.addEventListener("click", (e) => {
  const th = e.target.closest("[data-theme-id]");
  if (th) return Themes.set(th.dataset.themeId);
  const hc = e.target.closest("[data-hand]");
  if (hc) { const id = Number(hc.dataset.id); sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(S.options?.salt ? -3 : -2); sfx("card"); renderHand(); renderActions(); return; }
  const kp = e.target.closest("[data-keep]");
  if (kp) { keepId = Number(kp.dataset.keep); return openModal("keep", keepHTML().replaceAll(" new", "")); }
  const kpile = e.target.closest("[data-keep-pile]");
  if (kpile && !kpile.disabled) return send({ type: "keep", id: keepId, pile: Number(kpile.dataset.keepPile) });
  const cr = e.target.closest("[data-crab]");
  if (cr) return send({ type: "crabTake", id: Number(cr.dataset.crab) });
  const ss = e.target.closest("[data-steal-slot]");
  if (ss) { ss.classList.add("taken"); return send({ type: "stealPick", slot: Number(ss.dataset.stealSlot) }); }
  const stl = e.target.closest("[data-steal]");
  if (stl) return send({ type: "steal", target: Number(stl.dataset.steal) });
  const lob = e.target.closest("[data-lobster]"); if (lob) return send({ type: "lobsterPick", id: Number(lob.dataset.lobster) });
  const swt = e.target.closest("[data-swapto]"); if (swt) { swapMine = null; return send({ type: "swapTarget", target: Number(swt.dataset.swapto) }); }
  const swm = e.target.closest("[data-swapmine]"); if (swm) { swapMine = Number(swm.dataset.swapmine); return openModal("swap", swapHTML()); }
  const swh = e.target.closest("[data-swaptheirs]"); if (swh && swapMine != null) { const m = swapMine; swapMine = null; return send({ type: "swapPick", mine: m, theirs: Number(swh.dataset.swaptheirs) }); }
  const pr = e.target.closest("[data-pair]"); if (pr) { const [t, k] = pr.dataset.pair.split(":").map(Number); return send({ type: "pairSteal", target: t, index: k }); }
  const ang = e.target.closest("[data-angel]"); if (ang) return send({ type: "angelPick", pile: Number(ang.dataset.angel) });
  const kev = e.target.closest("[data-keepev]"); if (kev) return send({ type: "keepEvent", event: kev.dataset.keepev });
  const pile = e.target.closest("[data-pile]");
  if (pile) return send({ type: S.step === "crab" ? "crabPile" : "takeDiscard", pile: Number(pile.dataset.pile) });
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "settings") openModal("settings", settingsHTML());
  else if (a === "rules") openModal("rules", rulesHTML());
  else if (a === "closeModal") closeModal();
  else if (a === "hubSound") { toggleSound(); syncHubSettings(); }
  else if (a === "closeResult") { dismissed = S.phase + S.round; closeModal(); }
  else if (a === "showResult") { dismissed = ""; openModal("result", resultHTML()); }
  else if (a === "duo") send({ type: "duo", ids: sel });
  else if (a === "reef") send({ type: "reef", id: Number(b.dataset.id) });
  else if (a === "swapSkip") { swapMine = null; send({ type: "swapPick", skip: true }); }
  else send({ type: a });
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"]')) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape" && ["rules", "settings"].includes(modalKind)) closeModal();
});
$("#startBtn").onclick = () => send({ type: "start" });
$("#saltInput").onchange = (e) => send({ type: "option", key: "salt", value: e.target.checked });
$("#pepperInput").onchange = (e) => send({ type: "option", key: "pepper", value: e.target.checked });
$("#copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText($("#shareLink").value); $("#copyBtn").textContent = "Copied!"; } catch { $("#shareLink").select(); }
  setTimeout(() => { $("#copyBtn").textContent = "Copy invite"; }, 1500);
};
// ---------- card info on hover ----------
// Mirrors DECK in src/engine.js: the colour of every copy of each card type.
const DECK_COLORS = {
  crab: ["navy", "navy", "sky", "sky", "yellow", "yellow", "black", "green", "grey"],
  boat: ["navy", "navy", "sky", "sky", "black", "black", "yellow", "yellow"],
  fish: ["navy", "navy", "black", "black", "sky", "yellow", "green"],
  swimmer: ["navy", "sky", "black", "yellow", "lorange"], shark: ["navy", "sky", "black", "green", "purple"],
  shell: ["navy", "sky", "black", "yellow", "green", "grey"], octopus: ["sky", "yellow", "green", "purple", "grey"],
  penguin: ["pink", "lorange", "purple"], sailor: ["pink", "orange"],
  lighthouse: ["purple"], shoal: ["grey"], colony: ["green"], captain: ["lorange"], mermaid: ["white", "white", "white", "white"],
  jellyfish: ["purple", "sky"], lobster: ["black"], castcrabs: ["yellow"], seahorse: ["white"], starfish: ["navy", "green", "pink"],
};
const LADDER = {
  crab: [["pair", 1]], boat: [["pair", 1]], fish: [["pair", 1]], swimmer: [["with a shark", 1]], shark: [["with a swimmer", 1]],
  shell: [[1, 0], [2, 2], [3, 4], [4, 6], [5, 8], [6, 10]], octopus: [[1, 0], [2, 3], [3, 6], [4, 9], [5, 12]],
  penguin: [[1, 1], [2, 3], [3, 5]], sailor: [[1, 0], [2, 5]],
  lighthouse: [["per boat", 1]], shoal: [["per fish", 1]], colony: [["per penguin", 2]], captain: [["per sailor", 3]], mermaid: [["per card of a colour", 1]],
  jellyfish: [["with a swimmer", 1]], lobster: [["with a crab", 1]], castcrabs: [["per crab", 1]], seahorse: [["fills a gap", "+"]], starfish: [["in a trio", "+2"]],
};
const SET_OF = { lighthouse: "boat", shoal: "fish", colony: "penguin", captain: "sailor", swimmer: "shark", shark: "swimmer", jellyfish: "swimmer", lobster: "crab", castcrabs: "crab" };
function mineCount(t) {
  if (!S || S.you < 0) return 0;
  const p = S.players[S.you];
  return [...(p.hand ?? []), ...p.played.flat()].filter((c) => c.t === t).length;
}
// What a mermaid is worth right now, from the engine's own scoring (S.players[i].mermaids): the
// mermaids a player holds take their colours in order, hand first, so this card's place among them
// says which colour it counts. A mermaid nobody holds shows what it would add to your cards.
function mermaidNow(c) {
  const holder = S?.players.findIndex((p) => p.hand?.some((x) => x.id === c.id) || p.played.some((g) => g.some((x) => x.id === c.id)));
  const p = S?.players[holder], list = p?.mermaids;
  let m, whose;
  if (list) {
    const ids = [...(p.hand ?? []), ...p.played.flat()].filter((x) => x.t === "mermaid").map((x) => x.id), k = ids.indexOf(c.id);
    m = list[k]; whose = holder === S.you ? (list.length > 1 ? `Your mermaid ${k + 1} of ${list.length}` : "Your mermaid") : `${esc(p.name)}'s mermaid`;
  } else if (S?.you >= 0 && me().mermaidNext) { m = me().mermaidNext; whose = "In your hand it"; }
  if (!m) return "";
  const col = m.c ? `<span class="tip-col"><i style="background:${COLORS[m.c][0]}"></i>${COLORS[m.c][1].toLowerCase()}</span>` : "";
  const what = m.c ? `counts your ${COLORS[m.c][1].toLowerCase()} cards (${m.n})` : "has no colour left to count";
  const tornado = m.c && !m.pts && m.n ? " · The Tornado: mermaids score nothing" : "";
  return `<div class="tip-mermaid" data-pts="${m.pts}" data-colour="${m.c ?? ""}"><b>${m.pts}</b><span>${whose === "In your hand it" ? "In your hand it would score" : `${whose} is worth`} <b>${m.pts} point${m.pts === 1 ? "" : "s"}</b> now: it ${what}${tornado}.</span>${col}</div>`;
}
// Which collection a seahorse fills right now, from the engine's own scoring (S.players[i].seahorse).
// A seahorse nobody visibly holds shows what it would fill in your hand.
const COLLECTOR = { shell: "Shell", octopus: "Octopus", penguin: "Penguin", sailor: "Sailor" };
function seahorseNow(c) {
  const holder = S?.players.findIndex((p) => p.hand?.some((x) => x.id === c.id)), p = S?.players[holder];
  const [fills, whose] = p ? [p.seahorse, holder === S.you ? "Your seahorse, scored now" : `${esc(p.name)}'s seahorse, scored now`]
    : S?.you >= 0 && me().seahorseNext !== undefined ? [me().seahorseNext, "If it joined your hand"] : [undefined, ""];
  if (fills === undefined) return "";
  return `<div class="tip-mermaid tip-seahorse" data-fills="${fills ?? ""}"><span><b>${fills ? `Counting as: ${COLLECTOR[fills]} collector` : "Not counting as a collector"}</b><br>${whose}${fills ? "" : " · it needs a shell, octopus, penguin or sailor collection it can grow"}.</span></div>`;
}
function tipHTML(c) {
  const [name, role, rule] = CARD_INFO[c.t], cols = DECK_COLORS[c.t], [hex, colorName] = COLORS[c.c];
  const by = {}; for (const k of cols) by[k] = (by[k] ?? 0) + 1;
  const have = mineCount(c.t), rel = SET_OF[c.t], relHave = rel ? mineCount(rel) : 0;
  const ladder = LADDER[c.t].map(([n, pts]) => {
    const on = typeof n === "number" && have === n;
    return `<span class="${on ? "on" : ""}"><b>${pts}</b>${typeof n === "number" ? `${n}×` : n}</span>`;
  }).join("");
  const yours = !S || S.you < 0 ? "" : rel && ["lighthouse", "shoal", "colony", "captain"].includes(c.t)
    ? `You hold ${have} ${name.toLowerCase()} and ${relHave} ${CARD_INFO[rel][0].toLowerCase()}${relHave === 1 ? "" : "s"}.`
    : `You hold ${have} of these${rel ? ` and ${relHave} ${CARD_INFO[rel][0].toLowerCase()}${relHave === 1 ? "" : "s"}` : ""}.`;
  return `<div class="tip-h"><b>${name}</b><span class="tip-role">${role}</span><span class="tip-col"><i style="background:${hex}"></i>${colorName}</span></div>
    <p>${rule}</p>${c.t === "mermaid" ? mermaidNow(c) : ""}${c.t === "seahorse" ? seahorseNow(c) : ""}<div class="tip-ladder">${ladder}</div>
    <div class="tip-deck"><b>${cols.length}</b> in the deck${cols.length > 1 ? ":" : ""} ${cols.length > 1 ? Object.entries(by).map(([k, n]) => `<span><i style="background:${COLORS[k][0]}"></i>${n} ${COLORS[k][1].toLowerCase()}</span>`).join("") : `<span><i style="background:${COLORS[cols[0]][0]}"></i>${COLORS[cols[0]][1].toLowerCase()}</span>`}</div>
    ${yours ? `<p class="tip-you">${yours}</p>` : ""}`;
}
// An Extra Pepper card's popup: its rule, who keeps it, and what it means where it lies.
function eventTipHTML(el) {
  const info = S?.eventInfo?.[el.dataset.ev];
  if (!info) return null;
  const where = el.closest("#table") ? "It applies to everyone this round." : el.classList.contains("held") ? "Its rule applies only to the player who holds it." : "";
  return `<div class="tip-h"><b>${info.name}</b><span class="tip-role">${EVENT_KIND[info.group]}</span></div><p>${info.text}</p>
    <p class="tip-you">At the end of the round, the player with the ${info.award} points keeps it. ${where}</p>`;
}
(() => {
  const tip = document.createElement("div");
  tip.className = "tip"; tip.hidden = true; tip.setAttribute("role", "tooltip");
  document.body.append(tip);
  let cur = null;
  const place = (el) => {
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.top - h - 12;
    if (y < 8) y = r.bottom + 12;
    x = Math.max(8, Math.min(innerWidth - w - 8, x));
    tip.style.left = x + "px"; tip.style.top = y + "px";
  };
  const showFor = (el) => {
    if (el.dataset.ev) { const html = eventTipHTML(el); if (!html) return; cur = el; tip.innerHTML = html; tip.hidden = false; place(el); return; }
    const id = Number(el.dataset.id), t = el.dataset.t;
    if (!t) return;
    const card = { id, t, c: el.dataset.c };
    if (!COLORS[card.c]) return;
    cur = el; tip.innerHTML = tipHTML(card); tip.hidden = false; place(el);
  };
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest(".card[data-t], .evcard[data-ev]");
    if (el === cur) return;
    if (!el || e.pointerType === "touch") { tip.hidden = true; cur = null; return; }
    showFor(el);
  });
  document.addEventListener("focusin", (e) => { const el = e.target.closest?.(".card[data-t], .evcard[data-ev]"); if (el) showFor(el); });
  document.addEventListener("scroll", () => { tip.hidden = true; cur = null; }, true);
  document.addEventListener("pointerdown", () => { tip.hidden = true; cur = null; });
})();
boot();
