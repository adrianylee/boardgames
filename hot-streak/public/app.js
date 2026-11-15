// Hot Streak — race-program client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, LOG = [], logSeq = 0, auto = true, autoT = 0, picks = [], soundOn = localStorage.getItem("hs-sound") !== "off", lastNudge = 0, nudgeAt = 0, shown = "";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "hs-seat-" + c;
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
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("hs-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => { e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim(); localStorage.setItem("hs-name", name); try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; } };

let actx = null;
function tone(f, at = 0, dur = 0.15, type = "square", g = 0.05) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
const sfx = { flip: () => tone(500, 0, 0.05, "triangle", 0.06), fall: () => tone(160, 0, 0.3, "sawtooth"), finish: () => [784, 988, 1175].forEach((f, i) => tone(f, i * 0.08, 0.25, "triangle", 0.08)), dq: () => { tone(300, 0, 0.15); tone(200, 0.15, 0.3); }, go: () => [440, 440, 440, 880].forEach((f, i) => tone(f, i * 0.35, i === 3 ? 0.5 : 0.15, "square", 0.06)), bell: () => [0, 0.2].forEach((a) => tone(1046, a, 0.5, "sine", 0.1)), cash: () => [1319, 1568].forEach((f, i) => tone(f, i * 0.07, 0.2, "triangle", 0.08)) };
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("hs-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); };
$("#soundBtn").classList.toggle("on", soundOn);

// ---------- helpers ----------
const mascot = (k) => window.MASCOTS[S.mascots[k]];
const accent = (k) => window.MASCOT_ACCENT[S.mascots[k]];
const art = (k, view = "-10 -16 140 200") => `<svg viewBox="${view}">${mascot(k).svg}</svg>`;
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const money = (v) => (v < 0 ? `−$${-v}` : `$${v}`);
const ordinal = (n) => ["1st", "2nd", "3rd", "4th"][n];
function cardHTML(c, cls = "", attrs = "") {
  if (c.k === "multi") return `<div class="rc multi ${cls}" ${attrs}><span class="word">All mascots</span><span class="big">${c.recover ? "↺" : (c.n > 0 ? "+" : "") + c.n}</span><span class="word">${c.recover ? "recover" : "no collisions"}</span></div>`;
  const big = c.k === "num" ? c.n : c.k === "star" ? "★" : c.k === "swerve" ? c.n : c.k === "recover" ? c.n : c.k === "fall" ? "⤵" : "⟲";
  const word = c.k === "num" ? "" : c.k === "star" ? "next star" : c.k === "fall" ? "fall down" : c.k === "turn" ? "turn around" : c.k === "swerve" ? `swerve ${c.dir === "L" ? "left" : "right"}` : "recover";
  return `<div class="rc ${c.start ? "start" : ""} ${cls}" style="--accent:${accent(c.m)}" ${attrs} title="${esc(mascot(c.m).name)}"><span class="face">${art(c.m)}</span><span class="big">${big}</span><span class="word">${word || esc(mascot(c.m).name.split(" ")[0])}</span></div>`;
}
function ticketHTML(t, extra = "") {
  if (t.kind === "mascot") {
    const tier = S.mascotTiers[t.tier];
    return `<div class="tk ${t.double ? "dbl" : ""}" style="--accent:${accent(t.m)}"><span class="s">${esc(mascot(t.m).name)}</span><div class="body">${t.side ? `<div class="row"><span>${t.side}</span>${tier[t.side].map((v, i) => `<b>$${v}</b><small>${ordinal(i)}</small>`).join(" ")}</div>` : ["safe", "risky"].map((sd) => `<div class="row"><span>${sd}</span>${tier[sd].map((v, i) => `<b>$${v}</b><small>${ordinal(i)}</small>`).join(" ")}</div>`).join("")}${extra}</div></div>`;
  }
  const tier = S.sideTiers[t.tier];
  return `<div class="tk ${t.yes ? "yes" : "no"} ${t.double ? "dbl" : ""}"><span class="s">${t.yes ? "YES" : "NO"}</span><div class="body">${t.side ? `<div class="row"><span>${t.side}</span><b>$${tier[t.side][0]}</b><small>right</small> <b>${money(tier[t.side][1])}</b><small>wrong</small></div>` : ["safe", "risky"].map((sd) => `<div class="row"><span>${sd}</span><b>$${tier[sd][0]}</b><small>right</small> <b>${money(tier[sd][1])}</b><small>wrong</small></div>`).join("")}${extra}</div></div>`;
}
const waitingIdx = () => (S.phase === "draft" ? S.draft.order[0] : S.phase === "submit" ? S.players.findIndex((p) => !p.submitted) : S.phase === "double" ? S.players.findIndex((p) => !p.tickets.some((t) => t.double)) : -1);

// ---------- state ----------
function onState(next) {
  S = next; $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  if (!first) for (const e of evs) {
    if (e.t === "flip") sfx.flip(); if (e.t === "fall") sfx.fall(); if (e.t === "finish") { sfx.finish(); toast(`${esc(mascot(e.m).name)} crosses the line!`); }
    if (e.t === "dq") { sfx.dq(); toast(`${esc(mascot(e.m).name)} is DISQUALIFIED (${e.why === "ko" ? "knocked out" : "out of bounds"})!`); }
    if (e.t === "go") sfx.go(); if (e.t === "payout") sfx.cash(); if (e.t === "reshuffle") toast("Reshuffle! The track folds shorter.");
  }
  const nid = S.nudge?.id ?? 0; if (!first && nid > lastNudge) { nudgeAt = Date.now(); if (S.nudge.to === S.you) { sfx.bell(); toast(`${pname(S.nudge.from)} nudged you!`); } } lastNudge = nid;
  first = false;
  if (S.phase !== "submit") picks = [];
  render();
  const key = `${S.race}-${S.phase}`;
  if ((S.phase === "payout" || S.phase === "over") && shown !== key) { shown = key; const html = S.phase === "over" ? overHTML() : payoutHTML(); if (html) setTimeout(() => openModal(html), 900); }
  clearTimeout(autoT);
  if (S.phase === "race" && S.isHost && auto) autoT = setTimeout(() => send({ type: "flip" }), 1500);
}
function render() {
  $("#mastTop").textContent = S.phase === "lobby" ? "Official program · gates open" : `Race ${S.race} of 3 · ${S.phase === "race" ? "they're off!" : S.phase === "draft" ? "betting window" : S.phase === "submit" ? "slip a card into the deck" : S.phase === "double" ? "pick a ticket to double" : S.phase === "payout" ? "payouts" : "final results"}`;
  $("#mastSide").textContent = S.sideBet != null && S.phase !== "lobby" ? `Side bet: ${S.sideBets[S.sideBet]}` : "";
  const w = waitingIdx(), nd = S.nudge, mine = nd && nd.from === S.you && Date.now() - nudgeAt < 2000;
  $("#nudge").innerHTML = w >= 0 && w !== S.you ? `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${mine ? ` ×${nd.count}` : ""}</button>` : "";
  renderField(); renderTrack(); renderPanel(); renderHand(); renderPlayers(); renderLog();
}
function renderField() {
  if (!S.mascots.length) { $("#field").innerHTML = `<h3>Today's field</h3><p>Four of twenty mascots are drawn at random when the game starts.</p>`; return; }
  $("#field").innerHTML = `<h3>Today's field</h3>` + [0, 1, 2, 3].map((k) => {
    const m = mascot(k), r = S.runners[k];
    const st = !r ? "" : r.done === "dq" ? "Disqualified" : r.done === "finish" ? "Finished" : r.fallen ? "Fallen down" : r.face < 0 ? "Running backwards" : "";
    return `<div class="mc" style="--bg:${m.bg};--accent:${accent(k)}"><span class="art">${art(k)}</span><div><b>${esc(m.name)}</b><small>${esc(m.team)}</small>${st ? `<span class="st">${st}</span>` : ""}</div><span class="ln">${k + 1}</span></div>`;
  }).join("");
}
function renderTrack() {
  const T = S.track, cols = T + 1;
  const lanes = [0, 1, 2, 3].map(() => `<div class="lane">${Array.from({ length: cols }, (_, i) => { const pos = i; return `<div class="sp ${pos === T ? "finish" : ""} ${S.stars.includes(pos) ? "star" : ""} ${S.folds.includes(pos) ? "fold" : ""} ${pos < S.back ? "gone" : ""}"></div>`; }).join("")}</div>`).join("");
  const toks = (S.runners ?? []).map((r, k) => { if (!S.mascots.length) return ""; const x = ((Math.max(0, Math.min(T, r.pos)) + 0.5) / cols) * 100, y = ((r.lane + 0.5) / 4) * 100; return `<div class="tok ${r.fallen ? "fallen" : ""} ${r.face < 0 ? "back" : ""} ${r.done ? "done" : ""}" style="left:${x}%;top:${y}%;--accent:${accent(k)}" title="${esc(mascot(k).name)}">${art(k)}<i class="ring"></i></div>`; }).join("");
  $("#track").innerHTML = lanes + toks;
  const last = S.flipped?.at(-1);
  $("#flips").innerHTML = S.phase === "race" || S.phase === "payout" ? `<div class="deck">${S.deckLeft}<small>cards left${S.burned ? ` · ${S.burned} burned` : ""}</small></div>${last ? cardHTML(last) : ""}${S.phase === "race" ? `<button class="btn" data-act="flip">Flip</button>${S.isHost ? `<button class="btn" data-act="auto">${auto ? "Pause" : "Auto-flip"}</button>` : ""}` : ""}` : "";
}
function renderPanel() {
  const ph = S.phase, me = S.players[S.you];
  if (ph === "lobby" || ph === "over") { $("#panel").innerHTML = `<div class="box"><h2>${ph === "over" ? "That's the meeting!" : "Gates open"}</h2><p>${S.players.length} punter${S.players.length === 1 ? "" : "s"}: ${S.players.map((p) => esc(p.name)).join(", ")}. Everyone starts with $10.</p>${S.isHost ? `<button class="btn primary" data-act="start" ${S.players.length < 2 ? "disabled" : ""}>${ph === "over" ? "New meeting" : "Start the meeting"}</button>` : "<p>Waiting for the host…</p>"} <button class="btn" data-act="copy">Copy invite</button> ${ph === "over" ? `<button class="btn" data-act="results">Final results</button>` : ""}</div>`; return; }
  const myTurn = ph === "draft" && S.draft.order[0] === S.you;
  const stacks = S.stacks.map((st, i) => {
    const top = st.tiers[0], t = { kind: st.kind, m: st.m, yes: st.yes, tier: top };
    if (top == null) return `<div class="tk empty"><span class="s">${st.kind === "mascot" ? esc(mascot(st.m).name) : st.yes ? "YES" : "NO"}</span><div class="body">Empty</div></div>`;
    return ticketHTML(t, `<div class="left">${st.tiers.length} left · ${["top", "middle", "bottom"][top]} ticket</div>${myTurn ? `<div class="acts"><button class="btn" data-draft="${i}" data-side="safe">Safe</button><button class="btn primary" data-draft="${i}" data-side="risky">Risky</button></div>` : ""}`);
  }).join("");
  const mine = me?.tickets.length ? `<div class="mytk">${me.tickets.map((t, k) => (ph === "double" && !me.tickets.some((x) => x.double) ? `<button class="tk-wrap" data-double="${k}" style="border:0;background:none;padding:0">${ticketHTML(t)}</button>` : ticketHTML(t))).join("")}</div>` : "";
  const msg = ph === "draft" ? (myTurn ? "Your pick: take the top ticket from any stack, then choose Safe or Risky." : `${pname(S.draft.order[0])} is drafting (snake order).`) : ph === "double" ? (me.tickets.some((t) => t.double) ? "Waiting for the others to pick a ticket to double." : "Final race! Click one of your tickets to pay out DOUBLE (losses double too).") : ph === "submit" ? (me.submitted ? "Your card is in. Waiting for the others…" : "Choose a secret card from your hand to slip into the race deck.") : ph === "race" ? "And they're off! Cheer (or boo)." : "Payouts!";
  $("#panel").innerHTML = `<div class="box"><h2>${ph === "race" ? "The race" : "Betting window"}</h2><p>${msg}</p>${ph === "draft" || ph === "double" || ph === "submit" ? `<div class="stacks">${stacks}</div>` : ""}${mine ? `<h2 style="margin-top:12px">Your tickets</h2>${mine}` : ""}
    ${S.raceDeck && ph !== "race" ? `<h2 style="margin-top:12px">The race deck (face up until the start)</h2><div class="hand">${S.raceDeck.map((c) => cardHTML(c, "small")).join("")}</div>` : ""}</div>`;
}
function renderHand() {
  const me = S.players[S.you]; if (!me?.hand || S.phase === "lobby" || S.phase === "over") { $("#hand").innerHTML = ""; return; }
  const can = S.phase === "submit" && !me.submitted, need = S.players.length === 2 ? 2 : 1;
  $("#hand").innerHTML = `<h2>Your secret cards</h2>${me.hand.map((c) => `<button class="rcb" data-card="${c.id}" style="border:0;background:none;padding:0" ${can ? "" : "disabled"}>${cardHTML(c, picks.includes(c.id) ? "sel" : "")}</button>`).join("")}${can ? `<button class="btn primary" data-act="submit" ${picks.length === need ? "" : "disabled"}>Slip ${need > 1 ? "them" : "it"} into the deck</button>` : ""}`;
}
function renderPlayers() {
  const w = waitingIdx();
  $("#players").innerHTML = S.players.map((p, i) => `<div class="pl ${i === w ? "turn" : ""}"><span>${esc(p.name)}${i === S.you ? " (you)" : ""} <small>${p.tickets.length} ticket${p.tickets.length === 1 ? "" : "s"}${S.phase === "submit" ? (p.submitted ? " · card in" : " · choosing") : ""}</small></span><span class="cash">$${p.money}</span></div>`).join("");
}
function logLine(e) {
  const n = (m) => esc(mascot(m)?.name ?? "?");
  switch (e.t) {
    case "race": return `<b>Race ${e.n}</b> — side bet: ${esc(S.sideBets[e.sideBet])}`;
    case "drafted": return `${pname(e.by)} took a ${e.ticket.side} ${e.ticket.kind === "mascot" ? n(e.ticket.m) : e.ticket.yes ? "YES" : "NO"} ticket.`;
    case "go": return "<b>3, 2, 1… GO!</b>";
    case "flip": { const c = e.card; return c.k === "multi" ? `All mascots ${c.recover ? "recover" : `move ${c.n}`}.` : `${n(c.m)}: ${c.k === "num" ? `move ${c.n}` : c.k === "star" ? "to the next star" : c.k === "fall" ? "falls down" : c.k === "turn" ? "turns around" : c.k === "swerve" ? `${c.n} and swerve ${c.dir === "L" ? "left" : "right"}` : `recover and move ${c.n}`}.`; }
    case "collide": return `Collision! ${n(e.hit)} is knocked over.`;
    case "finish": return `<b>${n(e.m)} finishes!</b>`;
    case "dq": return `<b>${n(e.m)} DQ'd</b> (${e.why === "ko" ? "knocked out" : "out of bounds"}).`;
    case "reshuffle": return "Deck out — reshuffle and fold the track.";
    case "payout": return `Result: ${e.places.map((m) => n(m)).join(", ")}. Side bet: ${e.yes ? "YES" : "NO"}.`;
  }
  return "";
}
function renderLog() { for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; } const el = $("#log"); el.innerHTML = LOG.map(logLine).filter(Boolean).map((l) => `<li>${l}</li>`).join(""); el.scrollTop = el.scrollHeight; }
function payoutHTML() {
  const po = S.payouts; if (!po) return "";
  return `<h2>Race ${S.race} results</h2><div class="podium">${po.places.map((m, i) => `<div style="height:${[110, 96, 84, 74][i]}px"><b>${ordinal(i)}</b>${art(m)}</div>`).join("")}</div>
    <p><b>Side bet:</b> ${esc(S.sideBets[S.sideBet])} — <b>${po.yes ? "YES" : "NO"}</b></p>
    <table class="pays">${po.pays.map((p) => `<tr><td>${pname(p.pi)}</td><td>${p.lines.map((l) => `${l.t.kind === "mascot" ? esc(mascot(l.t.m).name) : l.t.yes ? "YES" : "NO"} (${l.t.side}${l.t.double ? ", ×2" : ""}): ${money(l.v)}`).join(" · ")}</td><td>${p.total >= 0 ? "+" : "−"}$${Math.abs(p.total)}</td></tr>`).join("")}</table>
    <div class="foot">${S.isHost ? `<button class="btn primary" data-act="next">${S.race >= 3 ? "Final results" : `On to race ${S.race + 1}`}</button>` : ""}<button class="btn" data-act="close">Close</button></div>`;
}
// Life outcomes (original text) by final bankroll.
const LIFE = [[0, "You leave with empty pockets and a strong opinion about mascots."], [5, "Enough for a lukewarm stadium pretzel. You eat it with dignity."], [10, "You end exactly where you started, which is its own kind of victory."], [15, "You buy a foam finger and wave it at strangers on the bus."], [20, "You frame your winning ticket. Guests are forced to admire it."], [30, "You treat the whole row to nachos and become a local legend."], [40, "You buy a tiny racehorse-shaped trophy for yourself. You earned it."], [55, "You start a newsletter about mascot racing. It has three loyal readers."], [70, "You buy a vintage mascot costume and wear it to brunch."], [90, "You are carried out of the stadium on the shoulders of a hot dog."], [120, "You have won so much that the mascots now bet on YOU."]];
const life = (v) => LIFE.filter(([m]) => v >= m).at(-1)[1];
function overHTML() {
  const rows = S.players.map((p, i) => [p, i]).sort((a, b) => b[0].money - a[0].money);
  return `<h2>Final results</h2><table class="pays">${rows.map(([p, i]) => `<tr><td><b>${pname(i)}</b></td><td>${esc(life(p.money))}</td><td>$${p.money}</td></tr>`).join("")}</table><div class="foot">${S.isHost ? `<button class="btn primary" data-act="start">New meeting</button>` : ""}<button class="btn" data-act="close">Close</button></div>`;
}
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 2600); setTimeout(() => t.remove(), 3100); }
document.addEventListener("click", (e) => {
  const d = e.target.closest("[data-draft]"); if (d) return send({ type: "draft", stack: Number(d.dataset.draft), side: d.dataset.side });
  const db = e.target.closest("[data-double]"); if (db) return send({ type: "double", ticket: Number(db.dataset.double) });
  const cd = e.target.closest("[data-card]"); if (cd && !cd.disabled) { const id = cd.dataset.card, need = S.players.length === 2 ? 2 : 1; picks = picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id].slice(-need); renderHand(); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "submit") send({ type: "submit", cards: picks });
  else if (a === "auto") { auto = !auto; render(); if (auto && S.phase === "race") send({ type: "flip" }); }
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "results") openModal(overHTML());
  else if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; }
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else { send({ type: a }); if (a === "next" || a === "start") $("#modal").hidden = true; }
});
boot();
