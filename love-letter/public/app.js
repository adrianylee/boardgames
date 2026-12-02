// Love Letter — table client (Writing Desk design).
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMBLEM = {
  0: '<circle cx="12" cy="12" r="3"/><path d="M2 12c3-5 7-7 10-7s7 2 10 7c-3 5-7 7-10 7s-7-2-10-7z"/>',
  1: '<path d="M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6z"/>',
  2: '<path d="M12 3v18M7 8h10"/>',
  3: '<path d="M4 18h16M6 18l2-8 4 4 4-4 2 8M12 6v2"/>',
  4: '<path d="M12 21c-5-3-8-6-8-10a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 4-3 7-8 10z"/>',
  5: '<path d="M4 9l4 3 4-6 4 6 4-3-2 9H6z"/>',
  6: '<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/>',
  7: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z M5 21h14"/>',
  8: '<circle cx="12" cy="9" r="5"/><path d="M8 21l4-7 4 7"/>',
  9: '<path d="M12 2l2.4 5 5.6.8-4 3.9 1 5.5L12 14.6 7 17.2l1-5.5-4-3.9 5.6-.8z"/>',
};
const em = (v) => `<span class="em"><svg viewBox="0 0 24 24">${EMBLEM[v]}</svg></span>`;
const SEAL = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.5-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.5 12 20 12 20z" fill="#f6d5c9"/></svg>';
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
const TARGETS = new Set([1, 2, 3, 5, 7]);
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, LOG = [], logSeq = 0, choosing = null, soundOn = localStorage.getItem("ll-sound") !== "off", lastNudge = 0, nudgeAt = 0, shownRound = "";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "ll-seat-" + c;
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => { if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message)); };
  sock.onclose = (e) => { if (ws !== sock) return; if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`); retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("ll-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => { e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim(); localStorage.setItem("ll-name", name); try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; } };

let actx = null;
function tone(f, at = 0, dur = 0.2, type = "sine", g = 0.08) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
function noise(at, dur, g = 0.2, f = 2000) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = "bandpass"; fl.frequency.value = f; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); } catch {} }
const sfx = {
  slam: (at = 0) => { tone(140, at, 0.3, "sine", 0.3); noise(at, 0.2, 0.5, 600); }, shatter: (at = 0) => { noise(at, 0.5, 0.5, 4200); [1760, 2349, 2093].forEach((f, i) => tone(f, at + i * 0.04, 0.25, "triangle", 0.05)); },
  whoosh: (at = 0) => noise(at, 0.35, 0.35, 1200), bounce: (at = 0) => { tone(300, at, 0.12, "triangle", 0.08); tone(220, at + 0.1, 0.15, "triangle", 0.06); },
  fanfare: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.16, i === 5 ? 1 : 0.2, "sawtooth", 0.05)); [262, 392, 523].forEach((f, i) => tone(f, i * 0.32, 0.6, "triangle", 0.08)); },
  card: () => tone(660, 0, 0.08, "triangle", 0.05), turn: () => { tone(587, 0, 0.2, "triangle"); tone(880, 0.12, 0.3, "triangle"); }, out: () => tone(180, 0, 0.4, "sawtooth", 0.05), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.5, "triangle")), bell: () => [0, 0.2].forEach((a) => tone(1046, a, 0.5, "sine", 0.1)) };
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("ll-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); };
$("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn));

// ---------- helpers ----------
const me = () => S.players[S.you];
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const who = (i) => `<b class="who" style="--c:${S.players[i]?.color}">${pname(i)}</b>`;
const NUDGE_WINDOW = 1500;
let chan = null;
const cname = (v) => S.cards[v].name;
const myTurn = () => S.phase === "play" && !S.pending && S.turn === S.you;
// How many of each card are still unaccounted for (not in any discard pile or face up).
function seen(v) { return S.players.reduce((a, p) => a + p.discards.filter((c) => c === v).length, 0) + S.faceUp.filter((c) => c === v).length + (me()?.hand ?? []).filter((c) => c === v).length; }
function tipText(v) { const total = S.cards[v].count, s = seen(v), left = total - s; return `<b>${v} · ${cname(v)}</b><br>${esc(S.cards[v].text)}<br><i>${total} in the deck · ${s} seen (discards, face up, your hand) · ${left} unaccounted for</i>`; }

// ---------- state ----------
function onState(next) {
  S = next; $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  if (!first) for (const e of evs) {
    if (e.t === "play") sfx.card();
    if (e.t === "turn" && e.by === S.you) sfx.turn();
    if (e.t === "out") { sfx.out(); if (e.who === S.you) toast("You are out of the round."); }
    if (e.t === "roundEnd") sfx.win();
    if (e.t === "baron" && (e.by === S.you || e.who === S.you)) setTimeout(() => fxBaron(e), 50);
    if (e.t === "guardHit" || e.t === "guardMiss") setTimeout(() => fxGuard(e), 50);
  }
  const nid = S.nudge?.id ?? 0; if (!first && nid > lastNudge) { nudgeAt = Date.now(); setTimeout(() => S && render(), NUDGE_WINDOW + 50); if (S.nudge.to === S.you) { sfx.bell(); toast(`${who(S.nudge.from)} nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}. It's your move!`); const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake"); } } lastNudge = nid;
  first = false;
  if (!myTurn()) choosing = null;
  render();
  const key = `${S.round}-${S.phase}`;
  if ((S.phase === "roundEnd" || S.phase === "over") && shownRound !== key) { shownRound = key; setTimeout(() => { if (S.phase === "over") { openModal(royalHTML()); sfx.fanfare(); } else openModal(roundHTML()); }, S.phase === "over" ? 1200 : 700); }
  if (S.pending?.by === S.you) openModal(chancellorHTML()); else chan = null;
}
function render() {
  $("#roomTag").textContent = `Room ${S.code}`;
  $("#roundTag").textContent = S.phase === "lobby" ? "Waiting to start" : `Round ${S.round} · first to ${S.goal} tokens`;
  renderDesk(); renderMid(); renderHand(); renderCourt(); renderLog();
}
function renderDesk() {
  const targeting = choosing && TARGETS.has(choosing.card), w = S.phase === "play" ? (S.pending?.by ?? S.turn) : -1;
  const nd = S.nudge, mineN = nd && nd.from === S.you && Date.now() - nudgeAt < NUDGE_WINDOW;
  $("#desk").innerHTML = S.players.map((p, i) => {
    const turn = i === w, can = targeting && !p.out && !p.protected && (choosing.card === 5 || i !== S.you);
    const nudge = turn && i !== S.you && S.you >= 0 && !p.bot ? `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(p.name)}${mineN && nd.count > 0 ? ` ×${nd.count}` : ""}</button>` : "";
    const prot = p.protected && !p.out && S.phase === "play";
    return `<div class="env ${turn ? "turn" : ""} ${p.out && S.phase === "play" ? "out" : ""} ${prot ? "prot" : ""} ${i === S.you ? "me" : ""} ${can ? "target" : ""}" data-env="${i}" ${can ? `data-target="${i}" role="button" tabindex="0"` : ""}>
      ${prot ? '<i class="halo" aria-hidden="true"></i>' : ""}
      <h3><i style="background:${p.color}"></i>${esc(p.name)}${i === S.you ? " (you)" : ""}${p.bot ? ` <span class="flag">bot · ${p.bot === "hard" ? "Hard" : "Normal"}</span>` : ""}${p.spy && S.phase === "play" ? `<span class="spyb" title="Played a Spy this round">${em(0)}</span>` : ""}</h3>
      <div class="seals" title="${p.tokens} favor token${p.tokens === 1 ? "" : "s"}">${Array.from({ length: S.goal }, (_, k) => `<span class="seal ${k < p.tokens ? "" : "empty"}">${k < p.tokens ? SEAL : ""}</span>`).join("")}${p.tokens > S.goal ? Array.from({ length: p.tokens - S.goal }, () => `<span class="seal">${SEAL}</span>`).join("") : ""}</div>
      ${p.out && S.phase === "play" ? '<span class="flag outf">Out of the round</span><span class="stamp">Out</span>' : prot ? '<span class="flag prot">Protected by the Handmaid</span>' : turn ? '<span class="flag">Taking a turn…</span>' : '<span class="flag">&nbsp;</span>'}
      ${i !== S.you && !p.out && S.phase === "play" ? `<div class="backs">${Array.from({ length: p.handCount }, () => "<i></i>").join("")}</div>` : ""}
      <div class="disc">${p.discards.map((c) => `<span class="mini" data-tip="${c}"><b>${c}</b>${cname(c)}</span>`).join("") || '<span class="flag">No cards played yet</span>'}</div>${nudge}${S.phase === "lobby" && S.isHost && p.bot ? `<button class="btn sm" data-rmbot="${i}">Remove</button>` : ""}</div>`;
  }).join("");
}
function renderDeskOld() {
  const targeting = choosing && TARGETS.has(choosing.card);
  $("#desk").innerHTML = S.players.map((p, i) => {
    const turn = S.phase === "play" && (S.pending?.by ?? S.turn) === i;
    const can = targeting && !p.out && !p.protected && (choosing.card === 5 || i !== S.you);
    return `<div class="env ${turn ? "turn" : ""} ${p.out ? "out" : ""} ${i === S.you ? "me" : ""} ${can ? "target" : ""}" ${can ? `data-target="${i}" role="button" tabindex="0"` : ""}>
      <h3><i style="background:${p.color}"></i>${esc(p.name)}${i === S.you ? " (you)" : ""}</h3>
      <div class="seals" title="${p.tokens} favor token${p.tokens === 1 ? "" : "s"}">${Array.from({ length: S.goal }, (_, k) => `<span class="seal ${k < p.tokens ? "" : "empty"}">${k < p.tokens ? SEAL : ""}</span>`).join("")}${p.tokens > S.goal ? Array.from({ length: p.tokens - S.goal }, () => `<span class="seal">${SEAL}</span>`).join("") : ""}</div>
      ${p.out ? '<span class="flag outf">Out of the round</span>' : p.protected ? '<span class="flag prot">Protected by the Handmaid</span>' : turn ? '<span class="flag">Taking a turn…</span>' : '<span class="flag">&nbsp;</span>'}
      ${i !== S.you && !p.out && S.phase === "play" ? `<div class="backs">${Array.from({ length: p.handCount }, () => "<i></i>").join("")}</div>` : ""}
      <div class="disc">${p.discards.map((c) => `<span class="mini" data-tip="${c}"><b>${c}</b>${cname(c)}</span>`).join("") || '<span class="flag">No cards played yet</span>'}</div></div>`;
  }).join("");
}
function renderMid() {
  const pile = S.phase === "lobby" ? "" : `<div class="deck" title="Draw pile">${S.deck}<small>draw pile · ${S.deck} card${S.deck === 1 ? "" : "s"}</small></div>`;
  $("#pile").innerHTML = pile;
  let st = "";
  if (S.phase === "lobby") st = `${S.players.length} suitor${S.players.length === 1 ? "" : "s"} at the table. ${S.isHost ? `<div class="actions"><button class="btn primary" data-act="start" ${S.players.length < 2 ? "disabled" : ""}>Begin the courtship</button><button class="btn" data-act="copy">Copy invite</button></div><div class="actions"><button class="btn sm" data-addbot="normal" ${S.players.length >= 6 ? "disabled" : ""}>Add bot: Normal</button><button class="btn sm" data-addbot="hard" ${S.players.length >= 6 ? "disabled" : ""}>Add bot: Hard</button></div>` : "Waiting for the host to begin…"}`;
  else if (S.phase === "play") {
    const w = S.pending?.by ?? S.turn;
    st = myTurn() ? (choosing ? `Choose ${choosing.card === 5 ? "any suitor (even yourself)" : "another suitor"} for your <b>${cname(choosing.card)}</b> — click their envelope. <div class="actions"><button class="btn" data-act="cancel">Cancel</button></div>` : "Your turn: <b>play one of your two letters</b>.")
      : S.pending ? `${who(w)} is choosing a card to keep (Chancellor).` : `${who(w)} is taking a turn.`;
  } else st = S.phase === "over" ? `<b>${S.winners.map((i) => pname(i)).join(" & ")}</b> won the Princess's heart!` + (S.isHost ? `<div class="actions"><button class="btn primary" data-act="start">Play again</button></div>` : "") : `The round is over.${S.isHost ? `<div class="actions"><button class="btn primary" data-act="next">Next round</button><button class="btn" data-act="showRound">Round result</button></div>` : ""}`;
  const pk = me()?.peek;
  if (pk && S.phase === "play") st += `<div class="peek">You saw ${pname(pk.of)}'s hand: <b>${pk.card} · ${cname(pk.card)}</b>${pk.mine != null ? ` (you had ${pk.mine})` : ""}.</div>`;
  $("#status").innerHTML = st;
}
function renderHand() {
  const p = me(); if (!p || S.phase === "lobby") { $("#hand").innerHTML = ""; return; }
  if (p.out && S.phase === "play") { $("#hand").innerHTML = '<p class="flag" style="color:#efe5cfaa">You are out of this round. Watch the others…</p>'; return; }
  const hand = p.hand ?? [], can = myTurn() && !choosing;
  $("#hand").innerHTML = hand.map((v, i) => { const forced = hand.length === 2 && hand.includes(8) && (hand.includes(7) || hand.includes(5)) && v !== 8; return `<button class="letter ${can && !forced ? "can" : ""}" data-play="${i}" data-tip="${v}" ${can && !forced ? "" : "disabled"}><b>${v}</b>${em(v)}<h4>${cname(v)}</h4><p>${esc(S.cards[v].text)}</p><span class="cnt">${S.cards[v].count} in the deck</span></button>`; }).join("");
}
function renderRef() {
  $("#reference").innerHTML = `<h3>The court</h3>${Object.keys(S.cards).map(Number).reverse().map((v) => { const left = S.cards[v].count - seen(v); return `<div class="ref" data-tip="${v}"><b>${v}</b><span>${cname(v)}</span><span class="left ${left ? "" : "zero"}">${left} of ${S.cards[v].count} unseen</span></div>`; }).join("")}`;
}
function logLine(e) {
  switch (e.t) {
    case "round": return `<b>Round ${e.n}</b> begins — ${pname(e.first)} first.`;
    case "play": return `${who(e.by)} played ${cname(e.card)}${e.noEffect ? " (no one to target)" : e.target != null ? ` on ${who(e.target)}` : ""}${e.guess != null ? `, naming ${cname(e.guess)}` : ""}.`;
    case "guardHit": return `${who(e.who)} had the ${cname(e.card)}!`;
    case "guardMiss": return `${who(e.who)} did not have the ${cname(e.card)}.`;
    case "priest": return `${who(e.by)} looked at ${who(e.who)}'s hand.`;
    case "baron": return e.loser == null ? "The Baron found a tie." : `${who(e.loser)} lost the comparison.`;
    case "prince": return `${who(e.who)} discarded ${cname(e.card)} and drew anew.`;
    case "king": return `${who(e.by)} traded hands with ${who(e.who)}.`;
    case "chancellor": return `${who(e.by)} returned ${e.returned} card${e.returned === 1 ? "" : "s"} to the bottom.`;
    case "princess": return `${who(e.who)} let go of the Princess!`;
    case "out": return `${who(e.who)} is out of the round.`;
    case "roundEnd": return `<b>${e.winners.map(pname).join(" & ")}</b> won the round${e.spy != null ? `; ${pname(e.spy)} earns the Spy's token` : ""}.`;
    case "over": return `<b>${e.winners.map(pname).join(" & ")} win the game!</b>`;
  }
  return "";
}
function renderLog() {
  for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  const el = $("#log"); el.innerHTML = LOG.map((e) => logLine(e)).filter(Boolean).map((l) => `<li>${l}</li>`).join(""); el.scrollTop = el.scrollHeight;
}
function roundHTML() {
  const r = S.roundResult; if (!r) return "";
  return `<h2>${S.phase === "over" ? `${S.winners.map(pname).join(" & ")} win${S.winners.length === 1 && S.winners[0] !== S.you ? "s" : ""}!` : "The round is over"}</h2>
    <ul class="reslist">${S.players.map((p, i) => `<li><span>${who(i)} ${r.winners.includes(i) ? "— delivered the letter" : p.out ? "— out" : ""}${r.spy === i ? " · Spy bonus" : ""}</span><span>${r.hands[i] != null ? `<span class="mini"><b>${r.hands[i]}</b>${cname(r.hands[i])}</span>` : ""} ${Array.from({ length: p.tokens }, () => `<span class="seal">${SEAL}</span>`).join("")}</span></li>`).join("")}</ul>
    <div class="foot">${S.isHost ? (S.phase === "over" ? `<button class="btn primary" data-act="start">Play again</button>` : `<button class="btn primary" data-act="next">Next round</button>`) : ""}<button class="btn" data-act="close">Close</button></div>`;
}
function chancellorHTMLOld() {
  const h = me().hand;
  return `<h2>The Chancellor</h2><p>Keep one card. The other ${h.length - 1} go to the bottom of the deck.</p><div class="picks">${h.map((v, i) => `<button class="pickp" data-keep="${i}">${v} · ${cname(v)}</button>`).join("")}</div>`;
}
function guardHTML(target) {
  return `<h2>The Guard</h2><p>Name a card (not the Guard). If ${pname(target)} holds it, they are out.</p><div class="picks">${[0, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => `<button class="pickp" data-guess="${v}" data-tip="${v}" ${S.cards[v].count - seen(v) <= 0 ? "disabled" : ""}>${v} · ${cname(v)}</button>`).join("")}</div><div class="foot"><button class="btn" data-act="cancel">Cancel</button></div>`;
}
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700); }
const showRef = () => openModal(`<h2>Card reference</h2>${Object.keys(S.cards).map(Number).reverse().map((v) => `<p><b style="font-family:'IM Fell English';font-size:22px;color:#9b2335">${v} · ${cname(v)}</b> <i>(${S.cards[v].count} in the deck)</i><br>${esc(S.cards[v].text)}</p>`).join("")}<div class="foot"><button class="btn primary" data-act="close">Close</button></div>`);
$("#refBtn").onclick = () => S && showRef();

// Hover tooltip: card text and how many are in the deck.
document.addEventListener("mouseover", (e) => { const el = e.target.closest("[data-tip]"); const tip = $("#tip"); if (!el || !S) { tip.hidden = true; return; } tip.innerHTML = tipText(Number(el.dataset.tip)); tip.hidden = false; });
document.addEventListener("mousemove", (e) => { const tip = $("#tip"); if (tip.hidden) return; tip.style.left = Math.min(innerWidth - 300, e.clientX + 16) + "px"; tip.style.top = Math.min(innerHeight - 140, e.clientY + 16) + "px"; });
document.addEventListener("click", (e) => {
  const pl = e.target.closest("[data-play]");
  if (pl && !pl.disabled) {
    const i = Number(pl.dataset.play), card = me().hand[i];
    const valid = S.players.some((p, j) => j !== S.you && !p.out && !p.protected);
    if (TARGETS.has(card) && (card === 5 || valid)) { choosing = { index: i, card }; render(); return; }
    send({ type: "play", index: i }); return;
  }
  const tg = e.target.closest("[data-target]");
  if (tg && choosing) {
    const t = Number(tg.dataset.target);
    if (choosing.card === 1) { choosing.target = t; openModal(guardHTML(t)); return; }
    send({ type: "play", index: choosing.index, target: t }); choosing = null; return;
  }
  const gs = e.target.closest("[data-guess]"); if (gs && choosing) { send({ type: "play", index: choosing.index, target: choosing.target, guess: Number(gs.dataset.guess) }); choosing = null; closeModal(); return; }
  const kp = e.target.closest("[data-keep]"); if (kp) { const k = Number(kp.dataset.keep), n = me().hand.length; chan = { n, keep: k, order: me().hand.map((_, i) => i).filter((i) => i !== k) }; openModal(chancellorHTML()); return; }
  const mv = e.target.closest("[data-mv]"); if (mv && chan) { const o = chan.order, at = o.indexOf(Number(mv.dataset.mv)), to = mv.dataset.dir === "down" ? at - 1 : at + 1; if (to >= 0 && to < o.length) [o[at], o[to]] = [o[to], o[at]]; openModal(chancellorHTML()); return; }
  const ca = e.target.closest("[data-act='chanBack'],[data-act='chanDone']");
  if (ca && chan) { if (ca.dataset.act === "chanBack") { chan.keep = null; openModal(chancellorHTML()); } else { send({ type: "chancellor", keep: chan.keep, order: chan.order }); chan = null; closeModal(); } return; }
  const ab = e.target.closest("[data-addbot]"); if (ab) { if (!ab.disabled) send({ type: "addBot", level: ab.dataset.addbot }); return; }
  const rb = e.target.closest("[data-rmbot]"); if (rb) { send({ type: "removeBot", seat: Number(rb.dataset.rmbot) }); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "cancel") { choosing = null; closeModal(); render(); }
  else if (a === "close") closeModal();
  else if (a === "showRound") openModal(roundHTML());
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; }
  else { send({ type: a }); if (a === "next" || a === "start") closeModal(); }
});
// ---------- the court: discarded cards in order ----------
function renderCourt() {
  const C = S.phase === "lobby" ? [] : S.court || [];
  $("#reference").innerHTML = `<h3>The court</h3><p class="csub">Every card discarded or removed this round, in the order it happened. Hover a card for details.</p>
    <div class="court">${C.length ? C.map((x) => `<span class="cc ${x.how === "aside" ? "aside" : ""}" data-tip="${x.c}">${em(x.c)}<b>${x.c}</b><small>${cname(x.c)}</small>${x.how === "aside" ? "<i>set aside</i>" : ""}</span>`).join("") : '<span class="flag" style="color:#efe5cfaa">No cards discarded yet.</span>'}</div>`;
}
// ---------- the Chancellor: keep one, then order the rest (clearly marked bottom) ----------
function chancellorHTML() {
  const h = me().hand; if (!chan || chan.n !== h.length) chan = { n: h.length, keep: null, order: [] };
  const face = (v, i) => `<button class="lc" data-keep="${i}" data-tip="${v}">${em(v)}<b>${v}</b><span>${cname(v)}</span></button>`;
  if (chan.keep == null) return `<h2>The Chancellor</h2><p><b>Step 1 of 2.</b> Choose the card to <b>keep</b> in your hand.</p><div class="lcrow">${h.map(face).join("")}</div>`;
  const shown = [...chan.order].reverse(); // displayed top → bottom
  return `<h2>The Chancellor</h2><p><b>Step 2 of 2.</b> You keep <b>${cname(h[chan.keep])}</b>. Arrange the others under the deck.</p>
    <div class="stackv"><div class="deckrest">▲ Top of the deck (drawn next) · ${S.deck} card${S.deck === 1 ? "" : "s"}</div>
    ${shown.map((hi, k) => { const last = k === shown.length - 1; return `<div class="retc ${last ? "bottom" : ""}"><span class="lc small">${em(h[hi])}<b>${h[hi]}</b><span>${cname(h[hi])}</span></span><span class="pos">${last ? "Very bottom of the deck" : `${shown.length - 1 - k} above the bottom`}</span>${shown.length > 1 ? `<button class="btn sm" data-mv="${hi}" data-dir="${last ? "up" : "down"}">${last ? "Move up ▲" : "Move down ▼"}</button>` : ""}</div>`; }).join("")}
    <div class="deckbottom">▼ Bottom of the deck</div></div>
    <div class="foot"><button class="btn" data-act="chanBack">Back</button><button class="btn primary" data-act="chanDone">Confirm</button></div>`;
}
// ---------- animations: Baron (only the two players see the cards) and Guard ----------
function fxLayer(html, ms) { const d = document.createElement("div"); d.className = "fxlayer"; d.innerHTML = html; document.body.append(d); setTimeout(() => d.classList.add("gone"), ms - 400); setTimeout(() => d.remove(), ms); }
const bigCard = (v, label, cls = "") => `<div class="fxc ${cls}"><div class="face">${em(v)}<b>${v}</b><span>${cname(v)}</span></div><em>${label}</em></div>`;
function fxBaron(e) {
  const pk = me()?.peek; if (!pk || pk.mine == null) return;
  const other = e.by === S.you ? e.who : e.by, res = e.loser == null ? "tie" : e.loser === S.you ? "lose" : "win";
  const L = bigCard(pk.mine, "You", res === "win" ? "hitR" : res === "lose" ? "koL" : "tieL"), R = bigCard(pk.card, esc(S.players[other].name), res === "lose" ? "hitL" : res === "win" ? "koR" : "tieR");
  fxLayer(`<div class="fxwrap"><h4>The Baron · compare hands</h4><div class="duel">${L}<span class="vs">vs</span>${R}</div><p class="fxmsg">${res === "tie" ? "A tie! Both letters stay." : res === "win" ? `Knockout! ${esc(S.players[other].name)} is out of the round.` : "Knocked out! Your letter is lost."}</p></div>`, 3200);
  sfx.whoosh(0.9); res === "tie" ? sfx.bounce(1.1) : sfx.slam(1.15);
}
function fxGuard(e) {
  const hit = e.t === "guardHit", v = e.card, shards = [0, 1, 2, 3].map((k) => `<div class="shard s${k}"><div class="face">${em(v)}<b>${v}</b><span>${cname(v)}</span></div></div>`).join("");
  fxLayer(`<div class="fxwrap"><h4>${who(e.by)} plays the Guard on ${who(e.who)}: “${cname(v)}?”</h4><div class="duel guard ${hit ? "hit" : "miss"}">${bigCard(1, "Guard", "guardc")}<div class="fxc tgt">${hit ? shards : ""}<div class="cback"></div><em>${pname(e.who)}</em></div></div>
    <p class="fxmsg">${hit ? `Correct! ${pname(e.who)} held the ${cname(v)} and is out.` : `Wrong guess. No ${cname(v)} there.`}</p></div>`, 3300);
  sfx.whoosh(0.5); if (hit) { sfx.slam(0.8); sfx.shatter(1.3); } else sfx.bounce(0.85);
}
// ---------- royal end screen ----------
function royalHTML() {
  const rows = S.players.map((p, i) => [p, i]).sort((a, b) => b[0].tokens - a[0].tokens), top = rows.slice(0, 3), [wp, wi] = rows[0];
  const D = [1.3, 0.75, 0.25], H = [150, 112, 84], NUM = ["I", "II", "III"];
  const petals = Array.from({ length: 34 }, () => `<i style="left:${Math.random() * 100}%;--d:${(1.4 + Math.random() * 2.4).toFixed(2)}s;--x:${Math.round(Math.random() * 120 - 60)}px;--s:${(0.7 + Math.random() * 0.7).toFixed(2)}"></i>`).join("");
  return `<div class="royal"><div class="petals">${petals}</div><div class="crownbig">♛</div>
    <h2>Long live ${wi === S.you ? "you" : esc(wp.name)}!</h2><p class="rsub">${S.winners.length > 1 ? `${S.winners.map(pname).join(" & ")} share the Princess's favor.` : `The Princess has accepted ${wi === S.you ? "your" : "their"} letter. Congratulations!`}</p>
    <div class="rpod">${[1, 0, 2].filter((k) => top[k]).map((k) => { const [p, i] = top[k]; return `<div class="rcol r${k}" style="--d:${D[k]}s"><span class="rname"><i style="background:${p.color}"></i>${i === S.you ? "You" : esc(p.name)}</span><span class="rseals">${Array.from({ length: p.tokens }, () => `<span class="seal">${SEAL}</span>`).join("")}</span><div class="rblk" style="height:${H[k]}px"><b>${NUM[k]}</b></div></div>`; }).join("")}</div>
    <ul class="reslist">${rows.map(([p, i], k) => `<li><span>${k + 1}. ${who(i)}</span><span>${p.tokens} favor token${p.tokens === 1 ? "" : "s"}</span></li>`).join("")}</ul>
    <div class="foot">${S.isHost ? `<button class="btn primary" data-act="start">Play again</button>` : ""}<button class="btn" data-act="close">Close</button></div></div>`;
}
boot();
