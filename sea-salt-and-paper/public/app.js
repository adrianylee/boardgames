// Sea Salt & Paper — table client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let lastNudge = 0, nudgeAt = 0;
let S = null, ws = null, seat = null, lastSeq = 0, first = true, sel = [], keepId = null, retry = 0, modalKind = "", dismissed = "", prevHand = new Set(), prevTops = [null, null];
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
  Themes.onchange = () => { render(); if (modalKind === "settings") openModal("settings", settingsHTML()); };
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
  if (a.t === b.t && ["crab", "boat", "fish"].includes(a.t)) return a.t;
  if ((a.t === "shark" && b.t === "swimmer") || (a.t === "swimmer" && b.t === "shark")) return "shark";
  return null;
}
const DUO_TEXT = { crab: ["Play crab duo", "search a discard pile"], boat: ["Play boat duo", "take another turn"], fish: ["Play fish duo", "draw from the deck"], shark: ["Play shark + swimmer", "steal a card"] };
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
  render();
  const evs = S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  if (!first) { play(evs); if (prev && !(prev.phase === "play" && prev.turn === prev.you) && myTurn()) sfx("turn", 500); }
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
    case "duo": sfx("duo"); banner(CARD_INFO[e.kind][0] + " duo!", `${who} — ${DUO_TEXT[e.kind][1]}`); break;
    case "fishDraw": sfx("card"); break;
    case "crabTake": sfx("card"); toast(`${who} took a card from a discard pile.`); break;
    case "steal": sfx("steal"); shake(e.from); toast(`${who} stole a card from ${pname(e.from)}!`, "bad"); break;
    case "stealAim": sfx("duo"); if (e.from === S.you) toast(`${who} ${e.by === S.you ? "are" : "is"} choosing a card from your hand — shuffle it!`, "bad"); break;
    case "shuffle": sfx("shuffle"); document.querySelector(".fan")?.classList.remove("shuffling"); void document.querySelector(".fan")?.offsetWidth; document.querySelector(".fan")?.classList.add("shuffling"); break;
    case "extraTurn": toast(`${who} sail${e.by === S.you ? "" : "s"} on — another turn.`); break;
    case "stop": sfx("stop"); banner("STOP!", `${who} end${e.by === S.you ? "" : "s"} the round`); break;
    case "lastChance": sfx("lastChance"); banner("Last chance!", `${who} bet${e.by === S.you ? "" : "s"} — everyone else gets one more turn`); break;
    case "roundEnd": if (e.type === "void") { sfx("void"); } else { sfx("win"); confetti(); } break;
    case "mermaids": sfx("win"); banner("Four mermaids!", `${who} win${e.by === S.you ? "" : "s"} the game`); confetti(); break;
    case "round": banner("Round " + e.n, "Shuffle up and deal", true); sfx("fold"); break;
  }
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
function shake(i) { const el = document.querySelector(`[data-p="${i}"]`); if (!el) return; el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
function confetti() {
  const box = $("#confetti"), colors = Object.values(COLORS).map((c) => c[0]);
  for (let i = 0; i < 46; i++) {
    const s = document.createElement("i");
    s.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-delay:${Math.random() * 0.5}s;animation-duration:${1.8 + Math.random() * 1.4}s;--r:${Math.random() * 720 - 360}deg;--x:${Math.random() * 160 - 80}px`;
    box.append(s); setTimeout(() => s.remove(), 3800);
  }
}

// ---------- render ----------
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); if (modalKind !== "settings") closeModal(); return; }
  show("game");
  $("#roomTag").textContent = `Room ${S.code} · round ${S.round} · first to ${S.target}`;
  $("#score").innerHTML = S.players.map((p, i) => `<div class="srow ${i === S.you ? "me" : ""}"><span>${pname(i)}${p.online ? "" : " <em>(away)</em>"}</span><b>${p.score}</b><div class="bar"><i style="width:${Math.min(100, (p.score / S.target) * 100)}%"></i></div></div>`).join("");
  $("#opps").innerHTML = S.players.map((p, i) => (i === S.you ? "" : oppHTML(p, i))).join("");
  renderTable(); renderHand(); renderActions(); renderLog(); renderModal();
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--pc:${p.color}"><i>${esc(p.name[0].toUpperCase())}</i>${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? "<span>Host</span>" : ""}</li>`).join("")
    + Array.from({ length: 4 - S.players.length }, () => '<li class="empty">Open seat</li>').join("");
  $("#lobbyTarget").textContent = S.target ? `With ${S.players.length} players, the first to ${S.target} points wins.` : "2 to 4 players.";
  $("#startBtn").hidden = !S.isHost; $("#startBtn").disabled = S.players.length < 2;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 2 ? "Share the invite to fill the table." : "Start when everyone is here.") : "Waiting for the host to start…";
}
function miniCards(cards) { return cards.map((c) => cardHTML(c, "mini")).join(""); }
function oppHTML(p, i) {
  const active = S.phase === "play" && S.turn === i, caller = S.lastChance?.caller === i;
  const hand = p.hand ? `<div class="ohand open">${miniCards(p.hand)}</div>` : `<div class="ohand">${backHTML(p.handCount)}</div>`;
  return `<div class="opp ${active ? "turn" : ""} ${p.online ? "" : "off"}" data-p="${i}" style="--pc:${p.color}">
    <div class="oname"><i>${esc(p.name[0].toUpperCase())}</i>${esc(p.name)}${caller ? '<span class="flag">Last chance</span>' : ""}${active ? '<span class="flag go">Playing</span>' : ""}<b>${p.score}</b></div>
    ${hand}<div class="oplayed">${p.played.map((d) => `<div class="duo">${miniCards(d)}</div>`).join("")}</div>
    <small>${p.handCount} card${p.handCount === 1 ? "" : "s"} in hand · ${p.played.length} duo${p.played.length === 1 ? "" : "s"}${p.hand ? ` · ${p.pts} pts` : ""}</small></div>`;
}
function renderTable() {
  const canDraw = myTurn() && S.step === "draw", crabPick = myTurn() && S.step === "crab" && S.crab.pile == null;
  const piles = S.discards.map((d, k) => {
    const click = (canDraw && d.n) || (crabPick && d.n), fresh = !first && d.top && d.top.id !== prevTops[k];
    return `<div class="pile ${click ? "can" : ""}" ${click ? `data-pile="${k}" role="button" tabindex="0"` : ""}>${d.top ? cardHTML(d.top, fresh ? "new" : "") : '<div class="card empty"></div>'}<small>Discard · ${d.n}</small></div>`;
  }).join("");
  $("#table").innerHTML = `<div class="pile deck ${S.deckCount <= 8 ? "low" : ""} ${canDraw && S.deckCount ? "can" : ""}" ${canDraw && S.deckCount ? 'data-act="drawDeck" role="button" tabindex="0"' : ""}><span class="back big"></span><b aria-hidden="true">${S.deckCount}<i>left</i></b><small>Draw pile</small><span class="deckleft" aria-live="polite">${S.deckCount} card${S.deckCount === 1 ? "" : "s"} left</span></div>${piles}`;
}
function renderHand() {
  if (S.you < 0) return;
  const p = me(), hand = p.hand ?? [], can = myTurn() && S.step === "play";
  $("#handTitle").innerHTML = `Your hand · <b>${p.pts}</b> point${p.pts === 1 ? "" : "s"}${p.pts >= S.threshold ? " — enough to end the round" : ""}`;
  $("#hand").innerHTML = hand.length ? hand.map((c) => cardHTML(c, `${sel.includes(c.id) ? "sel" : ""} ${!first && !prevHand.has(c.id) ? "new" : ""} ${can ? "can" : ""}`, can ? 'role="button" tabindex="0" data-hand="1"' : "")).join("") : '<p class="hint">No cards yet.</p>';
  $("#played").innerHTML = p.played.length ? p.played.map((d) => `<div class="duo">${miniCards(d)}</div>`).join("") : '<p class="hint">No duos yet.</p>';
}
function renderActions() {
  const el = $("#actions"), t = $("#turnTitle"), st = $("#status");
  $("#endbar").innerHTML = "";
  $("#turnCard")?.classList.remove("pulse");
  if (S.phase !== "play") { t.textContent = S.phase === "over" ? "Game over" : "Round over"; st.textContent = ""; el.innerHTML = '<button class="btn" data-act="showResult">Show results</button>' + (S.phase === "roundEnd" && !S.isHost ? nudgeHTML(S.players.findIndex((p) => p.host)) : ""); return; }
  if (!myTurn()) {
    t.textContent = S.step === "stealPick" && S.steal?.target === S.you ? `${S.players[S.turn].name} is stealing from you` : `${S.players[S.turn].name}'s turn`;
    st.textContent = S.lastChance ? `Last chance: ${S.players[S.lastChance.caller].name} bet on their hand.` : "Waiting…";
    el.innerHTML = S.you >= 0 ? nudgeHTML(S.turn) : ""; return;
  }
  t.textContent = S.lastChance ? "Your last turn" : "Your turn";
  if (S.step === "draw") { st.textContent = "Take a card: click the deck to draw two and keep one, or take the top of a discard pile."; el.innerHTML = ""; $("#turnCard")?.classList.add("pulse"); return; }
  if (S.step !== "play") { st.textContent = "Finish your action."; el.innerHTML = ""; return; }
  const hand = me().hand, kind = sel.length === 2 ? duoKind(hand.find((c) => c.id === sel[0]), hand.find((c) => c.id === sel[1])) : null;
  const canEnd = me().pts >= S.threshold && !S.lastChance;
  st.textContent = "Select two cards to play a duo, or end your turn." + (S.extraTurns ? ` You have ${S.extraTurns} extra turn${S.extraTurns > 1 ? "s" : ""} coming.` : "");
  $("#turnCard")?.classList.add("pulse");
  el.innerHTML = `<button class="btn primary" data-act="duo" ${kind ? "" : "disabled"}>${kind ? DUO_TEXT[kind][0] : "Play a duo"}<small>${kind ? DUO_TEXT[kind][1] : sel.length === 2 ? "those two are not a duo" : "select two matching cards"}</small></button>
    ${S.lastChance ? "" : `<button class="btn" data-act="stop" ${canEnd ? "" : "disabled"}>Stop<small>${canEnd ? "everyone scores their cards now" : `needs ${S.threshold} points`}</small></button>
    <button class="btn" data-act="lastChance" ${canEnd ? "" : "disabled"}>Last chance<small>${canEnd ? "bet your hand stays the best" : `needs ${S.threshold} points`}</small></button>`}`;
  $("#endbar").innerHTML = `<button class="btn endturn wide" data-act="endTurn">End turn<small>pass to ${S.extraTurns ? "your extra turn" : esc(S.players[(S.turn + 1) % S.players.length].name)}</small></button>`;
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
    case "duo": return `${w} played a ${CARD_INFO[e.kind][0].toLowerCase()} duo.`;
    case "crabTake": return `${w} searched a discard pile.`;
    case "steal": return `${w} stole from ${pname(e.from)}.`;
    case "stealAim": return `${w} reached for ${pname(e.from)}'s hand.`;
    case "shuffle": return `${w} shuffled their hand.`;
    case "extraTurn": return `${w} took another turn.`;
    case "stop": return `${w} said <b>STOP</b>.`;
    case "lastChance": return `${w} called <b>LAST CHANCE</b>.`;
    case "roundEnd": return e.type === "void" ? "<b>The deck ran out — no one scores.</b>" : "<b>Round scored.</b>";
    case "round": return `<b>Round ${e.n} begins.</b>`;
    case "mermaids": return `${w} collected all four mermaids!`;
    default: return "";
  }
}
function renderLog() { $("#log").innerHTML = S.events.slice(-9).reverse().map(logLine).filter(Boolean).map((l) => `<li>${l}</li>`).join(""); }

// ---------- modals ----------
function openModal(kind, html) { modalKind = kind; $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { modalKind = ""; $("#modal").hidden = true; }
function renderModal() {
  if (myTurn() && S.step === "keep") return openModal("keep", keepHTML());
  if (myTurn() && S.step === "crab" && S.crab.pile != null) return openModal("crab", crabHTML());
  if (myTurn() && S.step === "steal") return openModal("steal", stealHTML());
  if (S.step === "stealPick" && S.steal && (myTurn() || S.steal.target === S.you)) return openModal("steal", stealPickHTML());
  const key = S.phase + S.round;
  if ((S.phase === "roundEnd" || S.phase === "over") && dismissed !== key) return openModal("result", resultHTML());
  if (["keep", "crab", "steal", "result"].includes(modalKind)) closeModal();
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
    <div class="keepwrap"><div><h3>1 · Keep</h3><div class="pickrow">${S.drawn.map((c) => cardHTML(c, `can ${keepId === c.id ? "sel" : ""} ${keepId == null ? "new" : ""}`, `data-keep="${c.id}" role="button" tabindex="0"`)).join("")}</div></div>
    <div><h3>2 · Discard onto</h3><div class="pickrow piles">${pile(0)}${pile(1)}</div></div></div>
    <p class="hint">${keepId == null ? "Click the card you want to keep." : `Now click the pile where the ${CARD_INFO[other.t][0].toLowerCase()} goes.`}</p>`;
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
  const head = r.type === "void" ? "The deck ran out" : r.type === "mermaids" ? "Four mermaids!" : r.type === "stop" ? `${pname(r.caller)} said STOP` : `${pname(r.caller)} called LAST CHANCE — ${r.success ? "and won the bet" : "and lost the bet"}`;
  const sub = r.type === "void" ? "The round ends with no scoring." : r.type === "mermaids" ? `${pname(r.caller)} win${r.caller === S.you ? "" : "s"} the game outright.` : r.type === "stop" ? "Everyone scores the points on their cards."
    : r.success ? "The caller scores their cards plus their colour bonus. Everyone else scores only their colour bonus." : "The caller scores only their colour bonus. Everyone else scores their cards.";
  const rows = S.players.map((p, i) => {
    const row = r.rows[i], cards = [...(p.hand ?? []), ...p.played.flat()];
    return `<div class="res ${over && S.winners.includes(i) ? "won" : ""}" style="--pc:${p.color};--d:${i}"><div class="reshead"><b>${esc(p.name)}</b><span>${row.pts} card pts · colour bonus ${row.colorBonus}</span><strong>+${row.gained}</strong><em>${p.score}</em></div>
      <div class="rescards">${miniCards(cards) || '<span class="hint">no cards</span>'}</div><div class="lines">${row.lines.map((l) => `<span>${l.label} <b>${l.pts}</b></span>`).join("")}</div></div>`;
  }).join("");
  const foot = over ? `<p class="winner">${S.winners.map((i) => esc(S.players[i].name)).join(" & ")} win${S.winners.length > 1 || S.winners[0] === S.you && false ? "" : "s"} the game!</p>${S.isHost ? '<button class="btn primary" data-act="rematch">New game</button>' : '<p class="hint">The host can set up a new game.</p>'}`
    : S.isHost ? '<button class="btn primary" data-act="nextRound">Next round</button>' : '<p class="hint">Waiting for the host to start the next round…</p>';
  return `<h2>${head}</h2><p>${sub}</p>${rows}<div class="btnrow">${foot}<button class="btn ghost" data-act="closeResult">View the table</button></div>`;
}
function settingsHTML() {
  return `<h2>Settings</h2><h3>Theme</h3>${Themes.pickerHTML()}<p class="hint">Your choice is saved on this device.</p>
    <h3>Sound</h3><button class="btn" data-act="sound">${soundOn() ? "Sound is on" : "Sound is off"}<small>click to turn ${soundOn() ? "off" : "on"}</small></button>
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
    <p><b>Winning.</b> First to 40 / 35 / 30 points with 2 / 3 / 4 players. Ties go to whoever scored more in the last round.</p></div>
    <div class="btnrow"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
}

// ---------- input ----------
document.addEventListener("click", (e) => {
  const th = e.target.closest("[data-theme-id]");
  if (th) return Themes.set(th.dataset.themeId);
  const hc = e.target.closest("[data-hand]");
  if (hc) { const id = Number(hc.dataset.id); sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(-2); sfx("card"); renderHand(); renderActions(); return; }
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
  const pile = e.target.closest("[data-pile]");
  if (pile) return send({ type: S.step === "crab" ? "crabPile" : "takeDiscard", pile: Number(pile.dataset.pile) });
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "settings") openModal("settings", settingsHTML());
  else if (a === "rules") openModal("rules", rulesHTML());
  else if (a === "closeModal") closeModal();
  else if (a === "sound") { toggleSound(); openModal("settings", settingsHTML()); }
  else if (a === "closeResult") { dismissed = S.phase + S.round; closeModal(); }
  else if (a === "showResult") { dismissed = ""; openModal("result", resultHTML()); }
  else if (a === "duo") send({ type: "duo", ids: sel });
  else send({ type: a });
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"]')) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape" && ["rules", "settings"].includes(modalKind)) closeModal();
});
$("#startBtn").onclick = () => send({ type: "start" });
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
};
const LADDER = {
  crab: [["pair", 1]], boat: [["pair", 1]], fish: [["pair", 1]], swimmer: [["with a shark", 1]], shark: [["with a swimmer", 1]],
  shell: [[1, 0], [2, 2], [3, 4], [4, 6], [5, 8], [6, 10]], octopus: [[1, 0], [2, 3], [3, 6], [4, 9], [5, 12]],
  penguin: [[1, 1], [2, 3], [3, 5]], sailor: [[1, 0], [2, 5]],
  lighthouse: [["per boat", 1]], shoal: [["per fish", 1]], colony: [["per penguin", 2]], captain: [["per sailor", 3]], mermaid: [["per card of a colour", 1]],
};
const SET_OF = { lighthouse: "boat", shoal: "fish", colony: "penguin", captain: "sailor", swimmer: "shark", shark: "swimmer" };
function mineCount(t) {
  if (!S || S.you < 0) return 0;
  const p = S.players[S.you];
  return [...(p.hand ?? []), ...p.played.flat()].filter((c) => c.t === t).length;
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
    <p>${rule}</p><div class="tip-ladder">${ladder}</div>
    <div class="tip-deck"><b>${cols.length}</b> in the deck${cols.length > 1 ? ":" : ""} ${cols.length > 1 ? Object.entries(by).map(([k, n]) => `<span><i style="background:${COLORS[k][0]}"></i>${n} ${COLORS[k][1].toLowerCase()}</span>`).join("") : `<span><i style="background:${COLORS[cols[0]][0]}"></i>${COLORS[cols[0]][1].toLowerCase()}</span>`}</div>
    ${yours ? `<p class="tip-you">${yours}</p>` : ""}`;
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
    const id = Number(el.dataset.id), t = el.dataset.t;
    if (!t) return;
    const card = { id, t, c: el.dataset.c };
    if (!COLORS[card.c]) return;
    cur = el; tip.innerHTML = tipHTML(card); tip.hidden = false; place(el);
  };
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest(".card[data-t]");
    if (el === cur) return;
    if (!el || e.pointerType === "touch") { tip.hidden = true; cur = null; return; }
    showFor(el);
  });
  document.addEventListener("focusin", (e) => { const el = e.target.closest?.(".card[data-t]"); if (el) showFor(el); });
  document.addEventListener("scroll", () => { tip.hidden = true; cur = null; }, true);
  document.addEventListener("pointerdown", () => { tip.hidden = true; cur = null; });
})();
boot();
