// Featherfield client. Renders the server's view and turns clicks into actions.
import { BIRD, BIRDS, FOOD, HAB, HABS, EGG_COST, NEST, COLORS, CUBES, SETS, BONUS_BY, GOAL_BY, GOAL_PTS, REGIONS, matOf, inDeck, wingText, powerText, playCost, cachedFood, bonusPoints, tally } from "./rules.js";
import { birdSVG, FOOD_SVG, NEST_SVG, rangeSVG } from "./paint.js";
import { throwDice, lifeOf, REST_MS } from "./dice.js";

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let S = null, ws = null, seat = null, first = true, retry = 0, retryT = 0, lastMsg = Date.now();
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, lastTurnMine = false, lastRound = 0;
let selected = null, setupPick = null, cacheFirst = false, viewing = null, lastPromptKey = "";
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
// The stage is a 1280x720 design scaled by k to fit the window, then stretched so it fills what k leaves over.
function fit() {
  const st = $("#stage"), k = Math.min(innerWidth / 1280, innerHeight / 720, 2.2), H = innerHeight / k;
  Object.assign(st.style, { width: innerWidth / k + "px", height: H + "px", transform: `scale(${k})` });
  st.style.setProperty("--lh", H + "px"); st.style.setProperty("--lw", innerWidth / k + "px");
  st.classList.toggle("nobar", getComputedStyle($(".bar")).display === "none");
  st.style.setProperty("--mat-h", $("#mat").offsetHeight + "px");
  document.documentElement.style.setProperty("--k", k);
}
addEventListener("resize", fit);

/* ---------- card faces ---------- */
const ART = new Map();
function art(id) { if (!ART.has(id)) ART.set(id, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(birdSVG(BIRD[id]))); return ART.get(id); }
const COLOR_TIP = {
  brown: "Brown power: fires each time you use this bird's habitat action, from right to left.",
  white: "White power: happens once, when you play the bird.",
  pink: "Pink power: fires between turns, when another player takes a matching action. It resolves for you automatically.",
  teal: "Teal power: fires at the end of each round, before the round goal is scored (Europe).",
  yellow: "Yellow power: scores at the end of the game, after round 4 (Oceania).",
};
const nestName = (n) => ({ any: "Wild nest, counts as any nest", none: "No nest" })[n] ?? `${NEST[n]} nest`;
const food = (k, cls = "") => `<i class="fi ${cls}" title="${FOOD[k].name}">${FOOD_SVG[k]}</i>`;
const costHTML = (b) => !b.cost.length ? '<span title="No food cost">free</span>' : b.cost.map((k) => food(k)).join(b.alt ? '<i class="or" title="or: pay either food">/</i>' : "");
const FOOD_BY_NAME = Object.fromEntries(Object.entries(FOOD).map(([k, v]) => [v.name.toLowerCase(), k]));
const powerHTML = (code) => esc(powerText(code)).replace(/\[([a-z ]+)\]/g, (m, n) => FOOD_BY_NAME[n] ? `<span title="${FOOD[FOOD_BY_NAME[n]].name}">${FOOD_SVG[FOOD_BY_NAME[n]]}</span>` : n);
const rangeText = (b) => b.range.map((k) => REGIONS[k]).join(", ");
function cardHTML(id, { tag = "div", cls = "", attrs = "", placed = null, at = "" } = {}) {
  const b = BIRD[id], pc = b.color;
  const badges = placed ? `<div class="c-badges"><div class="eggs" title="${placed.eggs} of ${b.eggs} eggs">${Array.from({ length: b.eggs }, (_, i) => `<i class="egg ${i < placed.eggs ? "on" : ""}"></i>`).join("")}</div>${placed.cache ? `<span class="pill cache" title="Food cached on this bird. Each is worth 1 point.">${placed.cache} cached</span>` : ""}${placed.tuck ? `<span class="pill" title="Cards tucked behind this bird. Each is worth 1 point.">${placed.tuck} tucked</span>` : ""}</div>` : "";
  return `<${tag} class="card ${cls}" ${attrs} data-card="${id}"${at ? ` data-at="${at}"` : ""} style="--pw:${COLORS[pc]?.bg ?? "#b9b1a0"}" ${tag === "button" ? 'type="button"' : ""} aria-label="${esc(b.name)}">
    <span class="c-head"><span class="c-habs">${b.hab.map((h) => `<i class="hb hb-${h}" title="Lives in the ${HAB[h].name}"></i>`).join("")}</span><span class="c-cost">${costHTML(b)}</span></span>
    <span class="c-name">${esc(b.name)}</span><span class="c-latin">${esc(b.latin)}</span>
    <span class="c-art"><img alt="" src="${art(id)}" loading="lazy"></span>
    <span class="c-stats"><b class="c-pts" title="Victory points">${b.pts}</b><span title="${nestName(b.nest)}">${NEST_SVG[b.nest]}</span><span class="c-eggcap" title="Holds up to ${b.eggs} eggs">${FOOD_SVG.egg}${b.eggs}</span><span title="${b.len == null ? "Flightless: counts as any wingspan" : `Wingspan ${b.len} cm`}">${wingText(b)}</span></span>
    ${b.power ? `<span class="c-power" style="--pw:${COLORS[pc].bg}"><b title="${COLOR_TIP[pc]}">${COLORS[pc].label}:</b> ${powerHTML(b.power)}</span>` : ""}
    <span class="c-foot" title="Native to ${rangeText(b)}">${rangeSVG(b.range, `Native to ${rangeText(b)}`)}<span>${esc(rangeText(b))}</span></span>
    ${b.set !== "b" && !placed ? `<span class="c-set">${SETS[b.set]}</span>` : ""}${badges}</${tag}>`;
}
const bonusHTML = (id, me, tag = "div", attrs = "", shared = false) => {
  const c = BONUS_BY[id]; if (!c) return "";
  const now = me ? `<span class="now" title="You have ${c.f(me)} so far, which scores ${bonusPoints(c, me)} points">${c.f(me)} → ${bonusPoints(c, me)} pts</span>` : "";
  return `<${tag} class="bonus" ${attrs}${shared ? ' title="Shared bonus card: every player scores it"' : ""}><b><span>${shared ? "Everyone: " : ""}${esc(c.name)}</span>${now}</b>${esc(c.text)}${c.tiers ? ` <em>${c.tiers.map(([n, p]) => `${n}+: ${p} pts`).join(" · ")}</em>` : ""}</${tag}>`;
};

/* ---------- state ---------- */
const pname = (i) => (i === S.me ? "You" : esc(S.players[i]?.name ?? "?"));
function onState(next) {
  const prevRound = S?.round;
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; }
  if (S.phase !== "play" || !["act", "playExtra"].includes(S.prompt?.k)) { selected = null; cacheFirst = false; }
  const n = S.nudge;
  if (!first && n && n.id > lastNudge && n.to === S.me) { sfx("bell"); toast(`<b>${pname(n.from)}</b> nudged you. It's your move.`); }
  lastNudge = n?.id ?? 0;
  const cid = S.chat?.at(-1)?.id ?? 0; if (!first && cid > lastChat && S.chat.at(-1).p !== S.me) sfx("chat"); lastChat = cid;
  const mine = S.phase === "play" && S.prompt && S.prompt.k !== "wait";
  const promptKey = mine ? S.prompt.k + (S.prompt.hab ?? "") : "";
  if (viewing != null && (!S.players[viewing] || S.phase === "lobby" || (mine && promptKey !== lastPromptKey))) viewing = null;
  lastPromptKey = promptKey;
  if (!first && mine && !lastTurnMine) sfx("turn"); lastTurnMine = mine;
  if (!first && S.round !== prevRound && S.round > 1 && S.phase === "play") { sfx("round"); toast(`Round ${S.round}: ${S.cubes} actions each.`); }
  if (!first && S.phase === "over" && prevRound) sfx("fanfare");
  const receivedAt = performance.now();
  const throws = rollsIn(receivedAt);
  render(); throws.forEach((t) => t()); first = false;
}
function render() {
  const had = peekFor;
  if (S.phase === "lobby") { hidePeek(); show("lobby"); return renderLobby(); }
  show("game");
  renderBar(); renderFeeder(); renderSupply(); renderTray(); renderGoals(); renderMat(); renderHand(); renderPlayers(); renderLog(); renderChat(); renderPrompt();
  if (S.phase === "setup") renderSetup(); else if (setupPick) { setupPick = null; closeModal(); }
  if (S.phase === "over" && !$("#modal").dataset.final) renderFinal();
  keepPeek(had);
}
const me = () => S.players[S.me];

/* ---------- lobby ---------- */
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li class="${p.online ? "" : "off"}" style="--pc:${p.color}">${esc(p.name)}${i === S.host ? '<span class="tag">host</span>' : ""}</li>`).join("") + Array.from({ length: 5 - S.players.length }, () => '<li class="empty">open seat</li>').join("");
  const lock = S.isHost ? "" : "disabled";
  $("#lobbyOpts").innerHTML = `
    <label class="opt-row ${S.isHost ? "" : "locked"}"><input type="checkbox" data-opt="europe" ${S.opts.europe ? "checked" : ""} ${lock}><b>Europe</b><span>${BIRDS.filter((b) => b.set === "e").length} European birds, round-end powers, and new bonus cards and goals.</span></label>
    <label class="opt-row ${S.isHost ? "" : "locked"}"><input type="checkbox" data-opt="oceania" ${S.opts.oceania ? "checked" : ""} ${lock}><b>Oceania</b><span>${BIRDS.filter((b) => b.set === "o").length} birds, the Oceania player mat, nectar as a wild food that washes away at round end, game-end powers, nectar majorities.</span></label>
    <label class="opt-row ${S.isHost ? "" : "locked"}"><input type="checkbox" data-opt="promos" ${S.opts.promos ? "checked" : ""} ${lock}><b>Promo packs</b><span>${BIRDS.filter((b) => b.set === "p").length} birds from the six regional promo packs${S.opts.oceania ? "" : " (nectar eaters need Oceania)"}.</span></label>
    <div class="opt-row locked" style="grid-template-columns:1fr"><b>Round goals</b><span>Competitive ranks players each round. Friendly gives 1 point per item, up to 5.</span>
      <div class="seg" style="margin-top:6px"><button type="button" data-goals="compete" aria-pressed="${S.opts.goals === "compete"}" ${lock}>Competitive</button><button type="button" data-goals="friendly" aria-pressed="${S.opts.goals === "friendly"}" ${lock}>Friendly</button></div></div>`;
  const n = BIRDS.filter((b) => inDeck(b, S.opts)).length;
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
  $("#nudge").innerHTML = w != null && w !== S.me && S.phase !== "over" ? `<button class="icon-btn" data-act="nudge" data-tip="Send a nudge: it pops up on their screen with a bell.">Nudge</button>` : "";
}
function waitingIdx() {
  if (S.phase === "setup") { const i = S.players.findIndex((p) => !p.setup?.done); return i < 0 ? null : i; }
  if (S.phase !== "play") return null;
  return S.prompt.k === "wait" ? S.prompt.p : S.me;
}
const P = () => S.prompt ?? {};
const spanOf = (row) => row.reduce((a, x) => a + (x.wide ? 2 : 1), 0);
const eggsHeld = (p) => HABS.reduce((n, k) => n + p.board[k].reduce((m, x) => m + x.eggs, 0), 0);
// `only` on a prompt lists food kinds as a string; other prompts reuse the field for birds or cards.
const fnames = (ks) => (typeof ks === "string" ? [...ks].map((k) => FOOD[k].name.toLowerCase()).join(" or ") : "food");
/* ---------- dice throws ---------- */
// Each roll in the server log is thrown once over the Birdfeeder. The result is already applied, so a feeder roll only hides the
// feeder's dice until its throw has landed. Late joiners see the throw at its true age.
const seenRolls = new Set();
let feederHeldUntil = 0, feederHold = 0;
// Returns the throws to start once the table is drawn. Marking feeder rolls as held first lets the feeder render hidden from its first frame.
function rollsIn(receivedAt) {
  const rolls = S.rolls ?? [];
  if (rolls.length && rolls.at(-1).id < Math.max(0, ...seenRolls)) seenRolls.clear();
  const start = [];
  for (const r of rolls) {
    if (seenRolls.has(r.id)) continue;
    seenRolls.add(r.id);
    const age = () => Math.max(0, S.serverNow - r.at) + (performance.now() - receivedAt);
    if (age() >= lifeOf(r)) continue;
    if (r.kind === "feeder") {
      const until = performance.now() + r.duration + REST_MS.feeder - age();
      if (until > feederHeldUntil) { feederHeldUntil = until; clearTimeout(feederHold); feederHold = setTimeout(() => $("#feederBody .dice")?.classList.remove("held"), until - performance.now()); }
    }
    start.push(() => {
      if (age() < r.duration) window.sfxRoll?.(r.duration, age());
      throwDice($("#feederThrow"), r, { set: S.opts.oceania ? "oceania" : "base", age });
    });
  }
  return start;
}
function renderFeeder() {
  if (!$("#feederBody")) $("#feeder").innerHTML = '<div id="feederBody"></div><div id="feederThrow"></div>';
  const pr = P(), live = pr.k === "food";
  const ok = (k) => live && (!pr.only || pr.only.includes(k));
  const dice = S.feeder.map((f, i) => { const parts = f.split("/"); return `<div class="die ${parts.length > 1 ? "two" : ""} ${parts.some(ok) ? "live" : ""}">${parts.map((k) => `<button class="half" data-die="${i}" data-f="${k}" ${ok(k) ? "" : "tabindex=-1"} aria-label="Take ${FOOD[k].name}">${FOOD_SVG[k]}</button>`).join("")}</div>`; }).join("");
  $("#feederBody").innerHTML = `<h4>Birdfeeder</h4><div class="dice ${performance.now() < feederHeldUntil ? "held" : ""}">${dice}</div><p class="outside">${5 - S.feeder.length} ${5 - S.feeder.length === 1 ? "die" : "dice"} outside${live && S.canReroll ? ` · <button class="icon-btn" data-act="reroll">Reroll</button>` : ""}</p>`;
}
// Can this food in the supply answer the current prompt?
function foodLive(f) {
  const pr = P(); if (!(me().food[f] > 0)) return false;
  if (pr.k === "trade") { const pay = matOf(S.opts)[pr.hab].pay; return pay.includes("food") || (pay.includes("nectar") && f === "n"); }
  if (pr.k === "reset") return true;
  if (pr.k === "foods") return !pr.only || pr.only.includes(f);
  return false;
}
// Cached food that may pay the current prompt instead of food from the supply: [{ h, i, f }], one per bird and kind.
function cachedLive() {
  const pr = P(), why = pr.k === "foods" && !pr.supply ? "power" : pr.k === "reset" || (pr.k === "trade" && matOf(S.opts)[pr.hab].pay.includes("food")) ? "mat" : null;
  if (!why) return [];
  const seen = new Set();
  return cachedFood(me(), why).filter((t) => (pr.k !== "foods" || !pr.only || pr.only.includes(t.f)) && !seen.has(t.h + t.i + t.f) && seen.add(t.h + t.i + t.f));
}
function renderSupply() {
  const p = me(), keys = S.opts.oceania ? ["w", "s", "f", "b", "m", "n"] : ["w", "s", "f", "b", "m"];
  $("#supply").innerHTML = `<h4>Your food</h4><div class="foods">${keys.map((f) => `<button class="food ${p.food[f] ? "" : "zero"} ${foodLive(f) ? "live" : ""}" data-food="${f}" title="${FOOD[f].name}: ${p.food[f]} in your supply">${FOOD_SVG[f]}${p.food[f]}</button>`).join("")}</div>`;
}
// The deck is drawn as a card back, the same size as a tray card, with the number of cards left on it.
const deckBack = (n, live) => `<button type="button" class="deck ${live ? "live" : ""}" data-tray="deck" title="Deck: ${n} cards left" aria-label="Deck, ${n} cards left"><svg viewBox="0 0 74 100" aria-hidden="true">
  <rect width="74" height="100" fill="#f6f1e2"/><ellipse cx="37" cy="44" rx="26" ry="32" fill="#bcd3e6" opacity=".55" filter="url(#bleed)"/>
  <rect x="3" y="3" width="68" height="94" rx="5" fill="none" stroke="#2f5d7c" stroke-width="1.6"/><rect x="6.5" y="6.5" width="61" height="87" rx="3" fill="none" stroke="#2f5d7c" stroke-width=".7" stroke-dasharray="2 2.2"/>
  <g transform="rotate(32 37 42)"><path d="M37 11C54 25 55 56 37 74 19 56 20 25 37 11Z" fill="#7aa7cf" stroke="#2f5d7c" stroke-width="1.3"/><path d="M37 8V80" stroke="#2f5d7c" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M37 24 46 18M37 33 49 26M37 42 50 35M37 51 49 45M37 60 45 55M37 24 28 18M37 33 25 26M37 42 24 35M37 51 25 45M37 60 29 55" stroke="#2f5d7c" stroke-width=".8" stroke-linecap="round" fill="none"/></g>
  <rect x="22" y="80" width="30" height="14" rx="7" fill="#fdfcf6" stroke="#2f5d7c" stroke-width="1.1"/><text x="37" y="90.4" text-anchor="middle" font-family="Caveat, cursive" font-size="11" font-weight="700" fill="#3a3328">${n}</text></svg></button>`;
function renderTray() {
  const pr = P(), deck = pr.k === "cards", pick = (id) => deck || (pr.k === "trayPick" && (!pr.only || pr.only.includes(id))) || (pr.k === "playExtra" && pr.from === "tray" && canPlay(me(), id));
  $("#tray").innerHTML = `<h4>Bird tray</h4><div class="tray">${S.tray.map((id, i) => cardHTML(id, { tag: "button", cls: `${pick(id) ? "live" : ""} ${selected === id ? "sel" : ""}`, attrs: `data-tray="${i}"` })).join("")}${deckBack(S.deck, deck)}</div>`;
}
function renderGoals() {
  const friendly = S.opts.goals === "friendly", place = ["1st", "2nd", "3rd"];
  $("#goals").innerHTML = `<h4>Round goals <small>${friendly ? "friendly: 1 point per item, up to 5" : "competitive"}</small></h4><ol class="goals">${S.goals.map((g, i) => {
    const done = S.goalCounts[i], cls = i + 1 === S.round ? "now" : i + 1 < S.round || S.phase === "over" ? "done" : "";
    if (!GOAL_BY[g]) return "";
    const right = done?.gone ? "cached on a bird" : done ? `you ${done.counts[S.me]} → ${done.pts[S.me]} pts` : friendly ? `you ${GOAL_BY[g].f(me())}` : `${GOAL_PTS[i].map((n, j) => `${place[j]} ${n}`).join(" · ")} · you ${GOAL_BY[g].f(me())}`;
    return `<li class="${cls}" title="Round ${i + 1} goal. ${friendly ? "Each item scores 1 point, up to 5." : "Most gets the first number of points, then second and third place."}"><i>${i + 1}</i><span>${esc(GOAL_BY[g].text)}</span><em>${right}</em></li>`;
  }).join("")}</ol>`;
}
// Where the selected bird may go: a fresh space, or (Red Kite, Cassowary) over a bird already there.
function placing() { const k = P().k; return selected && (k === "act" || k === "playExtra") ? BIRD[selected] : null; }
const onTopOk = (b, h) => b?.power === "wOnTop" && b.hab.includes(h);
const replaceOk = (b, h) => !!b?.power?.startsWith("wReplace:") && h === { f: "forest", g: "grassland", w: "wetland" }[b.power.split(":")[1]];
const spaceNote = (row, sp) => [sp.reset && row.reset.toLowerCase(), sp.trades && `${sp.trades > 1 ? "twice: " : ""}${row.trade.toLowerCase()}`].filter(Boolean).join(" · ");
const viewStrip = (p) => {
  const keys = S.opts.oceania ? ["w", "s", "f", "b", "m", "n"] : ["w", "s", "f", "b", "m"];
  return `<div class="view-strip" style="--pc:${p.color}"><b>${esc(p.name)}'s field</b><span title="Score so far, before bonus cards">${p.score} points</span>
    <span class="vs-food" title="Food in ${esc(p.name)}'s supply">${keys.map((f) => `<span title="${FOOD[f].name}: ${p.food[f] ?? 0}">${FOOD_SVG[f]}${p.food[f] ?? 0}</span>`).join("")}</span>
    <span title="Cards in their hand">${p.handCount} cards in hand</span><span title="Bonus cards stay hidden until the game ends">${p.bonusCount ?? 0} bonus cards hidden</span>
    <em>${waitingIdx() === S.me && S.phase === "play" ? "It is your turn. " : ""}Click your name to go back.</em></div>`;
};
function renderMat() {
  const v = viewing != null && viewing !== S.me && S.players[viewing] ? viewing : null;
  if (v == null) viewing = null;
  const own = v == null, owner = own ? S.me : v, p = S.players[owner];
  const pr = own ? P() : {}, canAct = pr.k === "act", mat = matOf(S.opts), sel = own ? placing() : null;
  $("#mat").classList.toggle("viewing", !own);
  $("#mat").innerHTML = (own ? "" : viewStrip(p)) + HABS.map((h) => {
    const row = p.board[h], col = spanOf(row), rowMat = mat[h], space = rowMat.spaces[Math.min(col, 5)];
    const width = sel?.power === "wSideways" ? 2 : 1;
    const eggCost = pr.k !== "playExtra" ? EGG_COST[col] : pr.free || pr.noEgg ? 0 : Math.max(0, EGG_COST[col] - (pr.eggOff ?? 0));
    const selOk = sel && sel.hab.includes(h) && (pr.k !== "playExtra" || !pr.target || pr.target === h) && col + width <= 5 && eggsHeld(p) >= eggCost;
    const note = spaceNote(rowMat, space), gain = { forest: "food", grassland: "eggs", wetland: "cards" }[h];
    const ht = own ? "button" : "div", hAttr = own ? `type="button" data-act-hab="${h}"` : "";
    const hTip = `${HAB[h].name}: ${HAB[h].action.toLowerCase()}, ${space.n} ${space.n === 1 ? gain.replace(/s$/, "") : gain} now${note ? `, then ${note}` : ""}.${own ? (canAct && !selected ? " Click to take this action." : " Birds here fire their brown powers after the action, right to left.") : ""}`;
    const head = `<${ht} class="row-head ${own && canAct && !selected ? "live" : ""}" ${hAttr} style="--pc:${p.color}" title="${esc(hTip)}"><b>${HAB[h].name}</b><span class="rh-act">${HAB[h].action} <em>${space.n} ${FOOD_SVG[{ forest: "*", grassland: "egg", wetland: "card" }[h]]}</em></span>${note ? `<small>+ ${note}</small>` : ""}<span class="cubes" title="Action cubes used here">${"<i></i>".repeat(p.cubes[h])}</span></${ht}>`;
    const birds = row.map((x, i) => {
      const live = own && (((pr.k === "eggs" || pr.k === "layOn") && x.eggs < BIRD[x.id].eggs && (!pr.only || pr.only.some(([a, b]) => a === h && b === i)))
        || (pr.k === "trade" && mat[pr.hab].pay.includes("egg") && x.eggs > 0) || (pr.k === "eggOff" && x.eggs > 0 && !(pr.other && pr.hab === h && pr.i === i))
        || (pr.k === "repeat" && pr.hab === h && pr.opts.includes(i)) || (pr.k === "bird" && pr.only.some(([a, b]) => a === h && b === i)) || onTopOk(sel, h) || replaceOk(sel, h));
      const face = own ? { tag: "button", cls: live ? "live" : "", attrs: `data-bird="${h}:${i}"` } : { tag: "div" };
      return `<div class="slot" style="grid-column:span ${x.wide ? 2 : 1}">${cardHTML(x.id, { ...face, placed: x, at: `${owner}:${h}:${i}` })}</div>`;
    });
    const empty = Array.from({ length: 5 - col }, (_, k) => {
      const at = col + k, next = rowMat.spaces[at + 1], open = k === 0 && selOk, marks = (next.reset ? "↻" : "") + "+".repeat(next.trades);
      const tip = `${EGG_COST[at] ? `Playing a bird here costs ${EGG_COST[at]} egg${EGG_COST[at] > 1 ? "s" : ""}.` : "Playing a bird here costs no eggs."} Once filled, the ${HAB[h].action.toLowerCase()} action gives ${next.n}${spaceNote(rowMat, next) ? `, with an upgrade: ${spaceNote(rowMat, next)}` : ""}.`;
      return `<div class="slot ${open ? "open" : ""}" ${open ? `data-slot="${h}" role="button" tabindex="0"` : ""} title="${esc(tip)}"><span class="slot-cost">${EGG_COST[at] ? `${EGG_COST[at]}×${FOOD_SVG.egg}` : ""}</span><span class="slot-gain">+${next.n}</span>${marks ? `<span class="slot-mark">${marks}</span>` : ""}</div>`;
    });
    return `<section class="row row-${h}"><div style="display:contents">${head}</div><div class="slots">${birds.join("")}${empty.join("")}</div></section>`;
  }).join("");
}
// Can p play this bird now? Food (or the Goshawk's cards), or the Red Kite's free play over a bird.
const canPlay = (p, id) => !!P().free || !!playCost(BIRD[id], p.food, p.hand.length - (p.hand.includes(id) ? 1 : 0), S.opts.oceania, cachedFood(p, "play")) || (BIRD[id].power === "wOnTop" && BIRD[id].hab.some((h) => p.board[h].length > 0));
function renderHand() {
  const p = me(), pr = P();
  $("#handCount").textContent = p.hand?.length ?? 0;
  const live = (id) => (pr.k === "tuck" && (!pr.only || pr.only.includes(id))) || pr.k === "card" || (pr.k === "trade" && matOf(S.opts)[pr.hab].pay.includes("card"))
    || (pr.k === "playExtra" && !pr.from && !pr.cards && BIRD[id].hab.some((h) => !pr.target || pr.target === h) && canPlay(p, id));
  $("#hand").innerHTML = (p.hand ?? []).map((id) => cardHTML(id, { tag: "button", cls: `${selected === id ? "sel" : ""} ${pr.k === "act" && !canPlay(p, id) ? "poor" : ""} ${live(id) ? "live" : ""}`, attrs: `data-hand="${id}"` })).join("");
  $("#bonus").innerHTML = (p.bonus ?? []).map((id) => bonusHTML(id, p)).join("") + (S.shared ?? []).map((id) => bonusHTML(id, p, "div", "", true)).join("");
}
function renderPlayers() {
  const w = waitingIdx();
  $("#players").innerHTML = S.players.map((p, i) => {
    const birds = HABS.reduce((a, h) => a + p.board[h].length, 0), eggs = HABS.reduce((a, h) => a + p.board[h].reduce((x, y) => x + y.eggs, 0), 0), fd = Object.values(p.food).reduce((a, n) => a + n, 0);
    return `<button type="button" class="pl ${i === w ? "turn" : ""} ${p.online ? "" : "off"} ${i === S.me ? "me" : ""} ${i === viewing ? "viewed" : ""}" style="--pc:${p.color}" data-view="${i}" aria-pressed="${i === (viewing ?? S.me)}" title="${i === S.me ? (viewing != null ? "Back to your board" : "Your board") : i === viewing ? `Showing ${esc(p.name)}'s board. Click to go back to yours` : `Click to see ${esc(p.name)}'s board`}${i === w ? ". It is their move." : ""}">
    <b>${i === S.me ? "You" : esc(p.name)}</b><span class="sc" title="Score so far, before bonus cards">${p.score} pts</span>
    <small><span title="Birds on the table">${birds} birds</span> · <span title="Eggs on the table">${eggs} eggs</span> · <span title="Cards in hand">${p.handCount} cards</span> · <span title="Food in supply">${fd} food</span>${S.phase === "play" ? ` · <span title="Actions left this round">${S.cubes - p.used} left</span>` : ""}</small></button>`;
  }).join("");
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
const PAY_HOW = { card: "a card in your hand", food: "a food in your supply", egg: "a bird with an egg", nectar: "a nectar in your supply" };
function renderPrompt() {
  const el = $("#prompt"), pr = P(); el.className = "";
  if (S.phase !== "play") { el.innerHTML = S.phase === "setup" ? (me().setup?.done ? "Waiting for everyone to choose their start." : "") : ""; el.className = "wait"; return; }
  const skip = (t = "Skip") => `<button class="btn" data-act="skip">${t}</button>`;
  const src = BIRD[S.players[pr.owner ?? S.me]?.board[pr.hab]?.[pr.i]?.id], who = src ? `${esc(src.name)}: ` : "";
  const row = pr.hab && matOf(S.opts)[pr.hab];
  const foodsFx = { trade: "discard 1 food to swap it for another kind", discardPlay: `discard 1 food to play another bird in your ${HAB[pr.target]?.name}`,
    payTuck: `discard 1 ${pr.only ? fnames(pr.only) : "food"} to tuck ${pr.n} cards`,
    roundTuck: `discard up to ${pr.max} ${pr.only ? fnames(pr.only) : "food"}, tucking 1 card for each (${pr.count ?? 0} so far)`, kea: `discard food to draw more bonus cards (${pr.drawn?.length ?? 0} drawn)` }[pr.fx] ?? esc(pr.text ?? "discard food");
  // Cached food a bird lets you spend here, offered beside the supply.
  const cached = cachedLive().map((t) => `<button class="food" data-cfood="${t.f}" data-from="${t.h}:${t.i}" title="Cached on ${esc(BIRD[me().board[t.h][t.i].id].name)}">${FOOD_SVG[t.f]} cached</button>`).join("");
  const cachedNote = cached ? ` Or spend cached food: <span class="chooser">${cached}</span>` : "";
  const look = (o) => pr.look === "bonus" && BONUS_BY[o.v] ? bonusHTML(o.v, me(), "button", `data-pick="${esc(o.v)}" style="color:var(--ink);white-space:normal"`)
    : pr.look === "cards" && BIRD[o.v] ? cardHTML(o.v, { tag: "button", attrs: `data-pick="${esc(o.v)}"` }) : `<button class="btn" data-pick="${esc(o.v)}">${esc(o.label)}</button>`;
  const playWhat = pr.cards ? "one of these birds" : pr.from === "tray" ? "a bird from the tray" : "another bird";
  const playCostNote = pr.free ? " at no cost" : pr.noEgg ? " for no eggs" : pr.eggOff ? ` for ${pr.eggOff} egg less` : "";
  // The drawn cards cover part of the mat, so they fold away once one is chosen.
  const playHow = pr.cards && pr.cards.includes(selected) ? `Place ${esc(BIRD[selected].name)} in a lit space. <button class="btn" data-act="unselect">Choose another</button>`
    : pr.cards ? `<span class="chooser">${pr.cards.map((id) => cardHTML(id, { tag: "button", cls: selected === id ? "sel" : "", attrs: `data-offer="${id}"` })).join("")}</span> Click one, then a lit space.`
    : pr.from === "tray" ? "Click it in the tray, then a lit space." : pr.target ? "Click it in your hand." : "Click it in your hand, then a lit space.";
  const cacheToggle = selected && cachedFood(me(), "play").length ? ` <button class="btn" data-act="cachefirst" aria-pressed="${cacheFirst}">${cacheFirst ? "Paying with cached food first" : "Pay with cached food first"}</button>` : "";
  const tuckLeft = pr.then === "upTo" ? pr.left - pr.count : pr.then === "row" ? pr.targets.length - pr.count : 1;
  const chooseKeys = (pr.only ? [...pr.only] : ["w", "s", "f", "b", "m", ...(S.opts.oceania ? ["n"] : [])]).filter((f) => f !== pr.not);
  const sel = selected && BIRD[selected];
  const t = {
    act: sel ? `Place ${esc(sel.name)} in a lit space${sel.power === "wOnTop" ? " or on top of a lit bird" : ""}${sel.power?.startsWith("wReplace:") ? " or over a lit bird to replace it" : ""}.${cacheToggle} <button class="btn" data-act="unselect">Cancel</button>` : "Your turn: play a bird from your hand, or pick a habitat to use its action.",
    trade: `Optional: ${row?.trade.toLowerCase()}. Click ${row?.pay.map((k) => PAY_HOW[k]).join(" or ")}.${cachedNote} ${skip("No thanks")}`,
    reset: `Optional: ${row?.reset?.toLowerCase()}. Click a food in your supply.${cachedNote} ${skip("No thanks")}`,
    food: `${who}Take ${pr.n} ${pr.only ? fnames(pr.only) : "food"} from the birdfeeder${pr.cache ? " to cache on the bird" : ""}.`,
    eggs: `Lay ${pr.n} more egg${pr.n > 1 ? "s" : ""} on your birds. ${skip("Stop")}`,
    layOn: `${who}lay 1 egg on ${pr.only ? "a lit bird" : "any of your birds"}. ${skip()}`,
    bird: `${who}${esc(pr.text ?? "click a lit bird")}. ${pr.optional ? skip("Done") : ""}`,
    cards: `Draw ${pr.n} more card${pr.n > 1 ? "s" : ""} from the tray or the deck.`,
    tuck: `${who}tuck ${pr.only ? "a lit card" : "a card"} from your hand${tuckLeft > 1 ? ` (up to ${tuckLeft} more)` : ""}? ${skip(pr.count ? "Stop" : "Skip")}`,
    card: pr.optional ? `${who}discard any cards from your hand (${pr.count ?? 0} so far). ${skip("Done")}` : `Discard ${pr.n} card${pr.n > 1 ? "s" : ""} from your hand.`,
    eggOff: `${who}discard an egg from ${pr.other ? "another bird" : "one of your birds"}${pr.food ? ` for ${pr.food} food` : ` to draw ${pr.draw} cards`}? ${skip()}`,
    chooseFood: `${pr.all ? "Name a food every player gains" : `Choose a food (${pr.n} left)`}: <span class="chooser">${chooseKeys.map((f) => `<button class="food" data-choose="${f}" title="${FOOD[f].name}">${FOOD_SVG[f]}</button>`).join("")}</span>`,
    repeat: `${who}pick another ${src?.power === "repeatHunt" ? "hunting" : "brown"} power in this row to use again. ${skip()}`,
    playExtra: `${who}play ${playWhat} in ${pr.target ? `your ${HAB[pr.target]?.name}` : "any habitat"}${playCostNote}. ${playHow}${cacheToggle} ${skip()}`,
    bonusPick: `Keep ${pr.keep > 1 ? pr.keep : "one"} bonus card${pr.keep > 1 ? "s" : ""}: <span class="chooser">${(pr.opts ?? []).map((id) => bonusHTML(id, me(), "button", `data-bonus="${id}" style="color:var(--ink);white-space:normal"`)).join("")}</span>`,
    pick: `${who}${pr.text ? `${esc(pr.text)}: ` : ""}<span class="chooser">${(pr.opts ?? []).map(look).join("")}</span> ${pr.optional ? skip() : ""}`,
    foods: `${who}${foodsFx}. Click a food in your supply.${cachedNote} ${pr.optional === false ? "" : skip(pr.max > 1 ? "Done" : "Skip")}`,
    trayPick: `${who}take a lit card from the bird tray.`,
    wait: `Waiting for ${pname(pr.p)}…`,
  }[pr.k] ?? "";
  el.innerHTML = t; if (pr.k === "wait") el.className = "wait"; else if (/class="(card|bonus)/.test(t)) el.className = "tall";
}

/* ---------- clicks ---------- */
$("#stage").addEventListener("click", (e) => {
  const t = e.target.closest("button, [data-slot]"); if (!t || !S) return;
  const pr = P(), d = t.dataset;
  if (d.act === "nudge") return send({ type: "nudge" });
  if (d.act === "skip") return send({ type: "skip" });
  if (d.act === "reroll") return send({ type: "reroll" });
  if (d.act === "unselect") { selected = null; return render(); }
  if (d.act === "cachefirst") { cacheFirst = !cacheFirst; return render(); }
  if (d.cfood) { const [h, i] = d.from.split(":"), from = [h, +i]; return send(pr.k === "trade" ? { type: "trade", food: d.cfood, from } : { type: "food", f: d.cfood, from }); }
  if (d.offer) { selected = selected === d.offer ? null : d.offer; viewing = null; sfx("pick"); return render(); }
  if (d.view != null) { const i = +d.view; viewing = i === S.me || i === viewing ? null : i; hidePeek(); return render(); }
  if (d.tab) return setTab(d.tab);
  if (t.id === "rulesBtn") return openModal(rulesHTML());
  if (t.id === "soundBtn") { toggleSound(); return syncSound(); }
  if (d.die != null) return pr.k === "food" && send({ type: "die", i: +d.die, f: d.f });
  if (d.choose) return send({ type: "food", f: d.choose });
  if (d.pick != null) return send({ type: "pick", v: d.pick });
  if (d.bonus) return send({ type: "bonus", id: d.bonus });
  if (d.tray != null && pr.k === "playExtra" && pr.from === "tray" && d.tray !== "deck") {
    const id = S.tray[+d.tray]; if (!canPlay(me(), id)) { toast(`Not enough food for ${esc(BIRD[id].name)}.`, "bad"); return tapPeek(t); }
    if (pr.target) return send({ type: "play", bird: id, ...playWith() });
    selected = selected === id ? null : id; viewing = null; sfx("pick"); return render();
  }
  if (d.tray != null) return pr.k === "cards" || pr.k === "trayPick" ? send({ type: "draw", from: d.tray === "deck" ? "deck" : +d.tray }) : tapPeek(t);
  if (d.food) return foodLive(d.food) && send(pr.k === "trade" ? { type: "trade", food: d.food } : { type: "food", f: d.food });
  if (d.actHab) { if (pr.k !== "act") return; if (selected) return; sfx("pick"); return send({ type: "action", hab: d.actHab }); }
  if (d.slot) { if (placing()) { send({ type: "play", bird: selected, hab: d.slot, ...playWith() }); selected = null; sfx("flip"); } return; }
  if (d.bird) {
    const [h, i] = d.bird.split(":"), sel = placing();
    if (onTopOk(sel, h)) { send({ type: "play", bird: selected, hab: h, onTop: +i }); selected = null; sfx("flip"); return; }
    if (replaceOk(sel, h)) { send({ type: "play", bird: selected, hab: h, replace: +i }); selected = null; sfx("flip"); return; }
    if (pr.k === "eggs" || pr.k === "layOn" || pr.k === "eggOff" || pr.k === "bird") return send({ type: "egg", hab: h, i: +i });
    if (pr.k === "trade") return send({ type: "trade", hab: h, i: +i });
    if (pr.k === "repeat") return send({ type: "bird", i: +i });
    return tapPeek(t);
  }
  if (d.hand) {
    const id = d.hand;
    if (pr.k === "tuck") return send({ type: "tuck", card: id });
    if (pr.k === "card") return send({ type: "card", card: id });
    if (pr.k === "trade") return send({ type: "trade", card: id });
    if (pr.k === "playExtra" && (pr.from || pr.cards)) return tapPeek(t);
    if (pr.k === "playExtra" && pr.target) return send({ type: "play", bird: id, ...playWith() });
    if (pr.k === "act" || pr.k === "playExtra") {
      if (!canPlay(me(), id)) { toast(`Not enough food for ${esc(BIRD[id].name)}.`, "bad"); return tapPeek(t); }
      selected = selected === id ? null : id; viewing = null; sfx("pick"); return render();
    }
    return tapPeek(t);
  }
});
// Extra fields for a play message: whether cached food should be spent before food from the supply.
const playWith = () => (cacheFirst && cachedFood(me(), "play").length ? { cacheFirst: true } : {});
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
/* ---------- hover preview and tooltips ---------- */
// One shared preview shows any card in full (all text, no clamps) beside the card under the pointer. Tooltips are instant
// replacements for the slow native title: the first hover moves `title` into `data-tip`.
const hoverOK = matchMedia("(hover: hover)"), touchOnly = matchMedia("(hover: none)");
const peekEl = $("#peek"), tipEl = $("#tip");
let peekFor = null, tipFor = null, lastXY = [0, 0];
const placedAt = (at) => { const [o, h, i] = at.split(":"); return S?.players[+o]?.board[h]?.[+i] ?? null; };
function peekHTML(id, placed) {
  const b = BIRD[id], c = COLORS[b.color];
  const tags = [SETS[b.set] + " set", b.hunter && "Hunter: its power hunts for a bird", b.flock && "Flocking"].filter(Boolean);
  return `<div class="pk-card" style="--pw:${c?.bg ?? "#b9b1a0"}">
    <div class="pk-top"><span class="pk-habs">${b.hab.map((h) => `<span><i class="hb hb-${h}"></i>${HAB[h].name}</span>`).join("")}</span><span class="pk-cost">Food: ${b.cost.length ? b.cost.map((k) => `${FOOD_SVG[k]}${FOOD[k].name}`).join(b.alt ? " or " : ", ") : "none"}</span></div>
    <div class="pk-name">${esc(b.name)}</div><div class="pk-latin">${esc(b.latin)}</div>
    <div class="pk-art"><img alt="" src="${art(id)}"></div>
    <div class="pk-stats"><b class="pk-pts">${b.pts}<small>points</small></b><span>${NEST_SVG[b.nest]} ${nestName(b.nest)}</span><span>${FOOD_SVG.egg} Holds up to ${b.eggs} egg${b.eggs === 1 ? "" : "s"}</span><span>${b.len == null ? "Flightless: counts as any wingspan" : `Wingspan ${b.len} cm`}</span></div>
    ${b.power ? `<div class="pk-power"><b>${c.label}</b><i class="pk-when">${COLOR_TIP[b.color]}</i>${powerHTML(b.power)}</div>` : '<div class="pk-power none">No power</div>'}
    <div class="pk-foot">${rangeSVG(b.range, `Native to ${rangeText(b)}`)}<span>Native to ${esc(rangeText(b))}</span></div>
    <div class="pk-tags">${tags.map((t) => `<span>${t}</span>`).join("")}</div>
    ${placed ? `<div class="pk-state"><span>${placed.eggs} of ${b.eggs} eggs</span>${placed.cache ? `<span>${placed.cache} cached food</span>` : ""}${placed.tuck ? `<span>${placed.tuck} tucked cards</span>` : ""}</div>` : ""}</div>`;
}
// Puts a popup beside `r`, on the first listed side with room, clamped inside the window. The stage is scaled by --k, so popups are too.
function placePop(el, r, sides) {
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--k")) || 1, g = 8, vw = innerWidth, vh = innerHeight;
  el.style.transform = `scale(${k})`;
  const w = el.offsetWidth * k, h = el.offsetHeight * k;
  const room = { right: r.right + g + w <= vw - 4, left: r.left - g - w >= 4, below: r.bottom + g + h <= vh - 4, above: r.top - g - h >= 4 };
  const side = sides.find((x) => room[x]) ?? sides[0];
  const mid = (a, b) => a + b / 2;
  let x = side === "right" ? r.right + g : side === "left" ? r.left - g - w : mid(r.left, r.width) - w / 2;
  let y = side === "below" ? r.bottom + g : side === "above" ? r.top - g - h : mid(r.top, r.height) - h / 2;
  x = Math.min(Math.max(4, x), Math.max(4, vw - w - 4)); y = Math.min(Math.max(4, y), Math.max(4, vh - h - 4));
  el.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
}
function showPeek(card) {
  const at = card.dataset.at, r = card.getBoundingClientRect();
  peekEl.innerHTML = peekHTML(card.dataset.card, at ? placedAt(at) : null); peekEl.classList.add("on"); peekFor = card; hideTip();
  const sides = card.closest("#hand") ? ["above", "right", "left"] : card.closest("#tray") ? ["below", "left", "right"] : card.closest("#mat") ? (r.left + r.width / 2 < innerWidth * 0.55 ? ["right", "left", "below"] : ["left", "right", "below"]) : ["right", "left", "below", "above"];
  placePop(peekEl, r, sides);
}
function hidePeek() { peekFor = null; peekEl.classList.remove("on"); }
function hideTip() { tipFor = null; tipEl.classList.remove("on"); }
function tapPeek(el) { if (touchOnly.matches && el?.dataset?.card) showPeek(el); }
function tipOver(target) {
  const el = target.closest?.("[title], [data-tip]");
  if (el === tipFor) return;
  tipFor = el;
  if (el?.title) { if (!el.getAttribute("aria-label") && !el.textContent.trim()) el.setAttribute("aria-label", el.title); el.dataset.tip = el.title; el.removeAttribute("title"); }
  if (!el || !hoverOK.matches || el.closest("[data-card]") || !el.dataset.tip) return tipEl.classList.remove("on");
  tipEl.textContent = el.dataset.tip; tipEl.classList.add("on"); placePop(tipEl, el.getBoundingClientRect(), ["below", "above", "right", "left"]);
}
document.addEventListener("mouseover", (e) => {
  lastXY = [e.clientX, e.clientY];
  if (!hoverOK.matches) return;
  const c = e.target.closest?.("[data-card]");
  if (c !== peekFor) c ? showPeek(c) : hidePeek();
  tipOver(e.target);
});
document.addEventListener("mousemove", (e) => { lastXY = [e.clientX, e.clientY]; });
document.addEventListener("mouseleave", () => { hidePeek(); hideTip(); });
document.addEventListener("focusin", (e) => { const c = e.target.closest?.("[data-card]"); if (c && c.matches(":focus-visible")) showPeek(c); });
document.addEventListener("focusout", (e) => { if (e.target.closest?.("[data-card]") === peekFor) hidePeek(); });
document.addEventListener("click", () => { hideTip(); if (!touchOnly.matches || peekFor) hidePeek(); }, true);
addEventListener("scroll", () => { hidePeek(); hideTip(); }, true);
addEventListener("keydown", (e) => { if (e.key === "Escape") hidePeek(); });
// A re-render replaces the cards. If the pointer is still over one, show it again for the new element.
function keepPeek(had) {
  if (!had || had.isConnected) return;
  hidePeek();
  if (!hoverOK.matches) return;
  const c = document.elementFromPoint(...lastXY)?.closest?.("[data-card]"); if (c) showPeek(c);
}
// The hand only scrolls sideways, so the mouse wheel's up and down motion moves it along.
$("#hand").addEventListener("wheel", (e) => {
  const h = e.currentTarget; if (h.scrollWidth <= h.clientWidth) return;
  const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  h.scrollLeft += e.deltaMode === 1 ? d * 16 : e.deltaMode === 2 ? d * h.clientWidth : d; e.preventDefault();
}, { passive: false });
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
// The symbols on cards and the mat, drawn with the same icons the game uses.
const lg = (icon, text, cls = "") => `<div class="lg"><span class="lg-i ${cls}">${icon}</span><span>${text}</span></div>`;
function legendHTML() {
  const foods = ["w", "s", "f", "b", "m", "n"].map((k) => lg(FOOD_SVG[k], `<b>${FOOD[k].name}</b>${k === "n" ? ". Oceania only: a wild food that is lost at round end." : ""}`)).join("");
  const habs = HABS.map((h) => lg(`<i class="hb hb-${h}"></i>`, `<b>${HAB[h].name}</b>. A dot at the top left of a card shows each habitat the bird can live in.`)).join("");
  return `<div class="legend">
    ${lg(NEST_SVG.cup, "<b>Cup nest</b>")}${lg(NEST_SVG.cavity, "<b>Cavity nest</b>")}${lg(NEST_SVG.ground, "<b>Ground nest</b>")}${lg(NEST_SVG.platform, "<b>Platform nest</b>")}
    ${lg(NEST_SVG.any, "<b>Star nest: wild.</b> It counts as any nest type for bonus cards and round goals.")}${lg(NEST_SVG.none, "<b>No nest.</b> The bird has no nest of its own.")}
    ${lg(FOOD_SVG.egg, "<b>Egg limit.</b> The number beside the egg is the most eggs the bird can hold. Each egg on your birds is worth 1 point.")}
    ${lg("4", "<b>Points.</b> The big number is the bird's victory points.", "pts")}
    ${lg("38 cm", "<b>Wingspan</b> in centimetres. Flightless birds count as any wingspan for hunts and bonus cards.", "txt")}
    ${habs}
  </div>
  <h3>Food</h3><div class="legend">${foods}
    ${lg(FOOD_SVG["*"], "<b>Any food.</b> In a cost, the star means one food of your choice.")}
    ${lg("/", "<b>Or.</b> A slash between two foods means you pay either one.", "txt")}
    ${lg("2 for 1", "<b>Swap.</b> Any 2 food can stand in for 1 food you lack when you pay for a bird.", "txt")}
  </div>
  <h3>On the table</h3><div class="legend">
    ${lg(rangeSVG(["N", "E"], "Range map"), "<b>Range map.</b> The coloured continents are where the bird is native.", "map")}
    ${lg(FOOD_SVG.card, "<b>Cards.</b> The Wetland action draws cards, from the bird tray or the face-down deck.")}
    ${lg("+", "<b>Upgrade space.</b> An optional trade: discard a card, food or egg for one more of what the row gives.", "txt")}
    ${lg("↻", "<b>Reset space</b> (Oceania mat). Discard a food to reset the birdfeeder or the bird tray.", "txt")}
    ${lg("1×", "<b>Egg cost.</b> The eggs you must spend to play a bird into that column.", "txt")}
    ${lg('<i class="cube"></i>', "<b>Action cubes.</b> The small squares on a habitat show the actions you have used there.")}
  </div>`;
}
function rulesHTML() {
  return `<h2>How to play</h2>
  <p>Over 4 rounds you build a field of birds in three habitats. Each habitat powers one action, and the more birds live there, the stronger it gets. Most points wins.</p>
  <h3>Reading a card</h3>${legendHTML()}
  <h3>On your turn</h3><ul>
  <li><b>Play a bird:</b> pick a card in your hand, then a lit space in a habitat it can live in. Pay its food (any 2 food can stand in for 1) and the column's egg cost (0, 1, 1, 2, 2).</li>
  <li><b>Woodland, gain food:</b> take dice from the birdfeeder. If every die shows the same food you may reroll them.</li>
  <li><b>Meadow, lay eggs:</b> put eggs on birds, up to each bird's egg limit.</li>
  <li><b>Wetland, draw cards:</b> take from the face-up tray or the deck. The tray refills at the end of your turn.</li>
  <li>Each row gives more as it fills. Marked spaces (+) offer an optional upgrade: discard a card, food or egg for one more of what the row gives. With Oceania, the Oceania mat is used: its rows differ, and spaces marked ↻ let you discard a food to reset the birdfeeder or the bird tray.</li>
  <li>After a habitat action, the brown powers in that row fire from right to left.</li></ul>
  <h3>Powers</h3><ul>
  <li><b style="color:${COLORS.brown.bg}">When activated</b>: each time you use that habitat's action.</li>
  <li><b style="color:${COLORS.white.bg}">When played</b>: once, as the bird comes into play.</li>
  <li><b style="color:${COLORS.pink.bg}">Once between turns</b>: triggers on another player's action and resolves for you automatically.</li>
  <li><b style="color:${COLORS.teal.bg}">Round end</b> (Europe) powers fire before the round goal is scored; <b style="color:${COLORS.yellow.bg}">Game end</b> (Oceania) powers fire after round 4.</li>
  <li>Flightless birds count as any wingspan for hunts and bonus cards. The map in each card's footer shows where the bird lives.</li></ul>
  <h3>Rounds and scoring</h3><ul>
  <li>Rounds give ${CUBES.join(", ")} actions each. After each round the round goal is scored and the tray is refreshed.</li>
  <li>Some birds let you spend the food cached on them. When that food can pay for something, it is offered next to your supply; when you play a bird, your supply pays first unless you choose otherwise.</li>
  <li>At the end: bird points, bonus cards, round goals, 1 per egg, 1 per cached food, 1 per tucked card${S?.opts.oceania ? ", and 5/2 points for the most nectar spent in each habitat" : ""}.</li>
  ${S?.opts.oceania ? "<li>Nectar is wild when paying for birds or trading. Unspent nectar is lost at round end.</li>" : ""}</ul>
  <div class="modal-foot"><button class="btn" data-act="close">Close</button></div>`;
}

/* ---------- misc ---------- */
function toast(msg, kind = "") { const box = $("#toasts"); for (const o of box.children) if (o.innerHTML === msg) o.remove(); while (box.children.length > 2) box.firstChild.remove(); const t = document.createElement("div"); t.className = "toast " + kind; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3600); setTimeout(() => t.remove(), 4100); }
function syncSound() { $("#soundBtn").textContent = window.soundOn?.() ? "Sound on" : "Sound off"; }
boot();
