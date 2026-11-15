// Bomb Busters — table client.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let S = null, ws = null, seat = null, lastSeq = 0, first = true, retry = 0, retryT = 0, lastMsg = Date.now();
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, nudgeAt = 0, pickMission = null, resultShown = "";
let sel = { mine: null, targets: [], tool: null, second: null }, eqMode = null; // eqMode: { n, picks: [] }
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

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
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Tabs in the same browser share one seat; use a private window or another browser for a second player.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (!seat || ws?.readyState !== 1) return; ws.send("ping"); setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000); }, 15000);
function resync() { if (!seat || document.hidden) return; if (!ws || ws.readyState > 1) connect(); else if (ws.readyState === 1) ws.send(JSON.stringify({ type: "sync" })); }
document.addEventListener("visibilitychange", resync); window.addEventListener("online", resync); window.addEventListener("pageshow", resync);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };

async function boot() {
  syncAudioBtns();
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
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const who = (i) => `<b style="color:${S.players[i]?.color}">${pname(i)}</b>`;
const mission = () => S.missions.find((m) => m.n === S.mission);
const valOf = (t) => (t.kind === "blue" ? t.n : t.kind === "yellow" ? "Y" : t.kind === "red" ? "R" : null);
const valText = (v) => (v === "Y" ? "yellow" : v === "R" ? "red" : String(v));
const myTiles = () => (S.you >= 0 ? me().stands.flat() : []);
const myLive = () => myTiles().filter((t) => !t.cut);
const allTiles = () => S.players.flatMap((p) => p.stands.flat());
const findTile = (id) => { for (let pi = 0; pi < S.players.length; pi++) for (const st of S.players[pi].stands) { const t = st.find((x) => x.id === id); if (t) return { pi, t }; } return null; };
const myTurn = () => S.phase === "play" && S.turn === S.you;
const mySetup = () => S.phase === "setup" && S.setupTurn === S.you;
const need = () => (sel.tool === "double" ? 2 : sel.tool === 3 ? 3 : sel.tool === 5 ? -1 : 1);
function totalOf(v) { const m = mission(); if (v === "Y") return m.yellow.play; if (v === "R") return m.red.play; return v >= m.blue[0] && v <= m.blue[1] ? 4 : 0; }
const cutOf = (v) => allTiles().filter((t) => t.cut && valOf(t) === v).length;
function soloValues() {
  const counts = {};
  for (const t of myLive()) { const v = valOf(t); if (v !== "R") counts[v] = (counts[v] ?? 0) + 1; }
  return Object.entries(counts).map(([k, c]) => [k === "Y" ? "Y" : Number(k), c]).filter(([v, c]) => c === totalOf(v) - cutOf(v) && (v === "Y" || c === 2 || c === 4)).map(([v]) => v);
}
const canReveal = () => myLive().length > 0 && myLive().every((t) => t.kind === "red");
function resetSel() { sel = { mine: null, targets: [], tool: null, second: null }; eqMode = null; }

// ---------- state & events ----------
function onState(next) {
  const prev = S;
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; lastSeq = 0; }
  if (!myTurn()) resetSel();
  if (sel.mine && !myLive().some((t) => t.id === sel.mine)) sel.mine = null;
  sel.targets = sel.targets.filter((id) => { const f = findTile(id); return f && !f.t.cut; });
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) { nudgeAt = Date.now(); if (S.nudge.to === S.you) { sfx("bell"); toast(`${who(S.nudge.from)} nudged you — it's your move.`); shake($("#game")); } }
  lastNudge = nid;
  const cid = S.chat?.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  setTension(S.phase === "play" ? Math.max(0, S.maxMistakes - (S.maxMistakes - S.mistakes)) + (S.maxMistakes - S.mistakes <= 1 ? 2 : 0) : 0);
  render();
  const evs = S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  if (!first) animate(evs, prev);
  first = false;
}
function animate(evs, prev) {
  let delay = 0;
  for (const e of evs) {
    const at = delay;
    switch (e.t) {
      case "point": setTimeout(() => { sfx("point"); e.ids.forEach((id) => tileEl(id)?.classList.add("pointed")); if (e.by !== S.you) toast(`${who(e.by)} points at ${who(e.to)}'s wire${e.ids.length > 1 ? "s" : ""}: “Is it ${e.values.map(valText).join(" or ")}?”`); }, at); delay += 650; break;
      case "cut": setTimeout(() => { tileEl(e.id)?.classList.add("just"); sfx("snip"); }, at); delay += 160; break;
      case "success": setTimeout(() => sfx("success"), at); break;
      case "miss": setTimeout(() => { sfx("miss"); tileEl(e.id)?.querySelector(".tag")?.classList.add("new"); }, at); delay += 200; break;
      case "dial": setTimeout(() => { const g = $("#gauge"); if (!g) return; g.classList.remove("ticked", "rewound"); void g.offsetWidth; g.classList.add("ticked"); if (e.back) { g.classList.add("rewound"); sfx("rewind"); } else sfx("tick"); }, at); delay += 300; break;
      case "boom": setTimeout(() => { if (e.why === "abandoned") return; sfx("boom"); const fx = document.createElement("div"); fx.className = "boom"; fx.innerHTML = "<b>BOOM!</b>"; document.body.append(fx); setTimeout(() => fx.remove(), 2700); shake($("#game")); }, at); delay += 2400; break;
      case "won": setTimeout(() => { sfx("win"); confetti(); }, at); delay += 1600; break;
      case "unlock": setTimeout(() => { sfx("unlock"); document.querySelector(`.eq[data-eq="${e.n}"]`)?.classList.add("unlocked"); toast(`Equipment ${e.n}, ${esc(S.equipmentInfo[e.n].name)}, is ready.`, "good"); }, at); break;
      case "validated": setTimeout(() => document.querySelector(`.n[data-n="${e.v}"]`)?.classList.add("pop"), at); break;
      case "equip": if (e.by !== S.you) setTimeout(() => toast(`${who(e.by)} used ${esc(S.equipmentInfo[e.n].name)}.`), at); if (e.radar) setTimeout(() => toast(`General radar · ${valText(e.radar.v)}: ` + e.radar.has.map((h, i) => `${pname(i)} ${h ? "✔" : "✘"}`).join(" · ")), at + 100); break;
      case "mission": setTimeout(() => { sfx("unlock"); resultShown = ""; closeModal(); }, at); break;
    }
  }
  const was = prev && prev.phase === "play" && prev.turn === prev.you, wasSetup = prev && prev.phase === "setup" && prev.setupTurn === prev.you;
  if ((myTurn() && !was) || (mySetup() && !wasSetup)) sfx("turn", delay + 150);
  if ((S.phase === "won" || S.phase === "lost") && resultShown !== S.seq + S.phase) setTimeout(() => { resultShown = S.seq + S.phase; openModal(resultHTML()); }, delay + 400);
}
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
  renderBoard(); renderMates(); renderHand(); renderNow(); renderActions(); renderLog(); renderChat(); renderGuide();
}
function missionCards(sel, clickable) {
  return S.missions.map((m) => {
    const rec = S.record[m.n];
    return `<button class="mcard ${m.n === sel ? "sel" : ""}" data-mission="${m.n}" ${clickable ? "" : "disabled"}><i>${m.n}</i><b>${esc(m.name)}</b><small>${m.level}</small><p>${esc(m.brief)}</p>
      <span class="reqs-mini"><span><i class="rw blue"></i>${(m.blue[1] - m.blue[0] + 1) * 4}</span>${m.red.of ? `<span><i class="rw red"></i>${m.red.play === m.red.of ? m.red.play : `${m.red.play}/${m.red.of}`}</span>` : ""}${m.yellow.of ? `<span><i class="rw yel"></i>${m.yellow.play === m.yellow.of ? m.yellow.play : `${m.yellow.play}/${m.yellow.of}`}</span>` : ""}${m.equipment ? "<span>+ equipment</span>" : ""}</span>
      ${rec ? `<span class="rec">${rec.won ? `<span class="w">${rec.won}✔</span> ` : ""}${rec.lost ? `<span class="l">${rec.lost}✘</span>` : ""}</span>` : ""}</button>`;
  }).join("");
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--c:${p.color}" class="${p.online ? "" : "off"}">${avatarHTML(p)}${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? '<span class="tag">Host</span>' : ""}</li>`).join("")
    + Array.from({ length: 5 - S.players.length }, () => '<li class="empty">Open seat</li>').join("");
  $("#missions").innerHTML = missionCards(S.mission, S.isHost);
  $("#startBtn").hidden = !S.isHost; $("#startBtn").disabled = S.players.length < 2;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 2 ? "Bomb Busters needs 2 to 5 experts. Share the invite." : `Mission ${S.mission} selected. Start when everyone is here.`) : "Waiting for the host to start a mission…";
}
function renderBoard() {
  const m = mission(), left = S.maxMistakes - S.mistakes;
  const red = m.red.of ? `<span class="req"><i class="rw red"></i><b>${m.red.play === m.red.of ? m.red.play : `${m.red.play} of ${m.red.of}`}</b> red <em>${m.red.play === m.red.of ? "values marked below" : "marked values may be set aside"}</em></span>` : "";
  const yel = m.yellow.of ? `<span class="req"><i class="rw yel"></i><b>${m.yellow.play === m.yellow.of ? m.yellow.play : `${m.yellow.play} of ${m.yellow.of}`}</b> yellow <em>all count as "yellow"</em></span>` : "";
  const blueN = (m.blue[1] - m.blue[0] + 1) * 4;
  const track = Array.from({ length: 12 }, (_, k) => {
    const n = k + 1, inPlay = n >= m.blue[0] && n <= m.blue[1], cuts = allTiles().filter((t) => t.cut && t.kind === "blue" && t.n === n).length;
    const mk = S.markers.filter((x) => Math.floor(x.v) === n).map((x) => `<i class="mk ${x.sure ? "" : "maybe"}" title="${x.sure ? "A" : "Maybe a"} ${x.kind} wire sits between ${n} and ${n + 1}"><i class="${x.kind === "red" ? "rd" : "yd"}"></i></i>`).join("");
    return `<span class="n ${inPlay ? "" : "off"} ${S.validated.includes(n) ? "done" : ""}" data-n="${n}">${n}${mk}${inPlay ? `<span class="cnt">${cuts}/4</span>` : ""}</span>`;
  }).join("");
  const equip = S.equipment.length ? S.equipment.map((e) => {
    const info = S.equipmentInfo[e.n], can = myTurn() && e.state === "ready", on = sel.tool === e.n || eqMode?.n === e.n;
    return `<button class="eq ${e.state} ${can ? "can" : ""} ${on ? "on" : ""}" data-eq="${e.n}" ${can ? "" : "disabled"} title="${esc(info.text)}"><i>${e.n}</i>${eqIcon(e.n)}<b>${esc(info.name)}</b><small>${e.state === "used" ? "used" : e.state === "ready" ? (can ? "tap to use" : "ready") : `after two ${e.n}s are cut`}</small></button>`;
  }).join("") : '<p class="none">No equipment on this mission.</p>';
  $("#board").innerHTML = `
    <div class="mission"><small>Mission ${m.n} · ${esc(m.level)}</small><div class="mname">${esc(m.name)}</div>
      <div class="reqs"><span class="req"><i class="rw blue"></i><b>${blueN}</b> blue <em>${m.blue[0]}–${m.blue[1]}, four of each</em></span>${red}${yel}
      <span class="req total"><b>${allTiles().length}</b> wires dealt · <b>${S.maxMistakes}</b> mistakes allowed</span></div></div>
    <div class="gauge ${left <= 1 && S.phase === "play" ? "danger" : ""}" id="gauge" role="img" aria-label="Detonator: ${left} mistakes left">${dialSVG(Math.max(0, left), S.maxMistakes)}
      <div class="g-read"><b>${Math.max(0, left)}</b> <span>mistake${left === 1 ? "" : "s"} left</span></div></div>
    <div class="track-wrap"><small>Wire tracker</small><div class="track">${track}</div></div>
    <div class="equip-wrap"><small>Equipment</small><div class="equip">${equip}</div></div>`;
}
function tileHTML(t, pi, mine) {
  const v = valOf(t), lab = S.labels.find((l) => l.a === t.id);
  const lbl = lab ? `<span class="lbl" title="${lab.eq ? "Same value as the next wire" : "Different value from the next wire"}">${lab.eq ? "=" : "≠"}</span>` : "";
  const tag = t.info && !t.cut ? `<em class="tag">${t.info === "Y" ? '<i class="ydot"></i>' : t.info === "R" ? '<i class="rdot"></i>' : esc(t.info)}</em>` : "";
  const shown = t.cut || (mine && t.kind);
  const cls = ["w", shown ? "open" : "back", t.cut ? "cut" : "", t.kind === "yellow" ? "yel" : t.kind === "red" ? "red" : "",
    sel.mine === t.id || sel.second === t.id || eqMode?.picks.includes(t.id) ? "sel" : "", sel.targets.includes(t.id) ? "target" : "", clickable(t, pi) ? "can" : ""].join(" ");
  const face = shown ? (t.kind === "blue" ? `<b>${t.n}</b>` : "<i class='core'></i>") : "";
  return `<button class="${cls}" data-id="${t.id}" data-p="${pi}" ${clickable(t, pi) ? "" : 'tabindex="-1"'} aria-label="${shown ? valText(v) : "hidden"} wire${t.cut ? ", cut" : ""}${t.info ? `, info ${valText(t.info === "Y" ? "Y" : t.info === "R" ? "R" : t.info)}` : ""}">${face}${tag}${lbl}</button>`;
}
function clickable(t, pi) {
  if (t.cut) return false;
  if (mySetup()) return pi === S.you && t.kind === "blue" && !t.info;
  if (!myTurn()) return false;
  if (eqMode) {
    if (eqMode.n === 1 || eqMode.n === 12 || eqMode.n === 4) return pi === S.you && (eqMode.n !== 4 || t.kind === "blue");
    if (eqMode.n === 2) return eqMode.picks.length ? pi !== S.you : pi === S.you;
    return false;
  }
  if (pi === S.you) return t.kind !== "red";
  return true;
}
const standsHTML = (p, pi, mine) => `<div class="stands" data-scroll>${p.stands.map((st) => `<div class="stand">${st.map((t) => tileHTML(t, pi, mine)).join("")}</div>`).join("")}</div>`;
function charBadge(p) { const ch = CHARACTERS.double; return `<span class="charbadge ${p.charUsed ? "used" : ""}" title="${ch.name}${p.charUsed ? " (used)" : " (ready)"}">${ch.art}<em>${p.charUsed ? "used" : ch.mark}</em></span>`; }
function renderMates() {
  const n = S.players.length, order = Array.from({ length: n - 1 }, (_, k) => (S.you + 1 + k) % n).filter((i) => i >= 0);
  const scroll = keepScroll("#mates");
  $("#mates").innerHTML = order.map((i) => {
    const p = S.players[i], turn = (S.phase === "play" && S.turn === i) || (S.phase === "setup" && S.setupTurn === i);
    const radar = S.radar ? `<span class="radar ${S.radar.has[i] ? "yes" : "no"}" title="General radar: ${valText(S.radar.v)}">${valText(S.radar.v)} ${S.radar.has[i] ? "✔" : "✘"}</span>` : "";
    return `<div class="mate ${turn ? "turn" : ""} ${p.online ? "" : "off"} ${p.left ? "" : "empty"}" style="--c:${p.color}">${avatarHTML(p)}
      <div class="mh"><b>${esc(p.name)}</b><small>${p.left} wire${p.left === 1 ? "" : "s"} left${radar}</small>${i === S.captain ? '<span class="flag">Captain</span>' : ""}</div>
      ${standsHTML(p, i, false)}${charBadge(p)}</div>`;
  }).join("");
  scroll();
}
function renderHand() {
  if (S.you < 0) { $("#handrow").innerHTML = ""; return; }
  const p = me(), ch = CHARACTERS.double, scroll = keepScroll("#handrow");
  const useOn = sel.tool === "double", canUse = myTurn() && !p.charUsed && !eqMode;
  $("#handrow").innerHTML = `<section class="hand"><div class="hand-h">${avatarHTML(p)}<b>Your stand${p.stands.length > 1 ? "s" : ""}</b><span>${S.captain === S.you ? "Captain · " : ""}only you can see these${p.stands.length > 1 ? " · your two stands form one hand" : ""}</span></div>
    <div class="mine">${standsHTML(p, S.you, true)}</div></section>
    <aside class="charcard ${p.charUsed ? "used" : ""}" aria-label="Your character: ${ch.name}"><small>Your ability</small><div class="char-art">${ch.art}<span class="x2">${ch.mark}</span></div><b>${ch.name}</b><p>${ch.text}</p>
      <button class="use ${useOn ? "on" : ""}" type="button" data-act="toolDouble" ${canUse ? "" : "disabled"}>${p.charUsed ? "Used this mission" : useOn ? "On — point at 2 wires" : "Use on this cut"}</button></aside>`;
  scroll();
}
// Keep each stand's sideways scroll position across re-renders.
function keepScroll(root) {
  const saved = [...document.querySelectorAll(`${root} [data-scroll]`)].map((el) => el.scrollLeft);
  return () => document.querySelectorAll(`${root} [data-scroll]`).forEach((el, k) => { if (saved[k] != null) { el.style.scrollBehavior = "auto"; el.scrollLeft = saved[k]; el.style.scrollBehavior = ""; } });
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function renderNow() {
  let title = "", head = "", text = "";
  const now = $("#now");
  if (S.phase === "setup") {
    title = "Setup · info tokens";
    head = mySetup() ? "Place an info token on one of your blue wires." : `${who(S.setupTurn)} is placing an info token.`;
    text = mySetup() ? "Click a blue wire in your stand. Everyone will see its value." : "Starting with the captain, each expert reveals one blue wire.";
  } else if (S.phase === "play") {
    if (myTurn()) {
      title = "Your turn";
      if (eqMode) { head = `Using ${esc(S.equipmentInfo[eqMode.n].name)}`; text = eqHint(); }
      else if (!sel.mine) { head = "Pick one of your wires, then point at a teammate's wire."; text = "Or choose a solo cut below if you hold every remaining copy of a value."; }
      else { const t = findTile(sel.mine)?.t; head = `You're cutting ${valText(valOf(t))}${sel.second ? ` or ${valText(valOf(findTile(sel.second).t))}` : ""}.`; text = sel.tool === 5 ? "Click any wire in a teammate's stand to point at the whole stand." : `Point at ${need()} of a teammate's wire${need() > 1 ? "s" : ""}.`; }
    } else { title = "Waiting"; head = `${who(S.turn)} is taking a turn.`; text = "No talking about the wires in your hand!"; }
  } else { title = S.phase === "won" ? "Mission complete" : "Mission failed"; head = S.phase === "won" ? "The bomb is defused." : S.result?.why === "abandoned" ? "The mission was abandoned." : "The bomb exploded."; text = S.isHost ? "Choose the next mission." : "Waiting for the host to pick the next mission."; }
  $("#nowTitle").textContent = title; $("#nowHead").innerHTML = head; $("#nowText").innerHTML = text;
  now.classList.toggle("pulse", myTurn() || mySetup());
  const w = S.phase === "setup" ? S.setupTurn : S.phase === "play" ? S.turn : -1, el = $("#nudge");
  if (w < 0 || w === S.you || S.you < 0) { el.innerHTML = ""; return; }
  const nd = S.nudge, mine = nd && nd.from === S.you && nd.to === w && Date.now() - nudgeAt < 2000;
  el.innerHTML = `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[w].name)}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${nd.count}</span>` : ""}</button>`;
}
function eqHint() {
  switch (eqMode.n) {
    case 1: return "Click two neighbouring wires in your stand with <b>different</b> values.";
    case 12: return "Click two neighbouring wires in your stand with the <b>same</b> value.";
    case 4: return "Click one of your blue wires to show its value to everyone.";
    case 2: return eqMode.picks.length ? "Now click the teammate's wire to swap with." : "Click one of your wires to give away.";
  }
  return "";
}
function renderActions() {
  const el = $("#actionCard");
  el.hidden = false;
  if (S.phase === "won" || S.phase === "lost") { el.innerHTML = `<button class="act go" data-act="results"><b>Mission report</b><small>${S.isHost ? "pick the next mission" : "see how it went"}</small></button>`; return; }
  if (!myTurn()) { el.innerHTML = S.isHost && S.phase !== "lobby" ? `<button class="act danger" data-act="abandon"><b>Abandon mission</b><small>counts as a failure</small></button>` : ""; el.hidden = !el.innerHTML; return; }
  el.hidden = false;
  if (eqMode) { el.innerHTML = `<button class="act" data-act="cancelEq"><b>Cancel</b><small>keep the equipment for later</small></button>`; return; }
  const values = [...new Set(myLive().map(valOf).filter((v) => v !== "R"))];
  const nums = Array.from({ length: 12 }, (_, k) => k + 1).map((n) => `<button data-val="${n}" class="${sel.mine && valOf(findTile(sel.mine).t) === n ? "sel" : ""}" ${values.includes(n) ? "" : "disabled"}>${n}</button>`).join("")
    + `<button class="yb ${sel.mine && valOf(findTile(sel.mine).t) === "Y" ? "sel" : ""}" data-val="Y" aria-label="Yellow" ${values.includes("Y") ? "" : "disabled"}></button>`;
  const ready = (n) => S.equipment.some((e) => e.n === n && e.state === "ready");
  const tools = [ready(3) ? `<button class="tool ${sel.tool === 3 ? "on" : ""}" data-tool="3">Triple detector</button>` : "", ready(5) ? `<button class="tool ${sel.tool === 5 ? "on" : ""}" data-tool="5">Super detector</button>` : "",
    ready(10) ? `<button class="tool ${sel.tool === 10 ? "on" : ""}" data-tool="10">X or Y ray</button>` : "", !me().charUsed ? `<button class="tool ${sel.tool === "double" ? "on" : ""}" data-tool="double">Double Detector</button>` : ""].join("");
  const ok = sel.mine && (sel.tool === 5 ? sel.targets.length > 0 : sel.targets.length === need()) && (sel.tool !== 10 || sel.second);
  const solos = soloValues();
  el.innerHTML = `<div class="acts">
    <div><small>Your wire is a…</small><div class="nums">${nums}</div>${tools ? `<div class="toolbar">${tools}</div>` : ""}
      <button class="act go" data-act="cut" ${ok ? "" : "disabled"} style="margin-top:10px;width:100%"><b>${ok ? `Cut the ${valText(valOf(findTile(sel.mine).t))}${sel.second ? ` / ${valText(valOf(findTile(sel.second).t))}` : ""}` : "Dual cut"}</b><small>${ok ? `point at ${S.players[findTile(sel.targets[0]).pi].name}'s wire${sel.targets.length > 1 ? "s" : ""}` : "your wire + a teammate's"}</small></button></div>
    ${solos.map((v) => `<button class="act" data-act="solo" data-v="${v}"><b>Solo cut · ${valText(v)}</b><small>you hold every remaining ${valText(v)}</small></button>`).join("")}
    ${canReveal() ? `<button class="act go" data-act="reveal"><b>Reveal your reds</b><small>every wire you have left is red</small></button>` : ""}</div>`;
}
function logLine(e) {
  switch (e.t) {
    case "mission": return `<b>Mission ${e.mission}: ${esc(S.missions.find((m) => m.n === e.mission)?.name ?? "")}</b> · captain ${pname(e.captain)}.`;
    case "info": return `${who(e.by)} revealed a ${e.v}.`;
    case "point": return `${who(e.by)} → ${who(e.to)}: is it ${e.values.map(valText).join(" or ")}?${e.mode !== "single" ? ` <i>(${e.mode === "double" ? "Double Detector" : e.mode === "triple" ? "Triple detector" : e.mode === "super" ? "Super detector" : "X or Y ray"})</i>` : ""}`;
    case "success": return `${who(e.to)}: yes — both ${valText(e.v)}s cut.`;
    case "miss": return `${who(e.to)}: no, it's ${valText(e.real === "Y" ? "Y" : e.real === "R" ? "R" : e.real)}.`;
    case "dial": return e.back ? `Dial rewound — ${e.left} mistake${e.left === 1 ? "" : "s"} left.` : `<b>Detonator ticks — ${e.left} mistake${e.left === 1 ? "" : "s"} left.</b>`;
    case "solo": return `${who(e.by)} solo-cut the ${valText(e.v)}s.`;
    case "reveal": return `${who(e.by)} revealed their red wires.`;
    case "validated": return `All four ${e.v}s are cut ✔`;
    case "unlock": return `Equipment ${e.n} is ready.`;
    case "equip": return `${who(e.by)} used ${esc(S.equipmentInfo[e.n].name)}.`;
    case "stabilized": return "The stabilizer held — no damage.";
    case "boom": return e.why === "abandoned" ? "<b>Mission abandoned.</b>" : `<b>💥 BOOM — ${e.why === "red" ? "a red wire" : "the detonator"}.</b>`;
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
  el.innerHTML = LOG.map((e) => { const l = logLine(e); if (!l) return ""; const p = e.by != null && ["info", "point", "solo", "reveal", "equip"].includes(e.t) && S.players[e.by]; return p ? `<li style="--c:${p.color}">${l}</li>` : `<li>${l}</li>`; }).join("");
  if (stick) el.scrollTop = el.scrollHeight;
}
function renderChat() {
  const el = $("#chatList"), chat = S.chat ?? [], stick = atBottom(el);
  el.innerHTML = chat.map((m) => { const p = S.players[m.p]; return `<li style="--c:${p?.color ?? "#999"}"><b>${m.p === S.you ? "You" : esc(p?.name ?? "?")}</b> ${esc(m.text)}</li>`; }).join("") || '<li class="none">No messages yet.</li>';
  if (stick) el.scrollTop = el.scrollHeight;
  if (tab === "chat") chatSeen = chat.at(-1)?.id ?? chatSeen;
  const unread = chat.filter((m) => m.id > chatSeen && m.p !== S.you).length;
  $("#chatBadge").hidden = !unread; $("#chatBadge").textContent = unread;
}
let guideDone = false;
function renderGuide() {
  if (guideDone) return; guideDone = true;
  $("#guideGrid").innerHTML = Object.entries(S.equipmentInfo).map(([n, e]) => `<div class="gi"><span class="gico">${eqIcon(Number(n))}<i>${n}</i></span><div><b>${esc(e.name)}</b><span>${esc(e.text)}</span></div></div>`).join("");
}
function setTab(next) {
  tab = next;
  for (const b of document.querySelectorAll(".tabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  $("#log").hidden = tab !== "log"; $("#chat").hidden = tab !== "chat";
  const el = tab === "log" ? $("#log") : $("#chatList"); el.scrollTop = el.scrollHeight;
  if (S) renderChat();
}

// ---------- modals ----------
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
function resultHTML() {
  const won = S.phase === "won", m = mission();
  pickMission ??= won ? Math.min(8, S.mission + 1) : S.mission;
  return `<div class="${won ? "result-won" : "result-lost"}"><h2>${won ? "Mission complete!" : S.result?.why === "abandoned" ? "Mission abandoned" : "BOOM — mission failed"}</h2>
    <p class="sub">Mission ${m.n} · ${esc(m.name)} · ${S.mistakes} of ${S.maxMistakes} mistakes used${S.result?.why === "red" ? " · a red wire was cut" : ""}.</p>
    ${won && S.mission === 8 ? "<p><b>Training complete.</b> The next box of missions opens when you add those cards.</p>" : ""}
    <h3>Next mission</h3><div class="missions">${missionCards(pickMission, S.isHost)}</div>
    <p class="sub">The captain passes to the left for the next mission.</p>
    <div class="modal-foot">${S.isHost ? `<button class="btn primary" data-act="next">Start mission ${pickMission}</button>` : '<p class="sub">Waiting for the host…</p>'}<button class="btn" data-act="closeModal">View the board</button></div></div>`;
}
function rulesHTML() {
  return `<h2>How to play</h2><div class="rules">
    <p><b>Goal.</b> Work together to cut every wire. The bomb explodes if anyone points at a red wire, or if the detonator dial reaches the skull.</p>
    <p><b>Setup.</b> Starting with the captain, everyone reveals one blue wire with an info token.</p>
    <p><b>On your turn</b> do one thing:</p><ul>
    <li><b>Dual cut</b> — pick a value in your hand, point at a teammate's wire and ask "is this a 7?" If yes, both wires are cut. If not, the dial ticks and their real value is shown. If it was red, the bomb explodes.</li>
    <li><b>Solo cut</b> — if every remaining wire of a value is in your hand (the last 2, or all 4), cut them.</li>
    <li><b>Reveal reds</b> — if every wire you have left is red, reveal them.</li></ul>
    <p><b>Yellow wires</b> all count as the same value, "yellow". Red and yellow values on the tracker show where they sit in a stand; a "?" marker may have been set aside.</p>
    <p><b>Double Detector</b> (once per mission): point at 2 of a teammate's wires — if either matches, it succeeds.</p>
    <p><b>Equipment</b> unlocks once two wires of its number have been cut, and can be used once on your turn.</p>
    <p><b>No table talk</b> about the wires in your hand. General tactics are fine.</p>
    <p class="sub">Mission setups and equipment text are provisional until checked against the printed cards.</p></div>
    <div class="modal-foot"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
}

// ---------- input ----------
function onTile(el) {
  const id = el.dataset.id, pi = Number(el.dataset.p), f = findTile(id);
  if (!f || f.t.cut) return;
  if (mySetup()) { if (pi === S.you && f.t.kind === "blue") send({ type: "info", tile: id }); return; }
  if (!myTurn()) return;
  if (eqMode) return onEqTile(id, pi, f.t);
  if (pi === S.you) {
    if (f.t.kind === "red") return;
    if (sel.tool === 10 && sel.mine && sel.mine !== id && valOf(findTile(sel.mine).t) !== valOf(f.t)) sel.second = sel.second === id ? null : id;
    else { sel.mine = sel.mine === id ? null : id; sel.second = null; }
  } else if (sel.tool === 5) {
    sel.targets = S.players[pi].stands.flat().filter((t) => !t.cut).map((t) => t.id);
  } else {
    const n = need();
    if (sel.targets.includes(id)) sel.targets = sel.targets.filter((x) => x !== id);
    else {
      if (sel.targets.length && findTile(sel.targets[0]).pi !== pi) sel.targets = [];
      sel.targets = [...sel.targets, id].slice(-n);
    }
  }
  sfx("click"); render();
}
function onEqTile(id, pi) {
  const n = eqMode.n;
  if (n === 4) { send({ type: "equip", n, tile: id }); eqMode = null; return; }
  if (n === 1 || n === 12) {
    eqMode.picks = eqMode.picks.includes(id) ? eqMode.picks.filter((x) => x !== id) : [...eqMode.picks, id].slice(-2);
    if (eqMode.picks.length === 2) { send({ type: "equip", n, a: eqMode.picks[0], b: eqMode.picks[1] }); eqMode = null; }
    return render();
  }
  if (n === 2) {
    if (!eqMode.picks.length && pi === S.you) { eqMode.picks = [id]; return render(); }
    if (eqMode.picks.length && pi !== S.you) { send({ type: "equip", n, mine: eqMode.picks[0], target: id }); eqMode = null; }
  }
}
function onEquip(n) {
  if (!myTurn()) return;
  if ([3, 5, 10].includes(n)) { sel.tool = sel.tool === n ? null : n; sel.targets = []; sel.second = null; return render(); }
  if ([6, 7, 9].includes(n)) return send({ type: "equip", n });
  if (n === 8) return openModal(`<h2>General radar</h2><p>Name a value. Everyone shows whether they still hold a wire of that value.</p><div class="nums" style="max-width:420px">${Array.from({ length: 12 }, (_, k) => `<button data-radar="${k + 1}">${k + 1}</button>`).join("")}<button class="yb" data-radar="Y" aria-label="Yellow"></button></div><div class="modal-foot"><button class="btn" data-act="closeModal">Cancel</button></div>`);
  if (n === 11) return openModal(`<h2>Coffee mug</h2><p>Skip your turn. Who plays next?</p><div class="modal-foot">${S.players.map((p, i) => (i === S.you || !p.left ? "" : `<button class="btn" data-coffee="${i}" style="border-left:6px solid ${p.color}">${esc(p.name)}</button>`)).join("")}<button class="btn" data-act="closeModal">Cancel</button></div>`);
  eqMode = { n, picks: [] }; resetSelKeepEq(); render();
}
function resetSelKeepEq() { sel = { mine: null, targets: [], tool: null, second: null }; }
document.addEventListener("click", (e) => {
  const tb = e.target.closest("[data-tab]"); if (tb) return setTab(tb.dataset.tab);
  const w = e.target.closest(".w[data-id]"); if (w) return onTile(w);
  const mc = e.target.closest("[data-mission]");
  if (mc && !mc.disabled) { const n = Number(mc.dataset.mission); if (S.phase === "lobby") send({ type: "mission", n }); else { pickMission = n; openModal(resultHTML()); } return; }
  const eq = e.target.closest("[data-eq]"); if (eq && !eq.disabled) return onEquip(Number(eq.dataset.eq));
  const tool = e.target.closest("[data-tool]"); if (tool) { const t = tool.dataset.tool; onEquipTool(t === "double" ? "double" : Number(t)); return; }
  const v = e.target.closest("[data-val]"); if (v && !v.disabled) { const val = v.dataset.val === "Y" ? "Y" : Number(v.dataset.val); const t = myLive().find((x) => valOf(x) === val); if (t) { sel.mine = t.id; sel.second = null; sfx("click"); render(); } return; }
  const rd = e.target.closest("[data-radar]"); if (rd) { send({ type: "equip", n: 8, value: rd.dataset.radar }); closeModal(); return; }
  const cf = e.target.closest("[data-coffee]"); if (cf) { send({ type: "equip", n: 11, next: Number(cf.dataset.coffee) }); closeModal(); return; }
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "cut") {
    const msg = { type: "dual", mine: sel.mine, targets: sel.targets };
    if (sel.tool === "double") msg.ability = "double"; else if (sel.tool) msg.equip = sel.tool;
    if (sel.tool === 5) msg.player = findTile(sel.targets[0]).pi;
    if (sel.tool === 10) msg.second = sel.second;
    send(msg); resetSel();
  } else if (a === "solo") { send({ type: "solo", value: b.dataset.v }); resetSel(); }
  else if (a === "toolDouble") onEquipTool("double");
  else if (a === "cancelEq") { eqMode = null; render(); }
  else if (a === "results") { openModal(resultHTML()); }
  else if (a === "next") { send({ type: "mission", n: pickMission }); send({ type: "start" }); pickMission = null; closeModal(); }
  else if (a === "closeModal") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "abandon") { if (confirm("Abandon this mission? It counts as a failure.")) send({ type: "abandon" }); }
  else send({ type: a });
});
function onEquipTool(t) { if (!myTurn()) return; sel.tool = sel.tool === t ? null : t; sel.targets = []; sel.second = null; sfx("click"); render(); }
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#modal").hidden) closeModal(); else { resetSel(); render(); } } });
// Sideways scrolling takes priority over page scrolling inside a stand row that overflows.
document.addEventListener("wheel", (e) => {
  const el = e.target.closest?.("[data-scroll]");
  if (!el || el.scrollWidth <= el.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const max = el.scrollWidth - el.clientWidth;
  if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
  e.preventDefault(); el.style.scrollBehavior = "auto"; el.scrollLeft += e.deltaY; el.style.scrollBehavior = "";
}, { passive: false });
function syncAudioBtns() { $("#soundBtn").textContent = soundOn() ? "🔊" : "🔈"; $("#musicBtn").classList.toggle("on", musicOn()); }
$("#soundBtn").onclick = () => { toggleSound(); syncAudioBtns(); };
$("#musicBtn").onclick = () => { toggleMusic(); syncAudioBtns(); };
$("#rulesBtn").onclick = () => openModal(rulesHTML());
$("#startBtn").onclick = () => send({ type: "start" });
$("#copyBtn").onclick = async () => { try { await navigator.clipboard.writeText($("#shareLink").value); $("#copyBtn").textContent = "Copied!"; } catch { $("#shareLink").select(); } setTimeout(() => { $("#copyBtn").textContent = "Copy invite"; }, 1500); };
$("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const t = $("#chatInput").value.trim(); if (!t) return; send({ type: "chat", text: t }); $("#chatInput").value = ""; });
boot();
