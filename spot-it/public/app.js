// Spot It — table client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// 57 symbols (emoji glyphs, rendered with Noto Color Emoji): distinct shapes and colours.
const SYM = ["🍎", "🍌", "🍇", "🍉", "🍓", "🍒", "🍍", "🥕", "🌽", "🍄", "🌵", "🌲", "🌻", "🌹", "🍁", "🍀", "⭐", "🌙", "☀️", "⚡", "❄️", "🔥", "💧", "🌈", "☁️", "⛄", "🐶", "🐱", "🐭", "🐰", "🦊", "🐼", "🐸", "🐵", "🐔", "🐧", "🐢", "🐙", "🦋", "🐞", "🐝", "🦄", "🐳", "🦖", "👻", "💀", "🎃", "🎈", "🎁", "🔑", "💡", "⏰", "⚓", "🚀", "✏️", "🎸", "🎯"];
// Symbols 57–72 join for the 73-card deck (led by the puppy), 73–90 for the 91-card deck (led by the snow pea).
SYM.push("@puppy", "🐷", "🐮", "🐻", "🦁", "🦒", "🐘", "🦔", "🐬", "🦀", "🐌", "🍋", "🍑", "🥝", "🍩", "🍪",
  "@pea", "🎂", "🍕", "🌮", "⚽", "🏀", "🎲", "🧩", "👑", "💎", "🔔", "📷", "🎨", "🛸", "🧲", "☂️", "🧁", "🦜");
const ICONS = {
  "@puppy": '<svg aria-hidden="true" viewBox="0 0 100 100"><path d="M31 76c-9-1-13 8-7 12 5 3 10-2 7-6-2-2-5 0-4 2" fill="none" stroke="#9fb6d3" stroke-width="5.6" stroke-linecap="round"/><path d="M31 76c-9-1-13 8-7 12 5 3 10-2 7-6-2-2-5 0-4 2" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/><ellipse cx="21" cy="45" rx="20" ry="9.5" transform="rotate(-14 21 45)" fill="#fff" stroke="#9fb6d3" stroke-width="2.6"/><ellipse cx="79" cy="45" rx="20" ry="9.5" transform="rotate(14 79 45)" fill="#fff" stroke="#9fb6d3" stroke-width="2.6"/><ellipse cx="19" cy="47" rx="13" ry="4.5" transform="rotate(-14 19 47)" fill="#e3ecf7"/><ellipse cx="81" cy="47" rx="13" ry="4.5" transform="rotate(14 81 47)" fill="#e3ecf7"/><ellipse cx="50" cy="75" rx="15" ry="13" fill="#fff" stroke="#9fb6d3" stroke-width="2.6"/><path d="M26 50c0-14 11-23 24-23 4-5 11-5 14-1 7 3 12 12 12 24 0 12-11 20-26 20S26 62 26 50z" fill="#fff" stroke="#9fb6d3" stroke-width="2.6"/><path d="M30 58c5 7 12 10 20 10s15-3 20-10c-4 8-11 12-20 12s-16-4-20-12z" fill="#e3ecf7"/><ellipse cx="43" cy="67" rx="4.6" ry="5.4" fill="#fff" stroke="#9fb6d3" stroke-width="2.08"/><ellipse cx="57" cy="67" rx="4.6" ry="5.4" fill="#fff" stroke="#9fb6d3" stroke-width="2.08"/><ellipse cx="40" cy="49" rx="3.4" ry="4.8" fill="#3ea6ee"/><ellipse cx="60" cy="49" rx="3.4" ry="4.8" fill="#3ea6ee"/><circle cx="41" cy="47.3" r="1.3" fill="#fff"/><circle cx="61" cy="47.3" r="1.3" fill="#fff"/><ellipse cx="34.5" cy="56.5" rx="4.8" ry="2.8" fill="#ffbfd0"/><ellipse cx="65.5" cy="56.5" rx="4.8" ry="2.8" fill="#ffbfd0"/><path d="M46 56.5q2 2.2 4 0q2 2.2 4 0" fill="none" stroke="#6f86ad" stroke-width="1.8" stroke-linecap="round"/></svg>',
  "@pea": '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M30 30C40 9 65 11 67 22 57 35 41 37 30 30z" fill="#5fae45" stroke="#3f8a2e" stroke-width="3"/><path d="M31 30c12-4 24-8 36-8" stroke="#3f8a2e" stroke-width="2.2" fill="none"/><path d="M13 72C29 41 63 26 89 30 77 55 46 76 13 72z" fill="#7cc35a" stroke="#3f8a2e" stroke-width="3"/><circle cx="37" cy="59" r="7.5" fill="#b4e286"/><circle cx="53" cy="51" r="7.5" fill="#b4e286"/><circle cx="69" cy="42" r="6.5" fill="#b4e286"/><path d="M89 30c7-8 3-17-6-15" stroke="#3f8a2e" stroke-width="3.2" fill="none" stroke-linecap="round"/></svg>',
};
const symHTML = (s) => ICONS[SYM[s]] ?? SYM[s];
const TAUNTS = [
  "Are you even looking at the cards?", "I could find matches faster with my eyes closed.", "Take your time. Really. We've got all decade.",
  "It's literally the only one that matches.", "Did you lose a contact lens in there?", "Pattern recognition: not your thing, huh?",
  "Loading… still loading… oh, you're still playing.", "My grandma spots it faster, and she's asleep.", "Hint: it's the one that's on BOTH cards.",
  "Should I fetch you a magnifying glass?", "You call that searching? I call that staring.", "I finished, made a sandwich, and ate it.",
  "Blink twice if you need help.", "Your reflexes run on dial-up.", "There are only eight symbols. EIGHT.",
  "Even the cactus is embarrassed for you.", "Is your brain buffering?", "You couldn't spot a giraffe in a phone booth.",
  "Wow. Truly glacial.", "Tap something. Anything. Please.", "I'd wish you luck, but luck can't see for you.",
  "The match is right there. RIGHT THERE.", "Snails are lapping you.", "Did you forget which game we're playing?",
  "I'm aging in real time over here.", "Your eyes are just for decoration, huh?", "Every second you wait, a pixel dies.", "Somewhere, a sloth is laughing at you.",
];
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, picks = [], soundOn = localStorage.getItem("si-sound") !== "off", skew = 0;
let LOG = [], cheers = {}, lastNarr = "";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "si-seat-" + c;
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => { if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message)); };
  sock.onclose = (e) => { if (ws !== sock) return; if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`); retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("si-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => {
  e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  localStorage.setItem("si-name", name);
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
};

// ---------- sound ----------
let ctx = null;
function tone(f, at = 0, dur = 0.15, type = "sine", g = 0.1, f2 = 0) { if (!soundOn) return; try { ctx ??= new AudioContext(); const t = ctx.currentTime + at, o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(ctx.destination); o.start(t); o.stop(t + dur); } catch {} }
const sfx = {
  good: () => { tone(880, 0, 0.1, "triangle"); tone(1320, 0.06, 0.16, "triangle"); }, other: () => tone(560, 0, 0.09, "triangle", 0.06),
  bad: () => { tone(220, 0, 0.18, "square", 0.07); tone(150, 0.16, 0.35, "sawtooth", 0.06); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.4, "triangle")), finish: () => [784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.3, "triangle")),
  elim: () => [440, 370, 311, 262].forEach((f, i) => tone(f, i * 0.16, 0.3, "sawtooth", 0.05)), cheer: () => { tone(420, 0, 0.3, "sawtooth", 0.05, 720); tone(210, 0, 0.3, "square", 0.03, 360); },
};
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("si-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); };

// ---------- card layout: 8 symbols, sizes 0.5×–1.5× of the average, never overlapping ----------
function rng(seed) { let x = (seed * 2654435761) % 4294967296 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const layoutCache = new Map();
function layout(card) {
  const key = `${S.plane}:${card}`;
  if (layoutCache.has(key)) return layoutCache.get(key);
  const r = rng(card * 7 + 3), shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const syms = shuf([...S.cards[card]]), n = syms.length, ks = shuf(Array.from({ length: n }, (_, i) => 1.5 - i / (n - 1)));
  let b = 0.235 * Math.sqrt(8 / n), P = null, rad = null;
  for (let attempt = 0; attempt < 80 && !P; attempt++) {
    rad = ks.map((k) => b * k);
    const Q = rad.map((ri) => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (0.9 - ri); return [Math.cos(a) * d, Math.sin(a) * d]; });
    for (let it = 0; it < 500; it++) {
      let moved = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const dx = Q[j][0] - Q[i][0], dy = Q[j][1] - Q[i][1], d = Math.hypot(dx, dy) || 1e-6, min = rad[i] + rad[j] + 0.025;
        if (d < min) { const push = (min - d) / 2 + 1e-4, ux = dx / d, uy = dy / d; Q[i][0] -= ux * push; Q[i][1] -= uy * push; Q[j][0] += ux * push; Q[j][1] += uy * push; moved = true; }
      }
      for (let i = 0; i < n; i++) { const d = Math.hypot(Q[i][0], Q[i][1]), lim = 0.92 - rad[i]; if (d > lim) { Q[i][0] *= lim / d; Q[i][1] *= lim / d; moved = true; } }
      if (!moved) { P = Q; break; }
    }
    if (!P) b *= 0.975;
  }
  const out = syms.map((s, i) => ({ s, x: 50 + P[i][0] * 50, y: 50 + P[i][1] * 50, d: rad[i] * 100, rot: Math.round(r() * 300 - 150) }));
  layoutCache.set(key, out); return out;
}
function disc(card, size, attrs = "", cls = "") {
  if (card == null) return `<div class="disc empty ${cls}" style="width:${size}px;height:${size}px">empty</div>`;
  return `<div class="disc ${cls}" style="width:${size}px;height:${size}px" ${attrs}>${layout(card).map((l) => `<button class="sym" data-sym="${l.s}" style="left:${l.x}%;top:${l.y}%;width:${l.d}%;height:${l.d}%;--r:${l.rot}deg;font-size:${((size * l.d) / 100) * 0.74}px" aria-label="symbol">${symHTML(l.s)}</button>`).join("")}</div>`;
}

// ---------- helpers ----------
const now = () => Date.now() - skew;
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const ord = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
const inGame = () => S.players.map((_, i) => i).filter((i) => !S.players[i].out);
const tourLive = () => !!(S.tour && !S.tour.done);
const finishedSet = () => (S.phase === "play" ? (S.game === "well" ? S.finishers : []) : S.phase === "over" && S.result ? [...S.result.winners, ...(S.tour?.champion != null ? [S.tour.champion] : [])] : []);
const tauntFor = (pi) => TAUNTS[(Math.floor(now() / 6000) * 7 + pi * 13) % TAUNTS.length];

// ---------- events ----------
function logLine(e) {
  const P = (i) => `<b style="color:${S.players[i]?.color}">${pname(i)}</b>`, sym = (s) => `<span class="e">${SYM[s]}</span>`;
  switch (e.t) {
    case "start": return [`▶ ${esc(S.games[e.game].name)} begins${e.tour ? ` · tournament game ${e.tour}` : ""}`, null, "big"];
    case "take": return [`${P(e.by)} took the centre card ${sym(e.sym)}`, e.by];
    case "drop": return [`${P(e.by)} dropped a card into the well ${sym(e.sym)}`, e.by];
    case "gift": return [`${P(e.by)} gave ${P(e.to)} the poisoned gift ${sym(e.sym)}`, e.by];
    case "potato": return [`${P(e.by)} passed the potato to ${P(e.to)} ${sym(e.sym)}`, e.by];
    case "triplet": return [`${P(e.by)} took a ${sym(e.sym)} triplet`, e.by];
    case "wrong": return [`${P(e.by)} tapped wrong: 3 s penalty`, e.by, "bad"];
    case "finished": return [`${P(e.by)} finished ${ord(e.place)}!`, e.by, "big"];
    case "roundEnd": return [`${P(e.loser)} is stuck with every card. Round ${e.round} ends.`, e.loser];
    case "eliminated": return [`${P(e.who)} is eliminated from the tournament`, e.who, "bad big"];
    case "champion": return [`🏆 ${P(e.who)} wins the tournament!`, e.who, "big"];
    case "vote": return [`${P(e.by)} ${e.on ? "voted" : "withdrew their vote"} to end the tournament (${e.yes}/${e.of})`, e.by];
    case "tourEnded": return ["The table voted to end the tournament.", null, "big"];
    case "cheer": return [`${P(e.by)} cheers on ${P(e.to)}`, e.by];
    case "over": return [`Game over: ${e.winners.map(P).join(" & ")} ${e.winners.length > 1 ? "win" : e.winners[0] === S.you ? "win" : "wins"}`, e.winners[0], "big"];
  }
  return null;
}
function onState(next) {
  const prevPhase = S?.phase; S = next; skew = Date.now() - S.now;
  $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  const fx = [];
  for (const e of evs) {
    const l = logLine(e); if (l) { LOG.push(l); if (!["wrong", "cheer", "vote"].includes(e.t)) lastNarr = l[0]; }
    if (first) continue;
    if (["take", "drop", "gift", "potato", "triplet"].includes(e.t)) { if (e.by === S.you) sfx.good(); else sfx.other(); fx.push(e.by); if (e.t === "triplet") picks = []; }
    if (e.t === "wrong" && e.by === S.you) { sfx.bad(); picks = []; const m = document.querySelector(".seat.me"); if (m) { m.classList.remove("shake"); void m.offsetWidth; m.classList.add("shake"); } }
    if (e.t === "finished") sfx.finish();
    if (e.t === "over") sfx.win();
    if (e.t === "eliminated") { sfx.elim(); if (e.who === S.you) toast("You're out of the tournament. Cheer the others on!"); }
    if (e.t === "cheer") { sfx.cheer(); cheers[e.to] = { text: `📣 ${pname(e.by)}: Go ${e.to === S.you ? "you" : esc(S.players[e.to].name)}!`, until: Date.now() + 2200 }; }
  }
  if (LOG.length > 80) LOG.splice(0, LOG.length - 80);
  first = false;
  if (S.phase !== "play") picks = [];
  render();
  for (const by of fx) matchFx(by);
  if (S.phase === "over" && prevPhase === "play") setTimeout(showResult, 700);
}
// 0.25 s flash: a ring in the matcher's colour around their card, with their name.
function matchFx(by) {
  const el = document.querySelector(`.seat[data-p="${by}"] .disc`) || (S.game === "triplet" ? $("#tbl .grid3") : null); if (!el) return;
  const r = el.getBoundingClientRect(), f = document.createElement("div");
  f.className = "hitfx"; f.style.cssText = `position:fixed;left:${r.left - 8}px;top:${r.top - 8}px;width:${r.width + 16}px;height:${r.height + 16}px;--c:${S.players[by].color};border-radius:${S.game === "triplet" ? "24px" : "50%"}`;
  f.innerHTML = `<b>${by === S.you ? "You!" : esc(S.players[by].name)}</b>`; document.body.append(f); setTimeout(() => f.remove(), 260);
}
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3000); setTimeout(() => t.remove(), 3500); }
function modal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }

// ---------- render ----------
function render() {
  const g = S.games[S.game];
  $("#roomTag").textContent = `Room ${S.code}`; $("#modeTag").textContent = g.name + (S.game === "potato" && S.phase === "play" ? ` · round ${S.round}/${S.rounds}` : "");
  $("#tourTag").hidden = !S.tour; if (S.tour) $("#tourTag").textContent = S.tour.done ? (S.tour.champion != null ? `🏆 ${S.players[S.tour.champion].name} won the tournament` : "Tournament ended") : `🏆 Tournament · game ${S.tour.game} · ${inGame().length} left`;
  renderLobby(); renderTable(); renderLeft(); renderLog(); renderTour();
}
function renderLobby() {
  if (S.phase === "play") { $("#lobbybar").innerHTML = S.isHost ? `<button class="btn sm" data-act="stop">End game</button>` : ""; return; }
  const g = S.games[S.game], st = S.settings, h = S.isHost, dis = h ? "" : "disabled", locked = tourLive();
  const hcApplies = S.handicapGames.includes(S.game);
  $("#lobbybar").innerHTML = `<div class="gamepick">${Object.entries(S.games).map(([k, v]) => `<button class="gp ${k === S.game ? "sel" : ""}" data-game="${k}" ${h ? "" : "disabled"}><b>${v.name}</b><small>${v.goal}</small></button>`).join("")}</div>
    <div class="settings">
      <div class="set"><h4>Deck</h4><div class="seg">${S.deckSizes.map((n) => `<button type="button" data-deck="${n}" class="${st.deckSize === n ? "on" : ""}" ${dis}>${n}</button>`).join("")}</div>
        <div class="deckinfo">${st.deckSize} cards · ${{ 55: 8, 57: 8, 73: 9, 91: 10 }[st.deckSize]} symbols each${st.deckSize === S.deckStd ? " (standard)" : st.deckSize === 73 ? " · adds the puppy" : st.deckSize === 91 ? " · adds the puppy and snow pea" : ""}</div></div>
      <div class="set"><h4>Tournament</h4><label class="switch"><input type="checkbox" data-set="tour" ${st.tournament ? "checked" : ""} ${h && !locked ? "" : "disabled"}>Eliminate the worst player each game</label>${locked ? `<small>Tournament in progress: no new players can join.</small>` : ""}</div>
      <div class="set"><h4>Balancing · extra starting cards (up to +25)</h4><small>${hcApplies ? "Applies to this game." : "Only applies to The Well, Poisoned Gift and Hot Potato."}</small>
        ${S.players.map((p, i) => `<div class="row"><span>${esc(p.name)}</span><span class="step">${h ? `<button data-hc="${i}" data-d="-1" aria-label="Fewer">−</button>` : ""}<b>+${p.handicap}</b>${h ? `<button data-hc="${i}" data-d="1" aria-label="More">+</button>` : ""}</span></div>`).join("")}</div>
      <div class="set" style="display:flex;flex-direction:column;gap:8px">${h ? `<button class="btn primary" data-act="start" ${inGame().length < 2 && !S.settings.tournament ? "disabled" : ""}>${tourLive() ? `Start tournament game ${S.tour.game + 1}` : `Start ${g.name}`}</button>` : "<span class='pill'>Waiting for the host…</span>"}
        <span class="invite"><input readonly value="${location.origin}/?room=${S.code}" aria-label="Invite link"><button class="btn sm" data-act="copy">Copy invite</button></span></div>
    </div>`;
}
function seatHTML(pi, size, flip) {
  const p = S.players[pi], me = pi === S.you, t = now(), locked = p.lock > t, myLock = S.players[S.you]?.lock > t;
  const dim = (me && locked && S.game !== "gift") || (!me && myLock && S.game === "gift") ? "dim" : "";
  const done = finishedSet().includes(pi);
  const label = S.game === "potato" ? `${p.count} in hand · ${p.score} pts` : `${p.count}`;
  const iAmOut = S.players[S.you]?.out && tourLive();
  const cheerBtn = iAmOut && !p.out && !me ? ` <button class="cheerbtn" data-cheer="${pi}">📣 Cheer</button>` : "";
  const bubble = cheers[pi]?.until > Date.now() ? `<div class="bubble cheer ${flip ? "flip" : ""}">${cheers[pi].text}</div>` : done && S.players.length > 1 ? `<div class="bubble ${flip ? "flip" : ""}">“${esc(tauntFor(pi))}”</div>` : "";
  const bar = me && locked ? `<div class="lockbar"><i style="animation-duration:3000ms;animation-delay:-${Math.max(0, 3000 - (p.lock - t))}ms"></i></div>` : "";
  return `<div class="seat ${me ? "me" : ""} ${dim} ${done ? "done" : ""}" data-p="${pi}" style="--c:${p.color}"><span class="name">${me ? "You" : esc(p.name)}<span class="cnt">${label}</span>${cheerBtn}</span>${disc(p.top, size, `data-player="${pi}"`)}${bar}${bubble}</div>`;
}
function renderTable() {
  const tbl = $("#tbl"), W = tbl.clientWidth - 20, H = tbl.clientHeight - 20, g = S.game;
  $("#leftPanel").hidden = !(g === "triplet" && S.phase !== "lobby");
  if (S.phase === "lobby") { tbl.innerHTML = `<div class="lobbyhint"><h2 style="font-family:'DM Serif Display';font-weight:400;font-size:30px;margin:0 0 6px;color:var(--ink)">${esc(S.games[g].name)}</h2><p>${esc(S.games[g].text)}</p><p><b>${S.players.length}</b> player${S.players.length === 1 ? "" : "s"} at the table: ${S.players.map((p) => esc(p.name)).join(", ")}</p></div>`; return; }
  const n = S.players.length, order = Array.from({ length: n }, (_, k) => (S.you + k + n) % n), others = order.slice(1);
  const opp = others.filter((i) => !S.players[i].out), spect = others.filter((i) => S.players[i].out), me = S.players[S.you], meIn = !me.out;
  const spectHTML = spect.length || !meIn ? `<div class="spect">${[...(meIn ? [] : [S.you]), ...spect].map((i) => `<span>${pname(i)} · eliminated</span>`).join("")}</div>` : "";
  if (g === "triplet") {
    const myLock = me.lock > now(), T = Math.max(90, Math.min((H - 30 - (spectHTML ? 26 : 0)) / 3 - 12, (W - 30) / 3 - 12));
    tbl.innerHTML = `${spectHTML}<div class="grid3 ${myLock || !meIn ? "dim" : ""}">${S.board.map((c, i) => (c == null ? disc(null, T) : disc(c, T, `data-board="${i}" role="button" aria-label="Card ${i + 1}"`, picks.includes(i) ? "sel" : ""))).join("")}</div>`;
    return;
  }
  // The pile sits in the middle as the biggest card; your own card is directly in front of you, a little smaller.
  // Opponents line the sides (or sit across the top when there is only one).
  const tap = g === "gift" || g === "potato", lab = 36, one = opp.length === 1, hasCenter = !!(g !== "potato" && S.center);
  const left = one ? [] : opp.filter((_, i) => i % 2 === 0), right = one ? [] : opp.filter((_, i) => i % 2 === 1);
  const avail = H - (spectHTML ? 28 : 0) - lab * (one ? 3 : 2) - 24;
  const C = hasCenter ? Math.max(140, Math.min(avail * (one ? 0.45 : 0.58), W * 0.4, 560)) : 0;
  const M = Math.max(110, Math.min(hasCenter ? C * 0.72 : avail * (one ? 0.6 : 0.8), W * 0.4, 420));
  const O1 = one ? Math.max(70, Math.min(avail - C - M, tap ? 300 : 240)) : 0;
  const rows = Math.max(1, left.length, right.length), sideW = (W - Math.max(C, M) - 60) / 2;
  const OS = Math.max(70, Math.min((H - 10) / rows - lab - 18, sideW - 30, tap ? 260 : 210));
  const side = (list, flip) => `<div class="tcol">${list.map((pi) => seatHTML(pi, OS, flip)).join("")}</div>`;
  const center = hasCenter ? `<div class="seat center-seat">${disc(S.center.top, C, 'data-center="1"')}<small>${g === "well" ? "The well" : g === "gift" ? "The poisoned gift" : "Centre pile"} · ${S.center.count}</small></div>` : "";
  tbl.innerHTML = `${spectHTML}<div class="tgrid">${side(left, false)}<div class="tmid">${one ? `<div class="row">${seatHTML(opp[0], O1, false)}</div>` : ""}${center}${meIn ? seatHTML(S.you, M, false) : ""}</div>${side(right, true)}</div>`;
}
function renderLeft() {
  if ($("#leftPanel").hidden) return;
  const me = S.players[S.you], ids = inGame(), lead = ids.slice().sort((a, b) => S.players[b].count - S.players[a].count)[0], t = now(), lk = me.lock - t;
  $("#leftPanel").innerHTML = `<h3>Table state</h3>
    <p><span class="big">${S.board.filter((c) => c != null).length}</span> cards face up in a 3×3 grid</p>
    <p><span class="big">${S.deck}</span> card${S.deck === 1 ? "" : "s"} left in the deck</p>
    <p>${lead != null && S.players[lead].count ? `<b>${pname(lead)}</b> ${lead === S.you ? "lead" : "leads"} with ${S.players[lead].count} card${S.players[lead].count === 1 ? "" : "s"}.` : "Nobody has scored yet."}</p>
    <p>You hold <b>${me.count}</b> card${me.count === 1 ? "" : "s"}. ${S.phase === "play" ? `Selected <b>${picks.length}/3</b>.` : ""}</p>
    ${S.phase === "play" && lk > 0 ? `<p class="lockmsg">Wrong triplet! You can't select for ${(lk / 1000).toFixed(1)} s.</p>` : ""}
    ${lastNarr ? `<p><small>Latest:</small><br>${lastNarr}</p>` : ""}`;
}
function renderLog() {
  const el = $("#log"), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
  el.innerHTML = LOG.map(([h, by, cls]) => `<li class="${cls || ""}" style="--c:${by != null ? S.players[by]?.color : "var(--ink)"}"><i></i><span>${h}</span></li>`).join("");
  if (atEnd || first) el.scrollTop = el.scrollHeight;
}
function renderTour() {
  if (!S.tour) { $("#tourBox").innerHTML = ""; return; }
  const T = S.tour, ids = inGame(), meIn = !S.players[S.you].out, voters = ids.filter((i) => S.players[i].online), yes = T.votes.filter((i) => voters.includes(i)).length;
  $("#tourBox").innerHTML = `<b>🏆 Tournament</b>${T.done ? (T.champion != null ? `Champion: ${pname(T.champion)}` : "Ended by vote.") : `Game ${T.game} · ${ids.length} still in`}
    ${T.out.length ? `<div>Out: ${T.out.map(pname).join(", ")}</div>` : ""}
    ${!T.done && meIn ? `<button class="btn sm" data-act="voteEnd">${T.votes.includes(S.you) ? "Withdraw vote" : "Vote to end"} (${yes}/${voters.length})</button>` : ""}`;
}
function showResult() {
  const r = S.result; if (!r) return;
  const lowWins = ["well", "gift", "potato"].includes(S.game);
  const rows = r.order.map((i, k) => [S.players[i], r.scores[i], i, k]);
  const elim = r.eliminated != null ? `<div class="banner">${r.eliminated === S.you ? "You are" : `${esc(S.players[r.eliminated].name)} is`} eliminated from the tournament.</div>` : "";
  const champ = S.tour?.champion != null && S.tour.done ? `<div class="banner">🏆 ${S.tour.champion === S.you ? "You win" : `${esc(S.players[S.tour.champion].name)} wins`} the tournament!</div>` : "";
  modal(`<h2>${r.winners.includes(S.you) ? "You win!" : `${esc(S.players[r.winners[0]].name)} wins!`}</h2><p>${esc(S.games[S.game].name)} · ${esc(S.games[S.game].goal)}</p>${champ}${elim}
    <ul class="res">${rows.map(([p, v, i, k]) => `<li class="${r.winners.includes(i) ? "win" : ""} ${i === r.eliminated ? "outp" : ""}"><span>${ord(k + 1)} · ${esc(p.name)}</span><span>${S.game === "potato" ? `${v} pts` : `${v} card${v === 1 ? "" : "s"}`} · ${p.wins} win${p.wins === 1 ? "" : "s"} total</span></li>`).join("")}</ul>
    <p style="color:var(--muted);font-size:13px">${lowWins ? "Fewest wins." : "Most wins."}</p>
    <div class="foot"><button class="btn primary" data-act="close">Back to the table</button></div>`);
}
window.addEventListener("resize", () => S && render());
let tickBucket = 0;
setInterval(() => {
  if (!S || S.phase === "lobby") return;
  const t = now(), anyLock = S.players[S.you]?.lock > t - 300, anyCheer = Object.values(cheers).some((c) => c.until > Date.now() - 300), b = Math.floor(t / 6000);
  if (anyLock || anyCheer || b !== tickBucket) { tickBucket = b; render(); }
}, 200);
document.addEventListener("input", (e) => { if (e.target.id === "deckRange") $("#deckLbl").textContent = `${e.target.value} cards${Number(e.target.value) === S.deckStd ? " (standard)" : ""}`; });
document.addEventListener("change", (e) => {
  if (e.target.id === "deckRange") send({ type: "deckSize", n: Number(e.target.value) });
  if (e.target.dataset.set === "tour") send({ type: "tournament", on: e.target.checked });
});
document.addEventListener("click", (e) => {
  if (S?.phase === "play" && S.game === "triplet") {
    const d = e.target.closest("[data-board]");
    if (d) { if (S.players[S.you].lock > now() || S.players[S.you].out) return; const i = Number(d.dataset.board); picks = picks.includes(i) ? picks.filter((x) => x !== i) : [...picks, i].slice(-3); if (picks.length === 3) { send({ type: "triplet", cards: picks }); } render(); return; }
  }
  const sym = e.target.closest(".sym");
  if (sym && S?.phase === "play" && S.game !== "triplet") {
    const d = sym.closest(".disc"), s = Number(sym.dataset.sym);
    const pl = d.dataset.player != null ? Number(d.dataset.player) : null;
    if (S.game === "tower" || S.game === "well") send({ type: "match", sym: s });
    else if (pl != null && pl !== S.you) send({ type: "match", sym: s, target: pl });
    else toast(S.game === "gift" ? "Tap the matching symbol on another player's card." : "Tap the shared symbol on another player's card.");
    return;
  }
  const ch = e.target.closest("[data-cheer]"); if (ch) return send({ type: "cheer", target: Number(ch.dataset.cheer) });
  const dk = e.target.closest("[data-deck]"); if (dk && !dk.disabled) return send({ type: "deckSize", n: Number(dk.dataset.deck) });
  const hc = e.target.closest("[data-hc]"); if (hc) { const i = Number(hc.dataset.hc); return send({ type: "handicap", player: i, n: S.players[i].handicap + Number(hc.dataset.d) }); }
  const gp = e.target.closest("[data-game]"); if (gp && !gp.disabled) return send({ type: "game", game: gp.dataset.game });
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; setTimeout(() => (b.textContent = "Copy invite"), 1400); }
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else if (a === "stop") { if (confirm("End this game now?")) send({ type: "stop" }); }
  else send({ type: a });
});
$("#soundBtn").classList.toggle("on", soundOn);
boot();
