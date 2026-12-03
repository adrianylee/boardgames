// Bomb Busters — table client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let S = null, ws = null, seat = null, lastSeq = 0, first = true, retry = 0, retryT = 0, lastMsg = Date.now();
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, nudgeAt = 0, modalKind = "", lobbyCards = "";
let sel = {}, eqMode = null, xtra = {};
let swapIds = [], peekC = false, lastBot = null, lastBotDir = null;
const ROBOT = '<svg viewBox="0 0 64 78" aria-hidden="true"><line x1="32" y1="11" x2="32" y2="3" stroke="#3b4252" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="4" r="3.6" fill="#ff5d5d"/><rect x="9" y="10" width="46" height="31" rx="13" fill="#e9eef7" stroke="#3b4252" stroke-width="3"/><rect x="15" y="16" width="34" height="19" rx="8" fill="#24324a"/><circle cx="28" cy="25" r="4" fill="#7ee0ff"/><circle cx="43" cy="25" r="4" fill="#7ee0ff"/><path d="M30 31q6 3 12 0" stroke="#7ee0ff" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M15 50l-8 5M49 50l8-5" stroke="#3b4252" stroke-width="3" stroke-linecap="round"/><rect x="15" y="43" width="34" height="21" rx="7" fill="#f2b632" stroke="#3b4252" stroke-width="3"/><circle cx="32" cy="53.5" r="4.2" fill="#fff" stroke="#3b4252" stroke-width="2"/><rect x="13" y="65" width="38" height="9" rx="4.5" fill="#3b4252"/><circle cx="22" cy="69.5" r="2.4" fill="#9aa3b5"/><circle cx="32" cy="69.5" r="2.4" fill="#9aa3b5"/><circle cx="42" cy="69.5" r="2.4" fill="#9aa3b5"/></svg>';
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
function resetSel() { sel = { mine: null, targets: [], tool: null, src: null, second: null, value: null, special: null }; eqMode = null; xtra = {}; }
resetSel();

// ---------- seat & connection ----------
const seatKey = (code) => "bb-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  const old = ws; if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); };
  sock.onmessage = (e) => { lastMsg = Date.now(); if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message), "bad"); };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Use a private window or another browser for a second player.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`, "seat");
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (!seat || ws?.readyState !== 1) return; ws.send("ping"); setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000); }, 15000);
function resync() { if (!seat || document.hidden) return; if (!ws || ws.readyState > 1) connect(); else if (ws.readyState === 1) ws.send(JSON.stringify({ type: "sync" })); }
document.addEventListener("visibilitychange", resync); window.addEventListener("online", resync); window.addEventListener("pageshow", resync);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };

async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  show("home"); $("#nameInput").value = localStorage.getItem("bb-name") || ""; $("#codeInput").value = room; syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the team" : "Start a team"; };
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeatBtn(); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  $("#homeErr").textContent = "";
  if (code && code.length !== 4) return ($("#homeErr").textContent = "Room codes are 4 letters.");
  localStorage.setItem("bb-name", name); $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; }

// ---------- derived state ----------
const me = () => S.players[S.you];
const C = () => S.cfg ?? {};
const M = () => S.m ?? {};
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const who = (i) => (i == null ? "Someone" : `<b style="color:${S.players[i]?.color}">${pname(i)}</b>`);
const mission = () => S.missions.find((m) => m.n === S.mission);
const valOf = (t) => (t.kind === "blue" ? t.n : t.kind === "yellow" ? "Y" : t.kind === "red" ? "R" : null);
const valText = (v) => (v === "Y" ? "yellow" : v === "R" ? "red" : String(v));
const myTiles = () => (S.you >= 0 ? me().stands.flat() : []);
const myLive = () => myTiles().filter((t) => !t.cut);
const myKnown = () => myLive().filter((t) => t.kind);
const allTiles = () => S.players.flatMap((p) => p.stands.flat());
const findTile = (id) => { for (let pi = 0; pi < S.players.length; pi++) for (const st of S.players[pi].stands) { const t = st.find((x) => x.id === id); if (t) return { pi, t }; } return null; };
const pend = () => S.pending;
const myPending = () => S.phase !== "lobby" && pend() && pend().by === S.you;
const myTurn = () => S.phase === "play" && !pend() && S.turn === S.you;
const mySetup = () => S.phase === "setup" && S.queue?.includes(S.you);
const isRedish = (t) => t.kind === "red" || (M().asRed != null && t.kind === "blue" && t.n === M().asRed);
const need = () => (sel.tool === "double" ? 2 : sel.tool === "triple" ? 3 : sel.tool === "super" ? -1 : 1);
const fmtV = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const charInfo = (k) => (window.CHARACTERS[k] ?? null);
const totalOf = (v) => { const c = C(); if (v === "Y") return c.yel?.[0] ?? 0; if (v === "R") return c.red?.[0] ?? 0; return c.blue && v >= c.blue[0] && v <= c.blue[1] ? 4 : 0; };
const cutOf = (v) => allTiles().filter((t) => t.cut && valOf(t) === v).length;
function soloValues() {
  const counts = {};
  for (const t of myKnown()) { const v = valOf(t); if (!isRedish(t)) counts[v] = (counts[v] ?? 0) + 1; }
  return Object.entries(counts).map(([k, c]) => [k === "Y" ? "Y" : Number(k), c]).filter(([v, c]) => c === totalOf(v) - cutOf(v) && (v === "Y" || c === 2 || c === 4)).map(([v]) => v);
}
const pairValues = () => { const counts = {}; for (const t of myKnown()) { const v = valOf(t); if (!isRedish(t)) counts[v] = (counts[v] ?? 0) + 1; } return Object.entries(counts).filter(([, c]) => c >= 2).map(([k]) => (k === "Y" ? "Y" : Number(k))); };
const canReveal = () => myLive().length > 0 && myLive().every((t) => t.kind && isRedish(t));
const eqReady = (id) => S.equipment.some((e) => e.id === String(id) && e.state === "ready");
const myConstraint = () => { const c = C(); if (!c.constraints) return null; if (c.constraints === "choose" || c.constraints === "shift" || c.constraints === "weakest") return me().cOff ? null : me().constraint; return M().visible; };

// ---------- state & events ----------
function onState(next) {
  const prev = S;
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; lastSeq = 0; }
  if (!myTurn()) { const keepEq = eqMode && S.equipmentInfo[eqMode.id]?.when === "any"; const e = eqMode; resetSel(); if (keepEq) eqMode = e; }
  if (sel.mine && !myLive().some((t) => t.id === sel.mine)) sel.mine = null;
  sel.targets = sel.targets.filter((id) => { const f = findTile(id); return f && !f.t.cut; });
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) { nudgeAt = Date.now(); if (S.nudge.to === S.you) { sfx("alarm"); toast(`${who(S.nudge.from)} nudged you — it's your move.`); shake($("#game")); } }
  lastNudge = nid;
  const cid = S.chat?.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  setTension(S.phase === "play" ? Math.max(0, S.mistakes - (C().dialStart ?? 0)) : null);
  if (S.phase === "lobby" && prev && prev.phase !== "lobby") closeModal();
  render();
  const evs = S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  if (!first) animate(evs, prev);
  if (!first && prev) {
    if (prev.phase !== "setup" && mySetup()) flashBig("Setup: place info tokens", `${setupHead()} ${setupText()}`);
  }
  first = false;
  syncModal();
}
function animate(evs, prev) {
  let delay = 0;
  for (const e of evs) {
    const at = delay;
    switch (e.t) {
      case "point": setTimeout(() => { sfx("point"); e.ids.forEach((id) => tileEl(id)?.classList.add("pointed")); if (e.by !== S.you) toast(`${who(e.by)} points at ${who(e.to)}'s wire${e.ids.length > 1 ? "s" : ""}: “Is it ${e.values.map(valText).join(" or ")}?”`); }, at); delay += 650; break;
      case "special": setTimeout(() => { sfx("point"); e.ids.forEach((id) => tileEl(id)?.classList.add("pointed")); }, at); delay += 650; break;
      case "cut": setTimeout(() => { tileEl(e.id)?.classList.add("just"); const k = findTile(e.id)?.t.kind; sfx(k === "red" ? "cutRed" : k === "yellow" ? "cutYellow" : "cutBlue"); }, at); delay += 160; break;
      case "walkie": swapIds = [e.gave, e.got]; setTimeout(() => { render(); toast(`${who(e.by)} and ${who(e.to)} swapped wires. Both are highlighted until the next turn ends.`); }, at); break;
      case "turn": case "open": if (swapIds.length && !evs.some((x) => x.t === "walkie")) { swapIds = []; setTimeout(render, at); } break;
      case "chooseCut": if (e.by !== S.you) setTimeout(() => toast(`Two wires match! ${who(e.by)} chooses which one is cut.`), at); break;
      case "success": setTimeout(() => sfx("defused"), at); break;
      case "miss": setTimeout(() => { sfx("wrong"); tileEl(e.id)?.querySelector(".tag")?.classList.add("new"); }, at); delay += 200; break;
      case "dial": setTimeout(() => { const g = $("#gauge"); if (!g) return; g.classList.remove("ticked", "rewound"); void g.offsetWidth; g.classList.add("ticked"); if (e.back) { g.classList.add("rewound"); sfx("rewind"); } else sfx("tick"); }, at); delay += 300; break;
      case "boom": setTimeout(() => { if (e.why === "abandoned") return; sfx("boom"); const fx = document.createElement("div"); fx.className = "boom"; fx.innerHTML = "<b>BOOM!</b>"; document.body.append(fx); setTimeout(() => fx.remove(), 2700); shake($("#game")); }, at); delay += 2400; break;
      case "won": setTimeout(() => { sfx("win"); confetti(); }, at); delay += 1600; break;
      case "unlock": setTimeout(() => { sfx("unlock"); document.querySelector(`.eq[data-eq="${e.id}"]`)?.classList.add("unlocked"); toast(`${esc(S.equipmentInfo[e.id]?.name ?? "Equipment")} is ready.`, "good"); }, at); break;
      case "validated": setTimeout(() => document.querySelector(`.n[data-n="${e.v}"]`)?.classList.add("pop"), at); break;
      case "equip": if (e.by !== S.you && e.by != null) setTimeout(() => toast(`${who(e.by)} used ${esc(S.equipmentInfo[e.id]?.name ?? "equipment")}.`), at); if (e.radar) setTimeout(() => toast(radarText(e.radar)), at + 100); if (e.id === "DI") setTimeout(() => toast(`Disintegrator: every ${e.v} is cut!`, "good"), at); break;
      case "charUse": if (e.radar) setTimeout(() => toast(radarText(e.radar)), at); break;
      case "draw": setTimeout(() => { sfx("card"); if (e.radar) toast(radarText(e.radar)); }, at); break;
      case "challenge": setTimeout(() => { sfx("unlock"); toast(`Challenge complete! The dial moves back.`, "good"); }, at); break;
      case "walkieAsk": if (e.to === S.you) setTimeout(() => { sfx("alarm"); toast(`${who(e.by)} wants to swap a wire — choose one of yours to give.`); }, at); break;
      case "accuse": setTimeout(() => toast(e.right ? `${who(e.by)} unmasked the weakest link!` : `${who(e.by)} guessed wrong.`, e.right ? "good" : "bad"), at); break;
      case "spoke": setTimeout(() => toast(`${who(e.by)} said a number! The dial advances.`, "bad"), at); break;
      case "mission": setTimeout(() => { sfx("arm"); syncModal(); }, at); break;
    }
  }
  const was = prev && prev.phase === "play" && !prev.pending && prev.turn === prev.you;
  if (myTurn() && !was) sfx("fuse", delay + 150);
}
const radarText = (r) => `General Radar · ${valText(r.v)}: ` + r.has.map((h, i) => `${pname(i)} ${h ? "✔" : "✘"}`).join(" · ");
const tileEl = (id) => document.querySelector(`.w[data-id="${id}"]`);
function toast(msg, kind = "") { const t = document.createElement("div"); t.className = "toast " + kind; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 4200); setTimeout(() => t.remove(), 4700); }
function shake(el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
function confetti() {
  const box = $("#confetti"), colors = ["#3a8dde", "#f0b429", "#e5484d", "#2f9e6e", "#8b5cf6", "#24304a"];
  for (let i = 0; i < 70; i++) { const c = document.createElement("i"); c.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % 6]};animation-duration:${1.8 + Math.random() * 1.6}s;animation-delay:${Math.random() * 0.4}s;--x:${Math.random() * 200 - 100}px;--r:${Math.random() * 900 - 450}deg`; box.append(c); setTimeout(() => c.remove(), 4200); }
}

// ---------- rendering ----------
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); return; }
  show("game");
  $("#roomTag").textContent = `Room ${S.code} · ${S.players.length} experts`;
  renderBoard(); renderMates(); renderHand(); renderNow(); renderActions(); renderTurnOrder(); renderLog(); renderChat(); renderGuide();
  $("#abandonCard").hidden = !S.isHost || !["pick", "setup", "play"].includes(S.phase);
}
function missionCards() {
  const groups = {};
  for (const m of S.missions) (groups[m.level] ??= []).push(m);
  return Object.entries(groups).map(([lvl, list]) => `<div class="mgroup"><h4>${esc(lvl)}</h4><div class="mgrid">${list.map((m) => {
    const rec = S.record[m.n], off = !!m.unavailable || (m.min && S.players.length < m.min);
    const r = m.red?.[1] ? `<span class="rq r">${m.red[0] === m.red[1] ? m.red[0] : `${m.red[0]}/${m.red[1]}`} red</span>` : "";
    const y = m.yel === "players" ? `<span class="rq y">1 yellow each</span>` : m.yel?.[1] ? `<span class="rq y">${m.yel[0] === m.yel[1] ? m.yel[0] : `${m.yel[0]}/${m.yel[1]}`} yellow</span>` : "";
    const wish = S.players.filter((p) => p.wish === m.n);
    return `<button class="mcard ${off ? "off" : ""} ${wish.length ? "wished" : ""}" data-mission="${m.n}" aria-pressed="false" ${!m.unavailable ? "" : "disabled"} title="${esc(m.unavailable || (m.min && S.players.length < m.min ? `Needs ${m.min}+ experts` : m.brief || ""))}"><span class="mcard-top"><i>${m.n}</i>${wish.length ? `<span class="wishers">${wish.map((p) => `<em style="--c:${p.color}" title="${esc(p.name)} would like this mission">${esc(p.name.slice(0, 1).toUpperCase())}</em>`).join("")}</span>` : ""}</span><b>${esc(m.name)}</b><p>${esc(m.unavailable || m.brief || "")}</p>
      <span class="reqs-mini">${r}${y}${m.eq ? "<span>+ equipment</span>" : ""}${m.provisional ? '<span class="prov">provisional</span>' : ""}</span>
      ${rec ? `<span class="rec">${rec.won ? `<span class="w">${rec.won}✔</span> ` : ""}${rec.lost ? `<span class="l">${rec.lost}✘</span>` : ""}</span>` : ""}</button>`;
  }).join("")}</div></div>`).join("");
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--c:${p.color}" class="${p.online ? "" : "off"}">${avatarHTML(p)}${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? '<span class="tag">Host</span>' : ""}${p.wish ? `<span class="tag wish">wants #${p.wish}</span>` : ""}</li>`).join("")
    + Array.from({ length: 5 - S.players.length }, () => '<li class="empty">Open seat</li>').join("");
  const list = $("#missions"), cards = missionCards();
  if (cards !== lobbyCards) {
    const scrollTop = list.scrollTop, focused = list.contains(document.activeElement) && document.activeElement.dataset.mission;
    list.innerHTML = lobbyCards = cards;
    if (focused) list.querySelector(`[data-mission="${focused}"]`)?.focus({ preventScroll: true });
    list.scrollTop = scrollTop;
  }
  const previous = list.querySelector(".mcard.sel"), selected = list.querySelector(`[data-mission="${S.mission}"]`);
  if (previous !== selected) {
    previous?.classList.remove("sel");
    previous?.setAttribute("aria-pressed", "false");
    selected?.classList.add("sel");
    selected?.setAttribute("aria-pressed", "true");
  }
  const result = $("#lobbyResult");
  result.hidden = !S.result;
  if (S.result) {
    const outcome = S.result.won ? "complete" : S.result.why === "abandoned" ? "abandoned" : "failed";
    result.textContent = `Mission ${S.result.mission} ${outcome}. ${S.mistakes} of ${S.maxMistakes} mistakes used.`;
  }
  renderOpts();
  $("#startBtn").hidden = !S.isHost; $("#startBtn").disabled = S.players.length < 2;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 2 ? "Bomb Busters needs 2 to 5 experts. Share the invite." : `Mission ${S.mission} selected. Start when everyone is here.`) : "Waiting for the host to start. Click a mission to suggest it: your pick shows next to your name and on the card.";
}
const numCard = (v, cls = "", attrs = "") => `<span class="ncard ${cls}" ${attrs}>${v}</span>`;
function missionWidgets() {
  const c = C(), m = M(), out = [];
  if (m.timerEnd) out.push(`<div class="mw timer"><small>Timer</small><b id="timer">--:--</b></div>`);
  if (m.asRed != null) out.push(`<div class="mw"><small>Acts like red</small>${numCard(m.asRed, "red")}</div>`);
  if (m.seq) out.push(`<div class="mw"><small>Priorities · ${m.seq.need} of each</small><div class="row">${m.seq.cards.map((v, i) => numCard(v, i < m.seq.pos ? "down" : i === m.seq.pos ? "hot" : "", `title="${"abc"[i]}"`)).join('<span class="arr">→</span>')}</div></div>`);
  if (m.palm) out.push(`<div class="mw"><small>Cut in order from the arrow</small><div class="row">${m.palm.end === "L" ? '<span class="arr">▶</span>' : ""}${m.palm.line.map((v) => numCard(v)).join("")}${m.palm.end === "R" ? '<span class="arr">◀</span>' : ""}</div></div>`);
  if (m.noble != null) out.push(`<div class="mw"><small>${m.done ? "Done ✔" : "Cut all 4 together"}</small>${numCard(m.noble, m.done ? "down" : "hot")}${m.eqDeck != null ? `<em>${m.eqDeck} equipment waiting</em>` : ""}${m.nobleDeck != null && !m.done ? `<em>${m.nobleDeck} cards left</em>` : ""}</div>`);
  if (c.novo && m.visible != null) out.push(`<div class="mw"><small>Finish this number to flip equipment</small>${numCard(m.visible, "hot")}</div>`);
  if (m.card != null && (c.bat || c.sir || c.volunteers)) out.push(`<div class="mw"><small>Number card</small>${numCard(m.card, "hot")}</div>`);
  if (m.up) out.push(`<div class="mw wide"><small>Face-up numbers · pick one on your turn</small><div class="row">${[...m.up].sort((a, b) => a - b).map((v) => numCard(v, xtra.pick === v ? "sel" : "", myTurn() ? `data-pick="${v}" role="button"` : "")).join("") || "<em>none — they flip back next turn</em>"}</div></div>`);
  if (m.avail) out.push(`<div class="mw wide"><small>Available numbers · pick two, add or subtract</small><div class="row">${m.avail.map((v) => numCard(v, xtra.calc?.includes(v) ? "sel" : "", myTurn() ? `data-calc="${v}" role="button"` : "")).join("")}</div></div>`);
  if (false && m.line) out.push(`<div class="mw wide"><small>Nano's line · facing ${m.dir > 0 ? "→" : "←"}</small><div class="row">${m.line.map((v, i) => numCard(v, `${m.lineDown.includes(v) ? "down" : ""} ${i === (xtra.nanoTo ?? m.idx) ? "nano" : ""}`, myTurn() && (i - m.idx) * m.dir >= 0 && !m.lineDown.includes(v) ? `data-nano="${i}" role="button"` : "")).join("")}</div></div>`);
  if (false && m.nano && c.nano === "robot") out.push(`<div class="mw"><small>Nano the Robot</small><b class="big">${m.nano.pos}</b><em>${m.nano.count} wire${m.nano.count === 1 ? "" : "s"} · moving ${m.nano.dir > 0 ? "up" : "down"}</em></div>`);
  if (false && m.nano && c.nano === "dial") out.push(`<div class="mw"><small>Nano · 12 = boom</small><div class="nanotrack">${Array.from({ length: 13 }, (_, i) => `<i class="${i === m.nano.pos ? "on" : ""} ${i === 12 ? "skull" : ""}">${i === 12 ? "☠" : i}</i>`).join("")}</div></div>`);
  if (m.oxy) out.push(`<div class="mw"><small>Oxygen reserve</small><b class="big">${m.oxy.reserve - m.oxy.used}</b><em>of ${m.oxy.reserve} this round</em></div>`);
  if (m.carry != null) out.push(`<div class="mw"><small>Oxygen carried</small><b class="big">${m.carry}</b><em>reserve ${m.reserve}</em></div>`);
  if (m.reserve != null && m.carry == null) out.push(`<div class="mw"><small>Oxygen reserve</small><b class="big">${m.reserve}</b></div>`);
  if (m.visible !== undefined && ["captain", "rotate", "paired"].includes(c.constraints)) out.push(`<div class="mw wide"><small>Active constraint${m.cdeck != null ? ` · ${m.cdeck} in deck` : ""}</small>${m.visible ? constraintCard(m.visible) : "<em>none yet</em>"}</div>`);
  if (m.pairs) out.push(`<div class="mw wide"><small>Number → constraint</small><div class="row tiny">${Object.entries(m.pairs).map(([v, l]) => `<span class="pair" tabindex="0" data-constraint="${l}" aria-label="${v}, constraint ${l}. ${esc(S.constraintsInfo[l])}">${v}<b>${l}</b></span>`).join("")}</div></div>`);
  if (m.ch) out.push(`<div class="mw wide"><small>Doctor Nope's challenges · each moves the dial back 1</small>${m.ch.map((id) => `<div class="chal"><b>${id}</b> ${esc(S.challengesInfo[id])}${id === 8 ? ` ${m.ch8.map((v) => numCard(v)).join(" ")}` : ""}</div>`).join("") || "<em>all done!</em>"}</div>`);
  if (m.roulette) out.push(`<div class="mw"><small>Finish one: dial back 1</small><div class="row">${m.roulette.map((v) => numCard(v, "hot")).join("")}</div></div>`);
  if (c.constraints === "weakest") out.push(`<div class="mw"><small>The weakest link</small>${m.revealed ? `<b>${who(m.weakest ?? 0)} — found!</b>` : m.weakest === S.you ? "<b>It's you. Shh.</b>" : "<b>Unknown</b>"}</div>`);
  if (c.guessing) out.push(`<div class="mw"><small>Number deck</small><b class="big">${m.deck ?? 0}</b>${m.guess ? `<em>${who(m.guess.from)} hid a card${m.guess.v != null ? ` (${m.guess.v})` : ""}</em>` : ""}</div>`);
  return out.join("");
}
const constraintCard = (L, cls = "") => `<span class="ccard ${cls}" ${cls === "big" ? "" : `tabindex="0" data-constraint="${L}" aria-label="Constraint ${L}. ${esc(S.constraintsInfo[L] ?? "")}"`}><b>${L}</b><span>${esc(S.constraintsInfo[L] ?? "")}</span></span>`;
function renderBoard() {
  const m = mission(), c = C(), left = S.maxMistakes - S.mistakes;
  const red = c.red?.[1] ? `<span class="req"><i class="rw red"></i><b>${c.red[0] === c.red[1] ? c.red[0] : `${c.red[0]} of ${c.red[1]}`}</b> red</span>` : "";
  const yel = c.yel?.[1] ? `<span class="req"><i class="rw yel"></i><b>${c.yel[0] === c.yel[1] ? c.yel[0] : `${c.yel[0]} of ${c.yel[1]}`}</b> yellow</span>` : "";
  const blueN = c.blue ? (c.blue[1] - c.blue[0] + 1) * 4 : 0;
  const lo = c.blue?.[0] ?? 1, hi = c.blue?.[1] ?? 12;
  const track = Array.from({ length: 12 }, (_, k) => {
    const n = k + 1, inPlay = n >= lo && n <= hi, cuts = allTiles().filter((t) => t.cut && t.kind === "blue" && t.n === n).length;
    const mkh = (x) => `<i class="mk ${x.sure ? "" : "maybe"} ${x.kind === "red" ? "r" : "y"}" title="${x.sure ? "A" : "Possibly a"} ${x.kind} wire worth ${fmtV(x.v)}${x.sure ? "" : " (not certain)"}">${fmtV(x.v)}${x.sure ? "" : "<u>?</u>"}</i>`;
    const reds = S.markers.filter((x) => Math.floor(x.v) === n && x.kind === "red").map(mkh).join(""), yels = S.markers.filter((x) => Math.floor(x.v) === n && x.kind !== "red").map(mkh).join("");
    return `<span class="tcol"><span class="mks top">${reds}</span><span class="n ${inPlay ? "" : "off"} ${S.validated.includes(n) ? "done" : ""}" data-n="${n}">${n}${inPlay && !c.blackest ? `<span class="cnt">${cuts}/4</span>` : ""}</span><span class="mks below">${yels}</span></span>`;
  }).join("");
  const equip = S.equipment.length ? S.equipment.map((e) => {
    if (e.state === "hidden") return `<button class="eq hidden" disabled><i>?</i><b>Face down</b><small>flips when a number is finished</small></button>`;
    const info = S.equipmentInfo[e.id], when = info.when, can = e.state === "ready" && S.phase === "play" && !pend() && (when === "any" ? S.you >= 0 : myTurn()) && when !== "instant", on = eqMode?.id === e.id || sel.src === "eq" && { triple: "3", super: "5", xray: "10" }[sel.tool] === e.id;
    const unlockTxt = info.unlock === "Y" ? `after ${info.need} yellow wires are cut` : `after ${info.need === 4 ? "all 4" : "two"} ${info.unlock}s are cut`;
    return `<span class="eqw" data-eqtip="${e.id}"><button class="eq ${e.state} ${can ? "can" : ""} ${on ? "on" : ""}" data-eq="${e.id}" ${can ? "" : "disabled"}><i class="${info.need === 4 ? "two" : ""}">${info.need === 4 ? `2×${info.unlock}` : info.unlock === "Y" ? "Y" : info.unlock}</i>${eqIcon(e.id)}<b>${esc(info.name)}</b><small>${e.state === "used" ? "used" : e.state === "ready" ? (can ? "tap to use" : when === "instant" ? "instant" : "ready") : unlockTxt}${e.tape != null ? ` + two ${e.tape}s` : ""}</small></button></span>`;
  }).join("") : `<p class="none">${M().eqDeck ? `${M().eqDeck} equipment cards are waiting.` : "No equipment on this mission."}</p>`;
  $("#board").innerHTML = `
    <div class="mission"><small>Mission ${m.n} · ${esc(m.level)}${c.provisional ? " · provisional" : ""}</small><div class="mname">${esc(m.name)}</div>
      <div class="reqs"><span class="req"><i class="rw blue"></i><b>${blueN}</b> blue <em>${lo}–${hi}</em></span>${red}${yel}
      <span class="req total"><b>${allTiles().length + (M().nano?.count ?? 0)}</b> wires · <b>${S.maxMistakes}</b> mistakes allowed</span></div>
      ${c.rules?.length ? `<details class="mrules" open><summary>Mission rules</summary><ul>${c.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></details>` : ""}</div>
    <div class="gauge ${left <= 1 && S.phase === "play" ? "danger" : ""} ${c.nano === "dial" ? "unused" : ""}" id="gauge" role="img" aria-label="Detonator: ${left} mistakes left">${dialSVG(Math.max(0, Math.min(5, left)), Math.min(5, S.maxMistakes))}
      <div class="g-read"><b>${c.nano === "dial" ? "—" : Math.max(0, left)}</b> <span>${c.nano === "dial" ? "dial not used" : `mistake${left === 1 ? "" : "s"} left`}</span></div></div>
    <div class="track-wrap"><small>Wire tracker${c.blackest ? " · hidden this mission" : ""}</small><div class="track">${track}</div>${nanoHTML()}${missionWidgets() ? `<div class="mwidgets">${missionWidgets()}</div>` : ""}</div>
    <div class="equip-wrap"><small>Equipment · hover a card for details</small><div class="equip">${equip}</div></div>`;
  animateBot();
}
function tagHTML(g) {
  if (g.k === "eo") return `<em class="tag eo">${g.v === "even" ? "E" : "O"}</em>`;
  if (g.k === "cnt") return `<em class="tag cnt">×${esc(g.v)}</em>`;
  if (g.k === "not") return `<em class="tag not">≠${g.v === "Y" ? '<i class="ydot"></i>' : esc(g.v)}</em>`;
  return `<em class="tag">${g.v === "Y" ? '<i class="ydot"></i>' : g.v === "R" ? '<i class="rdot"></i>' : esc(g.v)}</em>`;
}
function tileHTML(t, pi, mine) {
  const v = valOf(t), lab = S.labels.find((l) => l.a === t.id);
  const lbl = lab ? `<span class="lbl" title="${lab.eq ? "Same value as the next wire" : "Different value from the next wire"}">${lab.eq ? "=" : "≠"}</span>` : "";
  const tags = !t.cut && t.tags?.length ? `<span class="tags">${t.tags.map(tagHTML).join("")}</span>` : "";
  const shown = !!t.kind;
  const cls = ["w", swapIds.includes(t.id) ? "swapped" : "", shown ? "open" : "back", t.cut ? "cut" : "", t.kind === "yellow" ? "yel" : t.kind === "red" ? "red" : "", isRedish(t) && t.kind === "blue" ? "asred" : "",
    sel.mine === t.id || sel.second === t.id || eqMode?.picks?.includes(t.id) ? "sel" : "", sel.targets.includes(t.id) ? "target" : "", clickable(t, pi) ? "can" : "", t.flip ? "flip" : "", t.x ? "xw" : ""].join(" ");
  const face = shown ? (t.kind === "blue" ? `<b>${t.n}</b>` : `<i class='core'></i><small class="dec">${fmtV(t.v)}</small>`) : "";
  const badges = `${t.x ? '<span class="badge x" title="X wire: not in order">X</span>' : ""}${t.flip ? `<span class="badge fl" title="${mine ? "Flipped: only your teammates can see it" : "Flipped toward you: its owner cannot see it"}">↻</span>` : ""}${t.trip && mine ? '<span class="badge tr" title="Your tripwire">T</span>' : ""}`;
  const label = t.kind === "yellow" ? `yellow ${fmtV(t.v)}` : shown ? valText(v) : "hidden";
  return `<button class="${cls}" data-id="${t.id}" data-p="${pi}" ${clickable(t, pi) ? "" : 'tabindex="-1"'} aria-label="${label} wire${t.cut ? ", cut" : ""}">${face}${tags}${lbl}${badges}</button>`;
}
function clickable(t, pi) {
  if (t.cut) return !!eqMode && (eqMode.id === "1" || eqMode.id === "12" || eqMode.id === "SL") && pi === S.you;
  if (mySetup()) return pi === S.you && (C().info === "false2" || M().rhett === S.you ? t.kind !== "red" : t.kind === "blue" && !t.tags?.length && !t.flip && !t.x);
  if (myPending() && pend().type === "walkie") return pi === S.you && !t.x && !t.flip;
  if (eqMode) {
    const id = eqMode.id;
    if (["1", "12", "4", "SL"].includes(id) || (id === "walkie" && !eqMode.picks.length) || (id === "2" && !eqMode.picks.length)) return pi === S.you && !t.x && !t.flip && (id !== "4" || t.kind === "blue");
    if (id === "GH") return pi !== S.you && !t.x && !t.flip;
    return false;
  }
  if (!myTurn()) return false;
  if (M().force?.pi === S.you && !myKnown().some((x) => valOf(x) === M().force.v) && pi === S.you) return true; // choose a wire to reveal
  if (sel.special) return true;
  if (pi === S.you) return !(t.kind && isRedish(t));
  return true;
}
const standsHTML = (p, pi, mine) => `<div class="stands ${S.players.length === 2 && p.stands.length === 2 ? "stacked" : ""}" data-scroll>${p.stands.map((st) => `<div class="stand">${st.map((t) => tileHTML(t, pi, mine)).join("")}</div>`).join("")}</div>`;
function charBadge(p) {
  if (!p.char) return `<span class="charbadge none" title="No personal equipment">—</span>`;
  if (p.char === "hidden") return `<span class="charbadge none" title="Characters are face down">?</span>`;
  const ch = charInfo(p.char) ?? charInfo("double");
  return `<span class="charbadge ${p.charUsed ? "used" : ""}" data-chartip="${p.char === "captain" ? "double" : p.char}">${charArt(p.char)}<em>${p.charUsed ? "used" : ch.mark}</em></span>`;
}
function sideHTML(p) {
  const bits = [];
  if (p.constraint) bits.push(p.constraint === "?" ? `<span class="ccard mini">?</span>` : constraintCard(p.constraint, `mini ${p.cOff ? "off" : ""}`));
  if (C().oxygen === "give" || C().oxygen === "spend") bits.push(`<span class="oxy" title="Oxygen">◉ ${p.oxygen}</span>`);
  if (p.numbers?.length) bits.push(`<span class="nums-own">${p.numbers.map((x) => numCard(x.v, x.up ? "" : "down")).join("")}</span>`);
  if (C().guessing) bits.push(`<span class="oxy" title="Number cards in hand">🂠 ${p.handCount}</span>`);
  if (p.side?.length) bits.push(`<span class="sidetags" title="Info beside the stand">${p.side.map(tagHTML).join("")}</span>`);
  return bits.length ? `<div class="mside">${bits.join("")}</div>` : "";
}
function renderMates() {
  const n = S.players.length, order = Array.from({ length: n - 1 }, (_, k) => (S.you + 1 + k) % n).filter((i) => i >= 0);
  const scroll = keepScroll("#mates");
  $("#mates").innerHTML = order.map((i) => {
    const p = S.players[i], turn = (S.phase === "play" && !pend() && S.turn === i) || (pend()?.by === i) || (S.phase === "setup" && S.queue?.includes(i));
    const radar = S.radar ? `<span class="radar ${S.radar.has[i] ? "yes" : "no"}" title="General radar: ${valText(S.radar.v)}">${valText(S.radar.v)} ${S.radar.has[i] ? "✔" : "✘"}</span>` : "";
    const role = [p.host ? "Host" : "", i === S.captain ? "Captain" : "", M().rookie === i ? "Rookie" : "", M().rhett === i ? "Rhett Herrings" : ""].filter(Boolean).map((r) => `<span class="flag">${r}</span>`).join(" ");
    return `<div class="mate ${turn ? "turn" : ""} ${p.online ? "" : "off"} ${p.left ? "" : "empty"}" style="--c:${p.color}">${avatarHTML(p)}
      <div class="mh"><b>${esc(p.name)}</b><small>${p.left} wire${p.left === 1 ? "" : "s"} left${radar}</small>${role}</div>
      ${standsHTML(p, i, false)}${charBadge(p)}${cline(p)}${sideHTML(p)}</div>`;
  }).join("");
  scroll();
}
function renderHand() {
  if (S.you < 0) { $("#handrow").innerHTML = ""; return; }
  const p = me(), scroll = keepScroll("#handrow");
  const ch = p.char && p.char !== "hidden" ? charInfo(p.char) : null;
  const canUse = !p.charUsed && ch && S.phase === "play" && !pend() && !(C().constraints === "weakest" && !M().revealed);
  const useOn = ch?.tool && sel.src === "char";
  const btn = !ch ? "" : ch.tool ? `<button class="use ${useOn ? "on" : ""}" type="button" data-tool="${ch.tool}" data-src="char" ${canUse && myTurn() ? "" : "disabled"}>${p.charUsed ? "Used this mission" : useOn ? "On — point at the wires" : "Use on this cut"}</button>`
    : `<button class="use" type="button" data-charuse="${ch.use}" ${canUse ? "" : "disabled"}>${p.charUsed ? "Used this mission" : "Use now"}</button>`;
  const roles = [p.host ? "Host" : "", S.captain === S.you ? "Captain" : "", M().rookie === S.you ? "the rookie" : "", M().rhett === S.you ? "Rhett Herrings (your tokens lie)" : ""].filter(Boolean).join(" · ");
  $("#handrow").innerHTML = `<section class="hand"><div class="hand-h">${avatarHTML(p)}<b>Your stand${p.stands.length > 1 ? "s" : ""}</b><span>${roles ? roles + " · " : ""}only you can see these${p.stands.length > 1 ? " · your two stands form one hand" : ""}</span></div>
    <div class="mine">${standsHTML(p, S.you, true)}</div>${cline(p)}${sideHTML(p)}${p.hand?.length ? `<div class="mside"><small>Your number cards</small>${p.hand.map((v) => numCard(v)).join("")}</div>` : ""}</section>
    <aside class="charcard ${p.charUsed ? "used" : ""} ${ch ? "" : "nochar"}" aria-label="Your character"><small>Your ability</small>${ch ? `<div class="char-art">${charArt(p.char)}<span class="x2">${ch.mark}</span></div><b>${esc(ch.name)}</b><p>${esc(ch.text)}</p>${btn}` : `<p>${p.char === "hidden" ? "Characters are face down." : "No personal equipment this mission."}</p>`}</aside>`;
  scroll();
}
function keepScroll(root) {
  const saved = [...document.querySelectorAll(`${root} [data-scroll]`)].map((el) => el.scrollLeft);
  return () => document.querySelectorAll(`${root} [data-scroll]`).forEach((el, k) => { if (saved[k] != null) { el.style.scrollBehavior = "auto"; el.scrollLeft = saved[k]; el.style.scrollBehavior = ""; } });
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function waitingIdx() { if (pend()) return pend().type === "volunteer" ? S.captain : pend().by; if (S.phase === "setup") return S.queue?.[0]; if (S.phase === "play") return S.turn; return -1; }
function renderTurnOrder() {
  const el = $("#turnOrder"), c = C(), pd = pend(), current = S.turn;
  el.hidden = !["pick", "setup", "play"].includes(S.phase);
  if (el.hidden) return;
  if (S.phase === "setup") {
    const seats = S.players.map((p, i) => `<li style="--c:${p.color}">${pname(i)} <span>${S.queue.includes(i) ? "Placing tokens" : "Ready"}</span></li>`);
    el.innerHTML = `<small>Setup progress</small><ul>${seats.join("")}</ul>`;
    return;
  }

  let order = [], note = "", label = "Turn order";
  if (S.phase === "pick") {
    label = "Setup order";
    order = S.queue?.length ? S.queue : pd?.by == null ? [] : [pd.by];
  } else if (c.freeOrder || c.volunteers || c.bat || c.sir) {
    if (pd?.type === "designate") note = `${pname(pd.by)} chooses who plays next.`;
    else if (pd?.type === "volunteer" || current == null) note = "Waiting for a player to volunteer.";
    else order = [current];
  } else {
    order = S.players.map((_, k) => (current + k) % S.players.length)
      .filter((i) => i === current || S.players[i].left > 0);
    if (pd && pd.by !== current && S.players[pd.by]) note = `Waiting for ${pname(pd.by)} before play continues.`;
  }

  const seats = order.map((i, k) => `<li style="--c:${S.players[i].color}" ${k === 0 ? 'aria-current="step"' : ""}>${pname(i)}${k === 0 ? ' <span>Now</span>' : k === 1 ? ' <span>Next</span>' : ""}</li>`);
  el.innerHTML = `<small>${label}</small>${seats.length ? `<ol>${seats.join("")}</ol>` : ""}${note ? `<p>${note}</p>` : ""}`;
}
function renderNow() {
  let title = "", head = "", text = "";
  const c = C(), m = M(), pd = pend();
  if (S.phase === "pick") { title = "Mission setup"; head = myPending() ? "Your choice." : `${who(pd?.by)} is choosing…`; text = "Starting with the captain, everyone makes their choice."; }
  else if (S.phase === "setup") {
    title = "Setup · info tokens";
    head = mySetup() ? setupHead() : "Your setup is ready.";
    text = mySetup() ? setupText() : "Play starts when everyone finishes placing their tokens.";
  } else if (S.phase === "play") {
    if (pd) { title = "Waiting"; head = pendingHead(pd); text = myPending() ? "" : "Hang on for their choice."; }
    else if (c.freeOrder && S.turn == null) { title = "Open floor"; head = "Anyone can take the next turn — press Snip!"; text = m.lastActor != null && S.players.length > 2 ? `${who(m.lastActor)} just played and must wait one turn.` : ""; }
    else if (myTurn()) {
      title = "Your turn";
      if (m.force) { head = `You must cut the ${valText(m.force.v)}s.`; text = myKnown().some((t) => valOf(t) === m.force.v) ? "Pick your wire and point at a teammate's, or solo cut." : "You have none — click one of your wires to reveal it (the dial advances)."; }
      else if (eqMode) { head = `Using ${esc(eqName(eqMode.id))}`; text = eqHint(); }
      else if (sel.special) { head = specialName(sel.special.kind); text = `Point at ${sel.special.n} wire${sel.special.n > 1 ? "s" : ""}, then confirm.`; }
      else if (!sel.mine) { head = "Pick one of your wires, then point at a teammate's wire."; text = "Or choose a solo cut below if you hold every remaining copy of a value."; }
      else { const t = findTile(sel.mine)?.t; const v = t.flip ? sel.value : valOf(t); head = v == null ? "Name the value of your flipped wire." : `You're cutting ${valText(v)}${sel.second ? ` or ${valText(valOf(findTile(sel.second).t))}` : ""}.`; text = sel.tool === "super" ? "Click any wire in a teammate's stand to point at the whole stand." : `Point at ${need()} of a teammate's wire${need() > 1 ? "s" : ""}.`; }
    } else { title = "Waiting"; head = `${who(S.turn)} is taking a turn.`; text = c.noSpeak ? "No numbers in chat this mission!" : "No talking about the wires in your hand!"; }
  } else { title = S.phase === "won" ? "Mission complete" : "Mission failed"; head = S.phase === "won" ? "The bomb is defused." : S.result?.why === "abandoned" ? "The mission was abandoned." : "The bomb exploded."; text = "Returning everyone to the lobby…"; }
  $("#nowTitle").textContent = title; $("#nowHead").innerHTML = head; $("#nowText").innerHTML = text;
  $("#now").classList.toggle("pulse", myTurn() || mySetup() || myPending());
  const w = waitingIdx(), el = $("#nudge");
  if (w == null || w < 0 || w === S.you || S.you < 0 || !["setup", "play", "pick"].includes(S.phase)) { el.innerHTML = ""; return; }
  const nd = S.nudge, mine = nd && nd.from === S.you && nd.to === w && Date.now() - nudgeAt < 2000;
  el.innerHTML = `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${nd.count}</span>` : ""}</button>`;
}
function setupHead() { const c = C(); if (c.info === "negative") return "Show a value you do NOT have."; if (c.info === "false2" || M().rhett === S.you) return "Place a FALSE info token."; if (c.info === "evenodd") return "Show whether one of your blue wires is even or odd."; if (c.info === "count") return "Show how often one of your values appears."; return "Place an info token on one of your blue wires."; }
function setupText() { const c = C(), left = me().setupLeft; const more = left > 1 ? ` (${left} to place)` : ""; if (c.info === "negative") return "Choose a value below" + more + "."; if (c.info === "false2" || M().rhett === S.you) return "Click one of your wires, then pick a value it is NOT" + more + "."; if (c.blackest) return "Click a blue wire: its value goes BESIDE your stand — remember where!"; return "Click a blue wire in your stand. Everyone will see the token" + more + "."; }
function pendingHead(pd) {
  const mine = pd.by === S.you;
  switch (pd.type) {
    case "designate": return mine ? `Number ${pd.v}: choose who must cut it.` : `${who(pd.by)} is choosing who cuts the ${pd.v}s.`;
    case "volunteer": return `The captain drew a <b>${pd.v}</b>. Who will cut it? Press Snip!`;
    case "walkie": return mine ? `${who(pd.from)} wants to swap: click one of your wires to give them.` : `${who(pd.by)} is choosing a wire to swap with ${who(pd.from)}.`;
    case "guess": return mine ? "Hide one of your number cards for the next turn." : `${who(pd.by)} is hiding a number card.`;
    case "give": return mine ? "Give one of your number cards to a teammate." : `${who(pd.by)} is passing a number card.`;
    case "seqEnd": return mine ? "Choose which end of the line the arrow moves to." : `${who(pd.by)} is moving the arrow.`;
    case "draft": return mine ? "Choose an info token." : `${who(pd.by)} is choosing an info token.`;
    case "shift": return mine ? "New round: shift the constraints?" : `${who(pd.by)} decides whether to shift the constraints.`;
    case "pickC": return mine ? "Choose your constraint." : `${who(pd.by)} is choosing a constraint.`;
    case "pickEnd": return mine ? "Choose where the arrow starts." : `${who(pd.by)} is placing the arrow.`;
    case "chooseCut": return mine ? "Two of your wires match: choose which one is cut." : `${who(pd.by)} is choosing which matching wire is cut.`;
  }
  return "";
}
const eqName = (id) => (id === "walkie" ? "Walkie-Talkies" : id === "radar" ? "General Radar" : S.equipmentInfo[id]?.name ?? "equipment");
function eqHint() {
  switch (eqMode.id) {
    case "1": return "Click two neighbouring wires on your stand with <b>different</b> values.";
    case "12": return "Click two neighbouring wires on your stand with the <b>same</b> value.";
    case "4": return "Click one of your blue wires to show its value to everyone.";
    case "SL": return "Click one of your blue wires whose value appears only once on that stand.";
    case "GH": return "Click a teammate's wire to take it.";
    case "2": case "walkie": return eqMode.picks.length ? "Now choose the teammate (buttons below)." : "Click one of your wires to give away.";
  }
  return "";
}
const specialName = (k) => ({ reds: "Cut the 3 red wires", yellows: "Cut the 3 yellow wires", four: `Cut the 4 noble wires`, sevens: "Cut all four 7s", trip: "Tripwire", callRed: "Doctor Nope: call RED" })[k] ?? "Special action";
function renderActions() {
  const el = $("#actionCard"), c = C(), m = M();
  el.hidden = false;
  if (S.phase === "won" || S.phase === "lost") { el.innerHTML = ""; el.hidden = true; return; }
  const any = anyTimeButtons();
  if (pend()?.type === "volunteer" && S.you >= 0 && me().left) { el.innerHTML = `<div class="acts"><button class="act go big" data-act="snip"><b>Snip!</b><small>I'll cut the ${pend().v}s</small></button>${S.captain === S.you ? `<button class="act" data-act="openDesignate"><b>Choose someone</b><small>nobody volunteered</small></button>` : ""}</div>`; return; }
  if (S.phase === "play" && c.freeOrder && S.turn == null && !pend()) { el.innerHTML = `<div class="acts"><button class="act go big" data-act="snip" ${me().left && !(S.players.length > 2 && m.lastActor === S.you) ? "" : "disabled"}><b>Snip!</b><small>take the next turn</small></button>${any}</div>`; return; }
  if (!myTurn()) { el.innerHTML = any ? `<div class="acts">${any}</div>` : ""; el.hidden = !any; return; }
  if (eqMode) { el.innerHTML = `<div class="acts">${(eqMode.id === "2" || eqMode.id === "walkie") && eqMode.picks.length ? `<small>Swap with…</small><div class="btnrow">${S.players.map((p, i) => (i === S.you || !p.left ? "" : `<button class="btn" data-walkieto="${i}" style="border-left:6px solid ${p.color}">${esc(p.name)}</button>`)).join("")}</div>` : ""}<button class="act" data-act="cancelEq"><b>Cancel</b><small>keep it for later</small></button></div>`; return; }
  if (sel.special) { el.innerHTML = `<div class="acts"><button class="act go" data-act="doSpecial" ${sel.targets.length === sel.special.n ? "" : "disabled"}><b>${specialName(sel.special.kind)}</b><small>${sel.targets.length}/${sel.special.n} wires chosen</small></button><button class="act" data-act="cancelSpecial"><b>Cancel</b></button></div>`; return; }
  const force = m.force;
  const values = [...new Set(myKnown().filter((t) => !isRedish(t)).map(valOf))];
  const curV = sel.mine ? (findTile(sel.mine).t.flip ? sel.value : valOf(findTile(sel.mine).t)) : null;
  const nums = Array.from({ length: 12 }, (_, k) => k + 1).map((n) => `<button data-val="${n}" class="${curV === n ? "sel" : ""}" ${values.includes(n) ? "" : "disabled"}>${n}</button>`).join("")
    + `<button class="yb ${curV === "Y" ? "sel" : ""}" data-val="Y" aria-label="Yellow" ${values.includes("Y") ? "" : "disabled"}></button>`;
  const ch = charInfo(me().char), canChar = ch?.tool && !me().charUsed && !(c.constraints === "weakest" && !m.revealed);
  const tools = [
    eqReady(3) ? `<button class="tool ${sel.tool === "triple" && sel.src === "eq" ? "on" : ""}" data-tool="triple" data-src="eq">Triple detector</button>` : "",
    eqReady(5) ? `<button class="tool ${sel.tool === "super" ? "on" : ""}" data-tool="super" data-src="eq">Super detector</button>` : "",
    eqReady(10) ? `<button class="tool ${sel.tool === "xray" && sel.src === "eq" ? "on" : ""}" data-tool="xray" data-src="eq">X or Y ray</button>` : "",
    canChar || c.doubleNothing ? `<button class="tool ${sel.src === "char" ? "on" : ""}" data-tool="${ch?.tool ?? "double"}" data-src="char">${esc(ch?.name ?? "Double Detector")}</button>` : ""].join("");
  const ok = sel.mine && curV != null && (sel.tool === "super" ? sel.targets.length > 0 : sel.targets.length === need()) && (sel.tool !== "xray" || sel.second);
  const solos = soloValues(), fp = eqReady("FP") ? pairValues() : [];
  const specials = [];
  if (c.redSpecial) specials.push(["reds", 3]);
  if (c.yellowSpecial) specials.push(["yellows", 3]);
  if ((c.fordwich || c.noble) && !m.done) specials.push(["four", 4]);
  if (c.sevens && myKnown().some((t) => valOf(t) === 7) && myKnown().every((t) => valOf(t) === 7 || isRedish(t))) specials.push(["sevens", 4]);
  if (c.tripwires) specials.push(["trip", 1]);
  if (m.ch?.includes(1)) specials.push(["callRed", 1]);
  const lack = force && !myKnown().some((t) => valOf(t) === force.v);
  const extrasNote = turnExtrasNote();
  const oxyPick = c.oxygen === "give" ? `<div class="btnrow"><small>Give oxygen to</small>${S.players.map((p, i) => (i === S.you ? "" : `<button class="chip ${xtra.oxyTo === i ? "on" : ""}" data-oxyto="${i}">${esc(p.name)}</button>`)).join("")}</div>` : "";
  el.innerHTML = `<div class="acts">
    ${m.fresh && c.constraints === "weakest" && !m.revealed && m.weakest !== S.you ? `<button class="act" data-act="openAccuse"><b>Accuse the weakest link</b><small>right: all revealed · wrong: dial +1</small></button>` : ""}
    ${lack ? `<p class="hint">You hold no ${force.v}. Click one of your wires to reveal it.</p>` : `
    <div><small>Your wire is a…</small><div class="nums">${nums}</div>${tools ? `<div class="toolbar">${tools}</div>` : ""}${extrasNote}${oxyPick}
      <button class="act go" data-act="cut" ${ok ? "" : "disabled"} style="margin-top:10px;width:100%"><b>${ok ? `Cut the ${valText(curV)}${sel.second ? ` / ${valText(valOf(findTile(sel.second).t))}` : ""}` : "Dual cut"}</b><small>${ok ? `point at ${S.players[findTile(sel.targets[0]).pi].name}'s wire${sel.targets.length > 1 ? "s" : ""}` : "your wire + a teammate's"}</small></button></div>
    ${solos.map((v) => `<button class="act" data-act="solo" data-v="${v}"><b>Solo cut · ${valText(v)}</b><small>you hold every remaining ${valText(v)}</small></button>`).join("")}
    ${fp.map((v) => `<button class="act" data-act="fastpass" data-v="${v}"><b>Fast Pass · ${valText(v)}</b><small>solo-cut two of yours</small></button>`).join("")}
    ${specials.map(([k, n]) => `<button class="act special" data-special="${k}" data-n="${n}"><b>${specialName(k)}</b><small>special action</small></button>`).join("")}
    ${canReveal() && !c.redSpecial ? `<button class="act go" data-act="reveal"><b>Reveal your reds</b><small>every wire you have left is red</small></button>` : ""}`}
    ${force && c.volunteers ? `<button class="act" data-act="decline"><b>Back out</b><small>the dial advances</small></button>` : ""}
    ${any}
    <button class="act subtle" data-act="skip"><b>Pass</b><small>${c.calc ? "dial +1" : "only if you cannot play"}</small></button>
    </div>`;
}
function turnExtrasNote() {
  const c = C(), m = M();
  if (c.pickNumber) return `<p class="hint">${xtra.pick ? `Cutting the <b>${xtra.pick}</b> card.` : "Pick a face-up number card on the board first."}</p>`;
  if (c.calc) { const [x, y] = xtra.calc ?? []; const res = x != null && y != null ? (xtra.op === "-" ? Math.abs(x - y) : x + y) : null; return `<div class="hint">Cards: <b>${x ?? "?"}</b> <button class="chip" data-act="toggleOp">${xtra.op === "-" ? "−" : "+"}</button> <b>${y ?? "?"}</b> = <b>${res ?? "?"}</b></div>`; }
  if (false && c.nano === "line") return `<div class="hint">Nano on <b>${m.line[xtra.nanoTo ?? m.idx]}</b> · <button class="chip ${xtra.face ? "on" : ""}" data-act="toggleFace">${xtra.face ? "turn Nano around after" : "keep Nano's facing"}</button></div>`;
  return "";
}
function anyTimeButtons() {
  if (S.phase !== "play" || pend() || S.you < 0) return "";
  const c = C(), m = M(), out = [];
  if (c.constraints === "captain" && S.captain === S.you && m.fresh && m.cdeck) out.push(`<button class="act" data-act="replaceC"><b>Replace the constraint</b><small>${m.cdeck} left in the deck</small></button>`);
  if (c.constraints === "shift" && me().constraint && m.spare) out.push(`<button class="act" data-act="swapC"><b>Swap my constraint</b><small>random F–L · dial +1</small></button>`);
  return out.join("");
}
function logLine(e) {
  const ci = S.constraintsInfo;
  switch (e.t) {
    case "mission": return `<b>Mission ${e.mission}: ${esc(S.missions.find((m) => m.n === e.mission)?.name ?? "")}</b> · captain ${pname(e.captain)}.`;
    case "info": return e.neg ? `${who(e.by)} has no ${valText(e.v)}.` : e.fake ? `${who(e.by)} placed a token (≠${e.v}).` : e.random ? `${who(e.by)} drew a ${valText(e.v)} token${e.beside ? " (placed beside the stand)" : ""}.` : `${who(e.by)} revealed a ${e.v}${e.beside ? " (beside the stand)" : ""}.`;
    case "point": return `${who(e.by)} → ${who(e.to)}: is it ${e.values.map(valText).join(" or ")}?${e.mode !== "single" ? ` <i>(${e.mode})</i>` : ""}${e.flipOwn ? " <i>(their flipped wire)</i>" : ""}`;
    case "success": return `${who(e.to)}: yes — ${valText(e.v)}s cut.`;
    case "miss": return `${who(e.to)}: no, it's not.`;
    case "dial": return e.back ? `Dial moves back — ${e.left} left.` : `<b>Detonator ticks${e.k > 1 ? ` ×${e.k}` : ""} — ${e.left} mistake${e.left === 1 ? "" : "s"} left.</b>`;
    case "solo": return `${who(e.by)} solo-cut the ${valText(e.v)}s.`;
    case "reveal": return `${who(e.by)} revealed their red wires.`;
    case "validated": return `All four ${e.v}s are cut ✔`;
    case "unlock": return `${esc(S.equipmentInfo[e.id]?.name ?? "Equipment")} is ready.`;
    case "equip": return e.by != null ? `${who(e.by)} used ${esc(S.equipmentInfo[e.id]?.name ?? "")}.` : `${esc(S.equipmentInfo[e.id]?.name ?? "")} triggered.`;
    case "stabilized": return "The stabilizer held — no damage.";
    case "special": return `${who(e.by)}: ${specialName(e.kind)}!`;
    case "skip": return `${who(e.by)} passed${e.k ? ` (dial +${e.k})` : ""}.`;
    case "draw": return `Number card: <b>${e.v}</b>.`;
    case "designate": return `${who(e.by)} chose ${who(e.to)} to cut the ${e.v}s.`;
    case "snip": return e.v != null ? `${who(e.by)}: “Snip!”` : `${who(e.by)} takes the turn.`;
    case "noValue": return `${who(e.by)} has no ${e.v}! Dial +1.`;
    case "lack": return `${who(e.by)} has no ${e.v} and revealed a wire.`;
    case "decline": return `${who(e.by)} backed out.`;
    case "walkie": return `${who(e.by)} and ${who(e.to)} swapped wires.`;
    case "grapple": return `${who(e.by)} hooked a wire from ${who(e.from)}.`;
    case "nanoTake": return `${who(e.by)} took a wire from Nano (${e.left} left).`;
    case "nano": return `Nano moves to ${e.pos}.`;
    case "cVisible": return e.c ? `New constraint: <b>${e.c}</b> — ${esc(ci[e.c])}` : "No constraint now.";
    case "cOff": return `${who(e.by)} could not apply constraint ${e.c}: it is flipped down.`;
    case "pickC": return `${who(e.by)} took constraint <b>${e.c}</b>.`;
    case "swapC": return `${who(e.by)} swapped constraint ${e.from} for ${e.to}.`;
    case "shift": return e.dir ? `Constraints shift ${e.dir > 0 ? "clockwise" : "counter-clockwise"}.` : "Constraints stay put.";
    case "accuse": return `${who(e.by)} accused ${who(e.who)} of constraint ${e.letter}: ${e.right ? "<b>right!</b>" : "wrong."}`;
    case "challenge": return `<b>Challenge ${e.id} complete!</b>`;
    case "guessReveal": return `Hidden card: <b>${e.v}</b>${e.hit ? " — they cut it! Dial +1." : "."}`;
    case "give": return `${who(e.by)} gave a ${e.v} to ${who(e.to)}.`;
    case "draftPick": return `${who(e.by)} took a ${e.v} token.`;
    case "burn": return `End of round: a card is discarded (${e.left} left).`;
    case "spoke": return `${who(e.by)} said a number aloud! Dial +1.`;
    case "boom": return e.why === "abandoned" ? "<b>Mission abandoned.</b>" : `<b>💥 BOOM — ${({ red: "a red wire", dial: "the detonator", flip: "a flipped wire", rookie: "the rookie slipped", careless: "Captain Careless", special: "the special action failed", timer: "time ran out", nano: "Nano reached 12", stuck: "nobody could play", noble: "the deck ran out", callRed: "that was not red" })[e.why] ?? e.why}.</b>`;
    case "won": return "<b>Bomb defused! 🎉</b>";
    default: return "";
  }
}
const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 48;
function renderLog() {
  const fresh = !LOG.length;
  for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  if (LOG.length > 500) LOG.splice(0, LOG.length - 500);
  const el = $("#log"), stick = fresh || atBottom(el);
  el.innerHTML = LOG.map((e) => { const l = logLine(e); if (!l) return ""; const p = e.by != null && S.players[e.by]; return p && ["info", "point", "solo", "reveal", "equip", "special", "skip"].includes(e.t) ? `<li style="--c:${p.color}">${l}</li>` : `<li>${l}</li>`; }).join("");
  if (stick) el.scrollTop = el.scrollHeight;
}
function renderChat() {
  const el = $("#chatList"), chat = S.chat ?? [], stick = atBottom(el);
  el.innerHTML = chat.map((m) => { const p = S.players[m.p]; return `<li style="--c:${p?.color ?? "#999"}"><b>${m.p === S.you ? "You" : esc(p?.name ?? "?")}</b> ${esc(m.text)}</li>`; }).join("") || '<li class="none">No messages yet.</li>';
  if (stick) el.scrollTop = el.scrollHeight;
  if (tab === "chat") chatSeen = chat.at(-1)?.id ?? chatSeen;
  const unread = chat.filter((m) => m.id > chatSeen && m.p !== S.you).length;
  $("#chatBadge").hidden = !unread; $("#chatBadge").textContent = unread;
  $("#chatInput").placeholder = C().noSpeak && S.phase === "play" ? "No numbers! (dial +1)" : "General tactics only!";
}
let guideDone = false;
function renderGuide() {
  if (guideDone) return; guideDone = true;
  $("#guideGrid").innerHTML = Object.entries(S.equipmentInfo).map(([n, e]) => `<div class="gi"><span class="gico">${eqIcon(n)}<i>${e.need === 4 ? `${e.unlock}·${e.unlock}` : e.unlock}</i></span><div><b>${esc(e.name)}</b><span>${esc(e.text)}</span></div></div>`).join("")
    + Object.entries(S.constraintsInfo).map(([L, t]) => `<div class="gi"><span class="gico cons">${L}</span><div><b>Constraint ${L}</b><span>${esc(t)}</span></div></div>`).join("");
}
function setTab(next) {
  tab = next;
  for (const b of document.querySelectorAll(".tabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  $("#log").hidden = tab !== "log"; $("#chat").hidden = tab !== "chat";
  const el = tab === "log" ? $("#log") : $("#chatList"); el.scrollTop = el.scrollHeight;
  if (S) renderChat();
}
// Timer display + timeout report.
setInterval(() => {
  const el = $("#timer"), end = S?.m?.timerEnd; if (!el || !end) return;
  const ms = Math.max(0, end - Date.now()), mm = Math.floor(ms / 60000), ss = Math.floor(ms / 1000) % 60;
  el.textContent = `${mm}:${String(ss).padStart(2, "0")}`; el.classList.toggle("low", ms < 60000);
  if (!ms && S.phase === "play" && !S._sentTimeout) { S._sentTimeout = true; send({ type: "timeout" }); }
}, 500);

// ---------- modals ----------
function openModal(html, kind = "") { $("#modalCard").innerHTML = html; $("#modal").hidden = false; modalKind = kind; }
function closeModal() { $("#modal").hidden = true; modalKind = ""; }
// Pending choices open as a pop-out for the expert who must decide.
function syncModal() {
  const pd = pend();
  if (!(myPending() && pd.type === "pickC")) peekC = false;
  showPeekBar(myPending() && pd.type === "pickC" && peekC);
  if (myPending() && pd.type === "pickC" && peekC) { if (modalKind === "pending") closeModal(); return; }
  if (myPending() && pd.type !== "walkie" && pd.type !== "volunteer") { const html = pendingModal(pd); if (html) return openModal(html, "pending"); }
  if (S.phase === "pick" && !myPending()) return openModal(pickWaitHTML(), "pending");
  if (mySetup() && C().info === "negative") return openModal(`<h2>Negative impressions</h2><p>Choose a value you do NOT have${me().setupLeft > 1 ? ` (${me().setupLeft} to show)` : ""}.</p><div class="nums wide">${negOptions()}</div>`, "pending");
  if (modalKind === "pending") closeModal();
}
function negOptions() {
  const c = C(), have = new Set(myKnown().map(valOf)), shown = new Set(me().side.map((x) => x.v));
  const vals = Array.from({ length: c.blue[1] - c.blue[0] + 1 }, (_, k) => c.blue[0] + k); if (c.yel?.[1]) vals.push("Y");
  return vals.map((v) => `<button ${v === "Y" ? 'class="yb"' : ""} data-neg="${v}" ${have.has(v) || shown.has(String(v)) ? "disabled" : ""}>${v === "Y" ? "" : v}</button>`).join("");
}
function pickWaitHTML() {
  const pd = pend();
  if (C().constraints === "choose") return `<h2>Choosing constraints</h2><p>Starting with the captain, each expert picks one constraint card.</p><div class="ccards">${S.players.map((p, i) => `<div class="cpick"><b style="color:${p.color}">${esc(p.name)}</b>${p.constraint ? constraintCard(p.constraint) : i === pd?.by ? "<em>choosing…</em>" : "<em>waiting</em>"}</div>`).join("")}</div>`;
  return `<h2>Mission setup</h2><p>${who(pd?.by)} is choosing where the arrow starts.</p>`;
}
function pendingModal(pd) {
  const m = M();
  switch (pd.type) {
    case "chooseCut": {
      const pos = (id) => { for (const [si, st] of me().stands.entries()) for (const [i, t] of st.entries()) if (t.id === id) return `${me().stands.length > 1 ? `Stand ${si + 1}, ` : ""}wire ${i + 1} from the left`; return "That wire"; };
      return `<h2>Both wires match!</h2><p>${who(pd.actor)} pointed at two of your ${valText(pd.v)}s. You choose which one is cut.</p><div class="modal-foot">${pd.ids.map((id) => `<button class="btn primary" data-choosecut="${id}">${pos(id)}</button>`).join("")}</div>`;
    }
    case "pickC": return `<h2>Choose your constraint</h2><p>Starting with the captain, everyone picks one. You must follow it on every turn. Greyed cards are already taken (you can still pick them).</p><div class="ccards">${pd.options.map((L) => { const by = S.players.filter((p) => p.constraint === L).map((p) => esc(p.name)); return `<button class="cpickbtn ${by.length ? "taken" : ""}" data-pickc="${L}">${constraintCard(L, "big")}${by.length ? `<em class="takenby">Taken by ${by.join(", ")}</em>` : ""}</button>`; }).join("")}</div>
      <div class="modal-foot"><button class="btn" data-act="peekC">Look at my wires first</button></div>
      <p class="sub">Taken: ${S.players.filter((p) => p.constraint).map((p) => `${esc(p.name)} (${p.constraint})`).join(", ") || "none yet"}</p>`;
    case "pickEnd": return `<h2>Panic under the Palm Trees</h2><p>Put the arrow at either end of the line. Those values must be cut in order from the arrow.</p><div class="row big">${m.palm.line.map((v) => numCard(v)).join("")}</div><div class="modal-foot"><button class="btn primary" data-pickend="L">Arrow on the left ▶</button><button class="btn primary" data-pickend="R">◀ Arrow on the right</button></div>`;
    case "seqEnd": return `<h2>Move the arrow</h2><div class="row big">${m.palm.line.map((v) => numCard(v)).join("")}</div><div class="modal-foot"><button class="btn primary" data-seqend="L">Left end ▶</button><button class="btn primary" data-seqend="R">◀ Right end</button></div>`;
    case "designate": return `<h2>Number ${pd.v}</h2><p>Choose who must cut the ${pd.v}s${S.radar ? " — the General Radar shows who has one" : ""}.</p><div class="modal-foot">${S.players.map((p, i) => (!p.left ? "" : `<button class="btn" data-designate="${i}" style="border-left:6px solid ${p.color}">${esc(p.name)}${S.radar ? ` ${S.radar.has[i] ? "✔" : "✘"}` : ""}</button>`)).join("")}</div>`;
    case "guess": return `<h2>Hide a number card</h2><p>${who(pd.for)} plays next. If they cut the value you hide, the dial advances.</p><div class="row big">${me().hand.map((v) => `<button class="ncard big" data-guess="${v}">${v}</button>`).join("")}</div>`;
    case "give": return `<h2>Pass a number card</h2><p>Choose a face-up card, then a teammate.</p><div class="row big">${me().numbers.filter((x) => x.up).map((x) => `<button class="ncard big ${xtra.give === x.v ? "sel" : ""}" data-givecard="${x.v}">${x.v}</button>`).join("")}</div><div class="modal-foot">${S.players.map((p, i) => (i === S.you ? "" : `<button class="btn" data-giveto="${i}" ${xtra.give == null ? "disabled" : ""} style="border-left:6px solid ${p.color}">${esc(p.name)}</button>`)).join("")}</div>`;
    case "draft": return `<h2>Draft an info token</h2><p>It goes in front of a matching wire (or beside your stand).</p><div class="row big">${m.draft.tokens.map((v, i) => `<button class="ncard big" data-draft="${i}">${v}</button>`).join("")}</div>`;
    case "shift": return `<h2>New round</h2><p>Shift every constraint one seat around the table?</p><div class="modal-foot"><button class="btn" data-shift="0">Keep them</button><button class="btn primary" data-shift="1">Clockwise ↻</button><button class="btn primary" data-shift="-1">Counter-clockwise ↺</button></div>`;
  }
  return "";
}
function rulesHTML() {
  return `<h2>How to play</h2><div class="rules">
    <p><b>Goal.</b> Work together to cut every wire. The bomb explodes if anyone points at a red wire, or if the detonator dial reaches the skull.</p>
    <p><b>Setup.</b> Everyone can place their info token at the same time. Play starts when all required tokens are placed.</p>
    <p><b>On your turn</b> do one thing:</p><ul>
    <li><b>Dual cut</b> — pick a value in your hand, point at a teammate's wire and ask "is this a 7?" If yes, both wires are cut. If not, the dial ticks and they get an info token. If it was red, the bomb explodes.</li>
    <li><b>Solo cut</b> — if every remaining wire of a value is in your hand (the last 2, or all 4), cut them.</li>
    <li><b>Reveal reds</b> — if every wire you have left is red, reveal them.</li></ul>
    <p><b>Wire values.</b> Red wires sit at x.5 and yellow at x.1 — a 3.5 red sits between the 3s and 4s on a stand. All yellows count as one value, "yellow".</p>
    <p><b>Personal equipment</b> (your character) works once per mission. <b>Equipment cards</b> unlock once enough wires of their number are cut.</p>
    <p><b>Mission rules</b> are listed on the board. <b>No table talk</b> about the wires in your hand.</p></div>
    <div class="modal-foot"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
}

// ---------- input ----------
function onTile(el) {
  const id = el.dataset.id, pi = Number(el.dataset.p), f = findTile(id);
  if (!f) return;
  if (mySetup()) {
    if (pi !== S.you) return;
    if (C().info === "false2" || M().rhett === S.you) return openModal(`<h2>False token</h2><p>Pick a value this wire is NOT.</p><div class="nums wide">${Array.from({ length: 12 }, (_, k) => `<button data-fake="${k + 1}" data-tile="${id}" ${f.t.n === k + 1 ? "disabled" : ""}>${k + 1}</button>`).join("")}</div><div class="modal-foot"><button class="btn" data-act="closeModal">Cancel</button></div>`, "fake");
    send({ type: "info", tile: id }); return;
  }
  if (myPending() && pend().type === "walkie") { if (pi === S.you) send({ type: "walkieGive", tile: id }); return; }
  if (eqMode) return onEqTile(id, pi, f.t);
  if (!myTurn() || (f.t.cut)) return;
  const force = M().force;
  if (force && pi === S.you && !myKnown().some((t) => valOf(t) === force.v)) { send({ type: "lack", tile: id }); return; }
  if (sel.special) {
    sel.targets = sel.targets.includes(id) ? sel.targets.filter((x) => x !== id) : [...sel.targets, id].slice(-sel.special.n);
    if (sel.special.n === 1 && pi === S.you) sel.targets = [];
    sfx("click"); return render();
  }
  if (pi === S.you) {
    if (f.t.kind && isRedish(f.t)) return;
    if (f.t.flip) { sel.mine = id; sel.second = null; sel.value = null; render(); return openModal(`<h2>Your flipped wire</h2><p>You cannot see it. Which value do you think it is? If you are wrong, the bomb explodes.</p><div class="nums wide">${Array.from({ length: 12 }, (_, k) => `<button data-flipv="${k + 1}">${k + 1}</button>`).join("")}</div><div class="modal-foot"><button class="btn" data-act="closeModal">Cancel</button></div>`, "flip"); }
    if (sel.tool === "xray" && sel.mine && sel.mine !== id && valOf(findTile(sel.mine).t) !== valOf(f.t)) sel.second = sel.second === id ? null : id;
    else { sel.mine = sel.mine === id ? null : id; sel.second = null; sel.value = null; }
  } else if (sel.tool === "super") {
    sel.targets = S.players[pi].stands.flat().filter((t) => !t.cut && !t.x).map((t) => t.id);
  } else {
    const n = need();
    if (sel.targets.includes(id)) sel.targets = sel.targets.filter((x) => x !== id);
    else { if (sel.targets.length && findTile(sel.targets[0]).pi !== pi) sel.targets = []; sel.targets = [...sel.targets, id].slice(-n); }
  }
  sfx("click"); render();
}
function onEqTile(id, pi) {
  const n = eqMode.id;
  if (n === "4" || n === "SL") { send({ type: "equip", id: n, tile: id }); eqMode = null; return; }
  if (n === "GH") { send({ type: "equip", id: n, target: id }); eqMode = null; return; }
  if (n === "1" || n === "12") {
    eqMode.picks = eqMode.picks.includes(id) ? eqMode.picks.filter((x) => x !== id) : [...eqMode.picks, id].slice(-2);
    if (eqMode.picks.length === 2) { send({ type: "equip", id: n, a: eqMode.picks[0], b: eqMode.picks[1] }); eqMode = null; }
    return render();
  }
  if ((n === "2" || n === "walkie") && pi === S.you) { eqMode.picks = [id]; return render(); }
}
function onEquip(id) {
  const info = S.equipmentInfo[id];
  if (["3", "5", "10"].includes(id)) { const t = { 3: "triple", 5: "super", 10: "xray" }[id]; return onTool(t, "eq"); }
  if (["6", "7", "9"].includes(id)) return send({ type: "equip", id });
  if (id === "8") return openModal(`<h2>General radar</h2><p>Name a number. Everyone shows whether they still hold an uncut blue wire of it.</p><div class="nums wide">${Array.from({ length: 12 }, (_, k) => `<button data-radar="${k + 1}">${k + 1}</button>`).join("")}</div><div class="modal-foot"><button class="btn" data-act="closeModal">Cancel</button></div>`, "radar");
  if (id === "11") return openModal(`<h2>Coffee mug</h2><p>Skip your turn. Who plays next?</p><div class="modal-foot">${S.players.map((p, i) => (i === S.you || !p.left ? "" : `<button class="btn" data-coffee="${i}" style="border-left:6px solid ${p.color}">${esc(p.name)}</button>`)).join("")}<button class="btn" data-act="closeModal">Cancel</button></div>`, "coffee");
  if (id === "FP") return toast("Use the Fast Pass with the solo buttons.");
  if (info?.when === "instant") return;
  const keepSel = sel; resetSel(); eqMode = { id, picks: [] }; render();
}
function onTool(t, src) {
  if (!myTurn()) return;
  if (sel.tool === t && sel.src === src) { sel.tool = null; sel.src = null; } else { sel.tool = t; sel.src = src; }
  sel.targets = []; sel.second = null; sfx("click"); render();
}
document.addEventListener("click", (e) => {
  const tb = e.target.closest("[data-tab]"); if (tb) return setTab(tb.dataset.tab);
  const w = e.target.closest(".w[data-id]"); if (w) return onTile(w);
  const pkc = e.target.closest("[data-act='peekC'],[data-act='unpeekC']"); if (pkc) { peekC = pkc.dataset.act === "peekC"; syncModal(); return; }
  const ccut = e.target.closest("[data-choosecut]"); if (ccut) { send({ type: "chooseCut", id: ccut.dataset.choosecut }); closeModal(); return; }
  const eqs = e.target.closest("[data-equipset]"); if (eqs && !eqs.disabled) { send({ type: "opts", equip: eqs.dataset.equipset }); return; }
  const mc = e.target.closest("[data-mission]");
  if (mc && !mc.disabled) { send({ type: S.isHost ? "mission" : "wish", n: Number(mc.dataset.mission) }); return; }
  const eq = e.target.closest("[data-eq]"); if (eq && !eq.disabled) return onEquip(eq.dataset.eq);
  const tool = e.target.closest("[data-tool]"); if (tool && !tool.disabled) return onTool(tool.dataset.tool, tool.dataset.src);
  const cu = e.target.closest("[data-charuse]"); if (cu && !cu.disabled) {
    if (cu.dataset.charuse === "radar") return openModal(`<h2>General radar</h2><div class="nums wide">${Array.from({ length: 12 }, (_, k) => `<button data-charradar="${k + 1}">${k + 1}</button>`).join("")}</div><div class="modal-foot"><button class="btn" data-act="closeModal">Cancel</button></div>`, "radar");
    resetSel(); eqMode = { id: "walkie", picks: [] }; return render();
  }
  const v = e.target.closest("[data-val]"); if (v && !v.disabled) { const val = v.dataset.val === "Y" ? "Y" : Number(v.dataset.val); const t = myKnown().find((x) => valOf(x) === val); if (t) { sel.mine = t.id; sel.second = null; sel.value = null; sfx("click"); render(); } return; }
  const pk = e.target.closest("[data-pick]"); if (pk) { xtra.pick = Number(pk.dataset.pick); return render(); }
  const ck = e.target.closest("[data-calc]"); if (ck) { const x = Number(ck.dataset.calc); const cur = xtra.calc ?? []; xtra.calc = cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x].slice(-2); return render(); }
  const nn = e.target.closest("[data-nano]"); if (nn) { xtra.nanoTo = Number(nn.dataset.nano); return render(); }
  const ox = e.target.closest("[data-oxyto]"); if (ox) { xtra.oxyTo = Number(ox.dataset.oxyto); return render(); }
  const sp = e.target.closest("[data-special]"); if (sp) { resetSel(); sel.special = { kind: sp.dataset.special, n: Number(sp.dataset.n) }; return render(); }
  const wt = e.target.closest("[data-walkieto]"); if (wt && eqMode) { const id = eqMode.id; if (id === "walkie") send({ type: "char", use: "walkie", mine: eqMode.picks[0], to: Number(wt.dataset.walkieto) }); else send({ type: "equip", id: "2", mine: eqMode.picks[0], to: Number(wt.dataset.walkieto) }); resetSel(); return; }
  const fk = e.target.closest("[data-fake]"); if (fk) { send({ type: "info", tile: fk.dataset.tile, value: Number(fk.dataset.fake) }); closeModal(); return; }
  const ng = e.target.closest("[data-neg]"); if (ng && !ng.disabled) { send({ type: "info", value: ng.dataset.neg }); return; }
  const fv = e.target.closest("[data-flipv]"); if (fv) { sel.value = Number(fv.dataset.flipv); closeModal(); return render(); }
  const rd = e.target.closest("[data-radar]"); if (rd) { send({ type: "equip", id: "8", value: Number(rd.dataset.radar) }); closeModal(); return; }
  const crd = e.target.closest("[data-charradar]"); if (crd) { send({ type: "char", use: "radar", value: Number(crd.dataset.charradar) }); closeModal(); return; }
  const cf = e.target.closest("[data-coffee]"); if (cf) { send({ type: "equip", id: "11", next: Number(cf.dataset.coffee) }); closeModal(); return; }
  const pc = e.target.closest("[data-pickc]"); if (pc) { send({ type: "pickC", letter: pc.dataset.pickc }); return; }
  const pe = e.target.closest("[data-pickend]"); if (pe) { send({ type: "pickEnd", end: pe.dataset.pickend }); return; }
  const se = e.target.closest("[data-seqend]"); if (se) { send({ type: "seqEnd", end: se.dataset.seqend }); return; }
  const dg = e.target.closest("[data-designate]"); if (dg) { send({ type: "designate", to: Number(dg.dataset.designate) }); closeModal(); return; }
  const gs = e.target.closest("[data-guess]"); if (gs) { send({ type: "guess", card: Number(gs.dataset.guess) }); return; }
  const gc = e.target.closest("[data-givecard]"); if (gc) { xtra.give = Number(gc.dataset.givecard); openModal(pendingModal(pend()), "pending"); return; }
  const gt = e.target.closest("[data-giveto]"); if (gt && !gt.disabled) { send({ type: "give", card: xtra.give, to: Number(gt.dataset.giveto) }); xtra.give = null; return; }
  const dr = e.target.closest("[data-draft]"); if (dr) { send({ type: "draftPick", i: Number(dr.dataset.draft) }); return; }
  const sh = e.target.closest("[data-shift]"); if (sh) { send({ type: "shift", dir: Number(sh.dataset.shift) }); return; }
  const ac = e.target.closest("[data-accuse]"); if (ac) { const [w2, L] = ac.dataset.accuse.split(":"); send({ type: "accuse", who: Number(w2), letter: L }); closeModal(); return; }
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "cut") {
    const t = findTile(sel.mine).t;
    const msg = { type: "dual", mine: sel.mine, targets: sel.targets, ...turnPayload() };
    if (t.flip) msg.value = sel.value;
    if (sel.tool) { msg.tool = sel.tool; msg.src = sel.src; }
    if (sel.tool === "super") msg.player = findTile(sel.targets[0]).pi;
    if (sel.tool === "xray") msg.second = sel.second;
    send(msg); resetSel();
  } else if (a === "solo") { send({ type: "solo", value: b.dataset.v, ...turnPayload() }); resetSel(); }
  else if (a === "fastpass") { send({ type: "solo", value: b.dataset.v, fastpass: true, ...turnPayload() }); resetSel(); }
  else if (a === "doSpecial") { send({ type: "special", kind: sel.special.kind, targets: sel.targets }); resetSel(); }
  else if (a === "cancelSpecial" || a === "cancelEq") { resetSel(); render(); }
  else if (a === "toggleOp") { xtra.op = xtra.op === "-" ? "+" : "-"; render(); }
  else if (a === "toggleFace") { xtra.face = !xtra.face; render(); }
  else if (a === "openDesignate") openModal(pendingModal({ type: "designate", v: pend().v }), "pending");
  else if (a === "openAccuse") openModal(`<h2>Accuse the weakest link</h2><p>Who is it, and what is their constraint? Wrong guesses advance the dial.</p>${S.players.map((p, i) => (i === S.you ? "" : `<div class="accrow"><b style="color:${p.color}">${esc(p.name)}</b>${["A", "B", "C", "D", "E"].map((L) => `<button class="chip" data-accuse="${i}:${L}" title="${esc(S.constraintsInfo[L])}">${L}</button>`).join("")}</div>`)).join("")}<div class="modal-foot"><button class="btn" data-act="closeModal">Cancel</button></div>`, "accuse");
  else if (a === "closeModal") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "abandon") { if (confirm("Abandon this mission? It counts as a failure.")) send({ type: "abandon" }); }
  else send({ type: a });
});
function turnPayload() {
  const c = C(), o = {};
  if (c.pickNumber) o.pick = xtra.pick;
  if (c.calc) { o.calc = xtra.calc; o.op = xtra.op ?? "+"; }
  if (c.nano === "line") { o.nanoTo = xtra.nanoTo; o.face = xtra.face ? "turn" : "keep"; }
  if (c.oxygen === "give") o.oxyTo = xtra.oxyTo;
  return o;
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#modal").hidden && modalKind !== "pending") closeModal(); else { resetSel(); render(); } } });
document.addEventListener("wheel", (e) => {
  const el = e.target.closest?.("[data-scroll]");
  if (!el || el.scrollWidth <= el.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const max = el.scrollWidth - el.clientWidth;
  if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
  e.preventDefault(); el.style.scrollBehavior = "auto"; el.scrollLeft += e.deltaY; el.style.scrollBehavior = "";
}, { passive: false });
// ---------- v4 helpers ----------
function renderOpts() {
  let el = $("#lobbyOpts"); if (!el) { el = document.createElement("div"); el.id = "lobbyOpts"; el.className = "lobby-opts"; document.querySelector(".lobby-grid").after(el); }
  const o = S.opts, h = S.isHost, dis = h ? "" : "disabled";
  el.innerHTML = `<div class="opt"><small>Starting abilities</small><label class="sw"><input type="checkbox" data-opt="randomChar" ${o.randomChar ? "checked" : ""} ${dis}> Give every expert a random ability when the mission starts</label>
      <div class="pool ${o.randomChar ? "" : "muted"}">${Object.entries(S.characters).map(([k, ch]) => `<label class="pchip ${o.charPool.includes(k) ? "on" : ""}" data-chartip="${k}"><input type="checkbox" data-pool="${k}" ${o.charPool.includes(k) ? "checked" : ""} ${h && o.randomChar ? "" : "disabled"}>${esc(ch.name)}</label>`).join("")}</div>
      <p class="sub">${o.randomChar ? "Abilities are drawn from the checked pool (missions that remove an ability still do)." : "Off: the captain and everyone else get the mission's usual abilities."}</p></div>
    <div class="opt"><small>Equipment</small><div class="seg"><button type="button" data-equipset="all" class="${o.equip === "all" ? "on" : ""}" ${dis}>All equipment</button><button type="button" data-equipset="starter" class="${o.equip === "starter" ? "on" : ""}" ${dis}>Starter equipment</button></div>
      <p class="sub">${o.equip === "starter" ? "Only the original cards 1–12, each unlocked by cutting one pair." : "Adds the yellow-wire and double-wire expansion cards (from mission 9 on)."}</p></div>`;
}
document.addEventListener("change", (e) => {
  const t = e.target; if (!S) return;
  if (t.dataset?.opt === "randomChar") send({ type: "opts", randomChar: t.checked });
  if (t.dataset?.pool) { const pool = [...document.querySelectorAll("[data-pool]")].filter((x) => x.checked).map((x) => x.dataset.pool); if (!pool.length) { t.checked = true; toast("Keep at least one ability in the pool.", "bad"); return; } send({ type: "opts", charPool: pool }); }
});
function nanoHTML() {
  const c = C(), m = M(); if (!c.nano || !["play", "setup", "won", "lost"].includes(S.phase)) return "";
  let cards = [], pos = 0, dir = 1, title = "", how = "", extra = "";
  if (c.nano === "robot" && m.nano) {
    cards = Array.from({ length: 12 }, (_, k) => ({ v: k + 1 })); pos = m.nano.pos - 1; dir = m.nano.dir;
    title = `Nano the Robot · carrying ${m.nano.count} face-down wire${m.nano.count === 1 ? "" : "s"}`;
    how = `Nano faces ${dir > 0 ? "→ right (counting up)" : "← left (counting down)"}. After every turn it rolls one card that way and turns around at 1 and 12. Cut the ${m.nano.pos}s while Nano stands there to take one of its wires.`;
  } else if (c.nano === "dial" && m.nano) {
    cards = Array.from({ length: 13 }, (_, k) => ({ v: k, skull: k === 12 })); pos = m.nano.pos; dir = 1;
    title = "Nano is the timer";
    how = "Success: Nano +1 · success on the number Nano stands on: Nano −1 · failure: Nano +2. If Nano reaches the skull, the bomb explodes.";
  } else if (c.nano === "line" && m.line) {
    const to = xtra.nanoTo ?? m.idx; pos = to; dir = m.dir;
    cards = m.line.map((v, i) => ({ v, down: m.lineDown.includes(v), can: myTurn() && (i - m.idx) * m.dir >= 0 && !m.lineDown.includes(v) }));
    title = "Nano to the Rescue";
    how = `Nano faces ${m.dir > 0 ? "→ right" : "← left"}. On your turn move it forward that way (or leave it) onto a card you can cut, cut that value, then decide whether Nano turns around for the next expert.`;
    if (myTurn()) extra = `<div class="nanobtns"><span>Nano on <b>${m.line[to]}</b>: click a card ahead to move it</span><button type="button" class="chip ${xtra.face ? "on" : ""}" data-act="toggleFace">${xtra.face ? "↺ Turn Nano around after my cut" : "Keep Nano facing the same way"}</button>${to !== m.idx ? `<button type="button" class="chip" data-nano="${m.idx}">Undo move</button>` : ""}</div>`;
  } else return "";
  const W = 100 / cards.length, left = ((pos + 0.5) * W).toFixed(3) + "%";
  return `<div class="nano"><div class="nano-h"><b>${title}</b><span>${how}</span></div>
    <div class="nano-row" style="--n:${cards.length}">${cards.map((x, i) => `<span class="ncard2 ${x.down ? "down" : ""} ${x.skull ? "skull" : ""} ${i === pos ? "here" : ""} ${x.can ? "can" : ""}" ${x.can ? `data-nano="${i}" role="button" tabindex="0"` : ""}>${x.skull ? "☠" : x.v}</span>`).join("")}
    <div class="bot ${dir < 0 ? "left" : ""}" style="left:${left}">${ROBOT}<i class="facing">${dir < 0 ? "◀" : "▶"}</i></div></div>${extra}</div>`;
}
function animateBot() {
  const b = document.querySelector(".nano .bot"); if (!b) { lastBot = null; lastBotDir = null; return; }
  const to = b.style.left, dir = b.classList.contains("left"), svg = b.querySelector("svg");
  if (lastBot != null && lastBot !== to) { b.style.transition = "none"; b.style.left = lastBot; void b.offsetWidth; b.style.transition = ""; b.style.left = to; }
  if (lastBotDir != null && lastBotDir !== dir) { svg.style.transition = "none"; svg.style.transform = lastBotDir ? "scaleX(-1)" : "scaleX(1)"; void svg.offsetWidth; svg.style.transition = ""; svg.style.transform = ""; }
  lastBot = to; lastBotDir = dir;
}
function cline(p) {
  const shared = ["captain", "rotate", "paired"].includes(C().constraints) ? M().visible : null, L = p.constraint && p.constraint !== "?" ? p.constraint : shared;
  if (!L || !S.constraintsInfo[L]) return "";
  return `<div class="cline ${p.cOff ? "off" : ""}"><b>${L}</b><span>${esc(S.constraintsInfo[L])}</span>${p.cOff ? "<em>switched off</em>" : shared && !p.constraint ? "<em>everyone</em>" : ""}</div>`;
}
function showPeekBar(on) {
  let el = $("#peekbar");
  if (!on) { el?.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "peekbar"; document.body.append(el); }
  el.innerHTML = `<span>Looking at your wires</span><button class="btn primary" type="button" data-act="unpeekC">Back to choosing a constraint</button>`;
}
function flashBig(title, text) {
  document.querySelectorAll(".flashbig").forEach((x) => x.remove());
  const f = document.createElement("div"); f.className = "flashbig"; f.innerHTML = `<b>${title}</b><span>${text}</span>`;
  document.body.append(f); sfx("arm"); setTimeout(() => f.remove(), 3900);
}
function positionTip(tip, x, below, above) {
  tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, x)) + "px";
  tip.style.top = Math.max(8, below + tip.offsetHeight > innerHeight - 8 ? above - tip.offsetHeight : below) + "px";
}
function showTip(e) {
  const tip = $("#eqtip");
  const el = e.target.closest?.("[data-eqtip],[data-chartip],[data-constraint]");
  if (!el || !S) { tip.hidden = true; return; }
  if (el.dataset.constraint) {
    const letter = el.dataset.constraint;
    tip.innerHTML = `<b>Constraint ${esc(letter)}</b><p>${esc(S.constraintsInfo[letter])}</p>`;
  } else if (el.dataset.eqtip) {
    const info = S.equipmentInfo[el.dataset.eqtip]; if (!info) { tip.hidden = true; return; }
    const unlock = info.unlock === "Y" ? `Unlocks after ${info.need} yellow wires are cut` : info.need === 4 ? `Unlocks when all four ${info.unlock}s are cut` : `Unlocks when two ${info.unlock}s are cut`;
    const when = { any: "Use at any time", turn: "Use on your turn", start: "Use at the start of your turn", instant: "Takes effect as soon as it unlocks" }[info.when] ?? "";
    tip.innerHTML = `<b>${esc(info.name)}</b><small>${unlock} · ${when}</small><p>${esc(info.text)}</p>`;
  } else {
    const ch = S.characters[el.dataset.chartip]; if (!ch) { tip.hidden = true; return; }
    tip.innerHTML = `<b>${esc(ch.name)}</b><small>Personal ability · once per mission</small><p>${esc(ch.text)}</p>`;
  }
  tip.hidden = false;
  const rect = el.getBoundingClientRect();
  if (e.type === "focusin") positionTip(tip, rect.left, rect.bottom + 8, rect.top - 8);
  else positionTip(tip, e.clientX + 16, e.clientY + 18, e.clientY - 8);
}
document.addEventListener("mouseover", showTip);
document.addEventListener("focusin", showTip);
document.addEventListener("focusout", () => { $("#eqtip").hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#eqtip").hidden = true; });
for (const [id, read, set] of [["soundVolume", effectsVolume, setEffectsVolume], ["musicVolume", musicVolume, setMusicVolume]]) {
  const slider = $("#" + id);
  slider.value = String(read());
  slider.setAttribute("aria-valuetext", slider.value + "%");
  slider.addEventListener("input", () => {
    set(slider.valueAsNumber);
    slider.setAttribute("aria-valuetext", slider.value + "%");
  });
}
$("#rulesBtn").onclick = () => openModal(rulesHTML(), "rules");
$("#startBtn").onclick = () => send({ type: "start" });
$("#copyBtn").onclick = async () => { try { await navigator.clipboard.writeText($("#shareLink").value); $("#copyBtn").textContent = "Copied!"; } catch { $("#shareLink").select(); } setTimeout(() => { $("#copyBtn").textContent = "Copy invite"; }, 1500); };
$("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const t = $("#chatInput").value.trim(); if (!t) return; send({ type: "chat", text: t }); $("#chatInput").value = ""; });
boot();
