// That's Not a Hat — table client. The server sends a full view after every move; each move also appends an
// event (who gave what slot to whom). Face-down cards have no identity here, so animations are driven by those
// events: show the previous view, play the event over it, then render the new view.
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const INK = "#22252a", EASE = "cubic-bezier(.3,.7,.2,1)";

let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, skew = 0, busy = false, readyT = 0;
let soundOn = localStorage.getItem("hat-sound") !== "off", lastNudge = null, nudgeAt = 0, lastChat = 0, wasMyMove = false, pick = null;
const queue = [], LOG = [];
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "hat-seat-" + c;

// ---------- connection ----------
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); $("#home").hidden = true; connect(); }
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") { skew = Date.now() - m.state.now; queue.push(m.state); pump(); }
    else if (m.type === "error") { toast(esc(m.message)); $("#bar").classList.remove("wait"); }
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`);
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
// A game move: lock the action bar until the server answers, so a double tap cannot send the move twice.
function move(a) { if (ws?.readyState !== 1) return toast("Reconnecting…"); $("#bar").classList.add("wait"); send(a); }
function goHome(msg = "") {
  if (room) localStorage.removeItem(seatKey(room));
  seat = null; S = null; queue.length = 0; LOG.length = 0; lastSeq = 0; lastNudge = null; lastChat = 0;
  if (ws) { ws.onclose = null; try { ws.close(); } catch {} ws = null; }
  history.replaceState(null, "", "/");
  $("#game").hidden = true; $("#modal").hidden = true; $("#home").hidden = false; $("#homeErr").textContent = msg; $("#codeInput").value = ""; syncSeat();
}
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("hat-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Start a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  localStorage.setItem("hat-name", name);
  $("#homeErr").textContent = "";
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
};

// ---------- sound ----------
let actx = null;
function tone(f, at = 0, dur = 0.15, type = "sine", g = 0.1, f2 = 0) {
  if (!soundOn) return;
  try {
    actx ??= new AudioContext();
    const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur);
  } catch {}
}
const sfx = {
  draw: () => tone(330, 0, 0.12, "triangle", 0.09, 660),
  flip: () => { tone(900, 0, 0.05, "square", 0.03); tone(500, 0.05, 0.07, "triangle", 0.06); },
  pass: () => tone(520, 0, 0.22, "sine", 0.07, 260),
  accept: () => { tone(660, 0, 0.1, "triangle"); tone(880, 0.09, 0.16, "triangle"); },
  refuse: () => { tone(300, 0, 0.12, "square", 0.06); tone(300, 0.16, 0.2, "square", 0.06); },
  penalty: () => { tone(220, 0, 0.2, "sawtooth", 0.07, 110); tone(90, 0.18, 0.3, "sine", 0.14); },
  turn: () => { tone(784, 0, 0.1, "sine", 0.08); tone(1047, 0.1, 0.18, "sine", 0.08); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.4, "triangle")),
  bell: () => { for (const [f, g] of [[1568, 0.12], [2093, 0.07], [3136, 0.04]]) { tone(f, 0, 0.9, "sine", g); tone(f, 0.22, 0.9, "sine", g * 0.8); } },
  bellSoft: () => tone(1568, 0, 0.3, "sine", 0.03),
};
const syncSound = () => { $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); $("#soundBtn").title = soundOn ? "Sound on" : "Sound off"; };
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("hat-sound", soundOn ? "on" : "off"); syncSound(); if (soundOn) sfx.turn(); };

// ---------- words ----------
const gname = (g) => GIFTS[g].name;
const an = (word) => (/^[aeiou]/.test(word) ? "an " : "a ") + word;
const pname = (i, st = S) => esc(st.players[i]?.name ?? "someone");
const who = (i, st = S) => (i === st.you ? "You" : pname(i, st));
const claimLine = (g) => `I have a nice ${gname(g)} for you.`;
const refuseLine = (g) => `That's not ${an(gname(g))}!`;
// ---------- art ----------
const giftSvg = (g) => `<svg viewBox="0 0 64 64" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GIFTS[g].art}</svg>`;
// The arrow on a card back, as its holder sees it facing the table: a black arrow passes to their right
// (counter-clockwise, dir -1), a white arrow to their left (clockwise, dir +1).
function arrowSvg(dir) {
  const right = dir < 0, col = right ? INK : "#fff", shape = '<path d="M14 50H58"/><polygon points="56,26 88,50 56,74"/>';
  const halo = right ? "" : `<g stroke="${INK}" stroke-width="20" fill="${INK}" stroke-linejoin="round" stroke-linecap="round">${shape}</g>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><g${right ? "" : ' transform="matrix(-1 0 0 1 100 0)"'}>${halo}<g stroke="${col}" stroke-width="12" fill="${col}" stroke-linejoin="round" stroke-linecap="round">${shape}</g></g></svg>`;
}
const faceHTML = (g) => `${giftSvg(g)}<span class="nm">${gname(g)}</span>`;
const mini = (g) => `<i class="mini" title="${gname(g)}">${giftSvg(g)}</i>`;

// ---------- geometry ----------
// Seats sit at equal angles around the table, you at the bottom, seat order running clockwise. Each seat's gifts are
// landscape cards in a column turned to face that player (rotation r): slot 0, nearest the player, is the next gift
// they pass; newer gifts stack above it toward the middle; the top slot stays free for a gift arriving or being
// shown, so no card lands on another. Name tags stay level and sit just behind slot 0 on an ellipse inside the table.
// Cards shrink until no rotated card, tag or the shop touches another seat's (separating-axis test on rotated boxes).
// Tags shrink with the cards; the chosen width is applied to every tag as its max-width.
const TAG_H = 30, PAD = 8, BADGE = 10, RATIO = 1.4;
function corners(b) {
  const c = Math.cos(b.r), s = Math.sin(b.r), w = b.w / 2, h = b.h / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [b.x + x * c - y * s, b.y + x * s + y * c]);
}
function boxesHit(a, b, m = 6) {
  const A = corners({ ...a, w: a.w + m, h: a.h + m }), B = corners(b);
  for (const P of [A, B]) for (let i = 0; i < 2; i++) {
    const ax = P[i + 1][0] - P[i][0], ay = P[i + 1][1] - P[i][1], proj = (Q) => Q.map(([x, y]) => x * ax + y * ay);
    const pa = proj(A), pb = proj(B);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
// A seat near the top or bottom keeps its tag behind its column; a seat at the side, where width is scarce, puts it
// under the column instead.
function seatAt(cx, cy, Rx, Ry, ang, cw, ch, gap, tw, slots) {
  const c = Math.cos(ang), s = Math.sin(ang), ux = -c, uy = -s, step = ch + gap, x = cx + Rx * c, y = cy + Ry * s;
  const r = Math.round(((ang - Math.PI / 2) * 180 / Math.PI + 540) % 360 - 180), rad = r * Math.PI / 180;
  const cards = Array.from({ length: slots }, (_, k) => ({ x: x + ux * k * step, y: y + uy * k * step, w: cw, h: ch, r: rad }));
  const half = Math.abs(Math.sin(rad)) * cw / 2 + Math.abs(Math.cos(rad)) * ch / 2;
  const low = Math.max(...cards.map((b) => b.y + half)), high = Math.min(...cards.map((b) => b.y - half));
  const back = ch / 2 + 5 + Math.abs(ux) * tw / 2 + Math.abs(uy) * TAG_H / 2, side = Math.abs(ux) > 0.75, mid = x + ux * (slots - 1) * step / 2;
  const tag = side ? { x: mid, y: low + 5 + TAG_H / 2 } : { x: x - ux * back, y: y - uy * back };
  return { x, y, ux, uy, r, tag, side, mid, high, boxes: [{ ...tag, w: tw, h: TAG_H, r: 0 }, ...cards] };
}
function layout(W, H, n, slots, tagMax = matchMedia("(max-width:900px)").matches ? 124 : 176) {
  const cx = W / 2, cy = H / 2, onTable = (b) => corners(b).every(([x, y]) => x >= PAD && y >= PAD && x <= W - PAD && y <= H - PAD);
  for (let cw = clamp(Math.min(W * 0.17, H * 0.16), 40, 116); ; cw *= 0.96) {
    const ch = cw / RATIO, gap = Math.round(ch * 0.14), tw = Math.round(clamp(ch * 2.6, 84, tagMax));
    const ring = (k) => Array.from({ length: n }, (_, i) => seatAt(cx, cy, k * (cx - PAD - ch / 2), k * (cy - PAD - ch / 2), Math.PI / 2 + i * 2 * Math.PI / n, cw, ch, gap, tw, slots));
    let k = 1, seats = ring(k);
    while (k > 0.3 && !seats.every((s) => s.boxes.every(onTable))) seats = ring((k -= 0.02));
    const groups = [...seats.map((s) => s.boxes), [{ x: cx + 2, y: cy + 2, w: cw + 8, h: ch + 2 * BADGE + 4, r: 0 }]];
    const ownTagClear = seats.every((s) => s.boxes.slice(1).every((b) => !boxesHit(s.boxes[0], b, 4)));
    const clear = k > 0.3 && ownTagClear && groups.every((A, i) => groups.every((B, j) => j <= i || A.every((a) => B.every((b) => !boxesHit(a, b)))));
    if (clear || cw < 34) return { cw, ch, gap, tw, cx, cy, seats };
  }
}
function geo(st) {
  const tbl = $("#tbl"), W = tbl.clientWidth, H = tbl.clientHeight, n = st.players.length, you = Math.max(0, st.you);
  const slots = (st.columns ? 2 : 1) + 1, L = layout(W, H, n, slots), { cw, ch, cx, cy } = L, step = ch + L.gap;
  const seats = st.players.map((_, i) => L.seats[(i - you + n) % n]);
  const slot = (i, k) => ({ x: seats[i].x + seats[i].ux * k * step, y: seats[i].y + seats[i].uy * k * step, r: seats[i].r, s: 1, z: 3 + k });
  return {
    W, H, n, cw, ch, cx, cy, tw: L.tw, seat: seats, slot,
    offer: (i, len) => ({ ...slot(i, len), z: 15 }),
    hand: (i) => ({ ...slot(i, slots - 1), z: 20 }),
    // A speech bubble of size w×h near its speaker: the first of a few spots that covers no card, tag or the shop.
    // A crowded table may have none; then there is no bubble, and the action bar carries the words instead.
    bubble: (i, w, h) => {
      const s = seats[i], d = (slots - 1) * step + ch / 2 + Math.abs(s.ux) * w / 2 + Math.abs(s.uy) * h / 2 + 8;
      const spots = [{ x: s.x + s.ux * d, y: s.y + s.uy * d }, { x: s.mid, y: s.high - h / 2 - 6 }, { x: s.tag.x, y: s.tag.y + TAG_H / 2 + h / 2 + 4 }, { x: s.tag.x, y: s.tag.y - TAG_H / 2 - h / 2 - 4 },
        { x: cx, y: cy - ch / 2 - BADGE - h / 2 - 8 }, { x: cx, y: cy + ch / 2 + h / 2 + 8 }]
        .map((p) => ({ x: clamp(p.x, w / 2 + 6, W - w / 2 - 6), y: clamp(p.y, h / 2 + 6, H - h / 2 - 6) }));
      const blockers = [...L.seats.flatMap((o) => o.boxes), { x: cx + 2, y: cy + 2, w: cw + 8, h: ch + 2 * BADGE + 4, r: 0 }];
      const cost = (p) => blockers.filter((b) => boxesHit({ ...p, w, h, r: 0 }, b, 0)).length;
      return spots.find((p) => cost(p) === 0) ?? null;
    },
    tag: (i) => seats[i].tag,
    shop: { x: cx, y: cy, r: 0, s: 1, z: 2 },
  };
}
const tf = (p) => `translate(-50%,-50%) rotate(${p.r || 0}deg) scale(${p.s ?? 1})`;
function place(el, p) {
  el.style.left = p.x + "px"; el.style.top = p.y + "px"; el.style.transform = tf(p);
  if (p.z != null) el.style.zIndex = p.z;
  el._p = { x: p.x, y: p.y, r: p.r || 0, s: p.s ?? 1 };
}
function mkCard(G, c, holder, p, cls = "") {
  const el = document.createElement("div");
  el.className = "card " + cls;
  el.style.width = G.cw + "px"; el.style.height = G.ch + "px"; el.style.setProperty("--cw", G.ch + "px");
  el.innerHTML = `<div class="in${c.up ? "" : " down"}"><div class="f">${c.up && c.g != null ? faceHTML(c.g) : ""}</div><div class="b">${holder == null ? "" : arrowSvg(c.dir)}</div></div>`;
  place(el, p);
  return el;
}

// ---------- motion ----------
const settle = (anim, ms) => Promise.race([anim.finished.catch(() => {}), sleep(ms + 250)]);
// Rotation always takes the short way round, so a passed gift turns by one seat's angle toward its new holder.
async function tween(el, to, ms, easing = EASE) {
  const from = el._p, end = { ...from, ...to };
  end.r = from.r + ((((end.r - from.r) % 360) + 540) % 360 - 180);
  place(el, end);
  if (reduce) return;
  await settle(el.animate([{ left: from.x + "px", top: from.y + "px", transform: tf(from) }, { left: end.x + "px", top: end.y + "px", transform: tf(end) }], { duration: ms, easing }), ms);
}
async function flip(el, up, g) {
  const inner = el.firstChild;
  if (up) inner.querySelector(".f").innerHTML = faceHTML(g);
  inner.classList.toggle("down", !up);
  sfx.flip();
  if (reduce) return;
  await settle(inner.animate([{ transform: `rotateY(${up ? 180 : 0}deg)` }, { transform: `rotateY(${up ? 0 : 180}deg)` }], { duration: 480, easing: "ease-in-out" }), 480);
}
async function shake(el) {
  if (reduce) return;
  const p = el._p, k = (r, dx) => ({ transform: `translate(calc(-50% + ${dx}px),-50%) rotate(${p.r + r}deg) scale(${p.s})` });
  await settle(el.animate([k(0, 0), k(0, -8), k(0, 8), k(0, -5), k(0, 4), k(0, 0)], { duration: 460 }), 460);
}
function say(G, i, len, text, kind, ttl = 0) {
  const box = $("#bubbles");
  box.querySelector(`.bubble.${kind}`)?.remove();
  const b = document.createElement("div");
  b.className = `bubble ${kind}`; b.dataset.key = `${i}:${text}`; b.textContent = text;
  box.append(b);
  const w = b.offsetWidth, h = b.offsetHeight, p = G.bubble(i, w, h);
  if (!p) { b.style.visibility = "hidden"; return; }
  b.style.left = p.x + "px"; b.style.top = p.y + "px";
  if (ttl) setTimeout(() => { b.classList.add("out"); setTimeout(() => b.remove(), 220); }, ttl);
}
const hush = (kind) => $("#bubbles").querySelector(`.bubble.${kind}`)?.remove();
function banner(html) { const b = $("#banner"); b.innerHTML = html; b.hidden = !html; if (html) { b.classList.remove("in"); void b.offsetWidth; b.classList.add("in"); } }
const giftEl = (i, k) => $(`#cards .gift[data-seat="${i}"][data-slot="${k}"]`);
const lift = (el) => { el.style.zIndex = 50; el.classList.add("fly"); };

// Each plays one event over the previous view `prev`, which is what the table still shows.
const PLAY = {
  async draw(e, prev) {
    const G = geo(prev), el = $("#shopTop");
    if (!el) return;
    if (e.next != null) $("#cards").insertBefore(mkCard(G, { up: true, g: e.next }, null, G.shop, "shop"), el);
    $("#shopCount").textContent = shopLabel(e.left);
    lift(el); sfx.draw();
    el.querySelector(".b").innerHTML = arrowSvg(e.dir);
    await tween(el, { s: 1.3, y: G.cy - G.ch * 0.18 }, 240, "ease-out");
    const player = prev.players[e.who];
    const destination = player.pile.length ? G.slot(e.who, player.gifts.length) : G.hand(e.who, (e.who + e.dir + G.n) % G.n);
    await tween(el, destination, 560);
  },
  async give(e, prev) {
    const G = geo(prev), el = e.src === "shop" ? $("#hand") : giftEl(e.from, 0), len = prev.players[e.from].gifts.length;
    if (!el) return;
    lift(el);
    el.querySelector(".b").innerHTML = arrowSvg(e.dir);
    $(`#seats .tag[data-seat="${e.to}"]`)?.classList.add("target");
    $("#drop")?.remove();
    if ("g" in e) await flip(el, false);
    say(G, e.from, e.src === "gift" ? len - 1 : len, claimLine(e.claim), "claim");
    sfx.pass();
    const moves = [tween(el, G.offer(e.to, prev.players[e.to].gifts.length), 680)];
    if (e.src === "gift") for (let k = 1; k < len; k++) { const g = giftEl(e.from, k); if (g) moves.push(tween(g, G.slot(e.from, k - 1), 420)); }
    await Promise.all(moves);
  },
  async accept(e, prev) {
    const G = geo(prev), el = $("#offer"), len = prev.players[e.who].gifts.length;
    if (!el) return;
    say(G, e.who, len, "Thank you!", "react", 1500);
    sfx.accept();
    await tween(el, G.slot(e.who, len), 440);
    hush("claim");
  },
  async refuse(e, prev) {
    const G = geo(prev), el = $("#offer"), len = prev.players[e.who].gifts.length;
    if (!el) return;
    say(G, e.who, len, refuseLine(e.claim), "react", 2600);
    sfx.refuse();
    await sleep(reduce ? 400 : 750);
    lift(el);
    await tween(el, { s: 1.08, y: el._p.y - 6 }, 200, "ease-out");
    await flip(el, true, e.g);
    await shake(el);
    hush("claim");
    const right = e.g === e.claim;
    banner(`${right ? `It really is ${an(gname(e.g))}!` : `It's ${an(gname(e.g))}!`} <b>${who(e.loser, prev)}</b> ${e.loser === prev.you ? "take" : "takes"} the penalty.`);
    await sleep(1500);
    const t = $(`#seats .tag[data-seat="${e.loser}"] .pile`)?.getBoundingClientRect(), o = $("#tbl").getBoundingClientRect();
    sfx.penalty();
    if (t) await tween(el, { x: t.left + t.width / 2 - o.left, y: t.top + t.height / 2 - o.top, s: 0.3, r: 0 }, 620, "cubic-bezier(.5,0,.6,1)");
    banner("");
  },
};
// Each runs once the new view is on screen.
const AFTER = {
  deal() {
    banner(""); hush("claim"); hush("react");
    if (!$("#modalCard").querySelector('[data-act="retake"]')) $("#modal").hidden = true;
    if (reduce) return;
    const G = geo(S);
    sfx.draw();
    document.querySelectorAll("#cards .gift").forEach((el, k) => {
      el.animate([{ left: G.cx + "px", top: G.cy + "px", transform: tf({ r: -20, s: 0.8 }), opacity: 0.2 }, { left: el.style.left, top: el.style.top, transform: el.style.transform, opacity: 1 }], { duration: 520, delay: 90 * k, fill: "backwards", easing: EASE });
    });
  },
  refuse(e) {
    const tag = $(`#seats .tag[data-seat="${e.loser}"]`);
    if (!tag) return;
    [...tag.querySelectorAll(".pile .mini:not(.empty)")].at(-1)?.classList.add("pop");
    const plus = document.createElement("span");
    plus.className = "plus"; plus.textContent = "+1";
    tag.append(plus);
    setTimeout(() => plus.remove(), 1300);
  },
  roundEnd() { setTimeout(() => { if (S?.phase === "roundEnd") { sfx.accept(); scores(); } }, 900); },
  over() { setTimeout(() => { if (S?.phase === "over") { sfx.win(); scores(); } }, 900); },
  lobby() { $("#modal").hidden = true; hush("claim"); banner(""); },
};

async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const next = queue.shift(), prev = S;
    // On arrival, replay the log only from the current game: seats (and so names) may have changed before it.
    const from = prev ? lastSeq : next.events.findLast((e) => e.t === "lobby")?.seq ?? 0, fresh = next.events.filter((e) => e.seq > from);
    lastSeq = Math.max(lastSeq, next.seq);
    if (next.you < 0) { busy = false; return goHome("You were removed from the table."); }
    for (const e of fresh) {
      if (e.t === "refuse") LOG.push(`<b>${who(e.loser, next)}</b> ${e.loser === next.you ? "take" : "takes"} a penalty point (${e.points}/${next.limit}).`);
    }
    const animate = prev && prev.phase === "play" && fresh.length && fresh.length <= 2 && queue.length < 3 && !document.hidden && prev.players.length === next.players.length;
    if (animate) {
      $("#bar").classList.add("wait");
      for (const e of fresh) { try { await PLAY[e.t]?.(e, prev); } catch (err) { console.error(err); } }
    }
    S = next;
    render();
    if (prev) for (const e of fresh) AFTER[e.t]?.(e);
    talk(prev);
  }
  busy = false;
}

// ---------- chat and nudges ----------
function talk(prev) {
  for (const m of S.chat) if (m.id > lastChat) { lastChat = m.id; if (prev && !m.penalty && m.p !== S.you && !$("#side").classList.contains("open") && matchMedia("(max-width: 900px)").matches) toast(`<b>${pname(m.p)}:</b> ${esc(m.text)}`); }
  const chat = $("#chat");
  chat.innerHTML = S.chat.map((m) => m.penalty
    ? `<li><b>${esc(m.penalty.name)}</b> took a penalty point for the ${gname(m.penalty.g)} (${m.penalty.points}/${S.limit}).</li>`
    : `<li class="chat"><b>${pname(m.p)}:</b> ${esc(m.text)}</li>`).join("");
  chat.scrollTop = chat.scrollHeight;
  if (LOG.length > 120) LOG.splice(0, LOG.length - 120);
  const log = $("#log");
  log.innerHTML = LOG.map((l) => `<li>${l}</li>`).join("");
  log.scrollTop = log.scrollHeight;
  const nid = S.nudge?.id ?? 0;
  if (lastNudge != null && nid > lastNudge) {
    nudgeAt = Date.now();
    if (S.nudge.to === S.you) {
      sfx.bell();
      toast(`🔔 <b>${pname(S.nudge.from)}</b> is nudging you${S.nudge.count > 1 ? ` &times;${S.nudge.count}` : ""}. Your move!`);
      document.body.classList.remove("shake"); void document.body.offsetWidth; document.body.classList.add("shake");
    } else { sfx.bellSoft(); renderBar(); setTimeout(renderBar, 1600); }
  }
  lastNudge = nid;
  const mine = S.phase === "play" && mover(S) === S.you;
  if (mine && !wasMyMove && prev) sfx.turn();
  wasMyMove = mine;
}
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700); }
function modal(html, cls = "") { $("#modalCard").className = "modal-card " + cls; $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
const mover = (st) => (st.turn ? (st.turn.t === "offer" ? st.turn.to : st.turn.who) : st.players.findIndex((p) => p.host));

// ---------- render ----------
const shopLabel = (n) => `${n} left`;
function render() {
  $("#game").hidden = false;
  $("#roomTag").textContent = "Room " + S.code;
  const lobby = S.phase === "lobby";
  $("#lobby").hidden = !lobby; $("#stage").hidden = lobby; $("#bar").hidden = lobby;
  $("#hostBtn").hidden = lobby || !S.isHost;
  $("#roundTag").hidden = lobby || S.rounds < 2; $("#roundTag").textContent = `Round ${S.round} of ${S.rounds}`;
  // A name picker left open is stale once the gift is no longer yours to give.
  if ($("#modalCard").classList.contains("picker") && !(S.turn && S.turn.t !== "offer" && S.turn.t !== "draw" && S.turn.who === S.you)) $("#modal").hidden = true;
  if (lobby) return renderLobby();
  renderTable();
  renderBar();
}
function renderLobby() {
  const link = `${location.origin}/?room=${S.code}`, host = S.players.findIndex((p) => p.host), n = S.players.length;
  const opt = (key, title, text) => `<label class="optrow${S.isHost ? "" : " ro"}"><input type="checkbox" data-opt="${key}" ${S.settings[key] ? "checked" : ""} ${S.isHost ? "" : "disabled"}><span><b>${title}</b><small>${text}</small></span></label>`;
  $("#lobby").innerHTML = `
    <h2>Waiting for players</h2>
    <div class="share"><input readonly value="${esc(link)}" aria-label="Invite link" id="shareLink"><button class="btn" data-act="copy">Copy link</button></div>
    <ul class="plist">${S.players.map((p, i) => `<li class="${p.online ? "" : "off"}"><span class="dot"></span><span class="pn">${esc(p.name)}</span>${i === S.you ? '<em>you</em>' : ""}${p.host ? "<em>host</em>" : ""}${p.bot ? `<em>bot · ${p.bot}</em>` : ""}${S.isHost && i !== S.you ? `<button class="ib small" data-act="kick" data-player="${i}" title="Remove ${esc(p.name)}" aria-label="Remove ${esc(p.name)}">×</button>` : ""}</li>`).join("")}</ul>
    ${S.isHost ? `<div class="foot"><span class="hint">Add a bot</span><button class="btn small" data-act="addBot" data-level="normal" ${n >= S.maxPlayers ? "disabled" : ""}>Normal</button><button class="btn small" data-act="addBot" data-level="hard" ${n >= S.maxPlayers ? "disabled" : ""}>Hard</button></div>` : ""}
    <p class="hint">${n} of ${S.maxPlayers} seats taken. ${n < 2 ? "You need at least 2 players." : n === 2 ? "With 2 players each of you holds a column of 2 gifts." : ""}</p>
    <h3>Options</h3>
    ${opt("oneWay", "One direction", "Every arrow points the same way. The rulebook's harder variant.")}
    ${opt("columns", "Two gifts each", n === 2 ? "Always on with 2 players." : "Everyone holds a column of 2 gifts and passes the bottom one. Much harder.")}
    ${opt("rounds", "Play several rounds", `One round per player${n > 1 ? ` (${n} rounds)` : ""}. Lowest total wins.`)}
    <div class="foot">${S.isHost ? `<button class="btn primary" data-act="start" ${n < 2 ? "disabled" : ""}>Start the game</button>` : `<p class="hint">Waiting for ${pname(host)} to start.</p>${nudgeHTML(host)}`}</div>`;
}
function renderTable() {
  const G = geo(S), T = S.turn, cards = $("#cards"), seats = $("#seats");
  cards.innerHTML = ""; seats.innerHTML = "";
  const to = T && T.t !== "draw" ? T.to : -1, act = S.phase === "play" ? mover(S) : -1;
  S.players.forEach((p, i) => {
    const tag = document.createElement("div"), t = G.tag(i);
    tag.className = `tag${i === S.you ? " me" : ""}${i === act ? " turn" : ""}${i === to ? " target" : ""}${p.online ? "" : " off"}`;
    tag.dataset.seat = i;
    tag.innerHTML = `<span class="nm">${esc(p.name)}</span><span class="pile">${p.pile.map(mini).join("")}${'<i class="mini empty"></i>'.repeat(Math.max(0, S.limit - p.pile.length))}</span>${S.rounds > 1 ? `<span class="tot" title="Total penalty points">${p.total + (S.phase === "play" ? p.pile.length : 0)}</span>` : ""}`;
    seats.append(tag);
    tag.style.maxWidth = G.tw + "px";
    const w = tag.offsetWidth;
    tag.style.left = clamp(t.x, w / 2 + 4, G.W - w / 2 - 4) + "px"; tag.style.top = t.y + "px";
    p.gifts.forEach((c, k) => { const el = mkCard(G, c, i, G.slot(i, k), "gift"); el.dataset.seat = i; el.dataset.slot = k; cards.append(el); });
  });
  for (let k = Math.min(3, S.shop.count - 1); k >= 1; k--) cards.append(mkCard(G, { up: true, g: null }, null, { ...G.shop, x: G.cx + k * 1.5, y: G.cy + k * 1.5, z: 1 }, "shop under"));
  if (S.shop.top != null) { const top = mkCard(G, { up: true, g: S.shop.top }, null, G.shop, "shop"); top.id = "shopTop"; if (T?.t === "draw" && T.who === S.you) { top.classList.add("can"); top.dataset.act = "draw"; } cards.append(top); }
  const label = document.createElement("div");
  label.id = "shopCount"; label.textContent = shopLabel(S.shop.count); label.style.left = G.cx + "px"; label.style.top = G.cy - G.ch / 2 + "px";
  cards.append(label);
  if (T?.t === "show") { const el = mkCard(G, { up: true, g: T.g, dir: T.dir }, T.who, G.hand(T.who, T.to), "shown"); el.id = "hand"; cards.append(el); }
  if (T?.t === "offer") { const el = mkCard(G, { up: false, dir: T.dir }, T.to, G.offer(T.to, S.players[T.to].gifts.length), "offered"); el.id = "offer"; cards.append(el); }
  if (T && (T.t === "show" || T.t === "give")) {
    const d = document.createElement("div"), p = G.offer(T.to, S.players[T.to].gifts.length);
    d.id = "drop"; d.style.width = G.cw + "px"; d.style.height = G.ch + "px"; place(d, { ...p, z: 2 });
    cards.append(d);
  }
  if (T?.t === "give") giftEl(T.who, 0)?.classList.add("out");
  // The claim stays on the table for as long as the gift is on offer.
  const key = T?.t === "offer" ? `${T.from}:${claimLine(T.claim)}` : null, cur = $("#bubbles .bubble.claim");
  if (cur && cur.dataset.key !== key) cur.remove();
  if (key && cur?.dataset.key !== key) say(G, T.from, S.players[T.from].gifts.length, claimLine(T.claim), "claim");
}
const BELL = `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GIFTS.find((g) => g.name === "bell").art}</svg>`;
function nudgeHTML(i) {
  if (i < 0 || i === S.you || S.players[i]?.bot) return "";
  const n = S.nudge, mine = n && n.from === S.you && n.to === i && Date.now() - nudgeAt < 1500;
  return `<button class="btn nudgebtn" data-act="nudge" title="Ring a bell on their screen">${BELL}Nudge ${pname(i)}${mine ? `<span class="nudgecount" aria-hidden="true">&times;${n.count}</span>` : ""}</button>`;
}
function renderBar() {
  if (!S || S.phase === "lobby") return;
  const bar = $("#bar"), T = S.turn, me = S.you;
  bar.classList.remove("wait");
  clearTimeout(readyT);
  let cls = "", html;
  if (S.phase !== "play") {
    const host = S.players.findIndex((p) => p.host);
    html = `<p>${S.phase === "over" ? "Game over." : `Round ${S.round} is over.`}</p><div class="acts"><button class="btn" data-act="scores">Show scores</button>${S.isHost ? `<button class="btn primary" data-act="${S.phase === "over" ? "again" : "next"}">${S.phase === "over" ? "Play again" : "Next round"}</button>` : nudgeHTML(host)}</div>`;
  } else if (mover(S) !== me) {
    const doing = T.t === "draw" ? "to draw from the gift shop" : T.t === "show" ? `to give the ${gname(T.g)} to ${T.to === me ? "you" : pname(T.to)}` : T.t === "give" ? `to pass an old gift to ${T.to === me ? "you" : pname(T.to)}` : "to accept or refuse";
    const claim = T.t === "offer" ? `<b>${pname(T.from)}</b> to <b>${pname(T.to)}</b>: “${claimLine(T.claim)}” ` : "";
    html = `<p>${claim}Waiting for <b>${pname(mover(S))}</b> ${doing}.</p><div class="acts">${nudgeHTML(mover(S))}</div>`;
  } else {
    cls = "mine";
    if (T.t === "draw") html = `<p><b>Your turn.</b> Take a new gift from the shop.</p><div class="acts"><button class="btn primary" data-act="draw">Draw a gift</button></div>`;
    else if (T.t === "offer") html = `<p><b>${pname(T.from)}:</b> “${claimLine(T.claim)}”</p><div class="acts"><button class="btn primary" data-act="accept">Thank you!</button><button class="btn warn" data-act="refuse">${refuseLine(T.claim)}</button></div>`;
    else {
      const card = T.t === "show" ? { up: true, g: T.g } : S.players[me].gifts[0], left = T.t === "show" ? T.readyAt + skew + 150 - Date.now() : 0;
      const lead = T.t === "show" ? (left > 0 ? "Everyone is taking a look…" : `Give it to <b>${pname(T.to)}</b>.`) : `Pass your old gift to <b>${pname(T.to)}</b>.`;
      if (left > 0) readyT = setTimeout(renderBar, left);
      html = card.up
        ? `<p>${lead}</p><div class="acts"><button class="btn primary${left > 0 ? " filling" : ""}" data-act="give" data-name="${card.g}" ${left > 0 ? `disabled style="--fill:${left}ms"` : ""}>“${claimLine(card.g)}”</button><button class="btn" data-act="pick" ${left > 0 ? "disabled" : ""}>Call it something else</button></div>`
        : `<p>${lead} <b>What is it?</b></p><div class="acts"><button class="btn primary" data-act="pick">Name the gift</button></div>`;
    }
  }
  bar.className = cls;
  bar.innerHTML = html;
}

// ---------- name picker ----------
const SORTED = GIFTS.map((g, i) => ({ i, name: g.name })).sort((a, b) => a.name.localeCompare(b.name));
function openPicker() {
  const T = S.turn;
  if (!T || mover(S) !== S.you || (T.t !== "show" && T.t !== "give")) return;
  pick = null;
  modal(`<h2>“I have a nice … for you.”</h2><p class="hint">You are giving this to ${pname(T.to)}. Name it. Nobody may peek, so say what you remember, or bluff.</p>
    <input id="pickSearch" type="search" placeholder="Search gifts" autocomplete="off" aria-label="Search gifts">
    <div class="pickgrid" id="pickGrid">${SORTED.map((g) => `<button type="button" class="pk" data-pick="${g.i}">${giftSvg(g.i)}<span>${g.name}</span></button>`).join("")}</div>
    <div class="foot"><button class="btn" data-act="close">Cancel</button><button class="btn primary" id="pickGo" data-act="givePick" disabled>Pick a gift</button></div>`, "picker");
  const input = $("#pickSearch");
  input.oninput = () => {
    const q = input.value.trim().toLowerCase();
    let shown = 0, only = null;
    for (const b of document.querySelectorAll("#pickGrid .pk")) { const hit = gname(+b.dataset.pick).includes(q); b.hidden = !hit; if (hit) { shown++; only = b; } }
    if (shown === 1) choose(+only.dataset.pick);
  };
  input.onkeydown = (e) => { if (e.key === "Enter" && pick != null) $("#pickGo").click(); };
  if (!matchMedia("(pointer: coarse)").matches) input.focus();
}
function choose(g) {
  pick = g;
  for (const b of document.querySelectorAll("#pickGrid .pk")) b.classList.toggle("sel", +b.dataset.pick === g);
  const go = $("#pickGo");
  go.disabled = false; go.textContent = `“${claimLine(g)}”`;
}

// ---------- scores and rules ----------
function scores() {
  if (!S || S.phase === "lobby") return;
  const over = S.phase === "over", live = S.phase === "play", multi = S.rounds > 1;
  const total = (p) => p.total + (live ? p.pile.length : 0);
  const order = S.players.map((p, i) => i).sort((a, b) => total(S.players[a]) - total(S.players[b]));
  const win = S.result?.winners ?? [];
  const title = over ? (win.includes(S.you) ? (win.length > 1 ? "You share the win!" : "You win!") : `${win.map((i) => pname(i)).join(" and ")} ${win.length > 1 ? "win" : "wins"}!`) : live ? "Scores so far" : `Round ${S.round} of ${S.rounds}`;
  const sub = S.result ? (S.result.reason === "shop" ? "The gift shop ran out, so the scores stand as they are." : `${who(S.result.loser)} reached ${S.limit} penalty points.`) : "Fewest penalty points wins.";
  modal(`<h2>${title}</h2><p class="hint">${sub}${over ? " Fewest penalty points wins." : ""}</p>
    <ol class="board">${order.map((i, k) => { const p = S.players[i]; return `<li class="${win.includes(i) ? "win" : ""}" style="--k:${k}"><span class="rk">${win.includes(i) ? "★" : k + 1}</span><span class="pn">${esc(p.name)}${i === S.you ? " <em>you</em>" : ""}</span><span class="pile">${p.pile.map(mini).join("")}</span>${multi ? `<span class="rs">${p.scores.join(" + ") || "–"}</span>` : ""}<b class="pts">${total(p)}</b></li>`; }).join("")}</ol>
    <div class="foot">${S.isHost && !live ? `<button class="btn" data-act="lobby">Back to lobby</button><button class="btn primary" data-act="${over ? "again" : "next"}">${over ? "Play again" : "Next round"}</button>` : `${live ? "" : `<p class="hint">Waiting for the host.</p>`}<button class="btn" data-act="close">Close</button>`}</div>`, "scores");
}
function rules() {
  modal(`<h2>How to play</h2>
    <ol class="rules">
      <li>Everyone starts with a gift face up. The rest is the <b>gift shop</b>.</li>
      <li>To start the round, draw from the shop. Everyone sees it, then it flips face down and goes to the neighbour its arrow points at: “I have a nice … for you.”</li>
      <li>Offered a gift? <b>Accept</b> it (“Thank you!”): it goes face down above your old gift, and you must pass your old gift on, naming it. Or <b>refuse</b> it: “That's not a …!”</li>
      <li>A refused gift is flipped. If the name was right, the refuser keeps it as a penalty point. If it was wrong, the giver does. Whoever took the point draws a gift face up onto the top of their queue. Pass the oldest gift first. The new gift stays face up until you pass it.</li>
      <li>Nobody may peek at a face-down gift, their own included. Forgot what it is? Bluff.</li>
      <li>The game ends when someone has ${S?.limit ?? 3} penalty points. Fewest points wins.</li>
    </ol>
    <p class="hint">A black arrow (→) passes to the holder's right, a white arrow (←) to their left. The seat that will get the gift is always highlighted.</p>
    <div class="foot"><button class="btn primary" data-act="close">Got it</button></div>`);
}

// ---------- input ----------
document.addEventListener("click", (e) => {
  const pk = e.target.closest("[data-pick]");
  if (pk) return choose(+pk.dataset.pick);
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const a = el.dataset.act;
  if (a === "draw" || a === "accept" || a === "refuse") move({ type: a });
  else if (a === "give") move({ type: "give", name: +el.dataset.name });
  else if (a === "givePick") { if (pick == null) return; $("#modal").hidden = true; move({ type: "give", name: pick }); }
  else if (a === "pick") openPicker();
  else if (a === "start" || a === "next" || a === "again" || a === "lobby") { $("#modal").hidden = true; send({ type: a }); }
  else if (a === "addBot") send({ type: "addBot", level: el.dataset.level });
  else if (a === "kick") send({ type: "kick", player: +el.dataset.player });
  else if (a === "nudge") send({ type: "nudge" });
  else if (a === "scores") scores();
  else if (a === "copy") navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`).then(() => toast("Invite link copied."), () => $("#shareLink")?.select());
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
});
document.addEventListener("change", (e) => { const k = e.target.dataset?.opt; if (k) send({ type: "settings", [k]: e.target.checked }); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden && !$("#modalCard").querySelector('[data-act="retake"]')) $("#modal").hidden = true; });
$("#modal").onclick = (e) => { if (e.target.id === "modal" && $("#modalCard").querySelector('[data-act="close"]')) $("#modal").hidden = true; };
$("#roomTag").onclick = () => navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`).then(() => toast("Invite link copied."), () => {});
$("#rulesBtn").onclick = rules;
$("#logBtn").onclick = () => $("#side").classList.toggle("open");
$("#logClose").onclick = () => $("#side").classList.remove("open");
$("#hostBtn").onclick = () => modal(`<h2>Back to the lobby?</h2><p>This ends the current game for everyone.</p><div class="foot"><button class="btn" data-act="close">Keep playing</button><button class="btn warn" data-act="lobby">End the game</button></div>`);
$("#chatForm").onsubmit = (e) => { e.preventDefault(); const t = $("#chatInput").value.trim(); if (t) send({ type: "chat", text: t }); $("#chatInput").value = ""; };
let resizeT = 0;
addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (S && !busy && S.phase !== "lobby") renderTable(); }, 120); });

$("#hero").innerHTML = [4, 12, 8].map((g, k) => `<div class="hc">${k === 1 ? `<div class="b">${arrowSvg(-1)}</div>` : `<div class="f">${giftSvg(g)}</div>`}</div>`).join("");
syncSound();
boot();
