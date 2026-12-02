// Ra — table client. Renders server state and animates the events that arrive with it.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CIV = ["art", "religion", "writing", "agriculture", "astronomy"];
const MON = ["sphinx", "pyramids", "obelisks", "statues", "mortuary", "shrine", "temple", "steppyramid"];
const GROUPS = [["Pharaohs", ["pharaoh"]], ["River", ["nile", "flood"]], ["Gods & Gold", ["god", "gold"]], ["Civilization", CIV], ["Monuments", MON], ["Traders", ["trader"]]];
const TRACK = 8;

let S = null, ws = null, seat = null, lastSeq = 0, first = true, godMode = false, picks = [], retry = 0, dismissedScoring = 0;
let LOG = [], logSeq = 0, tab = "log", chatSeen = 0, lastChat = 0, lastNudge = 0, nudgeAt = 0;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

// ---------- seat & connection ----------
const seatKey = (code) => "ra-seat-" + code;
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
let retryT = 0, lastMsg = Date.now();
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
    if (e.code === 4001) return openModal("kicked", `<h2 class="dis">Seat opened elsewhere</h2><p>This seat is now being played from another tab or window. Tabs in the same browser share one seat, so use a private window or a different browser to seat a second player.</p><div class="modal-foot"><button class="btn gold" data-act="retake">Play here instead</button></div>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
// Heartbeat: a socket that stops answering is replaced instead of silently going stale.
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
  await Themes.init();
  syncHubSettings();
  Themes.onchange = () => { syncHubSettings(); if (!S) showHome(); render(); if (modalKind === "settings") openModal("settings", settingsHTML()); };
  const token = room && localStorage.getItem(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); }
  }
  showHome();
}
// A few tiles standing on the home page.
const HERO = ["nile", "pharaoh", "ra", "pyramids", "god"];
function showHome() {
  show("home");
  $("#heroScene").innerHTML = HERO.map((t, k) => `<span class="hero-t h${k}">${tileHTML(t)}</span>`).join("");
  $("#nameInput").value = localStorage.getItem("ra-name") || "";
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
  localStorage.setItem("ra-name", name);
  $("#seatBtn").disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); }
  catch (err) { $("#homeErr").textContent = err.message; }
  $("#seatBtn").disabled = false;
});
function show(id) { for (const k of ["home", "lobby", "game"]) $("#" + k).hidden = k !== id; }

// ---------- state & events ----------
function onState(next) {
  const prev = S, rects = trackRects();
  S = next;
  if (S.phase !== "play" || S.turn !== S.you || !count(me(), "god")) godMode = false;
  if (S.phase !== "disaster") picks = [];
  if (S.seq < logSeq) { LOG = []; logSeq = 0; lastSeq = 0; }
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to === S.you) {
      sfx("bell");
      toast(`<b>${esc(S.players[S.nudge.from]?.name ?? "Someone")}</b> nudged you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""} &mdash; it's your move.`, "nudge");
      const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
    }
  }
  lastNudge = nid;
  const cid = S.chat?.at(-1)?.id ?? 0;
  if (!first && cid > lastChat && S.chat.at(-1).p !== S.you) sfx("chat");
  lastChat = cid;
  render();
  const evs = S.events.filter((e) => e.seq > lastSeq);
  lastSeq = S.seq;
  if (!first) play(evs, rects, prev);
  first = false;
}
const me = () => S.players[S.you];
const count = (p, t) => p?.tiles?.[t] ?? 0;
const pname = (i) => (i === S.you ? "You" : esc(S.players[i].name));
const myTurn = () => S.phase === "play" && S.turn === S.you;
const myBid = () => S.phase === "auction" && S.auction.order[S.auction.pos] === S.you;

function trackRects() {
  return [...document.querySelectorAll("#auction .slot .tile")].map((el, i) => ({ r: el.getBoundingClientRect(), html: el.outerHTML, t: S?.track[i] }));
}
function play(evs, rects, prev) {
  let delay = 0;
  for (const e of evs) {
    setTimeout(() => playOne(e, rects, prev), delay);
    delay += e.t === "ra" || e.t === "invoke" ? 900 : 260;
  }
  if (prev && !(prev.phase === "play" && prev.turn === prev.you) && myTurn()) sfx("turn", delay + 200);
  if (prev && !(prev.phase === "auction" && prev.auction.order[prev.auction.pos] === prev.you) && myBid()) sfx("turn", delay + 200);
}
function playOne(e, rects, prev) {
  const who = e.by != null ? pname(e.by) : "";
  switch (e.t) {
    case "draw": {
      document.querySelector(`#auction .slot[data-i="${e.slot}"] .tile`)?.classList.add("new");
      sfx("tile");
      break;
    }
    case "ra":
      banner("RA", `${who} drew a Ra tile`);
      sfx("ra");
      moveBoat(prev?.raCount ?? e.n - 1);
      document.querySelector(`#ra .rs[data-i="${e.n}"]`)?.classList.add("new");
      break;
    case "invoke": banner("RA", `${who} invoke${e.by === S.you ? "" : "s"} Ra`); sfx("ra"); break;
    case "bid": sfx("bid"); break;
    case "pass": sfx("pass"); break;
    case "noSale": toast("Everyone passed — the tiles stay."); break;
    case "win": {
      sfx("win");
      flyTiles(rects, e.by);
      pulse(e.by, "glow");
      turnDisks(e.by, e.got);
      toast(`${who} won ${e.tiles.length} tile${e.tiles.length === 1 ? "" : "s"} with sun ${e.paid} — and took sun ${e.got} face down.`, "good");
      break;
    }
    case "god": sfx("god"); flyTiles(rects.filter((_, i) => i === e.slot), e.by); toast(`${who} spent a God tile for ${TILES[e.tile].name}.`); break;
    case "trackDiscard": sfx("discard"); dropTiles(rects); toast("Everyone passed on a full track — all tiles are discarded."); break;
    case "disaster": {
      sfx("disaster"); pulse(e.by, "quake");
      const lost = e.lost.length ? e.lost.map((t) => TILES[t].name).join(" and ") : "nothing";
      toast(`${TILES[e.type].name}! ${who} lost ${lost}.`, "bad");
      break;
    }
    case "crates": sfx("crate"); for (const g of e.gains) floatText(g.p, `+${g.n} crate${g.n === 1 ? "" : "s"}`); break;
    case "epochEnd": sfx(e.epoch === 3 ? "fanfare" : "epoch"); break;
    case "start": if (e.epoch > 1 || prev?.phase === "lobby") banner(["I", "II", "III"][e.epoch - 1], `Epoch ${e.epoch} begins`, true); break;
  }
}

// ---------- animation helpers ----------
function banner(big, small, calm) {
  const b = $("#banner");
  $("#bannerBig").textContent = big; $("#bannerSmall").innerHTML = small;
  b.hidden = false; b.classList.toggle("calm", !!calm);
  b.classList.remove("go"); void b.offsetWidth; b.classList.add("go");
  clearTimeout(banner.t); banner.t = setTimeout(() => { b.hidden = true; }, 1700);
}
function toast(msg, kind = "") {
  const t = document.createElement("div");
  t.className = "toast " + kind; t.innerHTML = msg;
  $("#toasts").append(t);
  setTimeout(() => t.classList.add("out"), 3800);
  setTimeout(() => t.remove(), 4300);
}
const panel = (i) => document.querySelector(`[data-p="${i}"]`);
function pulse(i, cls) { const el = panel(i); if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 1200); }
// After an auction the paid disk turns face up on the board and the winner's new disk turns face down.
function turnDisks(i, got) {
  const disks = [document.querySelector("#sun .disk"), ...(panel(i)?.querySelectorAll(".disk.used") ?? [])];
  for (const d of disks) if (d && (d.closest("#sun") || d.textContent === String(got))) d.classList.add("turn");
}
function floatText(i, text) {
  const el = panel(i); if (!el) return;
  const r = el.getBoundingClientRect(), f = document.createElement("div");
  f.className = "float"; f.textContent = text; f.style.left = r.left + r.width / 2 + "px"; f.style.top = r.top + 10 + "px";
  $("#fly").append(f); setTimeout(() => f.remove(), 1600);
}
function flyTiles(rects, to) {
  const board = panel(to); if (!board) return;
  const used = {};
  rects.forEach(({ r, html, t }, k) => {
    const slot = board.querySelector(`[data-slot="${t}"]`), stack = slot ? [...slot.querySelectorAll(".stack .tile")] : [];
    used[t] = (used[t] ?? 0) + 1;
    const dest = stack[stack.length - used[t]] ?? slot ?? board, d = dest.getBoundingClientRect(), lands = dest.classList.contains("tile");
    if (lands) dest.classList.add("incoming");
    const w = document.createElement("div");
    w.className = "flyer"; w.innerHTML = html;
    Object.assign(w.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    $("#fly").append(w);
    const dx = d.left + d.width / 2 - (r.left + r.width / 2), dy = d.top + d.height / 2 - (r.top + r.height / 2);
    const sc = lands ? Math.max(0.15, d.width / r.width) : 0.3;
    w.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 70}px) scale(1.15) rotate(${k % 2 ? 8 : -8}deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(${sc})`, opacity: lands ? 1 : 0.1 }],
      { duration: 800, delay: k * 90, easing: "cubic-bezier(.3,.6,.3,1)", fill: "both" }).onfinish = () => {
      w.remove();
      if (lands) { dest.classList.remove("incoming"); dest.classList.add("landed"); }
      slot?.classList.add("flash"); setTimeout(() => slot?.classList.remove("flash"), 700);
    };
  });
}
function dropTiles(rects) {
  rects.forEach(({ r, html }, k) => {
    const w = document.createElement("div");
    w.className = "flyer"; w.innerHTML = html;
    Object.assign(w.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    $("#fly").append(w);
    w.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(140px) rotate(${k % 2 ? 24 : -24}deg)`, opacity: 0 }], { duration: 650, delay: k * 50, easing: "ease-in", fill: "both" }).onfinish = () => w.remove();
  });
}
// The boat waits just past the newest Ra tile, so it never hides one.
const boatLeft = (n) => `${Math.min(n + 1, S.raMax + 0.5) * (100 / (S.raMax + 1))}%`;
function moveBoat(from) {
  const b = document.querySelector("#ra .boat"); if (!b) return;
  b.style.transition = "none"; b.style.left = boatLeft(from); void b.offsetWidth;
  b.style.transition = ""; b.style.left = boatLeft(S.raCount);
}

// ---------- rendering ----------
function render() {
  if (!S) return;
  if (S.phase === "lobby") { show("lobby"); renderLobby(); if (modalKind !== "settings") closeModal(); return; }
  show("game");
  $("#roomTag").textContent = `Room ${S.code} · ${S.players.length} players${S.options.traders ? " · Traders" : ""}`;
  $("#epoch").innerHTML = [1, 2, 3].map((e) => `<i class="${e === S.epoch ? "cur" : e < S.epoch ? "done" : ""}">${["I", "II", "III"][e - 1]}</i>`).join("") + `<span>Epoch ${S.epoch} of 3</span>`;
  $("#bagBtn").textContent = `Bag · ${S.bagCount}`;
  $("#opps").innerHTML = S.players.map((p, i) => (i === S.you ? "" : boardHTML(p, i, "mini"))).join("");
  $("#opps").style.setProperty("--opps", S.players.length - (S.you >= 0 ? 1 : 0));
  $("#me").innerHTML = S.you >= 0 ? boardHTML(me(), S.you, "me") : "";
  if (openHint) document.querySelector(`[data-p="${openHint.p}"] .hint[data-space="${openHint.space}"]`)?.classList.add("open");
  renderRa(); renderAuction(); renderBids(); renderActions(); renderStatus(); renderLog(); renderChat(); renderModal();
}
function renderLobby() {
  $("#lobbyCode").textContent = S.code;
  $("#shareLink").value = `${location.origin}/?room=${S.code}`;
  $("#lobbyPlayers").innerHTML = S.players.map((p, i) => `<li style="--pc:${p.color}" class="${p.online ? "" : "off"}"><span class="avatar">${esc(p.name[0].toUpperCase())}</span>${esc(p.name)}${i === S.you ? " <em>(you)</em>" : ""}${p.host ? '<span class="tag">Host</span>' : ""}${p.bot ? `<span class="tag bot">${p.bot === "hard" ? "Hard" : "Normal"} bot</span>` : ""}${p.bot && S.isHost ? `<button class="btn sm" data-act="removeBot" data-seat="${i}" type="button">Remove</button>` : ""}</li>`).join("")
    + Array.from({ length: 5 - S.players.length }, () => '<li class="empty">Open seat</li>').join("");
  $("#tradersInput").checked = S.options.traders;
  $("#tradersInput").disabled = !S.isHost;
  $("#botRow").hidden = !S.isHost;
  for (const b of document.querySelectorAll('#botRow [data-act="addBot"]')) b.disabled = S.players.length >= 5;
  $("#startBtn").hidden = !S.isHost;
  $("#startBtn").disabled = S.players.length < 2;
  $("#lobbyNote").textContent = S.isHost ? (S.players.length < 2 ? "Share the invite or add a bot — Ra needs 2 to 5 players." : "Everyone here? Start when ready.") : "Waiting for the host to start the game…";
}
const isActive = (i) => (S.phase === "play" && S.turn === i) || (S.phase === "auction" && S.auction.order[S.auction.pos] === i) || (S.phase === "disaster" && S.pending.player === i);
// Sun disks. On your own board they are the bid buttons while it is your bid.
function sunsHTML(p, live) {
  const high = S.auction?.high;
  return [...p.suns].sort((a, b) => b.v - a.v).map((d) => {
    if (live && !d.used) {
      const ok = !high || d.v > high.v;
      return `<button class="disk bidbtn ${ok ? "live" : ""}" data-bid="${d.v}" ${ok ? "" : "disabled"} title="${ok ? `Bid sun ${d.v}` : "Too low to outbid"}">${d.v}</button>`;
    }
    return `<span class="disk ${d.used ? "used" : ""}" title="${d.used ? "Face down until the next epoch" : "Available to bid"}">${d.v}</span>`;
  }).join("");
}
// One tile type's place on a board. Up to four copies fan out across the space; a count
// badge carries the rest. The slot is a size container, so the tiles grow with it.
const FAN = 4;
function slotHTML(p, t) {
  const n = count(p, t), m = Math.min(n, FAN);
  const tiles = Array.from({ length: m }, (_, k) => tileHTML(t, "", `style="--k:${k}"`)).join("");
  return `<div class="slot2 ${n ? "has" : ""}" data-slot="${t}" style="--m:${m || 1}" title="${TILES[t].name}${n ? ` × ${n}` : ""}"><span class="gh">${tileGlyph(t)}</span><div class="stack">${tiles}</div>${n > 1 ? `<b class="cnt">×${n}</b>` : ""}</div>`;
}
function crateHTML(p) {
  const n = p.crates;
  return `<div class="slot2 ${n ? "has" : ""}" data-slot="crate" style="--m:1" title="Goods crates${n ? ` × ${n}` : ""}"><span class="gh">${CRATE_SVG}</span><div class="stack">${n ? `<span class="cratei" style="--k:0">${crateArt()}</span>` : ""}</div>${n > 1 ? `<b class="cnt">×${n}</b>` : ""}</div>`;
}

// ---------- score badges ----------
// Each board space carries a badge with what it is worth: a sun for end-of-epoch scoring,
// a pyramid for end-of-game scoring. Numbers come from RaHints (hints.js).
const ICON = {
  epoch: '<svg class="hico ep" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.4"/><path d="M8 .8v2.4M8 12.8v2.4M.8 8h2.4M12.8 8h2.4M2.9 2.9l1.7 1.7M11.4 11.4l1.7 1.7M13.1 2.9l-1.7 1.7M4.6 11.4l-1.7 1.7"/></svg>',
  game: '<svg class="hico gm" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.6 15.2 14.4H.8z"/><path class="side" d="M8 1.6 15.2 14.4H9.6z"/></svg>',
};
const WHEN = { epoch: "End of each epoch", game: "End of the game" };
const signed = (v) => (v > 0 ? "+" + v : v < 0 ? "−" + -v : "0");
const tone = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "zero");
const SPACE_NAME = { pharaoh: "Pharaohs", river: "Nile & Flood", sun: "Sun disks", gods: "Gods", gold: "Gold", civ: "Civilization", trade: "Traders", mon: "Monuments" };
let openHint = null;
function hintHTML(space, i, compact) {
  const h = RaHints.hints(space, S.players, i), parts = ["epoch", "game"].filter((w) => h[w]);
  const nums = (x) => (x.stakes && !compact
    ? x.stakes.map((s) => `<b class="${tone(s.v)} ${s.on ? "on" : "off"}">${signed(s.v)}</b>`).join('<i class="sl">/</i>')
    : `<b class="${tone(x.now)} on">${signed(x.now)}</b>`);
  const badge = parts.map((w) => `<span class="hp" data-when="${w}" data-now="${h[w].now}">${ICON[w]}${nums(h[w])}</span>`).join("");
  const pop = parts.map((w) => { const x = h[w]; return `<span class="hrow"><span class="hwhen">${ICON[w]}${WHEN[w]}</span><span class="hnow">${x.stakes ? x.stakes.map((s) => `<b class="${tone(s.v)} ${s.on ? "on" : "off"}">${signed(s.v)} ${s.when}</b>`).join(" ") + " · " : ""}now <b class="${tone(x.now)}">${signed(x.now)}</b></span><span class="hnote">${esc(x.note)}</span><span class="hrule">${esc(x.rule)}</span></span>`; }).join("");
  const label = parts.map((w) => `${WHEN[w]}: ${signed(h[w].now)}`).join(", ");
  return `<button type="button" class="hint" data-space="${space}" aria-label="${SPACE_NAME[space]} score: ${label}">${badge}<span class="hpop" role="tooltip"><b class="htitle">${SPACE_NAME[space]}</b>${pop}</span></button>`;
}

function boardHTML(p, i, mode) {
  const mine = i === S.you, live = mine && mode === "me" && myBid(), traders = S.options.traders, mini = mode === "mini";
  const zone = (space, label, inner, cls = "zrow", style = "") => `<div class="zone z-${space}"><div class="zhead"><span class="zl">${label}</span>${hintHTML(space, i, mini)}</div><div class="${cls}" style="${style}">${inner}</div></div>`;
  return `<section class="board ${mode} ${mine ? "mine" : ""} ${isActive(i) ? "turn" : ""} ${p.online ? "" : "off"} ${traders ? "" : "notrade"} ${live ? "bidding" : ""}" data-p="${i}" style="--pc:${p.color}" aria-label="${esc(p.name)}'s board">
    <header class="bhead"><span class="avatar">${esc(p.name[0].toUpperCase())}</span><span class="pname">${esc(p.name)}${mine ? " <em>(you)</em>" : ""}</span>
      ${S.phase === "auction" && S.auction.ra === i ? '<span class="raflag" title="Ra player: bids last">Ra</span>' : ""}
      ${p.bot ? `<span class="offflag" title="${p.bot === "hard" ? "Hard" : "Normal"} bot">bot</span>` : p.online ? "" : '<span class="offflag">away</span>'}
      <span class="score" title="Points">${p.score}<small>pts</small></span></header>
    <div class="bgrid">
      ${zone("pharaoh", "Pharaohs", slotHTML(p, "pharaoh"))}
      ${zone("river", "Nile &amp; Flood", slotHTML(p, "nile") + slotHTML(p, "flood"))}
      ${zone("sun", "Sun disks", sunsHTML(p, live), "sunrow", `--nc:${p.suns.length}`)}
      ${zone("gods", "Gods", slotHTML(p, "god"))}
      ${zone("gold", "Gold", slotHTML(p, "gold"))}
      ${zone("civ", "Civilization", CIV.map((t) => slotHTML(p, t)).join(""))}
      ${traders ? zone("trade", "Traders", slotHTML(p, "trader") + crateHTML(p)) : ""}
      ${zone("mon", "Monuments", MON.map((t) => slotHTML(p, t)).join(""))}
    </div></section>`;
}
// The Ra track: a quay of slabs along the river. Ra tiles stand on the slabs as they are
// drawn, and the Sun Boat sails to the newest one.
function renderRa() {
  let h = `<div class="rs start" data-i="0"><span>Start</span></div>`;
  for (let i = 1; i <= S.raMax; i++) {
    const on = i <= S.raCount, last = i === S.raMax;
    h += `<div class="rs ${on ? "on" : ""} ${last ? "end" : ""}" data-i="${i}">${on ? tileArt("ra") : `<span class="ep">${last ? "Epoch<br>ends" : i}</span>`}</div>`;
  }
  $("#ra").innerHTML = `<div class="ratrack" style="--n:${S.raMax + 1}" aria-label="Ra track: ${S.raCount} of ${S.raMax}">${h}<div class="river" aria-hidden="true"></div><div class="boat" style="left:${boatLeft(S.raCount)}" aria-hidden="true">${boatArt()}</div></div>`;
}
function renderAuction() {
  let h = "";
  for (let i = 0; i < TRACK; i++) {
    const t = S.track[i], pick = godMode && t && t !== "god";
    h += `<div class="slot ${pick ? "pick" : ""}" data-i="${i}">${t ? tileHTML(t, "", pick ? `role="button" tabindex="0" data-god="${i}"` : "") : ""}</div>`;
  }
  $("#auction").innerHTML = `<div class="auction ${godMode ? "godmode" : ""}"><span class="tlabel">Auction track · ${S.track.length}/${TRACK}</span>${h}</div>`;
  $("#sun").innerHTML = `<div class="centersun" title="Goes to the auction winner, face down"><small>Sun on the board</small><span class="disk big">${S.centerSun}</span><small class="hint-s">to the winner, face down</small></div>`;
}
function renderBids() {
  const a = S.auction;
  if (S.phase !== "auction") return ($("#bidbar").innerHTML = "");
  const chips = a.order.map((pi, k) => {
    const b = a.bids.find((x) => x.p === pi), cur = k === a.pos;
    const body = b ? (b.v == null ? '<span class="passed">passed</span>' : `<span class="disk">${b.v}</span>`) : cur ? '<span class="dots"><i></i><i></i><i></i></span>' : '<span class="wait">waiting</span>';
    return `<div class="bidchip ${cur ? "cur" : ""} ${a.high?.p === pi ? "high" : ""}" style="--pc:${S.players[pi].color}"><b>${pname(pi)}${pi === a.ra ? " · Ra" : ""}</b>${body}</div>`;
  }).join("");
  const pass = myBid() ? `<button class="btn ghost passbtn ${S.mustBid ? "" : "live"}" data-act="pass" ${S.mustBid ? 'disabled title="You invoked Ra and everyone passed, so you must bid."' : ""}>Pass</button>` : "";
  const why = a.reason === "draw" ? "A Ra tile was drawn" : a.full ? "Ra invoked on a full track" : "Ra invoked";
  $("#bidbar").innerHTML = `<div class="bidbar"><p class="label">Auction · ${why}</p><div class="bidrow">${chips}</div>${pass}</div>`;
}
function renderActions() {
  const el = $("#actions");
  if (!myTurn()) return (el.innerHTML = "");
  const full = S.track.length >= TRACK, gods = count(me(), "god"), canGod = gods && S.track.some((t) => t !== "god");
  if (S.godChain || godMode) {
    el.innerHTML = `<div class="actions"><div class="godnote">${canGod ? "Pick a tile on the auction track to take with a God tile." : "No tiles left to take."}<small>${gods} God tile${gods === 1 ? "" : "s"} left</small></div>
      <button class="act" data-act="${S.godChain ? "endTurn" : "cancelGod"}"><span>${S.godChain ? "End turn" : "Cancel"}</span><small>${S.godChain ? "stop spending Gods" : "choose another action"}</small></button></div>`;
    return;
  }
  el.innerHTML = `<div class="actions">
    <button class="act draw" data-act="draw" ${full || !S.bagCount ? "disabled" : ""}><span>Draw a tile</span><small>${full ? "the track is full" : "from the bag"}</small></button>
    <button class="act invoke" data-act="invoke"><span>Invoke Ra</span><small>start an auction${S.track.length < TRACK ? " · you must bid if all pass" : ""}</small></button>
    <button class="act" data-act="godMode" ${canGod ? "" : "disabled"}><span>Spend a God</span><small>${gods ? "take any non-God tile" : "you have no God tiles"}</small></button></div>`;
}
function renderStatus() {
  let t = "";
  if (S.phase === "play") t = myTurn() ? (S.godChain ? "Spend another God tile, or end your turn." : "Your turn — draw a tile, invoke Ra, or spend a God tile.") : `Waiting for ${pname(S.turn)} to take a turn.`;
  else if (S.phase === "auction") t = myBid() ? (S.mustBid ? "Everyone passed. You invoked Ra, so you must bid." : "Your bid — click one of the pulsing sun disks on your board, or pass.") : `${pname(S.auction.order[S.auction.pos])} is deciding on a bid.`;
  else if (S.phase === "disaster") t = S.pending.player === S.you ? "Choose which tiles to lose." : `${pname(S.pending.player)} is resolving ${TILES[S.pending.type].name}.`;
  $("#status").innerHTML = t;
  renderNudge();
}
function logLine(e) {
  const w = e.by != null ? `<b>${pname(e.by)}</b>` : "";
  switch (e.t) {
    case "draw": return `${w} drew ${TILES[e.tile].name}.`;
    case "ra": return `${w} drew <b class="r">Ra</b> (${e.n}).`;
    case "invoke": return `${w} invoked <b class="r">Ra</b>.`;
    case "bid": return `${w} bid sun ${e.v}.`;
    case "pass": return `${w} passed.`;
    case "win": return `${w} won ${e.tiles.length} tile${e.tiles.length === 1 ? "" : "s"} for sun ${e.paid}.`;
    case "noSale": return "No bids — tiles stay.";
    case "trackDiscard": return "No bids on a full track — tiles discarded.";
    case "god": return `${w} used a God for ${TILES[e.tile].name}.`;
    case "disaster": return `${TILES[e.type].name}: ${w} lost ${e.lost.length ? e.lost.map((t) => TILES[t].name).join(", ") : "nothing"}.`;
    case "crates": return `Traders: ${e.gains.map((g) => `${pname(g.p)} +${g.n}`).join(", ")} crates.`;
    case "epochEnd": return `<b>Epoch ${e.epoch} ended</b> — ${e.why === "ra" ? "the Sun Boat arrived" : "all suns were spent"}.`;
    case "start": return `<b>Epoch ${e.epoch} begins.</b>`;
    default: return "";
  }
}
const NEUTRAL = new Set(["start", "epochEnd", "noSale", "trackDiscard", "crates"]);
const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 48;
function renderLog() {
  const fresh = !LOG.length;
  for (const e of S.events) if (e.seq > logSeq) { LOG.push(e); logSeq = e.seq; }
  if (LOG.length > 500) LOG.splice(0, LOG.length - 500);
  const el = $("#log"), stick = fresh || atBottom(el);
  el.innerHTML = LOG.map((e) => {
    const line = logLine(e); if (!line) return "";
    const pl = e.by != null && !NEUTRAL.has(e.t) && S.players[e.by];
    return pl ? `<li class="pl" style="--pc:${pl.color}">${line}</li>` : `<li>${line}</li>`;
  }).join("");
  if (stick) el.scrollTop = el.scrollHeight;
}
function renderChat() {
  const el = $("#chatList"), chat = S.chat ?? [], stick = atBottom(el);
  el.innerHTML = chat.map((m) => { const p = S.players[m.p]; return `<li class="pl" style="--pc:${p?.color ?? "#999"}"><b>${m.p === S.you ? "You" : esc(p?.name ?? "?")}</b> ${esc(m.text)}</li>`; }).join("") || '<li class="none">No messages yet. Say hello.</li>';
  if (stick) el.scrollTop = el.scrollHeight;
  if (tab === "chat") chatSeen = chat.at(-1)?.id ?? chatSeen;
  const unread = chat.filter((m) => m.id > chatSeen && m.p !== S.you).length, badge = $("#chatBadge");
  badge.hidden = !unread; badge.textContent = unread;
}
function setTab(next) {
  tab = next;
  for (const b of document.querySelectorAll(".tabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  $("#log").hidden = tab !== "log"; $("#chat").hidden = tab !== "chat";
  const el = tab === "log" ? $("#log") : $("#chatList"); el.scrollTop = el.scrollHeight;
  if (S) renderChat();
  if (tab === "chat") $("#chatInput").focus({ preventScroll: true });
}
// Who the table is waiting on (the player a nudge would ring).
function waitingOn() {
  if (S.phase === "play") return S.turn;
  if (S.phase === "auction") return S.auction.order[S.auction.pos];
  if (S.phase === "disaster") return S.pending.player;
  if (S.phase === "scoring") return S.players.findIndex((p) => p.host);
  return -1;
}
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function renderNudge() {
  const t = waitingOn(), el = $("#nudge");
  if (t < 0 || t === S.you || S.you < 0 || S.players[t].bot) return (el.innerHTML = "");
  const n = S.nudge, mine = n && n.from === S.you && n.to === t && Date.now() - nudgeAt < 2000;
  el.innerHTML = `<button class="btn ghost nudgebtn" data-act="nudge" title="Ring ${esc(S.players[t].name)}'s bell">${BELL}Nudge ${esc(S.players[t].name)}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${n.count}</span>` : ""}</button>`;
}
const GUIDE = [
  ["The Sun", [["ra", "Moves the Sun Boat one space and starts an auction. When the boat reaches the last space the epoch ends at once."]]],
  ["Kept all game", [["pharaoh", "Each epoch: most Pharaohs +5, fewest −2."], ["nile", "1 point each, but only in an epoch where you also hold a Flood."]]],
  ["Lost after each epoch", [["flood", "1 point each, and switches on your Niles for this epoch."], ["gold", "3 points."], ["god", "2 points. Or spend it on your turn to take any non-God tile from the auction track."]]],
  ["Civilization · lost after each epoch", CIV.map((t) => [t, "3, 4 or 5 different Civilization types score 5, 10 or 15. Holding none costs 5."])],
  ["Monuments · kept, scored after Epoch 3", MON.map((t) => [t, "1 point per different Monument (7 types 10, all 8 15), plus 5, 10 or 15 for 3, 4 or 5 of the same."])],
  ["Disasters · taken with the lot", [["funeral", "Destroys 2 of your Pharaohs."], ["drought", "Destroys 2 Floods; if you run out, Niles instead."], ["war", "Destroys 2 Civilization tiles of your choice."], ["earthquake", "Destroys 2 Monuments of your choice."]]],
];
function guideHTML() {
  const groups = S.options.traders ? [...GUIDE, ["Traders expansion", [["trader", "1 point each. When anyone claims a Trader, every other player gains a Goods Crate (1 point) per Trader they hold. Lost after each epoch."]]]] : GUIDE;
  return `<h2>Tile guide</h2><p class="sub">${ICON.epoch} scores at the end of every epoch · ${ICON.game} scores once, at the end of the game. The badge on each space of a board shows what it is worth right now.</p>
    <div class="guide-grid">${groups.map(([head, items]) => `<h3>${head}</h3>${items.map(([t, text]) => `<div class="gi">${tileHTML(t)}<div><b>${TILES[t].name}</b><span>${text}</span></div></div>`).join("")}`).join("")}</div>
    <div class="modal-foot"><button class="btn gold" data-act="closeModal">Close</button></div>`;
}

// ---------- modals ----------
let modalKind = "";
function openModal(kind, html) { modalKind = kind; $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { modalKind = ""; $("#modal").hidden = true; }
function renderModal() {
  if (S.phase === "disaster" && S.pending.player === S.you) return openModal("disaster", disasterHTML());
  if ((S.phase === "scoring" || S.phase === "over") && dismissedScoring !== S.scoring.epoch + S.phase) return openModal("scoring", scoringHTML());
  if (["disaster", "scoring"].includes(modalKind)) closeModal();
}
function disasterHTML() {
  const d = S.pending, list = d.cat === "civ" ? CIV : MON, items = [];
  for (const t of list) for (let k = 0; k < count(me(), t); k++) items.push(t);
  const used = {};
  const tiles = items.map((t) => {
    used[t] = (used[t] ?? 0) + 1;
    const sel = picks.filter((x) => x === t).length >= used[t];
    return `<button class="pickt ${sel ? "sel" : ""}" data-pick="${t}" data-n="${used[t]}">${tileHTML(t)}</button>`;
  }).join("");
  return `<h2 class="dis">${TILES[d.type].name}</h2><p>Disaster strikes. Choose <b>${d.need}</b> ${d.cat === "civ" ? "Civilization" : "Monument"} tiles to discard.</p>
    <div class="pickrow">${tiles}</div><button class="btn gold" data-act="discard" ${picks.length === d.need ? "" : "disabled"}>Discard ${picks.length}/${d.need}</button>`;
}
const ROWS = [["gods", "Gods · 2 each"], ["gold", "Gold · 3 each"], ["pharaoh", "Pharaohs · most +5, fewest −2"], ["nile", "Nile & Flood"], ["civ", "Civilization"], ["traders", "Traders & crates"], ["mon", "Monuments"], ["suns", "Sun disks · highest +5, lowest −5"]];
function scoringHTML() {
  const sc = S.scoring, final = sc.epoch === 3, over = S.phase === "over";
  const rows = ROWS.filter(([k]) => (k !== "traders" || S.options.traders) && (final || (k !== "mon" && k !== "suns")))
    .map(([k, label], ri) => `<tr style="--d:${ri}"><th>${label}</th>${sc.rows.map((r) => `<td class="${r[k] > 0 ? "pos" : r[k] < 0 ? "neg" : "zero"}">${r[k] > 0 ? "+" : ""}${r[k]}</td>`).join("")}</tr>`).join("");
  const win = over ? `<p class="winner">${S.winners.map((i) => esc(S.players[i].name)).join(" & ")} ${S.winners.length > 1 ? "share" : "wins"} the favour of Ra!</p>` : "";
  const foot = over
    ? (S.isHost ? '<button class="btn gold" data-act="rematch">New game</button>' : '<p class="sub">The host can set up a new game.</p>')
    : (S.isHost ? `<button class="btn gold" data-act="next">Begin Epoch ${sc.epoch + 1}</button>` : `<p class="sub">Waiting for the host to begin Epoch ${sc.epoch + 1}…</p>`);
  return `<h2>${over ? "Final scoring" : `Epoch ${sc.epoch} scoring`}</h2>
    <p class="sub">${sc.why === "ra" ? "The Sun Boat reached the end of the Ra track." : "Every sun disk has been spent."}${final ? "" : " Monuments and sun disks score at the end of Epoch 3."}</p>${win}
    <div class="scorewrap"><table class="score-table"><thead><tr><th></th>${S.players.map((p, i) => `<th style="--pc:${p.color}" class="${over && S.winners.includes(i) ? "won" : ""}"><span class="avatar">${esc(p.name[0].toUpperCase())}</span>${esc(p.name)}</th>`).join("")}</tr></thead>
    <tbody>${rows}<tr class="sum" style="--d:9"><th>This epoch</th>${sc.rows.map((r) => `<td>${r.total > 0 ? "+" : ""}${r.total}</td>`).join("")}</tr>
    <tr class="tot" style="--d:10"><th>Score</th>${sc.rows.map((r) => `<td><small>${r.before} →</small> ${r.after}</td>`).join("")}</tr></tbody></table></div>
    <div class="modal-foot">${foot}<button class="btn ghost" data-act="closeScoring">View the table</button></div>`;
}
function rulesHTML() {
  return `<h2>How to play</h2><div class="rules">
    <p><b>Goal.</b> Over three epochs, win auctions with your sun disks to collect tiles. Highest score after Epoch 3 wins.</p>
    <p><b>On your turn</b> do exactly one thing: <b>Draw a tile</b> (not when the track is full), <b>Invoke Ra</b> to start an auction, or <b>spend God tiles</b> to take non-God tiles from the track, one per God.</p>
    <p><b>Ra tiles</b> move the Sun Boat and start an auction. If the boat reaches the last space the epoch ends at once — with no auction.</p>
    <p><b>Auctions.</b> Starting left of the Ra player, each player bids one sun disk higher than the last, or passes. The Ra player goes last. The winner takes every tile, and swaps their disk with the sun on the board (it arrives face down, usable next epoch). If you invoke Ra on a track that is not full and everyone passes, you must bid. If everyone passes on a full invoked track, the tiles are discarded.</p>
    <p><b>Disasters</b> destroy two tiles of their kind: Funeral → Pharaohs, Drought → Floods then Niles, War → Civilization, Earthquake → Monuments.</p>
    <p><b>An epoch ends</b> when the boat arrives or every sun disk is face down.</p>
    <h3>Scoring</h3><ul>
    <li><b>Gods</b> 2 each · <b>Gold</b> 3 each</li>
    <li><b>Pharaohs</b> most +5, fewest −2</li>
    <li><b>Nile</b> 1 each only if you hold a Flood · <b>Flood</b> 1 each</li>
    <li><b>Civilization</b> 3 / 4 / 5 different types: 5 / 10 / 15. None: −5</li>
    <li><b>Monuments</b> (Epoch 3 only) 1 per type, or 10 / 15 for 7 / 8 types; plus 5 / 10 / 15 for 3 / 4 / 5 identical</li>
    <li><b>Sun disks</b> (Epoch 3 only) highest total +5, lowest −5</li>
    ${S?.options.traders ? "<li><b>Traders</b> 1 per Trader tile and 1 per Goods Crate. When anyone claims a Trader, every other player gains a crate for each Trader they hold.</li>" : ""}</ul>
    <p>After each epoch, Gods, Gold, Civilization, Floods${S?.options.traders ? ", Traders and crates" : ""} are discarded. Pharaohs, Niles and Monuments stay. Ties are broken by the highest sun disk.</p></div>
    <div class="modal-foot"><button class="btn gold" data-act="closeModal">Got it</button></div>`;
}
function bagHTML() {
  const order = ["ra", "pharaoh", "nile", "flood", "gold", "god", ...CIV, ...MON, "funeral", "drought", "war", "earthquake", ...(S.options.traders ? ["trader"] : [])];
  return `<h2>Tiles left in the bag</h2><p class="sub">${S.bagCount} tiles remain.</p><div class="baggrid">${order.map((t) => `<span class="hg ${S.bagLeft[t] ? "" : "gone"}">${tileHTML(t)}<b>×${S.bagLeft[t] ?? 0}</b></span>`).join("")}</div>
    <div class="modal-foot"><button class="btn gold" data-act="closeModal">Close</button></div>`;
}

// ---------- input ----------
// The lobby hub draws these settings in its own menu and presses them here (shared/party/embed.js); they are never shown.
function syncHubSettings() {
  $("#hubSettings").innerHTML = `<div data-party-setting="Table theme" data-party-group="Theme">${Themes.pickerHTML()}</div><button type="button" data-act="hubSound" data-party-setting="Sound" aria-pressed="${soundOn()}"></button>`;
}
const volumeKey = "party-volume:ra";
function currentVolume() {
  if (!soundOn()) return 0;
  try { return Number(localStorage.getItem(volumeKey) ?? 100); } catch { return 100; }
}
document.addEventListener("input", (event) => {
  const input = event.target;
  if (input.id !== "effects-volume") return;
  const value = input.value;
  try { localStorage.setItem(volumeKey, value); } catch {}
  window.dispatchEvent(new StorageEvent("storage", { key: volumeKey, newValue: value }));
  if (Number(value) > 0 && !soundOn()) { toggleSound(); syncHubSettings(); }
  input.nextElementSibling.textContent = input.value + "%";
  input.setAttribute("aria-valuetext", input.value + "%");
});
function settingsHTML() {
  return `<h2>Settings</h2><h3>Theme</h3>${Themes.pickerHTML()}<p class="sub">Your choice is saved on this device.</p>
    <label class="effects-volume"><span>Effects volume</span><input id="effects-volume" type="range" min="0" max="100" value="${currentVolume()}" aria-valuetext="${currentVolume()}%"><output aria-hidden="true">${currentVolume()}%</output></label>
    <div class="modal-foot"><button class="btn gold" data-act="closeModal">Done</button></div>`;
}
document.addEventListener("click", (e) => {
  // A tap on a score badge pins its explanation open until the next tap anywhere.
  const hint = e.target.closest(".hint"), was = hint?.classList.contains("open");
  for (const h of document.querySelectorAll(".hint.open")) h.classList.remove("open");
  openHint = null;
  if (hint) {
    if (!was) { hint.classList.add("open"); openHint = { p: hint.closest("[data-p]").dataset.p, space: hint.dataset.space }; }
    return;
  }
  const th = e.target.closest("[data-theme-id]");
  if (th) return Themes.set(th.dataset.themeId);
  const god = e.target.closest("[data-god]");
  if (god) { godMode = false; return send({ type: "god", slot: Number(god.dataset.god) }); }
  const bid = e.target.closest("[data-bid]");
  if (bid && !bid.disabled) return send({ type: "bid", v: Number(bid.dataset.bid) });
  const pick = e.target.closest("[data-pick]");
  if (pick) {
    const t = pick.dataset.pick;
    if (pick.classList.contains("sel")) picks.splice(picks.lastIndexOf(t), 1);
    else if (picks.length < S.pending.need) picks.push(t);
    return openModal("disaster", disasterHTML());
  }
  const tb = e.target.closest("[data-tab]");
  if (tb) return setTab(tb.dataset.tab);
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "settings") openModal("settings", settingsHTML());
  else if (a === "hubSound") { toggleSound(); syncHubSettings(); }
  else if (a === "godMode") { godMode = true; render(); }
  else if (a === "cancelGod") { godMode = false; render(); }
  else if (a === "closeModal") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "closeScoring") { dismissedScoring = S.scoring.epoch + S.phase; closeModal(); }
  else if (a === "discard") send({ type: "discard", picks });
  else if (a === "addBot") send({ type: "addBot", level: b.dataset.level });
  else if (a === "removeBot") send({ type: "removeBot", seat: Number(b.dataset.seat) });
  else send({ type: a });
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-god]")) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape" && ["rules", "bag", "settings", "guide"].includes(modalKind)) closeModal();
});
$("#rulesBtn").onclick = () => openModal("rules", rulesHTML());
$("#guideBtn").onclick = () => openModal("guide", guideHTML());
$("#bagBtn").onclick = () => openModal("bag", bagHTML());
$("#tradersInput").onchange = (e) => send({ type: "option", key: "traders", value: e.target.checked });
$("#startBtn").onclick = () => send({ type: "start" });
$("#copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText($("#shareLink").value); $("#copyBtn").textContent = "Copied!"; }
  catch { $("#shareLink").select(); }
  setTimeout(() => { $("#copyBtn").textContent = "Copy invite"; }, 1500);
};
$("#chatForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("#chatInput").value.trim();
  if (!text) return;
  send({ type: "chat", text });
  $("#chatInput").value = "";
});
boot();
