// No Thanks! table client (Riso Zine).
// Two states: S is the server's latest word, D is what is drawn. New events play one by one from D toward S.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Each confetti ink is printed with a second ink slightly off register, as a two-colour riso pass would.
const CONFETTI = [["#ff4f9a", "#1f8a96"], ["#1f8a96", "#ff4f9a"], ["#ff4f9a", "#5a3e7a"], ["#1d2a44", "#ff4f9a"], ["#ff9cc6", "#1f8a96"]];
let S = null, D = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true;
let queue = [], playing = false, lastNudge = 0, nudgeAt = 0, overShown = 0, soundOn = localStorage.getItem("nt-sound") !== "off";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "nt-seat-" + c;

// ---------- connection ----------
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state);
    else if (m.type === "congrats") onCongrats(m);
    else if (m.type === "error") toast(esc(m.message));
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn pink" data-act="retake">Play here</button></div>`);
    if (e.code === 4002) { localStorage.removeItem(seatKey(room)); return openModal(`<h2>Removed</h2><p>The host removed you from this table.</p><div class="foot"><a class="btn pink" href="/">Back to the start</a></div>`); }
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("nt-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => {
  e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  localStorage.setItem("nt-name", name);
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
};

// ---------- sound ----------
let actx = null;
function tone(f, at = 0, dur = 0.2, type = "sine", g = 0.07) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
function noise(at, dur, g = 0.15, f = 2000) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = "bandpass"; fl.frequency.value = f; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); } catch {} }
const sfx = {
  chip: () => { tone(1320, 0, 0.06, "triangle", 0.06); tone(990, 0.04, 0.08, "triangle", 0.05); },
  take: () => { noise(0, 0.25, 0.25, 1400); tone(392, 0.05, 0.18, "triangle", 0.06); },
  flip: () => noise(0, 0.12, 0.18, 3200),
  turn: () => { tone(587, 0, 0.18, "triangle"); tone(880, 0.12, 0.28, "triangle"); },
  nudge: () => [0, 0.2].forEach((a) => tone(1046, a, 0.45, "sine", 0.09)),
  fanfare: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, i === 3 ? 0.8 : 0.2, "triangle", 0.08)); },
};
const syncSound = () => $("#soundBtn").classList.toggle("off", !soundOn);
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("nt-sound", soundOn ? "on" : "off"); syncSound(); };
syncSound();

// ---------- model helpers ----------
const n = () => S.players.length;
const band = (v) => (v < 12 ? 1 : v < 20 ? 2 : v < 28 ? 3 : 4);
const runsOf = (cards) => { const o = []; for (const c of [...cards].sort((a, b) => a - b)) { const l = o.at(-1); if (l && c === l.at(-1) + 1) l.push(c); else o.push([c]); } return o; };
const points = (cards) => runsOf(cards).reduce((t, r) => t + r[0], 0);
const nameOf = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const plural = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
const drawn = () => ({ card: S.card, pot: S.pot, turn: S.turn, deck: S.deck, players: S.players.map((p) => ({ chips: p.chips, cards: [...p.cards] })) });
const myTurnNow = () => S.phase === "play" && !playing && S.turn === S.you;

// ---------- state ----------
function onState(next) {
  const prev = S; S = next;
  $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  const wasFirst = first; first = false;
  if (wasFirst || !D || S.phase === "lobby" || evs.length > 14 || evs.some((e) => e.t === "start") || (prev && prev.players.length !== S.players.length)) {
    queue = []; D = drawn(); render();
    if (!wasFirst && evs.some((e) => e.t === "start")) { const f = document.querySelector(".face .card"); f?.classList.add("flip"); sfx.flip(); if (S.turn === S.you) sfx.turn(); }
    if (wasFirst && S.phase === "over") overShown = S.games;
  } else { queue.push(...evs); render(); pump(); }
  const nid = S.nudge?.id ?? 0;
  if (!wasFirst && nid > lastNudge) {
    nudgeAt = Date.now(); setTimeout(() => S && render(), 1600);
    if (S.nudge.to === S.you) {
      sfx.nudge(); toast(`<b>${nameOf(S.nudge.from)}</b> nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}. It's your move!`);
      const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
    }
  }
  lastNudge = nid;
}
async function pump() {
  if (playing) return;
  playing = true; render();
  while (queue.length) await step(queue.shift());
  D = drawn(); playing = false; render();
  if (S.phase === "play" && S.turn === S.you) sfx.turn();
  if (S.phase === "over" && overShown !== S.games) { overShown = S.games; sfx.fanfare(); celebrate({ seed: 1, ribbons: true, stamp: winnerLine() }); setTimeout(() => openModal(resultsHTML()), 1400); }
  if (heldCheer) { const m = heldCheer; heldCheer = null; setTimeout(() => onCongrats(m), 1800); }
}
async function step(e) {
  const fast = REDUCED || document.hidden || queue.length > 6;
  if (e.t === "pass") {
    const src = rectOf(`[data-seat="${e.by}"] .chipsrc`);
    D.pot = e.pot; const dp = D.players[e.by]; if (dp && dp.chips != null) dp.chips--;
    D.turn = (e.by + 1) % n(); render();
    bubble(e.by, `No thanks!${e.auto ? "<small>auto</small>" : ""}`);
    const chips = document.querySelectorAll("#pot .chip"), last = chips[chips.length - 1];
    if (last && src && !fast) { last.style.visibility = "hidden"; await fly('<i class="chip"></i>', src, last.getBoundingClientRect(), e.auto ? 340 : 440, 40); last.style.visibility = ""; }
    sfx.chip(); await sleep(fast ? 60 : e.auto ? 140 : 220);
  } else if (e.t === "take") {
    const faceR = rectOf(".face .card"), potEls = [...document.querySelectorAll("#pot .chip")].map((c) => c.getBoundingClientRect());
    const dp = D.players[e.by]; dp.cards.push(e.card); if (dp.chips != null) dp.chips += e.pot;
    D.pot = 0; D.card = null; render();
    bubble(e.by, e.pot ? `Mine! +${e.pot}` : "Mine!", "take"); sfx.take();
    const target = document.querySelector(`[data-seat="${e.by}"] .card[data-n="${e.card}"]`), bank = rectOf(`[data-seat="${e.by}"] .chipsrc`);
    if (target && faceR && !fast) {
      target.classList.add("ghost");
      const size = target.classList.contains("md") ? "md" : "sm";
      await Promise.all([fly(cardHTML(e.card, size), faceR, target.getBoundingClientRect(), 620, 30),
        ...potEls.map((r, i) => sleep(i * 45).then(() => bank && fly('<i class="chip"></i>', r, bank, 480, 24)))]);
      target.classList.remove("ghost");
    }
    await sleep(fast ? 60 : 160);
  } else if (e.t === "flip") {
    D.card = e.card; D.deck = e.left; D.turn = e.by; D.pot = 0; render();
    const f = document.querySelector(".face .card"); if (f && !fast) f.classList.add("flip");
    sfx.flip(); await sleep(fast ? 60 : 420);
  } else if (e.t === "over") {
    D = drawn(); render();
  }
}

// ---------- drawing ----------
const cardHTML = (v, size, extra = "") => `<div class="card ${size} ${extra}" data-n="${v}" data-band="${band(v)}"><span class="cn tl">${v}</span><span class="num">${v}</span><span class="cn br">${v}</span></div>`;
const runsHTML = (cards, size) => runsOf(cards).map((r) => `<div class="run ${size}">${r.map((c, i) => cardHTML(c, size).replace("<div ", `<div style="z-index:${r.length - i}" `)).join("")}${r.length > 1 ? `<span class="counts" title="Only the ${r[0]} counts in this run">=${r[0]}</span>` : ""}</div>`).join("");
// Chips land anywhere on the face-up card, often on each other. Positions come from the card and the chip count,
// so every screen, and every redraw, puts each chip in the same place.
const spot = (card, i) => { let h = (card * 7919 + i * 104729) >>> 0; const r = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0), h / 2 ** 32); return [14 + r() * 72, 11 + r() * 78]; };
const potHTML = (card, k) => Array.from({ length: k }, (_, i) => { const [x, y] = spot(card, i); return `<i class="chip" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%"></i>`; }).join("");
// Your chips sit in a small heap: three on the bottom, then two, then one, then a second layer on top.
const HEAP = [[0, 52], [48, 52], [96, 52], [24, 30], [72, 30], [48, 8], [8, 40], [88, 40], [48, 20]];
const bankHTML = (k) => HEAP.slice(0, Math.min(k, HEAP.length)).map(([x, y]) => `<i class="chip" style="left:calc(${x} * var(--u));top:calc(${y} * var(--u))"></i>`).join("");

function render() {
  if (!S) return;
  $("#roomTag").textContent = `Room ${S.code}`;
  $("#infoTag").textContent = S.phase === "lobby" ? `${plural(n(), "player")} · waiting` : `${plural(n(), "player")} · game ${S.games}`;
  renderOpps(); renderMid(); renderMe();
}
function renderOpps() {
  if (S.phase === "lobby" || S.you < 0) { $("#opps").innerHTML = ""; return; }
  const order = Array.from({ length: n() - 1 }, (_, k) => (S.you + 1 + k) % n());
  const nd = S.nudge, mine = nd && nd.from === S.you && Date.now() - nudgeAt < 1500;
  $("#opps").innerHTML = order.map((i) => {
    const p = S.players[i], d = D.players[i] ?? { chips: null, cards: [] }, turn = S.phase === "play" && D.turn === i;
    const canNudge = turn && !playing && S.turn === i && S.phase === "play" && !p.bot;
    return `<article class="seat opp ${turn ? "turn" : ""} ${p.online ? "" : "off"}" data-seat="${i}">
      <div class="who"><span class="dot ${p.online ? "" : "off"}"></span><b>${esc(p.name)}</b>${p.host ? '<span class="host">host</span>' : ""}${p.bot ? `<span class="host">bot · ${p.level}</span>` : ""}</div>
      <span class="state">${canNudge ? `<button class="nudge" data-act="nudge">Nudge${mine && nd.count > 1 ? ` ×${nd.count}` : ""}</button>` : turn ? "deciding…" : p.online ? `cards ${points(d.cards)}` : "offline"}</span>
      <div class="fist chipsrc ${d.chips != null ? "known" : ""}" title="${d.chips != null ? plural(d.chips, "chip") : "Chips are kept hidden"}">${d.chips != null ? d.chips : "?"}</div>
      <div class="runs">${d.cards.length ? runsHTML(d.cards, "sm") : '<span class="hint">no cards yet</span>'}</div>
      <span class="bubble"></span>
    </article>`;
  }).join("");
}
function renderMid() {
  if (S.phase === "lobby") { $("#mid").innerHTML = lobbyHTML(); return; }
  const over = S.phase === "over", d = D;
  const face = d.card != null ? `<div class="face">${cardHTML(d.card, "lg")}<div class="pot" id="pot">${potHTML(d.card, d.pot)}</div></div><div class="potn"><b>${d.pot}</b> ${d.pot === 1 ? "chip" : "chips"} on the card</div>`
    : `<div class="face"><div class="empty">${over ? "The stack is gone." : "…"}</div><div class="pot" id="pot"></div></div><div class="potn">&nbsp;</div>`;
  $("#mid").innerHTML = `<span class="spacer"></span>
    <div class="stack"><div class="deck">${d.deck ? cardHTML("", "lg", "back").replace('<span class="num"></span>', '<span class="num">?</span>') : `<div class="empty">empty</div>`}</div><span>${plural(d.deck, "card")} in the stack<br>9 left in the box</span></div>
    <div class="facewrap">${face}</div>
    <div class="side">${over ? overSide() : playSide()}</div>`;
}
function playSide() {
  const me = S.players[S.you], chips = me?.chips ?? 0, my = myTurnNow(), w = S.players[S.turn];
  const status = playing ? `<div class="status">…</div>` : my ? `<div class="status"><b>Your turn.</b> Take the ${S.card} or pay a chip.</div>`
    : `<div class="status">Waiting on <b>${esc(w.name)}</b>.</div>`;
  const acts = `<button class="act pass" data-act="pass" ${my && chips > 0 ? "" : "disabled"}>No thanks!<small>${chips > 0 ? `Pay 1 chip, ${chips} left` : "No chips left: you must take"}</small></button>
    <button class="act take" data-act="take" ${my ? "" : "disabled"}>Take ${S.card ?? ""}<small>and the ${plural(S.pot, "chip")} on it</small></button>`;
  return status + acts + autoHTML(chips);
}
// Standing order: keep saying No thanks while the card reaches you with at most N chips. The four choices are the
// chip counts the card would carry on each of its next four visits if everyone else keeps passing.
function autoHTML(chips) {
  const arr = S.arrivals; if (!arr || S.you < 0) return "";
  const on = S.auto, gap = (S.you - S.turn + n()) % n();
  const label = (k) => (k === 0 ? (gap === 0 ? "now" : "next visit") : `${k + 1} visits`);
  const btns = arr.map((v, k) => `<button data-auto="${v}" class="${on != null && on >= v ? "on" : ""}" ${chips >= k + 1 && !playing ? "" : "disabled"} title="Pay up to ${plural(k + 1, "chip")} to keep passing this card">≤ ${v}<small>${label(k)}</small></button>`).join("");
  return `<div class="auto"><p>Auto No thanks while this card has up to … chips when it reaches you</p><div class="row">${btns}<button data-auto="off" ${on == null ? "disabled" : ""}>off</button></div>
    ${on != null ? `<span class="armed">Armed: passing the ${S.card} up to ${on} chips.</span>` : ""}</div>`;
}
function overSide() {
  const r = S.result; if (!r) return "";
  const names = r.winners.map(nameOf).join(" & ");
  return `<div class="status"><b>${names} ${r.winners.length === 1 && r.winners[0] !== S.you ? "wins" : "win"}!</b></div>
    <button class="btn pink" data-act="results">Final scores</button>
    <button class="btn teal cheer" data-act="cheer">Congratulate</button>
    ${S.isHost ? `<button class="btn" data-act="start">Rematch</button>` : '<span class="hint">The host can start a rematch.</span>'}`;
}
function renderMe() {
  if (S.phase === "lobby" || S.you < 0) { $("#me").innerHTML = ""; $("#me").className = "me"; return; }
  const d = D.players[S.you], pts = points(d.cards), turn = S.phase === "play" && D.turn === S.you;
  $("#me").className = `me seat ${turn && !playing ? "turn" : ""}`;
  $("#me").dataset.seat = S.you;
  $("#me").innerHTML = `<div class="bank"><div class="pile chipsrc">${bankHTML(d.chips ?? 0)}</div><span>${plural(d.chips ?? 0, "chip")}</span></div>
    <div class="runs">${d.cards.length ? runsHTML(d.cards, "md") : '<span class="hint">Cards you take land here. Consecutive numbers form a run, and only its lowest card counts.</span>'}</div>
    <div class="score">${esc(S.players[S.you].name)}: cards ${pts} − chips ${d.chips ?? 0}<b>${pts - (d.chips ?? 0)}</b></div>
    <span class="bubble"></span>`;
}
function lobbyHTML() {
  const host = S.isHost, k = n();
  return `<div class="lobby"><h2>Room ${S.code}</h2>
    <ol>${S.players.map((p, i) => `<li><span class="dot ${p.online ? "" : "off"}"></span><b>${esc(p.name)}${i === S.you ? " (you)" : ""}</b>${p.host ? '<span class="tag">host</span>' : ""}${p.bot ? `<span class="tag">bot · ${p.level}</span>` : ""}${host && i !== S.you ? `<button class="btn sm" data-kick="${i}">Remove</button>` : ""}</li>`).join("")}</ol>
    ${host ? `<div class="row"><span class="hint">Add a bot</span><button class="btn sm" data-bot="normal" ${k >= 7 ? "disabled" : ""}>Normal</button><button class="btn sm" data-bot="hard" ${k >= 7 ? "disabled" : ""}>Hard</button></div>` : ""}
    <p class="hint">${k < 3 ? `Waiting for ${plural(3 - k, "more player")}. ` : ""}Up to 7 can play. Each starts with ${k <= 5 ? 11 : k === 6 ? 9 : 7} chips.</p>
    <div class="row">${host ? `<label><input type="checkbox" id="openChips" ${S.options.openChips ? "checked" : ""}> Show everyone's chips</label>` : `<span class="hint">Chips are ${S.options.openChips ? "shown" : "hidden"}. Waiting for the host to start.</span>`}</div>
    <div class="row"><button class="btn teal" data-act="copy">Copy invite link</button>${host ? `<button class="btn pink" data-act="start" ${k < 3 ? "disabled" : ""}>Deal the cards</button>` : ""}</div></div>`;
}
function resultsHTML() {
  const r = S.result; if (!r) return "";
  const rows = [...r.rows].sort((a, b) => a.score - b.score);
  let rank = 0, prev = null;
  return `<h2>${r.winners.map(nameOf).join(" & ")} ${r.winners.length === 1 && r.winners[0] !== S.you ? "wins" : "win"}!</h2>
    <ol class="results">${rows.map((x, k) => { if (x.score !== prev) { rank = k + 1; prev = x.score; } return `<li class="${r.winners.includes(x.seat) ? "win" : ""}"><span class="rank">${rank}</span>
      <span class="nm">${nameOf(x.seat)}</span><div class="rruns runs">${x.cards.length ? runsHTML(x.cards, "sm") : '<span class="hint">no cards</span>'}</div>
      <span class="sum">cards ${x.points} − chips ${x.chips}<b>${x.score}</b></span></li>`; }).join("")}</ol>
    <div class="foot">${S.removed ? `<div class="removed">Left in the box: ${S.removed.map((v) => cardHTML(v, "sm")).join("")}</div>` : ""}<button class="btn teal cheer" data-act="cheer">Congratulate</button>${S.isHost ? `<button class="btn pink" data-act="start">Rematch</button>` : ""}<button class="btn" data-act="close">Close</button></div>`;
}
const RULES = `<h2>How to play</h2><div class="rules">
  <p>Cards run from 3 to 35. Nine are left in the box unseen, so nobody knows which numbers are missing.</p>
  <h3>On your turn</h3><ul><li><b>No thanks!</b> Pay one chip onto the card and pass it to your left.</li><li><b>Take it.</b> Keep the card and every chip on it, then flip the next card and decide again.</li><li>With no chips left you must take the card.</li></ul>
  <h3>Scoring</h3><ul><li>Each card scores its number. Points are bad.</li><li>In a run of consecutive numbers only the lowest card counts: 13, 14, 15, 16 scores 13.</li><li>Each chip you hold takes one point off. Lowest total wins.</li></ul>
  <h3>Auto No thanks</h3><ul><li>Set it any time. The four choices show how many chips the card will carry on its next four visits to you if everyone keeps passing.</li><li>The table passes for you until the card reaches you with more chips than your limit, then hands you the choice. It clears when someone takes the card. Nobody else sees it.</li></ul>
  </div><div class="foot"><button class="btn pink" data-act="close">Got it</button></div>`;
$("#rulesBtn").onclick = () => openModal(RULES);
$("#roomTag").onclick = () => copyInvite($("#roomTag"));

// ---------- effects ----------
const rectOf = (q) => document.querySelector(q)?.getBoundingClientRect();
function fly(html, from, to, ms, lift = 50) {
  const wrap = document.createElement("div"); wrap.innerHTML = html; const el = wrap.firstElementChild; el.classList.add("flyer"); document.body.append(el);
  const w = el.offsetWidth, h = el.offsetHeight;
  const a = { x: from.left + from.width / 2 - w / 2, y: from.top + from.height / 2 - h / 2 }, b = { x: to.left + to.width / 2 - w / 2, y: to.top + to.height / 2 - h / 2 };
  const m = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - lift };
  const anim = el.animate([{ transform: `translate(${a.x}px,${a.y}px)` }, { transform: `translate(${m.x}px,${m.y}px) rotate(10deg)`, offset: 0.5 }, { transform: `translate(${b.x}px,${b.y}px)` }],
    { duration: ms, easing: "cubic-bezier(.4,0,.2,1)" });
  // A hidden tab pauses animations, so never let one hold up the event queue for longer than it should take.
  return Promise.race([anim.finished.catch(() => {}), sleep(ms + 150)]).then(() => el.remove());
}
function bubble(seatIdx, html, cls = "") {
  const b = document.querySelector(`[data-seat="${seatIdx}"] .bubble`); if (!b) return;
  b.innerHTML = html; b.className = `bubble ${cls}`; void b.offsetWidth; b.classList.add("on");
  clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove("on"), 800);
}
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3400); setTimeout(() => t.remove(), 3900); }
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
function copyInvite(btn) {
  const url = `${location.origin}/?room=${S.code}`, old = btn.textContent;
  navigator.clipboard?.writeText(url).then(() => { btn.textContent = "Link copied!"; setTimeout(() => (btn.textContent = old), 1400); }, () => toast(esc(url)));
}
// A cheer that arrives while this screen is still playing the last moves waits, so it never spoils the reveal.
let heldCheer = null;
function onCongrats(m) {
  if (playing) { heldCheer = m; return; }
  const ribbons = m.n % 2 === 0;
  celebrate({ seed: m.n, ribbons, sound: ribbons ? "/confetti-pop-sound-effect.mp3" : "/confetti-pop.mp3" });
  for (const b of document.querySelectorAll(".cheer")) {
    b.querySelector(".celebrate-count")?.remove();
    const badge = Object.assign(document.createElement("span"), { className: "celebrate-count", textContent: "×" + m.n });
    b.append(badge); setTimeout(() => badge.remove(), 2000);
  }
}
const winnerLine = () => { const w = S.result.winners; return { title: w.includes(S.you) ? (w.length > 1 ? "you tied!" : "you win!") : `${w.map((i) => esc(S.players[i].name)).join(" & ")} ${w.length > 1 ? "tie" : "wins"}!`, sub: `lowest score: ${S.result.rows[w[0]].score}` }; };
// Confetti and streamers from the Wits & Wagers congratulate button, inked in this table's riso colours.
function celebrate({ seed = 0, ribbons = true, sound, stamp, colors = CONFETTI } = {}) {
  if (sound && soundOn) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
  if (REDUCED) return;
  const width = innerWidth, height = innerHeight, layer = document.createElement("div");
  layer.className = "celebrate-layer"; layer.setAttribute("aria-hidden", "true"); document.body.append(layer);
  if (stamp) layer.insertAdjacentHTML("beforeend", `<div class="win-stamp"><span class="a">${stamp.title}</span><span class="b">${stamp.title}</span><small>${stamp.sub}</small></div>`);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement("i"), early = i % 4 === 0, dir = i % 8 === 0 ? -1 : 1;
    const origin = early ? width * (dir < 0 ? 0.1 : 0.9) : Math.random() * width, drift = early ? dir * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    const [main, off] = colors[(i + seed) % colors.length]; flake.className = ["dot", "", "dash"][i % 3]; flake.style.background = main; flake.style.setProperty("--off", off); layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => { const p = f / 20; return { transform: `translate(${origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase)}px,${height * (early ? 0.77 : 1.07) * p}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 }; });
    flake.animate(frames, { duration: early ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: "both" }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement("canvas"), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext("2d");
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = "round"; ink.lineJoin = "round"; ink.globalCompositeOperation = "multiply"; layer.append(canvas);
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
          const [main, off] = colors[i % colors.length];
          for (const [col, dx, dy] of [[off, 3, 2], [main, 0, 0]]) {
            ink.strokeStyle = col; ink.lineWidth = r.thickness + 1; ink.beginPath();
            r.points.forEach((pt, j) => { const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13); if (j === 0) ink.moveTo(pt.x + dx, pt.y + dy); else ink.lineTo(pt.x + curl + dx, pt.y + curl * 0.4 + dy); });
            ink.stroke();
          }
        });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}

// ---------- input ----------
document.addEventListener("click", (e) => {
  const au = e.target.closest("[data-auto]");
  if (au && !au.disabled) { send({ type: "auto", upTo: au.dataset.auto === "off" ? null : Number(au.dataset.auto) }); return; }
  const bot = e.target.closest("[data-bot]"); if (bot && !bot.disabled) { send({ type: "addBot", level: bot.dataset.bot }); return; }
  const kick = e.target.closest("[data-kick]"); if (kick) { send({ type: "kick", seat: Number(kick.dataset.kick) }); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "close") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "copy") copyInvite(b);
  else if (a === "results") openModal(resultsHTML());
  else if (a === "cheer") send({ type: "congrats" });
  else if (a === "pass" || a === "take") { if (myTurnNow()) send({ type: a }); }
  else { send({ type: a }); if (a === "start") closeModal(); }
});
document.addEventListener("change", (e) => { if (e.target.id === "openChips") send({ type: "options", openChips: e.target.checked }); });
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input") || !S || !myTurnNow()) return;
  if (e.key === "n" || e.key === "N") send({ type: "pass" });
  if (e.key === "t" || e.key === "T") send({ type: "take" });
});
boot();
