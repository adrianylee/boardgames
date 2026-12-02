// Magical Athlete: table client. Keeps the socket, renders each phase from the server view, and
// plays the race's event trail (S.race.fx) step by step on the board before showing the next decision.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SEAT = ["#ec3b2f", "#2f5fe0", "#1faa59", "#ff7b1c", "#7a3fe0", "#13b3a8", "#ff4fa0", "#8a5a2b"];
// Pip colour on each seat's die: dark ink where white pips would not read.
const PIP = ["#fffaf0", "#fffaf0", "#fffaf0", "#1d1838", "#fffaf0", "#fffaf0", "#fffaf0", "#fffaf0"];
const NUDGE_WINDOW = 1500, FIN = 30;
// Every race animation runs at half the old pace. The speed button (1x, 2x, 4x) divides this new pace.
const SLOW = 2, DIE_REST = 2400, ANNOUNCE_MS = 3400;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

let META = null, S = null, ws = null, seat = null, first = true, retry = 0, retryT = 0, lastMsg = Date.now();
let tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, myNudge = { n: 0, at: 0, t: 0 };
let hoverKey = null, speed = 1, sel = [], targeting = null, picked = null, stageKey = "", lastQ = 0, queue = [], busy = false, V = null, PATH = null, bannerT = 0, heard = new Map();
try { speed = +localStorage.getItem("ma-speed") || 1; } catch {}
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

const R = (id) => META.racers[id];
const who = (i) => esc(S.players[i]?.name ?? "?");
const racer = (key) => S.race.racers.find((r) => r.key === key);
const rname = (key) => { const r = racer(key); return r ? R(r.id).name : "?"; };
const art = (id, cls = "") => `<svg class="${cls}" viewBox="-80 -190 160 205" aria-hidden="true"><defs>${MAArt.defs()}</defs>${MAArt.racer(id, { bob: false })}</svg>`;
// pace: an animation's length at the original 1x, stretched by SLOW and shortened by the speed button.
const pace = (ms) => (reduced ? Math.min(ms, 20) : (ms * SLOW) / speed);
const wait = (ms) => new Promise((r) => setTimeout(r, pace(ms)));
// Racer names as HTML: Scammer's card name strikes through "Adrian" (meta `strike`). Plain text uses rname.
const nameHtml = (id) => (R(id).strike ? `<s>${esc(R(id).strike)}</s> ` : "") + esc(R(id).name);
const rnameHtml = (key) => { const r = racer(key); return r ? nameHtml(r.id) : "?"; };
const owned = (key, owner = V?.owner[key] ?? racer(key)?.owner) => `${who(owner)}'s ${rnameHtml(key)}`;

// ---------- seat & connection ----------
const seatKey = (code) => "ma-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message), "bad");
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Tabs in the same browser share one seat; use a private window or another browser for a second player.</p><button class="btn primary" data-act="retake">Play here instead</button>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => {
  if (!seat || ws?.readyState !== 1) return;
  ws.send("ping");
  setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000);
}, 15000);
function resync() { if (!seat || document.hidden) return; if (!ws || ws.readyState > 1) connect(); else if (ws.readyState === 1) ws.send(JSON.stringify({ type: "sync" })); }
document.addEventListener("visibilitychange", resync); addEventListener("online", resync); addEventListener("pageshow", resync);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };
const answer = (v) => { targeting = null; sfx("click"); send({ type: "answer", v }); };
function roll() {
  const b = $('#actions [data-act="roll"]');
  if (b?.disabled) return;
  if (b) { b.disabled = true; b.classList.add("throwing"); b.querySelector("span").textContent = "Throwing…"; }
  answer({ o: "roll" });
}

async function boot() {
  META = await (await fetch("/api/meta")).json();
  const count = { racers: Object.keys(META.racers).length, boards: Object.keys(META.boards).length };
  document.querySelectorAll("[data-count]").forEach((el) => { el.textContent = count[el.dataset.count]; });
  syncSpeed(); parade();
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  show("home"); $("#nameInput").value = localStorage.getItem("ma-name") || ""; $("#codeInput").value = room; syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Open a table"; };
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeatBtn(); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  $("#homeErr").textContent = "";
  if (code && code.length !== 4) return ($("#homeErr").textContent = "Table codes are 4 letters.");
  localStorage.setItem("ma-name", name); $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; document.body.dataset.screen = id; if (id !== "game") document.body.dataset.board = "home"; }
function parade() {
  const ids = Object.keys(META.racers).sort(() => Math.random() - 0.5).slice(0, 9);
  $("#parade").innerHTML = ids.map((id) => art(id)).join("");
}

// ---------- state ----------
function onState(next) {
  S = next;
  const cid = S.chat.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) { sfx("chat"); if (tab !== "chat") $("#chatBadge").hidden = false; }
  lastChat = cid;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge && S.nudge.to === S.you) {
    sfx("bell"); toast(`${who(S.nudge.from)} nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}. It's your move.`, "nudge");
    shake($("#game"));
  }
  lastNudge = nid;
  const fx = S.race?.fx ?? [];
  if (first) lastQ = Math.max(0, ...fx.map((f) => f.q));
  const fresh = fx.filter((f) => f.q > lastQ);
  if (fresh.length) lastQ = fresh.at(-1).q;
  if (fresh.length) for (const h of MAAnnounce.hits(fresh, ownersBefore(fresh))) heard.set(h.q, h);
  first = false;
  render(fresh);
}
// Who held each racer when this batch started: the current owners with the batch's trades undone.
function ownersBefore(batch) {
  const own = Object.fromEntries((S.race?.racers ?? []).map((r) => [r.key, r.owner]));
  for (const f of batch.slice().reverse()) if (f.t === "trade") [own[f.a], own[f.b]] = [own[f.b], own[f.a]];
  return own;
}
function render(fresh = []) {
  music(S.phase === "race" || (S.phase === "results" && (busy || fresh.length)) ? S.race.board : null);
  if (S.phase === "lobby") { show("lobby"); stageKey = ""; queue = []; lastQ = 0; return renderLobby(); }
  show("game");
  $("#roomTag").textContent = `Table ${S.code}`;
  $("#racePips").innerHTML = S.opts.boards.map((b, i) => `<span class="pip ${i === S.raceNo && S.phase !== "final" && S.phase !== "draft" ? "on" : i < S.raceNo || S.phase === "final" ? "done" : ""}">${i + 1} ${esc(META.boards[b].name)}</span>`).join("");
  renderStage(fresh);
  renderSide();
}
function renderSide() { renderNow(); renderPlayers(); if (!busy) renderLog(); renderChat(); }

function renderLobby() {
  const host = S.host === S.you, n = S.players.length;
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li class="${p.online ? "" : "off"}"><i class="dot" style="background:${SEAT[i]}"></i>${esc(p.name)}${i === S.you ? " (you)" : ""}${i === S.host ? '<span class="tag">Host</span>' : ""}${p.bot ? `<span class="tag bot">bot · ${p.bot === "hard" ? "Hard" : "Normal"}</span>${host ? `<button class="btn small" type="button" data-remove-bot="${i}">Remove</button>` : ""}` : ""}</li>`).join("")
    + (n < META.max ? '<li class="off">Open seat</li>' : "");
  $("#lobbyBoards").innerHTML = S.opts.boards.map((b, i) => `<div class="slot"><b>RACE ${i + 1}</b>${host
    ? `<select data-race="${i}" aria-label="Board for race ${i + 1}">${Object.keys(META.boards).map((k) => `<option value="${k}" ${k === b ? "selected" : ""}>${esc(META.boards[k].name)}</option>`).join("")}</select>`
    : esc(META.boards[b].name)}</div>`).join("");
  $("#botRow").hidden = !host;
  for (const b of document.querySelectorAll("[data-add-bot]")) b.disabled = n >= META.max;
  $("#randomMaps").hidden = !host;
  $("#doubleRow").hidden = n !== 3; $("#doubleInput").checked = S.opts.double; $("#doubleInput").disabled = !host;
  customRow(); $("#customInput").checked = S.opts.custom !== false; $("#customInput").disabled = !host;
  $("#startBtn").hidden = !host; $("#startBtn").disabled = n < META.min;
  const mode = n === 2 ? "Two players draft 8 racers each and send 2 per race." : n === 3 && S.opts.double ? "Double racers: 8 each, 2 per race." : "Everyone drafts 4 racers and sends 1 per race.";
  $("#lobbyNote").textContent = host ? (n < META.min ? `You need ${META.min} to ${META.max} players. Share the invite.` : mode + " Start when everyone is here.") : "Waiting for the host to start. " + mode;
}
$("#lobbyBoards").addEventListener("change", (e) => { const b = [...S.opts.boards]; b[+e.target.dataset.race] = e.target.value; send({ type: "opts", boards: b }); });
$("#randomMaps").addEventListener("click", () => {
  const all = Object.keys(META.boards);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  send({ type: "opts", boards: all.slice(0, S.opts.boards.length) });
});
$("#doubleInput").addEventListener("change", (e) => send({ type: "opts", double: e.target.checked }));
// The custom racers switch, built here so index.html stays as it is. Only the host can flip it.
function customRow() {
  if ($("#customRow")) return;
  const n = META ? Object.values(META.racers).filter((r) => r.set === "custom").length : 24;
  $("#doubleRow").insertAdjacentHTML("afterend", `<label class="toggle" id="customRow"><input type="checkbox" id="customInput"><span class="switch" aria-hidden="true"></span>
    <span><b>Custom racers</b><small>Shuffle our ${n} custom racers (pink cards) into the draft alongside the base game and Second Wind.</small></span></label>`);
  $("#customInput").addEventListener("change", (e) => send({ type: "opts", custom: e.target.checked }));
}
$("#botRow").addEventListener("click", (e) => { const b = e.target.closest("[data-add-bot]"); if (b) send({ type: "addBot", level: b.dataset.addBot }); });
$("#lobbyPlayers").addEventListener("click", (e) => { const b = e.target.closest("[data-remove-bot]"); if (b) send({ type: "removeBot", seat: +b.dataset.removeBot }); });
$("#startBtn").addEventListener("click", () => send({ type: "start" }));
$("#copyBtn").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#shareLink").value); toast("Invite link copied."); } catch { $("#shareLink").select(); } });

// ---------- racer cards ----------
// Base cards have a yellow band, Second Wind cyan, custom racers baby pink. The black border is the same on all.
const SET_CLS = { "second-wind": "sw", custom: "custom" }, SET_NAME = { base: "Base game", "second-wind": "Second Wind", custom: "Custom racer" };
function card(id, o = {}) {
  const r = R(id), tag = o.button ? "button" : "div";
  return `<${tag} class="rcard ${SET_CLS[r.set] ?? ""} ${o.cls ?? ""}" ${o.button ? `type="button" data-act="${o.act}" data-id="${id}" ${o.disabled ? "disabled" : ""}` : ""}>
    <span class="band">${nameHtml(id)}</span>${art(id)}${o.ord ? `<span class="ord">${o.ord}</span>` : ""}<i>${esc(r.power)}</i><p>${esc(r.text)}</p></${tag}>`;
}
const mini = (id, cls = "", extra = "", look = id, key = "") => `<span class="mini ${cls}" data-card="${id}" ${key ? `data-key="${key}"` : ""} title="${esc(R(id).name + ": " + R(id).text)}">${art(look)}${nameHtml(id)}${extra}</span>`;
// The racer cards a racer holds besides its own, the way the table tucks them under it.
const AS = { egg: "Hatched into", twin: "Double dip", understudy: "Studied" };
function tucked(r) {
  const src = r.copy && racer(r.copy), copied = src && (src.as ?? src.id);
  const holdsMush = r.id === "mush" || r.as === "mush";
  return [
    ...(r.as ? [{ id: r.as, why: AS[r.id] ?? "Racing as" }] : []),
    ...(copied && copied !== "copycat" ? [{ id: copied, why: `Copying ${R(src.id).name}` }] : []),
    ...r.extra.map((id) => ({ id, why: holdsMush ? "Absorbed" : "Took" })),
  ];
}
function hands(turn = -1) {
  return `<div class="hands">${S.players.map((p, i) => `<div class="hand ${i === turn ? "turn" : ""}"><i class="dot" style="background:${SEAT[i]}"></i><b>${esc(p.name)}${i === S.you ? " (you)" : ""}</b>
    ${p.hand.map((c) => mini(c, p.used.includes(c) ? "used" : "")).join("") || "<span>no racers yet</span>"}${p.rerun ? mini("rerunner", "", " ↻") : ""}</div>`).join("")}</div>`;
}

// ---------- final standings ----------
const REVEAL_START = 0.6, REVEAL_GAP = 1.6, ORD = { 1: "1ST", 2: "2ND", 3: "3RD" };
let finalHtml = "", partyT = 0;
// Places by total points. Tied players share a place and the next place is skipped (1, 1, 3); a tie for 1st shares the win.
function standings() {
  const pts = S.players.map((p) => p.points), order = S.players.map((_, i) => i).sort((a, b) => pts[b] - pts[a]), tiers = [];
  for (const i of order) { const place = 1 + pts.filter((n) => n > pts[i]).length, t = tiers.at(-1); if (t?.place === place) t.who.push(i); else tiers.push({ place, pts: pts[i], who: [i] }); }
  return { tiers, order, top: pts[order[0]] };
}

// ---------- stage: one view per phase ----------
// Draft Refresh: a silent vote. The button counts the table's votes; a new line-up is dealt once every player has pressed it.
let lastDeal = null;
const REFRESH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.9M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9M20 20v-4h-4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function refreshBtn(d) {
  if (!d.canRefresh) return "";
  const n = S.players.length, v = d.refresh.length, mine = d.refresh.includes(S.you);
  return `<button class="btn refresh" type="button" data-act="refresh" aria-pressed="${mine}" title="${mine ? "Press again to take your vote back." : "Deal a different set of racers. Every player has to press it before anyone picks."}">${REFRESH_ICON}New line-up <span class="meter">${S.players.map((_, k) => `<i class="${k < v ? "on" : ""}"></i>`).join("")}</span><span class="count">${v}/${n}</span></button>`;
}
function renderStage(fresh) {
  const st = $("#stage");
  if (S.phase === "draft") {
    document.body.dataset.board = "home"; stageKey = "draft";
    const d = S.draft, mine = d.turn === S.you;
    const dealt = lastDeal != null && d.refreshes > lastDeal; lastDeal = d.refreshes;
    st.innerHTML = `<div class="table"><div class="tablehead"><h2>The draft: round ${d.round + 1} of ${d.rounds}</h2><div class="headright">${refreshBtn(d)}${mapBtn()}</div></div>
      <p>${mine ? "Your pick. Choose a racer for your team." : `${who(d.turn)} is choosing.`} It is a snake draft, so the order doubles back. ${d.line.length} racers are on offer this round. The ones nobody takes leave the game.</p>
      <div class="order">${d.left.slice(0, 12).map((i) => `<span>${who(i)}</span>`).join("")}</div>
      <h3>THE LINE-UP</h3><div class="cards${dealt ? " shuffle" : ""}">${d.line.map((c) => card(c, { button: true, act: "draft", disabled: !mine })).join("")}</div>
      <h3>TEAMS SO FAR</h3>${hands(d.turn)}</div>`;
    return;
  }
  if (S.phase === "pick") {
    const b = S.opts.boards[S.raceNo], me = S.players[S.you], done = !!S.myPick;
    document.body.dataset.board = b; stageKey = "pick";
    sel = sel.filter((c) => me.hand.includes(c) && !me.used.includes(c)).slice(0, S.per);
    st.innerHTML = `<div class="table"><div class="tablehead"><h2>Race ${S.raceNo + 1}: ${esc(META.boards[b].name)}</h2>${mapBtn()}</div><p>${esc(META.boards[b].blurb)} 1st takes ${META.gold[S.raceNo]} points, 2nd takes ${META.silver[S.raceNo]}. ${who(S.start)} goes first.</p>
      <h3>${done ? "YOU ARE ON THE START LINE" : `CHOOSE ${S.per === 2 ? "2 RACERS, IN TURN ORDER" : "YOUR RACER"}`}</h3>
      <div class="cards">${me.hand.map((c) => { const used = me.used.includes(c), k = (done ? S.myPick : sel).indexOf(c); return card(c, { button: true, act: "sel", disabled: used || done, cls: (used ? "dim " : "") + (k >= 0 ? "sel" : ""), ord: k >= 0 && S.per > 1 ? k + 1 : 0 }); }).join("")}</div>
      <p style="margin-top:12px">${done ? "Waiting for: " + (S.players.filter((p) => !p.picked).map((p) => esc(p.name)).join(", ") || "nobody") : `<button class="btn primary big" data-act="lock" ${sel.length === S.per ? "" : "disabled"}>Send to the start line</button> Picks are revealed together.`}</p>
      <h3>EVERYONE'S TEAMS</h3>${hands()}</div>`;
    return;
  }
  if (S.phase === "final") {
    document.body.dataset.board = "home";
    const { tiers, order, top } = standings(), podium = tiers.filter((t) => t.place <= 3), rest = tiers.filter((t) => t.place > 3), champs = tiers[0].who;
    // Kahoot-style reveal: the lowest podium place first, one step every REVEAL_GAP seconds, 1st last under the spotlight.
    const at = (k) => (REVEAL_START + REVEAL_GAP * (podium.length - 1 - k)).toFixed(2), firstAt = +at(0), after = (firstAt + 1.1).toFixed(2);
    const html = `<div class="table finale" style="--after:${after}s"><h2>Final standings</h2>
      <div class="stagepod" style="--first:${firstAt}s">
      ${podium.map((t, k) => `<div class="step p${t.place}" style="--at:${at(k)}s;--n:${t.who.length}">${t.place === 1 ? '<div class="spot" aria-hidden="true"></div>' : ""}<div class="champs">${t.who.map((i) => `<div class="champ">${art(S.players[i].hand[0] ?? "bigbaby")}<b><i class="dot" style="background:${SEAT[i]}"></i>${who(i)}</b></div>`).join("")}</div>
        <div class="block"><span class="rank">${ORD[t.place]}</span><span class="tot">${t.pts} pts</span></div></div>`).join("")}</div>
      <p class="verdict">${champs.map(who).join(" and ")} ${champs.length > 1 ? "tie for the win. Celebrate together!" : "wins Magical Athlete!"}</p>
      ${rest.length ? `<ol class="rest">${rest.map((t) => `<li><span class="rank">${t.place}TH</span> ${t.who.map((i) => `<i class="dot" style="background:${SEAT[i]}"></i>${who(i)}`).join(" and ")}<b>${t.pts} pts</b></li>`).join("")}</ol>` : ""}
      <table class="score"><tr><th>Player</th>${S.results.map((r) => `<th>${r.no + 1}. ${esc(META.boards[r.board].name)}</th>`).join("")}<th>Total</th></tr>
      ${order.map((i) => `<tr class="${S.players[i].points === top ? "win" : ""}"><td><i class="dot" style="background:${SEAT[i]};display:inline-block;vertical-align:-2px"></i> ${who(i)}</td>${S.results.map((r) => `<td>${r.earned[i] > 0 ? "+" : ""}${r.earned[i]}${r.placed[0]?.owner === i ? ' <span class="medal gold">1st</span>' : ""}${r.placed[1]?.owner === i || (r.sweep && r.placed[0]?.owner === i) ? ' <span class="medal">2nd</span>' : ""}</td>`).join("")}<td><b>${S.players[i].points}</b></td></tr>`).join("")}</table>
      <p class="again" style="margin-top:14px">${S.host === S.you ? '<button class="btn primary big" data-act="rematch">Rematch</button>' : "The host can start a rematch."}</p></div>`;
    // Chat, nudges and presence re-render the stage. Only arriving at the standings starts the reveal.
    if (stageKey === "final" && html === finalHtml) return;
    const replay = stageKey !== "final";
    stageKey = "final"; finalHtml = html; st.innerHTML = html;
    if (replay) { clearTimeout(partyT); partyT = setTimeout(() => { if (stageKey === "final") { sfx("finish"); MAParty.confetti(0, true); } }, firstAt * 1000); }
    return;
  }
  // Not the special spaces: U-Haul moves them mid-race, and a remount would replay the race from the Start.
  const race = S.race, key = `${race.no}:${race.board}`;
  document.body.dataset.board = race.board;
  if (key !== stageKey) { stageKey = key; mountBoard(fresh.length > 0); }
  queue.push(...fresh);
  if (!busy) { if (queue.length) pump(); else settle(); }
}

// ---------- the board ----------
const stampText = (t, x, y, size, fill, o) => MABoard.stext(t, x, y, size, fill, o);
function portalSvg(s, P = PATH) {
  const [x, y] = P[s.i], c = MABoard.PAIR[s.pair].c, ink = MABoard.INK;
  return `<g class="portal" data-i="${s.i}" transform="translate(${x} ${y})"><g class="arms">${[44, 32, 20].map((r, k) => `<circle r="${r}" fill="none" stroke="${k % 2 ? ink.white : c}" stroke-width="${k ? 6 : 8}" stroke-dasharray="${k ? "40 14" : "60 16"}"/>`).join("")}
    ${[0, 120, 240].map((r) => `<path d="M0 0C14 -6 26 -2 30 12" transform="rotate(${r})" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`).join("")}</g><circle r="6" fill="${ink.white}"/>
    <g transform="translate(34 -36)"><circle r="16" fill="${ink.white}" stroke="${ink.ink}" stroke-width="4"/><g fill="${c}" stroke="${ink.ink}" stroke-width="2.5">${MABoard.PAIR[s.pair].glyph}</g></g></g>`;
}
function twistProp() {
  if (S.race.board !== "twistyTwirl") return "";
  const [x, y] = PATH[15], id = V.twist, ink = MABoard.INK;
  if (!id) return `<g class="twistprop">${MABoard.twistCard(x + 4, y - 4)}</g>`;
  const col = { redStop: ink.red, blueBounce: ink.blue, spinner: ink.yellow, tangled: ink.pink }[id], words = META.twists[id].name.toUpperCase().split(" ");
  return `<g class="twistprop" transform="translate(${x + 4} ${y - 4}) rotate(-6)">${MABoard.prn('<rect x="-44" y="-58" width="88" height="116" rx="10"/>', ink.white, { under: ink.ink, kw: 5 })}<rect x="-44" y="-58" width="88" height="30" rx="8" fill="${col}"/>
    ${words.map((w, k) => stampText(w, 0, -8 + k * 19 + (3 - words.length) * 9, w.length > 6 ? 12 : 15, ink.ink, { under: null })).join("")}</g>`;
}
const starProps = (P = PATH, cells = V.stars, board = S.race.board) => cells.map((i) => `<g class="bstar" data-i="${i}">${MABoard.bonusStar(board, P[i][0], P[i][1])}</g>`).join("");
// After Scammer's shout the corners are counted from the new start, so flag 1 sits at 30 - corner.
function flags(P = PATH, goal = V?.goal ?? FIN, board = S.race?.board) {
  // A corner flag that would stand under the map title is planted below its square instead.
  return META.corners.map((c, k) => { const [x, y] = P[goal === 0 ? FIN - c : c], dy = MABoard.underTitle(board, x + 53, y - 50, 30) ? 100 : -30; return `<g transform="translate(${x + 36} ${y + dy})"><rect x="-3" y="-44" width="6" height="48" rx="2" fill="#fffaf0" stroke="#1d1838" stroke-width="3"/><path d="M3 -42h34l-8 11l8 11h-34z" fill="${k ? "#ff4fa0" : "#3fd6ff"}" stroke="#1d1838" stroke-width="3"/><text x="17" y="-25" text-anchor="middle" font-family="Rubik Mono One" font-size="13" fill="#1d1838">${k + 1}</text></g>`; }).join("");
}
function racerEl(r) {
  const me = r.owner === S.you;
  return `<g class="rc ${me ? "mine" : ""}" data-key="${r.key}"><ellipse rx="36" ry="11" fill="#000" opacity=".28"/><ellipse class="spot" rx="54" ry="18" fill="none" stroke="#ffe600" stroke-width="8"/>
    <ellipse class="base" rx="36" ry="11" fill="none" stroke="${SEAT[r.owner]}" stroke-width="8"/><ellipse class="ring" cy="-4" rx="54" ry="19"/>
    <g transform="scale(.78)" filter="url(#inkRough)"><g class="rkt"></g><g class="hogs"></g><g class="lift"><g class="bd">${MAArt.racer(V.were[r.key] ? "weremouth" : r.id, { delay: (r.key.charCodeAt(1) % 7) / 7 })}</g></g></g>
    <g class="you" transform="translate(0 -118)"><path d="M-10 0h20l-10 13z" fill="${SEAT[r.owner]}" stroke="#1d1838" stroke-width="3" stroke-linejoin="round"/></g></g>`;
}
// Melara's rocket beside the token (art-4.js props): small after one build, big after two. On the launch
// it lies under him, nose first along the track, and he rides it with the engine lit.
const ROCKET = [0, 1.1, 2], RIDE = [0, 1.2, 1.9];
function jasonProp(stage, n = 1, flip = false) {
  if (stage === "lit") { const k = RIDE[n]; return `<g transform="scale(${flip ? -1 : 1} 1) translate(0 -8) scale(${k})" stroke="#1d1838" stroke-width="3" stroke-linejoin="round"><g class="burn"><path d="M-30 -7L-62 -12L-52 0L-62 12L-30 7Z" fill="#ff7b1c"/><path d="M-30 -4L-48 0L-30 4Z" fill="#ffc72c" stroke="none"/></g>
    <path d="M-30 -10L-42 -22L-20 -10ZM-30 10L-42 22L-20 10Z" fill="#ec3b2f"/><path d="M-32 -10H22Q38 -8 46 0Q38 8 22 10H-32Z" fill="#fffaf0"/><path d="M28 -8.6Q39 -6 46 0Q39 6 28 8.6Z" fill="#ec3b2f"/><path d="M-12 -10V10" stroke="#ec3b2f" stroke-width="4"/><circle cx="10" cy="0" r="5" fill="#3fd6ff"/></g>`; }
  return stage ? `<g transform="translate(${48 + 14 * stage} 8) scale(${ROCKET[stage] * 1.4})">${MAArt.racer("engineer_rocket2", { bob: false })}</g>` : "";
}
// Melara builds: a scaffold goes up with clangs and sparks, then the rocket pops out of it.
async function buildRocket(f) {
  const p = xy(f.r), big = f.n > 1;
  sfx("build");
  fxSvg(`<g transform="translate(${p.x + 50 + 10 * f.n} ${p.y + 6}) scale(${big ? 2 : 1.3})"><g class="rise">${MAArt.racer("engineer_rocket1", { bob: false })}</g></g>`, 900);
  burst({ x: p.x + 40, y: p.y }, "CLANG!", "#ff7b1c", -110); bits(f.r, "bolt", "#ffc72c", 5);
  await wait(320); sfx("build"); burst({ x: p.x + 80, y: p.y }, "BANG!", "#ffc72c", -150); bits(f.r, "star", "#ff7b1c", 5);
  await wait(420);
  V.builds[f.r] = f.n; layout(); flash(el(f.r)?.querySelector(".rkt"), "appear", 500); flash(el(f.r), "pw-jump", 500);
  burst(f.r, big ? `BIG ROCKET! +${f.d}` : `SMALL ROCKET! +${f.d}`, "#ff7b1c"); await wait(560);
}
// Jonathan, M.D.: an ambulance races from him to the tripped racer, siren flashing.
async function ambulance(f) {
  const a = xy(f.r), b = xy(f.x), t = pace(800) / 1000, dir = b.x < a.x ? -1 : 1;
  sfx("launch"); burst(f.r, "WEE-OO WEE-OO!", "#ec3b2f");
  fxSvg(`<g><animateMotion dur="${t}s" fill="freeze" path="M${a.x} ${a.y - 20}L${b.x} ${b.y - 20}"/><g transform="scale(${2 * dir} 2)" stroke="#1d1838" stroke-width="3" stroke-linejoin="round">
    <path d="M-34 -6V-34H8L22 -20H30V-6Z" fill="#fffaf0"/><path d="M10 -31L20 -21H10Z" fill="#9fdcff"/><rect x="-30" y="-22" width="34" height="5" fill="#ec3b2f" stroke="none"/>
    <path d="M-17 -32v12M-23 -26h12" stroke="#ec3b2f" stroke-width="4"/><rect x="-14" y="-41" width="12" height="7" rx="2" fill="#ec3b2f"><animate attributeName="fill" values="#ec3b2f;#3fd6ff;#ec3b2f" dur=".3s" repeatCount="indefinite"/></rect>
    <circle cx="-20" cy="-5" r="6" fill="#1d1838"/><circle cx="16" cy="-5" r="6" fill="#1d1838"/><circle cx="-20" cy="-5" r="2" fill="#b9bcc7" stroke="none"/><circle cx="16" cy="-5" r="2" fill="#b9bcc7" stroke="none"/></g></g>`, 1500);
  await wait(820); bits(f.x, "heart", "#ec3b2f", 6); burst(f.x, "PATCHED UP!", "#ec3b2f", -120); await wait(420);
}
// Jackpot: a four-reel slot machine above the racer, reels stopping one at a time on the real dice.
async function slots4(f) {
  const p = xy(f.r), x = Math.max(260, Math.min(MABoard.W - 260, p.x)), y = Math.max(170, p.y - 230), n = f.dice.length, w = 50;
  const node = fxSvg(`<g transform="translate(${x} ${y}) scale(1.9)"><g><rect x="${-n * w / 2 - 22}" y="-52" width="${n * w + 44}" height="98" rx="18" fill="#ffc72c" stroke="#1d1838" stroke-width="6"/>
    ${stampText("JACKPOT", 0, -30, 18, "#ec3b2f", { under: "#1d1838" })}
    ${f.dice.map((_, i) => `<rect x="${(i - n / 2) * w + 4}" y="-20" width="${w - 8}" height="52" rx="8" fill="#fffaf0" stroke="#1d1838" stroke-width="4"/><text class="reel" x="${(i - n / 2 + 0.5) * w}" y="17" text-anchor="middle" font-family="Rubik Mono One" font-size="30" fill="#1d1838">?</text>`).join("")}</g></g>`, 2600);
  const reels = node ? [...node.querySelectorAll(".reel")] : [];
  sfx("chip");
  const spin = setInterval(() => reels.forEach((r) => { if (!r.dataset.stop) r.textContent = 1 + Math.floor(Math.random() * 6); }), 60);
  for (let i = 0; i < n; i++) { await wait(300); if (reels[i]) { reels[i].dataset.stop = 1; reels[i].textContent = f.dice[i]; } sfx("chip"); }
  clearInterval(spin);
  burst(f.r, f.hit ? "JACKPOT!" : "BUST!", f.hit ? "#ffc72c" : "#8d8f9c", -40);
  bits(f.r, f.hit ? "coin" : "puff", f.hit ? "#ffc72c" : "#b9bcc7", f.hit ? 14 : 9); sfx(f.hit ? "finish" : "trip"); await wait(700);
}
function freshV() {
  const race = S.race, v = { pos: {}, down: {}, gone: {}, were: {}, owner: {}, hogs: race.hogs.map((h) => ({ ...h })), twist: race.twist, stars: (race.stars ?? []).filter((s) => !s.by).map((s) => s.i), points: S.players.map((p) => p.points), cur: race.cur,
    goal: race.goal ?? FIN, tramps: [...(race.map?.tramps ?? [])], crumbled: [...(race.map?.crumbled ?? [])], traps: (race.traps ?? []).map((t) => ({ ...t })), specials: race.specials.map((s) => ({ ...s })), builds: {}, launch: null, objs: {} };
  for (const r of race.racers) { v.builds[r.key] = r.mem?.builds ?? 0; v.objs[r.key] = r.mem?.objs ?? []; v.pos[r.key] = r.pos; v.down[r.key] = r.tripped; v.gone[r.key] = r.status !== "racing"; v.were[r.key] = r.were; v.owner[r.key] = r.owner; }
  return v;
}
function mountBoard(animated) {
  const race = S.race;
  PATH = MABoard.path(race.board);
  V = freshV();
  if (animated) { // start from the line-up, then play the trail
    for (const r of race.racers) { V.pos[r.key] = 0; V.down[r.key] = false; V.gone[r.key] = false; V.were[r.key] = false; }
    V.hogs = []; V.twist = null; V.stars = (race.stars ?? []).map((s) => s.i); V.points = S.players.map((p, i) => p.points - (S.results.length > race.no ? S.results[race.no].earned[i] : 0));
    Object.assign(V, { goal: FIN, tramps: [], crumbled: [], traps: [], builds: {} });
  }
  $("#stage").innerHTML = `<div class="boardscroll" id="boardScroll"><div class="boardwrap" id="boardWrap"><div class="static" id="static"></div>
    <svg class="live" id="live" viewBox="0 0 ${MABoard.W} ${MABoard.H}" role="img" aria-label="${esc(META.boards[race.board].name)} race track">
      <defs><filter id="inkRough" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="6" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="3" xChannelSelector="R" yChannelSelector="G"/></filter></defs>
      <g id="hits">${PATH.map((p, i) => `<circle class="sp" data-i="${i}" cx="${p[0]}" cy="${p[1]}" r="${i === FIN ? 60 : 44}"/>`).join("")}</g>
      <g id="props"></g><g id="racers">${race.racers.map(racerEl).join("")}</g><g id="fxl"></g></svg>
    <div class="banner" id="banner" hidden></div></div></div>
    <div class="announce" id="announce" aria-live="polite"></div>
    <div class="zoombar"><button class="icon-btn" data-act="zoom" type="button">Zoom board</button></div>`;
  paintStatic(); drawProps(); layout(true);
  if (animated && race.turnNo <= 1) banner(`Race ${race.no + 1}: ${META.boards[race.board].name}`, `${race.racers.map((r) => R(r.id).name).join(" · ")}`, 2200);
}
// The printed board for the goal and special spaces on screen: redrawn when Scammer swaps the lines or U-Haul moves a space.
let painted = null;
const printKey = () => V.goal + ':' + V.specials.map((s) => s.i + s.kind).join();
function paintStatic() {
  const race = S.race, node = $("#static");
  if (!node) return;
  painted = printKey();
  node.innerHTML = MABoard.svg(race.board, { specials: V.specials, stars: race.stars, tint: race.tint, goal: V.goal });
}
function drawProps() {
  const race = S.race;
  $("#props").innerHTML = MABoard.mapProps(PATH, V) + flags() + race.specials.filter((s) => s.kind === "portal").map((s) => portalSvg(s)).join("") + twistProp() + starProps()
    + V.hogs.filter((h) => !h.rider).map((h) => `<g transform="translate(${PATH[h.pos][0] - 34} ${PATH[h.pos][1] + 22}) scale(.6)" stroke="#111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${MAArt.draw("hog").s}</g>`).join("");
}
function slots() {
  const by = {}, out = {};
  for (const r of S.race.racers) if (!V.gone[r.key]) (by[V.pos[r.key]] ??= []).push(r.key);
  for (const [p, keys] of Object.entries(by)) {
    const [x, y] = PATH[Math.min(+p, FIN)], n = keys.length, per = n > 8 ? 5 : 4, gap = n > 8 ? 34 : 40, rows = Math.ceil(n / per);
    keys.forEach((k, i) => { const row = Math.floor(i / per), w = Math.min(per, n - row * per); out[k] = { x: x + ((i % per) - (w - 1) / 2) * gap, y: y + 18 + row * 30 - (rows - 1) * 14 }; });
  }
  return out;
}
function layout(instant) {
  const at = slots(), host = $("#racers");
  if (!host) return;
  for (const r of S.race.racers) {
    const el = host.querySelector(`[data-key="${r.key}"]`), p = at[r.key];
    el.classList.toggle("gone", !!V.gone[r.key]); el.classList.toggle("down", !!V.down[r.key]); el.classList.toggle("cur", V.cur === r.key && !V.gone[r.key]);
    el.querySelector(".base").setAttribute("stroke", SEAT[V.owner[r.key]]); el.querySelector(".you path").setAttribute("fill", SEAT[V.owner[r.key]]);
    el.classList.toggle("mine", V.owner[r.key] === S.you);
    const hogs = V.hogs.filter((h) => h.rider === r.key).length;
    el.querySelector(".hogs").innerHTML = hogs ? MAArt.draw("hog").s : ""; el.querySelector(".hogs").setAttribute("stroke", "#111"); el.querySelector(".hogs").setAttribute("stroke-width", "3");
    el.querySelector(".lift").setAttribute("transform", hogs ? "translate(0 -34)" : "");
    const rk = el.querySelector(".rkt"), lit = V.launch === r.key, stage = lit ? "lit" : V.builds[r.key] || 0, here = Math.min(V.pos[r.key] ?? 0, FIN), ahead = PATH[Math.max(0, Math.min(FIN, here + (V.goal ? 1 : -1)))];
    const flip = lit && ahead && ahead[0] < PATH[here][0], key = lit ? `lit${V.launchN}${flip}` : String(stage);
    el.querySelector(".lift").setAttribute("transform", hogs ? "translate(0 -34)" : lit ? `translate(0 ${10 - 10 * RIDE[V.launchN]})` : "");
    if (r.id === "trini" && !V.were[r.key]) { const bd = el.querySelector(".bd"), id = MA_ART_PARTS.trini_ids(V.objs[r.key]); if (bd.dataset.art !== id) { bd.dataset.art = id; bd.innerHTML = MAArt.racer(id, { delay: (r.key.charCodeAt(1) % 7) / 7 }); } }
    if (rk.dataset.stage !== key) { rk.dataset.stage = key; rk.innerHTML = jasonProp(stage, V.launchN, flip); }
    if (!p) continue;
    if (instant) el.style.transition = "none";
    el.style.transform = `translate(${p.x}px,${p.y}px)`; el.dataset.y = p.y;
    if (instant) { el.getBoundingClientRect(); el.style.transition = ""; }
  }
  [...host.children].sort((a, b) => a.dataset.y - b.dataset.y).forEach((el) => host.append(el));
}
const xy = (key) => slots()[key] ?? { x: PATH[Math.min(V.pos[key] ?? 0, FIN)][0], y: PATH[Math.min(V.pos[key] ?? 0, FIN)][1] };
const el = (key) => $(`#racers [data-key="${key}"]`);
async function flash(node, cls, ms) { if (!node) return; node.classList.remove(cls); void node.getBoundingClientRect(); node.classList.add(cls); await wait(ms); node.classList.remove(cls); }
function burst(at, text, color = "#ff4fa0", dy = -150) {
  const p = typeof at === "string" ? xy(at) : at, lay = $("#fxl");
  if (!lay) return;
  lay.insertAdjacentHTML("beforeend", `<g class="fx" transform="translate(${p.x} ${Math.max(70, p.y + dy)})"><g>${MABoard.burst(0, 0, Math.min(170, text.length * 6.6 + 36), -6, color, text, text.length > 16 ? 14 : text.length > 10 ? 17 : 22)}</g></g>`);
  const node = lay.lastElementChild; setTimeout(() => node.remove(), pace(1150));
}
const BITS = {
  heart: '<path d="M0 6C-14 -4 -7 -14 0 -6C7 -14 14 -4 0 6Z"/>', star: `<polygon points="${MAArt.K.starPts(11, 4.6)}"/>`, drop: '<path d="M0 -12C7 -2 8 4 0 8C-8 4 -7 -2 0 -12Z"/>',
  zed: '<path d="M-7 -8h14l-14 16h14" fill="none" stroke-width="4"/>', spark: '<path d="M0 -12l3 9l9 3l-9 3l-3 9l-3 -9l-9 -3l9 -3z"/>', note: '<path d="M-4 8a5 4 0 1 1 0 -.1V-12l10 -3v5l-6 2z"/>',
  coin: '<circle r="9"/><path d="M0 -5v10" fill="none"/>', skull: '<path d="M-8 -2a8 8 0 1 1 16 0v5h-4v4h-8v-4h-4z"/><circle cx="-3" cy="-2" r="2" fill="#111" stroke="none"/><circle cx="3" cy="-2" r="2" fill="#111" stroke="none"/>',
  die: '<rect x="-9" y="-9" width="18" height="18" rx="4"/><circle r="2.4" fill="#111" stroke="none"/>', swirl: '<path d="M0 0a3 3 0 1 1 3 3a7 7 0 1 1 -7 -7a11 11 0 1 1 11 11" fill="none" stroke-width="4"/>',
  leaf: '<path d="M-10 6C-8 -8 4 -12 10 -8C10 4 0 10 -10 6Z"/>', bubble: '<circle r="8" fill-opacity=".5"/><circle cx="-3" cy="-3" r="2" fill="#fff" stroke="none"/>', bolt: '<path d="M2 -13l-9 14h6l-3 12l10 -15h-6z"/>', puff: '<circle cx="-5" cy="1" r="6"/><circle cx="5" cy="1" r="6"/><circle cy="-4" r="7"/>',
};
function bits(at, shape, color, n = 7) {
  const p = typeof at === "string" ? xy(at) : at, lay = $("#fxl");
  if (!lay || reduced) return;
  for (let k = 0; k < n; k++) {
    const a = (Math.PI * 2 * k) / n + Math.random() * 0.6, d = 50 + Math.random() * 50;
    lay.insertAdjacentHTML("beforeend", `<g transform="translate(${p.x} ${p.y - 50})"><g class="bit" style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d - 30).toFixed(0)}px;--rot:${(Math.random() * 300 - 150).toFixed(0)}deg" fill="${color}" stroke="#1d1838" stroke-width="2.5" stroke-linejoin="round">${BITS[shape]}</g></g>`);
    const node = lay.lastElementChild; setTimeout(() => node.remove(), pace(820));
  }
}
// Board effects act out their theme on the square itself: a root whips up, the sun breaks through, a living tree swings.
const SCENES = {
  root: '<path d="M-46 26Q-30 -34 -6 -6Q14 16 30 -30Q36 -46 22 -52" fill="none" stroke="#1d1838" stroke-width="18" stroke-linecap="round"/><path d="M-46 26Q-30 -34 -6 -6Q14 16 30 -30Q36 -46 22 -52" fill="none" stroke="#a5653d" stroke-width="10" stroke-linecap="round"/>',
  sun: `<polygon points="-18,-230 18,-230 64,34 -64,34" fill="#ffe66b" opacity=".55"/><g transform="translate(0 -230)"><polygon points="${MAArt.K.starPts(52, 30, 10)}" fill="#ffd23f" stroke="#1d1838" stroke-width="4"/><circle r="24" fill="#fff3a0"/></g>`,
  tree: '<path d="M96 -70Q40 -84 6 -40" fill="none" stroke="#1d1838" stroke-width="26" stroke-linecap="round"/><path d="M96 -70Q40 -84 6 -40" fill="none" stroke="#7d4a33" stroke-width="16" stroke-linecap="round"/><circle cx="4" cy="-38" r="17" fill="#7d4a33" stroke="#1d1838" stroke-width="5"/>',
  red: '<circle r="52" fill="none" stroke="#ec3b2f" stroke-width="12"/><path d="M-34 -34L34 34" stroke="#ec3b2f" stroke-width="12" stroke-linecap="round"/>',
  blue: '<path d="M-40 10Q0 -90 40 10" fill="none" stroke="#2f5fe0" stroke-width="10" stroke-linecap="round" stroke-dasharray="4 18"/>',
  mud: '<path d="M-58 10c-6 -24 22 -30 30 -18c8 -26 44 -18 38 6c20 -10 40 8 24 24c10 16 -14 28 -30 16c-10 14 -40 12 -44 -2c-20 6 -34 -12 -18 -26z" fill="#6b3d1a" stroke="#1d1838" stroke-width="5"/><circle cx="-70" cy="-30" r="9" fill="#6b3d1a" stroke="#1d1838" stroke-width="4"/><circle cx="64" cy="-34" r="7" fill="#6b3d1a" stroke="#1d1838" stroke-width="4"/>',
};
function scene(kind, p) {
  const lay = $("#fxl");
  if (!lay || !SCENES[kind]) return;
  lay.insertAdjacentHTML("beforeend", `<g class="fx" transform="translate(${p[0]} ${p[1]})"><g>${SCENES[kind]}</g></g>`);
  const node = lay.lastElementChild; setTimeout(() => node.remove(), pace(1150));
}
function banner(title, text, ms = 2000) {
  const b = $("#banner");
  if (!b) return;
  b.innerHTML = `<div><h2>${esc(title)}</h2><p>${esc(text)}</p></div>`; b.hidden = false;
  clearTimeout(bannerT); bannerT = setTimeout(() => { b.hidden = true; }, reduced ? ms : pace(ms));
}
// A line across the middle of the board for every client. Lines stack (newest last) and fade on their own.
function announce(html, cls = "", owner = null) {
  const box = $("#announce"), sc = $("#boardScroll");
  if (!box || !sc) return;
  box.style.top = sc.offsetTop + sc.offsetHeight / 2 + "px";
  const line = document.createElement("div");
  line.className = "ann " + cls; line.innerHTML = html; line.style.setProperty("--seat", SEAT[owner] ?? "#1d1838");
  const ms = (ANNOUNCE_MS * SLOW) / (reduced ? SLOW : speed);
  line.style.setProperty("--life", ms + "ms");
  box.append(line);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => line.remove(), ms);
}
function seedOf(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; }
// The Machi Koro 2 throw (public/die.js), in the roller's seat colour, bouncing inside the board.
// Every client derives the same seed from the event, so everyone sees the same throw.
async function throwDie(f) {
  const wrap = $("#boardWrap"), owner = V.owner[f.r] ?? racer(f.r)?.owner ?? 0, seed = seedOf(`${S.code}:${S.race.no}:${f.q}`);
  const flight = reduced ? 0 : pace((3000 + (seed % 2001)) / SLOW);
  // Dicey Dunes throws the whole doubled pool; the dice that were not kept land dimmed.
  const keep = [...f.dice], faces = (f.pool ?? f.dice).map((v) => { const k = keep.indexOf(v); if (k >= 0) keep.splice(k, 1); return { v, dim: !!f.void || (!!f.pool && k < 0) }; });
  if (wrap) MADie.throwDice(wrap, { dice: faces.map(({ v, dim }) => ({ face: v, base: SEAT[owner], pip: PIP[owner], dim })), seed, duration: flight, rest: reduced ? DIE_REST : pace(DIE_REST / SLOW), margin: 12, label: `${rname(f.r)} rolled ${f.dice.join(", ")}` });
  await new Promise((r) => setTimeout(r, flight));
  announce(`<b>${MAAnnounce.rollLine(f, (k) => owned(k))}</b>`, "roll", owner);
  await wait(f.void ? 240 : 320);
}
function powerNews(f) {
  const h = heard.get(f.q);
  if (!h) return;
  heard.delete(f.q);
  const what = MAAnnounce.sentence(h, (k, o) => owned(k, o));
  announce(`<b>${owned(h.r, h.owner)} · ${esc(R(f.p).power.replace(/[.!]+$/, ""))}!</b><span>${what.charAt(0).toUpperCase() + what.slice(1)}.</span>`, "power", h.owner);
}
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dieSvg = (v) => `<svg viewBox="0 0 30 30">${(PIPS[v] ?? []).map((k) => `<circle cx="${7 + (k % 3) * 8}" cy="${7 + Math.floor(k / 3) * 8}" r="3" fill="var(--pip, #1d1838)"/>`).join("")}</svg>`;

// Each power gets its own burst (its printed name), colour, confetti shape and body move.
const MOVES = ["shake", "spin", "grow", "jump", "wiggle", "flash", "squash", "stretch", "tilt", "pulse", "nod", "flip"];
const LOOK = { alchemist: "coin #ffc72c", babayaga: "leaf #1faa59", banana: "star #ffc72c", bigbaby: "heart #ff4fa0", blimp: "puff #b9bcc7", centaur: "bolt #ff7b1c", cheerleader: "star #ec3b2f", coach: "note #2f5fe0", copycat: "swirl #ff7b1c",
  dicemonger: "die #ec3b2f", duelist: "spark #2f5fe0", egg: "puff #fff4dc", flipflop: "swirl #ff7b1c", genius: "bolt #ffc72c", gunk: "drop #3be04a", hare: "zed #2f5fe0", heckler: "note #ec3b2f", hypnotist: "swirl #7a3fe0", inchworm: "leaf #b6f03c",
  lackey: "star #b9bcc7", leaptoad: "drop #1faa59", longlegs: "spark #3be04a", loveableloser: "heart #2f5fe0", magician: "star #7a3fe0", mastermind: "bolt #7a3fe0", mouth: "heart #ec3b2f", partyanimal: "note #ff4fa0", rocketscientist: "spark #ff7b1c",
  romantic: "heart #ff4fa0", scoocher: "puff #ff7b1c", sisyphus: "puff #8d8f9c", skipper: "drop #2f5fe0", stickler: "bolt #ec3b2f", suckerfish: "bubble #3fd6ff", thirdwheel: "swirl #ffc72c", twin: "star #13b3a8", bitemark: "skull #9a5a2b",
  blunderdog: "star #2f5fe0", cheatah: "die #ffc72c", critic: "note #7a3fe0", diva: "note #ff4fa0", doppelgangster: "skull #232a8c", gloth: "zed #7a3fe0", hogknight: "star #b9bcc7", hopfrog: "drop #1faa59", hotel: "coin #ec3b2f", icarus: "puff #ff7b1c",
  kingtripper: "coin #ffc72c", kraken: "bubble #7a3fe0", lesaboteur: "bolt #1d1838", magicalathlete: "star #3fd6ff", mole: "puff #9a5a2b", mrdiceguy: "die #fffaf0", mush: "bubble #ec3b2f", nemesis: "bolt #7a3fe0", nepobaby: "coin #ffc72c", null: "swirl #ff2e88",
  overtaker: "skull #1d1838", partypooper: "drop #8d8f9c", penguin: "drop #3fd6ff", rerunner: "swirl #ff7b1c", showoff: "spark #ffc72c", soulmate: "heart #ec3b2f", speeddemon: "spark #ec3b2f", spoilsport: "drop #ffc72c", stepdad: "heart #2f5fe0",
  streaker: "star #ff4fa0", stunner: "spark #ff4fa0", switcharoo: "swirl #ff7b1c", tail: "leaf #13b3a8", thehose: "drop #3fd6ff", understudy: "note #ec3b2f",
  scammer: "note #ffc72c", procrastinator: "zed #b4a6ff", ghost: "puff #fffaf0", paramedic: "heart #ec3b2f", shadow: "puff #232a8c", closer: "spark #7a3fe0", auctioneer: "coin #ffc72c",
  rubberbandit: "bolt #ff4fa0", conductor: "note #1faa59", professor: "bolt #2f5fe0", trapper: "star #8d8f9c", snowball: "puff #3fd6ff", mirrorball: "spark #b4a6ff", anchor: "skull #2f5fe0", jellyfish: "bubble #3fb4f0", uhaul: "star #ff7b1c", tumbleweed: "puff #c08a3e",
  bingocaller: "coin #ff4fa0", engineer: "bolt #ff7b1c", gambler: "die #1faa59", grandfatherclock: "swirl #ff7b1c", jackpot: "coin #ffc72c", chauffeur: "star #1d1838",
  crashtestdummy: "star #ffc72c", tolltroll: "coin #1faa59", taxcollector: "coin #13b3a8", swapmeet: "swirl #ff4fa0",
  pharmacist: "drop #13b3a8", traveler: "leaf #1faa59", taunter: "heart #1d1838", prosecutor: "bolt #7a3fe0" };
const look = (p) => { const [shape, color] = (LOOK[p] ?? "star #ff4fa0").split(" "); return { shape, color, move: MOVES[Object.keys(META.racers).indexOf(p) % MOVES.length] }; };

// ---------- playing the event trail ----------
async function pump() {
  busy = true;
  // Scores on screen start from before the queued chip changes and catch up as each one plays.
  V.points = S.players.map((p, i) => p.points - queue.reduce((t, f) => t + (f.t === "pts" && f.owner === i ? f.n : 0), 0));
  renderSide();
  while (queue.length) { const f = queue.shift(); try { await play(f); } catch (e) { console.error(e); } }
  busy = false; settle();
}
function settle() {
  if (!S.race || !$("#live")) return;
  V = freshV(); if (printKey() !== painted) paintStatic(); drawProps(); layout(); renderSide();
  if (S.phase === "results") showResults();
}
async function hopTo(keys, pos, back) {
  for (const k of keys) V.pos[k] = pos;
  layout(); sfx(back ? "back" : "hop");
  for (const k of keys) flash(el(k), "hop", 260);
  await wait(235);
}
// A long arc across the board (trampoline bounces): the token slides while its body jumps.
async function flyTo(key, to, ms, cls = "fly") {
  const n = el(key);
  V.pos[key] = Math.min(to, FIN);
  if (!n) { layout(); return; }
  n.style.setProperty("--fly", pace(ms) + "ms"); n.style.transition = `transform ${pace(ms)}ms cubic-bezier(.35,.1,.35,1)`; n.classList.add(cls);
  layout(); sfx("hop"); await wait(ms);
  n.style.transition = ""; n.classList.remove(cls);
}
const sqXY = (i) => ({ x: PATH[i][0], y: PATH[i][1] });
// A throwaway SVG on the effects layer that removes itself.
function fxSvg(html, ms = 1200) {
  const lay = $("#fxl");
  if (!lay) return null;
  lay.insertAdjacentHTML("beforeend", html);
  const node = lay.lastElementChild; setTimeout(() => node.remove(), pace(ms));
  return node;
}
// A dashed arc between two points: the magnet's pull and the gulch shove.
function arc(a, b, color, cls) {
  const mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - 90 - Math.abs(a.x - b.x) * 0.12;
  return fxSvg(`<g class="${cls}"><path d="M${a.x} ${a.y - 50}Q${mx} ${my} ${b.x} ${b.y - 50}" fill="none" stroke="#1d1838" stroke-width="13" stroke-linecap="round"/>
    <path d="M${a.x} ${a.y - 50}Q${mx} ${my} ${b.x} ${b.y - 50}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 12"/></g>`, 1100);
}
// Scammer's shout: a speech bubble, then the START and FINISH plates swap ends and the board is reprinted.
async function scam(f) {
  const p = xy(f.r), x = Math.max(260, Math.min(MABoard.W - 260, p.x)), y = Math.max(150, p.y - 200);
  sfx("scam"); flash(el(f.r), "pw-jump", 600);
  fxSvg(`<g class="shout" transform="translate(${x} ${y})"><g><path d="M-235 -70h470a26 26 0 0 1 26 26v88a26 26 0 0 1 -26 26h-${Math.max(0, 200 - (p.x - x))}l-30 60l-6 -60h-434a26 26 0 0 1 -26 -26v-88a26 26 0 0 1 26 -26z" fill="#1d1838" transform="translate(8 7)"/>
    <path d="M-235 -70h470a26 26 0 0 1 26 26v88a26 26 0 0 1 -26 26h-${Math.max(0, 200 - (p.x - x))}l-30 60l-6 -60h-434a26 26 0 0 1 -26 -26v-88a26 26 0 0 1 26 -26z" fill="#fffaf0" stroke="#1d1838" stroke-width="6" stroke-linejoin="round"/>
    ${stampText("WAIT, THOSE AREN'T", 0, -14, 32, "#ff4fa0", { under: "#1d1838" })}${stampText("THE RULES!", 0, 34, 40, "#ff4fa0", { under: "#1d1838" })}</g></g>`, 2600);
  await wait(1100);
  const a = sqXY(0), b = sqXY(FIN), plate = (t, fill, ink) => `<g>${MABoard.prn('<rect x="-74" y="-26" width="148" height="52" rx="10"/>', fill, { under: "#1d1838" })}${stampText(t, 0, 11, 26, ink, { under: null })}</g>`;
  const tags = fxSvg(`<g class="swap">${[[a, b, plate("START", "#ffc72c", "#1d1838")], [b, a, plate("FINISH", "#ec3b2f", "#fffaf0")]].map(([from, to, body], k) =>
    `<g class="endtag" style="--x0:${from.x}px;--y0:${from.y - 80}px;--x1:${to.x}px;--y1:${to.y - 80}px;--lift:${k ? 160 : -160}px">${body}</g>`).join("")}</g>`, 1900);
  void tags?.getBoundingClientRect();
  tags?.classList.add("go");
  await wait(900);
  V.goal = f.goal; paintStatic(); drawProps(); flash($("#static"), "reprint", 500);
  banner("Wait, those aren't the rules!", "Start and Finish swap. Every racer now runs back toward square 0.", 2600);
  await wait(700);
}
// A puff of rocket flame left on the square Melara just blasted off.
function flame(p) {
  fxSvg(`<g transform="translate(${p.x} ${p.y - 24})"><g class="flame"><circle r="30" fill="#ff7b1c" stroke="#1d1838" stroke-width="4"/><circle cx="-14" cy="8" r="18" fill="#ffc72c"/><circle cx="12" cy="-6" r="14" fill="#fff4a8"/></g></g>`, 1000);
}
// A speech-bubble shout above a racer (Richard's objection, Sofia's L, the Pharmacist's closed sign).
function shout(p, body, ms = 2200) {
  const x = Math.max(160, Math.min(MABoard.W - 160, p.x)), y = Math.max(120, p.y - 190);
  fxSvg(`<g class="shout" transform="translate(${x} ${y})"><g>${body}</g></g>`, ms);
}
const bubble = (w, h, fill = "#fffaf0") => `<rect x="${-w / 2 + 7}" y="${-h / 2 + 6}" width="${w}" height="${h}" rx="22" fill="#1d1838"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="22" fill="${fill}" stroke="#1d1838" stroke-width="6"/><path d="M-18 ${h / 2 - 3}l14 34l18 -34z" fill="${fill}" stroke="#1d1838" stroke-width="6" stroke-linejoin="round"/>`;
// The Pharmacist is short-staffed: the pharmacy shuts and every other racer is shoved back 3 (the moves follow).
async function shortStaffed(f) {
  sfx("gavel"); shout(xy(f.r), bubble(260, 84) + stampText("CLOSED!", 0, 16, 40, "#ec3b2f", { under: "#1d1838" }), 2000);
  fxSvg(`<g class="ripple" transform="translate(${xy(f.r).x} ${xy(f.r).y - 40})"><circle r="90" fill="none" stroke="#13b3a8" stroke-width="12"/></g>`, 900);
  for (const r of S.race.racers) if (r.key !== f.r && !V.gone[r.key]) flash(el(r.key), "bumped", 420);
  await wait(760);
}
// Sofia's LOOOOOOSER: an L on the forehead of whoever is alone in last (or a gulp when it is her).
async function taunt(f) {
  sfx("taunt");
  if (f.x === f.r) { burst(f.r, "WAIT, I'M LAST?!", "#1d1838"); flash(el(f.r), "pw-shake", 600); }
  else { shout(xy(f.x), bubble(170, 120, "#b6f03c") + stampText("L", 0, 34, 92, "#1d1838", { under: "#fffaf0" }), 1800); burst(f.r, "LOOOOOOOSERRR", "#1d1838", -200); flash(el(f.x), "pw-nod", 600); }
  await wait(620);
}
// Anchor hooks a racer: the anchor flies along its chain and bites; a tow pulls the chain taut and drags Anchor along.
const ANCHOR = `<g stroke="#1d1838" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"><circle cy="-24" r="6" fill="#fffaf0"/><path d="M0 -18V16M-11 -10H11"/><path d="M-19 0q3 17 19 17q16 0 19 -17" /><path d="M-19 0l-5 8M-19 0l8 2M19 0l5 8M19 0l-8 2"/></g><g stroke="#8d8f9c" stroke-width="2" fill="none" stroke-linecap="round"><path d="M0 -18V16M-11 -10H11M-19 0q3 17 19 17q16 0 19 -17"/></g>`;
const chain = (a, b, sag) => `M${a.x} ${a.y - 30}Q${(a.x + b.x) / 2} ${Math.min(a.y, b.y) - 30 - sag} ${b.x} ${b.y - 30}`;
async function anchorThrow(f) {
  const a = xy(f.r), b = xy(f.x), d = chain(a, b, 120), t = pace(700) / 1000;
  sfx("chip"); flash(el(f.r), "pw-squash", 400); burst(f.r, "YOU'RE COMING WITH ME!", "#2f5fe0");
  fxSvg(`<g><path d="${d}" fill="none" stroke="#1d1838" stroke-width="7" stroke-dasharray="10 8" pathLength="100" class="chainline"/><path d="${d}" fill="none" stroke="#b9bcc7" stroke-width="3" stroke-dasharray="10 8" pathLength="100" class="chainline"/>
    <g><animateMotion dur="${t}s" fill="freeze" path="${d}"/><g><animateTransform attributeName="transform" type="rotate" from="-200" to="0" dur="${t}s" fill="freeze"/>${ANCHOR}</g></g></g>`, 1500);
  await wait(700); sfx("trip"); flash(el(f.x), "pw-shake", 500); bits(f.x, "star", "#3fd6ff", 5); burst(f.x, "HOOKED!", "#2f5fe0", -110); await wait(520);
}
async function anchorTow(f) {
  const a = xy(f.r), b = xy(f.x);
  sfx("pow"); burst(f.r, `TOWED ${f.n > 0 ? "+" : ""}${f.n}`, "#2f5fe0");
  fxSvg(`<g><path d="${chain(a, b, 20)}" fill="none" stroke="#1d1838" stroke-width="7" stroke-dasharray="10 8" class="taut"/><path d="${chain(a, b, 20)}" fill="none" stroke="#b9bcc7" stroke-width="3" stroke-dasharray="10 8" class="taut"/><g transform="translate(${b.x} ${b.y - 30}) scale(.8)">${ANCHOR}</g></g>`, 1100);
  flash(el(f.r), "pw-jump", 500); await wait(560);
}
// Bui rings its bell and rides a sea current to the midpoint, floating up and bobbing down, trailing bubbles.
async function drift(f) {
  sfx("chip"); burst(f.r, "DING DING!", "#ffc72c"); flash(el(f.r), "pw-shake", 500); await wait(520);
  sfx("warp"); burst(f.r, "GO WITH THE FLOW!", "#2f8fd8"); bits(f.r, "bubble", "#bfe9ff", 6);
  arc(xy(f.r), sqXY(Math.min(f.to, FIN)), "#3fb4f0", "current");
  await wait(300); await flyTo(f.r, f.to, 1300, "drift"); bits(f.r, "bubble", "#bfe9ff", 5); await wait(200);
}
// U-Haul's cargo: the space's tile peels off the board and rises into the truck, or falls out of it and thunks
// onto the square. repaint redraws the board, before the lift so the square is empty, after the drop lands.
const CRATE = '<g stroke="#1d1838" stroke-width="3" stroke-linejoin="round"><rect x="-26" y="-6" width="52" height="16" rx="4" fill="#14328f"/><rect x="-26" y="-12" width="52" height="16" rx="4" fill="#2f5fe0"/><polygon points="0,-10 2,-6 6,-6 3,-3 4,1 0,-1 -4,1 -3,-3 -6,-6 -2,-6" fill="#ffc72c" stroke-width="1.5"/></g>';
async function haul(f, repaint) {
  const s = sqXY(f.at);
  if (f.up) repaint();
  sfx(f.up ? "chip" : "build"); flash(el(f.r), "pw-squash", 400);
  fxSvg(`<g transform="translate(${s.x} ${s.y})"><g class="${f.up ? "cargoup" : "cargodown"}">${CRATE}</g></g>`, 900);
  burst(f.r, f.up ? "LOADED UP!" : "MOVE IT!", "#ff7b1c");
  await wait(f.up ? 620 : 520);
  if (!f.up) { repaint(); sfx("trip"); flash(el(f.r), "pw-jump", 400); bits({ x: s.x, y: s.y + 40 }, "puff", "#d8c39a", 6); burst(f.r, "DROPPED OFF!", "#ff7b1c", -150); await wait(420); }
}
// Tumbla: a gust blows in from behind, and Tumbla spins around to roll forward instead.
async function tumble(f) {
  const p = xy(f.r), here = Math.min(V.pos[f.r] ?? 0, FIN), next = PATH[Math.max(0, Math.min(FIN, here + (V.goal ? 1 : -1)))], dir = next && next[0] < PATH[here][0] ? -1 : 1;
  sfx("pow");
  fxSvg(`<g transform="translate(${p.x} ${p.y - 50}) scale(${dir} 1)"><g class="gust" fill="none" stroke-linecap="round"><path d="M-170 -30h70q16 0 16 -14q0 -12 -12 -12M-190 0h96M-160 30h60q14 0 14 12q0 10 -10 10" stroke="#1d1838" stroke-width="9"/><path d="M-170 -30h70q16 0 16 -14q0 -12 -12 -12M-190 0h96M-160 30h60q14 0 14 12q0 10 -10 10" stroke="#e8f4ff" stroke-width="4"/></g></g>`, 900);
  await wait(260); flash(el(f.r), "pw-spin", 600); bits(f.r, "puff", "#d8c39a", 7);
  burst(f.r, `BLOWN FORWARD +${f.n}!`, "#c08a3e"); await wait(520);
}
// Richard's OBJECTION!: the bubble, then the verdict with both dice side by side.
async function objection(f) {
  sfx("gavel"); flash(el(f.r), "pw-jump", 600);
  shout(xy(f.r), bubble(330, 90) + stampText("OBJECTION!", 0, 15, 40, "#7a3fe0", { under: "#1d1838" }), 2400);
  await wait(500);
  burst(f.x, `ROLLED ${f.was}, REROLL ${f.now}${f.trip ? ": TRIPS" : ": OVERRULED"}`, f.trip ? "#ec3b2f" : "#8d8f9c", -205);
  announce(`<b>${owned(f.r)} · OBJECTION!</b><span>${owned(f.x)} rolled ${f.was}, objection reroll ${f.now}: ${f.trip ? "lower, so they trip after moving" : "not lower, so no trip"}.</span>`, "power", V.owner[f.r]);
  await wait(700);
}
async function play(f) {
  const name = f.r ? rname(f.r) : "";
  switch (f.t) {
    case "turn": V.cur = f.r; V.launch = null; layout(); if (V.owner[f.r] === S.you) sfx("turn"); await wait(180); break;
    case "dice": if (f.why === "objection") f.was = queue.find((e) => e.t === "objection")?.was; sfx("roll"); await throwDie(f); break;
    case "power": { powerNews(f); const L = look(f.p), label = R(f.p).power.replace(/[.!]+$/, "") + (f.d ? ` ${f.d > 0 ? "+" : ""}${f.d}` : "") + "!"; sfx("pow"); burst(f.r, label, L.color); bits(f.r, L.shape, L.color); flash(el(f.r), "pw-" + L.move, 600); if (f.p === "flipflop") flash(el(f.r), "flop", 500); await wait(520); break; }
    case "move": {
      const keys = [f.r, ...(f.riders ?? [])], back = f.path[0] < f.from;
      if (f.src === "bounce") { await flyTo(f.r, f.path.at(-1), 520); break; }
      if (f.src === "tramp") { await flyTo(f.r, f.path.at(-1), 420); break; }
      if (f.src === "shortstaff") burst(f.r, "-3", "#13b3a8", -170);
      // Melara's launch leaves a flame trail on every square the rocket blasts through.
      const lit = V.launch === f.r && f.main;
      for (const p of f.path) { const from = xy(f.r); await hopTo(keys, Math.min(p, FIN), back); if (lit) flame(from); }
      if (lit) { V.launch = null; layout(); }
      break;
    }
    case "warp": {
      if (f.src === "mystery") { await flyTo(f.r, f.to, 1100); break; }
      if (f.src === "jellyfish") { await drift(f); break; }
      // A fall into a canyon hole already sank the racer; it pops back up on the Start.
      const n = el(f.r), cls = f.src === "canyon" ? "fall" : "warp";
      if (cls === "warp") { sfx("warp"); n?.classList.add("warp"); await wait(230); }
      if (f.src === "shadow") bits(f.r, "puff", "#232a8c", 6);
      V.pos[f.r] = f.to; layout(true); n?.classList.remove(cls); await wait(260); break;
    }
    case "swap": { const a = el(f.a), b = el(f.b); sfx("warp"); a?.classList.add("warp"); b?.classList.add("warp"); await wait(240); V.pos[f.a] = f.pa; V.pos[f.b] = f.pb; layout(true); a?.classList.remove("warp"); b?.classList.remove("warp"); if (f.src === "twist") burst(f.a, "ALL TANGLED UP!", "#ff4fa0"); await wait(300); break; }
    case "bump": flash(el(f.by), "huge", 500); flash(el(f.r), "bumped", 420); V.pos[f.r] = f.to; layout(); sfx("back"); await wait(430); break;
    case "special": {
      const C = { root: ["TRIP!", "#ff7b1c", "leaf"], sun: [`+${f.n}`, "#ffc72c", "spark"], tree: [`${f.n}`, "#7a3fe0", "leaf"], red: ["RED MEANS STOP!", "#ec3b2f", "bolt"], blue: ["BLUE BOUNCE!", "#2f5fe0", "drop"] }[f.kind];
      scene(f.kind, PATH[f.at]); burst(f.r, C[0], C[1]); bits(f.r, C[2], C[1]); flash(el(f.r), f.kind === "sun" || f.kind === "blue" ? "pw-jump" : "pw-shake", 500); await wait(430); break;
    }
    case "portal": { const n = el(f.r), a = $(`.portal[data-i="${f.from}"]`), b = $(`.portal[data-i="${f.to}"]`); sfx("warp"); a?.classList.add("zap"); b?.classList.add("zap"); burst(f.r, "ZWOOP!", MABoard.PAIR[f.pair].c); n?.classList.add("warp"); await wait(420); V.pos[f.r] = f.to; layout(true); n?.classList.remove("warp"); await wait(420); a?.classList.remove("zap"); b?.classList.remove("zap"); break; }
    case "star": { const n = $(`.bstar[data-i="${f.at}"]`); n?.classList.add("grab"); burst(f.r, "STAR!", "#ffc72c"); for (const c of ["#ffc72c", "#fffaf0"]) bits(f.r, "star", c, 6); await wait(420); V.stars = V.stars.filter((i) => i !== f.at); drawProps(); break; }
    case "twist": V.twist = f.id; drawProps(); sfx("card"); flash($(".twistprop"), "flip", 900); banner("Twist! " + META.twists[f.id].name, META.twists[f.id].text, 3200); await wait(2400); break;
    case "spin": burst({ x: PATH[0][0], y: PATH[0][1] }, `SPINNER SAYS ${f.c.toUpperCase()}`, MABoard.INK[f.c], -70); if (f.hit) { await wait(300); burst(f.r, "+2!", MABoard.INK[f.c]); } await wait(420); break;
    case "trip": V.down[f.r] = true; layout(); sfx("trip"); if (f.src === "launch") { flash(el(f.r), "flat", 700); bits(f.r, "puff", "#b9bcc7", 6); }
      if (!["root", "red", "trap"].includes(f.src)) burst(f.r, { launch: "RUN OVER!", objection: "SUSTAINED! TRIP" }[f.src] ?? "TRIP!", "#ff7b1c"); bits(f.r, "star", "#ffc72c", 5); await wait(380); break;
    case "recover": V.down[f.r] = false; layout(); await wait(220); break;
    case "out": sfx("out"); burst(f.r, f.src === "dive" ? "TAKES A DIVE!" : "OUT!", "#1d1838"); bits(f.r, "puff", "#b9bcc7", 9); await wait(380); V.gone[f.r] = true; layout(); await wait(240); break;
    case "finish": sfx("finish"); burst(f.r, f.place === 1 ? "1ST! GOLD" : "2ND! SILVER", f.place === 1 ? "#ffc72c" : "#b9bcc7"); for (const c of ["#ff4fa0", "#3fd6ff", "#ffc72c"]) bits(f.r, "star", c, 6); await wait(700); V.gone[f.r] = true; layout(); await wait(200); break;
    case "pts": { V.points[f.owner] += f.n; sfx("chip"); if (f.r && !V.gone[f.r]) burst(f.r, `${f.n > 0 ? "+" : ""}${f.n} ${Math.abs(f.n) === 1 ? "POINT" : "POINTS"}`, f.n > 0 ? "#1faa59" : "#ec3b2f", -205); renderPlayers(); const n = $(`#players li[data-i="${f.owner}"] .pts`); n?.classList.add("pop"); await wait(380); break; }
    case "nomove": if (f.why === "gulch" || f.why === "shortstaff") break; burst(f.r, { skip: "NAP TIME", caught: "CAUGHT!", build: "UNDER CONSTRUCTION", late: "I'LL DO IT LATER" }[f.why] ?? "NO MOVE", "#8d8f9c"); await wait(360); break;
    case "scam": await scam(f); break;
    case "immune": burst(f.r, "UNTOUCHABLE!", "#b4a6ff"); flash(el(f.r), "pw-flash", 600); await wait(420); break;
    case "tramp": V.tramps.push(f.at); drawProps(); sfx("click"); flash($(`.tramp[data-i="${f.at}"]`), "appear", 500); await wait(300); break;
    case "bounce":
      sfx("bounce");
      if (f.kind === "mystery") {
        fxSvg(`<g class="ripple" transform="translate(${PATH[f.at][0]} ${PATH[f.at][1]})"><circle r="80" fill="none" stroke="#ffc72c" stroke-width="10"/></g>`, 900);
        burst(f.r, f.d <= 3 ? `${f.d}: BACK TO START!` : `${f.d}: BOING TO ${f.to}!`, "#7a3fe0"); bits(f.r, "star", "#ffc72c", 8);
      } else { flash($(`.tramp[data-i="${f.at}"]`), "boing", 500); burst(f.r, f.chain > 1 ? `BOING x${f.chain}!` : "BOING!", "#3fd6ff"); }
      flash(el(f.r), "pw-squash", 400); await wait(380); break;
    case "mud": sfx("squelch"); scene("mud", PATH[f.at]); burst(f.r, "SPLAT! STUCK", "#7a4a22"); bits(f.r, "drop", "#7a4a22", 9); flash(el(f.r), "pw-squash", 600); await wait(520); break;
    case "crumble": V.crumbled.push(f.at); drawProps(); sfx("crumble"); flash($(`.hole[data-i="${f.at}"]`), "collapse", 700); bits(sqXY(f.at), "puff", "#c08a62", 8); await wait(520); break;
    case "fall": sfx("fall"); burst(f.r, "AAAAAH!", "#2a120a"); el(f.r)?.classList.add("fall"); await wait(700); break;
    case "terrain": {
      const [text, color, shape] = { oasis: ["OASIS! DOUBLE DICE, KEEP BEST", "#13b3a8", "drop"], dune: ["DUNE! DOUBLE DICE, KEEP WORST", "#c98a2e", "puff"], gulch: ["GULCH! ROLL TO GRIEF", "#7a3fe0", "skull"] }[f.kind] ?? ["", "#1d1838", "star"];
      burst(f.r, text, color); bits(f.r, shape, color, 6); await wait(480); break;
    }
    case "gulch": sfx("pow"); arc(xy(f.r), xy(f.x), "#b6f03c", "shove"); burst(f.x, `SHOVED BACK ${f.n}!`, "#ff4fa0"); flash(el(f.x), "bumped", 420); await wait(560); break;
    case "magnet": sfx("magnet"); arc(xy(f.r), xy(f.x), "#ec3b2f", "pull"); fxSvg(`<g transform="translate(${xy(f.r).x} ${Math.max(70, xy(f.r).y - 140)})"><g class="magpop">${MABoard.magnetIcon(0, 0, 1, f.dir > 0 ? 90 : -90)}</g></g>`, 900); flash(el(f.r), "pw-tilt", 500); await wait(460); break;
    case "round": if (S.race.board === "magneticMeadows") { burst({ x: MABoard.W / 2, y: 560 }, `ROUND ${f.n}: MAGNETS ON!`, "#ec3b2f", 0); sfx("magnet"); await wait(500); } break;
    case "trap": V.traps = V.traps.filter((t) => t.by !== f.r).concat({ i: f.at, by: f.r }); drawProps(); sfx("trap"); flash($(`.trap[data-i="${f.at}"]`), "appear", 500); burst(f.r, "TRAP SET!", "#8d8f9c"); await wait(420); break;
    case "snap": { const n = $(`.trap[data-i="${f.at}"]`); sfx("snap"); n?.classList.add("snap"); burst(f.r, "SNAP!", "#ec3b2f"); bits(f.r, "star", "#ffc72c", 5); await wait(480); V.traps = V.traps.filter((t) => t.i !== f.at); drawProps(); break; }
    case "build": await buildRocket(f); break;
    case "launch": V.builds[f.r] = 0; V.launch = f.r; V.launchN = f.n; layout(); sfx("launch"); burst(f.r, `LIFTOFF! +${f.d}`, "#ff7b1c"); bits(f.r, "puff", "#b9bcc7", 9); flame(xy(f.r)); await wait(640); break;
    case "shortstaff": await shortStaffed(f); break;
    case "stash": V.objs[f.r] = f.objs; layout(); sfx("chip"); flash(el(f.r), "pw-squash", 400); burst(f.r, "HEY! THAT'S MINE!", "#ff4fa0"); await wait(560); break;
    case "unstash": V.objs[f.r] = []; layout(); sfx("pow"); burst(f.r, `FINE, TAKE THEM! +${f.d}`, "#ff4fa0"); bits(f.r, "heart", "#ff7fb6", 6); await wait(520); break;
    case "sixes": sfx("chip"); burst(f.r, `SIX ${f.n} OF 3`, "#ec3b2f"); await wait(460); break;
    case "hate": sfx("taunt"); burst(f.r, "BOOOO!", "#7a3fe0"); shout(xy(f.x), bubble(200, 96) + stampText("BOO!", 0, 18, 46, "#7a3fe0", { under: "#1d1838" }), 1500); await wait(520); break;
    case "anchor": await anchorThrow(f); break;
    case "tow": await anchorTow(f); break;
    case "taunt": await taunt(f); break;
    case "objection": await objection(f); break;
    case "scenic": sfx("taunt"); shout(xy(f.r), bubble(380, 124, "#e9ffd9") + stampText("JUST A PART OF", 0, -8, 24, "#1faa59", { under: "#1d1838" }) + stampText("THE JOURNEY!", 0, 28, 30, "#1faa59", { under: "#1d1838" }), 1900); bits(f.r, "leaf", "#1faa59", 6); flash(el(f.r), "pw-nod", 600); await wait(700); break;
    case "bingo": burst(f.r, `CALLS NUMBER ${f.n}`, "#ffc72c"); bits(f.r, "coin", "#ffc72c", 6); await wait(480); break;
    case "jackpot": await slots4(f); break;
    case "ambulance": await ambulance(f); break;
    case "cargo": {
      if (f.spec.kind === "tramp") V.tramps = f.up ? V.tramps.filter((i) => i !== f.at) : [...V.tramps, f.at];
      else V.specials = f.up ? V.specials.filter((s) => s.i !== f.at) : [...V.specials, f.spec];
      await haul(f, () => { paintStatic(); drawProps(); }); break;
    }
    case "tumble": await tumble(f); break;
    case "block": burst(f.r, "NOT EXACT!", "#ec3b2f"); flash(el(f.r), "bumped", 400); await wait(380); break;
    case "hog": { const h = V.hogs.find((x) => x.rider !== f.r) ?? (V.hogs.push({ rider: null, pos: 0 }), V.hogs.at(-1)); h.rider = f.r; drawProps(); layout(); burst(f.r, "PIGGYBACK!", "#ff4fa0"); await wait(360); break; }
    case "transform": V.were[f.r] = true; { const n = el(f.r); if (n) n.querySelector(".bd").innerHTML = MAArt.racer("weremouth"); } flash(el(f.r), "huge", 500); await wait(420); break;
    case "gain": burst(f.r, `NOW ${R(f.p).name.toUpperCase()}`, "#13b3a8", -205); await wait(420); break;
    case "trade": [V.owner[f.a], V.owner[f.b]] = [V.owner[f.b], V.owner[f.a]]; layout(); burst(f.b, "TRADED!", "#ff7b1c"); await wait(420); break;
    case "cheat": burst(f.r, `IT WAS A ${f.n}`, "#ffc72c", -205); await wait(420); break;
    case "guess": burst(f.r, `CALLS A ${f.n}`, "#ffc72c"); await wait(380); break;
    case "predict": burst(f.r, `PICKS ${rname(f.x).toUpperCase()}`, f.how ? "#ec3b2f" : "#7a3fe0"); bits(f.x, f.how ? "heart" : "bolt", f.how ? "#ec3b2f" : "#7a3fe0", 5); await wait(480); break;
    case "spray": bits(f.r, "drop", "#3fd6ff", 10); await wait(260); break;
    case "end": await wait(500); break;
    default: break;
  }
}
function showResults() {
  const res = S.results.at(-1), b = $("#banner");
  if (!res || !b) return;
  music(null); $("#announce")?.replaceChildren();
  const why = { foul: "Spoilsport cried foul. The race is cancelled.", stuck: "Nobody was getting anywhere, so the race ends here.", mastermind: "Mastermind called the winner!", last: "Only one racer was left standing." }[res.why] ?? "Two racers are home.";
  const place = (p, k) => p ? `<div class="place ${k ? "second" : "first"}">${art(p.id)}<div class="plinth">${k ? "2ND" : "1ST"} +${k ? META.silver[res.no] : META.gold[res.no]}<br>${who(p.owner)}</div></div>` : "";
  clearTimeout(bannerT);
  b.hidden = false; b.style.pointerEvents = "auto"; b.classList.add("res");
  b.innerHTML = `<div style="transform:none;max-height:92%;overflow:auto"><h2>Race ${res.no + 1} is over</h2><p>${why}</p>
    <div class="podium">${place(res.placed[1], 1)}${place(res.placed[0], 0)}${res.sweep ? `<div class="place second"><div class="plinth">2ND +${META.silver[res.no]}<br>${who(res.placed[0].owner)} too</div></div>` : ""}</div>
    <table class="score"><tr><th>Player</th><th>This race</th><th>Total</th></tr>${S.players.map((p, i) => `<tr><td>${who(i)}</td><td>${res.earned[i] > 0 ? "+" : ""}${res.earned[i]}</td><td><b>${res.totals[i]}</b></td></tr>`).join("")}</table>
    <p>${S.host === S.you ? `<button class="btn primary big" data-act="next">${res.no + 1 < S.races ? "Next race" : "Final standings"}</button>` : `Waiting for ${who(S.host)} to continue.`}</p></div>`;
}

// ---------- side panels ----------
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function waitingOn() {
  if (S.phase === "draft") return S.draft.turn;
  if (S.phase === "pick") return S.players.findIndex((p) => !p.picked);
  if (S.phase === "race") return S.race.prompt?.who ?? -1;
  if (S.phase === "results" || S.phase === "final") return S.host;
  return -1;
}
const chip = (key, act = "target") => `<button class="btn chipbtn" data-act="${act}" data-key="${key}" type="button">${art(racer(key).were ? "weremouth" : racer(key).id)}${rnameHtml(key)}</button>`;
function renderNow() {
  const title = $("#nowTitle"), status = $("#status"), actions = $("#actions");
  let text = "", html = "";
  for (const n of document.querySelectorAll(".rc.target, .sp.pick")) n.classList.remove("target", "pick");
  if (S.phase === "draft") { title.textContent = "THE DRAFT"; text = S.draft.turn === S.you ? "Your pick: choose a racer from the line-up." : `${who(S.draft.turn)} is drafting.`; }
  else if (S.phase === "pick") { title.textContent = `RACE ${S.raceNo + 1}`; text = S.myPick ? "On the start line. Waiting for the others." : "Choose who races for you."; }
  else if (S.phase === "final") { title.textContent = "GAME OVER"; text = "That's four races."; }
  else if (S.phase === "results") { title.textContent = "RACE OVER"; text = busy ? "Watch the finish…" : S.host === S.you ? "Start the next race when everyone is ready." : `Waiting for ${who(S.host)}.`; }
  else {
    const pr = S.race.prompt, mine = pr && pr.who === S.you;
    title.textContent = S.race.turnNo ? `RACE ${S.race.no + 1} · TURN ${S.race.turnNo}` : `RACE ${S.race.no + 1} · BEFORE THE RACE`;
    if (busy || !pr) text = "Watch the track…";
    else if (!mine) text = `Waiting for ${who(pr.who)}. ${esc(pr.text)}`;
    else {
      text = esc(pr.text);
      const skip = pr.none ? `<button class="btn no" data-act="ans" data-v="null" type="button">Skip</button>` : "";
      if (pr.ui === "main") {
        const o = Object.fromEntries(pr.opts.map((x) => [x.o, x]));
        if (targeting) { text = "Flop flip with which racer? Click one on the track."; html = o.flipflop.targets.map((k) => chip(k)).join("") + `<button class="btn no" data-act="untarget" type="button">Cancel</button>`; markTargets(o.flipflop.targets); }
        else {
          if (o.roll) html += `<button class="btn diebtn live" data-act="roll" type="button" aria-label="Roll the die" style="--seat:${SEAT[S.you]};--pip:${PIP[S.you]}">${dieSvg(5)}<span>Roll</span></button>`;
          if (o.longlegs) html += `<button class="btn yes" data-act="alt" data-o="longlegs" type="button">JOG 5</button>`;
          if (o.mole) html += `<button class="btn yes" data-act="alt" data-o="mole" type="button">TUNNEL 6</button>`;
          if (o.engineer) html += `<button class="btn yes" data-act="alt" data-o="engineer" type="button">BUILD STAGE ${(racer(pr.r)?.mem?.builds ?? 0) + 1}: +${racer(pr.r)?.mem?.builds ? 7 : 3}</button>`;
          if (o.jackpot) html += `<button class="btn yes" data-act="alt" data-o="jackpot" type="button">JACKPOT: ROLL 4</button>`;
          if (o.flipflop) html += `<button class="btn yes" data-act="aim" type="button">FLOP FLIP</button>`;
          if (o.cheatah) { text = (o.roll ? text + " Or set" : "Set") + " your die in secret. The player to your right will try to guess it."; html += o.cheatah.nums.map((n) => `<button class="btn num" data-act="cheat" data-n="${n}" type="button">${n}</button>`).join(""); }
          markTargets([pr.r]);
        }
      } else if (pr.ui === "yn") html = `<button class="btn yes" data-act="ans" data-v="true" type="button">Yes</button><button class="btn no" data-act="ans" data-v="false" type="button">No</button>`;
      else if (pr.ui === "racer") { html = pr.opts.map((k) => chip(k)).join("") + skip; markTargets(pr.opts); }
      else if (pr.ui === "space") { html = pr.opts.map((i) => `<button class="btn num" data-act="ans" data-v="${i}" type="button">Space ${i}</button>`).join("") + skip; for (const i of pr.opts) $(`.sp[data-i="${i}"]`)?.classList.add("pick"); }
      else if (pr.ui === "num") html = pr.opts.map((n) => `<button class="btn num" data-act="ans" data-v="${n}" type="button">${n}</button>`).join("") + skip;
      else if (pr.ui === "reroll") html = pr.opts.map((v) => v === "keep" ? `<button class="btn yes" data-act="ans" data-v="&quot;keep&quot;" type="button">Keep it</button>` : `<button class="btn" data-act="ans" data-v="&quot;${v}&quot;" type="button">Reroll (${nameHtml(v.split(":")[0])})</button>`).join("");
      else if (pr.ui === "card") html = `<div class="cards" style="width:100%">${pr.opts.map((c) => card(c, { button: true, act: "anscard" })).join("")}</div>` + skip;
    }
  }
  if (S.phase === "race" && !busy && S.race.canCall && S.host === S.you) html += `<button class="btn no" data-act="callit" type="button" title="Nobody is getting anywhere? End the race with no more points.">Call the race off</button>`;
  status.innerHTML = text; actions.innerHTML = html;
  renderNudge();
}
function markTargets(keys) { for (const k of keys) el(k)?.classList.add("target"); }
function renderNudge() {
  const w = waitingOn(), n = $("#nudge");
  if (w < 0 || w === S.you || busy || S.players[w]?.bot) { n.innerHTML = ""; return; }
  const live = Date.now() - myNudge.at < NUDGE_WINDOW && myNudge.to === w;
  n.innerHTML = `<button class="btn nudgebtn" data-act="nudge" type="button">${BELL}Nudge ${who(w)}${live ? `<span class="nudgecount" aria-hidden="true">&times;${myNudge.n}</span>` : ""}</button>`;
}
function renderPlayers() {
  const race = S.phase === "race" || S.phase === "results" ? S.race : null, w = waitingOn();
  $("#players").classList.toggle("many", S.players.length > 6);
  $("#players").innerHTML = S.players.map((p, i) => {
    const mine = race ? race.racers.filter((r) => (V?.owner[r.key] ?? r.owner) === i).map((r) => mini(r.id, r.status === "out" ? "gone" : r.place === 1 ? "won" : r.place === 2 ? "second" : "", tucked(r).map((t) => ` + ${nameHtml(t.id)}`).join(""), r.were ? "weremouth" : r.id, r.key)).join("")
      : S.phase === "draft" ? `${p.hand.length} drafted` : `${p.hand.length - p.used.length} racer${p.hand.length - p.used.length === 1 ? "" : "s"} left${S.phase === "pick" ? (p.picked ? " · ready" : " · choosing") : ""}`;
    return `<li data-i="${i}" class="${i === w ? "turn" : ""} ${p.online ? "" : "off"}"><i class="dot" style="background:${SEAT[i]}"></i><b>${esc(p.name)}${i === S.you ? " (you)" : ""}</b><span class="pts">${race && V && busy ? V.points[i] : p.points}</span><span class="mine">${mine}</span></li>`;
  }).join("");
}
function renderLog() { const l = $("#log"); l.innerHTML = S.log.map((t) => `<li>${esc(t)}</li>`).join(""); l.scrollTop = l.scrollHeight; }
function renderChat() {
  const l = $("#chatList");
  if (S.chat.length === chatSeen && l.children.length) return;
  chatSeen = S.chat.length;
  l.innerHTML = S.chat.map((m) => `<li><b style="color:${SEAT[m.p] ?? "#1d1838"}">${who(m.p)}:</b> ${esc(m.text)}</li>`).join("") || "<li>No messages yet.</li>"; l.scrollTop = l.scrollHeight;
}
// The public counters a custom racer carries (race.racers[].mem), as a few words on its card.
function memLine(m = {}) {
  const sg = (n) => (n > 0 ? "+" : "") + n, bits = [];
  if (m.bingo != null) bits.push(`calls ${m.bingo}`);
  if (m.snow != null) bits.push(`momentum ${sg(m.snow)}`);
  if (m.shifts != null) bits.push(m.shifts % 3 === 2 ? "skips the next move" : "moves next");
  if (m.late != null && m.late < 3) bits.push(`skipped ${m.late} of 3`);
  if (m.tick != null) bits.push(`next move ${m.tick % 2 ? "-2" : "+3"}`);
  if (m.sixes != null) bits.push(`${m.sixes} of 3 sixes`);
  if (m.objs?.length) bits.push(`holding ${m.objs.length} of 3`);
  if (m.cargo) bits.push(`carrying a ${m.cargo.kind === "move" ? (m.cargo.n > 0 ? "sunbeam" : "tree") : m.cargo.kind === "trip" ? "root" : m.cargo.kind}`);
  if (m.hook) { const h = S.race?.racers.find((r) => r.key === m.hook); if (h) bits.push(`hooked to ${esc(R(h.id).name)}`); }
  if (m.used) bits.push("power used");
  return bits.length ? " · " + bits.join(" · ") : "";
}
// Powers that track something mid-race print it on the card as its own line.
function liveLines(m = {}) {
  const out = [];
  if ("prof" in m) out.push(m.prof == null ? "Next: any roll starts the pair (fixed moves don't count)" : `Next: roll a ${m.prof} (fixed moves don't count)`);
  if (m.builds) out.push(`Rocket: stage ${m.builds} of 2 built · next move +${m.builds > 1 ? 7 : 3}`);
  return out.map((t) => `<b class="live">${esc(t)}</b>`).join("");
}
function showCard(id, key) {
  const c = $("#racerCard"), r = key && S.race ? racer(key) : null;
  c.hidden = false;
  c.innerHTML = `${art(r?.were ? "weremouth" : id)}<h3>${nameHtml(id)}</h3><i>${esc(R(id).power)}</i><p>${esc(R(id).text)}</p>${r ? liveLines(r.mem) : ""}
    <span class="who">${r ? `${who(r.owner)}'s racer · ${r.status === "racing" ? "space " + r.pos + (r.tripped ? " · tripped" : "") : r.status === "finished" ? (r.place === 1 ? "finished 1st" : "finished 2nd") : "eliminated"}${memLine(r.mem)}` : SET_NAME[R(id).set] ?? ""}</span>
    ${r ? tucked(r).map((t) => `<div class="tuck">${art(t.id)}<small>${esc(t.why)}</small><h4>${nameHtml(t.id)}</h4><i>${esc(R(t.id).power)}</i><p>${esc(R(t.id).text)}</p></div>`).join("") : ""}`;
}

// ---------- tooltips ----------
// The new maps' special squares: a short name and what they do (tooltip and map legend).
const TERRAIN = {
  mystery: ["mystery trampoline", "Stop here and roll: 1 to 3 sends you back to the Start, 4 to 6 bounces you to space 25."],
  mud: ["mud hole", "Moving into it stops you dead, forward or back. Roll as normal to leave."],
  crumble: ["cracked ledge", "It crumbles once a racer has crossed it or left it. Stop in the hole and you fall back to the Start."],
  oasis: ["oasis", "Start your turn here: roll double the dice and keep the best."],
  dune: ["dune", "Start your turn here: roll double the dice and keep the worst."],
  gulch: ["gulch", "Start your turn here, roll, then shove any racer back by the roll (or pick yourself to move normally)."],
};
function spaceInfo(i) {
  const race = S.race, sp = race.specials.find((s) => s.i === i), dot = race.board === "twistyTwirl" && i > 0 && i < FIN && i !== 15 ? ["red", "blue", "yellow", "green"][i % 4] : null;
  const goal = V?.goal ?? FIN, start = FIN - goal;
  let t = i === start ? "Start" : i === goal ? "Finish" : `Space ${i}`, d = i === start ? "Everyone begins here. Start counts as a space." : i === goal ? `1st takes ${META.gold[race.no]} points, 2nd takes ${META.silver[race.no]}, and the race ends.` : "";
  if (sp && TERRAIN[sp.kind]) { t += `: ${TERRAIN[sp.kind][0]}`; d = TERRAIN[sp.kind][1]; }
  if (V?.crumbled.includes(i)) { t += ": hole"; d = "This ledge has crumbled. Stop here and you trip and fall back to the Start."; }
  if (V?.tramps.includes(i)) { t += ": trampoline"; d = "End your turn here to bounce 1 forward and leave a trampoline on the next space."; }
  if (V?.traps.some((x) => x.i === i)) d += ` ${rname(V.traps.find((x) => x.i === i).by)}'s trap: the next other racer to stop here trips.`;
  const tint = race.tint?.[i] ?? -1;
  if (tint >= 0) d += ` <i class="swatch" style="background:${MABoard.BOARDS[race.board].palette[tint]}"></i>`;
  if (sp?.kind === "trip") { t += ": root"; d = "Stop here and a root trips you. You skip your next main move."; }
  if (sp?.kind === "move") { t += sp.n > 0 ? `: sunbeam +${sp.n}` : `: living tree ${sp.n}`; d = sp.n > 0 ? `The trees part. Stop here and jump forward ${sp.n}.` : `A living tree shoves you back ${-sp.n}.`; }
  if (sp?.kind === "portal") { t += ": portal"; d = `Stop here and pop out at space ${sp.to}. Your turn ends there.`; }
  if (race.stars?.some((s) => s.i === i && !s.by)) { t += ": star"; d = "The first racer to stop here grabs the star for 1 point. Then it is gone for this race."; }
  if (sp?.kind === "twist") { t += ": twist card"; d = race.twist ? `${META.twists[race.twist].name}. ${META.twists[race.twist].text}` : "The first racer to pass or stop here flips the twist card."; }
  if (dot) d += ` ${dot[0].toUpperCase() + dot.slice(1)} dot.${race.twist === "redStop" && dot === "red" ? " Stop here and you trip." : race.twist === "blueBounce" && dot === "blue" ? " Stop here and hop to the next blue dot." : ""}`;
  if (META.corners.includes(i)) d += ` ${i === META.corners[0] ? "First" : "Second"} corner.`;
  return `<b>${t}</b>${d || "Nothing special."}`;
}
function tipFor(target) {
  const rc = target.closest?.(".rc"), sp = target.closest?.(".sp");
  if (rc) { const r = racer(rc.dataset.key); const t = tucked(r); return `<b>${nameHtml(r.id)} · ${who(r.owner)}</b>${esc(R(r.id).text)}${t.length ? ` Has ${t.map((x) => nameHtml(x.id)).join(", ")}.` : ""}${r.tripped ? " (Tripped.)" : ""}`; }
  if (sp) return spaceInfo(+sp.dataset.i);
  return "";
}
document.addEventListener("pointermove", (e) => {
  const tip = $("#tip"), inside = e.target.closest?.("#live");
  const html = inside && S?.race ? tipFor(e.target) : "", over = inside && e.target.closest(".rc")?.dataset.key;
  if (over && over !== hoverKey && S?.race) showCard(racer(over).id, over);
  hoverKey = over || null;
  if (!html || e.pointerType === "touch") { tip.hidden = true; return; }
  tip.innerHTML = html; tip.hidden = false;
  tip.style.left = Math.min(e.clientX + 14, innerWidth - 275) + "px"; tip.style.top = Math.min(e.clientY + 16, innerHeight - tip.offsetHeight - 8) + "px";
});

// ---------- clicks ----------
document.addEventListener("click", (e) => {
  const rc = e.target.closest(".rc"), sp = e.target.closest(".sp"), cardEl = e.target.closest("[data-card]"), b = e.target.closest("[data-act]"), pr = S?.race?.prompt;
  const mine = pr && pr.who === S.you && !busy && S.phase === "race";
  if (rc) {
    const key = rc.dataset.key;
    showCard(racer(key).id, key);
    if (!mine) return;
    if (pr.ui === "racer" && pr.opts.includes(key)) return answer(key);
    if (pr.ui === "main" && targeting && targeting.includes(key)) return answer({ o: "flipflop", target: key });
    if (pr.ui === "main" && !targeting && key === pr.r && pr.opts.some((o) => o.o === "roll")) return roll();
    return;
  }
  if (sp && mine && pr.ui === "space" && pr.opts.includes(+sp.dataset.i)) return answer(+sp.dataset.i);
  if (cardEl && !b) return showCard(cardEl.dataset.card, cardEl.dataset.key);
  if (!b) return;
  const a = b.dataset.act;
  if (a === "draft") send({ type: "draft", card: b.dataset.id });
  else if (a === "refresh") send({ type: "refresh" });
  else if (a === "sel") { const id = b.dataset.id; sel = sel.includes(id) ? sel.filter((c) => c !== id) : [...sel, id].slice(-S.per); showCard(id); renderStage([]); }
  else if (a === "lock") send({ type: "pick", ids: sel });
  else if (a === "roll") roll();
  else if (a === "map") mapView();
  else if (a === "alt") answer({ o: b.dataset.o });
  else if (a === "aim") { targeting = pr.opts.find((o) => o.o === "flipflop").targets; renderNow(); }
  else if (a === "untarget") { targeting = null; renderNow(); }
  else if (a === "target") { if (pr.ui === "main") answer({ o: "flipflop", target: b.dataset.key }); else answer(b.dataset.key); }
  else if (a === "cheat") answer({ o: "cheatah", n: +b.dataset.n });
  else if (a === "ans") answer(JSON.parse(b.dataset.v));
  else if (a === "anscard") answer(b.dataset.id);
  else if (a === "next") send({ type: "next" });
  else if (a === "callit") send({ type: "callit" });
  else if (a === "rematch") send({ type: "rematch" });
  else if (a === "zoom") $("#boardScroll").classList.toggle("zoom");
  else if (a === "close") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "set") { galleryState.set = b.dataset.set; gallery(); }
  else if (a === "nudge") {
    const w = waitingOn(), now = Date.now();
    myNudge = { n: now - myNudge.at < NUDGE_WINDOW && myNudge.to === w ? myNudge.n + 1 : 1, at: now, to: w };
    send({ type: "nudge" }); renderNudge();
    clearTimeout(myNudge.t); myNudge.t = setTimeout(() => S && renderNudge(), NUDGE_WINDOW + 20);
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (targeting) { targeting = null; renderNow(); } closeModal(); } });
document.querySelector(".tabs").addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab]"); if (!t) return;
  tab = t.dataset.tab;
  for (const x of document.querySelectorAll(".tabs [data-tab]")) x.setAttribute("aria-selected", x === t);
  $("#log").hidden = tab !== "log"; $("#chat").hidden = tab !== "chat";
  if (tab === "chat") { $("#chatBadge").hidden = true; $("#chatInput").focus(); }
});
$("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#chatInput").value.trim(); if (v) send({ type: "chat", text: v }); $("#chatInput").value = ""; });

// ---------- see map: the next race's board, special squares placed, before anyone picks ----------
const mapBtn = () => (S.upcoming ? `<button class="btn mapbtn" data-act="map" type="button">${S.upcoming.no ? `Race ${S.upcoming.no + 1} map` : "See first map"}</button>` : "");
function mapView() {
  const u = S.upcoming;
  if (!u) return;
  const P = MABoard.path(u.board), b = META.boards[u.board], twist = u.specials.find((s) => s.kind === "twist");
  const what = (s) => s.kind === "trip" ? "root: stop here and you trip" : s.kind === "move" ? (s.n > 0 ? `sunbeam: jump forward ${s.n}` : `living tree: shoved back ${-s.n}`)
    : s.kind === "portal" ? `portal to space ${s.to}` : "the twist card";
  const old = u.specials.filter((s) => !TERRAIN[s.kind] && (s.kind !== "portal" || s.i < s.to)).map((s) => `<li><b>Space ${s.i}${s.kind === "portal" ? ` and ${s.to}` : ""}</b> ${s.kind === "portal" ? "portal pair: land on one, pop out of the other" : what(s)}</li>`).join("");
  const fresh = Object.entries(TERRAIN).map(([k, [nm, text]]) => { const at = u.specials.filter((s) => s.kind === k).map((s) => s.i); return at.length ? `<li><b>${at.length > 1 ? "Spaces" : "Space"} ${at.join(", ")}</b> ${nm}: ${esc(text)}</li>` : ""; }).join("");
  const list = old + fresh;
  openModal(`<h2>Race ${u.no + 1} map: ${esc(b.name)}</h2><p>${esc(b.blurb)} ${u.specials.length && u.board !== "twistyTwirl" ? "This is the layout the race will use." : ""}</p>
    <div class="boardwrap mapwrap" data-board="${u.board}"><div class="static">${MABoard.svg(u.board, u)}</div>
    <svg class="live" viewBox="0 0 ${MABoard.W} ${MABoard.H}" role="img" aria-label="${esc(b.name)} map">${MABoard.mapProps(P, u.map)}${flags(P, FIN, u.board)}${u.specials.filter((s) => s.kind === "portal").map((s) => portalSvg(s, P)).join("")}${twist ? `<g>${MABoard.twistCard(P[15][0] + 4, P[15][1] - 4)}</g>` : ""}${starProps(P, u.stars.map((s) => s.i), u.board)}</svg></div>
    <ul class="maplegend">${list || "<li>No special squares. Just run.</li>"}${u.stars.length ? `<li><b>Stars on ${u.stars.map((s) => s.i).join(", ")}</b> stop on one first for a free point</li>` : ""}<li><b>Flags 1 and 2</b> the corners at spaces ${META.corners.join(" and ")}</li></ul>`);
  $("#modalCard").classList.add("mapcard");
}

// ---------- toasts, modal, gallery, rules ----------
function toast(msg, kind = "") { const t = document.createElement("div"); t.className = "toast " + kind; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.remove(), 4600); }
function shake(node) { node.classList.remove("shake"); void node.offsetWidth; node.classList.add("shake"); }
function openModal(html) { $("#modalCard").innerHTML = `<button class="icon-btn modal-close" data-act="close" type="button">Close</button>` + html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; $("#modalCard").classList.remove("mapcard"); }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
const galleryState = { set: "all", q: "" };
function gallery() {
  const ids = Object.keys(META.racers).filter((id) => (galleryState.set === "all" || R(id).set === galleryState.set) && (R(id).name + R(id).text + R(id).power).toLowerCase().includes(galleryState.q)).sort((a, b) => R(a).name.localeCompare(R(b).name));
  openModal(`<h2>The racers (${ids.length})</h2><div class="filters">${[["all", `All ${Object.keys(META.racers).length}`], ["base", "Base game"], ["second-wind", "Second Wind"], ["custom", "Custom"]].map(([k, t]) => `<button class="icon-btn ${galleryState.set === k ? "on" : ""}" data-act="set" data-set="${k}" type="button">${t}</button>`).join("")}
    <input id="galleryQ" placeholder="Search a name or power" value="${esc(galleryState.q)}" aria-label="Search racers"></div><div class="cards">${ids.map((id) => card(id)).join("")}</div>`);
  const q = $("#galleryQ"); q.addEventListener("input", () => { galleryState.q = q.value.toLowerCase(); gallery(); const n = $("#galleryQ"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
}
function rules() {
  openModal(`<h2>How to play</h2>
    <p>Draft a team of racers, then run four races. Each racer runs once. Most points after race four wins, and ties stay tied.</p>
    <h3>YOUR TURN</h3><ul><li>Start-of-turn powers happen first.</li><li>Click the die (or your racer) to roll and move that many spaces. That is your <b>main move</b>. Some racers can do something else instead.</li>
    <li>A power that says "can" is your choice. Everything else is mandatory.</li><li>A <b>tripped</b> racer skips its next main move, but its powers still work.</li>
    <li><b>Move</b> counts for passing and triggers. <b>Warp</b> does not.</li><li>When powers collide: the track first, then the racer whose turn it is, then the others clockwise.</li></ul>
    <h3>WINNING A RACE</h3><p>The race ends the moment a second racer finishes. 1st takes ${META.gold.join(", ")} points over the four races and 2nd takes ${META.silver.join(", ")}. If only one racer is left, it takes the next place. If nobody can ever move again, the race ends with no more points.</p>
    <h3>THE BOARDS</h3><ul>${Object.values(META.boards).map((b) => `<li><b>${esc(b.name)}.</b> ${esc(b.blurb)}</li>`).join("")}<li>Flags 1 and 2 mark the corners (spaces ${META.corners.join(" and ")}) for Blimp, Gloth and Nepo Baby. A special square works once per racer per turn.</li></ul>
    <h3>TWIST CARDS (TWISTY TWIRL)</h3><ul>${Object.values(META.twists).map((t) => `<li><b>${esc(t.name)}.</b> ${esc(t.text)}</li>`).join("")}</ul>
    <h3>THE DRAFT</h3><p>Each round of the draft shows two more racers than it has picks. The two nobody takes leave the game. Before the first pick, the table can ask for a different line-up: once every player has pressed New line-up, the racers on offer go back into the deck and a new set is dealt. Pink cards are custom racers; the host can leave them out in the lobby.</p>
    <h3>TEAMS</h3><p>With 4 to 8 players (and 3 by default) everyone drafts 4 racers and sends one per race. Two players draft 8 each and send two per race. Three players can choose that too.</p>`);
}
$("#galleryBtn").addEventListener("click", gallery); $("#homeGallery").addEventListener("click", gallery); $("#rulesBtn").addEventListener("click", rules);
for (const [id, read, set] of [["soundVolume", effectsVolume, setEffectsVolume], ["musicVolume", musicVolume, setMusicVolume]]) {
  const slider = $("#" + id);
  slider.value = String(read());
  slider.setAttribute("aria-valuetext", slider.value + "%");
  slider.addEventListener("input", () => {
    set(slider.valueAsNumber);
    slider.setAttribute("aria-valuetext", slider.value + "%");
  });
}
function syncSpeed() { $("#speedBtn").textContent = speed + "x"; document.documentElement.style.setProperty("--speed", speed / SLOW); }
$("#speedBtn").addEventListener("click", () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; try { localStorage.setItem("ma-speed", speed); } catch {} syncSpeed(); });
// Test hook: lets an automated check wait for the board to finish animating.
window.maIdle = () => !busy && queue.length === 0;

boot();
