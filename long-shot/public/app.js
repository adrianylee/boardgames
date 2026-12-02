// Long Shot table client.
// Two states: S is the server's latest word, D is what is drawn. New events play one by one from D toward S,
// so every roll, gallop, mark and bet animates on every screen. The 3D racecourse lives in scene.js.
import { SETS, EVENTS, CARDS } from "/horses.js";
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const COLORS = ["#e2453c", "#e9b213", "#3a7be0", "#ee6fab", "#43a84a", "#1fb0bb", "#f0862a", "#8b58cf"];
const SEATS = ["#25507f", "#b4492f", "#4d7a37", "#7a4a9c", "#a36a10", "#1f7f86", "#a8346b", "#5b5145"];
const PLACE = ["1st", "2nd", "3rd"];
const TRIGGER = { roll: "Die", concession: "Concession", helmet: "Helmet", jersey: "Jersey", bet: "Bet", bought: "When bought", scoring: "At scoring", alt: "Alternate action", set: "Jockey set", row: "Row", column: "Column", passive: "Always" };
const trig = (c) => TRIGGER[c.on] + (c.die ? " " + c.die : "");
// A card's ability as a label and a sentence. Most printed texts already open with their trigger ("When bought: ...").
const ability = (c) => { const m = c.text.match(/^([A-Z][a-z ]+): (.+)$/s); return m ? [m[1], m[2][0].toUpperCase() + m[2].slice(1)] : [trig(c), c.text]; };
const abilityHTML = (c, sep = "") => { const [k, v] = ability(c); return `<b>${esc(k)}${sep}</b> ${esc(v)}`; };
const SET_NAME = { random: "Random set", mix: "Random mix", ...Object.fromEntries(SETS.map((x) => [x.id, x.name])) };
const EVENT = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
// The kinds of action a horse number can offer (see ACTION_KEYS in the engine).
const ACTION_KEYS = ["concession", "helmet", "jersey", "bet", "buy", "erase", "jerseyAlt", "unbar", "betBelow", "scoop"];
const anyAction = (o) => !!o && ACTION_KEYS.some((k) => (Array.isArray(o[k]) ? o[k].length : o[k]));

let S = null, D = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true;
let queue = [], playing = false, lastNudge = 0, nudgeAt = 0, overShown = 0, soundOn = localStorage.getItem("ls-sound") !== "off";
let ui = { wild: false, wildN: null, cells: null, sub: null, view: null, fresh: null }, logLines = [], barToast = 0;
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "ls-seat-" + c;

// ---------- scene ----------
// Without WebGL or the three.js CDN the HUD alone still shows the whole race.
const nothing = async () => {};
let scene = { ok: false, stalled: () => document.hidden, setTrack() {}, setMud() {}, setInsets() {}, reset() {}, throwDice: nothing, showDice() {}, moveHorse: nothing, finishHorse: nothing, drawTote() {}, camHome() {}, horseScreen: () => null, focusHorse() {}, overview() {}, cheer() {}, floatAtHorse() {}, celebrate() {} };
const sceneReady = (async () => {
  try {
    await Promise.race([document.fonts.load("700 40px Fredoka"), sleep(1500)]).catch(() => {});
    const m = await import("/scene.js");
    scene = m.createScene($("#c"), $("#floats"), COLORS);
    if (S) { scene.setTrack(S.rules.TRACK, S.rules.NOBET); if (D) { scene.reset(D.horses); scene.setMud(D.mud); if (D.roll) scene.showDice(D.roll.h, D.roll.m); } render(); }
  } catch (e) { console.warn("3D scene unavailable:", e); }
})();

// ---------- connection ----------
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state);
    else if (m.type === "congrats") onCongrats(m);
    else if (m.type === "error") toast(esc(m.message));
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`);
    if (e.code === 4002) { seat = null; localStorage.removeItem(seatKey(room)); return openModal(`<h2>Removed</h2><p>The host removed you from this table.</p><div class="foot"><a class="btn primary" href="/">Back to the start</a></div>`); }
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("ls-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the table" : "Open a table"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => {
  e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  localStorage.setItem("ls-name", name);
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
};

// ---------- sound ----------
let actx = null;
function tone(f, at = 0, dur = 0.2, type = "sine", g = 0.07) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
function noise(at, dur, g = 0.15, f = 2000) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = "bandpass"; fl.frequency.value = f; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); } catch {} }
const sfx = {
  dice: () => { for (let i = 0; i < 7; i++) noise(0.85 + i * 0.13 + Math.random() * 0.05, 0.06, 0.22 - i * 0.02, 2600); },
  gallop: (steps, fast) => { for (let i = 0; i < Math.min(12, Math.abs(steps) * 3 + 1); i++) noise(i * (fast ? 0.1 : 0.14), 0.05, 0.12, 420); },
  mark: () => { noise(0, 0.08, 0.16, 3000); tone(700, 0.02, 0.08, "triangle", 0.04); },
  coin: () => { tone(1320, 0, 0.06, "triangle", 0.06); tone(1760, 0.05, 0.12, "triangle", 0.05); },
  bonus: () => [659, 784, 988].forEach((f, i) => tone(f, i * 0.09, 0.2, "triangle", 0.07)),
  finish: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, i === 4 ? 0.7 : 0.18, "triangle", 0.08)),
  turn: () => { tone(587, 0, 0.18, "triangle"); tone(880, 0.12, 0.28, "triangle"); },
  nudge: () => [0, 0.2].forEach((a) => tone(1046, a, 0.45, "sine", 0.09)),
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, i === 3 ? 0.8 : 0.2, "triangle", 0.08)),
};
const syncSound = () => { $("#soundBtn").classList.toggle("off", !soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); };
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("ls-sound", soundOn ? "on" : "off"); syncSound(); };
syncSound();

// ---------- model helpers ----------
const R = () => S.rules;
const hn = (n) => `<i class="hn" style="--hc:${COLORS[n - 1]}">${n}</i>`;
const horseName = (n) => esc(S.deck[n - 1]?.name ?? "Horse " + n);
const who = (i) => `<b style="color:${SEATS[i % 8]}">${i === S.you ? "You" : esc(S.players[i]?.name ?? "?")}</b>`;
// "You roll" but "Dot rolls".
const vb = (i, verb) => (i === S.you ? verb : verb + (/(s|sh|ch|x)$/.test(verb) ? "es" : "s"));
const plural = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
const bonusLabel = (id) => R().BONUSES.find((b) => b.id === id)?.label ?? id;
// Where a choice comes from: a horse card, the track event, or a concession bonus.
const srcLabel = (src) => { if (!src) return ""; const i = S.cards.indexOf(src); return i >= 0 ? `${hn(i + 1)} ${esc(S.deck[i].name)}` : EVENT[src] ? `Track event: ${esc(EVENT[src].name)}` : `Bonus: ${bonusLabel(src)}`; };
const setLabel = () => (S.race ? SET_NAME[S.race.set] ?? "" : "");
const drawn = () => structuredClone({ horses: S.horses, finish: S.finish, roll: S.roll, turn: S.turn, active: S.active, round: S.round, step: S.step, mud: S.mud,
  players: S.players.map((p) => ({ money: p.money, helmets: p.helmets, jerseys: p.jerseys, bets: p.bets, grid: p.grid, lines: p.lines, bonuses: p.bonuses, wilds: p.wilds, circled: p.circled ?? [], luckyPot: p.luckyPot ?? 0 })) });
const mine = () => (S.phase === "play" && !playing ? S.legal : null);
const viewSeat = () => (ui.view != null && S.players[ui.view] ? ui.view : Math.max(0, S.you));
function log(html) { logLines.unshift(html); logLines.length = Math.min(logLines.length, 30); }

// ---------- state ----------
function onState(next) {
  const prev = S; S = next;
  $("#home").hidden = true; $("#game").hidden = false;
  scene.setTrack(S.rules.TRACK, S.rules.NOBET);
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  const wasFirst = first; first = false;
  ui.wild = false; ui.wildN = null; ui.cells = null; ui.sub = null;
  const started = evs.some((e) => e.t === "start");
  if (wasFirst || !D || S.phase === "lobby" || evs.length > 60 || started || prev.players.length !== S.players.length || prev.games !== S.games) {
    queue = []; D = drawn(); scene.reset(D.horses); scene.setMud(D.mud); if (D.roll) scene.showDice(D.roll.h, D.roll.m); scene.camHome();
    if (started) {
      logLines = []; ui.view = null; closeModal();
      if (!wasFirst) { toast(`Race ${S.games}: ${who(S.active)} ${vb(S.active, "roll")} first`, true); sfx.turn(); if (S.event) revealEvent(); }
      log(`Race ${S.games} is off with the ${esc(setLabel())} horses. ${who(S.active)} ${vb(S.active, "roll")} first.`);
      if (S.event) log(`Track event: <b>${esc(EVENT[S.event].name)}</b>.`);
    }
    if (wasFirst && S.phase === "over") overShown = S.games;
    render();
  } else { queue.push(...evs); render(); pump(); }
  const nid = S.nudge?.id ?? 0;
  if (!wasFirst && nid > lastNudge) {
    nudgeAt = Date.now(); setTimeout(() => S && renderAct(), 1600);
    if (S.nudge.to === S.you) {
      sfx.nudge(); nudgeCard(`<b>${esc(S.players[S.nudge.from]?.name ?? "Someone")}</b> nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}. It's your move!`);
      const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake");
    }
  }
  lastNudge = nid;
}
async function pump() {
  if (playing) return;
  playing = true; render();
  while (queue.length) { const e = queue.shift(); try { await step(e); } catch (err) { console.error(err); } }
  playing = false; D = drawn(); scene.reset(D.horses); scene.setMud(D.mud); scene.camHome(); render();
  if (S.legal) sfx.turn();
  if (S.phase === "over" && overShown !== S.games) { overShown = S.games; sfx.fanfare(); scene.celebrate(); celebrate({ seed: 1, ribbons: true }); setTimeout(() => openModal(resultsHTML()), 900); }
}
// What an event changes in the drawn state. Events that cost or pay money carry the new total.
function apply(e) {
  const p = e.by != null ? D.players[e.by] : null;
  if (p && e.money != null) p.money = e.money;
  switch (e.t) {
    case "roll": D.roll = { h: e.h, m: e.m }; D.step = "act"; D.round = e.round; break;
    case "move": D.horses[e.n - 1].pos = e.to; break;
    case "finish": D.horses[e.n - 1].place = e.place; D.finish.push(e.n); break;
    case "turn": D.turn = e.seat; break;
    case "wild": case "unwild": p.wilds = e.wilds; break;
    case "cell": p.grid[e.cell] = true; break;
    case "uncell": p.grid[e.cell] = false; p.lines = [...e.lines]; break;
    case "unbar": D.horses[e.card - 1].bar[e.n - 1] = false; break;
    case "unbonus": p.bonuses = p.bonuses.filter((id) => id !== e.id); break;
    case "unbet": p.bets[e.n - 1] = 0; break;
    case "circle": p.circled[e.n - 1] = true; break;
    case "sell": D.horses[e.n - 1].owner = null; break;
    case "toll": D.players[e.to].money = e.toMoney; break;
    case "lucky": p.luckyPot = e.pot; break;
    case "mud": D.mud = e.space; break;
    case "ready": D.step = "roll"; break;
    case "line": p.lines.push(e.line); break;
    case "bonus": p.bonuses.push(e.id); break;
    case "helmet": p.helmets[e.n - 1] = true; break;
    case "jersey": p.jerseys[e.n - 1] = true; break;
    case "bar": D.horses[e.card - 1].bar[e.n - 1] = true; break;
    case "bet": p.bets[e.n - 1] = e.total; break;
    case "own": D.horses[e.n - 1].owner = e.by; break;
    case "round": D.round = e.round; D.active = e.active; D.turn = e.active; D.step = "roll"; break;
  }
}
function narrate(e) {
  const by = e.by;
  switch (e.t) {
    case "roll": return `${who(by)} ${vb(by, "roll")} ${hn(e.h)} for <b>${e.m}</b>`;
    case "finish": return `${hn(e.n)} ${horseName(e.n)} finishes <b>${PLACE[e.place - 1]}</b>`;
    case "wild": return `${who(by)} ${vb(by, "mark")} a wild to act on ${hn(e.n)}`;
    case "unwild": return `${who(by)} ${vb(by, "erase")} a wild mark`;
    case "pass": return `${who(by)} ${vb(by, "pass")}`;
    case "cell": return `${who(by)} ${vb(by, "mark")} concession ${hn(e.n)}`;
    case "bonus": return `${who(by)} ${vb(by, "take")} the bonus <b>${bonusLabel(e.id)}</b>`;
    case "helmet": return `${who(by)} ${vb(by, "take")} helmet ${hn(e.n)}`;
    case "jersey": return `${who(by)} ${vb(by, "take")} jersey ${hn(e.n)}`;
    case "bar": return `${who(by)} ${vb(by, "mark")} ${hn(e.n)} on card ${hn(e.card)}'s bar`;
    case "bet": return `${who(by)} ${vb(by, e.free ? "place" : "bet")} ${e.free ? "a free " : ""}$${e.amt}${e.free ? " bet" : ""} on ${hn(e.n)}`;
    case "own": return `${who(by)} ${vb(by, e.cost ? "buy" : "take")} ${hn(e.n)} ${horseName(e.n)}${e.cost ? ` for $${e.cost}` : " for free"}`;
    case "gain": return `${who(by)} ${vb(by, "gain")} <b>$${e.amt}</b>`;
    case "lose": return `${who(by)} ${vb(by, "lose")} <b>$${e.amt}</b>`;
    case "toll": return `${who(by)} ${vb(by, "pay")} ${who(e.to)} a <b>$${e.amt}</b> toll`;
    case "sell": return `${who(by)} ${vb(by, "sell")} ${hn(e.n)} ${horseName(e.n)} back for <b>$${e.amt}</b>`;
    case "uncell": return `${who(by)} ${vb(by, "erase")} a concession ${hn(e.n)}`;
    case "unbar": return `${who(by)} ${vb(by, "erase")} ${hn(e.n)} from card ${hn(e.card)}'s bar`;
    case "unbonus": return `${who(by)} ${vb(by, "erase")} the used bonus <b>${bonusLabel(e.id)}</b>`;
    case "unbet": return `${who(by)} ${vb(by, "take")} the $${e.amt} bet on ${hn(e.n)} back`;
    case "set": return `${who(by)} ${vb(by, "complete")} the jockey set for ${hn(e.n)}`;
    case "circle": return `${who(by)} ${vb(by, "circle")} the ${hn(e.n)} set to score $7`;
    case "fixdie": return `Next round the horse die is set to ${hn(e.h)}`;
    case "mud": return `${who(by)} ${vb(by, "put")} the mud pit on space <b>${e.space}</b>`;
    case "picked": return `${who(by)} ${by === S.you ? "have" : "has"} picked a lucky number`;
    case "lucky": return `Your lucky number came up: <b>$${e.pot}</b> waiting for you at scoring`;
    case "rule": return e.id === "comeback" ? `The Comeback Kid: ${hn(e.n)} is furthest back and moves 1 more` : `${who(by)} ${vb(by, "visit")} the bank`;
    default: return null;
  }
}
async function step(e) {
  const fast = REDUCED || scene.stalled() || queue.length > 30;
  const line = narrate(e);
  if (line && e.t !== "gain" && (fast || e.t !== "roll")) log(line);
  if (fast) {
    apply(e);
    if (e.t === "move" || e.t === "finish") scene.reset(D.horses);
    if (e.t === "roll") scene.showDice(e.h, e.m);
    render();
    return sleep(REDUCED && !scene.stalled() && queue.length <= 30 ? 350 : 10);
  }
  switch (e.t) {
    case "roll": {
      D.step = "rolling"; D.roll = null; D.round = e.round; render();
      sfx.dice();
      await scene.throwDice(e.h, e.m, e.seq);
      apply(e); barToast = 0; log(line); render();
      toast(e.fixed ? `Numbers Game: the horse die was set to ${hn(e.h)}, and it moves <b>${e.m}</b>` : line);
      if (D.horses[e.h - 1].place) { toast(`${hn(e.h)} ${horseName(e.h)} has finished, so only its bar moves`); await sleep(700); }
      break;
    }
    case "move": {
      const h = D.horses[e.n - 1];
      if (e.from === e.to) { toast(`${hn(e.n)} has no room to move`); await sleep(500); break; }
      const bar = e.why === "bar";
      if (bar && !barToast++) { toast(`Card ${hn(D.roll.h)}'s bar moves its marked horses 1`); scene.overview(); await sleep(350); }
      apply(e); render();
      sfx.gallop(e.to - e.from, bar);
      await scene.moveHorse(e.n, e.from, e.to, { follow: !bar, fast: bar });
      if (e.why === "effect") log(`${who(e.by)} ${vb(e.by, "move")} ${hn(e.n)} ${e.to > e.from ? "forward" : "back"} ${Math.abs(e.to - e.from)}`);
      if (e.note === "mud") toast(`${hn(e.n)} is stuck in the mud pit`, true);
      else if (e.note === "narrow") toast(`Narrow track: ${hn(e.n)} squeezes on to ${e.to >= R().TRACK ? "the line" : "space " + e.to}`);
      else if (e.to < R().TRACK && Math.abs(e.to - e.from) < Math.abs(e.d)) toast(e.d > 0 ? `${hn(e.n)} stops short of the line` : `${hn(e.n)} is back at the start`);
      else if (e.from < R().NOBET && e.to >= R().NOBET && !h.place && e.to < R().TRACK) toast(`${hn(e.n)} passes the No Bet line`);
      else if (e.from >= R().NOBET && e.to < R().NOBET) toast(`${hn(e.n)} drops back behind the No Bet line`);
      await sleep(bar ? 60 : 200);
      break;
    }
    case "finish": {
      apply(e); render();
      toast(`${hn(e.n)} ${horseName(e.n)} finishes ${PLACE[e.place - 1]}!`, true); sfx.finish();
      await scene.finishHorse(e.n, e.place);
      scene.floatAtHorse(e.n, `$${R().PURSE[e.place - 1]} purse`, "#b98407");
      if (D.finish.length === 3) toast("Three horses are home. The race ends after this round.", true);
      await sleep(500);
      break;
    }
    case "turn": apply(e); scene.camHome(); render(); await sleep(150); break;
    case "round": apply(e); render(); await sleep(250); break;
    case "ability": {
      const c = S.deck[e.n - 1];
      toast(`${hn(e.n)} <b>${esc(c.name)}</b>: ${esc(c.text)}`); flash(e.n);
      await sleep(550);
      break;
    }
    case "line": apply(e); render(); toast(`${who(e.by)} ${vb(e.by, "complete")} a concession ${e.line[0] === "r" ? "row" : "column"}!`, true); sfx.bonus(); scene.cheer(1.5); await sleep(700); break;
    case "gain": apply(e); render(); bump(e.by); coinTo(e.by, `+$${e.amt}`); sfx.coin(); toast(line); await sleep(550); break;
    case "bet": {
      ui.fresh = { seat: e.by, kind: "bet", n: e.n };
      apply(e); render(); bump(e.by); toast(line); sfx.coin();
      flyChip(chipEl(e.by), cardEl(e.n), `$${e.amt}`); scene.floatAtHorse(e.n, `$${e.amt}${e.free ? " free" : ""}`, SEATS[e.by % 8]);
      await sleep(750);
      break;
    }
    case "own": {
      apply(e); render(); bump(e.by); toast(line, true); sfx.bonus(); flash(e.n);
      if (e.cost) flyChip(chipEl(e.by), cardEl(e.n), `$${e.cost}`);
      scene.focusHorse(e.n, 14); scene.cheer(1);
      await sleep(1100);
      break;
    }
    case "bar": apply(e); render(); toast(line); flash(e.card); sfx.mark(); await sleep(650); break;
    case "over": D = drawn(); render(); break;
    case "mud": apply(e); scene.setMud(e.space); scene.overview(); render(); toast(line, true); sfx.mark(); await sleep(1700); break;
    case "sell": apply(e); render(); bump(e.by); toast(line, true); sfx.coin(); flash(e.n); coinTo(e.by, `+$${e.amt}`); await sleep(900); break;
    case "toll": apply(e); render(); bump(e.to); toast(line); sfx.coin(); flyChip(chipEl(e.by), chipEl(e.to), `$${e.amt}`); await sleep(750); break;
    case "lose": apply(e); render(); bump(e.by); coinTo(e.by, `-$${e.amt}`); toast(line); await sleep(500); break;
    case "lucky": apply(e); render(); coinTo(e.by, "+$1"); sfx.coin(); toast(line); await sleep(600); break;
    default: {
      if (["cell", "helmet", "jersey"].includes(e.t)) ui.fresh = { seat: e.by, kind: e.t, n: e.n, cell: e.cell };
      apply(e); render();
      if (line) { toast(line); bump(e.by); sfx.mark(); await sleep(e.t === "wild" ? 450 : 600); }
    }
  }
  ui.fresh = null;
}

// ---------- drawing ----------
const ICON = {
  helmet: '<svg viewBox="0 0 24 24"><path d="M4 16a8 8 0 0 1 16 0z"/><path d="M2.5 16h13.5l4.5 2.5h-18z"/></svg>',
  jersey: '<svg viewBox="0 0 24 24"><path d="M8 3 3 6l2 4 2-1v11h10V9l2 1 2-4-5-3c-.6 1.6-2.2 2.6-4 2.6S8.6 4.6 8 3z"/></svg>',
  shoe: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3h4v8a3 3 0 0 0 6 0V3h4v8a7 7 0 0 1-14 0z"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/></svg>',
  coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5c0-1 1-1.6 2.5-1.6s2.5.6 2.5 1.6-1 1.4-2.5 1.5-2.5.6-2.5 1.6 1 1.6 2.5 1.6 2.5-.6 2.5-1.6"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>',
};
const outline = (svg) => svg.replace("<svg", '<svg fill="none" stroke="currentColor" stroke-width="2"');
const house = (j, x) => `<svg viewBox="0 0 14 14"><path d="M1 7 7 1.5 13 7v6H1z" fill="${COLORS[j]}" stroke="rgba(0,0,0,.25)" stroke-width=".8"/>${x ? '<path d="M3.6 5.6l6.8 6.4M10.4 5.6l-6.8 6.4" stroke="#2e2a24" stroke-width="2" stroke-linecap="round"/>' : ""}</svg>`;
const posLabel = (h) => (h.place ? PLACE[h.place - 1] : h.pos >= R().NOBET ? `${h.pos} · no bet` : `space ${h.pos}`);

function render() {
  if (!S) return;
  const lobby = S.phase === "lobby";
  document.body.classList.toggle("in-lobby", lobby);
  $("#roomTag").textContent = `Room ${S.code}`;
  for (const id of ["board", "act", "cards"]) $("#" + id).hidden = lobby;
  $("#boardBtn").hidden = lobby;
  $("#lobby").hidden = !lobby;
  renderTop();
  if (lobby) { $("#lobby").innerHTML = lobbyHTML(); scene.setInsets({ l: 0, r: 0, t: 0, b: 0 }); return; }
  renderBoard(); renderAct(); renderCards();
  scene.drawTote({ title: S.phase === "over" ? "RACE OVER" : `RACE ${S.games} · ROUND ${D.round}`, horses: D.horses.map((h, i) => ({ pos: h.pos, place: h.place, odds: R().ODDS[i] })) });
  layout();
}
// Tells the scene which part of the canvas the panels leave open.
function layout() {
  const w = innerWidth, h = innerHeight, top = $(".top").getBoundingClientRect().bottom, cards = $("#cards").getBoundingClientRect().top, act = $("#act").getBoundingClientRect();
  if (w <= 760) scene.setInsets({ l: 0, r: 0, t: top, b: h - act.top });
  else scene.setInsets({ l: $("#board").getBoundingClientRect().right, r: w - act.left, t: top, b: h - cards });
}
addEventListener("resize", () => { if (S && S.phase !== "lobby") layout(); });
function renderTop() {
  const lobby = S.phase === "lobby", wait = S.phase !== "play" ? -1 : D.step === "setup" ? S.waiting : D.step === "roll" || D.step === "rolling" ? D.active : D.turn;
  $("#roundInfo").textContent = lobby ? "Waiting in the paddock" : S.phase === "over" ? `Race ${S.games} is over` : `Race ${S.games} · Round ${D.round}`;
  $("#setTag").hidden = lobby || !S.race; $("#setTag").textContent = setLabel();
  $("#eventTag").hidden = lobby || !S.event; $("#eventTag").textContent = S.event ? EVENT[S.event].name : "";
  $("#players").innerHTML = lobby ? "" : S.players.map((p, i) => `<button type="button" class="pchip ${i === wait ? "active" : ""} ${i === viewSeat() ? "viewing" : ""} ${p.online ? "" : "off"}" data-pchip="${i}" style="--pc:${SEATS[i % 8]}" title="${esc(p.name)}${p.bot ? " (bot)" : p.online ? "" : " (offline)"}: show this board">
    <span class="av">${esc(p.name[0].toUpperCase())}</span><span class="nm">${i === S.you ? "You" : esc(p.name)}</span><span class="m">$${D.players[i]?.money ?? 0}</span></button>`).join("");
}
function gridHTML(p, { pickable = null, target = null, seatIdx = -1 } = {}) {
  const lined = new Set(p.lines.flatMap((id) => R().LINES[id]));
  return R().GRID.map((n, i) => {
    const cls = `cell ${p.grid[i] ? "mk" : ""} ${lined.has(i) ? "line" : ""} ${ui.fresh?.seat === seatIdx && ui.fresh.kind === "cell" && ui.fresh.cell === i ? "fresh" : ""}`;
    if (pickable) return `<button type="button" class="${cls} ${pickable.includes(i) ? "target" : ""}" style="--hc:${COLORS[n - 1]}" data-cell="${i}" ${pickable.includes(i) ? "" : "disabled"}>${n}</button>`;
    return `<span class="${cls} ${target === n && !p.grid[i] ? "target" : ""}" style="--hc:${COLORS[n - 1]}">${n}</span>`;
  }).join("");
}
function renderBoard() {
  const i = viewSeat(), p = D.players[i], sp = S.players[i];
  if (!p) { $("#board").innerHTML = ""; return; }
  const rolled = D.roll?.h, fr = ui.fresh?.seat === i ? ui.fresh : null;
  const rows = D.horses.map((h, k) => {
    const n = k + 1, pair = p.helmets[k] && p.jerseys[k];
    const st = h.place ? `<span class="st p${h.place}">${PLACE[h.place - 1]}</span>` : h.pos >= R().NOBET ? '<span class="st nb" title="Past the No Bet line">NB</span>' : `<span class="st">${h.pos}</span>`;
    return `<div class="brow ${rolled === n && S.phase === "play" ? "hot" : ""}" style="--hc:${COLORS[k]}"><span class="num ${h.owner === i ? "own" : ""}" title="${horseName(n)}${h.owner === i ? " (owned)" : ""}">${n}</span>
      <span class="ic ${p.helmets[k] ? "on" : ""} ${pair ? "pair" : ""} ${p.circled[k] ? "circ" : ""} ${fr?.kind === "helmet" && fr.n === n ? "fresh" : ""}" title="Helmet ${n}">${ICON.helmet}</span>
      <span class="ic ${p.jerseys[k] ? "on" : ""} ${pair ? "pair" : ""} ${p.circled[k] ? "circ" : ""} ${fr?.kind === "jersey" && fr.n === n ? "fresh" : ""}" title="Jersey ${n}">${ICON.jersey}</span>
      <span class="bet ${fr?.kind === "bet" && fr.n === n ? "fresh" : ""}">${p.bets[k] ? `<i>$${p.bets[k]}</i>` : ""}</span><span class="odds">${R().ODDS[k].join("·")}</span>${st}</div>`;
  }).join("");
  const owned = D.horses.flatMap((h, k) => (h.owner === i ? [k + 1] : []));
  const canAway = S.isHost && S.phase === "play" && i !== S.you && !sp.bot && (!sp.online || sp.away);
  $("#board").style.setProperty("--pc", SEATS[i % 8]);
  $("#board").innerHTML = `<div class="bhead"><h3><i></i><span>${i === S.you ? "Your board" : esc(sp.name) + "'s board"}</span></h3><span class="money">$${p.money}</span></div>
    <div class="wilds">${Array.from({ length: R().WILDS }, (_, k) => `<span class="x ${k < p.wilds ? "used" : ""}">${ICON.shoe.replace("<svg", `<svg class="${k < p.wilds ? "used" : ""}"`)}</span>`).join("")}<span>${plural(R().WILDS - p.wilds, "wild")} left</span></div>
    ${S.event === "lucky" && sp.lucky != null ? `<div class="lucky">Lucky number ${hn(sp.lucky)}<span>${S.phase === "over" || i === S.you ? `$${Math.max(p.luckyPot, sp.luckyPot)} banked` : ""}</span></div>` : ""}
    <div class="btable"><span class="th">#</span><span class="th">Hlm</span><span class="th">Jsy</span><span class="th">Bet</span><span class="th">Odds</span><span class="th">Pos</span>${rows}</div>
    <div class="gridwrap"><h3>Concessions <span>${p.lines.length} of 8 lines</span></h3><div class="gridrow"><div class="cgrid">${gridHTML(p, { seatIdx: i })}</div>
      <div class="bons">${R().BONUSES.map((b) => `<span class="bon ${p.bonuses.includes(b.id) ? "got" : ""}">${b.label}</span>`).join("")}</div></div></div>
    <div class="owned"><h3>Stable</h3>${owned.length ? owned.map((n) => `<div class="oh">${hn(n)}<span><b>${horseName(n)}</b> · ${ability(S.deck[n - 1]).map(esc).join(": ")}</span></div>`).join("") : '<span class="none">No horses owned yet.</span>'}</div>
    <div class="bfoot">${canAway ? `<button class="btn sm" data-away="${i}" data-on="${sp.away ? 0 : 1}">${sp.away ? "Stop the bot playing this seat" : "Let a bot play this seat"}</button>` : ""}<button class="btn sm mobile" data-act="hideBoard">Close</button></div>`;
}
const horsePick = (n, sub) => `<button class="btn pick" data-pick="${n}" style="--hc:${COLORS[n - 1]}"><b>${n}</b><small>${sub}</small></button>`;
const MENU = {
  miracle: { ask: "Mark one concession coin, helmet or jersey of your choice.", cell: "A concession coin", helmet: "A helmet", jersey: "A jersey" },
  rain: { ask: "Place a free $1 bet on every even horse, or on every odd horse.", even: "Even: 2 · 4 · 6 · 8", odd: "Odd: 1 · 3 · 5 · 7" },
  convention: { cash: "Take $5 now", circle: "Circle it for $7" },
};
function pendingHTML(it) {
  const me = D.players[S.you], from = it.src && it.k !== "bonus" ? `<small>${srcLabel(it.src)}</small>` : "";
  const skip = it.optional ? `<button class="btn" data-act="skip">No thanks</button>` : "";
  const picks = (sub) => `<div class="picks">${it.options.map((n) => horsePick(n, sub(n))).join("")}</div>`;
  const ask = (text) => `<div class="prompt"><span>${text}</span>${from}</div>`;
  const count = it.done && (it.left > 1 || it.done.length) ? ` (${it.done.length + 1} of ${it.done.length + it.left})` : "";
  switch (it.k) {
    case "bonus": return `<div class="prompt"><span>You completed a line. Pick a bonus.</span><small>Each bonus can be used once.</small></div><div class="bpick">${it.options.map((id) => `<button class="btn" data-pick="${id}">${bonusLabel(id)}</button>`).join("")}</div>`;
    case "move": return `${ask(`${it.optional ? "You may move" : "Move"} ${it.only?.length === 1 ? hn(it.only[0]) : it.notLead ? "a horse that is not in the lead" : "a horse"} ${it.d > 0 ? "forward" : "back"} ${Math.abs(it.d)}${count}.`)}${picks((n) => posLabel(D.horses[n - 1]))}${skip}`;
    case "freebet": return `${ask(`Place a free $${it.amt} bet.`)}${picks((n) => `${R().ODDS[n - 1].join("·")}${me.bets[n - 1] ? ` · $${me.bets[n - 1]}` : ""}`)}${skip}`;
    case "helmet": return `${ask("Take a helmet for any horse.")}${picks((n) => (me.jerseys[n - 1] ? "pairs up" : "helmet"))}${skip}`;
    case "jersey": return `${ask("Take a jersey for any horse.")}${picks((n) => (me.helmets[n - 1] ? "pairs up" : "jersey"))}${skip}`;
    case "mark": return `${ask(`Mark a jersey for any horse. No X goes on its card (${it.left} to mark).`)}${picks((n) => (me.helmets[n - 1] ? "pairs up" : "jersey"))}${skip}`;
    case "bar": return `${ask(`Mark an X on card ${hn(it.card)}'s bar. That horse moves 1 whenever ${hn(it.card)} is rolled.`)}${picks((n) => posLabel(D.horses[n - 1]))}${skip}`;
    case "horse": return `${ask("Take a horse for free.")}${picks((n) => `worth $${R().COSTS[n - 1]}`)}${skip}`;
    case "cell": return `${ask("Mark any concession circle.")}<div class="cgrid">${gridHTML(me, { pickable: it.options })}</div>${skip}`;
    case "menu": return `${ask(it.id === "convention" ? `You completed the ${hn(it.n)} set. Take $5 now, or circle it to score $7 at the end.` : MENU[it.id].ask)}<div class="bpick two">${it.options.map((id) => `<button class="btn" data-pick="${id}">${MENU[it.id][id]}</button>`).join("")}</div>${skip}`;
    case "paybet": return `${ask(`You may bet up to $${it.max} of your money on ${hn(it.n)} ${horseName(it.n)}.`)}<div class="bpick">${it.options.map((a) => `<button class="btn" data-pick="${a}">${ICON.coin}Bet $${a}</button>`).join("")}</div>${skip}`;
    case "buyhalf": return `${ask("You may buy one more horse at half price.")}${picks((n) => `$${R().COSTS[n - 1] / 2}`)}${skip}`;
    case "unbonus": return `${ask("Erase the mark on one used bonus. You can take that bonus again later.")}<div class="bpick">${it.options.map((id) => `<button class="btn" data-pick="${id}">${bonusLabel(id)}</button>`).join("")}</div>${skip}`;
    case "unbet": return `${ask("You may take one bet back as money.")}${picks((n) => `$${me.bets[n - 1]} back`)}${skip}`;
    case "scoop": return `${ask(`Place a $1 bet on another horse${count}.`)}${picks((n) => `${R().ODDS[n - 1].join("·")}${me.bets[n - 1] ? ` · $${me.bets[n - 1]}` : ""}`)}`;
    default: return "";
  }
}
// The name of the horse card that gives the seat an extra option, shown on the button it adds.
const fromCard = (name) => `<small>${esc(name)}</small>`;
function mainHTML(m) {
  const me = D.players[S.you], n = ui.wild ? ui.wildN : m.rolled, o = n ? m.acts[n] : null, h = n ? D.horses[n - 1] : null;
  if (ui.cells) return `<div class="prompt"><span>${ui.cellKind === "erase" ? `Erase which ${hn(n)} circle?` : "Which circle?"}</span></div><div class="cgrid">${gridHTML(me, { pickable: ui.cells })}</div><button class="btn" data-act="back">Back</button>`;
  if (ui.sub) return `<div class="prompt"><span>${ui.sub.title}</span></div><div class="picks">${ui.sub.options.map((k) => `<button class="btn pick" data-sub="${k}" style="--hc:${COLORS[k - 1]}"><b>${k}</b><small>${posLabel(D.horses[k - 1])}</small></button>`).join("")}</div><button class="btn" data-act="back">Back</button>`;
  const dis = (ok) => (ok ? "" : "disabled");
  const why = !o ? "" : !ui.wild && !anyAction(o) ? (m.wild ? "Nothing left for this number: mark a wild to act on another" : "Nothing left for this number") : h.place ? "Finished: no bets, not for sale" : h.pos >= R().NOBET && !me.helmets[n - 1] ? "Past the No Bet line: a helmet lets you bet" : "";
  const price = o ? `$${o.price.cost}${o.price.toll ? ` + $${o.price.toll} toll` : ""}` : "";
  // Extra options a horse card gives its owner, and the alternate actions that ignore the rolled number.
  const extra = [];
  if (o?.erase?.length) extra.push(`<button class="btn" data-do="erase">Erase a ${n} coin${fromCard("Lemonade Stan")}</button>`);
  if (o?.jerseyAlt?.length) extra.push(`<button class="btn" data-do="jerseyAlt">Jersey for a horse you bet on${fromCard("Dirty Laundry")}</button>`);
  if (o?.unbar?.length) extra.push(`<button class="btn" data-do="unbar">Erase a mark on card ${n}${fromCard("Into Thin Air")}</button>`);
  for (const a of o?.betBelow ?? []) extra.push(`<button class="btn" data-do="betBelow" data-amt="${a}">Bet $${a} on ${hn(n - 1)}${fromCard("Bettor Butter")}</button>`);
  if (o?.scoop) extra.push(`<button class="btn" data-do="scoop">$1 on two other horses${fromCard("Triple Scoop")}</button>`);
  if (m.sell != null && !ui.wild) extra.push(`<button class="btn" data-do="sell">Sell ${hn(m.sell)} back for $${R().COSTS[m.sell - 1]}${fromCard("Kick the Tires")}</button>`);
  if (m.bank != null && !ui.wild) extra.push(`<button class="btn" data-do="bank">Bank: gain $${m.bank}${fromCard("Bank Grand Opening")}</button>`);
  let html = `<div class="who">Your action on ${n ? `${hn(n)} ${horseName(n)}` : "…pick a number"}${ui.wild ? "<small>Marking a wild to change the number</small>" : why ? `<small>${why}</small>` : ""}</div>
    <div class="agrid">
      <button class="btn" data-do="concession" ${dis(o?.concession.length)}>${ICON.grid}Concession</button>
      <button class="btn" data-do="helmet" ${dis(o?.helmet)}>${outline(ICON.helmet)}Helmet</button>
      <button class="btn" data-do="jersey" ${dis(o?.jersey)}>${outline(ICON.jersey)}Jersey</button>
      ${[1, 2, 3].map((a) => `<button class="btn" data-do="bet" data-amt="${a}" ${dis(o?.bet.includes(a))}>${ICON.coin}Bet $${a}</button>`).join("")}
      <button class="btn wide" data-do="buy" ${dis(o?.buy)}>${ICON.tag}${h ? (h.owner != null ? `Owned by ${h.owner === S.you ? "you" : esc(S.players[h.owner].name)}` : `Buy ${horseName(n)} · ${price}`) : "Buy"}</button>
    </div>
    ${extra.length ? `<div class="xrow">${extra.join("")}</div>` : ""}
    <div class="wildrow"><button class="btn ${ui.wild ? "on" : ""}" data-act="wild" ${dis(m.wild)}>${ICON.shoe}Wild (${R().WILDS - me.wilds} left)</button>
      ${ui.wild ? [1, 2, 3, 4, 5, 6, 7, 8].map((k) => `<button class="btn wn ${ui.wildN === k ? "sel" : ""}" style="--hc:${COLORS[k - 1]}" data-wn="${k}" ${dis(k !== m.rolled && anyAction(m.acts[k]))}>${k}</button>`).join("") : ""}</div>`;
  if (m.unwild) html += `<button class="btn" data-do="unwild">Stuck on ${hn(m.rolled)}: erase a wild mark instead</button>`;
  if (m.pass) html += `<button class="btn" data-do="pass">Nothing to do: pass</button>`;
  return html;
}
// A track event that opens with a choice: the mud pit's space, or a secret lucky number.
function setupHTML(st) {
  if (st.k === "mud") return `<div class="prompt"><span>Muddy Track: put the mud pit on a track space.</span><small>A horse that would move through it stops there. The No Bet line is before space ${R().NOBET}.</small></div>
    <div class="setpick">${st.options.map((v) => `<button class="btn" data-setup="${v}">${v}</button>`).join("")}</div>`;
  return `<div class="prompt"><span>Lucky Number: pick your number in secret.</span><small>You bank $1 each time it comes up on the horse die. Nobody sees your number until scoring.</small></div>
    <div class="setpick">${st.options.map((v) => `<button class="btn wn" style="--hc:${COLORS[v - 1]}" data-setup="${v}">${v}</button>`).join("")}</div>`;
}
const waitVerb = { bonus: "picking a bonus", move: "moving a horse", freebet: "placing a free bet", helmet: "choosing a helmet", jersey: "choosing a jersey", mark: "marking a jersey", bar: "marking a card", horse: "choosing a horse", cell: "marking a concession",
  menu: "making a choice", paybet: "deciding on a bet", buyhalf: "eyeing a second horse", unbonus: "erasing a bonus mark", unbet: "deciding on a bet", scoop: "placing two bets" };
function renderAct() {
  if (!S || S.phase === "lobby") return;
  const roll = D.roll, L = mine();
  const d8c = `<div class="d8c" style="--hc:${roll ? COLORS[roll.h - 1] : "#bbb"}">${roll ? roll.h : "?"}</div>`, d6c = `<div class="d6c v${roll ? roll.m : 0}">${"<i></i>".repeat(9)}</div>`;
  let title = "Roll the dice", sub = S.phase === "play" ? `${S.players[D.active].name}'s roll` : "";
  if (D.step === "rolling") { title = "Dice are tumbling"; sub = `${S.players[D.active].name} threw`; }
  else if (roll && D.step === "act") { title = horseName(roll.h); sub = `Horse ${roll.h} moves ${roll.m}`; }
  else if (D.step === "setup" && S.event) { title = EVENT[S.event].name; sub = "Before the first roll"; }
  else if (S.nextDie && S.phase === "play") sub += ` · horse die set to ${S.nextDie}`;
  if (S.phase === "over") { title = "Race over"; sub = S.result.finish.map((n, i) => `${PLACE[i]} #${n}`).join(" · "); }
  let html = `<div class="dread ${D.step === "rolling" ? "spin" : ""}">${d8c}${d6c}<div class="rt"><b>${title}</b><span>${esc(sub)}</span></div></div>`;
  if (S.phase === "over") {
    const names = S.result.winners.map((i) => (i === S.you ? "You" : esc(S.players[i].name))).join(" & ");
    html += `<div class="overbox"><h3>${names} ${S.result.winners.length === 1 && S.result.winners[0] !== S.you ? "wins" : "win"}!</h3>
      <button class="btn primary" data-act="results">Final scores</button><button class="btn gold cheer" data-act="cheer">Congratulate</button>
      ${nextRaceHTML()}${S.isHost ? `<button class="btn" data-act="start">Rematch</button>` : '<span class="hint">The host can start a rematch.</span>'}</div>`;
  } else if (L?.roll) html += `<button class="btn primary pulse" data-act="roll">Roll the dice</button>`;
  else if (L?.setup) html += setupHTML(L.setup);
  else if (L?.pending) html += pendingHTML(L.pending);
  else if (L?.main) html += mainHTML(L.main);
  else {
    const w = S.waiting, p = S.players[w], it = S.pending[0], nd = S.nudge, sent = nd && nd.from === S.you && Date.now() - nudgeAt < 1500;
    const todo = S.setup?.todo?.map((k) => esc(S.players[k].name)).join(", ");
    const doing = playing ? "The race is on" : !p ? "" : S.step === "setup" ? (S.setup.k === "mud" ? `${esc(p.name)} is placing the mud pit` : `Waiting for lucky numbers from ${todo}`)
      : S.step === "roll" ? `${esc(p.name)} is about to roll` : `${esc(p.name)} is ${it ? waitVerb[it.k] ?? "choosing" : "choosing an action"}`;
    const canNudge = !playing && p && w !== S.you && !p.bot && !p.away;
    html += `<div class="wait"><span class="dots">${doing}</span>${canNudge ? `<button class="btn sm nudge" data-act="nudge">Nudge${sent && nd.count > 1 ? ` ×${nd.count}` : ""}</button>` : ""}
      ${canNudge && S.isHost && !p.online ? `<button class="btn sm" data-away="${w}" data-on="1">Let a bot play for ${esc(p.name)}</button>` : ""}</div>`;
  }
  html += `<ol class="log">${logLines.slice(0, 6).map((l) => `<li>${l}</li>`).join("")}</ol>`;
  $("#act").innerHTML = html;
}
function cardHTML(n, full = false) {
  const h = D.horses[n - 1], c = S.deck[n - 1], owner = h.owner != null ? S.players[h.owner] : null;
  return `<${full ? "div" : 'button type="button"'} class="hcard ${D.roll?.h === n && D.step === "act" && S.phase === "play" ? "rolled" : ""}" data-n="${n}" style="--hc:${COLORS[n - 1]}" title="${esc(c.name)}. ${ability(c).map(esc).join(": ")}">
    <div class="hc-top"><span class="disc">${n}</span><span class="nm">${esc(c.name)}</span></div>
    ${h.place ? `<span class="ribbon p${h.place}">${PLACE[h.place - 1]}</span>` : ""}
    <div class="hc-body">
      <div class="hc-meta"><span>$${R().COSTS[n - 1]}</span><span class="own" style="--oc:${owner ? SEATS[h.owner % 8] : ""}">${owner ? (h.owner === S.you ? "Yours" : esc(owner.name)) : "For sale"}</span></div>
      <div class="hc-ab">${abilityHTML(c)}</div>
      <div class="hc-bar" title="Movement bar: these horses move 1 when ${n} is rolled">${h.bar.map((x, j) => house(j, x)).join("")}</div>
      <div class="hc-prog"><i style="width:${(Math.min(h.pos, R().TRACK) / R().TRACK) * 100}%"></i><b style="left:${((R().NOBET - 0.5) / R().TRACK) * 100}%"></b></div>
      <div class="hc-foot"><span>Odds ${R().ODDS[n - 1].join("·")}</span><span>${h.place ? "home" : `${h.pos}/${R().TRACK}`}</span></div>
    </div></${full ? "div" : "button"}>`;
}
function renderCards() {
  const el = $("#cards"), left = el.scrollLeft;
  el.innerHTML = D.horses.map((_, i) => cardHTML(i + 1)).join("");
  el.scrollLeft = left;
}
const chips = (attr, ids, label, picked, host) => `<div class="chips">${ids.map((id) => `<button type="button" class="chip ${picked === id ? "on" : ""}" data-${attr}="${id}" ${host ? "" : "disabled"}>${esc(label(id))}</button>`).join("")}</div>`;
function lobbyHTML() {
  const host = S.isHost, k = S.players.length, set = S.options.set, event = S.options.event;
  const setNote = set === "random" ? "One of the nine sets, drawn when the race starts." : set === "mix" ? "One card for each horse number, drawn from all nine sets."
    : `<details class="setlist" ${ui.setOpen ? "open" : ""}><summary>The eight ${esc(SET_NAME[set])} horses</summary><div class="abl">${CARDS.filter((c) => c.set === set).map((c) => `<span>${hn(c.n)} <b>${esc(c.name)}</b></span><span>${abilityHTML(c, ":")}</span>`).join("")}</div></details>`;
  const eventNote = event === "off" ? "No track event this race." : event === "random" ? "One of the six events, revealed when the race starts." : esc(EVENT[event].text);
  return `<h2>Room ${S.code}<small>${plural(k, "player")} of 8</small></h2>
    <ol>${S.players.map((p, i) => `<li class="${p.online ? "" : "off"}" style="--pc:${SEATS[i % 8]}"><span class="av">${esc(p.name[0].toUpperCase())}</span><b>${esc(p.name)}${i === S.you ? " (you)" : ""}</b>
      <span class="role">${p.host ? "host" : p.bot ? "bot" : p.online ? "" : "offline"}</span>${host && i !== S.you ? `<button class="btn sm" data-kick="${i}">Remove</button>` : ""}</li>`).join("")}</ol>
    <div class="opt"><h3>Horses <span>${host ? "pick a set for this race" : "the host picks"}</span></h3>${chips("set", ["random", "mix", ...SETS.map((x) => x.id)], (id) => SET_NAME[id], set, host)}<div class="hint">${setNote}</div></div>
    <div class="opt"><h3>Track event <span>from the expansion</span></h3>${chips("event", ["off", "random", ...EVENTS.map((e) => e.id)], (id) => (id === "off" ? "Off" : id === "random" ? "Random" : EVENT[id].name), event, host)}<div class="hint">${eventNote}</div></div>
    <label class="check"><input type="checkbox" id="quickBots" ${S.options.quickBots ? "checked" : ""} ${host ? "" : "disabled"}> Bots play without pausing</label>
    <p class="hint">${k < 2 ? "Add a bot or share the link to get a second player. " : ""}${host ? "" : "Waiting for the host to start."}</p>
    <div class="row"><button class="btn" data-act="copy">Copy invite link</button>${host ? `<button class="btn" data-act="addBot" ${k >= 8 ? "disabled" : ""}>Add a bot</button>` : ""}<span class="spacer"></span></div>
    ${host ? `<button class="btn primary ${k >= 2 ? "pulse" : ""}" data-act="start" ${k < 2 ? "disabled" : ""}>Start the race</button>` : ""}`;
}
// The track event as a card: shown to everyone when the race starts, and again from the tag in the top bar.
const eventCardHTML = (e) => `<div class="evcard"><small>Track event</small><h2>${esc(e.name)}</h2><p>${esc(e.text)}</p></div>`;
let revealT = 0;
function revealEvent() {
  const el = $("#reveal");
  if (scene.stalled()) return;
  el.innerHTML = eventCardHTML(EVENT[S.event]) + `<span class="tap">Tap to carry on</span>`;
  el.hidden = false; sfx.bonus();
  clearTimeout(revealT); revealT = setTimeout(() => { el.hidden = true; }, 5200);
}
// Between races the host picks the next race's horses and track event, and everyone sees the choice.
const EVENT_LABEL = (id) => (id === "off" ? "No track event" : id === "random" ? "Random event" : EVENT[id].name);
function nextRaceHTML() {
  const o = S.options, pick = (key, ids, label) => `<select data-opt="${key}" aria-label="${key === "set" ? "Horses for the next race" : "Track event for the next race"}">${ids.map((id) => `<option value="${id}" ${o[key] === id ? "selected" : ""}>${esc(label(id))}</option>`).join("")}</select>`;
  if (!S.isHost) return `<span class="hint">Next race: ${esc(SET_NAME[o.set])} horses · ${esc(EVENT_LABEL(o.event))}</span>`;
  return `<div class="nextrace"><span>Next race</span>${pick("set", ["random", "mix", ...SETS.map((x) => x.id)], (id) => SET_NAME[id])}${pick("event", ["off", "random", ...EVENTS.map((e) => e.id)], EVENT_LABEL)}</div>`;
}
function resultsHTML() {
  const r = S.result; if (!r) return "";
  const rows = [...r.rows].sort((a, b) => b.total - a.total), bonus = rows.some((x) => x.bonus || x.notes?.length);
  const noteText = (x) => x.notes.map((nt) => `${nt.name === "Lucky Number" ? `Lucky Number ${nt.n}` : nt.name}${nt.text ? `: ${nt.text}` : ` ${nt.amt < 0 ? "-" : "+"}$${Math.abs(nt.amt)}`}`).join(" · ");
  const noted = rows.filter((x) => x.notes?.length), conv = S.race?.event === "convention";
  const names = r.winners.map((i) => (i === S.you ? "You" : esc(S.players[i].name))).join(" & ");
  return `<h2>${names} ${r.winners.length === 1 && r.winners[0] !== S.you ? "wins" : "win"} race ${S.games}!</h2>
    <div class="podium">${r.finish.map((n, i) => `<span class="ribbon p${i + 1}">${PLACE[i]} ${hn(n)} ${horseName(n)}</span>`).join("")}</div>
    <div class="rwrap"><table class="rtab"><tr><th></th><th>Purses</th><th>Bets</th><th>Jockey sets</th><th>Money</th>${bonus ? "<th>Cards &amp; event</th>" : ""}<th>Total</th></tr>
    ${rows.map((x) => `<tr class="${r.winners.includes(x.seat) ? "win" : ""}"><td>${who(x.seat)}</td><td>$${x.purse}</td><td title="${x.lines.map((l) => `#${l.n}: $${l.bet} ×${l.mult}`).join(", ")}">$${x.bets}</td><td>$${x.sets}</td><td>$${x.money}</td>${bonus ? `<td title="${esc(noteText(x))}">${x.bonus < 0 ? "-" : ""}$${Math.abs(x.bonus)}</td>` : ""}<td>$${x.total}</td></tr>`).join("")}</table></div>
    ${noted.length ? `<ul class="notes">${noted.map((x) => `<li>${who(x.seat)}: ${esc(noteText(x))}</li>`).join("")}</ul>` : ""}
    <p class="hint">${esc(setLabel())} horses${S.race?.event ? `, ${esc(EVENT[S.race.event].name)}` : ""}. Bets pay the odds for 1st, 2nd or 3rd. A horse past the No Bet line that did not finish pays the bet back. ${conv ? "A circled helmet and jersey pair is worth $7, and the others were paid $5 when they were completed." : "Each helmet and jersey pair is worth $5."}</p>
    <div class="foot"><button class="btn gold cheer" data-act="cheer">Congratulate</button>${S.isHost ? `<button class="btn primary" data-act="start">Rematch</button>` : ""}<button class="btn" data-act="close">Close</button></div>`;
}
function rulesHTML() {
  const deck = S?.deck?.length ? `<h3>Horses in this race: ${esc(setLabel())}</h3><div class="abl">${S.deck.map((c, i) => `<span>${hn(i + 1)} <b>${esc(c.name)}</b></span><span>${abilityHTML(c, ":")}</span>`).join("")}</div>` : "";
  const event = S?.event && S.phase !== "lobby" ? `<h3>Track event in this race</h3>${eventCardHTML(EVENT[S.event])}` : "";
  return `<h2>How to play</h2>
  <p>Have the most money when the race ends. The race ends at the close of the round in which the third horse crosses the line.</p>
  <h3>Each round</h3><ul><li>The active player rolls both dice. The horse on the 8-sided die moves 1, 2 or 3 spaces.</li>
  <li>Then every horse marked with an X on that horse's card moves 1 space, lowest number first.</li>
  <li>Starting with the roller, every player takes one action for the rolled horse number. Then the dice pass to the left.</li></ul>
  <h3>Actions</h3><ul><li><b>Concession.</b> Mark one circle of that number on your grid. A completed row or column gives you one bonus of your choice, each usable once.</li>
  <li><b>Helmet.</b> Mark it. A helmet lets you bet on that horse past the No Bet line.</li>
  <li><b>Jersey.</b> Mark it, then mark an X for any horse on that horse's card, so it moves along whenever that number is rolled.</li>
  <li><b>Bet.</b> Put $1 to $3 on the horse. Not past the No Bet line without its helmet, and never on a horse that has finished.</li>
  <li><b>Buy.</b> Pay the cost to own the horse and use its ability. Not once it has finished.</li></ul>
  <h3>Horse cards</h3><ul><li>The host picks one of nine sets of eight horses, a random set, or a random mix with one card for each number.</li>
  <li>A card's ability works only while someone owns the horse, and only for that owner.</li>
  <li>An ability that says "instead" is a choice: you may take the normal action as usual.</li>
  <li>A free bet still obeys the No Bet line, and money never drops below $0.</li></ul>
  <h3>Track events</h3><ul><li>The host may add one track event from the expansion to a race, or leave it to chance. It is shown when the race starts and stays on the tag in the top bar.</li></ul>
  <h3>Wilds and getting stuck</h3><ul><li>Mark one of your three wilds to act on any other number this turn.</li><li>If the rolled number gives you no action, you may spend the turn erasing one wild mark.</li></ul>
  <h3>The finish</h3><ul><li>Only the dice and the movement bars carry a horse over the line. Bonuses and abilities stop on the last space.</li><li>Three horses finish. After that, the rest stop on the last space.</li><li>No horse moves back behind the start.</li></ul>
  <h3>Scoring</h3><ul><li>Purses for horses you own: $35, $25, $15 for 1st, 2nd, 3rd.</li><li>Bets pay the horse's odds for its place. A horse past the No Bet line that did not finish pays 1×. Other bets are lost.</li><li>$5 for each helmet and jersey pair on the same horse, plus the money you kept and any "at scoring" ability.</li></ul>
  ${event}${deck}
  <p class="legal">Not affiliated with Perplext. This free fan-made version of Long Shot: The Dice Game earns no money, and the game and its ideas belong to their creators. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://www.longshotdicegame.com" target="_blank" rel="noopener noreferrer">longshotdicegame.com</a></p>
  <div class="foot"><button class="btn primary" data-act="close">Got it</button></div>`;
}
$("#rulesBtn").onclick = () => openModal(rulesHTML());
$("#setTag").onclick = () => openModal(rulesHTML());
$("#eventTag").onclick = () => { if (S?.event) openModal(`${eventCardHTML(EVENT[S.event])}<div class="foot"><button class="btn primary" data-act="close">Got it</button></div>`); };
$("#reveal").onclick = () => { $("#reveal").hidden = true; };
$("#roomTag").onclick = () => copyInvite($("#roomTag"));
$("#boardBtn").onclick = () => document.body.classList.toggle("show-board");

// ---------- effects ----------
const chipEl = (i) => document.querySelector(`[data-pchip="${i}"]`);
const cardEl = (n) => document.querySelector(`#cards .hcard[data-n="${n}"]`);
function bump(i) { const el = chipEl(i); if (!el) return; el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
function flash(n) { const el = cardEl(n); if (!el) return; el.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" }); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
function flyChip(fromEl, toEl, label) {
  if (!fromEl || !toEl || document.hidden) return;
  const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
  const el = document.createElement("div"); el.className = "chipfly"; el.textContent = label; document.body.appendChild(el);
  const x0 = a.left + a.width / 2 - 14, y0 = a.top + a.height / 2 - 14, x1 = Math.max(4, Math.min(innerWidth - 32, b.left + b.width / 2 - 14)), y1 = b.top + 16;
  const anim = el.animate([{ transform: `translate(${x0}px,${y0}px) scale(.6)` }, { transform: `translate(${(x0 + x1) / 2}px,${Math.min(y0, y1) - 80}px) scale(1.15)`, offset: 0.5 }, { transform: `translate(${x1}px,${y1}px) scale(.8)`, opacity: 0.9 }], { duration: 750, easing: "cubic-bezier(.4,0,.3,1)" });
  anim.onfinish = anim.oncancel = () => el.remove(); setTimeout(() => el.remove(), 1200);
}
function coinTo(i, label) {
  const el = chipEl(i); if (!el || document.hidden) return;
  const r = el.getBoundingClientRect(), f = document.createElement("div"); f.className = "chipfly"; f.textContent = label; document.body.appendChild(f);
  const x = r.left + r.width / 2 - 14, y = r.bottom;
  const anim = f.animate([{ transform: `translate(${x}px,${y + 46}px) scale(.7)`, opacity: 0 }, { transform: `translate(${x}px,${y + 14}px) scale(1.1)`, opacity: 1, offset: 0.4 }, { transform: `translate(${x}px,${y - 14}px) scale(.7)`, opacity: 0.2 }], { duration: 800, easing: "ease-out" });
  anim.onfinish = anim.oncancel = () => f.remove(); setTimeout(() => f.remove(), 1200);
}
function toast(html, big) {
  if (scene.stalled()) return;
  const el = document.createElement("div"); el.className = "toast" + (big ? " big" : ""); el.innerHTML = html;
  const box = $("#toasts"); box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { el.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-8px)" }], { duration: 400, fill: "forwards" }); setTimeout(() => el.remove(), 420); }, big ? 2600 : 2000);
}
function nudgeCard(html) { const el = document.createElement("div"); el.className = "nudgecard"; el.innerHTML = html; $("#nudges").append(el); setTimeout(() => el.remove(), 4200); }
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
function copyInvite(btn) {
  const url = `${location.origin}/?room=${S.code}`, old = btn.textContent;
  navigator.clipboard?.writeText(url).then(() => { btn.textContent = "Link copied!"; setTimeout(() => (btn.textContent = old), 1400); }, () => toast(esc(url)));
}
function onCongrats(m) {
  const ribbons = m.n % 2 === 0;
  celebrate({ seed: m.n, ribbons, sound: ribbons ? "/confetti-pop-sound-effect.mp3" : "/confetti-pop.mp3" });
  scene.cheer(2.5);
  for (const b of document.querySelectorAll(".cheer")) {
    b.querySelector(".celebrate-count")?.remove();
    const badge = Object.assign(document.createElement("span"), { className: "celebrate-count", textContent: "×" + m.n });
    b.append(badge); setTimeout(() => badge.remove(), 2000);
  }
}
// Confetti and streamers from the Wits & Wagers congratulate button, in the eight silks.
function celebrate({ seed = 0, ribbons = true, sound, colors = COLORS } = {}) {
  if (sound && soundOn) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
  if (REDUCED) return;
  const width = innerWidth, height = innerHeight, layer = document.createElement("div");
  layer.className = "celebrate-layer"; layer.setAttribute("aria-hidden", "true"); document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement("i"), early = i % 4 === 0, dir = i % 8 === 0 ? -1 : 1;
    const origin = early ? width * (dir < 0 ? 0.1 : 0.9) : Math.random() * width, drift = early ? dir * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length]; layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => { const p = f / 20; return { transform: `translate(${origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase)}px,${height * (early ? 0.77 : 1.07) * p}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 }; });
    flake.animate(frames, { duration: early ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: "both" }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement("canvas"), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext("2d");
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = "round"; ink.lineJoin = "round"; layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => { const left = (i + seed) % 2 === 0; return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45), vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] }; });
      const start = performance.now(); let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000; if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
        ink.clearRect(0, 0, width, height); ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026; if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt; r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt; r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - 0.36) r.points.pop();
          ink.strokeStyle = colors[i % colors.length]; ink.lineWidth = r.thickness; ink.beginPath();
          r.points.forEach((pt, j) => { const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13); if (j === 0) ink.moveTo(pt.x, pt.y); else ink.lineTo(pt.x + curl, pt.y + curl * 0.4); });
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
function doAction(kind, amt) {
  const L = mine(); if (!L?.main) return;
  if (["unwild", "pass", "sell", "bank"].includes(kind)) return send({ type: "act", kind });
  const n = ui.wild ? ui.wildN : L.main.rolled; if (!n) return;
  const base = { type: "act", kind, wild: ui.wild, n }, o = L.main.acts[n];
  if (kind === "concession" || kind === "erase") {
    const cells = o[kind];
    if (cells.length > 1) { ui.cells = cells; ui.cellKind = kind; return renderAct(); }
    return send({ ...base, cell: cells[0] });
  }
  if (kind === "jerseyAlt") { ui.sub = { kind: "jersey", key: "target", options: o.jerseyAlt, title: "Dirty Laundry: mark the jersey of which horse you have bet on? Its X goes on that horse's card." }; return renderAct(); }
  if (kind === "unbar") { ui.sub = { kind: "unbar", key: "x", options: o.unbar, title: `Into Thin Air: erase which horse's mark from card ${hn(n)}?` }; return renderAct(); }
  if (kind === "betBelow") return send({ ...base, kind: "bet", amt, below: true });
  send(kind === "bet" ? { ...base, amt } : base);
}
document.addEventListener("click", (e) => {
  const t = e.target;
  const chip = t.closest("[data-pchip]"); if (chip) { ui.view = Number(chip.dataset.pchip); if (innerWidth <= 760) document.body.classList.add("show-board"); renderTop(); renderBoard(); return; }
  const card = t.closest("#cards .hcard"); if (card) { const n = Number(card.dataset.n); scene.focusHorse(n); clearTimeout(cardEl.t); cardEl.t = setTimeout(() => { if (!playing) scene.camHome(); }, 3500); if (innerWidth <= 760 || !scene.ok) openModal(`<div class="onecard">${cardHTML(n, true)}</div><div class="foot"><button class="btn primary" data-act="close">Close</button></div>`); return; }
  const kick = t.closest("[data-kick]"); if (kick) return send({ type: "kick", seat: Number(kick.dataset.kick) });
  const away = t.closest("[data-away]"); if (away) return send({ type: "away", seat: Number(away.dataset.away), on: away.dataset.on === "1" });
  const set = t.closest("[data-set]"); if (set && !set.disabled) return send({ type: "options", set: set.dataset.set });
  const evt = t.closest("[data-event]"); if (evt && !evt.disabled) return send({ type: "options", event: evt.dataset.event });
  const setup = t.closest("[data-setup]"); if (setup && !setup.disabled) { if (mine()?.setup) send({ type: "setup", value: Number(setup.dataset.setup) }); return; }
  const sub = t.closest("[data-sub]"); if (sub && !sub.disabled) { const L = mine(); if (L?.main && ui.sub) send({ type: "act", kind: ui.sub.kind, wild: ui.wild, n: ui.wild ? ui.wildN : L.main.rolled, [ui.sub.key]: Number(sub.dataset.sub) }); return; }
  const cell = t.closest("button[data-cell]"); if (cell && !cell.disabled) { const L = mine(); if (L?.pending) return send({ type: "choose", value: Number(cell.dataset.cell) }); if (L?.main && ui.cells) return send({ type: "act", kind: ui.cellKind ?? "concession", wild: ui.wild, n: ui.wild ? ui.wildN : L.main.rolled, cell: Number(cell.dataset.cell) }); return; }
  const pick = t.closest("[data-pick]"); if (pick && !pick.disabled) { if (mine()?.pending) send({ type: "choose", value: /^\d+$/.test(pick.dataset.pick) ? Number(pick.dataset.pick) : pick.dataset.pick }); return; }
  const wn = t.closest("[data-wn]"); if (wn && !wn.disabled) { ui.wildN = Number(wn.dataset.wn); return renderAct(); }
  const act = t.closest("[data-do]"); if (act && !act.disabled) return doAction(act.dataset.do, Number(act.dataset.amt));
  const b = t.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "close") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "copy") copyInvite(b);
  else if (a === "results") openModal(resultsHTML());
  else if (a === "cheer") send({ type: "congrats" });
  else if (a === "hideBoard") document.body.classList.remove("show-board");
  else if (a === "wild") { ui.wild = !ui.wild; ui.wildN = null; ui.cells = null; ui.sub = null; renderAct(); }
  else if (a === "back") { ui.cells = null; ui.sub = null; renderAct(); }
  else if (a === "skip") { if (mine()?.pending) send({ type: "choose", skip: true }); }
  else if (a === "roll") { if (mine()?.roll) send({ type: "roll" }); }
  else send({ type: a });
});
document.addEventListener("toggle", (e) => { if (e.target.matches?.(".setlist")) ui.setOpen = e.target.open; }, true);
document.addEventListener("change", (e) => { if (e.target.dataset?.opt) send({ type: "options", [e.target.dataset.opt]: e.target.value }); if (e.target.id === "quickBots") send({ type: "options", quickBots: e.target.checked }); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeModal(); document.body.classList.remove("show-board"); }
  if (e.target.closest("input") || !S) return;
  if ((e.key === "r" || e.key === "R" || e.key === " ") && mine()?.roll) { e.preventDefault(); send({ type: "roll" }); }
});
boot();
