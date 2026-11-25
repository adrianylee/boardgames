// Featherfield client. Renders the server's view and turns clicks into actions.
import { BIRD, BIRDS, FOOD, HAB, HABS, TRADE_AT, EGG_COST, NEST, COLORS, CUBES, SETS, BONUS_BY, GOAL_BY, GOAL_PTS, powerColor, powerText, autoPay, bonusPoints, tally } from "./rules.js";
import { birdSVG, FOOD_SVG, NEST_SVG } from "./paint.js";

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let S = null, ws = null, seat = null, first = true, retry = 0, retryT = 0, lastMsg = Date.now();
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, lastTurnMine = false, lastRound = 0;
let selected = null, setupPick = null;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

/* ---------- seat & connection ---------- */
const seatKey = (code) => "featherfield-seat-" + code;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) { seat = j; room = j.code; store.set(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  const old = ws; if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const sock = (ws = new WebSocket(`${proto}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); };
  sock.onmessage = (e) => { lastMsg = Date.now(); if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message), "bad"); };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (!seat || ws?.readyState !== 1) return; ws.send("ping"); setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000); }, 15000);
function resync() { if (!seat || document.hidden) return; if (!ws || ws.readyState > 1) connect(); else if (ws.readyState === 1) ws.send(JSON.stringify({ type: "sync" })); }
document.addEventListener("visibilitychange", resync); addEventListener("online", resync); addEventListener("pageshow", resync);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };

async function boot() {
  $("#homeMark").innerHTML = ["b2", "b70", "b16"].map((id) => `<img alt="" src="${art(id)}">`).join("");
  syncSound();
  const token = room && store.get(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { store.del(seatKey(room)); } }
  show("home");
  $("#nameInput").value = store.get("featherfield-name") || "";
  $("#codeInput").value = room; syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join table" : "Create table"; };
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeatBtn(); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  $("#homeErr").textContent = "";
  if (code && code.length !== 4) return ($("#homeErr").textContent = "Room codes are 4 letters.");
  store.set("featherfield-name", name); $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; if (id === "game") fit(); }
function fit() { const st = $("#stage"), k = Math.min(innerWidth / 1440, innerHeight / 900); st.style.transform = `translate(${(innerWidth - 1440 * k) / 2}px, ${(innerHeight - 900 * k) / 2}px) scale(${k})`; }
addEventListener("resize", fit);

/* ---------- card faces ---------- */
const ART = new Map();
function art(id) { if (!ART.has(id)) ART.set(id, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(birdSVG(BIRD[id]))); return ART.get(id); }
const food = (k, cls = "") => `<i class="fi ${cls}" title="${FOOD[k].name}">${FOOD_SVG[k]}</i>`;
const costHTML = (b) => !b.cost.length ? '<span title="Free">free</span>' : b.cost.map((k) => food(k)).join(b.alt ? "/" : "");
const FOOD_BY_NAME = Object.fromEntries(Object.entries(FOOD).map(([k, v]) => [v.name.toLowerCase(), k]));
const powerHTML = (code) => esc(powerText(code)).replace(/\[([a-z ]+)\]/g, (m, n) => FOOD_BY_NAME[n] ? `<span title="${n}">${FOOD_SVG[FOOD_BY_NAME[n]]}</span>` : n);
function cardHTML(id, { tag = "div", cls = "", attrs = "", placed = null } = {}) {
  const b = BIRD[id], pc = powerColor(b.power);
  const badges = placed ? `<div class="c-badges"><div class="eggs">${Array.from({ length: b.eggs }, (_, i) => `<i class="egg ${i < placed.eggs ? "on" : ""}"></i>`).join("")}</div>${placed.cache ? `<span class="pill cache">${placed.cache} cached</span>` : ""}${placed.tuck ? `<span class="pill">${placed.tuck} tucked</span>` : ""}</div>` : "";
  return `<${tag} class="card ${cls}" ${attrs} ${tag === "button" ? 'type="button"' : ""} aria-label="${esc(b.name)}">
    <span class="c-head"><span class="c-habs">${b.hab.map((h) => `<i class="hb hb-${h}" title="${HAB[h].name}"></i>`).join("")}</span><span class="c-cost">${costHTML(b)}</span></span>
    <span class="c-name">${esc(b.name)}</span><span class="c-latin">${esc(b.latin)}</span>
    <span class="c-art"><img alt="" src="${art(id)}" loading="lazy"></span>
    <span class="c-stats"><b class="c-pts" title="Points">${b.pts}</b><span title="${NEST[b.nest]} nest">${NEST_SVG[b.nest]}</span><span class="c-eggcap" title="Egg limit">${FOOD_SVG.egg}${b.eggs}</span><span title="Wingspan">${b.len} cm</span></span>
    ${b.power ? `<span class="c-power" title="${esc(powerText(b.power))}" style="--pw:${COLORS[pc].bg}"><b>${COLORS[pc].label}:</b> ${powerHTML(b.power)}</span>` : ""}
    ${b.set !== "b" && !placed ? `<span class="c-set">${SETS[b.set]}</span>` : ""}${badges}</${tag}>`;
}
const bonusHTML = (id, me, tag = "div", attrs = "") => {
  const c = BONUS_BY[id]; if (!c) return "";
  const now = me ? `<span class="now">Now: ${c.f(me)} → ${bonusPoints(c, me)} pts</span>` : "";
  return `<${tag} class="bonus" ${attrs}><b>${esc(c.name)}</b>${esc(c.text)}${c.tiers ? `<em>${c.tiers.map(([n, p]) => `${n}+: ${p} pts`).join(" · ")}</em>` : ""}${now}</${tag}>`;
};

/* ---------- state ---------- */
const pname = (i) => (i === S.me ? "You" : esc(S.players[i]?.name ?? "?"));
function onState(next) {
  const prevRound = S?.round;
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; }
  if (S.phase !== "play" || S.prompt?.k !== "act") selected = null;
  const n = S.nudge;
  if (!first && n && n.id > lastNudge && n.to === S.me) { sfx("bell"); toast(`<b>${pname(n.from)}</b> nudged you. It's your move.`); }
  lastNudge = n?.id ?? 0;
  const cid = S.chat?.at(-1)?.id ?? 0; if (!first && cid > lastChat && S.chat.at(-1).p !== S.me) sfx("chat"); lastChat = cid;
  const mine = S.phase === "play" && S.prompt && S.prompt.k !== "wait";
  if (!first && mine && !lastTurnMine) sfx("turn"); lastTurnMine = mine;
  if (!first && S.round !== prevRound && S.round > 1 && S.phase === "play") { sfx("round"); toast(`Round ${S.round}: ${CUBES[S.round - 1]} actions each.`); }
  if (!first && S.phase === "over" && prevRound) sfx("fanfare");
  render(); first = false;
}
function render() {
  if (S.phase === "lobby") { show("lobby"); return renderLobby(); }
  show("game");
  renderBar(); renderFeeder(); renderSupply(); renderTray(); renderGoals(); renderMat(); renderHand(); renderPlayers(); renderLog(); renderChat(); renderPrompt();
  if (S.phase === "setup") renderSetup(); else if (setupPick) { setupPick = null; closeModal(); }
  if (S.phase === "over" && !$("#modal").dataset.final) renderFinal();
}
const me = () => S.players[S.me];

/* ---------- lobby ---------- */
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li class="${p.online ? "" : "off"}" style="--pc:${p.color}">${esc(p.name)}${i === S.host ? '<span class="tag">host</span>' : ""}</li>`).join("") + Array.from({ length: 5 - S.players.length }, () => '<li class="empty">open seat</li>').join("");
  const lock = S.isHost ? "" : "disabled";
  $("#lobbyOpts").innerHTML = `
    <label class="opt-row ${S.isHost ? "" : "locked"}"><input type="checkbox" data-opt="europe" ${S.opts.europe ? "checked" : ""} ${lock}><b>Europe</b><span>57 European birds, round-end powers, and new bonus cards and goals.</span></label>
    <label class="opt-row ${S.isHost ? "" : "locked"}"><input type="checkbox" data-opt="oceania" ${S.opts.oceania ? "checked" : ""} ${lock}><b>Oceania</b><span>67 birds, nectar as a wild food that washes away at round end, game-end powers, nectar majorities.</span></label>
    <div class="opt-row locked" style="grid-template-columns:1fr"><b>Round goals</b><span>Competitive ranks players each round. Friendly gives 1 point per item, up to 5.</span>
      <div class="seg" style="margin-top:6px"><button type="button" data-goals="compete" aria-pressed="${S.opts.goals === "compete"}" ${lock}>Competitive</button><button type="button" data-goals="friendly" aria-pressed="${S.opts.goals === "friendly"}" ${lock}>Friendly</button></div></div>`;
  const n = BIRDS.filter((b) => b.set === "b" || (S.opts.europe && b.set === "e") || (S.opts.oceania && b.set === "o")).length;
  $("#startBtn").hidden = !S.isHost;
  $("#lobbyNote").textContent = S.isHost ? `${n} birds in the deck. Start when everyone is seated.` : `Waiting for ${S.players[S.host]?.name ?? "the host"} to start. ${n} birds in the deck.`;
}
$("#lobbyOpts").addEventListener("change", (e) => { const k = e.target.dataset.opt; if (k) send({ type: "opts", [k]: e.target.checked }); });
$("#lobbyOpts").addEventListener("click", (e) => { const g = e.target.closest("[data-goals]"); if (g && S.isHost) send({ type: "opts", goals: g.dataset.goals }); });
$("#startBtn").addEventListener("click", () => send({ type: "start" }));
$("#copyBtn").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#shareLink").value); toast("Invite copied."); } catch { $("#shareLink").select(); } });

/* ---------- setup ---------- */
function renderSetup() {
  const p = me();
  if (!p.setup || p.setup.done) { if (setupPick) { setupPick = null; closeModal(); } return; }
  setupPick ??= { birds: new Set(), food: new Set(), bonus: null };
  const k = setupPick, total = k.birds.size + k.food.size;
  openModal(`<h2>Choose your start</h2>
    <p>Keep 5 things in total. Every bird you keep costs one of your food. Then pick one bonus card.</p>
    <h3>Birds (${k.birds.size})</h3><div class="pick-grid">${p.setup.birds.map((id) => cardHTML(id, { tag: "button", cls: k.birds.has(id) ? "on" : "", attrs: `data-sb="${id}"` })).join("")}</div>
    <h3>Food (${k.food.size})</h3><div class="pick-foods">${["w", "s", "f", "b", "m"].map((f) => `<button type="button" class="food ${k.food.has(f) ? "on" : ""}" data-sf="${f}">${FOOD_SVG[f]} ${FOOD[f].name}</button>`).join("")}</div>
    <h3>Bonus card</h3><div class="pick-grid">${p.setup.bonus.map((id) => bonusHTML(id, null, "button", `data-sbo="${id}" style="width:240px;${k.bonus === id ? "border:2px solid var(--blue)" : ""}"`)).join("")}</div>
    <div class="modal-foot"><span class="sub">${total} of 5 chosen</span><button class="btn primary" data-act="setup" ${total === 5 && k.bonus ? "" : "disabled"}>Ready</button></div>`, "setup");
}

/* ---------- table ---------- */
function renderBar() {
  $("#roundTag").innerHTML = S.phase === "play" ? `Round <b>${S.round}</b> of 4 · <b>${S.cubes - me().used}</b> of ${S.cubes} actions left` : S.phase === "setup" ? "Setting up" : "Game over";
  $("#roomTag").textContent = S.code;
  const w = waitingIdx();
  $("#status").innerHTML = S.phase === "over" ? `${S.winners.map(pname).join(" and ")} won.` : w == null ? "" : w === S.me ? "Your move." : `${pname(w)} is playing.`;
  $("#nudge").innerHTML = w != null && w !== S.me && S.phase !== "over" ? `<button class="icon-btn" data-act="nudge">Nudge</button>` : "";
}
function waitingIdx() {
  if (S.phase === "setup") { const i = S.players.findIndex((p) => !p.setup?.done); return i < 0 ? null : i; }
  if (S.phase !== "play") return null;
  return S.prompt.k === "wait" ? S.prompt.p : S.me;
}
const P = () => S.prompt ?? {};
function renderFeeder() {
  const live = P().k === "food";
  const dice = S.feeder.map((f, i) => { const parts = f.split("/"); return `<div class="die ${parts.length > 1 ? "two" : ""} ${live ? "live" : ""}">${parts.map((k) => `<button class="half" data-die="${i}" data-f="${k}" ${live ? "" : "tabindex=-1"} aria-label="Take ${FOOD[k].name}">${FOOD_SVG[k]}</button>`).join("")}</div>`; }).join("");
  $("#feeder").innerHTML = `<h4>Birdfeeder</h4><div class="dice">${dice}</div><p class="outside">${5 - S.feeder.length} ${5 - S.feeder.length === 1 ? "die" : "dice"} outside${live && S.canReroll ? ` · <button class="icon-btn" data-act="reroll">Reroll</button>` : ""}</p>`;
}
function renderSupply() {
  const p = me(), k = P().k, tradeFood = k === "trade" && P().hab === "grassland";
  const keys = S.opts.oceania ? ["w", "s", "f", "b", "m", "n"] : ["w", "s", "f", "b", "m"];
  $("#supply").innerHTML = `<h4>Your food</h4><div class="foods">${keys.map((f) => `<button class="food ${p.food[f] ? "" : "zero"} ${tradeFood && p.food[f] ? "live" : ""}" data-food="${f}" title="${FOOD[f].name}">${FOOD_SVG[f]}${p.food[f]}</button>`).join("")}</div>`;
}
function renderTray() {
  const live = P().k === "cards";
  $("#tray").innerHTML = `<h4>Bird tray</h4><div class="tray">${S.tray.map((id, i) => cardHTML(id, { tag: "button", cls: live ? "live" : "", attrs: `data-tray="${i}"` })).join("")}<button class="deck ${live ? "live" : ""}" data-tray="deck">Deck<small>${S.deck} cards</small></button></div>`;
}
function renderGoals() {
  const side = S.opts.goals === "friendly" ? "Friendly: 1 point per item, up to 5" : "Competitive";
  $("#goals").innerHTML = `<h4>Round goals</h4><ol class="goals">${S.goals.map((g, i) => {
    const done = S.goalCounts[i], cls = i + 1 === S.round ? "now" : i + 1 < S.round || S.phase === "over" ? "done" : "";
    if (!GOAL_BY[g]) return "";
    const right = done ? `you ${done.counts[S.me]} → ${done.pts[S.me]}` : S.opts.goals === "friendly" ? `you ${GOAL_BY[g].f(me())}` : `${GOAL_PTS[i].join("·")} · you ${GOAL_BY[g].f(me())}`;
    return `<li class="${cls}"><i>${i + 1}</i><span>${esc(GOAL_BY[g].text)}</span><em>${right}</em></li>`;
  }).join("")}</ol><p class="goalnote">${side}</p>`;
}
function renderMat() {
  const p = me(), pr = P(), canAct = pr.k === "act";
  $("#mat").innerHTML = HABS.map((h) => {
    const row = p.board[h], col = row.length, n = HAB[h].gains[col];
    const eggsHeld = HABS.reduce((n, k) => n + p.board[k].reduce((m, x) => m + x.eggs, 0), 0);
    const selOk = selected && BIRD[selected].hab.includes(h) && col < 5 && eggsHeld >= EGG_COST[col];
    const head = `<button class="row-head ${canAct && !selected ? "live" : ""}" data-act-hab="${h}" style="--pc:${p.color}"><b>${HAB[h].name}</b><span>${HAB[h].action}</span><em>${n} ${FOOD_SVG[{ forest: "*", grassland: "egg", wetland: "card" }[h]]}</em>${TRADE_AT[col] ? `<small>+ trade: ${HAB[h].trade.toLowerCase()}</small>` : ""}<span class="cubes">${"<i></i>".repeat(p.cubes[h])}</span></button>`;
    const slots = Array.from({ length: 5 }, (_, i) => {
      const x = row[i];
      if (x) {
        const live = ((pr.k === "eggs" || pr.k === "layOn") && x.eggs < BIRD[x.id].eggs) || (pr.k === "trade" && pr.hab === "wetland" && x.eggs) || (pr.k === "eggOff" && x.eggs && !(pr.hab === h && pr.i === i)) || (pr.k === "repeat" && pr.hab === h && pr.opts.includes(i));
        return `<div class="slot">${cardHTML(x.id, { tag: "button", cls: live ? "live" : "", attrs: `data-bird="${h}:${i}"`, placed: x })}</div>`;
      }
      const open = i === col && selOk;
      return `<div class="slot ${open ? "open" : ""}" ${open ? `data-slot="${h}" role="button" tabindex="0"` : ""}><span class="slot-cost">${EGG_COST[i] ? `${EGG_COST[i]}×${FOOD_SVG.egg}` : ""}</span><span class="slot-gain">+${HAB[h].gains[i + 1] ?? HAB[h].gains[5]}</span></div>`;
    }).join("");
    return `<section class="row row-${h}"><div style="display:contents">${head}</div><div class="slots">${slots}</div></section>`;
  }).join("");
}
function renderHand() {
  const p = me(), pr = P();
  $("#handCount").textContent = p.hand?.length ?? 0;
  const live = (id) => pr.k === "tuck" || (pr.k === "trade" && pr.hab === "forest") || (pr.k === "playExtra" && BIRD[id].hab.includes(pr.target) && !!autoPay(BIRD[id], p.food, S.opts.oceania) && HABS.reduce((n, k) => n + p.board[k].reduce((m, x) => m + x.eggs, 0), 0) >= EGG_COST[p.board[pr.target].length]);
  $("#hand").innerHTML = (p.hand ?? []).map((id) => {
    const afford = !!autoPay(BIRD[id], p.food, S.opts.oceania);
    return cardHTML(id, { tag: "button", cls: `${selected === id ? "sel" : ""} ${pr.k === "act" && !afford ? "poor" : ""} ${live(id) ? "live" : ""}`, attrs: `data-hand="${id}"` });
  }).join("");
  $("#bonus").innerHTML = `<h4>Bonus</h4>${(p.bonus ?? []).map((id) => bonusHTML(id, p)).join("")}`;
}
function renderPlayers() {
  const w = waitingIdx();
  $("#players").innerHTML = S.players.map((p, i) => `<button class="pl ${i === w ? "turn" : ""} ${p.online ? "" : "off"} ${i === S.me ? "me" : ""}" style="--pc:${p.color}" data-view="${i}">
    <b>${i === S.me ? "You" : esc(p.name)}</b><span class="sc">${p.score} pts</span>
    <small>${HABS.reduce((a, h) => a + p.board[h].length, 0)} birds · ${HABS.reduce((a, h) => a + p.board[h].reduce((x, y) => x + y.eggs, 0), 0)} eggs · ${p.handCount} cards · ${Object.values(p.food).reduce((a, n) => a + n, 0)} food${S.phase === "play" ? ` · ${S.cubes - p.used} left` : ""}</small></button>`).join("");
}
const logLine = (e) => (e.p != null ? `<b style="--pc:${S.players[e.p]?.color}">${pname(e.p)}</b> ` : "") + esc(e.msg);
function renderLog() {
  const fresh = !LOG.length; for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  if (LOG.length > 300) LOG.splice(0, LOG.length - 300);
  const el = $("#log"), stick = fresh || el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  el.innerHTML = LOG.map((e) => `<li>${logLine(e)}</li>`).join(""); if (stick) el.scrollTop = el.scrollHeight;
}
function renderChat() {
  const el = $("#chatList"), chat = S.chat ?? [];
  el.innerHTML = chat.map((m) => `<li><b style="--pc:${S.players[m.p]?.color}">${pname(m.p)}</b> ${esc(m.text)}</li>`).join("") || "<li>No messages yet.</li>";
  el.scrollTop = el.scrollHeight;
  if (tab === "chat") chatSeen = chat.at(-1)?.id ?? chatSeen;
  const unread = chat.filter((m) => m.id > chatSeen && m.p !== S.me).length; $("#chatBadge").hidden = !unread; $("#chatBadge").textContent = unread;
}
function renderPrompt() {
  const el = $("#prompt"), pr = P(); el.className = "";
  if (S.phase !== "play") { el.innerHTML = S.phase === "setup" ? (me().setup?.done ? "Waiting for everyone to choose their start." : "") : ""; el.className = "wait"; return; }
  const skip = (t = "Skip") => `<button class="btn" data-act="skip">${t}</button>`;
  const hab = pr.hab && BIRD[me().board[pr.hab]?.[pr.i]?.id]?.name;
  const t = {
    act: selected ? `Place ${esc(BIRD[selected].name)} in a lit space. <button class="btn" data-act="unselect">Cancel</button>` : "Your turn: play a bird from your hand, or pick a habitat to use its action.",
    trade: `Optional: ${HAB[pr.hab]?.trade.toLowerCase()}. ${{ forest: "Click a card in your hand.", grassland: "Click a food in your supply.", wetland: "Click a bird with an egg." }[pr.hab]} ${skip("No thanks")}`,
    food: `Take ${pr.n} food from the birdfeeder.`,
    eggs: `Lay ${pr.n} more egg${pr.n > 1 ? "s" : ""} on your birds. ${skip("Stop")}`,
    layOn: `${hab ?? "Power"}: lay 1 egg on any of your birds. ${skip()}`,
    cards: `Draw ${pr.n} more card${pr.n > 1 ? "s" : ""} from the tray or the deck.`,
    tuck: `${hab}: tuck a card from your hand? ${skip()}`,
    eggOff: `${hab}: discard an egg from another bird for 2 food? ${skip()}`,
    chooseFood: `Choose a food (${pr.n} left): <span class="chooser">${["w", "s", "f", "b", "m", ...(S.opts.oceania ? ["n"] : [])].map((f) => `<button class="food" data-choose="${f}">${FOOD_SVG[f]}</button>`).join("")}</span>`,
    repeat: `${hab}: pick another brown power in this row to use again. ${skip()}`,
    playExtra: `${hab}: play another bird in your ${HAB[pr.target]?.name}. Click it in your hand. ${skip()}`,
    bonusPick: `Keep one bonus card: <span class="chooser">${(pr.opts ?? []).map((id) => bonusHTML(id, me(), "button", `data-bonus="${id}" style="color:var(--ink);white-space:normal;width:220px"`)).join("")}</span>`,
    wait: `Waiting for ${pname(pr.p)}…`,
  }[pr.k] ?? "";
  el.innerHTML = t; if (pr.k === "wait") el.className = "wait";
}

/* ---------- clicks ---------- */
$("#stage").addEventListener("click", (e) => {
  const t = e.target.closest("button, [data-slot]"); if (!t || !S) return;
  const pr = P(), d = t.dataset;
  if (d.act === "nudge") return send({ type: "nudge" });
  if (d.act === "skip") return send({ type: "skip" });
  if (d.act === "reroll") return send({ type: "reroll" });
  if (d.act === "unselect") { selected = null; return render(); }
  if (d.view != null) return +d.view === S.me ? null : viewBoard(+d.view);
  if (d.tab) return setTab(d.tab);
  if (t.id === "rulesBtn") return openModal(rulesHTML());
  if (t.id === "soundBtn") { toggleSound(); return syncSound(); }
  if (d.die != null) return pr.k === "food" && send({ type: "die", i: +d.die, f: d.f });
  if (d.choose) return send({ type: "food", f: d.choose });
  if (d.bonus) return send({ type: "bonus", id: d.bonus });
  if (d.tray != null) return pr.k === "cards" && send({ type: "draw", from: d.tray === "deck" ? "deck" : +d.tray });
  if (d.food) return pr.k === "trade" && pr.hab === "grassland" && send({ type: "trade", food: d.food });
  if (d.actHab) { if (pr.k !== "act") return; if (selected) return; sfx("pick"); return send({ type: "action", hab: d.actHab }); }
  if (d.slot) { if (pr.k === "act" && selected) { send({ type: "play", bird: selected, hab: d.slot }); selected = null; sfx("flip"); } return; }
  if (d.bird) {
    const [h, i] = d.bird.split(":");
    if (pr.k === "eggs" || pr.k === "layOn" || pr.k === "eggOff") return send({ type: "egg", hab: h, i: +i });
    if (pr.k === "trade" && pr.hab === "wetland") return send({ type: "trade", hab: h, i: +i });
    if (pr.k === "repeat") return send({ type: "bird", i: +i });
    return peek(BIRD[me().board[h][+i].id]);
  }
  if (d.hand) {
    const id = d.hand;
    if (pr.k === "tuck") return send({ type: "tuck", card: id });
    if (pr.k === "trade" && pr.hab === "forest") return send({ type: "trade", card: id });
    if (pr.k === "playExtra") return send({ type: "play", bird: id });
    if (pr.k === "act") {
      if (!autoPay(BIRD[id], me().food, S.opts.oceania)) return toast(`Not enough food for ${esc(BIRD[id].name)}.`, "bad");
      selected = selected === id ? null : id; sfx("pick"); return render();
    }
    return peek(BIRD[id]);
  }
});
$("#stage").addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.dataset.slot) { e.preventDefault(); e.target.click(); } });
$("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#chatInput").value.trim(); if (v) send({ type: "chat", text: v }); $("#chatInput").value = ""; });
function setTab(next) { tab = next; for (const b of $$(".tabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab)); $("#log").hidden = tab !== "log"; $("#chat").hidden = tab !== "chat"; if (S) renderChat(); }

/* ---------- modals ---------- */
function openModal(html, kind = "") { $("#modalCard").innerHTML = html; $("#modal").hidden = false; $("#modal").dataset.kind = kind; }
function closeModal() { $("#modal").hidden = true; $("#modal").dataset.kind = ""; }
$("#modal").addEventListener("click", (e) => {
  const t = e.target;
  if (t.id === "modal" && $("#modal").dataset.kind !== "setup") return closeModal();
  const b = t.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.act === "close") return closeModal();
  if (d.act === "retake") { closeModal(); return connect(); }
  if (d.act === "rematch") { closeModal(); delete $("#modal").dataset.final; return send({ type: "rematch" }); }
  if (setupPick) {
    if (d.sb) { setupPick.birds.has(d.sb) ? setupPick.birds.delete(d.sb) : setupPick.birds.add(d.sb); return renderSetup(); }
    if (d.sf) { setupPick.food.has(d.sf) ? setupPick.food.delete(d.sf) : setupPick.food.add(d.sf); return renderSetup(); }
    if (d.sbo) { setupPick.bonus = d.sbo; return renderSetup(); }
    if (d.act === "setup") { send({ type: "setup", birds: [...setupPick.birds], food: [...setupPick.food], bonus: setupPick.bonus }); setupPick = null; closeModal(); }
  }
});
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden && $("#modal").dataset.kind !== "setup") closeModal(); });
function peek(b) { openModal(`<div style="display:grid;grid-template-columns:260px 1fr;gap:18px;align-items:start"><div class="pick-grid">${cardHTML(b.id, { cls: "" }).replace('class="card ', 'style="width:260px;height:340px" class="card ')}</div><div><h2>${esc(b.name)}</h2><p><i>${esc(b.latin)}</i></p><p>Lives in: ${b.hab.map((h) => HAB[h].name).join(", ")}. ${NEST[b.nest]} nest, up to ${b.eggs} eggs. Wingspan ${b.len} cm. ${b.pts} points.</p>${b.power ? `<p><b>${COLORS[powerColor(b.power)].label}:</b> ${powerHTML(b.power)}</p>` : "<p>No power.</p>"}<div class="modal-foot"><button class="btn" data-act="close">Close</button></div></div></div>`); }
function viewBoard(i) {
  const p = S.players[i];
  openModal(`<h2>${esc(p.name)}'s field</h2><p class="sub">${p.score} points showing · ${p.handCount} cards in hand · bonus cards hidden</p><div class="board-view">${HABS.map((h) => `<div class="brow" style="--w:${HAB[h].color}"><div class="bh">${HAB[h].name}</div>${Array.from({ length: 5 }, (_, k) => p.board[h][k] ? `<div class="slot">${cardHTML(p.board[h][k].id, { placed: p.board[h][k] })}</div>` : '<div class="slot"></div>').join("")}</div>`).join("")}</div><div class="modal-foot"><button class="btn" data-act="close">Close</button></div>`);
}
function renderFinal() {
  $("#modal").dataset.final = "1";
  const rows = S.players.map((p, i) => ({ p, i, t: S.final[i] })).sort((a, b) => b.t.total - a.t.total);
  const cols = [["birds", "Birds"], ["bonus", "Bonus"], ["goals", "Goals"], ["eggs", "Eggs"], ["cache", "Cached"], ["tuck", "Tucked"], ...(S.opts.oceania ? [["nectar", "Nectar"]] : [])];
  openModal(`<h2>${S.winners.map(pname).join(" and ")} ${S.winners.length > 1 || S.winners[0] === S.me ? "win" : "wins"}!</h2>
    <table class="score-table"><thead><tr><th>Player</th>${cols.map(([, l]) => `<th>${l}</th>`).join("")}<th>Total</th></tr></thead><tbody>
    ${rows.map(({ p, i, t }) => `<tr class="${S.winners.includes(i) ? "win" : ""}"><td style="color:${p.color}">${pname(i)}</td>${cols.map(([k]) => `<td>${t[k]}</td>`).join("")}<td class="tot">${t.total}</td></tr>`).join("")}</tbody></table>
    <p class="sub">Ties go to the player with the most food left.</p>
    <div class="modal-foot"><button class="btn" data-act="close">Look at the table</button>${S.isHost ? '<button class="btn primary" data-act="rematch">Back to lobby</button>' : ""}</div>`, "final");
}
function rulesHTML() {
  return `<h2>How to play</h2>
  <p>Over 4 rounds you build a field of birds in three habitats. Each habitat powers one action, and the more birds live there, the stronger it gets. Most points wins.</p>
  <h3>On your turn</h3><ul>
  <li><b>Play a bird:</b> pick a card in your hand, then a lit space in a habitat it can live in. Pay its food (any 2 food can stand in for 1) and the column's egg cost (0, 1, 1, 2, 2).</li>
  <li><b>Woodland, gain food:</b> take dice from the birdfeeder. If every die shows the same food you may reroll them.</li>
  <li><b>Meadow, lay eggs:</b> put eggs on birds, up to each bird's egg limit.</li>
  <li><b>Wetland, draw cards:</b> take from the face-up tray or the deck. The tray refills at the end of your turn.</li>
  <li>Every second space in a row also offers an optional trade for one more of what that row gives.</li>
  <li>After a habitat action, the brown powers in that row fire from right to left.</li></ul>
  <h3>Powers</h3><ul>
  <li><b style="color:${COLORS.brown.bg}">When activated</b>: each time you use that habitat's action.</li>
  <li><b style="color:${COLORS.white.bg}">When played</b>: once, as the bird comes into play.</li>
  <li><b style="color:${COLORS.pink.bg}">Once between turns</b>: triggers on another player's action and resolves for you automatically.</li>
  <li><b style="color:${COLORS.teal.bg}">Round end</b> (Europe) and <b style="color:${COLORS.yellow.bg}">Game end</b> (Oceania) powers fire on their own.</li></ul>
  <h3>Rounds and scoring</h3><ul>
  <li>Rounds give ${CUBES.join(", ")} actions each. After each round the round goal is scored and the tray is refreshed.</li>
  <li>At the end: bird points, bonus cards, round goals, 1 per egg, 1 per cached food, 1 per tucked card${S?.opts.oceania ? ", and 5/2 points for the most nectar spent in each habitat" : ""}.</li>
  ${S?.opts.oceania ? "<li>Nectar is wild when paying for birds or trading. Unspent nectar is lost at round end.</li>" : ""}</ul>
  <div class="modal-foot"><button class="btn" data-act="close">Close</button></div>`;
}

/* ---------- misc ---------- */
function toast(msg, kind = "") { const box = $("#toasts"); for (const o of box.children) if (o.innerHTML === msg) o.remove(); while (box.children.length > 2) box.firstChild.remove(); const t = document.createElement("div"); t.className = "toast " + kind; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3600); setTimeout(() => t.remove(), 4100); }
function syncSound() { $("#soundBtn").textContent = window.soundOn?.() ? "Sound on" : "Sound off"; }
boot();
