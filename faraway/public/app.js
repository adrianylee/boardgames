// Faraway — Score Pad client. Renders server state and animates the events that arrive with it.
import { CARDS, EXPANSIONS } from "./cards.js";

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WONDERS = ["stone", "chimera", "thistle"];

let S = null, ws = null, seat = null, lastSeq = 0, first = true, retry = 0, retryT = 0, lastMsg = Date.now();
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, nudgeAt = 0, lastCheer = 0;
let keep = [];
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

// ---------- seat & connection ----------
const seatKey = (code) => "faraway-seat-" + code;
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
    if (e.code === 4001) return openModal("kicked", `<h2>Seat opened elsewhere</h2><p>This seat is now being played from another tab. Tabs in the same browser share one seat, so use a private window or another browser to seat a second traveller.</p><div class="modal-foot"><button class="btn primary" data-act="retake">Play here instead</button></div>`);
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
  $("#homeMark").innerHTML = ["r8", "r33", "r57"].map((id) => cardHTML(id)).join("");
  syncSound();
  const token = room && localStorage.getItem(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); }
  }
  show("home");
  $("#nameInput").value = localStorage.getItem("faraway-name") || "";
  $("#codeInput").value = room;
  syncSeatBtn();
}
const syncSeatBtn = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join table" : "Create table"; };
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
const ICON = {
  stone: '<svg viewBox="0 0 24 24" aria-label="stone"><path d="M9 3h6l2 5-1 13H8L7 8z" fill="#3b8fb8" stroke="#1d3d55" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.2" fill="#e9f6ff"/></svg>',
  chimera: '<svg viewBox="0 0 24 24" aria-label="chimera"><path d="M4 3c1 5 3 7 6 8l2 9 2-9c3-1 5-3 6-8-2 2-4 3-6 3h-4C8 6 6 5 4 3z" fill="#c8402f" stroke="#5a1710" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  thistle: '<svg viewBox="0 0 24 24" aria-label="thistle"><path d="M6 21c0-4 2-7 6-7s6 3 6 7z" fill="#3f9a5a" stroke="#173d23" stroke-width="1.5"/><path d="M12 14V4M12 14 7 6M12 14l5-8M12 14 4 10M12 14l8-4" stroke="#3f9a5a" stroke-width="2.2" stroke-linecap="round"/></svg>',
  clue: '<svg viewBox="0 0 24 24" aria-label="clue"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="#f2c23a" stroke="#5c4300" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="#5c4300" stroke-width="1.2"/><path d="M11 10l2 2m0-2-2 2" stroke="#b33" stroke-width="1.6"/></svg>',
  night: '<svg viewBox="0 0 24 24" aria-label="night"><circle cx="12" cy="12" r="8.5" fill="#fff" stroke="#2c3a66" stroke-width="2.6"/><path d="M16 5a7 7 0 1 0 3 9 5.5 5.5 0 1 1-3-9z" fill="#2c3a66"/></svg>',
  colorSet: '<svg viewBox="0 0 24 24" aria-label="set of four colours"><rect x="3" y="3" width="8" height="8" rx="2" fill="#c8402f"/><rect x="13" y="3" width="8" height="8" rx="2" fill="#3f9a5a"/><rect x="3" y="13" width="8" height="8" rx="2" fill="#3b82c4"/><rect x="13" y="13" width="8" height="8" rx="2" fill="#e0b12a"/></svg>',
  wonderSet: '<svg viewBox="0 0 24 24" aria-label="set of three wonders"><circle cx="7" cy="8" r="4.5" fill="#3b8fb8"/><circle cx="17" cy="8" r="4.5" fill="#c8402f"/><circle cx="12" cy="17" r="4.5" fill="#3f9a5a"/></svg>',
  noRes: '<svg viewBox="0 0 24 24" aria-label="card without wonders"><circle cx="12" cy="12" r="9" fill="#fff" stroke="#c2452f" stroke-width="2.4"/><path d="M6 18 18 6" stroke="#c2452f" stroke-width="2.4"/></svg>',
  spirit: '<svg viewBox="0 0 24 24" aria-label="spirit"><path d="M4 4l5 6h6l5-6-1 10c-1 5-4 7-7 7s-6-2-7-7z" fill="#2a2340"/></svg>',
  short: '<svg viewBox="0 0 24 24" aria-label="Region under 20"><circle cx="12" cy="12" r="9" fill="#fff" stroke="#2a2340" stroke-width="2"/><text x="12" y="16" font-size="9" text-anchor="middle" font-weight="800" fill="#2a2340">&lt;20</text></svg>',
  destroy: '<svg viewBox="0 0 24 24" aria-label="destroy a Sanctuary"><rect x="6" y="3" width="12" height="18" rx="2" fill="#8b8f98"/><path d="M8 8l8 8m0-8-8 8" stroke="#c2452f" stroke-width="2.6"/></svg>',
};
const keyIcon = (k) => ICON[k] ?? `<i class="sw b-${k}"></i>`;
const famePart = (f) => !f ? "" : f.per ? `${f.flat ? f.flat + "+" : ""}${[].concat(f.per).map(keyIcon).join("/")}=${f.pts}` : String(f.flat);
const NAMES = { stone: "stone", chimera: "chimera", thistle: "thistle", clue: "clue", night: "night card", colorSet: "set of 4 colours", wonderSet: "set of 3 wonders", noRes: "card with no wonders", spirit: "Spirit", short: "Region under 20", red: "red card", green: "green card", blue: "blue card", yellow: "yellow card", grey: "grey card" };
function describe(c) {
  const bits = [];
  if (c.n != null) bits.push(`${c.meteor ? "Meteor " : ""}Region ${c.n}, ${c.b}${c.night ? ", night" : ""}`);
  else if (c.cond) bits.push(`${c.name} spirit. Claim with ${c.cond.n} ${NAMES[c.cond.key]}s`);
  else bits.push(`Sanctuary, ${c.b}${c.night ? ", night" : ""}`);
  const w = WONDERS.filter((k) => c.w?.[k]).map((k) => `${c.w[k]} ${k}`).concat(c.clue ? ["clue"] : []);
  if (w.length) bits.push("shows " + w.join(", "));
  if (c.q) bits.push("needs " + Object.entries(c.q).map(([k, n]) => k === "destroy" ? `to destroy ${n} Sanctuar${n > 1 ? "ies" : "y"}` : `${n} ${NAMES[k] ?? k}`).join(", "));
  if (c.f) bits.push("scores " + (c.f.per ? `${c.f.flat ? c.f.flat + " + " : ""}${c.f.pts} per ${[].concat(c.f.per).map((k) => NAMES[k] ?? k).join(" or ")}` : c.f.flat));
  return bits.join(". ") + ".";
}
const SPIRIT_FACE = '<svg class="vc-face" viewBox="0 0 60 44" aria-hidden="true"><path d="M8 6l10 12h24L52 6l-2 22c-3 9-11 14-20 14S13 37 10 28z" fill="#fff8" stroke="#2a2340" stroke-width="2" stroke-linejoin="round"/><path d="M19 24c3-3 7-3 9 0M32 24c2-3 6-3 9 0" stroke="#2a2340" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M27 33h6l-3 4z" fill="#2a2340"/></svg>';
const METEOR_ART = '<svg viewBox="0 0 60 40" aria-hidden="true"><path d="M6 6 40 26" stroke="#ffd1ea" stroke-width="5" stroke-linecap="round" opacity=".7"/><path d="M14 2 46 22" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/><circle cx="44" cy="28" r="7" fill="#e85fa8" stroke="#fff" stroke-width="2"/></svg>';
const BIOME = { red: "#c8402f", green: "#3f9a5a", blue: "#3b82c4", yellow: "#e0b12a", grey: "#8b8f98" };
function cardHTML(id, cls = "", attrs = "") {
  const c = CARDS[id];
  if (!c) return `<div class="card back ${cls}" ${attrs}></div>`;
  const t = `title="${esc(describe(c))}" data-id="${id}"`;
  if (c.cond) {
    const gives = WONDERS.filter((k) => c.w?.[k]).map((k) => ICON[k]).join("") + (c.clue ? ICON.clue : "");
    return `<div class="card spirit ${cls}" ${t} ${attrs} style="--hue:${c.hue}"><div class="vc-gives">${gives}</div>${SPIRIT_FACE}<b class="vc-name">${c.name}</b><span class="vc-cond">${c.cond.n}× ${keyIcon(c.cond.key)}</span><span class="vc-fame">${famePart(c.f)}</span></div>`;
  }
  if (c.img) return `<div class="card ${c.n != null ? "region" : "sanct"} ${cls}" ${t} ${attrs}><img src="/cards/${c.img}" alt="${c.n != null ? "Region " + c.n : "Sanctuary"}" draggable="false"></div>`;
  const icons = WONDERS.flatMap((k) => Array(c.w?.[k] ?? 0).fill(ICON[k])).join("") + (c.clue ? ICON.clue : "");
  const q = Object.entries(c.q ?? {}).flatMap(([k, n]) => k === "destroy" ? Array(n).fill(ICON.destroy) : [`${n}${keyIcon(k)}`]).join("");
  return `<div class="card drawn ${c.meteor ? "meteor" : ""} ${c.night ? "night" : ""} ${cls}" ${t} ${attrs} style="--bc:${BIOME[c.b]}"><div class="dn-top"><span class="dn-num" style="--ring:${c.night ? "#2c3a66" : "#e0b12a"}">${c.n}</span><span class="dn-ic">${icons}</span></div><div class="dn-art">${METEOR_ART}</div><div class="dn-bot"><span class="dn-q">${q}</span><span class="dn-f">${famePart(c.f)}</span></div></div>`;
}

// ---------- state ----------
const me = () => S.players[S.you];
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
function waiting() {
  if (S.phase === "keep" || S.phase === "choose") return S.players.map((p, i) => (p.ready ? -1 : i)).filter((i) => i >= 0);
  if (S.phase === "draft") return [S.turn];
  if (revealing()) return S.players.map((p, i) => (p.online && !p.ready ? i : -1)).filter((i) => i >= 0);
  return [];
}

function onState(next) {
  const prev = S, rects = snapshot();
  S = next;
  if (S.seq < logSeq) { LOG = []; logSeq = 0; lastSeq = 0; }
  if (S.phase !== "keep") keep = [];
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to.includes(S.you)) {
      sfx("bell");
      toast(`<b>${esc(S.players[S.nudge.from]?.name ?? "Someone")}</b> nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}. It's your move.`);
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
  first = false;
}
// Where every movable card sits right now, so a take or a keep can fly from there.
function snapshot() {
  const out = {};
  $$("#market [data-id], #offer [data-id], #spirits [data-id], #hand [data-id]").forEach((el) => { out[el.dataset.id] = { r: el.getBoundingClientRect(), html: el.outerHTML }; });
  return out;
}

// ---------- animation ----------
function animate(evs, rects, prev) {
  let delay = 0;
  for (const e of evs) {
    if (e.t === "reveal") {
      const order = [...e.plays].sort((a, b) => rank(a.id) - rank(b.id));
      order.forEach((pl, k) => setTimeout(() => {
        const slot = $(`tr[data-p="${pl.by}"] .slot[data-slot="${S.players[pl.by].played.indexOf(pl.id)}"]`);
        const card = slot?.querySelector(".card:not(.tucked)");
        if (card) { card.classList.remove("flip-in"); void card.offsetWidth; card.classList.add("flip-in"); }
        sfx("flip");
        if (pl.found && slot) setTimeout(() => floatAt(slot, `${pl.found} Sanctuar${pl.found > 1 ? "ies" : "y"} found`, "tag"), 350);
      }, delay + k * 220));
      delay += order.length * 220 + 300;
    } else if (e.t === "take") {
      const src = rects[e.id];
      setTimeout(() => {
        sfx("take");
        const dest = e.by === S.you ? $(`#hand [data-id="${e.id}"]`) : $(`tr[data-p="${e.by}"] .who`);
        if (src && dest) fly(src, dest, { hide: e.by === S.you });
      }, delay);
      delay += 250;
    } else if (e.t === "sanct") {
      setTimeout(() => {
        const dest = $(`tr[data-p="${e.by}"] .sanc [data-id="${e.id}"]`);
        sfx("take");
        if (rects[e.id] && dest) fly(rects[e.id], dest, { hide: true });
        else if (dest) dest.classList.add("flip-in");
      }, delay);
      delay += 250;
    } else if (e.t === "spirit") {
      setTimeout(() => {
        const dest = $(`tr[data-p="${e.by}"] .slot[data-slot="${e.at}"] .tucked`);
        sfx("round");
        if (rects[e.id] && dest) fly(rects[e.id], dest, { hide: true }); else dest?.classList.add("flip-in");
        if (dest) floatAt(dest, CARDS[e.id].name + " joins", "tag");
      }, delay);
      delay += 250;
    } else if (e.t === "market") {
      setTimeout(() => $$("#market .card").forEach((c, i) => { c.style.animationDelay = i * 70 + "ms"; c.classList.add("deal-in"); }), delay);
    } else if (e.t === "step") {
      playStep(e.step);
    } else if (e.t === "scored") {
      sfx("round");
    } else if (e.t === "round" && e.round > 1) {
      setTimeout(() => sfx("round"), delay);
    }
  }
  if (prev && myMove() && !prevMyMove(prev)) sfx("turn", delay + 150);
}
const myMove = () => (S.phase === "choose" && !me()?.ready) || (S.phase === "keep" && !me()?.ready) || (S.phase === "draft" && S.pending);
const prevMyMove = (p) => (p.phase === "choose" && !p.players[p.you]?.ready) || (p.phase === "keep" && !p.players[p.you]?.ready) || (p.phase === "draft" && p.pending);
const rank = (id) => CARDS[id].n * 2 + (CARDS[id].meteor ? 1 : 0);
function fly(src, dest, { hide = false } = {}) {
  const d = dest.getBoundingClientRect(), r = src.r;
  const w = document.createElement("div");
  w.className = "flyer"; w.innerHTML = src.html;
  const inner = w.firstElementChild; inner.style.width = "100%"; inner.classList.remove("pick", "chosen", "claimable", "deal-in");
  Object.assign(w.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
  $("#fly").append(w);
  if (hide) dest.style.visibility = "hidden";
  const dx = d.left + d.width / 2 - (r.left + r.width / 2), dy = d.top + d.height / 2 - (r.top + r.height / 2), sc = Math.max(0.25, d.width / r.width);
  w.animate([{ transform: "none" }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 60}px) rotate(-7deg) scale(${(1 + sc) / 2 * 1.08})`, offset: 0.55 }, { transform: `translate(${dx}px,${dy}px) scale(${sc})`, opacity: hide ? 1 : 0.2 }],
    { duration: 650, easing: "cubic-bezier(.3,.6,.25,1)", fill: "both" }).onfinish = () => { w.remove(); dest.style.visibility = ""; if (hide) dest.classList.add("flip-in"); };
}
function floatAt(el, text, cls = "") {
  const r = el.getBoundingClientRect(), f = document.createElement("div");
  f.className = "float " + cls; f.innerHTML = text;
  f.style.left = r.left + r.width / 2 + "px"; f.style.top = r.top + r.height * 0.35 + "px";
  document.body.append(f); setTimeout(() => f.remove(), 1600);
}
function toast(msg, kind = "") {
  const t = document.createElement("div");
  t.className = "toast " + kind; t.innerHTML = msg;
  $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), 3800);
  setTimeout(() => t.remove(), 4300);
}

// ---------- the final reveal ----------
// One position flips in every row at a time, from the 8th Region back to the 1st and then the Sanctuaries.
// The server moves on only after every connected traveller presses ready, so the pad just paints what it is told.
const revealing = () => S.phase === "over" && S.reveal.step < S.reveal.of;
const stepPts = (st) => st.pts + (st.spiritPts ?? 0);
const unmet = (st) => !st.ok && !!CARDS[st.id].q;
const rowTotal = (r) => r.total ?? r.steps.reduce((a, st) => a + stepPts(st), 0);
const ordinal = (n) => n + (["th", "st", "nd", "rd"][(n % 100 >> 3) ^ 1 && n % 10] || "th");
function paintReveal() {
  S.summary.players.forEach((r, i) => {
    const rw = $(`tr[data-p="${i}"]`); if (!rw) return;
    const shown = new Set(r.steps.map((st) => st.at).filter((k) => k != null));
    $$(".slot.full", rw).forEach((s) => { const k = +s.dataset.slot; s.classList.toggle("lit", r.lit.includes(k)); s.classList.toggle("down", !shown.has(k) && !r.lit.includes(k)); });
    for (const st of r.steps) {
      if (st.at != null && unmet(st)) $(`.slot[data-slot="${st.at}"]`, rw)?.classList.add("miss");
      if (st.at == null) $(`.sanc [data-id="${st.id}"]`, rw)?.classList.add("glow");
      for (const d of st.destroyed ?? []) $(`.sanc [data-id="${d}"]`, rw)?.classList.add("destroyed");
    }
    const place = 1 + S.summary.players.filter((x) => x.total > r.total).length, win = S.winners?.includes(i);
    $(".tot", rw).innerHTML = `<span class="fame">${rowTotal(r)}</span>` + (revealing() ? ""
      : `<div class="banner ${win ? "win" : ""}"><span class="rank">${win ? "Winner" : ordinal(place)}</span><b>${r.total}</b><small>fame</small></div>`);
  });
}
// Called after the pad has repainted with the new tile face up: flip it in and float its fame.
function playStep(step) {
  const col = step - 1;
  S.summary.players.forEach((r, i) => {
    const rw = $(`tr[data-p="${i}"]`); if (!rw) return;
    for (const st of r.steps) {
      if (st.at != null && 7 - st.at === col) {
        const s = $(`.slot[data-slot="${st.at}"]`, rw);
        s.classList.add("now"); setTimeout(() => s.classList.remove("now"), 850);
        if (!st.lit) $$(".card", s).forEach((c) => c.classList.add("flip-in"));
        setTimeout(() => floatAt(s, stepPts(st) ? "+" + stepPts(st) : unmet(st) ? "quest unmet" : "+0", stepPts(st) ? "" : unmet(st) ? "neg" : "zero"), 250);
      } else if (st.at == null && col === 8) {
        const c = $(`.sanc [data-id="${st.id}"]`, rw);
        if (c) setTimeout(() => floatAt(c, "+" + stepPts(st), stepPts(st) ? "" : "zero"), 250);
      }
    }
  });
  sfx("flip"); sfx("score", 250);
  if (step === S.reveal.of) {
    $$(".banner").forEach((b) => { b.style.animationDelay = ".9s"; });
    setTimeout(() => { sfx("fanfare"); celebrate({ seed: 1, ribbons: true, sound: "/confetti-pop-sound-effect.mp3" }); }, 1100);
  }
}
function renderResults() {
  const el = $("#results");
  el.hidden = S.phase !== "over";
  if (el.hidden) return;
  if (revealing()) {
    const k = S.reveal.step, ready = me().ready, slow = S.players.map((p, i) => (p.online && !p.ready ? i : -1)).filter((i) => i >= 0);
    const next = k < 8 ? `everyone's Region ${8 - k}` : "everyone's Sanctuaries";
    el.innerHTML = `<h2>${k ? `Tile ${k} of ${S.reveal.of} revealed` : "Every journey lies face down"}</h2>
      <span class="wait">${ready ? `Waiting for ${slow.map(pname).join(", ")}` : `Next: ${next}`}</span>
      <span class="readies" aria-label="Who is ready">${S.players.map((p) => `<i class="${p.ready ? "on" : ""} ${p.online ? "" : "off"}" style="--pc:${p.color}" title="${esc(p.name)}${p.ready ? " is ready" : ""}"></i>`).join("")}</span>
      <button class="btn primary" data-act="ready" type="button" ${ready ? "disabled" : ""}>Ready for the next tile</button>`;
    return;
  }
  const names = S.winners.map((i) => (i === S.you ? "You" : esc(S.players[i].name)));
  const verb = S.winners.length > 1 ? "share the win" : S.winners[0] === S.you ? "win" : "wins";
  el.innerHTML = `<h2>${names.join(" & ")} ${verb} with ${S.summary.players[S.winners[0]].total} fame</h2>
    <button class="btn cheer" data-act="congratulate" type="button">Congratulate</button>
    ${S.isHost ? '<button class="btn primary" data-act="rematch" type="button">New game</button>' : '<span class="wait">The host can start a new game.</span>'}`;
}

// ---------- hover preview ----------
// The card under the pointer is drawn at twice its size on a layer that ignores the pointer,
// so the hover area stays the original card and its neighbours stay easy to reach.
let peekEl = null, peekSrc = null;
function peek(card) {
  if (card === peekSrc) return;
  peekEl?.remove(); peekEl = peekSrc = null;
  if (!card || card.closest(".slot.down")) return;
  const r = card.getBoundingClientRect(); if (!r.width) return;
  const m = 8, left = Math.min(Math.max(m, r.left - r.width / 2), innerWidth - r.width * 2 - m), top = Math.min(Math.max(m, r.top - r.height / 2), innerHeight - r.height * 2 - m);
  const c = card.cloneNode(true);
  c.classList.remove("flip-in", "deal-in", "pick", "chosen", "kept", "claimable", "now", "vtop", "tucked");
  for (const a of ["title", "role", "tabindex", "data-hand", "data-take", "data-keep", "data-spirit"]) c.removeAttribute(a);
  c.classList.add("peek");
  c.style.cssText += `;--cw:${getComputedStyle(card).getPropertyValue("--cw")};left:${left}px;top:${top}px;width:${r.width}px;height:${r.height}px`;
  document.body.append(c);
  peekEl = c; peekSrc = card;
}
const hovered = () => $$(".card[data-id]:hover").filter((c) => !c.classList.contains("peek")).at(-1) ?? null;
document.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") peek(e.target.closest?.(".card[data-id]:not(.peek)") ?? null); });
document.documentElement.addEventListener("pointerleave", () => peek(null));
addEventListener("scroll", () => peek(null), true);

// ---------- rendering ----------
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); return; }
  show("game");
  const exp = Object.keys(EXPANSIONS).filter((k) => S.opts[k]).map((k) => EXPANSIONS[k].name);
  $("#roomTag").textContent = `Room ${S.code} · ${S.players.length} travellers${exp.length ? " · " + exp.join(" · ") : ""}${S.opts.advanced ? " · advanced draft" : ""}`;
  $("#roundTag").innerHTML = S.phase === "over" ? "Final scoring" : `Round ${S.round} of ${S.rounds}<span class="moons">${Array.from({ length: S.rounds }, (_, k) => `<i class="${k + 1 < S.round ? "done" : k + 1 === S.round ? "cur" : ""}"></i>`).join("")}</span>`;
  $("#deckTag").textContent = `Regions ${S.deckCount} · Sanctuaries ${S.sdeckCount}`;
  renderPad(); renderResults();
  renderDock(); renderSpirits(); renderStatus(); renderLog(); renderChat();
  fit();
  const h = hovered();
  if (peekSrc && !peekSrc.isConnected) peek(h); else if (h && !peekSrc) peek(h);
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--pc:${p.color}" class="${p.online ? "" : "off"}">${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? '<span class="tag">Host</span>' : ""}${p.bot ? `<span class="tag">bot · ${p.bot}</span>${S.isHost ? `<button class="btn" type="button" data-rmbot="${i}">Remove</button>` : ""}` : ""}</li>`).join("")
    + Array.from({ length: Math.max(0, S.max - S.players.length) }, () => '<li class="empty">Open seat</li>').join("");
  const rows = [...Object.entries(EXPANSIONS), ["advanced", { name: "Advanced draft", blurb: "Deal 5 Regions each; keep 3 and shuffle the rest back." }]];
  $("#lobbyOpts").innerHTML = rows.map(([k, x]) => `<label class="opt-row ${S.isHost ? "" : "locked"}"><input type="checkbox" data-opt="${k}" ${S.opts[k] ? "checked" : ""} ${S.isHost ? "" : "disabled"}><b>${x.name}</b><span>${x.blurb}</span></label>`).join("");
  const full = S.players.length >= S.max;
  $("#botRow").hidden = !S.isHost;
  for (const b of document.querySelectorAll("[data-addbot]")) b.disabled = full;
  $("#startBtn").hidden = !S.isHost;
  $("#startBtn").disabled = S.players.length < 2;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 2 ? `Share the invite. Faraway needs 2 to ${S.max} travellers.` : "Everyone here? Start when ready.") : "Waiting for the host to choose expansions and start…";
}
function tally(p) {
  const units = [...p.played.map((id, i) => [id, p.under[i]]), ...p.sanct.map((id) => [id])];
  const n = (k) => units.reduce((a, [id, sp]) => a + (WONDERS.includes(k) ? (CARDS[id].w?.[k] ?? 0) + (sp ? CARDS[sp].w?.[k] ?? 0 : 0) : (CARDS[id][k] ? 1 : 0) + (sp && CARDS[sp][k] ? 1 : 0)), 0);
  return `<span class="tally">${[...WONDERS, "clue", "night"].map((k) => `<span title="${NAMES[k]}s">${ICON[k]}${n(k)}</span>`).join("")}</span>`;
}
function renderPad() {
  const over = S.phase === "over";
  $("#padrows").innerHTML = S.players.map((p, i) => {
    const mine = i === S.you, pending = !over && S.phase === "choose" && p.ready && p.played.length < 8;
    const slots = Array.from({ length: 8 }, (_, k) => {
      const id = p.played[k], sp = p.under[k];
      if (id) return `<td><div class="slot full" data-slot="${k}">${sp ? cardHTML(sp, "tucked") : ""}${cardHTML(id)}</div></td>`;
      if (k === p.played.length && pending) return `<td><div class="slot full pending ${mine ? "mine" : ""}" data-slot="${k}">${mine && p.choice ? cardHTML(p.choice) : cardHTML("back")}</div></td>`;
      return `<td><div class="slot" data-slot="${k}"><span class="slot-n">${k + 1}</span></div></td>`;
    }).join("");
    let st = "";
    if (S.phase === "choose" || S.phase === "keep") st = p.ready ? '<em class="ready">ready</em>' : "<em>choosing…</em>";
    else if (S.phase === "draft") { const o = S.order.indexOf(i); st = S.turn === i ? '<em class="go">drafting now</em>' : `<em>${o < S.order.indexOf(S.turn) ? "done" : "#" + (o + 1) + " to draft"}</em>`; }
    const ov = p.sanct.length > 3 ? -(0.1 + Math.min(0.32, (p.sanct.length - 3) * 0.09)) : -0.1;
    const fame = over ? "" : `<span class="fame dim">·</span>`;
    return `<tr class="p ${mine ? "me" : "opp"} ${S.phase === "draft" && S.turn === i ? "turn" : ""} ${p.online ? "" : "off"}" data-p="${i}" style="--pc:${p.color}">
      <td class="who"><b>${esc(p.name)}</b>${mine ? "<em>you</em>" : ""}${st}${p.online ? "" : "<em>away</em>"}${tally(p)}</td>${slots}
      <td><div class="sanc" style="--ov:${ov}">${p.sanct.map((id) => cardHTML(id)).join("")}</div></td><td class="tot">${fame}</td></tr>`;
  }).join("");
  if (over) paintReveal();
}
// Size the rows so the whole pad fits the screen: your row largest, everyone else shares what is left.
function fit() {
  const pad = $("#pad"); if (!pad || $("#game").hidden) return;
  const n = S.players.length, w = pad.clientWidth - 24 - 150 - 80, h = pad.clientHeight - 40 - ($("#results").hidden ? 0 : 60);
  const maxSanct = Math.max(2, ...S.players.map((p) => Math.min(4, p.sanct.length)));
  const byW = w / (8 * 1.06 + maxSanct * 0.5 + 0.4);
  const me = Math.max(54, Math.min(116, byW, h * (n > 4 ? 0.26 : 0.34) / 1.2));
  const opp = Math.max(36, Math.min(96, byW * 0.9, me * 0.9, (h - me * 1.25 - 12) / Math.max(1, n - 1) / 1.25 - 8));
  pad.style.setProperty("--mecw", me.toFixed(0) + "px");
  pad.style.setProperty("--ocw", opp.toFixed(0) + "px");
  for (let o = opp; pad.scrollHeight > pad.clientHeight + 1 && o > 30; o -= 3) pad.style.setProperty("--ocw", o + "px");
  const dock = $("#dock"), hand = Math.max(70, Math.min(124, innerHeight * 0.13));
  dock.style.setProperty("--hcw", hand.toFixed(0) + "px"); dock.style.setProperty("--mcw", Math.max(40, Math.min(hand * 0.86, (dock.clientWidth - 3 * (hand + 10) - 380) / Math.max(4, S.market.length) - 10)).toFixed(0) + "px");
}
addEventListener("resize", () => S && S.phase !== "lobby" && fit());

function renderDock() {
  const p = me(), phase = S.phase;
  const canChoose = phase === "choose" && p.played.length < 8, keeping = phase === "keep";
  $("#handLabel").innerHTML = keeping ? `Keep three<small>${keep.length} of 3 picked</small>` : `Your hand<small>${canChoose ? (p.choice ? "chosen; click again to change" : "click to explore") : ""}</small>`;
  const hand = $("#hand");
  hand.className = "cards " + (canChoose || keeping ? "can" : "idle");
  hand.innerHTML = (p.hand ?? []).map((id) => {
    const cls = keeping ? "pick " + (keep.includes(id) ? "kept" : "") : canChoose ? "pick " + (p.choice === id ? "chosen" : "") : "";
    return cardHTML(id, cls, `role="button" tabindex="${canChoose || keeping ? 0 : -1}" data-hand="${id}"`);
  }).join("");
  const takeNow = S.pending === "region";
  $("#marketNote").textContent = S.market.length ? (takeNow ? "take one" : "lowest Region drafts first") : S.round >= 8 ? "no draft in round 8" : "";
  const mk = $("#market");
  mk.className = "cards " + (takeNow ? "can" : "idle");
  mk.innerHTML = S.market.map((id) => cardHTML(id, takeNow ? "pick" : "", `role="button" tabindex="${takeNow ? 0 : -1}" data-take="${id}"`)).join("");
  $("#act").innerHTML = actHTML();
}
function actHTML() {
  const p = me(), order = S.order.map((i) => `<i style="--pc:${S.players[i].color}">${pname(i)}</i>`).join("");
  if (S.phase === "over") return `<h2 class="label">The journey is over</h2><p class="say">Every press of <b>Ready for the next tile</b> flips one more position in every row, from the 8th Region back to the 1st, then the Sanctuaries. Hover any card to see it up close.</p>`;
  if (S.phase === "keep") return `<h2 class="label">Advanced draft</h2><p class="say">Pick the <b>three Regions</b> you will start with. The other two go back into the deck unseen.</p><button class="btn primary" data-act="keep" ${keep.length === 3 ? "" : "disabled"}>Keep these three</button>`;
  if (S.pending === "sanct") return `<h2 class="label">Sanctuaries found<small>keep one</small></h2><div id="offer">${p.offer.map((id) => cardHTML(id, "pick", `role="button" tabindex="0" data-keep="${id}"`)).join("")}</div>`;
  if (S.pending === "spirit") return `<h2 class="label">A Spirit answers<small>claim one, or pass</small></h2><p class="say">You meet the condition of a Spirit beside the pad. Click it to tuck it under the Region you played this round.</p><button class="btn" data-act="spiritPass">Pass</button>`;
  if (S.pending === "region") return `<h2 class="label">Your draft</h2><p class="say"><b>Take a Region</b> from the market to refill your hand.</p>`;
  if (S.phase === "choose") return `<h2 class="label">Explore</h2><p class="say">${p.ready ? "Your Region is face down. Waiting for the others to choose." : `<b>Choose a Region</b> from your hand. Everyone reveals together.${p.played.length ? ` Beat your last Region (<b>${CARDS[p.played.at(-1)].n}</b>) to find Sanctuaries, plus one per clue.` : ""}`}</p>`;
  if (S.phase === "draft") return `<h2 class="label">Drafting</h2><p class="say">Lowest Region first: <span class="order">${order}</span></p>`;
  return "";
}
function renderSpirits() {
  $("#spiritCard").hidden = !S.opts.veil;
  if (!S.opts.veil) return;
  const claim = S.pending === "spirit" ? S.claimable : [];
  $("#spirits").innerHTML = S.spirits.map((id) => cardHTML(id, claim.includes(id) ? "claimable" : "", claim.includes(id) ? `role="button" tabindex="0" data-spirit="${id}"` : "")).join("")
    + (S.vtop ? cardHTML(S.vtop, "vtop") : "") || '<p class="sub">No Spirits left.</p>';
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function renderStatus() {
  const w = waiting(), mineWait = w.includes(S.you), others = w.filter((i) => i !== S.you), humans = others.filter((i) => !S.players[i].bot);
  let t = "";
  if (S.phase === "keep") t = mineWait ? "Keep three of your five Regions." : `Waiting for ${others.map(pname).join(", ")}.`;
  else if (S.phase === "choose") t = mineWait ? (others.length ? `Choose a Region. ${others.length} other${others.length > 1 ? "s" : ""} still choosing.` : "Everyone else is ready. Choose a Region.") : `Waiting for ${others.map(pname).join(", ")} to explore.`;
  else if (S.phase === "draft") t = mineWait ? "Your draft turn." : `${pname(S.turn)} is drafting.`;
  else if (S.phase === "over") t = !revealing() ? "Final scores are in." : mineWait ? "Press <b>Ready for the next tile</b> when you are ready." : `Waiting for ${others.map(pname).join(", ")} to be ready.`;
  $("#status").innerHTML = t;
  const el = $("#nudge");
  if (!humans.length || mineWait) { el.innerHTML = ""; return; }
  const n = S.nudge, mine = n && n.from === S.you && Date.now() - nudgeAt < 2000;
  const who = humans.length === 1 ? esc(S.players[humans[0]].name) : `${humans.length} travellers`;
  el.innerHTML = `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${who}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${n.count}</span>` : ""}</button>`;
}
function logLine(e) {
  const w = e.by != null ? `<b>${pname(e.by)}</b>` : "";
  switch (e.t) {
    case "start": return "<b>The journey begins.</b>";
    case "round": return `<b>Round ${e.round}</b>. Explore a Region.`;
    case "reveal": return "Revealed: " + [...e.plays].sort((a, b) => rank(a.id) - rank(b.id)).map((pl) => `${pname(pl.by)} ${CARDS[pl.id].n}${pl.found ? ` (+${pl.found} Sanctuar${pl.found > 1 ? "ies" : "y"})` : ""}`).join(", ") + ".";
    case "take": return `${w} took Region ${CARDS[e.id].n}.`;
    case "sanct": return `${w} kept a Sanctuary${e.of > 1 ? ` of ${e.of} found` : ""}.`;
    case "spirit": return `${w} claimed the <b>${CARDS[e.id].name}</b>.`;
    case "scored": return "<b>Final scoring.</b>";
    case "lobby": return "A new game is being set up.";
    default: return "";
  }
}
const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 48;
function renderLog() {
  const fresh = !LOG.length;
  for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  if (LOG.length > 400) LOG.splice(0, LOG.length - 400);
  const el = $("#log"), stick = fresh || atBottom(el);
  el.innerHTML = LOG.map((e) => { const l = logLine(e); if (!l) return ""; const p = e.by != null && S.players[e.by]; return p ? `<li class="pl" style="--pc:${p.color}">${l}</li>` : `<li>${l}</li>`; }).join("");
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
function rulesHTML() {
  const on = S ? Object.keys(EXPANSIONS).filter((k) => S.opts[k]) : [];
  return `<h2>How to play</h2><div class="rules">
    <p><b>Goal.</b> Over 8 rounds, lay 8 Regions left to right. At the end they are scored from <b>right to left</b>, each seeing only itself, the Regions to its right and every Sanctuary.</p>
    <p><b>1 · Explore.</b> Everyone picks a Region from their hand face down, then all reveal together and add it to the right of their row.</p>
    <p><b>2 · Sanctuaries.</b> If your new Region's number beats your previous one, draw 1 Sanctuary plus 1 per clue you show.</p>
    <p><b>3 · Draft.</b> Lowest number first, each player takes a Region from the market (not in round 8) and keeps one Sanctuary they found. Leftover market cards leave the game.</p>
    <h3>Scoring</h3><ul>
    <li>A Region's quest only scores if the cards it can see show its prerequisite wonders.</li>
    <li>Fame is either a flat number or points per icon, colour or set among the visible cards.</li>
    <li>Sanctuaries score last, seeing everything. Ties go to the lowest total of Region numbers.</li></ul>
    ${on.includes("below") ? "<h3>People from Below</h3><p>Grey Mystical Havens are a fifth colour. Up to 7 travellers.</p>" : ""}
    ${on.includes("stars") ? "<h3>Under Starry Skies</h3><p>Meteor Regions count as higher than the base card with the same number. At scoring they stay face up from the start, along with every Region whose number ends in the same digit. Some quests need 5 clues, 5 night cards or 4 yellow cards, or ask you to destroy Sanctuaries (the table picks the best choice for you).</p>" : ""}
    ${on.includes("veil") ? "<h3>Beyond the Veil</h3><p>Two Spirits are on offer. After your draft, if you meet one's condition you may tuck it under this round's Region. A Spirit you already met when it appeared needs one more matching card first. Spirits add their wonders and fame when their Region is scored.</p>" : ""}
    </div><div class="modal-foot"><button class="btn primary" data-act="closeModal">Got it</button></div>`;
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

// ---------- input ----------
function syncSound() { $("#soundBtn").textContent = soundOn() ? "Sound on" : "Sound off"; $("#soundBtn").setAttribute("aria-pressed", String(soundOn())); }
document.addEventListener("click", (e) => {
  const tb = e.target.closest("[data-tab]"); if (tb) return setTab(tb.dataset.tab);
  const h = e.target.closest("[data-hand]");
  if (h && S?.phase === "keep") { const id = h.dataset.hand; keep = keep.includes(id) ? keep.filter((x) => x !== id) : keep.length < 3 ? [...keep, id] : keep; sfx("pick"); return renderDock(); }
  if (h && S?.phase === "choose" && me().played.length < 8) { sfx("pick"); return send(me().choice === h.dataset.hand ? { type: "unchoose" } : { type: "choose", card: h.dataset.hand }); }
  const tk = e.target.closest("[data-take]"); if (tk && S.pending === "region") return send({ type: "take", card: tk.dataset.take });
  const kp = e.target.closest("[data-keep]"); if (kp && S.pending === "sanct") return send({ type: "sanct", card: kp.dataset.keep });
  const sp = e.target.closest("[data-spirit]"); if (sp && S.pending === "spirit") return send({ type: "spirit", card: sp.dataset.spirit });
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "closeModal") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "keep") send({ type: "keep", cards: keep });
  else if (a === "spiritPass") send({ type: "spirit", card: null });
  else send({ type: a });
});
document.addEventListener("click", (e) => {
  const add = e.target.closest("[data-addbot]"), rm = e.target.closest("[data-rmbot]");
  if (add && S?.isHost) send({ type: "addBot", level: add.dataset.addbot });
  if (rm && S?.isHost) send({ type: "removeBot", id: S.players[+rm.dataset.rmbot]?.id });
});
document.addEventListener("change", (e) => {
  const o = e.target.closest("[data-opt]");
  if (o && S?.isHost) send({ type: "opts", opts: { [o.dataset.opt]: o.checked } });
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches(".card[role=button]")) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape" && modalKind === "rules") closeModal();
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
