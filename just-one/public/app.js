// Just One — corkboard client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const NOTE = ["#fff27a", "#ffb3c7", "#a9e8ff", "#c6f5a2", "#ffd59a", "#e1c6ff", "#ffe0b3"];
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
const NUDGE_WINDOW = 1500;
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, skew = 0, lastNudge = 0, nudgeAt = 0, soundOn = localStorage.getItem("jo-sound") !== "off", sentTimeout = false;
let draft = {}, shownOver = false, circKey = "";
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

// ---------- corkboard sounds ----------
let actx = null;
const AC = () => { try { actx ??= new AudioContext(); if (actx.state === "suspended") actx.resume(); return actx; } catch { return null; } };
function tone(f, at = 0, dur = 0.2, type = "triangle", g = 0.08, f2 = 0) { if (!soundOn || !AC()) return; const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); }
function noise(at, dur, g, f, type = "bandpass", q = 1) { if (!soundOn || !AC()) return; const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; fl.Q.value = q; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); }
const sfx = {
  // Thumbtack pushed into cork: a sharp tick, then a soft woody thud.
  pin: () => { noise(0, 0.03, 0.5, 4500, "highpass"); noise(0.02, 0.12, 0.6, 380, "lowpass"); tone(190, 0.02, 0.1, "sine", 0.12, 120); },
  unpin: () => { noise(0, 0.05, 0.35, 2500); tone(500, 0, 0.08, "triangle", 0.05, 900); },
  paper: () => noise(0, 0.25, 0.25, 1800, "bandpass", 0.7),
  marker: () => { for (let i = 0; i < 5; i++) noise(i * 0.07, 0.06, 0.18, 2600 + i * 200, "bandpass", 2); },
  right: () => { sfx.pin(); [523, 659, 784].forEach((f, i) => tone(f, 0.1 + i * 0.1, 0.4)); },
  wrong: () => { noise(0, 0.4, 0.4, 900, "bandpass", 0.6); tone(170, 0.05, 0.4, "sawtooth", 0.04); },
  bell: () => [0, 0.2].forEach((a) => tone(1046, a, 0.5, "sine", 0.1)), tick: () => tone(1400, 0, 0.05, "square", 0.03),
};
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("jo-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); };
$("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn));

const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const isGuesser = () => S.you === S.guesser;
const per = () => S.per ?? 1;
const keyOf = (i, k) => `${i}:${k}`;
const myMissing = () => Array.from({ length: per() }, (_, k) => k).filter((k) => !S.clues[keyOf(S.you, k)]);
const givenAll = (i) => Array.from({ length: per() }, (_, k) => S.clues[keyOf(i, k)]).every(Boolean);
function waitingIdx() {
  const ph = S.phase;
  if (ph === "pick" || ph === "guess") return S.guesser;
  if (ph === "clues") return S.players.findIndex((p, i) => i !== S.guesser && !p.late && !givenAll(i));
  if (ph === "verify" || ph === "judge") return S.verifier;
  return -1;
}
function onState(next) {
  const prev = S; S = next; skew = Date.now() - S.now;
  $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  if (!first) for (const e of evs) {
    if (e.t === "clue") sfx.pin();
    if (e.t === "round") sfx.paper();
    if (e.t === "picked") sfx.marker();
    if (e.t === "outcome") { e.outcome === "right" ? sfx.right() : sfx.wrong(); toast(e.outcome === "right" ? `Correct: <b>${esc(e.word)}</b>!` : e.outcome === "pass" ? `Passed. The word was <b>${esc(e.word)}</b>.` : `Wrong! It was <b>${esc(e.word)}</b>. You lose the next card too.`); }
    if (e.t === "hurry") toast("Hurry up! 30 seconds to guess.");
  }
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) { nudgeAt = Date.now(); setTimeout(() => S && render(), NUDGE_WINDOW + 50); if (S.nudge.to === S.you) { sfx.bell(); toast(`${pname(S.nudge.from)} nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}. It's your move!`); const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake"); } }
  lastNudge = nid;
  if (prev && S.players.length > prev.players.length) for (const p of S.players.slice(prev.players.length)) toast(S.phase === "lobby" || S.phase === "over" ? `${esc(p.name)} joined the table.` : `${esc(p.name)} joined. They are in from the next card.`);
  if (prev && (prev.phase !== S.phase || prev.guesser !== S.guesser) && S.phase === "clues") draft = {};
  if (S.phase !== "guess") sentTimeout = false;
  first = false;
  render();
  if (S.phase === "over" && !shownOver) { shownOver = true; showOver(); } else if (S.phase !== "over") shownOver = false;
}
function render() {
  $("#roomTag").textContent = `Room ${S.code}`;
  $("#scoreTag").textContent = S.phase === "lobby" ? `${S.players.length} players` : `Card ${Math.min(S.total, S.total - S.left + 1)} of ${S.total} · ✔ ${S.score} · ✘ ${S.lost} · ${S.players.length} players`;
  const w = waitingIdx(), nd = S.nudge, mine = nd && nd.from === S.you && Date.now() - nudgeAt < NUDGE_WINDOW;
  $("#nudge").innerHTML = w >= 0 && w !== S.you ? `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${mine && nd.count > 0 ? ` ×${nd.count}` : ""}</button>` : "";
  renderBanner(); renderBoard();
}
// Names for the lobby banner: all of them up to a dozen, then a count so a big table does not fill the screen.
const roster = () => (S.players.length <= 12 ? S.players.map((p) => esc(p.name)).join(", ") : `${S.players.slice(0, 10).map((p) => esc(p.name)).join(", ")} and ${S.players.length - 10} more`);
function renderBanner() {
  const ph = S.phase, g = isGuesser(), el = $("#banner");
  if (S.players[S.you]?.late && ph !== "lobby" && ph !== "over") { el.innerHTML = `<span class="hand">You're in! Watch this card. You start playing on the next one.</span>`; return; }
  if (ph === "lobby") { el.innerHTML = `<span>${roster()} ${S.players.length < 3 ? "(need at least 3 players)" : S.players.length === 3 ? "· 3 players: everyone writes two clues" : ""}</span>${S.isHost ? `<button class="btn primary" data-act="start" ${S.players.length < 3 ? "disabled" : ""}>Start the game</button>` : "<span>Waiting for the host…</span>"}<button class="btn" data-act="copy">Copy invite</button>`; return; }
  if (ph === "pick") { el.innerHTML = g ? `<span class="hand">You're guessing! Pick a number 1–5 on the card.</span>` : `<span>${pname(S.guesser)} is picking a number…</span>`; return; }
  if (ph === "clues") {
    if (g) { el.innerHTML = `<span class="hand">Close your eyes… the others are writing clues.</span>`; return; }
    const miss = myMissing();
    el.innerHTML = !miss.length ? `<span>Clue${per() > 1 ? "s" : ""} pinned! Waiting for ${S.players.filter((_, i) => i !== S.guesser && !givenAll(i)).map((p) => esc(p.name)).join(", ") || "…"}.</span>`
      : `<span>Write ${per() > 1 ? `<b>two</b> one-word clues (one per note)` : "ONE word"} for <b class="hand">${esc(S.word)}</b>, then pin ${per() > 1 ? "each note" : "your note"}.</span>`;
    return;
  }
  if (ph === "verify") {
    el.innerHTML = S.you === S.verifier ? `<span>You're the verifier this round: cross out duplicates, misspellings, variants or illegal clues (tap a note), then confirm.</span><button class="btn primary" data-act="verified">Show the valid clues</button>`
      : `<span>${pname(S.verifier)} is checking the clues${g ? "" : " (duplicates are already crossed out)"}…</span>`;
    return;
  }
  if (ph === "guess") {
    const h = S.hurry, left = h.until ? Math.max(0, h.until - (Date.now() - skew)) : null;
    const bar = h.until ? `<span class="timerbar"><i style="width:${(left / 30000) * 100}%"></i></span><b>${Math.ceil(left / 1000)}s</b>` : "";
    el.innerHTML = g ? `<span class="hand">Your guess (one word):</span><input id="guessInput" maxlength="40" autocomplete="off" placeholder="type the word"><button class="btn primary" data-act="guess">Guess</button><button class="btn" data-act="pass">Pass</button>${bar}`
      : `<span>${pname(S.guesser)} is guessing.</span>${h.until ? bar : `<button class="btn" data-act="hurry" ${h.mine ? "disabled" : ""}>Hurry up! (${h.votes}/${h.need})</button>`}`;
    if (g) setTimeout(() => $("#guessInput")?.focus(), 0);
    return;
  }
  if (ph === "judge") { el.innerHTML = S.you === S.verifier ? `<span>${pname(S.guesser)} guessed <b class="hand">${esc(S.guess.text)}</b>. The word is <b class="hand">${esc(S.word)}</b>. Is that right (a spelling slip or variant)?</span><button class="btn primary" data-rule="1">Correct</button><button class="btn" data-rule="0">Wrong</button>` : `<span>${pname(S.verifier)} is checking the guess “${esc(S.guess.text)}”…</span>`; return; }
  if (ph === "result") { const r = S.results.at(-1); el.innerHTML = `<span class="hand">${r.outcome === "right" ? "✔ Correct!" : r.outcome === "pass" ? "Passed." : "✘ Wrong!"} The word was ${esc(r.word)}${r.guess ? `. Guess: ${esc(r.guess)}` : ""}.</span><button class="btn primary" data-act="next">Next card</button>`; return; }
  if (ph === "over") el.innerHTML = `<span class="hand">Final score: ${S.score} / ${S.total}</span><button class="btn" data-act="showOver">Results</button>${S.isHost ? `<button class="btn primary" data-act="start">Play again</button>` : ""}`;
}
// A sloppy, hand-drawn red circle (slightly different every card).
function srng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
function scribble(seed, animate) {
  const r = srng(seed), n = 30, turns = 1.1 + r() * 0.15, start = r() * Math.PI * 2, pts = [];
  for (let i = 0; i <= n; i++) { const t = start + (i / n) * turns * Math.PI * 2, wob = 1 + (r() - 0.5) * 0.07 + (i / n) * 0.07; pts.push([50 + Math.cos(t) * 47 * wob, 50 + Math.sin(t) * 42 * wob]); }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; d += ` Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`; }
  return `<svg class="circ ${animate ? "draw" : ""}" viewBox="0 0 100 100" preserveAspectRatio="none" style="transform:rotate(${(r() * 8 - 4).toFixed(1)}deg)"><path d="${d}" pathLength="1" fill="none" stroke="#d1332f" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const clueSize = (t) => { const n = [...t].length; return n <= 5 ? 104 : n <= 8 ? 84 : n <= 11 ? 66 : n <= 15 ? 52 : 40; };
// Notes shrink as the table grows so a whole card of clues stays on a few screens, from 3 players up to hundreds.
const noteScale = (n) => (n <= 6 ? 1 : n <= 10 ? 0.8 : n <= 16 ? 0.64 : n <= 28 ? 0.5 : n <= 50 ? 0.4 : n <= 100 ? 0.32 : 0.26);
function renderBoard() {
  const ph = S.phase, g = isGuesser();
  if (ph === "lobby") { $("#board").innerHTML = `<div class="index card"><h2><span>How to play</span></h2><p>1. The guesser picks a number.</p><p>2. Everyone else writes one clue.</p><p>3. Matching clues cancel out!</p><p>4. The guesser gets one try.</p></div>`; return; }
  let card;
  if (g && !S.card) card = ph === "pick" ? `<div class="index card"><h2><span>Your card</span><span>pick a number</span></h2><div class="back">?</div><div class="numbers">${[1, 2, 3, 4, 5].map((n) => `<button data-pick="${n}">${n}</button>`).join("")}</div></div>` : `<div class="index card"><h2><span>Your card</span><span>number ${S.pick}</span></h2><div class="back">${S.pick}</div></div>`;
  else {
    const ck = S.card && S.pick ? `${S.card.join("|")}#${S.pick}` : "", anim = ck && ck !== circKey; if (ck) circKey = ck;
    const words = S.card ? S.card.map((w, i) => `<p class="${S.pick === i + 1 ? "pick" : S.pick ? "dim" : ""}"><span class="w">${i + 1}. ${esc(w)}${S.pick === i + 1 ? scribble(hash(ck), anim) : ""}</span></p>`).join("") : "";
    card = `<div class="index card"><h2><span>${g ? "Your card" : `${pname(S.guesser)}'s card`}</span><span>${S.pick ? `number ${S.pick}` : "they're choosing…"}</span></h2>${words}</div>`;
  }
  const notes = [];
  S.players.forEach((p, i) => {
    if (i === S.guesser || p.late) return;
    for (let k = 0; k < per(); k++) {
      const key = keyOf(i, k), c = S.clues[key], color = NOTE[(i + k * 3) % NOTE.length], tilt = [-3, 2, -1, 3, -2, 1][(i + k) % 6], label = `${esc(p.name)}${per() > 1 ? ` · note ${k + 1}` : ""}`;
      if (ph === "clues" && i === S.you && !c) {
        notes.push(`<div class="note edit" style="--k:1;background:${color};transform:rotate(${tilt}deg)"><div class="clue"><input class="clueIn" data-slot="${k}" maxlength="24" placeholder="your clue" value="${esc(draft[k] ?? "")}" autocomplete="off" aria-label="Clue ${k + 1}"></div>
          <div class="who"><span>${label} (you)</span><button class="btn sm primary" data-pin="${k}">Pin it</button></div></div>`);
        continue;
      }
      if (g && ph === "guess" && c?.removed) continue;
      const hidden = !c || c.hidden, bad = c && !c.hidden && c.invalid && ph !== "clues";
      const markable = ph === "verify" && S.you === S.verifier && c && !c.hidden;
      const mineBack = ph === "clues" && i === S.you && c && !c.hidden ? `<button class="btn sm" data-unpin="${k}">Take back</button>` : "";
      notes.push(`<div class="note ${hidden ? "hidden" : ""} ${bad ? "bad" : ""} ${c && hidden && ph === "clues" ? "done" : ""}" style="background:${color};transform:rotate(${tilt}deg);${markable ? "cursor:pointer" : ""}" ${markable ? `data-mark="${key}" role="button" title="${esc(p.name)}: tap to cross out / restore"` : `title="${esc(p.name)}"`}>
        <div class="clue" style="font-size:max(10px,calc(${c && !c.hidden ? clueSize(c.text) : 60}px * var(--k,1)))">${c && !c.hidden ? esc(c.text) : c ? "✓" : "…"}</div>
        <div class="who"><span>${label}${i === S.verifier && ["verify", "judge"].includes(ph) ? " · verifier" : ""}</span>${c?.dup && !c.hidden && ph !== "clues" ? "<span>duplicate</span>" : ""}${mineBack}</div></div>`);
    }
  });
  const focused = document.activeElement?.classList.contains("clueIn") ? document.activeElement.dataset.slot : null;
  $("#board").style.setProperty("--k", noteScale(notes.length));
  $("#board").innerHTML = card + notes.join("");
  document.querySelectorAll(".clueIn").forEach((inp) => { inp.oninput = () => { const v = inp.value.replace(/\s+/g, ""); if (v !== inp.value) inp.value = v; draft[inp.dataset.slot] = v; }; });
  if (focused != null) { const el = document.querySelector(`.clueIn[data-slot="${focused}"]`); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
}
function pin(k) {
  const el = document.querySelector(`.clueIn[data-slot="${k}"]`), text = (el?.value ?? draft[k] ?? "").trim();
  if (!text) return toast("Write a one-word clue first.");
  draft[k] = text; send({ type: "clue", text, slot: Number(k) });
}
function showOver() {
  const rating = S.score === 13 ? "Perfect score! Can you do it again?" : S.score >= 12 ? "Incredible! Your friends must be impressed." : S.score >= 11 ? "Awesome! That's a score worth celebrating!" : S.score >= 9 ? "Wow, not bad at all!" : S.score >= 7 ? "You're in the average. Can you do better?" : S.score >= 4 ? "That's a good start. Try again!" : "Try again, and again, and again.";
  openModal(`<h2>${S.score} / ${S.total}</h2><p><b>${rating}</b></p><ul class="res">${S.results.map((r) => `<li class="${r.outcome}"><span>${esc(r.word)}</span><span>${r.outcome === "right" ? "✔" : r.outcome === "pass" ? "passed" : `✘ ${esc(r.guess ?? "")}`}</span></li>`).join("")}</ul><div class="foot">${S.isHost ? `<button class="btn primary" data-act="start">Play again</button>` : ""}<button class="btn" data-act="close">Close</button></div>`);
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
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "guessInput") send({ type: "guess", text: e.target.value.trim() });
  if (e.key === "Enter" && e.target.classList?.contains("clueIn")) pin(e.target.dataset.slot);
  if (e.key === " " && e.target.id === "guessInput") { e.preventDefault(); toast("Guess a single word."); }
});
document.addEventListener("click", (e) => {
  const pk = e.target.closest("[data-pick]"); if (pk) return send({ type: "pick", n: Number(pk.dataset.pick) });
  const mk = e.target.closest("[data-mark]"); if (mk) return send({ type: "mark", of: mk.dataset.mark });
  const pn = e.target.closest("[data-pin]"); if (pn) return pin(pn.dataset.pin);
  const up = e.target.closest("[data-unpin]"); if (up) { sfx.unpin(); return send({ type: "unclue", slot: Number(up.dataset.unpin) }); }
  const rl = e.target.closest("[data-rule]"); if (rl) return send({ type: "rule", ok: rl.dataset.rule === "1" });
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "guess") send({ type: "guess", text: $("#guessInput").value.trim() });
  else if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; }
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "showOver") showOver();
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else if (a === "nudge") { send({ type: "nudge" }); nudgeAt = Date.now(); }
  else { send({ type: a }); if (a === "start") $("#modal").hidden = true; }
});
boot();
