// Toybox Skirmish table client (crayon look). The server sends only what this general may see.
import { TROOPS, STRENGTHS, COPIES, RACK_MAX, TERRAINS, terrainById, adjacency, ruleText, spotTip } from "/terrains.js";
import { mapArtHTML, mapTint } from "/mapart.js";
import { artSVG } from "/art.js";

const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SIDE = ["B", "R"], SIDE_NAME = ["Blue", "Red"];
const lbl = (v) => (v === "J" ? "★" : v);

// ---------- connection ----------
let S = null, ws = null, seat = null, retry = 0, retryT = 0, sel = null, pick = null, lastSeq = 0;
let soundOn = localStorage.getItem("tb-sound") !== "off";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "tb-seat-" + c;
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); $("#home").hidden = true; $("#game").hidden = false; connect(); }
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

// /?map=<id> shows an empty board for that map with no table behind it ("&demo" scatters a few toys, "&side=1" views it as Red).
function preview(id) {
  const t = terrainById(id), adj = adjacency(t), put = (k, p, v) => { if (V.stacks[k]) V.stacks[k].push({ p, v }); };
  const V = { code: "VIEW", phase: "play", you: params.get("side") === "1" ? 1 : 0, isHost: false, score: [0, 0], terrain: t.id, randomTerrain: false, baseEffects: true, log: [], turn: 0, first: 0, winner: null,
    players: [{ name: "Blue", side: "B", online: true }, { name: "Red", side: "R", online: true }], stacks: Object.fromEntries(Object.keys(t.nodes).filter((k) => t.nodes[k].kind !== "hq").map((k) => [k, []])),
    medals: [0, 0], regionsTaken: t.regions.map(() => null), discard: [], reserve: [20, 20], rackCount: [4, 4], rack: [7, 6, 3, 1], locked: [null, null], pending: null, slots: null, canDraw: false, last: null, boxed: null };
  if (params.has("demo")) for (const [p, side] of [[0, "B"], [1, "R"]]) {
    const hq = Object.keys(t.nodes).find((k) => t.nodes[k].kind === "hq" && t.nodes[k].side === side);
    adj[hq].filter((k) => t.nodes[k].kind === "base" && !t.nodes[k].allow).slice(0, 2).forEach((k, i) => { put(k, p, [3, 6][i]); adj[k].filter((m) => t.nodes[m].kind === "base" && !t.nodes[m].allow && !V.stacks[m].length).slice(0, 1).forEach((m) => put(m, p, 2)); });
  }
  S = V; $("#home").hidden = true; $("#game").hidden = false; render();
}

async function boot() {
  if (params.get("map")) return preview(params.get("map"));
  $("#hero").innerHTML = ["dino", "duck", "unicorn", "robot"].map((k) => artSVG(k)).join("");
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("tb-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => { e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim(); localStorage.setItem("tb-name", name); try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; } };

// ---------- sound ----------
let actx = null;
function tone(f, at = 0, dur = 0.18, type = "triangle", g = 0.08) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
const sfx = { place: () => { tone(330, 0, 0.1); tone(440, 0.06, 0.12); }, medal: () => [660, 880, 1100].forEach((f, i) => tone(f, i * 0.08, 0.25, "sine")), turn: () => { tone(523, 0, 0.15); tone(784, 0.1, 0.25); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.5)), lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.4)) };
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("tb-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); };
$("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn));

// ---------- toy facts (abilities + counts, for hover and the Toy box panel) ----------
function counts(V, p) { // what this general's copies of each toy are doing right now
  const c = Object.fromEntries(STRENGTHS.map((v) => [v, { board: 0, covered: 0, discard: 0, rack: 0 }]));
  if (V.stacks) for (const st of Object.values(V.stacks)) st.forEach((t, i) => { if (t.p === p) c[t.v][i === st.length - 1 ? "board" : "covered"]++; });
  for (const d of V.discard ?? []) if (d.p === p) c[d.v].discard++;
  if (p === V.you && V.rack) for (const v of V.rack) c[v].rack++;
  for (const v of STRENGTHS) { const k = c[v]; k.unseen = COPIES - k.board - k.covered - k.discard - k.rack; }
  return c;
}
function toyFacts(V, v) {
  const lines = [0, 1].map((p) => {
    const k = counts(V, p)[v], parts = [];
    if (k.board) parts.push(`${k.board} on top`); if (k.covered) parts.push(`${k.covered} covered`); if (k.rack) parts.push(`${k.rack} in your rack`);
    if (k.discard) parts.push(`${k.discard} discarded`); parts.push(`${k.unseen} ${p === V.you ? "in reserve or boxed" : "unseen"}`);
    return `<div class="tf-row"><span class="dot ${SIDE[p]}"></span>${esc(V.players[p]?.name ?? SIDE_NAME[p])}: ${parts.join(" · ")}</div>`;
  }).join("");
  return `<b>${esc(TROOPS[v].name)}</b> <span class="str">${lbl(v)}</span><p>${esc(TROOPS[v].text)}</p><div class="tf-count">${COPIES} per general (${COPIES * 2} in the box)</div>${V.phase !== "lobby" ? lines : ""}`;
}
let tipT = null;
document.addEventListener("pointerover", (e) => {
  const el = e.target.closest("[data-v],[data-tip]"); const tip = $("#tip") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "tip", className: "tip paper" }));
  if (!el || !S || e.pointerType === "touch") { tip.hidden = true; return; }
  const toy = el.dataset.v ? toyFacts(S, el.dataset.v === "J" ? "J" : +el.dataset.v) : "", spot = (el.dataset.v ? el.closest("[data-tip]") : el)?.dataset.tip ?? "";
  tip.innerHTML = toy + (toy && spot ? "<hr>" : "") + spot; tip.hidden = false;
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  tip.style.top = (r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10) + "px";
});
// Long-press on touch shows the same facts.
document.addEventListener("contextmenu", (e) => { const el = e.target.closest("[data-v]"); if (el && S) { e.preventDefault(); openModal(`<div class="tf">${toyFacts(S, el.dataset.v === "J" ? "J" : +el.dataset.v)}</div><div class="foot"><button class="btn" data-act="close">OK</button></div>`); } });

function toyBox() {
  const V = S, t = terrainById(V.terrain);
  const rows = STRENGTHS.map((v) => {
    const cs = V.phase === "lobby" ? null : [0, 1].map((p) => counts(V, p)[v]);
    const cell = (k, p) => k ? `<td><b>${k.board + k.covered}</b> / <b>${k.discard}</b> / <b>${k.unseen + (p === V.you ? k.rack : 0)}</b></td>` : "";
    return `<tr><td class="tb-toy">${tileHTML(SIDE[0], v, { mini: true })}<div><b>${esc(TROOPS[v].name)}</b> · ${lbl(v)}<br><span>${esc(TROOPS[v].text)}</span></div></td><td class="nw">${COPIES} each</td>${cs ? cell(cs[0], 0) + cell(cs[1], 1) : ""}</tr>`;
  }).join("");
  const heads = V.phase === "lobby" ? "" : [0, 1].map((p) => `<th><span class="dot ${SIDE[p]}"></span>${esc(V.players[p]?.name ?? SIDE_NAME[p])}<br><small>board / discard / left</small></th>`).join("");
  openModal(`<h2>Toy box</h2><p>Each general has ${COPIES} of every toy (${STRENGTHS.length * COPIES} each). 4 per general stay boxed, unseen, each game.</p>
    <div class="tbwrap"><table class="toybox"><thead><tr><th>Toy</th><th class="nw">In box</th>${heads}</tr></thead><tbody>${rows}</tbody></table></div>
    ${ruleText(t) ? `<p><b>${esc(t.name)}:</b> ${esc(ruleText(t))}${V.baseEffects === false ? " <i>(special bases are switched off this game)</i>" : ""}</p>` : ""}
    <div class="foot"><button class="btn primary" data-act="close">Close</button></div>`);
}

// ---------- drawing ----------
function tileHTML(side, v, o = {}) {
  return `<div class="tile ${side} ${o.cls ?? ""} ${o.mini ? "mini" : ""}" data-v="${v}" ${o.attr ?? ""}><span class="n">${lbl(v)}</span>${artSVG(TROOPS[v].art)}${o.mini ? "" : `<span class="nm">${esc(TROOPS[v].name)}</span>`}${o.depth ? `<span class="depth">+${o.depth}</span>` : ""}</div>`;
}
const back = (side, i, cls = "") => `<div class="tile ${side} back ${cls}" data-i="${i}"></div>`;
let FLIP = false;
const P = (n) => (FLIP ? { x: 1000 - n.x, y: 600 - n.y } : n);
const pct = (n) => { n = P(n); return `left:${n.x / 10}%;top:${n.y / 6}%`; };
const centroid = (t, ring) => ring.map((k) => t.nodes[k]).reduce((a, n) => [a[0] + n.x / ring.length, a[1] + n.y / ring.length], [0, 0]);

function boardSVG(t, V) {
  const regions = t.regions.map((r, i) => `<polygon class="region ${V.regionsTaken?.[i] != null ? "taken " + SIDE[V.regionsTaken[i]] : ""}" points="${r.ring.map((k) => `${P(t.nodes[k]).x},${P(t.nodes[k]).y}`).join(" ")}"/>`).join("");
  const paths = t.edges.map(([a, b]) => `<line x1="${P(t.nodes[a]).x}" y1="${P(t.nodes[a]).y}" x2="${P(t.nodes[b]).x}" y2="${P(t.nodes[b]).y}"/>`).join("");
  return `<svg class="paths" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">${regions}<g class="pathlines">${paths}</g></svg>`;
}

// The crayon scenery is mounted once per map and left alone, so its drawing animation is not restarted by each move.
function mountBoard(t, html) {
  const board = $("#board");
  let art = board.querySelector(":scope > .mapart"), layer = board.querySelector(":scope > .layer");
  if (!art || art.dataset.art !== t.id) {
    board.innerHTML = `<div class="mapart" data-art="${t.id}" style="--tint:${mapTint(t.id)}55">${mapArtHTML(t.id)}</div><div class="layer"></div>`;
    art = board.firstElementChild; layer = board.lastElementChild;
  }
  art.classList.toggle("flip", FLIP);
  layer.innerHTML = html;
}

// What a click on the board means right now.
function targets(V) {
  const t = terrainById(V.terrain), adj = adjacency(t), me = V.you, o = 1 - me, top = (k) => V.stacks[k]?.at(-1);
  const out = new Map(); // node -> action
  if (V.phase !== "play" || V.turn !== me) return out;
  const pe = V.pending;
  if (!pe || pe.kind === "extra") { if (sel != null) for (const k of V.slots?.[sel] ?? []) out.set(k, { type: pe ? "effect" : "place", rack: sel, node: k }); return out; }
  if (pe.kind === "smash") for (const k of adj[pe.node]) if (top(k)?.p === o) out.set(k, { type: "effect", node: k });
  if (pe.kind === "retreat") for (const k of Object.keys(V.stacks)) if (k !== pe.placed && top(k)?.p === me) out.set(k, { type: "effect", node: k });
  if (pe.kind === "erupt") {
    if (pick == null) { for (const k of adj[pe.node]) if (top(k)?.p === o) out.set(k, { pick: k }); }
    else for (const k of adj[pick]) if (t.nodes[k].kind !== "hq") out.set(k, { type: "effect", node: pick, to: k });
  }
  return out;
}

const PROMPT = {
  extra: "Sarge: pick another toy and place it, or skip.", draw2: "Rattlebones: draw 2 toys?", draw1: "Glimmer: draw 1 toy?", draw: "Special base: draw 1 toy?",
  smash: "Clank: tap an enemy toy next to Clank to knock it into the discard.", zap: "Zorp: zap a random toy off your opponent's rack?",
  retreat: "Retreat: tap another of your toys to bring it back to your rack.", erupt: "Eruption: tap an enemy toy next to the volcano, then where it lands.",
  revive: "Revive: tap one of your toys in the discard.", snipe: "Snipe: tap a toy on your opponent's rack to pin it down for their next turn.",
};

function winFort(t, o, V) {
  const n = Object.values(t.nodes).filter((x) => x.kind === "hq" && x.side === SIDE[o]).length, name = esc(V.players[o]?.name ?? SIDE_NAME[o]);
  return n > 1 ? `either of ${name}'s ${n} forts` : `${name}'s fort`;
}

function render() {
  const V = S, t = terrainById(V.terrain);
  $("#roomTag").innerHTML = `Room <b>${V.code}</b>`;
  $("#mapTag").textContent = V.phase === "lobby" && V.randomTerrain ? "Map: random" : `Map: ${t.name}`;
  const ge = ruleText(t) ? `<b>${esc(t.name)}.</b> ${esc(ruleText(t))}${V.baseEffects === false ? " <i>(Special bases are switched off this game.)</i>" : ""}` : `<b>${esc(t.name)}.</b> No special bases.`;
  const meI = V.you >= 0 ? V.you : 0;
  $("#gimmick").innerHTML = V.phase === "lobby" ? "" : `<span class="gm">${ge}</span><span class="win"><b>To win:</b> reach ${winFort(t, 1 - meI, V)}, or capture ${t.objective[SIDE[meI]]} ★.</span>`; $("#gimmick").hidden = V.phase === "lobby";
  $("#lobby").hidden = V.phase !== "lobby"; $("#play").hidden = V.phase === "lobby";
  if (V.phase === "lobby") return renderLobby(V);
  const me = V.you >= 0 ? V.you : 0, o = 1 - me, myTurn = V.phase === "play" && V.turn === me, pe = myTurn ? V.pending : null;
  FLIP = me === 1;
  const tg = targets(V);
  // board
  const nodes = Object.entries(t.nodes).map(([k, n]) => {
    const act = tg.get(k), hot = act ? "hot" : "", picked = pick === k ? "picked" : "";
    const sp = spotTip(t, n, V.baseEffects), tipAttr = sp ? `data-tip="${esc(`<b>${sp.title}</b><p>${sp.text}</p>`)}"` : "";
    if (n.kind === "hq") return `<button class="hq ${n.side} ${hot}" style="${pct(n)}" data-node="${k}" ${tipAttr} ${act ? "" : "tabindex=-1"} aria-label="${SIDE_NAME[SIDE.indexOf(n.side)]} fort"><span>${n.side === SIDE[me] ? "my fort" : "their fort"}</span>${n.allow ? `<span class="allow">${n.allow.map(lbl).join("/")}</span>` : ""}</button>`;
    const st = V.stacks[k] ?? [], top = st.at(-1), last = V.last?.node === k && V.last.seq > 0;
    return `<button class="node ${n.kind} ${hot} ${picked} ${last ? "last" : ""}" style="${pct(n)}" data-node="${k}" ${tipAttr} aria-label="${top ? TROOPS[top.v].name : "empty base"}${st.length > 1 ? `, ${st.length - 1} underneath` : ""}">
      <span class="pad" data-fx="${n.kind === "sp" && t.troopEffects === false ? "∅" : "!"}"></span>${n.allow ? `<span class="allow">${n.allow.map(lbl).join("/")}</span>` : ""}${top ? tileHTML(SIDE[top.p], top.v, { depth: st.length - 1 }) : ""}</button>`;
  }).join("");
  const medals = t.regions.map((r, i) => (V.regionsTaken[i] == null && r.medals ? `<div class="medals" style="${pct(r.at ?? { x: centroid(t, r.ring)[0], y: centroid(t, r.ring)[1] })}">${'<span class="medal">★</span>'.repeat(r.medals)}</div>` : "")).join("");
  mountBoard(t, boardSVG(t, V) + medals + nodes);
  // sides
  const objective = (p) => t.objective[SIDE[p]];
  $("#oppSide").innerHTML = `<div class="who"><span class="dot ${SIDE[o]}"></span><b>${esc(V.players[o]?.name ?? "…")}</b>${V.players[o]?.online === false ? ' <i>(away)</i>' : ""}${V.turn === o && V.phase === "play" ? ' <span class="turnflag">their turn</span>' : ""}</div>
    <div class="score">★ ${V.medals[o]} / ${objective(o)}</div><div class="rack small">${Array.from({ length: V.rackCount[o] }, (_, i) => back(SIDE[o], i, pe?.kind === "snipe" ? "hot" : "")).join("")}</div>
    <div class="meta">reserve ${V.reserve[o]}${V.locked[o] != null ? " · 1 toy pinned" : ""}</div>`;
  $("#meSide").innerHTML = `<div class="who"><span class="dot ${SIDE[me]}"></span><b>You</b>${myTurn ? ' <span class="turnflag">your turn</span>' : ""}</div>
    <div class="score">★ ${V.medals[me]} / ${objective(me)}</div>
    <div class="rack">${(V.rack ?? []).map((v, i) => tileHTML(SIDE[me], v, { cls: `${sel === i ? "sel" : ""} ${V.locked[me] === i ? "pinned" : ""} ${myTurn && (!pe || pe.kind === "extra") && V.slots?.[i]?.length ? "can" : ""}`, attr: `data-rack="${i}"` })).join("") || '<span class="empty">rack empty</span>'}</div>
    <div class="meta">reserve ${V.reserve[me]} · rack ${V.rackCount[me]}/${RACK_MAX}</div>
    <div class="acts">${myTurn && !pe ? `<button class="btn primary" data-act="draw" ${V.canDraw ? "" : "disabled"}>Draw ${Math.min(2, RACK_MAX - V.rackCount[me], V.reserve[me])}</button>` : ""}
      ${pe && ["draw2", "draw1", "draw", "zap"].includes(pe.kind) ? `<button class="btn primary" data-act="yes">${pe.kind === "zap" ? "Zap!" : "Draw"}</button>` : ""}
      ${pe ? `<button class="btn" data-act="skip">Skip</button>` : ""}</div>`;
  // prompt
  let msg;
  if (V.phase === "over") {
    const won = V.winner === me, why = V.reason === "hq" ? "stormed the enemy fort" : V.reason === "medals" ? "reached the medal objective" : `had more medals after ${V.endedBy === me ? "you" : esc(V.players[V.endedBy]?.name)} could not move`;
    msg = `<b>${won ? "You win!" : `${esc(V.players[V.winner]?.name)} wins.`}</b> ${won ? "You" : "They"} ${why}. ${V.isHost ? '<button class="btn primary" data-act="again">Play again</button> <button class="btn" data-act="lobby">Change map</button>' : "Waiting for the host to start another game."}`;
  } else if (pe) msg = PROMPT[pe.kind] + (pe.kind === "erupt" && pick ? " Now tap where it lands." : "");
  else if (myTurn) msg = sel == null ? "Your turn. Tap a toy on your rack, or draw." : `Tap a highlighted spot for ${esc(TROOPS[V.rack[sel]].name)}.`;
  else msg = `Waiting for ${esc(V.players[V.turn]?.name)}…`;
  $("#prompt").innerHTML = msg; $("#prompt").className = `prompt ${myTurn ? "mine" : ""} ${V.phase === "over" ? "over" : ""}`;
  // discard + log
  $("#discard").innerHTML = `<h3>Discard</h3><div class="row">${V.discard.map((d, i) => tileHTML(SIDE[d.p], d.v, { mini: true, cls: pe?.kind === "revive" && d.p === me ? "hot" : "", attr: `data-disc="${i}"` })).join("") || '<span class="empty">empty</span>'}</div>
    ${V.boxed ? `<h3>Boxed this game</h3><div class="row">${V.boxed.flatMap((b, p) => b.map((v) => tileHTML(SIDE[p], v, { mini: true }))).join("")}</div>` : ""}`;
  $("#log").innerHTML = V.log.slice().reverse().map((l) => `<li>${esc(l.text)}</li>`).join("");
}

function renderLobby(V) {
  const t = terrainById(V.terrain);
  $("#lobby").innerHTML = `<div class="paper lobbycard">
    <h2>Generals</h2><ul class="gens">${[0, 1].map((p) => `<li><span class="dot ${SIDE[p]}"></span>${V.players[p] ? esc(V.players[p].name) + (p === V.you ? " (you)" : "") : '<i>waiting for a friend…</i>'}</li>`).join("")}</ul>
    ${V.players.length < 2 ? `<p>Send this to your opponent: <button class="btn" data-act="copy">Copy invite link</button> or room code <b>${V.code}</b></p>` : ""}
    <h2>Map</h2>
    <div class="maps">${TERRAINS.map((m) => `<button class="map ${!V.randomTerrain && m.id === V.terrain ? "on" : ""}" data-map="${m.id}" ${V.isHost ? "" : "disabled"}><b>${esc(m.name)}</b><span>${esc(m.blurb)}</span><small>${esc(ruleText(m) || "No special bases.")} Medals to win: ${m.objective.B}${m.objective.R !== m.objective.B ? ` / ${m.objective.R}` : ""}.</small></button>`).join("")}
      <button class="map ${V.randomTerrain ? "on" : ""}" data-map="random" ${V.isHost ? "" : "disabled"}><b>🎲 Random</b><span>Pick a map at random when the game starts.</span></button></div>
    <label class="tog"><input type="checkbox" id="beTog" ${V.baseEffects ? "checked" : ""} ${V.isHost ? "" : "disabled"}> Use special base effects <small>(leave off for a first game)</small></label>
    ${V.isHost ? `<button class="btn primary big" data-act="start" ${V.players.length < 2 ? "disabled" : ""}>Start the skirmish</button>` : "<p>The host picks the map and starts the game.</p>"}
    <p class="small">Blue sits on the left of the map, Red on the right. A random general goes first with 3 toys; the other starts with 4.</p></div>`;
}

function onState(next) {
  const prev = S; S = next;
  if (S.phase !== "play" || S.turn !== S.you) { sel = null; pick = null; }
  if (S.pending?.kind !== "erupt") pick = null;
  if (sel != null && S.rack && sel >= S.rack.length) sel = null;
  if (prev && S.phase === "play") {
    if (S.last?.seq !== prev.last?.seq) sfx.place();
    if (S.medals?.[0] + S.medals?.[1] > (prev.medals?.[0] ?? 0) + (prev.medals?.[1] ?? 0)) sfx.medal();
    if (prev.turn !== S.turn && S.turn === S.you) sfx.turn();
  }
  if (prev?.phase === "play" && S.phase === "over") (S.winner === S.you ? sfx.win : sfx.lose)();
  render();
}

// ---------- input ----------
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-act]")?.dataset.act;
  if (a) {
    if (a === "close") return closeModal();
    if (a === "retake") { closeModal(); return connect(); }
    if (a === "copy") return navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`).then(() => toast("Invite link copied."), () => toast(`Room code: <b>${S.code}</b>`));
    if (a === "start" || a === "again") return send({ type: "start" });
    if (a === "lobby") return send({ type: "setup", lobby: true });
    if (a === "draw") return send({ type: "draw" });
    if (a === "yes") return send({ type: "effect" });
    if (a === "skip") { sel = null; pick = null; return send({ type: "effect", skip: true }); }
  }
  if (!S) return;
  const map = e.target.closest("[data-map]")?.dataset.map;
  if (map) return send(map === "random" ? { type: "setup", random: true } : { type: "setup", terrain: map });
  const r = e.target.closest("[data-rack]");
  if (r) { const i = +r.dataset.rack; sel = sel === i ? null : i; return render(); }
  const node = e.target.closest("[data-node]")?.dataset.node;
  if (node) { const act = targets(S).get(node); if (!act) return; if (act.pick) { pick = act.pick; return render(); } sel = null; pick = null; return send(act); }
  const d = e.target.closest("[data-disc]");
  if (d && S.pending?.kind === "revive") { const x = S.discard[+d.dataset.disc]; if (x.p === S.you) send({ type: "effect", v: x.v }); return; }
  const b = e.target.closest(".opp .back");
  if (b && S.pending?.kind === "snipe") send({ type: "effect", rack: +b.dataset.i });
});
document.addEventListener("change", (e) => { if (e.target.id === "beTog") send({ type: "setup", baseEffects: e.target.checked }); });
$("#rulesBtn").onclick = () => openModal(`<h2>How to play</h2><ol class="rules">
  <li>On your turn, either <b>draw 2</b> toys onto your rack (max ${RACK_MAX}), or <b>place 1</b> toy from your rack.</li>
  <li>Place on an empty base, on your own toy, or on an enemy toy that is <b>strictly weaker</b>. Dabble (★) can cover anything and be covered by anything.</li>
  <li>The spot must <b>connect to your fort</b> through bases you hold. Empty or enemy bases cut the line.</li>
  <li>After placing, use the toy's ability, then the special base's ability. Every ability is optional.</li>
  <li>Hold <b>every base around a region</b> to take its medals for good.</li>
  <li>Win by placing a toy on the <b>enemy fort</b>, or by reaching your <b>medal objective</b>. If a general can neither draw nor place, the game ends: more medals wins, and that general loses a tie.</li></ol>
  <p>You may look at any stack. Hover a toy (or long-press it) for its ability and counts, and open the <b>Toy box</b> for all of them.</p>
  <div class="foot"><button class="btn" data-act="toybox">Toy box</button><button class="btn primary" data-act="close">Got it</button></div>`);
document.addEventListener("click", (e) => { if (e.target.closest('[data-act="toybox"]') && S) toyBox(); });
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").onclick = (e) => { if (e.target.id === "modal") closeModal(); };
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeModal(); if (sel != null || pick != null) { sel = null; pick = null; S && render(); } } });
function toast(msg) { const t = document.createElement("div"); t.className = "toast paper"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700); }

// Toy box button in the header
$(".topr").insertAdjacentHTML("afterbegin", '<button class="ib wide" type="button" data-act="toybox" title="Every toy, its ability and how many are left">Toy box</button>');

boot();
