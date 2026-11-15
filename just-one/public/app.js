// Just One — corkboard client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const NOTE = ["#fff27a", "#ffb3c7", "#a9e8ff", "#c6f5a2", "#ffd59a", "#e1c6ff", "#ffe0b3"];
const PENS = ["#2a2016", "#d1332f", "#2f6df6", "#2e9b4f"];
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, skew = 0, lastNudge = 0, nudgeAt = 0, soundOn = localStorage.getItem("jo-sound") !== "off", sentTimeout = false;
let draft = { text: "", strokes: [], pen: PENS[0] }, drawing = null, shownOver = false;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "jo-seat-" + c;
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
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("jo-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => { e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim(); localStorage.setItem("jo-name", name); try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; } };

let actx = null;
function tone(f, at = 0, dur = 0.2, type = "triangle", g = 0.08) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
const sfx = { pin: () => tone(900, 0, 0.08), right: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.1, 0.4)), wrong: () => tone(170, 0, 0.4, "sawtooth", 0.05), bell: () => [0, 0.2].forEach((a) => tone(1046, a, 0.5, "sine", 0.1)), tick: () => tone(1400, 0, 0.05, "square", 0.03) };
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("jo-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); };
$("#soundBtn").classList.toggle("on", soundOn);

const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const isGuesser = () => S.you === S.guesser;
function waitingIdx() {
  const ph = S.phase;
  if (ph === "pick" || ph === "guess") return S.guesser;
  if (ph === "clues") return S.players.findIndex((_, i) => i !== S.guesser && !S.clues[i]);
  if (ph === "verify" || ph === "judge") return S.verifier;
  return -1;
}
function onState(next) {
  const prev = S; S = next; skew = Date.now() - S.now;
  $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  if (!first) for (const e of evs) {
    if (e.t === "clue") sfx.pin();
    if (e.t === "outcome") { e.outcome === "right" ? sfx.right() : sfx.wrong(); toast(e.outcome === "right" ? `Correct — <b>${esc(e.word)}</b>!` : e.outcome === "pass" ? `Passed. The word was <b>${esc(e.word)}</b>.` : `Wrong — it was <b>${esc(e.word)}</b>. You lose the next card too.`); }
    if (e.t === "hurry") toast("Hurry up! 30 seconds to guess.");
  }
  const nid = S.nudge?.id ?? 0; if (!first && nid > lastNudge) { nudgeAt = Date.now(); if (S.nudge.to === S.you) { sfx.bell(); toast(`${pname(S.nudge.from)} nudged you — it's your move.`); } } lastNudge = nid;
  if (prev && (prev.phase !== S.phase || prev.guesser !== S.guesser) && S.phase === "clues" && !S.clues[S.you]) draft = { text: "", strokes: [], pen: draft.pen };
  if (S.phase !== "guess") sentTimeout = false;
  first = false;
  render();
  if (S.phase === "over" && !shownOver) { shownOver = true; showOver(); } else if (S.phase !== "over") shownOver = false;
}
function render() {
  $("#roomTag").textContent = `Room ${S.code}`;
  $("#scoreTag").textContent = S.phase === "lobby" ? `${S.players.length} players` : `Card ${S.total - S.left + 1 > S.total ? S.total : S.total - S.left + 1} of ${S.total} · ✔ ${S.score} · ✘ ${S.lost}`;
  const w = waitingIdx(), nd = S.nudge, mine = nd && nd.from === S.you && Date.now() - nudgeAt < 2000;
  $("#nudge").innerHTML = w >= 0 && w !== S.you ? `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${mine ? ` ×${nd.count}` : ""}</button>` : "";
  renderBanner(); renderBoard();
}
function renderBanner() {
  const ph = S.phase, g = isGuesser(), el = $("#banner");
  if (ph === "lobby") { el.innerHTML = `<span>${S.players.map((p) => esc(p.name)).join(", ")} ${S.players.length < 3 ? "— need at least 3 players" : ""}</span>${S.isHost ? `<button class="btn primary" data-act="start" ${S.players.length < 3 ? "disabled" : ""}>Start the game</button>` : "<span>Waiting for the host…</span>"}<button class="btn" data-act="copy">Copy invite</button>`; return; }
  if (ph === "pick") { el.innerHTML = g ? `<span class="hand">You're guessing! Pick a number 1–5 on the card.</span>` : `<span>${pname(S.guesser)} is picking a number…</span>`; return; }
  if (ph === "clues") {
    if (g) { el.innerHTML = `<span class="hand">Close your eyes… the others are writing clues.</span>`; return; }
    const done = !!S.clues[S.you];
    el.innerHTML = done ? `<span>Clue pinned! Waiting for ${S.players.filter((_, i) => i !== S.guesser && !S.clues[i]).map((p) => esc(p.name)).join(", ") || "…"}.</span><button class="btn" data-act="unclue">Take it back</button>`
      : `<span>Write ONE word for <b class="hand">${esc(S.word)}</b> — draw in the middle of your note if you like.</span><button class="btn primary" data-act="pinClue">Pin my clue</button>`;
    return;
  }
  if (ph === "verify") {
    el.innerHTML = S.you === S.verifier ? `<span>You're the verifier: cross out duplicates, misspellings, variants or illegal clues (tap a note), then confirm.</span><button class="btn primary" data-act="verified">Show the valid clues</button>`
      : g ? `<span>${pname(S.verifier)} is checking the clues…</span>` : `<span>${pname(S.verifier)} is checking the clues (duplicates are already crossed out).</span>`;
    return;
  }
  if (ph === "guess") {
    const h = S.hurry, left = h.until ? Math.max(0, h.until - (Date.now() - skew)) : null;
    const bar = h.until ? `<span class="timerbar"><i style="width:${(left / 30000) * 100}%"></i></span><b>${Math.ceil(left / 1000)}s</b>` : "";
    el.innerHTML = g ? `<span class="hand">Your guess:</span><input id="guessInput" maxlength="40" autocomplete="off" placeholder="type the word"><button class="btn primary" data-act="guess">Guess</button><button class="btn" data-act="pass">Pass</button>${bar}`
      : `<span>${pname(S.guesser)} is guessing.</span>${h.until ? bar : `<button class="btn" data-act="hurry" ${h.mine ? "disabled" : ""}>Hurry up! (${h.votes}/${h.need})</button>`}`;
    if (g) setTimeout(() => $("#guessInput")?.focus(), 0);
    return;
  }
  if (ph === "judge") { el.innerHTML = S.you === S.verifier ? `<span>${pname(S.guesser)} guessed <b class="hand">${esc(S.guess.text)}</b> — the word is <b class="hand">${esc(S.word)}</b>. Is that right (a spelling slip or variant)?</span><button class="btn primary" data-rule="1">Correct</button><button class="btn" data-rule="0">Wrong</button>` : `<span>${pname(S.verifier)} is checking the guess “${esc(S.guess.text)}”…</span>`; return; }
  if (ph === "result") { const r = S.results.at(-1); el.innerHTML = `<span class="hand">${r.outcome === "right" ? "✔ Correct!" : r.outcome === "pass" ? "Passed." : "✘ Wrong!"} The word was ${esc(r.word)}${r.guess ? ` — guess: ${esc(r.guess)}` : ""}.</span><button class="btn primary" data-act="next">Next card</button>`; return; }
  if (ph === "over") el.innerHTML = `<span class="hand">Final score: ${S.score} / ${S.total}</span><button class="btn" data-act="showOver">Results</button>${S.isHost ? `<button class="btn primary" data-act="start">Play again</button>` : ""}`;
}
function strokesSVG(strokes) { return `<svg viewBox="0 0 1000 1000" preserveAspectRatio="none">${strokes.map((st) => `<polyline points="${st.pts.join(" ")}" fill="none" stroke="${st.c}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg>`; }
const decode = (c) => (c.strokes ?? []).map((st) => ({ c: st.length % 2 ? "#" + st[0].toString(16).padStart(6, "0") : c.color ?? "#2a2016", pts: st.length % 2 ? st.slice(1) : st }));
function renderBoard() {
  const ph = S.phase, g = isGuesser();
  if (ph === "lobby") { $("#board").innerHTML = `<div class="index card"><h2><span>How to play</span></h2><p>1. The guesser picks a number.</p><p>2. Everyone else writes one clue.</p><p>3. Matching clues cancel out!</p><p>4. The guesser gets one try.</p></div>`; return; }
  const words = S.card ? S.card.map((w, i) => `<p class="${S.pick === i + 1 ? "pick" : S.pick ? "dim" : ""}">${i + 1}. ${esc(w)}</p>`).join("") : "";
  let card;
  if (g && !S.card) card = ph === "pick" ? `<div class="index card"><h2><span>Your card</span><span>pick a number</span></h2><div class="back">?</div><div class="numbers">${[1, 2, 3, 4, 5].map((n) => `<button data-pick="${n}">${n}</button>`).join("")}</div></div>` : `<div class="index card"><h2><span>Your card</span><span>number ${S.pick}</span></h2><div class="back">${S.pick}</div></div>`;
  else card = `<div class="index card"><h2><span>${g ? "Your card" : `${pname(S.guesser)}'s card`}</span><span>${S.pick ? `number ${S.pick}` : "they're choosing…"}</span></h2>${words}</div>`;
  const notes = S.players.map((p, i) => {
    if (i === S.guesser) return "";
    const c = S.clues[i], color = NOTE[i % NOTE.length], mineEdit = ph === "clues" && i === S.you && !c;
    if (mineEdit) return `<div class="note" style="background:${color};transform:rotate(${(i % 2 ? 2 : -2)}deg)"><div class="clue"><input id="clueInput" maxlength="24" placeholder="your clue" value="${esc(draft.text)}" autocomplete="off"></div>
      <div class="draw edit" id="pad">${strokesSVG(draft.strokes.map((s) => ({ c: s.c, pts: s.pts })))}</div>
      <div class="who"><span>${esc(p.name)} (you)</span><span class="tools">${PENS.map((pc) => `<button class="sw ${draft.pen === pc ? "on" : ""}" data-pen="${pc}" style="background:${pc}" title="Pen colour"></button>`).join("")}<button data-act="undo" title="Undo">↶</button><button data-act="clear" title="Clear">✕</button></span></div></div>`;
    if (g && ph === "guess" && c?.removed) return "";
    const hidden = !c || c.hidden, bad = c && !c.hidden && c.invalid && ph !== "clues";
    const markable = ph === "verify" && S.you === S.verifier && c && !c.hidden;
    return `<div class="note ${hidden ? "hidden" : ""} ${bad ? "bad" : ""} ${c && hidden && ph === "clues" ? "done" : ""}" style="background:${color};transform:rotate(${[-3, 2, -1, 3, -2, 1][i % 6]}deg);${markable ? "cursor:pointer" : ""}" ${markable ? `data-mark="${i}" role="button" title="Tap to cross out / restore"` : ""}>
      <div class="clue">${c && !c.hidden ? esc(c.text) : c ? "✓" : "…"}</div><div class="draw">${c && !c.hidden ? strokesSVG(decode(c)) : ""}</div>
      <div class="who"><span>${esc(p.name)}${i === S.verifier && ["verify", "judge"].includes(ph) ? " · verifier" : ""}</span>${c?.dup && !c.hidden && ph !== "clues" ? "<span>duplicate</span>" : ""}</div></div>`;
  }).join("");
  $("#board").innerHTML = card + notes;
  bindPad();
}
// Drawing pad: strokes stored in 0–1000 space; each stroke starts with its colour.
function bindPad() {
  const pad = $("#pad"); if (!pad) return;
  const inp = $("#clueInput"); inp.oninput = () => { draft.text = inp.value.replace(/\s+/g, ""); if (inp.value !== draft.text) inp.value = draft.text; };
  const pt = (e) => { const r = pad.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 1000)]; };
  pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); drawing = { c: draft.pen, pts: pt(e) }; draft.strokes.push(drawing); };
  pad.onpointermove = (e) => { if (!drawing) return; const [x, y] = pt(e), n = drawing.pts.length; if (Math.hypot(x - drawing.pts[n - 2], y - drawing.pts[n - 1]) < 8 || n > 790) return; drawing.pts.push(x, y); pad.innerHTML = strokesSVG(draft.strokes); };
  pad.onpointerup = pad.onpointercancel = () => { drawing = null; };
}
function showOver() {
  const pct = S.score / S.total, rating = S.score === 13 ? "Perfect score! Can you do it again?" : S.score >= 12 ? "Incredible! Your friends must be impressed." : S.score >= 11 ? "Awesome! That's a score worth celebrating!" : S.score >= 9 ? "Wow, not bad at all!" : S.score >= 7 ? "You're in the average. Can you do better?" : S.score >= 4 ? "That's a good start. Try again!" : "Try again, and again, and again.";
  openModal(`<h2>${S.score} / ${S.total}</h2><p><b>${rating}</b></p><ul class="res">${S.results.map((r) => `<li class="${r.outcome}"><span>${esc(r.word)}</span><span>${r.outcome === "right" ? "✔" : r.outcome === "pass" ? "passed" : `✘ ${esc(r.guess ?? "")}`}</span></li>`).join("")}</ul><div class="foot">${S.isHost ? `<button class="btn primary" data-act="start">Play again</button>` : ""}<button class="btn" data-act="close">Close</button></div>`);
  void pct;
}
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700); }
setInterval(() => {
  if (S?.phase !== "guess" || !S.hurry.until) return;
  const left = S.hurry.until - (Date.now() - skew);
  const bar = document.querySelector(".timerbar i"), num = document.querySelector(".timerbar + b");
  if (bar) bar.style.width = Math.max(0, (left / 30000) * 100) + "%"; if (num) num.textContent = Math.max(0, Math.ceil(left / 1000)) + "s";
  if (left < 10000 && left > 0 && Math.ceil(left / 1000) !== Math.ceil((left + 500) / 1000)) sfx.tick();
  if (left <= 0 && !sentTimeout) { sentTimeout = true; send({ type: "timeout" }); }
}, 500);
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "guessInput") send({ type: "guess", text: e.target.value }); if (e.key === "Enter" && e.target.id === "clueInput") $("[data-act=pinClue]")?.click(); });
document.addEventListener("click", (e) => {
  const pk = e.target.closest("[data-pick]"); if (pk) return send({ type: "pick", n: Number(pk.dataset.pick) });
  const mk = e.target.closest("[data-mark]"); if (mk) return send({ type: "mark", of: Number(mk.dataset.mark) });
  const pen = e.target.closest("[data-pen]"); if (pen) { draft.pen = pen.dataset.pen; renderBoard(); return; }
  const rl = e.target.closest("[data-rule]"); if (rl) return send({ type: "rule", ok: rl.dataset.rule === "1" });
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "pinClue") {
    const text = ($("#clueInput")?.value ?? draft.text).trim(); if (!text) return toast("Write a one-word clue first.");
    draft.text = text;
    send({ type: "clue", text, drawing: draft.strokes.map((st) => [parseInt(st.c.slice(1), 16), ...st.pts]) });
  } else if (a === "undo") { draft.strokes.pop(); renderBoard(); }
  else if (a === "clear") { draft.strokes = []; renderBoard(); }
  else if (a === "guess") send({ type: "guess", text: $("#guessInput").value });
  else if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; }
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "showOver") showOver();
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else { send({ type: a }); if (a === "start") $("#modal").hidden = true; }
});
boot();
