"use strict";
const $ = (q) => document.querySelector(q);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FLIP_GAP = 450;   // mirrors src/engine.js
const FLIP_MS = 380;
// Nobody reacts to a card within 80 ms of seeing it, so a ring that soon after a reveal is about the table before it.
const REVEAL_HOLD = 80;

// S is the server's latest word. D is what is drawn: it trails S while the animation queue plays the events in between.
let S = null, D = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0;
let shownV = 0, lockedUntil = 0, flipReadyAt = 0, flipTimer = 0, flipTries = 0, flipSentV = -1, rangAt = 0, jobs = 0, chain = Promise.resolve();
let soundOn = localStorage.getItem("hg-sound") !== "off", lastNudge = null, nudgeN = 0, nudgeT = 0, resultFor = 0, verdictT = 0;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "hg-seat-" + c;

// ---------- seat and socket ----------
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; probe(); setTimeout(probe, 400); setTimeout(probe, 900); };
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "rt") return sock.send(JSON.stringify({ type: "rtack", k: m.k }));
    if (m.type === "state") onState(m.state);
    else if (m.type === "cur") onCursor(m);
    else if (m.type === "ring") onRingRefused(m.result);
    else if (m.type === "flip") onFlipRefused();
    else if (m.type === "error") toast(esc(m.message));
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`);
    if (e.code === 4002) { localStorage.removeItem(seatKey(room)); location.href = "/"; return; }
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
const probe = () => send({ type: "rt" });
setInterval(probe, 2000);
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); else if (!document.hidden) send({ type: "sync" }); });
async function boot() {
  $("#hero").innerHTML = `<div class="cf">${face({ f: "strawberry", n: 3 })}</div><div class="minibell"></div><div class="cf">${face({ f: "banana", n: 2 })}</div>`;
  $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn));
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("hg-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => {
  e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  localStorage.setItem("hg-name", name);
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
};

// ---------- sound (all synthesized) ----------
let ctx = null;
function audio() { if (!soundOn) return null; try { ctx ??= new AudioContext(); if (ctx.state === "suspended") ctx.resume(); return ctx; } catch { return null; } }
function tone(f, at = 0, dur = 0.15, type = "sine", g = 0.1, f2 = 0) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + at, o = c.createOscillator(), v = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.004); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(v).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, from, to, g = 0.12) {
  const c = audio(); if (!c) return;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(), bp = c.createBiquadFilter(), v = c.createGain(), t = c.currentTime;
  src.buffer = buf; bp.type = "bandpass"; bp.Q.value = 1.2; bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + dur);
  v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp).connect(v).connect(c.destination); src.start(t);
}
const sfx = {
  // A desk bell: a bright fundamental with two inharmonic partials and a long tail.
  ding: (g = 0.16) => { tone(2093, 0, 1.3, "sine", g); tone(2093 * 2.76, 0, 0.7, "sine", g * 0.35); tone(2093 * 5.4, 0, 0.3, "sine", g * 0.15); tone(1046, 0, 0.5, "triangle", g * 0.2); },
  flip: () => { noise(0.09, 2400, 700, 0.1); tone(190, 0.05, 0.07, "sine", 0.08, 110); },
  sweep: () => noise(0.5, 500, 3200, 0.1),
  win: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.08, 0.35, "triangle", 0.09)),
  wrong: () => { tone(196, 0, 0.22, "square", 0.06); tone(147, 0.18, 0.4, "sawtooth", 0.06); },
  pay: () => tone(520, 0, 0.09, "triangle", 0.06, 360),
  out: () => [440, 370, 311, 262].forEach((f, i) => tone(f, i * 0.14, 0.28, "triangle", 0.07)),
  turn: () => { tone(880, 0, 0.09, "sine", 0.05); tone(1175, 0.08, 0.12, "sine", 0.05); },
  nudge: () => { sfx.ding(0.12); setTimeout(() => sfx.ding(0.12), 170); },
  over: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.5, "triangle", 0.1)),
};
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("hg-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); if (soundOn) sfx.ding(0.08); };

// ---------- art: chunky flat fruit, drawn here ----------
const FRUIT = {
  banana: { name: "bananas", svg: '<path d="M4.5 19.5c7.5 6.5 20 3.5 23.5-10l2.4 1C28.5 26.5 13 32 3 23.5z" fill="#f4c84a"/><path d="M6.5 22.5c7 3.5 16.5.5 20.5-8" fill="none" stroke="#fbe08a" stroke-width="1.6" stroke-linecap="round"/><path d="M28.2 9.8l1-3.3" stroke="#7a5a1e" stroke-width="2.4" stroke-linecap="round"/><circle cx="3.8" cy="21.6" r="1.3" fill="#7a5a1e"/>' },
  strawberry: { name: "strawberries", svg: '<path d="M16 30c-8.5-4.5-12-11-10.5-17 1-4 6-4.5 10.5-2 4.5-2.5 9.5-2 10.5 2C28 19 24.5 25.5 16 30z" fill="#e0485a"/><path d="M9.5 8.5l6.5 3 6.5-3-2.5-3.5-4 2.5-4-2.5z" fill="#5aa04a"/><path d="M16 4v4" stroke="#3f7a35" stroke-width="2" stroke-linecap="round"/><g fill="#ffe2b0"><circle cx="11" cy="16" r="1"/><circle cx="16" cy="18.5" r="1"/><circle cx="21" cy="16" r="1"/><circle cx="13.5" cy="22" r="1"/><circle cx="18.5" cy="22.5" r="1"/></g>' },
  lime: { name: "limes", svg: '<circle cx="16" cy="17" r="12" fill="#5fa83a"/><circle cx="16" cy="17" r="9.6" fill="#c8ea9a"/><path d="M16 7.4v19.2M6.4 17h19.2M9.2 10.2l13.6 13.6M22.8 10.2 9.2 23.8" stroke="#5fa83a" stroke-width="1.5"/><circle cx="16" cy="17" r="1.8" fill="#5fa83a"/>' },
  plum: { name: "plums", svg: '<circle cx="16" cy="19" r="11" fill="#8a5ca8"/><path d="M9 16.5c1-3.5 4-5.5 7-5.5" fill="none" stroke="#b792cf" stroke-width="2.2" stroke-linecap="round"/><path d="M16 9.5q0-4.5 3.5-6" fill="none" stroke="#5a3b1d" stroke-width="2.2" stroke-linecap="round"/><path d="M18.5 6.5c3-2.5 6-2 8-.5-2 2.5-5 3-8 .5z" fill="#5aa04a"/>' },
};
const ROWS = { 1: [1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 1, 2] };
const fruitSvg = (f) => `<svg viewBox="0 0 32 32" aria-hidden="true">${FRUIT[f].svg}</svg>`;
const FRUIT_W = { 1: 64, 2: 52, 3: 46, 4: 46, 5: 41 }; // percent of the card width, so fewer fruit are drawn larger
const face = (c) => ROWS[c.n].map((k) => `<div class="r" style="--fw:${FRUIT_W[c.n]}%">${fruitSvg(c.f).repeat(k)}</div>`).join("");

// ---------- state in ----------
const fromState = (s) => ({ players: s.players.map((p) => ({ draw: p.draw, pile: p.pile, top: p.top, out: p.out })) });
const me = () => S.players[S.you];
const nameOf = (i) => (i === S.you ? "You" : esc(S.players[i].name));
const dot = (i) => `<i style="--c:${S.players[i].color}"></i>`;

function onState(next) {
  const prev = S, fresh = next.events.filter((e) => e.seq > lastSeq);
  S = next;
  lockedUntil = performance.now() + next.lock;
  const snap = !prev || (prev.phase !== next.phase && next.phase !== "over") || prev.players.length !== next.players.length || prev.you !== next.you || document.hidden
    || (fresh.length && fresh[0].seq !== lastSeq + 1 && lastSeq > 0);
  lastSeq = next.events.at(-1)?.seq ?? lastSeq;
  // A flipped card only counts as seen once its face has turned up (see FX.flip); every other change shows at once.
  if (snap || fresh.some((e) => e.t === "bell" || e.t === "deal")) shownV = next.version;
  if (fresh.some((e) => e.t === "flip")) flipReadyAt = performance.now() + FLIP_GAP;
  flipTries = 0;
  if (snap) {
    D = fromState(next);
    render(true);
    if (prev && next.phase === "play") { for (const e of fresh) if (e.t === "deal") enqueue(() => dealFx(e)); }
    if (next.phase === "over") enqueue(() => showResult());
  } else {
    for (const e of fresh) {
      if (e.t === "ring") ringFx(e.p);
      else if (FX[e.t]) enqueue(() => FX[e.t](e));
    }
    render(false);
  }
  onNudge(next.nudge, !prev);
  if (prev && next.phase === "play" && next.turn === next.you && (prev.turn !== next.turn || prev.phase !== "play") && !me().out) sfx.turn();
}
// One animation at a time, in event order. When the queue runs dry the drawing is squared with the server.
function enqueue(job) {
  jobs++;
  chain = chain.then(job).catch((e) => console.error(e)).then(() => { if (--jobs === 0 && S) { D = fromState(S); paintAll(); } });
}

// ---------- render ----------
const LAYOUT = {
  2: [[50, 85], [50, 14]],
  3: [[50, 85], [19, 24], [81, 24]],
  4: [[50, 85], [16, 50], [50, 14], [84, 50]],
  5: [[50, 85], [16, 63], [21, 21], [79, 21], [84, 63]],
  6: [[50, 85], [16, 69], [16, 31], [50, 14], [84, 31], [84, 69]],
};
function render(rebuild) {
  $("#home").hidden = true; $("#game").hidden = false;
  $("#roomTag").textContent = S.code; $("#modeTag").textContent = S.variants[S.settings.variant].name;
  const lobby = S.phase === "lobby";
  $("#lobby").hidden = !lobby; $("#stage").hidden = lobby; $("#status").hidden = lobby;
  if (lobby) { renderLobby(); closeResult(); }
  else { if (rebuild || !$("#seats").children.length) buildSeats(); paintAll(); renderLog(); }
  renderTop();
}
function renderTop() {
  const waiting = S.phase === "play" ? S.turn : S.phase === "lobby" && S.players.length > 1 ? S.host : -1;
  $("#nudgeBtn").hidden = waiting < 0 || waiting === S.you || S.you < 0;
  const salad = S.phase === "play" && S.settings.variant === "salad" && S.you >= 0 && !me().out, live = S.players.filter((p) => !p.out && p.online);
  $("#voteBtn").hidden = !salad;
  if (salad) $("#voteBtn").textContent = `${me().vote ? "Keep playing" : "End game?"} ${live.filter((p) => p.vote).length}/${live.length}`;
}
function renderLobby() {
  const host = S.you === S.host, link = `${location.origin}/?room=${S.code}`, n = S.players.length;
  $("#lobby").innerHTML = `<div class="lobby-card">
    <div><h2>Table ${S.code}</h2></div>
    <div><h4>Invite</h4><div class="invite"><input readonly value="${link}" aria-label="Invite link"><button class="btn sm" data-act="copy">Copy link</button></div></div>
    <div><h4>Players (${n}/6)</h4><ul class="plist">${S.players.map((p, i) => `<li class="${p.online ? "" : "off"}" style="--c:${p.color}"><i></i>${esc(p.name)}${i === S.you ? " <small>(you)</small>" : ""}${p.online ? "" : " <small>offline</small>"}<span class="sp"></span>${i === S.host ? '<span class="badge">host</span>' : ""}${host && i !== S.you ? `<button class="x" data-act="kick" data-seat="${i}" aria-label="Remove ${esc(p.name)}">×</button>` : ""}</li>`).join("")}</ul></div>
    <div><h4>How the game ends</h4><div class="variants">${Object.entries(S.variants).map(([k, v]) => `<button class="vr ${k === S.settings.variant ? "sel" : ""}" data-act="variant" data-v="${k}" ${host ? "" : "disabled"}><b>${v.name}</b><small>${v.text}</small></button>`).join("")}</div></div>
    <div class="lobby-foot">${host ? `<p>${n < 2 ? "Waiting for a second player." : "Everyone here? Deal the cards."}</p><button class="btn primary" data-act="start" ${n < 2 ? "disabled" : ""}>Deal the cards</button>` : `<p>Waiting for ${esc(S.players[S.host].name)} to deal the cards.</p>`}</div>
    <ol class="howto"><li>Take turns flipping your top card onto your fruit pile.</li><li>When the top cards show <b>exactly five</b> of one fruit, ring the bell. First ring wins every fruit pile.</li><li>Ring by mistake and you give one card to each other player.</li><li>Run out of draw cards and you are out. Last player holding cards wins.</li></ol>
  </div>`;
}
function buildSeats() {
  const n = S.players.length, pos = LAYOUT[Math.min(6, Math.max(2, n))], base = Math.max(0, S.you);
  $("#seats").innerHTML = S.players.map((p, i) => {
    const [x, y] = pos[(i - base + n) % n];
    return `<div class="seat ${y < 40 ? "top" : ""} ${x < 40 ? "lft" : x > 60 ? "rgt" : ""} ${i === S.you ? "me" : ""}" data-i="${i}" style="left:${x}%;top:${y}%;--c:${p.color}">
      <div class="piles"><div class="slot deck" data-deck="${i}"></div><div class="slot pile"></div></div><div class="tag"></div></div>`;
  }).join("");
  $("#fx").innerHTML = "";
  tbl.dataset.n = n;
  resetCursors();
}
const seatEl = (i) => $(`.seat[data-i="${i}"]`);
const deckEl = (i) => seatEl(i).querySelector(".deck"), pileEl = (i) => seatEl(i).querySelector(".pile");
const thick = (n) => Math.min(5, Math.ceil(n / 6));
function paintSeat(i) {
  const d = D.players[i], p = S.players[i], el = seatEl(i);
  if (!el || !d) return;
  el.classList.toggle("out", d.out); el.classList.toggle("off", !p.online);
  deckEl(i).innerHTML = d.draw ? `<div class="cb" style="--th:${thick(d.draw)}"></div><b class="cnt">${d.draw}</b>` : "";
  pileEl(i).innerHTML = d.top && d.pile ? `<div class="cf" style="--th:${thick(d.pile)}">${face(d.top)}</div><b class="cnt">${d.pile}</b>` : "";
  const ping = S.pings?.[i];
  el.querySelector(".tag").innerHTML = `${dot(i)}<span class="nm">${esc(p.name)}</span>${p.vote ? '<span class="voted">end?</span>' : ""}${!p.online ? "<small>offline</small>" : ping != null ? `<small class="ping">${ping} ms</small>` : ""}`;
}
function paintTurn() {
  const play = S.phase === "play", st = $("#status");
  for (const el of document.querySelectorAll(".seat")) {
    const i = +el.dataset.i, turn = play && i === S.turn;
    el.classList.toggle("turn", turn);
    el.classList.toggle("can", turn && (i === S.you || (S.you === S.host && !S.players[i].online)));
  }
  $("#bell").classList.toggle("off", !play || S.you < 0 || me().out);
  st.classList.toggle("mine", play && S.turn === S.you);
  if (!play) st.innerHTML = S.phase === "over" ? "Game over." : "";
  else if (S.bell) st.innerHTML = "Ding! Checking who was first…";
  else if (S.turn === S.you) st.innerHTML = "Your turn. Tap your deck <kbd>F</kbd>";
  else {
    const t = S.players[S.turn], hostHelp = !t.online && S.you === S.host;
    st.innerHTML = (me()?.out ? "You are out of cards. " : "") + (hostHelp ? `${esc(t.name)} is offline. Tap their deck to flip for them.` : `${esc(t.name)} flips next. Ring on exactly five <kbd>Space</kbd>`);
  }
}
function paintAll() { if (S.phase === "lobby") return; S.players.forEach((_, i) => paintSeat(i)); paintTurn(); paintPending(); }
function paintPending() {
  if (!S.bell || jobs) return;
  showVerdict("", `<b class="head">Ding!</b><ul>${S.bell.rang.map((p) => `<li>${dot(p)}<span>${nameOf(p)}</span><em>rang</em></li>`).join("")}</ul>`, 1200);
}
const fruitWord = (f, n = 5) => `${n} ${FRUIT[f].name}`;
function renderLog() {
  const lines = [], thisGame = S.events.slice(Math.max(0, S.events.findLastIndex((e) => e.t === "deal")));
  for (const e of thisGame) {
    if (e.t === "deal") lines.push(`<li class="big">Cards dealt. ${nameOf(e.first)} ${e.first === S.you ? "start" : "starts"}.</li>`);
    if (e.t === "bell") {
      const gaps = e.rings.length > 1 ? `<small>${e.rings.map((r) => `${nameOf(r.p)} ${r.p === e.by ? "first" : (r.ms >= 0 ? "+" : "") + r.ms + " ms"}`).join(" · ")}</small>` : "";
      lines.push(e.ok ? `<li><b>${nameOf(e.by)}</b> won ${e.took} cards on ${fruitWord(e.fruit)}.${gaps}</li>`
        : `<li class="bad"><b>${nameOf(e.by)}</b> rang wrong${e.lost ? " and lost the duel" : ` and paid ${e.paid.length} card${e.paid.length === 1 ? "" : "s"}`}.${gaps}</li>`);
    }
    if (e.t === "out") lines.push(`<li class="bad"><b>${nameOf(e.p)}</b> ${e.p === S.you ? "are" : "is"} out of cards.</li>`);
    if (e.t === "duel") lines.push(`<li class="big">Two left. The next wrong ring loses.</li>`);
    if (e.t === "over") lines.push(`<li class="big">Game over. ${e.winners.map(nameOf).join(" and ")} won.</li>`);
  }
  $("#log").innerHTML = lines.reverse().join("");
}

// ---------- animation ----------
const tbl = $("#tbl"), fx = $("#fx");
function spot(el) { const a = el.getBoundingClientRect(), b = tbl.getBoundingClientRect(); return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, w: a.width }; }
const at = (p, extra = "") => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) ${extra}`;
function flyer(from, card) {
  const el = document.createElement("div");
  el.className = "fly"; el.style.width = from.w + "px"; el.style.transform = at(from);
  el.innerHTML = `<div class="in"><div class="cb"></div>${card ? `<div class="cf">${face(card)}</div>` : ""}</div>`;
  fx.append(el);
  return el;
}
// Browsers pause animations in tabs they are not painting, so every flight also ends on a timer and the queue cannot stall.
const play = (el, frames, opts) => Promise.race([el.animate(frames, { fill: "forwards", easing: "cubic-bezier(.4,0,.2,1)", ...opts }).finished.catch(() => {}), wait(opts.duration + (opts.delay ?? 0) + 120)]);
const pop = (el) => { if (el && !reduce) el.animate([{ transform: "scale(1)" }, { transform: "scale(1.55)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" }); };
const popCount = (i, which) => pop(seatEl(i)?.querySelector(`.${which} .cnt`));

function ringFx(p) {
  const mine = p === S.you && performance.now() - rangAt < 1500;
  if (!mine) { sfx.ding(); bellFx(); }
  if (!jobs) paintPending();
}
function bellFx() {
  if (reduce) return;
  $("#bell .dome").animate([{ transform: "rotate(0) scale(1)" }, { transform: "rotate(-13deg) scale(.9)" }, { transform: "rotate(11deg) scale(1.05)" }, { transform: "rotate(-7deg)" }, { transform: "rotate(4deg)" }, { transform: "rotate(0) scale(1)" }], { duration: 560, easing: "ease-out" });
  $("#bell .pulse").animate([{ transform: "scale(.9)", opacity: 0.95 }, { transform: "scale(1.9)", opacity: 0 }], { duration: 650, easing: "ease-out" });
}
function showVerdict(cls, html, ms) {
  const v = $("#verdict");
  clearTimeout(verdictT);
  v.className = "verdict " + cls; v.innerHTML = html;
  if (v.hidden) { v.hidden = false; if (!reduce) v.animate([{ transform: "translateX(-50%) scale(.7)" }, { transform: "translateX(-50%) scale(1)" }], { duration: 220, easing: "cubic-bezier(.3,1.6,.5,1)" }); }
  verdictT = setTimeout(() => { v.hidden = true; }, ms);
}

const FX = {
  async flip(e) {
    const d = D.players[e.p], still = reduce || document.hidden;
    const from = spot(deckEl(e.p)), to = spot(pileEl(e.p));
    d.draw--; paintSeat(e.p);
    sfx.flip();
    shownAfter(e.v, (still ? 0 : FLIP_MS / 2) + REVEAL_HOLD);
    if (!still) {
      const f = flyer(from, e.card), mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - from.w * 0.35 };
      await Promise.all([
        play(f, [{ transform: at(from), width: from.w + "px" }, { transform: at(mid, "scale(1.18)"), width: (from.w + to.w) / 2 + "px", offset: 0.5 }, { transform: at(to), width: to.w + "px" }], { duration: FLIP_MS }),
        play(f.firstChild, [{ transform: "rotateY(0deg)" }, { transform: "rotateY(180deg)" }], { duration: FLIP_MS }),
      ]);
      f.remove();
    }
    d.pile++; d.top = e.card; paintSeat(e.p); popCount(e.p, "pile");
    if (!still) pileEl(e.p).firstChild?.animate([{ transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 140, easing: "ease-out" });
  },
  async bell(e) {
    const rows = e.rings.map((r) => `<li class="${r.p === e.by ? (e.ok ? "win" : "miss") : r.ok ? "" : "miss"}">${dot(r.p)}<span>${nameOf(r.p)}</span><em>${r.p === e.by ? (e.ok ? "first" : "wrong") : (r.ms >= 0 ? "+" : "") + r.ms + " ms"}</em></li>`).join("");
    const second = e.rings.find((r) => r.p !== e.by && r.ms >= 0);
    const head = e.ok ? `${nameOf(e.by)} ${e.by === S.you ? "win" : "wins"} ${fruitWord(e.fruit)}!` : e.lost ? `${nameOf(e.by)} rang wrong and ${e.by === S.you ? "lose" : "loses"}!` : `${nameOf(e.by)} rang wrong`;
    showVerdict(e.ok ? "ok" : "bad", `<b class="head">${head}</b><ul>${rows}</ul>${e.ok && second ? `<span class="by">${nameOf(e.by)} by ${second.ms} ms</span>` : ""}`, e.ok ? 2400 : 1800);
    if (e.ok) {
      sfx.win();
      await wait(reduce ? 0 : 650);
      const to = spot(deckEl(e.by)), flights = [];
      sfx.sweep();
      D.players.forEach((d, i) => {
        if (!d.pile) return;
        const from = spot(pileEl(i)), k = Math.min(3, d.pile), top = d.top;
        d.pile = 0; d.top = null; paintSeat(i);
        if (reduce) return;
        for (let j = 0; j < k; j++) {
          const f = flyer(from, top), delay = flights.length * 55;
          f.firstChild.style.transform = "rotateY(180deg)";
          flights.push(Promise.all([
            play(f, [{ transform: at(from), width: from.w + "px" }, { transform: at(to, `rotate(${(flights.length % 3 - 1) * 14}deg)`), width: to.w + "px" }], { duration: 560, delay, easing: "cubic-bezier(.6,0,.3,1)" }),
            play(f.firstChild, [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0deg)" }], { duration: 420, delay }),
          ]).then(() => f.remove()));
        }
      });
      await Promise.all(flights);
      D.players[e.by].draw += e.took; paintSeat(e.by); popCount(e.by, "deck");
      await wait(reduce ? 0 : 250);
    } else {
      sfx.wrong();
      const el = seatEl(e.by); el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake");
      await wait(reduce ? 0 : 500);
      const from = spot(deckEl(e.by));
      await Promise.all(e.paid.map(async (to, k) => {
        if (!reduce) {
          await wait(k * 150);
          D.players[e.by].draw--; paintSeat(e.by);
          const f = flyer(from), dest = spot(deckEl(to));
          sfx.pay();
          await play(f, [{ transform: at(from) }, { transform: at({ x: (from.x + dest.x) / 2, y: (from.y + dest.y) / 2 - 24 }, "scale(1.15) rotate(8deg)"), offset: 0.5 }, { transform: at(dest) }], { duration: 480 });
          f.remove();
        } else D.players[e.by].draw--;
        D.players[to].draw++; paintSeat(to); popCount(to, "deck");
      }));
      paintSeat(e.by); popCount(e.by, "deck");
    }
  },
  async out(e) {
    D.players[e.p].out = true; paintSeat(e.p); sfx.out();
    toast(e.p === S.you ? "You are <b>out</b> of cards." : `<b>${nameOf(e.p)}</b> is out of cards.`);
    await wait(reduce ? 0 : 350);
  },
  async duel() { toast("<b>Fruit Smoothie:</b> two players left. The next wrong ring loses."); },
  async vote(e) { toast(e.on ? `<b>${nameOf(e.p)}</b> ${e.p === S.you ? "want" : "wants"} to end the game.` : `<b>${nameOf(e.p)}</b> ${e.p === S.you ? "want" : "wants"} to keep playing.`); },
  async over() { await wait(reduce ? 0 : 700); showResult(); },
};
function shownAfter(v, ms) { setTimeout(() => { shownV = Math.max(shownV, v); }, ms); }
async function dealFx(e) {
  toast(`Cards dealt. <b>${nameOf(e.first)}</b> ${e.first === S.you ? "flip" : "flips"} first.`);
  if (reduce) return;
  const c = { ...spot($("#bell")), w: spot(deckEl(0)).w };
  const flights = [];
  S.players.forEach((_, i) => { for (let k = 0; k < 4; k++) { const f = flyer(c), delay = (k * S.players.length + i) * 45; flights.push(play(f, [{ transform: at(c, "scale(.6)"), opacity: 0 }, { transform: at(c, "scale(.9)"), opacity: 1, offset: 0.15 }, { transform: at(spot(deckEl(i))) }], { duration: 380, delay }).then(() => { f.remove(); sfx.flip(); popCount(i, "deck"); })); } });
  await Promise.all(flights);
}

// ---------- live cursors ----------
// Every viewer's table is turned so their own seat sits at the bottom, so a pointer cannot travel as table x/y.
// It travels as its 3 nearest landmarks (the bell, each seat's deck and pile), each with a weight and an offset in
// card widths. The receiver rebuilds the point from the same landmarks in its own layout: over a card it lands on that
// card, and between landmarks it blends smoothly from one to the next, whatever the screen size.
const CUR_MS = 40, CUR_IDLE = 4000, CUR_EASE = 70;
const GLOVE = (c) => `<svg viewBox="0 0 30 34" aria-hidden="true"><path d="M11 3.5c1.9 0 3.2 1.4 3.2 3.3v8.4l7.3 1.3c3.1.6 4.8 3.2 4.3 6.2l-1 6c-.5 2.9-3 5-6 5H13c-2 0-3.8-1-4.9-2.7L3 23.4c-1-1.6-.5-3.6 1.1-4.5 1.4-.8 3.1-.5 4.1.7l-.5-1.2V6.8C7.7 4.9 9.1 3.5 11 3.5z" fill="${c}" stroke="#5a3416" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.4 17.5v5M18.6 18.2v4.6M22.4 19v4" stroke="#5a3416" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const cursors = new Map(); // seat -> { el, a, at, x, y }
let marks = null, curOut = null, curSent = "", curT = 0, curRaf = 0, curLast = 0;
function landmarks() {
  if (!marks) {
    const m = { b: spot($("#bell")) };
    S.players.forEach((_, i) => { m["d" + i] = spot(deckEl(i)); m["p" + i] = spot(pileEl(i)); });
    marks = { m, cw: m.d0.w };
  }
  return marks;
}
const r3 = (v) => Math.round(v * 1000) / 1000;
function encodeCursor(x, y) {
  const { m, cw } = landmarks();
  const near = Object.entries(m).map(([k, p]) => [k, p, Math.max(1, Math.hypot(x - p.x, y - p.y))]).sort((a, b) => a[2] - b[2]).slice(0, 3);
  const w = near.map(([, , d]) => d ** -3), sum = w.reduce((s, v) => s + v, 0);
  return near.map(([k, p], i) => [k, r3(w[i] / sum), r3((x - p.x) / cw), r3((y - p.y) / cw)]);
}
function decodeCursor(a) {
  const { m, cw } = landmarks();
  let x = 0, y = 0, t = 0;
  for (const [k, w, dx, dy] of a) { const p = m[k]; if (p) { x += w * (p.x + dx * cw); y += w * (p.y + dy * cw); t += w; } }
  return t ? { x: x / t, y: y / t } : null;
}
// Leading-edge throttle: the first move goes out at once, then at most one message per CUR_MS carrying the latest point.
function queueCursor(c) { curOut = c; if (!curT) flushCursor(); }
function flushCursor() {
  curT = 0;
  if (curOut == null) return;
  const msg = curOut === "off" ? { type: "cur", off: 1 } : { type: "cur", a: curOut }, s = JSON.stringify(msg);
  curOut = null;
  if (s === curSent) return;
  curSent = s; send(msg);
  curT = setTimeout(flushCursor, CUR_MS);
}
tbl.addEventListener("pointermove", (e) => {
  if (!S || S.phase === "lobby" || S.you < 0) return;
  const b = tbl.getBoundingClientRect();
  queueCursor(encodeCursor(e.clientX - b.left, e.clientY - b.top));
});
tbl.addEventListener("pointerleave", () => queueCursor("off"));
document.addEventListener("visibilitychange", () => { if (document.hidden) queueCursor("off"); });

function onCursor(m) {
  if (!S || m.p === S.you || !S.players[m.p] || S.phase === "lobby") return;
  let c = cursors.get(m.p);
  if (m.off) { if (c) c.at = 0; return; }
  if (!c) {
    const el = document.createElement("div"), p = S.players[m.p];
    el.className = "cur";
    el.innerHTML = `${GLOVE(p.color)}<b><i style="--c:${p.color}"></i>${esc(p.name)}</b>`;
    $("#cursors").append(el);
    cursors.set(m.p, (c = { el, at: 0 }));
  }
  // A cursor that was hidden reappears where it is now rather than gliding in from where it vanished.
  if (!c.el.classList.contains("on")) { const pt = decodeCursor(m.a); if (!pt) return; c.x = pt.x; c.y = pt.y; }
  c.a = m.a; c.at = performance.now();
  if (!curRaf) curRaf = requestAnimationFrame(drawCursors);
}
function drawCursors(now) {
  const k = reduce ? 1 : 1 - Math.exp(-(now - (curLast || now - 16)) / CUR_EASE);
  curLast = now; curRaf = 0;
  let live = false;
  for (const [p, c] of cursors) {
    const on = !!c.at && now - c.at < CUR_IDLE && S.phase !== "lobby" && !!S.players[p]?.online;
    c.el.classList.toggle("on", on);
    if (!on) continue;
    live = true;
    const t = decodeCursor(c.a);
    if (t) { c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k; }
    c.el.style.transform = `translate(${c.x}px, ${c.y}px)`;
  }
  if (live) curRaf = requestAnimationFrame(drawCursors);
  else curLast = 0;
}
function resetCursors() { marks = null; cursors.clear(); $("#cursors").innerHTML = ""; }
new ResizeObserver(() => { marks = null; }).observe(tbl);

// ---------- result ----------
const REASON = { last: "Last player holding cards.", short: "Short & Sweet: two players were left, most cards wins.", smoothie: "Fruit Smoothie: a wrong ring in the final duel.", salad: "Fruit Salad: everyone agreed to stop, most cards wins." };
function showResult() {
  if (S.phase !== "over" || !S.result || resultFor === lastSeq) return;
  resultFor = lastSeq;
  const r = S.result, iWon = r.winners.includes(S.you);
  sfx.over();
  let place = 0, prevKey = null;
  const rows = r.ranking.map((x, k) => {
    const key = x.win ? "w" : x.out ? "o" + k : "c" + x.cards;
    if (key !== prevKey) place = k + 1; prevKey = key;
    return `<li class="${x.win ? "win" : ""} ${x.out ? "gone" : ""}" style="--k:${k};--c:${S.players[x.p].color}"><span class="pl">${place}</span><i></i>${esc(S.players[x.p].name)}${x.p === S.you ? " (you)" : ""}<em>${x.out ? "out of cards" : x.cards + " cards"}</em></li>`;
  }).join("");
  modal(`<h2>${iWon ? (r.winners.length > 1 ? "You share the win!" : "You win!") : r.winners.map((i) => esc(S.players[i].name)).join(" and ") + (r.winners.length > 1 ? " win!" : " wins!")}</h2><p>${REASON[r.reason]}</p><ol class="res">${rows}</ol>
    <div class="foot">${S.you === S.host ? `<button class="btn" data-act="close">See the table</button><button class="btn primary" data-act="again">Back to the lobby</button>` : `<p>Waiting for ${esc(S.players[S.host].name)} to reopen the lobby.</p><button class="btn" data-act="close">See the table</button>`}</div>`, "result");
}
const closeResult = () => { if ($("#modal").dataset.kind === "result") $("#modal").hidden = true; };

// ---------- acting ----------
function ring() {
  if (!S || S.phase !== "play" || S.you < 0 || me().out) return;
  const now = performance.now();
  if (now < lockedUntil || S.bell?.rang.includes(S.you) || now - rangAt < 400) return;
  rangAt = now;
  send({ type: "ring", v: shownV });
  sfx.ding(); bellFx();
}
function onRingRefused(result) {
  if (result === "stale") toast("Too late: that table was already gone. No penalty.");
}
function flip(target = S.you) {
  if (!S || S.phase !== "play" || S.turn !== target) return;
  if (target !== S.you && !(S.you === S.host && !S.players[target].online)) return;
  const now = performance.now();
  if (S.bell || now < lockedUntil) return;
  clearTimeout(flipTimer);
  if (now < flipReadyAt) { flipTimer = setTimeout(() => flip(target), flipReadyAt - now + 5); return; }
  if (flipSentV === S.version) return;
  flipSentV = S.version;
  send(target === S.you ? { type: "flip" } : { type: "flip", seat: target });
}
// The server said "not yet" (flip gap, open bell window or sweep). Try again shortly while it is still our flip.
function onFlipRefused() {
  flipSentV = -1;
  if (flipTries++ > 8) return;
  clearTimeout(flipTimer);
  flipTimer = setTimeout(() => { flipReadyAt = 0; if (S.phase === "play" && !S.bell) flip(S.turn); }, Math.max(120, lockedUntil - performance.now() + 30));
}
$("#bell").addEventListener("pointerdown", (e) => { e.preventDefault(); ring(); });
$("#seats").addEventListener("click", (e) => { const d = e.target.closest("[data-deck]"); if (d) flip(+d.dataset.deck); });
addEventListener("keydown", (e) => {
  if (e.target.matches?.("input, textarea") || !S || $("#game").hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$("#modal").hidden) { if (e.key === "Escape" && $("#modal").dataset.kind !== "lock") $("#modal").hidden = true; return; }
  if (e.code === "Space") { e.preventDefault(); document.activeElement?.blur?.(); ring(); }
  else if (e.key === "f" || e.key === "F") { e.preventDefault(); flip(S.turn); }
});
addEventListener("keyup", (e) => { if (e.code === "Space" && S && !$("#game").hidden && !e.target.matches?.("input, textarea")) e.preventDefault(); });

// ---------- nudge, notices, modals ----------
function onNudge(n, first) {
  const key = n ? n.id : null;
  if (first || key === lastNudge) { lastNudge = key; return; }
  lastNudge = key;
  if (!n || n.from < 0 || n.to < 0) return;
  if (n.to === S.you) {
    sfx.nudge();
    document.body.classList.remove("nudged"); void document.body.offsetWidth; document.body.classList.add("nudged");
    setTimeout(() => document.body.classList.remove("nudged"), 600);
  }
  const text = n.to === S.you ? `<b>${nameOf(n.from)}</b> nudged you. ${S.phase === "lobby" ? "Deal the cards!" : "Your flip!"}` : `<b>${nameOf(n.from)}</b> nudged ${nameOf(n.to)}`;
  toast(text + (n.count > 1 ? ` ×${n.count}` : ""), "nudge");
}
$("#nudgeBtn").onclick = () => {
  send({ type: "nudge" });
  $("#nudgeBtn").textContent = `Nudge ×${++nudgeN}`;
  clearTimeout(nudgeT);
  nudgeT = setTimeout(() => { nudgeN = 0; $("#nudgeBtn").textContent = "Nudge"; }, 1500);
};
$("#voteBtn").onclick = () => send({ type: "voteEnd" });
// A notice with a `kind` replaces the previous one of that kind. Narrow screens show one notice at a time.
function toast(msg, kind = "") {
  const box = $("#toasts");
  if (kind) box.querySelector(`[data-kind="${kind}"]`)?.remove();
  while (box.children.length >= (innerWidth <= 860 ? 1 : 3)) box.firstChild.remove();
  const t = document.createElement("div");
  t.className = "toast"; t.dataset.kind = kind; t.innerHTML = msg; box.append(t);
  setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700);
}
function modal(html, kind = "") { $("#modalCard").innerHTML = html; $("#modal").dataset.kind = kind; $("#modal").hidden = false; }
$("#modal").addEventListener("click", (e) => { if (e.target === $("#modal") && $("#modal").dataset.kind !== "lock") $("#modal").hidden = true; });
$("#rulesBtn").onclick = () => modal(`<div class="rules"><h2>How to play</h2>
  <h4>The round</h4><ul><li>All 56 cards are dealt. Players flip in turn, clockwise, onto their own fruit pile. Only the top card of each pile counts.</li><li>When the top cards show <b>exactly five</b> of one fruit, ring the bell: tap it or press <kbd>Space</kbd>.</li><li>The first correct ring wins every fruit pile. They go under the winner's draw pile, and the winner flips next.</li><li>A wrong ring costs one card to each other player still in the game.</li><li>No draw cards left means you are out. Your fruit pile stays and still counts. Last player with draw cards wins.</li></ul>
  <h4>A fair bell online</h4><ul><li>The server measures every player's connection delay and takes it off their ring time, up to 150 ms. The earliest ring after that correction wins.</li><li>It waits 150 ms after the first ring so a slower connection still gets its say, then shows everyone who rang and by how much.</li><li>If you ring just as the next card lands, your ring counts for the table you were looking at.</li><li>No flipping while the bell is being decided or cards are moving.</li></ul>
  <h4>This table</h4><ul><li><b>${S.variants[S.settings.variant].name}.</b> ${S.variants[S.settings.variant].text}</li></ul>
  <div class="foot"><button class="btn primary" data-act="close">Got it</button></div></div>`);
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const a = b.dataset.act;
  if (a === "close") $("#modal").hidden = true;
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`).then(() => toast("Invite link copied."), () => toast("Copy the link from the box.")); }
  else if (a === "variant") send({ type: "settings", variant: b.dataset.v });
  else if (a === "kick") send({ type: "kick", seat: +b.dataset.seat });
  else if (a === "start") send({ type: "start" });
  else if (a === "again") { $("#modal").hidden = true; send({ type: "again" }); }
  b.blur?.();
});
let resizeT = 0;
addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (S && S.phase !== "lobby" && !jobs) fx.innerHTML = ""; }, 150); });
boot();
