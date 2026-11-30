// Kaiten Party — table client. Renders server state and animates the events that arrive with it.
import { CARDS, TYPES, COLORS, CATEGORIES, PRESETS, FACES, menuProblem, art } from "./cards.js";
import { ART } from "./art.js";

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let S = null, ws = null, seat = null, lastSeq = 0, first = true, retry = 0, retryT = 0, lastMsg = Date.now();
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, nudgeAt = 0, lastCheer = 0;
const blank = () => ({ card: null, chop: null, useChop: false, useSpoon: false, spoon: "", copy: {}, flips: [], menu: null, key: "" });
let sel = blank();
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

// ---------- seat & connection ----------
const seatKey = (code) => "kaiten-seat-" + code;
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  localStorage.setItem(seatKey(j.code), j.token);
  history.replaceState(null, "", "/?room=" + j.code);
  connect();
}
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const sock = (ws = new WebSocket(`${proto}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state);
    else if (m.type === "error") toast(esc(m.message), "bad");
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal("kicked", `<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Tabs in the same browser share one seat, so use a private window or another browser to seat a second diner.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => {
  if (!seat || ws?.readyState !== 1) return;
  ws.send("ping");
  setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000);
}, 15000);
function resync() {
  if (!seat || document.hidden) return;
  if (!ws || ws.readyState > 1) connect();
  else if (ws.readyState === 1) ws.send(JSON.stringify({ type: "sync" }));
}
document.addEventListener("visibilitychange", resync);
window.addEventListener("online", resync);
window.addEventListener("pageshow", resync);
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast("Reconnecting…", "bad"); };

async function boot() {
  $("#homeMark").innerHTML = ["nigiri.salmon#1", "maki.2#1", "tempura#1"].map((id) => cardHTML(id)).join("");
  syncSound();
  const token = room && localStorage.getItem(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); }
  }
  show("home");
  $("#nameInput").value = localStorage.getItem("kaiten-name") || "";
  $("#codeInput").value = room;
  syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join table" : "Open a table"; };
$("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeatBtn(); });
$("#seatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  $("#homeErr").textContent = "";
  if (code && code.length !== 4) return ($("#homeErr").textContent = "Room codes are 4 letters.");
  localStorage.setItem("faraway-name", name);
  $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); }
  catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; }

// ---------- card faces ----------
const svg = (inner) => `<svg viewBox="0 0 100 80" aria-hidden="true">${inner ?? ""}</svg>`;
const firstOf = (type) => Object.keys(CARDS).find((id) => CARDS[id].type === type);
function cardHTML(id, cls = "", attrs = "") {
  if (!id) return `<div class="card back ${cls}" ${attrs}></div>`;
  const c = CARDS[id], t = TYPES[c.type];
  const pic = c.fruit ? `<div class="art duo">${c.fruit.map((f) => svg(ART["fruit-" + f])).join("")}</div>` : `<div class="art">${svg(ART[art(id)])}</div>`;
  const corner = c.num ? `<i class="num">${c.num}</i>` : c.pts ? `<i class="num pts">${c.pts}</i>` : c.icons ? `<span class="pips">${"<i></i>".repeat(c.icons)}</span>` : "";
  return `<div class="card ${cls}" data-id="${id}" data-type="${c.type}" style="--bg-c:${COLORS[t.color]}" title="${esc(c.name + ". " + t.rule)}" ${attrs}>${pic}<span class="ctag">${FACES[c.type].tag}</span>${corner}<div class="lbl"><b>${esc(c.name)}</b><span class="f">${formula(c)}</span></div></div>`;
}
// The scoring rule drawn as symbols: dish icons, counts and point chips.
function formula(c) {
  const f = FACES[c.type].f, mini = `<i class="mi">${svg(ART[art(c.id) ?? "fruit-watermelon"])}</i>`;
  const chip = (top, v) => `<span class="st"><u>${top}</u><b class="${v < 0 ? "neg" : ""}">${v}</b></span>`;
  if (f.nigiri) return `${mini}<em>=</em><b>${c.pts}</b>${chip("wasabi", "×3")}`;
  if (f.set) return `${mini.repeat(f.set[0])}<em>=</em><b>${f.set[1]}</b>`;
  if (f.ladder) return f.ladder.map((v, k) => chip(`${k + (f.from ?? 1)}${k === f.ladder.length - 1 ? "+" : ""}`, v)).join("");
  if (f.steps) return f.steps.map(([n, v]) => chip("×" + n, v)).join("");
  if (f.most) return ["most", "2nd", "3rd"].slice(0, f.most.length).map((l, k) => chip(l, f.most[k])).join("") + (f.fewest ? chip("fewest", f.fewest) : "");
  return `<span class="tx">${esc(f.text)}</span>`;
}
function entryHTML(e) {
  if (e.flipped) return `<div class="card flipped" title="Boxed for later: 2 points"></div>`;
  return e.copy ? cardHTML(e.copy).replace(/<\/div>$/, '<span class="copy" title="Special Order"></span></div>') : cardHTML(e.id);
}

// ---------- state ----------
const me = () => S.players[S.you];
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const typeOf = (e) => (e.flipped ? "flipped" : CARDS[e.copy ?? e.id].type);
const earlier = (e) => e.turn < S.turn && !e.flipped;
const canChop = () => me().tray.some((e) => earlier(e) && typeOf(e) === "chopsticks");
const canSpoon = () => me().tray.some((e) => earlier(e) && typeOf(e) === "spoon");
function waiting() {
  if (S.phase === "choose") return S.players.map((p, i) => (p.ready ? -1 : i)).filter((i) => i >= 0);
  if (S.phase === "menu") return [S.menu.pi];
  if (S.phase === "scored") return [S.players.findIndex((p) => p.host)];
  return [];
}

function onState(next) {
  const prev = S, rects = snapshot();
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; lastSeq = 0; }
  const key = `${S.phase}:${S.round}:${S.turn}`;
  if (sel.key !== key || me()?.choice) sel = { ...blank(), key };
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to.includes(S.you)) {
      sfx("bell");
      toast(`<b>${esc(S.players[S.nudge.from]?.name ?? "Someone")}</b> nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}. Your dish is getting cold.`);
      const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
    }
  }
  lastNudge = nid;
  const cid = S.chat?.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  const cheer = S.cheer?.id ?? 0, cheered = !first && cheer > lastCheer;
  if (cheered) {
    const streamer = S.cheer.count % 2 === 0;
    celebrate({ seed: S.cheer.count, ribbons: streamer, sound: streamer ? "/confetti-pop-sound-effect.mp3" : "/confetti-pop.mp3" });
  }
  lastCheer = cheer;
  const evs = S.events.filter((e) => e.seq > lastSeq);
  render();
  if (cheered) $("[data-act=congratulate]")?.insertAdjacentHTML("beforeend", `<span class="celebrate-count">&times;${S.cheer.count}</span>`);
  lastSeq = S.seq;
  if (!first) animate(evs, rects, prev);
  else if (["scored", "over"].includes(S.phase)) openScores();
  first = false;
}
function snapshot() {
  const out = {};
  $$("#hand [data-id], #drawn [data-id]").forEach((el) => { out[el.dataset.id] = { r: el.getBoundingClientRect(), html: el.outerHTML }; });
  return out;
}

// ---------- animation ----------
const rowOf = (i) => $(`.row[data-p="${i}"]`);
function animate(evs, rects, prev) {
  let delay = 0;
  for (const e of evs) {
    const at = delay;
    if (e.t === "reveal") {
      e.plays.forEach((pl, k) => setTimeout(() => {
        const row = rowOf(pl.by); if (!row) return;
        row.classList.remove("moving"); void row.offsetWidth; row.classList.add("moving");
        $$(`.plate[data-turn="${e.turn}"] .card`, row).forEach((c) => c.classList.add("flip-in"));
        if (pl.by === S.you && rects[pl.id]) fly(rects[pl.id], $(`.plate[data-turn="${e.turn}"] .card`, row));
      }, at + k * 90));
      setTimeout(() => sfx("flip"), at);
      delay += e.plays.length * 90 + 250;
    } else if (e.t === "chop") later(at, e.by, "Chopsticks! A second dish", "tag");
    else if (e.t === "spoon") later(at, e.by, e.id ? `Spoon: ${CARDS[e.id].name} from ${pname(e.from)}` : "The spoon came back empty", e.id ? "tag" : "neg");
    else if (e.t === "menuPick") later(at, e.by, `Ordered ${CARDS[e.id].name}`, "tag");
    else if (e.t === "takeout") later(at, e.by, e.n ? `${e.n} boxed to go` : "An empty takeout box", "tag");
    else if (e.t === "fizzle") later(at, e.by, "Nothing to copy yet", "neg");
    else if (e.t === "miso") e.by.forEach((i) => later(at, i, "Miso clash! Soup spilled", "neg"));
    else if (e.t === "uramaki") { later(at + 200, e.by, `+${e.pts} Uramaki`); setTimeout(() => sfx("score"), at + 200); }
    else if (e.t === "menu" && e.by !== S.you) setTimeout(() => toast(`<b>${pname(e.by)}</b> is ordering from the menu.`), at);
    else if (e.t === "pass") {
      setTimeout(() => { sfx("take"); $$("#hand .card").forEach((c, k) => { c.style.animationDelay = k * 40 + "ms"; c.classList.add("deal-in"); }); }, at + 150);
    } else if (e.t === "round" && e.round > 1) setTimeout(() => { sfx("round"); $$("#hand .card").forEach((c, k) => { c.style.animationDelay = k * 40 + "ms"; c.classList.add("deal-in"); }); }, at);
    else if (e.t === "scored") setTimeout(() => { sfx(e.final ? "fanfare" : "round"); if (scoring()) openScores(); if (e.final) celebrate({ seed: 1, ribbons: true, sound: "/confetti-pop-sound-effect.mp3" }); }, at + 700);
  }
  if (prev && myMove() && !myMove(prev)) sfx("turn", delay + 150);
}
const scoring = () => S.phase === "scored" || S.phase === "over";
const myMove = (s = S) => (s.phase === "choose" && !s.players[s.you]?.ready) || (s.phase === "menu" && s.menu.pi === s.you);
const later = (ms, i, text, cls = "") => setTimeout(() => { const r = rowOf(i); if (r) floatAt($(".plates", r) ?? r, text, cls); }, ms);
function fly(src, dest) {
  if (!dest) return;
  const d = dest.getBoundingClientRect(), r = src.r, w = document.createElement("div");
  w.className = "flyer"; w.innerHTML = src.html;
  const inner = w.firstElementChild; inner.style.width = "100%"; inner.classList.remove("pick", "chosen", "second", "deal-in");
  Object.assign(w.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px" });
  $("#fly").append(w);
  dest.style.visibility = "hidden";
  const dx = d.left - r.left, dy = d.top - r.top, sc = d.width / r.width;
  w.animate([{ transform: "none" }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 50}px) rotate(-6deg)`, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(${sc})` }],
    { duration: 600, easing: "cubic-bezier(.3,.6,.25,1)", fill: "both", }).onfinish = () => { w.remove(); dest.style.visibility = ""; };
  w.style.transformOrigin = "0 0";
}
function floatAt(el, text, cls = "") {
  const r = el.getBoundingClientRect(), f = document.createElement("div");
  f.className = "float " + cls; f.innerHTML = text;
  f.style.left = r.left + Math.min(r.width / 2, 220) + "px"; f.style.top = r.top + r.height * 0.4 + "px";
  document.body.append(f); setTimeout(() => f.remove(), 1700);
}
function toast(msg, kind = "") {
  const t = document.createElement("div");
  t.className = "toast " + kind; t.innerHTML = msg;
  $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), 3800);
  setTimeout(() => t.remove(), 4300);
}

// ---------- rendering ----------
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); closeModal(); return; }
  show("game");
  $("#roomTag").textContent = `Room ${S.code} · ${S.players.length} diners · ${S.opts.preset === "custom" ? "Chef's choice menu" : PRESETS[S.opts.preset].name}`;
  $("#roundTag").textContent = S.phase === "over" ? "Last orders served" : `Round ${S.round} of ${S.opts.rounds} · Turn ${S.turn}`;
  $("#deckTag").textContent = `Kitchen ${S.deckCount}`;
  renderRows(); renderResults(); renderDock(); renderMenuStrip(); renderStatus(); renderLog(); renderChat();
  if (modalKind === "scores" && !scoring()) closeModal();
  fit();
  const h = hovered();
  if (peekSrc && !peekSrc.isConnected) peek(h); else if (h && !peekSrc) peek(h);
}

// ---------- lobby: menu builder and house rules ----------
const RULES = [
  { k: "rounds", name: "Rounds", blurb: "The full meal is 3 rounds.", seg: [[2, "2"], [3, "3"], [4, "4"]] },
  { k: "pass", name: "Passing", blurb: "Alternate sends hands right every second round.", seg: [["left", "Left"], ["alternate", "Alternate"]] },
  { k: "gentle", name: "Gentle scoring", blurb: "No negative points from eel, temaki, pudding or fruit." },
  { k: "hideScores", name: "Secret scores", blurb: "Only your own total shows until dessert." },
  { k: "anyCount", name: "Any dish, any table", blurb: "Ignore the player-count limits on Menu, Spoon, Edamame and Special Order." },
];
function renderLobby() {
  const host = S.isHost, n = S.players.length, menu = S.opts.menu;
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--pc:${p.color}" class="${p.online ? "" : "off"}">${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? '<span class="tag">Host</span>' : ""}${p.bot ? `<span class="tag">Bot · ${p.level === "hard" ? "Hard" : "Normal"}</span>${host ? `<button type="button" class="btn sm" data-rmbot="${i}" aria-label="Remove ${esc(p.name)}">Remove</button>` : ""}` : ""}</li>`).join("")
    + Array.from({ length: Math.max(0, 8 - n) }, () => '<li class="empty">Open seat</li>').join("");
  $("#botBar").hidden = !host;
  $("#botBar").innerHTML = `<span>Add bot</span><button type="button" class="btn sm" data-bot="normal" ${n >= 8 ? "disabled" : ""}>Normal</button><button type="button" class="btn sm" data-bot="hard" ${n >= 8 ? "disabled" : ""}>Hard</button>`;
  $("#lobbyRules").innerHTML = RULES.map((r) => `<label class="rule"><span style="grid-row:1;color:var(--ink);font-weight:700;font-size:14px">${r.name}</span><span>${r.blurb}</span>${r.seg
    ? `<span class="seg">${r.seg.map(([v, l]) => `<button type="button" data-rule="${r.k}" data-val="${v}" aria-pressed="${S.opts[r.k] === v}" ${host ? "" : "disabled"}>${l}</button>`).join("")}</span>`
    : `<input type="checkbox" data-rule="${r.k}" ${S.opts[r.k] ? "checked" : ""} ${host ? "" : "disabled"}>`}</label>`).join("");
  $("#presets").innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button type="button" class="preset" data-preset="${k}" aria-pressed="${S.opts.preset === k}" ${host ? "" : "disabled"}><b>${p.name}</b><span>${p.blurb}</span></button>`).join("")
    + `<button type="button" class="preset" aria-pressed="${S.opts.preset === "custom"}" disabled><b>Chef's choice</b><span>Tap dishes below to build your own.</span></button>`
    + (host ? `<button type="button" class="preset" data-act="randomMenu"><b>Surprise me</b><span>A random legal menu for this table.</span></button>` : "");
  $("#menuBuilder").innerHTML = Object.entries(CATEGORIES).map(([cat, c]) => {
    const dishes = Object.entries(TYPES).filter(([, t]) => t.cat === cat);
    return `<div class="course"><h3>${c.name}<b>${menu.filter((k) => TYPES[k].cat === cat).length}/${c.pick}</b></h3><div class="opts">${dishes.map(([k, t]) => {
      const off = !S.opts.anyCount && (n < (t.minPlayers ?? 0) || n > (t.maxPlayers ?? 8));
      return `<button type="button" class="dish ${off ? "warn" : ""}" data-dish="${k}" aria-pressed="${menu.includes(k)}" ${host && !c.always ? "" : "disabled"} title="${esc(t.rule)}${off ? " (not for this many diners)" : ""}"><span class="sw" style="--bg-c:${COLORS[t.color]}">${svg(ART[k === "nigiri" ? "nigiri-salmon" : k === "onigiri" ? "onigiri-triangle" : k === "fruit" ? "fruit-watermelon" : k])}</span><span class="nm">${t.name}</span></button>`;
    }).join("")}</div></div>`;
  }).join("");
  const problem = menuProblem(menu, Math.max(2, n), S.opts.anyCount);
  $("#menuNote").textContent = S.opts.preset === "custom" ? "Chef's choice" : PRESETS[S.opts.preset].name;
  $("#menuErr").textContent = problem ?? "";
  $("#startBtn").hidden = !host;
  $("#startBtn").disabled = n < 2 || !!problem;
  $("#lobbyNote").textContent = host ? (n < 2 ? "Share the invite or add a bot. Kaiten Party seats 2 to 8 diners." : "Everyone seated? Start the belt.") : "The host is choosing tonight's menu…";
}
function toggleDish(k) {
  const cat = TYPES[k].cat, pick = CATEGORIES[cat].pick;
  let menu = [...S.opts.menu];
  if (menu.includes(k)) { if (pick > 1) menu = menu.filter((x) => x !== k); }
  else {
    const same = menu.filter((x) => TYPES[x].cat === cat);
    if (same.length >= pick) menu = menu.filter((x) => x !== same[0]);
    menu.push(k);
  }
  send({ type: "opts", opts: { menu } });
}
function randomMenu() {
  const n = S.players.length, ok = (k) => S.opts.anyCount || (n >= (TYPES[k].minPlayers ?? 0) && n <= (TYPES[k].maxPlayers ?? 8));
  const menu = Object.entries(CATEGORIES).flatMap(([cat, c]) => Object.keys(TYPES).filter((k) => TYPES[k].cat === cat && ok(k)).sort(() => Math.random() - 0.5).slice(0, c.pick));
  send({ type: "opts", opts: { menu } });
}

// ---------- the belt ----------
function renderRows() {
  const over = S.phase === "over";
  $("#rows").innerHTML = S.players.map((p, i) => {
    const mine = i === S.you, onW = new Set(p.tray.filter((e) => e.nigiri).map((e) => e.nigiri));
    const plates = p.tray.filter((e) => !onW.has(e.id)).map((e) => {
      const top = e.nigiri ? p.tray.find((x) => x.id === e.nigiri) : null;
      const pickable = mine && pickTarget() && (pickTarget() === "copy" || earlier(e)) ? "pickable" : "";
      const picked = mine && (Object.values(sel.copy).includes(e.id) || sel.flips.includes(e.id)) ? "picked" : "";
      return `<div class="plate ${top ? "stack" : ""} ${pickable} ${picked}" data-entry="${e.id}" data-turn="${e.turn}">${entryHTML(e)}${top ? entryHTML(top) : ""}</div>`;
    });
    if (S.phase === "choose" && p.ready) {
      const ch = mine ? p.choice : null;
      plates.push(`<div class="plate pending ${mine ? "mine" : ""}">${ch ? cardHTML(ch.card) : cardHTML(null)}</div>`);
      if (ch?.chop) plates.push(`<div class="plate pending mine">${cardHTML(ch.chop.card)}</div>`);
    }
    if (!plates.length) plates.push('<div class="plate empty"></div>');
    let st = "";
    if (S.phase === "choose") st = p.ready ? '<em class="ready">served</em>' : "<em>choosing…</em>";
    else if (S.phase === "menu") st = S.menu.pi === i ? '<em class="go">ordering from the menu</em>' : "";
    const score = p.score == null ? "?" : p.score;
    const sweets = sweetsOf(p);
    const banner = over ? bannerHTML(i) : "";
    return `<div class="row ${mine ? "me" : ""}" data-p="${i}" style="--pc:${p.color}"><div class="who"><b>${esc(p.name)}</b>${mine ? "<em>you</em>" : ""}${st}${p.online ? "" : "<em>away</em>"}<span class="score" title="Points so far">${score}</span>${sweets}</div><div class="plates">${plates.join("")}</div>${banner}</div>`;
  }).join("");
}
function sweetsOf(p) {
  const dessert = S.opts.menu.find((k) => TYPES[k].cat === "dessert"), n = p.desserts.length;
  const ura = p.ura ? `<span title="Uramaki points this round">${svg(ART.uramaki)}+${p.ura}</span>` : "";
  return `<span class="sweets">${n ? `<span title="${TYPES[dessert].name} saved for the end">${svg(ART[dessert === "fruit" ? "fruit-watermelon" : dessert])}×${n}</span>` : ""}${ura}</span>`;
}
function bannerHTML(i) {
  const r = S.summary?.players[i]; if (!r) return "";
  const place = 1 + S.summary.players.filter((x) => x && x.total > r.total).length, win = S.winners?.includes(i);
  return `<div class="banner ${win ? "win" : ""}"><span class="rank">${win ? "Winner" : ordinal(place)}</span><b>${r.total}</b><small>points</small></div>`;
}
const ordinal = (n) => n + (["th", "st", "nd", "rd"][(n % 100 >> 3) ^ 1 && n % 10] || "th");
function renderResults() {
  const el = $("#results");
  el.hidden = S.phase !== "over";
  if (el.hidden) return;
  const names = S.winners.map((i) => (i === S.you ? "You" : esc(S.players[i].name)));
  el.innerHTML = `<h2>${names.join(" & ")} ${S.winners.length > 1 ? "share the feast" : S.winners[0] === S.you ? "win the feast" : "wins the feast"} with ${S.summary.players[S.winners[0]].total} points</h2>
    <button class="btn" data-act="scores" type="button">Score sheet</button>
    <button class="btn cheer" data-act="congratulate" type="button">Congratulate</button>
    ${S.isHost ? '<button class="btn primary" data-act="rematch" type="button">New meal</button>' : '<span class="wait">The host can start a new meal.</span>'}`;
}
// One readable row per dish on tonight's menu; hovering a row shows the full card.
function renderMenuStrip() {
  const chip = (top, v) => `<span class="st"><u>${top}</u><b>${v}</b></span>`;
  $("#menuStrip").innerHTML = S.opts.menu.map((k) => {
    const id = firstOf(k), t = TYPES[k];
    const f = k === "nigiri" ? chip("egg", 1) + chip("salmon", 2) + chip("squid", 3) + chip("wasabi", "×3") : formula(CARDS[id]);
    return `<div class="mrow" data-peek="${id}" data-type="${k}" style="--bg-c:${COLORS[t.color]}"><span class="sw">${svg(ART[art(id) ?? "fruit-watermelon"])}</span><b>${t.name}<small>${FACES[k].tag}</small></b><span class="f">${f}</span></div>`;
  }).join("");
}
// Size every card so the whole belt and the hand fit the screen without scrolling.
function fit() {
  const belt = $("#belt"); if (!belt || $("#game").hidden) return;
  const n = S.players.length, W = belt.clientWidth - 20 - 150 - 24, H = belt.clientHeight - 16 - ($("#results").hidden ? 0 : 54) - (n - 1) * 6;
  const longest = Math.max(4, ...S.players.map((p) => p.tray.length + p.handCount + 1));
  const byW = W / (longest * 1.1 + 0.4), stacks = S.players.some((p) => p.tray.some((e) => e.nigiri)) ? 1.3 : 1;
  const byH = (H / n - 6) / (1.4 * stacks + 0.2);
  const cw = Math.max(30, Math.min(104, byW, byH));
  belt.style.setProperty("--rowcw", cw.toFixed(0) + "px");
  belt.style.setProperty("--mecw", Math.min(cw * 1.08, byW).toFixed(0) + "px");
  for (let c = cw; belt.scrollHeight > belt.clientHeight + 1 && c > 30; c -= 3) { belt.style.setProperty("--rowcw", c + "px"); belt.style.setProperty("--mecw", c + "px"); }
  const dock = $("#dock"), count = Math.max(5, me()?.hand?.length ?? 5) + (S.phase === "menu" ? 0 : 0);
  const handW = dock.clientWidth - 330 - 60;
  dock.style.setProperty("--hcw", Math.max(56, Math.min(112, innerHeight * 0.13, handW / (count * 1.08))).toFixed(0) + "px");
}
addEventListener("resize", () => S && S.phase !== "lobby" && fit());

// ---------- your hand and the order you are putting together ----------
const needsCopy = (id) => id && CARDS[id].type === "special" && me().tray.length && !sel.copy[id];
const isTakeout = (id) => id && CARDS[id].type === "takeout";
// What a tap on your own belt does right now: choose the dish to copy, or box earlier dishes.
function pickTarget() {
  if (S.phase === "choose" && !me().ready) {
    if (needsCopy(sel.card) || needsCopy(sel.chop)) return "copy";
    if (isTakeout(sel.card) || isTakeout(sel.chop)) return "flip";
  }
  if (S.phase === "menu" && S.menu.pi === S.you && sel.menu) return needsCopy(sel.menu) ? "copy" : isTakeout(sel.menu) ? "flip" : null;
  return null;
}
const complete = () => sel.card && (!sel.useChop || sel.chop) && (!sel.useSpoon || sel.spoon) && !needsCopy(sel.card) && !needsCopy(sel.chop);
const simple = () => !sel.useChop && !sel.useSpoon && !isTakeout(sel.card) && CARDS[sel.card]?.type !== "special";
function serve() {
  if (!complete()) return;
  send({ type: "choose", card: sel.card, copy: sel.copy[sel.card], flips: sel.flips, ...(sel.useChop && { chop: { card: sel.chop, copy: sel.copy[sel.chop] } }), ...(sel.useSpoon && { spoon: sel.spoon }) });
  sfx("pick");
}
function renderDock() {
  const p = me(), choosing = S.phase === "choose" && !p.ready, served = S.phase === "choose" && p.ready;
  const hand = $("#hand");
  hand.className = "cards " + (choosing ? "" : "idle");
  hand.innerHTML = (p.hand ?? []).map((id) => {
    const cls = served ? (p.choice?.card === id ? "chosen" : p.choice?.chop?.card === id ? "second" : "") : choosing ? "pick " + (sel.card === id ? "chosen" : sel.chop === id ? "second" : "") : "";
    return cardHTML(id, cls, `role="button" tabindex="${choosing ? 0 : -1}" data-hand="${id}"`);
  }).join("");
  $("#handLabel").innerHTML = `Your hand<small>${choosing ? "tap a dish to serve it" : served ? "tap your dish to change it" : ""}</small>`;
  $("#act").innerHTML = actHTML();
}
function actHTML() {
  const p = me();
  if (S.phase === "menu" && S.menu.pi === S.you) {
    const target = pickTarget();
    return `<h2 class="label">Order from the menu<small>play 1, the rest go back</small></h2><div id="drawn">${S.menu.drawn.map((id) => cardHTML(id, CARDS[id].type === "menu" ? "" : "pick " + (sel.menu === id ? "chosen" : ""), `role="button" tabindex="0" data-menupick="${id}"`)).join("")}</div>
      ${sel.menu ? `<p class="say">${target === "copy" ? "Now tap a dish on your belt to copy." : target === "flip" ? "Tap earlier dishes on your belt to box them, then order." : ""}</p><button class="btn primary" data-act="order" ${needsCopy(sel.menu) ? "disabled" : ""}>Order it</button>` : ""}`;
  }
  if (S.phase === "menu") return `<h2 class="label">Menu order</h2><p class="say"><b>${pname(S.menu.pi)}</b> is ordering from the menu.</p>`;
  if (S.phase === "scored") return `<h2 class="label">Round ${S.round} is cleared</h2><p class="say">${S.isHost ? "Serve the next round when everyone has read the score sheet." : "Waiting for the host to serve the next round."}</p><div class="actrow"><button class="btn" data-act="scores">Score sheet</button>${S.isHost ? `<button class="btn primary" data-act="next">Serve round ${S.round + 1}</button>` : ""}</div>`;
  if (S.phase === "over") return `<h2 class="label">Last orders</h2><p class="say">Desserts are counted and the bill is in. Hover any dish to see it up close.</p>`;
  if (p.ready) return `<h2 class="label">Served</h2><p class="say">Your dish is on its way. Waiting for ${waiting().map(pname).join(", ") || "the kitchen"}.</p><button class="btn" data-act="unchoose">Change my order</button>`;
  const target = pickTarget(), tips = [];
  if (sel.useChop && !sel.chop) tips.push("Pick a <b>second dish</b> for your chopsticks.");
  if (target === "copy") tips.push("Tap the dish on your belt that the <b>Special Order</b> copies.");
  if (target === "flip") tips.push("Tap earlier dishes on your belt to <b>box them</b> (2 points each).");
  if (!sel.card) tips.push("Tap a dish in your hand.");
  const names = S.opts.menu.flatMap((k) => [[k, TYPES[k].name], ...(TYPES[k].variants.length > 1 ? TYPES[k].variants.map((v) => [`${k}.${v.key}`, `— ${v.name ?? v.key}`]) : [])]);
  const spoon = sel.useSpoon ? `<select id="spoonName" aria-label="Dish to ask for"><option value="">Ask for…</option>${names.map(([v, l]) => `<option value="${v}" ${sel.spoon === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>` : "";
  return `<h2 class="label">Your order</h2><p class="say">${tips.join(" ") || "Ready when you are."}</p>
    <div class="actrow">${canChop() ? `<button class="btn" data-act="useChop" aria-pressed="${sel.useChop}">Chopsticks</button>` : ""}${canSpoon() ? `<button class="btn" data-act="useSpoon" aria-pressed="${sel.useSpoon}">Spoon</button>${spoon}` : ""}
    ${simple() && sel.card ? "" : `<button class="btn primary" data-act="serve" ${complete() ? "" : "disabled"}>Serve</button>`}</div>`;
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function renderStatus() {
  const w = waiting(), mineWait = w.includes(S.you), others = w.filter((i) => i !== S.you);
  let t = "";
  if (S.phase === "choose") t = mineWait ? (others.length ? `Pick a dish. ${others.length} other${others.length > 1 ? "s" : ""} still choosing.` : "Everyone else has served. Your pick!") : `Waiting for ${others.map(pname).join(", ")}.`;
  else if (S.phase === "menu") t = mineWait ? "Order one dish from the menu." : `${pname(S.menu.pi)} is ordering from the menu.`;
  else if (S.phase === "scored") t = mineWait ? `Round ${S.round} scored. Serve the next round.` : `Round ${S.round} scored. Waiting for the host.`;
  else if (S.phase === "over") t = "The feast is over.";
  $("#status").innerHTML = t;
  const el = $("#nudge");
  if (!others.length || mineWait || S.phase === "over") { el.innerHTML = ""; return; }
  const n = S.nudge, mine = n && n.from === S.you && Date.now() - nudgeAt < 2000;
  const who = others.length === 1 ? esc(S.players[others[0]].name) : `${others.length} diners`;
  el.innerHTML = `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${who}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${n.count}</span>` : ""}</button>`;
}
function logLine(e) {
  const w = e.by != null && !Array.isArray(e.by) ? `<b>${pname(e.by)}</b>` : "";
  switch (e.t) {
    case "start": return `<b>The belt starts.</b> Tonight: ${e.menu.map((k) => TYPES[k].name).join(", ")}.`;
    case "round": return `<b>Round ${e.round}</b>. Hands are dealt.`;
    case "reveal": return "Served: " + e.plays.map((pl) => `${pname(pl.by)} ${CARDS[pl.id].name}${pl.chop ? " + " + CARDS[pl.chop].name : ""}`).join(", ") + ".";
    case "chop": return `${w} used chopsticks for ${CARDS[e.id].name}.`;
    case "spoon": return e.id ? `${w} spooned ${CARDS[e.id].name} from ${pname(e.from)}.` : `${w}'s spoon found no ${esc(e.name)}.`;
    case "menuPick": return `${w} ordered ${CARDS[e.id].name} off the menu.`;
    case "takeout": return `${w} boxed ${e.n} dish${e.n === 1 ? "" : "es"} to go.`;
    case "miso": return `Miso clash: ${e.by.map(pname).join(" and ")} spilled their soup.`;
    case "uramaki": return `${w} finished the uramaki race for ${e.pts}.`;
    case "scored": return e.final ? "<b>Desserts and final scores.</b>" : `<b>Round ${e.round} scored.</b>`;
    case "lobby": return "A new meal is being planned.";
    default: return "";
  }
}
const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 48;
function renderLog() {
  const fresh = !LOG.length;
  for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  if (LOG.length > 400) LOG.splice(0, LOG.length - 400);
  const el = $("#log"), stick = fresh || atBottom(el);
  el.innerHTML = LOG.map((e) => { const l = logLine(e); if (!l) return ""; const p = e.by != null && !Array.isArray(e.by) && S.players[e.by]; return p ? `<li class="pl" style="--pc:${p.color}">${l}</li>` : `<li>${l}</li>`; }).join("");
  if (stick) el.scrollTop = el.scrollHeight;
}
function renderChat() {
  const el = $("#chatList"), chat = S.chat ?? [], stick = atBottom(el);
  el.innerHTML = chat.map((m) => { const p = S.players[m.p]; return `<li class="pl" style="--pc:${p?.color ?? "#999"}"><b>${m.p === S.you ? "You" : esc(p?.name ?? "?")}</b> ${esc(m.text)}</li>`; }).join("") || '<li class="none">No messages yet.</li>';
  if (stick) el.scrollTop = el.scrollHeight;
  if (tab === "chat") chatSeen = chat.at(-1)?.id ?? chatSeen;
  const unread = chat.filter((m) => m.id > chatSeen && m.p !== S.you).length;
  $("#chatBadge").hidden = !unread; $("#chatBadge").textContent = unread;
}
function setTab(next) {
  tab = next;
  for (const b of $$(".tabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  $("#log").hidden = tab !== "log"; $("#chat").hidden = tab !== "chat";
  const el = tab === "log" ? $("#log") : $("#chatList"); el.scrollTop = el.scrollHeight;
  if (S) renderChat();
}

// ---------- modals ----------
let modalKind = "";
function openModal(kind, html) { modalKind = kind; $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { modalKind = ""; $("#modal").hidden = true; }
const PART_NAMES = { ...Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, t.name])), flipped: "Takeout (boxed)" };
function openScores() {
  const sum = S.summary; if (!sum) return;
  const rows = sum.players, keys = [...new Set(rows.flatMap((r) => (r ? Object.keys(r.parts) : [])))];
  const cell = (v) => v == null ? '<td class="zero">?</td>' : `<td class="${v > 0 ? "pos" : v < 0 ? "neg" : "zero"}">${v > 0 ? "+" : ""}${v}</td>`;
  const head = S.players.map((p) => `<th style="--pc:${p.color}">${esc(p.name)}</th>`).join("");
  let body = keys.map((k) => `<tr><th>${PART_NAMES[k] ?? k}</th>${rows.map((r) => cell(r ? r.parts[k] ?? 0 : null)).join("")}</tr>`).join("");
  body += `<tr><th>Round ${sum.round}</th>${rows.map((r) => cell(r?.round ?? null)).join("")}</tr>`;
  if (sum.final) body += `<tr><th>${TYPES[S.opts.menu.find((k) => TYPES[k].cat === "dessert")].name}</th>${rows.map((r) => cell(r?.dessert ?? null)).join("")}</tr>`;
  body += `<tr class="tot"><th>Total</th>${rows.map((r) => `<td>${r ? r.total : "?"}</td>`).join("")}</tr>`;
  const win = sum.final ? `<p class="winner">${S.winners.map((i) => esc(S.players[i].name)).join(" & ")} ${S.winners.length > 1 ? "share the feast" : "wins the feast"}!</p>` : "";
  const foot = sum.final ? `<button class="btn cheer" data-act="congratulate">Congratulate</button>${S.isHost ? '<button class="btn primary" data-act="rematch">New meal</button>' : ""}`
    : S.isHost ? `<button class="btn primary" data-act="next">Serve round ${sum.round + 1}</button>` : `<p class="sub">Waiting for the host to serve round ${sum.round + 1}…</p>`;
  openModal("scores", `<h2>${sum.final ? "The bill" : `Round ${sum.round} scores`}</h2>${win}<div class="scorewrap"><table class="score-table"><thead><tr><th></th>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="modal-foot">${foot}<button class="btn" data-act="closeModal">Back to the belt</button></div>`);
}
function rulesHTML() {
  const menu = S && S.phase !== "lobby" ? S.opts.menu : PRESETS.first.types;
  return `<h2>How to eat</h2><div class="rules">
    <p><b>Goal.</b> Over ${S?.opts.rounds ?? 3} rounds, draft the best plate of dishes. Desserts are kept to the end.</p>
    <p><b>Each turn</b> everyone picks one dish from their hand at the same time. All dishes are revealed onto each diner's belt, then hands pass to the next diner. A round ends when the hands are empty.</p>
    <p><b>Specials.</b> Chopsticks and Spoon are used on a later turn: Chopsticks let you serve two dishes (they go back into your hand); Spoon names a dish and takes it from the first diner after you holding it (they get the spoon). Menu draws 4 from the kitchen and plays 1. Special Order copies a dish you already played this round. Takeout Box turns earlier dishes into 2 points each. Bonus actions happen lowest card number first.</p>
    <p><b>Ties</b> for most or fewest score in full. The winner has the most points; ties go to the most desserts.</p>
    <h3>Tonight's menu</h3><ul>${menu.map((k) => `<li><b>${TYPES[k].name}.</b> ${esc(TYPES[k].rule)}</li>`).join("")}</ul></div>
    <div class="modal-foot"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
}

// ---------- celebration (Wits & Wagers congratulate) ----------
function celebrate({ seed = 0, ribbons = true, sound, colors = ["#ffcb62", "#f282ad", "#70d6a0", "#68b3ff"] } = {}) {
  if (sound && soundOn()) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const width = innerWidth, height = innerHeight;
  const layer = document.createElement("div");
  layer.className = "celebrate-layer"; layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement("i");
    const leavesEarly = i % 4 === 0, direction = i % 8 === 0 ? -1 : 1;
    const origin = leavesEarly ? width * (direction < 0 ? 0.1 : 0.9) : Math.random() * width;
    const drift = leavesEarly ? direction * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => {
      const p = f / 20, x = origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase), y = height * (leavesEarly ? 0.77 : 1.07) * p;
      return { transform: `translate(${x}px,${y}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 };
    });
    flake.animate(frames, { duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: "both" })
      .finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement("canvas"), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext("2d");
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = "round"; ink.lineJoin = "round";
      layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => {
        const left = (i + seed) % 2 === 0;
        return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45),
          vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] };
      });
      const start = performance.now();
      let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000;
        if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05);
        previous = now;
        ink.clearRect(0, 0, width, height);
        ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026;
          if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt;
          r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt;
          r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - 0.36) r.points.pop();
          ink.strokeStyle = colors[i % colors.length]; ink.lineWidth = r.thickness;
          ink.beginPath();
          r.points.forEach((pt, j) => {
            const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13);
            if (j === 0) ink.moveTo(pt.x, pt.y); else ink.lineTo(pt.x + curl, pt.y + curl * 0.4);
          });
          ink.stroke();
        });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}

// ---------- hover preview ----------
// The card under the pointer is drawn at twice its size on a layer that ignores the pointer,
// so the hover area stays the original card and its neighbours stay easy to reach.
let peekEl = null, peekSrc = null;
function peek(card) {
  if (card === peekSrc) return;
  peekEl?.remove(); peekEl = peekSrc = null;
  if (!card || card.closest(".slot.down")) return;
  // A menu row stands in for its dish: draw that card fresh and pop it out to the left of the row.
  const dish = card.dataset.peek, rr = card.getBoundingClientRect();
  const r = dish ? { left: rr.left - 140, top: rr.top + rr.height / 2 - 63, width: 90, height: 126 } : rr;
  if (!r.width) return;
  const m = 8, left = Math.min(Math.max(m, r.left - r.width / 2), innerWidth - r.width * 2 - m), top = Math.min(Math.max(m, r.top - r.height / 2), innerHeight - r.height * 2 - m);
  const c = dish ? Object.assign(document.createElement("div"), { innerHTML: cardHTML(dish) }).firstElementChild : card.cloneNode(true);
  c.classList.remove("flip-in", "deal-in", "pick", "chosen", "kept", "claimable", "now", "vtop", "tucked");
  for (const a of ["title", "role", "tabindex", "data-hand", "data-take", "data-keep", "data-spirit"]) c.removeAttribute(a);
  c.classList.add("peek");
  c.style.cssText += `;--cw:${dish ? "90px" : getComputedStyle(card).getPropertyValue("--cw")};left:${left}px;top:${top}px;width:${r.width}px;height:${r.height}px`;
  document.body.append(c);
  peekEl = c; peekSrc = card;
}
const hovered = () => $$(".card[data-id]:hover, [data-peek]:hover").filter((c) => !c.classList.contains("peek")).at(-1) ?? null;
document.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") peek(e.target.closest?.(".card[data-id]:not(.peek), [data-peek]") ?? null); });
document.documentElement.addEventListener("pointerleave", () => peek(null));
addEventListener("scroll", () => peek(null), true);

// ---------- input ----------
function syncSound() { $("#soundBtn").textContent = soundOn() ? "Sound on" : "Sound off"; }
document.addEventListener("click", (e) => {
  const tb = e.target.closest("[data-tab]"); if (tb) return setTab(tb.dataset.tab);
  if (!S) return;
  const bot = e.target.closest("[data-bot]"); if (bot && S.isHost) return send({ type: "addBot", level: bot.dataset.bot });
  const rm = e.target.closest("[data-rmbot]"); if (rm && S.isHost) return send({ type: "removeBot", seat: +rm.dataset.rmbot });
  const dish = e.target.closest("[data-dish]"); if (dish && S.isHost) return toggleDish(dish.dataset.dish);
  const pre = e.target.closest("[data-preset]"); if (pre && S.isHost) return send({ type: "opts", opts: { preset: pre.dataset.preset } });
  const rule = e.target.closest("button[data-rule]");
  if (rule && S.isHost) { const v = rule.dataset.val; return send({ type: "opts", opts: { [rule.dataset.rule]: /^\d+$/.test(v) ? +v : v } }); }
  const h = e.target.closest("[data-hand]");
  if (h && S.phase === "choose") {
    const id = h.dataset.hand;
    if (me().ready) { if (me().choice?.card === id || me().choice?.chop?.card === id) send({ type: "unchoose" }); return; }
    if (sel.useChop) {
      if (sel.card === id) sel.card = null; else if (sel.chop === id) sel.chop = null; else if (!sel.card) sel.card = id; else sel.chop = id;
    } else sel.card = sel.card === id ? null : id;
    for (const k of Object.keys(sel.copy)) if (k !== sel.card && k !== sel.chop) delete sel.copy[k];
    sfx("pick");
    if (sel.card && simple()) return serve();
    return render();
  }
  const mp = e.target.closest("[data-menupick]");
  if (mp && S.phase === "menu" && CARDS[mp.dataset.menupick].type !== "menu") {
    sel.menu = mp.dataset.menupick; sel.copy = {}; sel.flips = [];
    if (!needsCopy(sel.menu) && !isTakeout(sel.menu)) return send({ type: "menuPick", card: sel.menu });
    return render();
  }
  const plate = e.target.closest(".row.me .plate.pickable");
  if (plate) {
    const eid = plate.dataset.entry, target = pickTarget();
    if (target === "copy") { const src = [sel.card, sel.chop, sel.menu].find((x) => needsCopy(x)); if (src) sel.copy[src] = eid; }
    else if (target === "flip") sel.flips = sel.flips.includes(eid) ? sel.flips.filter((x) => x !== eid) : [...sel.flips, eid];
    sfx("pick"); return render();
  }
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "closeModal") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "scores") openScores();
  else if (a === "randomMenu") randomMenu();
  else if (a === "serve") serve();
  else if (a === "order") send({ type: "menuPick", card: sel.menu, copy: sel.copy[sel.menu], flips: sel.flips });
  else if (a === "useChop") { sel.useChop = !sel.useChop; sel.useSpoon = false; sel.chop = null; render(); }
  else if (a === "useSpoon") { sel.useSpoon = !sel.useSpoon; sel.useChop = false; sel.chop = null; render(); }
  else send({ type: a });
});
document.addEventListener("change", (e) => {
  if (e.target.id === "spoonName") { sel.spoon = e.target.value; render(); return; }
  const r = e.target.closest("input[data-rule]");
  if (r && S?.isHost) send({ type: "opts", opts: { [r.dataset.rule]: r.checked } });
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches(".card[role=button]")) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape" && modalKind) closeModal();
});
$("#rulesBtn").onclick = () => openModal("rules", rulesHTML());
$("#soundBtn").onclick = () => { toggleSound(); syncSound(); };
$("#startBtn").onclick = () => send({ type: "start" });
$("#copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText($("#shareLink").value); $("#copyBtn").textContent = "Copied!"; } catch { $("#shareLink").select(); }
  setTimeout(() => { $("#copyBtn").textContent = "Copy invite"; }, 1500);
};
$("#chatForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("#chatInput").value.trim();
  if (!text) return;
  send({ type: "chat", text }); $("#chatInput").value = "";
});
boot();
