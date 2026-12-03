// Bomb Busters — authoritative rules engine (cooperative). Pure functions over plain JSON.
import { MISSIONS, EQUIPMENT, CHARACTERS, CONSTRAINTS, CHALLENGES } from "./missions.js";
export { MISSIONS, EQUIPMENT, CHARACTERS, CONSTRAINTS, CHALLENGES };
export const SEATS = ["#e5484d", "#e8590c", "#2f6df6", "#8b5cf6", "#2f9e6e"];
export const KINDS = ["owl", "fox", "bear", "hare", "cat"];
const fail = (m) => { throw Error(m); };
const NUMS = Array.from({ length: 12 }, (_, k) => k + 1);
const LETTERS = Object.keys(CONSTRAINTS);

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k], kind: KINDS[k], stands: [], charUsed: false, char: null });
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 160) s.events.splice(0, s.events.length - 160); };

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", mission: 1, players: [newPlayer(id, name, 0)], captain: null, turn: 0,
    mistakes: 0, maxMistakes: 0, markers: [], equipment: [], validated: [], labels: [], radar: null, stabilized: false,
    record: {}, result: null, seq: 0, events: [], cfg: null, m: {}, pending: null, queue: [] };
}
export function join(s, name, id) {
  if (!["lobby", "won", "lost"].includes(s.phase)) fail("A mission is in progress. Join between missions.");
  if (s.players.length >= 5) fail("The team is full (5 experts).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken on this team.");
  s.players.push(newPlayer(id, name, s.players.length));
}

export const missionEnded = (s) => s.phase === "won" || s.phase === "lost";

export function returnToLobby(s) {
  s.result = { ...s.result, mission: s.cfg?.n ?? s.mission };
  s.phase = "lobby";
}

// ---------- wire helpers ----------
export const tiles = (p) => p.stands.flat();
export const live = (p) => tiles(p).filter((t) => !t.cut);
export const value = (t) => (t.kind === "blue" ? t.n : t.kind === "yellow" ? "Y" : "R");
const allTiles = (s) => [...s.players.flatMap(tiles), ...(s.m.nano?.wires ?? [])];
const findTile = (s, id) => {
  for (let pi = 0; pi < s.players.length; pi++) for (let si = 0; si < s.players[pi].stands.length; si++) {
    const i = s.players[pi].stands[si].findIndex((t) => t.id === id);
    if (i >= 0) return { pi, si, i, t: s.players[pi].stands[si][i] };
  }
  return null;
};
const isRedish = (s, t) => t.kind === "red" || (s.m.asRed != null && t.kind === "blue" && t.n === s.m.asRed);
const cutCount = (s, v) => allTiles(s).filter((t) => t.cut && value(t) === v).length;
const totalOf = (s, v) => allTiles(s).filter((t) => value(t) === v).length;
const remainingOf = (s, v) => allTiles(s).filter((t) => !t.cut && value(t) === v);
const fullyCut = (s, v) => remainingOf(s, v).length === 0;
export const allCut = (s) => s.players.every((p) => !live(p).length) && !(s.m.nano?.wires?.length);
const known = (p) => live(p).filter((t) => !t.flip); // wires the owner can see
const depth = (v) => (v <= 4 ? 1 : v <= 8 ? 2 : 3);
const left = (s, pi) => (pi + 1) % s.players.length, right = (s, pi) => (pi - 1 + s.players.length) % s.players.length;
function sortStand(st) {
  const L = st.filter((t) => t.pin === "L"), R = st.filter((t) => t.pin === "R"), mid = st.filter((t) => !t.pin).sort((a, b) => a.v - b.v);
  st.splice(0, st.length, ...L, ...mid, ...R);
}

// ---------- setup ----------
function standsFor(n, pi, captain) { if (n === 2) return 2; if (n === 3) return pi === captain ? 2 : 1; return 1; }
const seatOrder = (s, from = s.captain) => s.players.map((_, k) => (from + k) % s.players.length);

export function startMission(s, rng) {
  const base = MISSIONS.find((x) => x.n === s.mission) ?? fail("Unknown mission.");
  const n = s.players.length;
  if (base.unavailable) fail(base.unavailable);
  if (base.min && n < base.min) fail(`This mission needs at least ${base.min} experts.`);
  const c = (s.cfg = { ...base, ...(n === 2 ? base.two ?? {} : {}) });
  if (c.yel === "players") c.yel = [Math.min(n, 4), Math.min(n, 4)];
  s.m = { round: 0, roundTurns: 0, roundPlayed: false, hist: [], fresh: true };
  s.pending = null; s.queue = []; s.labels = []; s.radar = null; s.stabilized = false; s.result = null; s.validated = []; s.markers = [];
  const mk = (kind, n_, v) => ({ id: "t" + Math.floor(rng() * 36 ** 6).toString(36) + (++s.seq), kind, n: n_, v, cut: false, tags: [], pin: null, x: false, flip: false });
  const blue = [];
  for (let v = c.blue[0]; v <= c.blue[1]; v++) for (let k = 0; k < 4; k++) blue.push(mk("blue", v, v));
  shuffle(blue, rng);
  const colored = { red: [], yellow: [] };
  for (const [kind, frac, cfgv] of [["red", 0.5, c.red], ["yellow", 0.1, c.yel]]) {
    const [play, of] = cfgv; if (!of) continue;
    const cands = kind === "yellow" && c.yelValues ? [...c.yelValues] : Array.from({ length: c.blue[1] - c.blue[0] }, (_, k) => c.blue[0] + k + frac);
    const vals = shuffle(cands, rng).slice(0, of).sort((a, b) => a - b);
    for (const v of vals) s.markers.push({ kind, v, sure: play === of });
    for (const v of shuffle([...vals], rng).slice(0, play)) colored[kind].push(mk(kind, null, v));
  }
  for (const p of s.players) { p.stands = []; p.charUsed = false; p.char = null; p.constraint = null; p.cOff = false; p.side = []; p.oxygen = 0; p.numbers = []; p.hand = []; }
  const order = [];
  for (const pi of seatOrder(s)) for (let si = 0; si < standsFor(n, pi, s.captain); si++) order.push([pi, si]);
  for (const [pi] of order) s.players[pi].stands.push([]);
  const standOf = ([pi, si]) => s.players[pi].stands[si];
  // Mission 35: one unsorted blue X wire per stand, dealt first.
  if (c.xFirst) for (const o of order) { const t = blue.pop(); t.x = true; t.pin = "R"; standOf(o).push(t); }
  // Nano the Robot holds some wires face down.
  if (c.nano === "robot") s.m.nano = { pos: 1, dir: 1, wires: [] };
  // Special colored wires dealt one per expert from the captain (missions 13, 41, 48).
  const special = c.dealRed ? colored.red.splice(0) : c.dealYellow || c.tripwires ? colored.yellow.splice(0) : [];
  const pool = shuffle([...blue, ...colored.red, ...colored.yellow], rng);
  if (c.nano === "robot") { const k = n === 2 ? 5 : n === 5 ? 3 : 4; s.m.nano.wires = pool.splice(0, k); }
  const firstStand = (pi) => s.players[pi].stands[0];
  if (special.length) {
    const who = seatOrder(s).filter((pi) => !(c.tripwires && n === 5 && pi === s.captain));
    special.forEach((t, k) => { if (c.tripwires) t.trip = true; firstStand(who[k % who.length]).push(t); });
  }
  const last = new Map();
  for (const t of pool) {
    let best = order[0];
    for (const o of order) if (standOf(o).length < standOf(best).length) best = o;
    standOf(best).push(t); last.set(best, t);
  }
  if (c.xLast) for (const [, t] of last) { t.x = true; t.pin = "R"; }
  for (const p of s.players) for (const st of p.stands) sortStand(st);
  // Flipped-around wires (38, 56, 64): random blue wires, visible to teammates only.
  const flipOne = (pi, side) => { const p = s.players[pi], cands = tiles(p).filter((t) => t.kind === "blue" && !t.pin); const t = cands[Math.floor(rng() * cands.length)]; if (!t) return null; t.flip = true; t.pin = side; return t; };
  const moveTo = (pi, t, side) => { const p = s.players[pi]; for (const st of p.stands) { const i = st.indexOf(t); if (i >= 0) st.splice(i, 1); } (side === "L" ? p.stands[0] : p.stands.at(-1)).push(t); };
  if (c.flip === "captain") { const t = flipOne(s.captain, "R"); if (t) moveTo(s.captain, t, "R"); }
  if (c.flip === "one") for (const pi of seatOrder(s)) { const t = flipOne(pi, "R"); if (t) moveTo(pi, t, "R"); }
  if (c.flip === "two") for (const pi of seatOrder(s)) {
    const a = flipOne(pi, "R"), b = flipOne(pi, "R"); if (!a || !b) continue;
    const [lo, hi] = a.v <= b.v ? [a, b] : [b, a]; lo.pin = "L"; hi.pin = "R"; moveTo(pi, lo, "L"); moveTo(pi, hi, "R");
  }
  for (const p of s.players) for (const st of p.stands) sortStand(st);

  s.mistakes = c.dialStart ?? 0; s.maxMistakes = n + (c.dialBonus ?? 0);
  dealCharacters(s, rng);
  dealEquipment(s, rng);
  setupMission(s, rng);
  ev(s, { t: "mission", mission: c.n, captain: s.captain });
  if (c.constraints === "choose") { s.phase = "pick"; s.queue = seatOrder(s); s.pending = { type: "pickC", by: s.queue[0], options: ["A", "B", "C", "D", "E"] }; return; }
  if (c.palm) { s.phase = "pick"; s.pending = { type: "pickEnd", by: s.captain }; return; }
  goSetup(s, rng);
}

function dealCharacters(s, rng) {
  const c = s.cfg, n = s.players.length;
  const pool = shuffle(["double", "double", "double", "double", ...(c.chars === "new" ? ["triple", "walkie", "radar", "xray"].filter((k) => !(c.noChar ?? []).includes(k)) : [])], rng);
  s.players.forEach((p, i) => { p.char = i === s.captain ? "captain" : pool.pop() ?? "double"; });
  if (c.chars === "none") for (const p of s.players) p.char = null;
  if (c.careless) s.players[s.captain].char = null;
  // Room option: every expert gets a random starting ability from the host's chosen pool.
  const o = s.opts;
  if (o?.randomChar && c.chars !== "none") {
    const allowed = (o.charPool ?? []).filter((k) => !(c.noChar ?? []).includes(k)), list = allowed.length ? allowed : ["double"];
    s.players.forEach((p) => { p.char = list[Math.floor(rng() * list.length)]; });
    if (c.careless) s.players[s.captain].char = null;
  }
  // A random expert holds the Captain character card (rookie, Rhett, weakest link).
  if (c.rookie || c.rhett || c.constraints === "weakest") {
    const who = Math.floor(rng() * n);
    if (c.rookie) s.m.rookie = who;
    if (c.rhett) s.m.rhett = who;
    if (c.constraints === "weakest") { s.m.weakest = who; s.m.revealed = false; }
  }
}

function dealEquipment(s, rng) {
  const c = s.cfg, n = s.players.length;
  const ex = (c.ex ?? []).map(String);
  let pool = Object.keys(EQUIPMENT).filter((k) => !ex.includes(k) && (s.mission >= 9 || !EQUIPMENT[k].exp));
  // Room option: starter equipment = the original 1–12 cards (no yellow-unlock or double-wire expansion cards).
  if (s.opts?.equip === "starter") pool = pool.filter((k) => !EQUIPMENT[k].exp);
  pool = shuffle(pool, rng);
  s.equipment = [];
  if (c.bat) { s.equipment = [{ id: "8", state: "ready", perm: true }]; return; }
  if (c.fordwich) { s.m.eqDeck = pool.slice(0, 7); return; }
  if (!c.eq) return;
  s.equipment = pool.slice(0, n).map((id) => ({ id, state: c.novo ? "hidden" : "locked" }));
  s.m.eqPool = pool.slice(n);
  if (c.tape) { const nums = shuffle([...NUMS], rng); s.equipment.forEach((e, k) => { e.tape = nums[k]; }); }
}

function setupMission(s, rng) {
  const c = s.cfg, n = s.players.length, m = s.m;
  const deck = () => shuffle(NUMS.filter((v) => totalOf(s, v) > 0), rng);
  if (c.timer) m.timerMins = c.timer;
  if (c.asRed) m.asRed = shuffle(NUMS.filter((v) => v >= c.blue[0] && v <= c.blue[1]), rng)[0];
  if (c.seq) { m.seq = { cards: shuffle([...NUMS], rng).slice(0, 3), need: c.seq === "A" ? 2 : 4, pos: 0 }; }
  if (c.palm) m.palm = { line: shuffle([...NUMS], rng).slice(0, 5), end: "L" };
  if (c.novo || c.bat || c.volunteers || c.sir) m.deck = deck();
  if (c.novo) m.visible = drawNumber(s, rng);
  if (c.fordwich || c.noble) { m.noble = shuffle([...NUMS], rng)[0]; m.done = false; }
  if (c.noble) m.nobleDeck = shuffle(NUMS.filter((v) => v !== m.noble), rng).slice(0, 8);
  if (c.pickNumber) { m.up = [...NUMS]; m.down = []; }
  if (c.calc) m.avail = [...NUMS];
  if (c.nano === "dial") m.nano = { pos: 0 };
  if (c.nano === "line") { const line = shuffle([...NUMS], rng), i = line.indexOf(7); m.line = line; m.lineDown = []; m.idx = i; m.dir = 11 - i >= i ? 1 : -1; }
  if (c.handme) { const cards = shuffle([...NUMS], rng); let k = 0; while (cards.length) s.players[seatOrder(s)[k++ % n]].numbers.push({ v: cards.pop(), up: true }); }
  if (c.guessing) {
    const cards = shuffle([...NUMS], rng);
    for (const pi of seatOrder(s)) s.players[pi].hand = cards.splice(0, pi === right(s, s.captain) ? 3 : 2);
    m.deck = cards;
  }
  if (c.oxygen === "round") m.oxy = { reserve: 2 * n, used: 0 };
  if (c.oxygen === "give") for (const p of s.players) p.oxygen = { 2: 7, 3: 6, 4: 5, 5: 4 }[n];
  if (c.oxygen === "spend") { for (const p of s.players) p.oxygen = { 2: 9, 3: 6, 4: 4, 5: 3 }[n]; m.reserve = 0; }
  if (c.oxygen === "titanic") { m.carry = { 2: 14, 3: 18, 4: 24, 5: 30 }[n]; m.reserve = 0; }
  if (c.challenges) { m.ch = shuffle(Object.keys(CHALLENGES).map(Number), rng).slice(0, n); m.ch8 = shuffle([...NUMS], rng).slice(0, 2); }
  if (c.roulette) m.roulette = shuffle([...NUMS], rng).slice(0, n);
  if (c.constraints === "captain" || c.constraints === "rotate") { m.cdeck = shuffle([...LETTERS], rng); m.visible = m.cdeck.shift(); }
  if (c.constraints === "paired") { const l = shuffle([...LETTERS], rng); m.pairs = Object.fromEntries(NUMS.map((v, k) => [v, l[k]])); m.visible = null; }
  if (c.constraints === "weakest") { const l = shuffle(["A", "B", "C", "D", "E"], rng); s.players.forEach((p, k) => { p.constraint = l[k % 5]; }); }
  if (c.constraints === "shift") {
    const l = shuffle(["A", "B", "C", "D", "E"], rng), ring = [];
    for (const pi of seatOrder(s)) { ring.push({ pi, c: l.pop() }); if (pi === s.captain && n <= 3) ring.push({ pi: null, c: l.pop() }); }
    if (n === 2) ring.push({ pi: null, c: l.pop() });
    m.ring = ring; m.spare = shuffle(["F", "G", "H", "I", "J", "K", "L"], rng); syncRing(s);
  }
  if (c.yellowDraft) m.draftDone = false;
  // Random info tokens (13, 39) and the 2-player "captain draws at random" rule (43).
  if (c.info === "random") for (const pi of seatOrder(s)) randomInfo(s, pi, rng, !c.noble);
  if (c.randomCaptainInfo) randomInfo(s, s.captain, rng, false);
}
function randomInfo(s, pi, rng, yellowOk) {
  const vals = [...NUMS, ...(yellowOk ? ["Y"] : [])];
  const v = vals[Math.floor(rng() * vals.length)], p = s.players[pi];
  const t = known(p).find((w) => value(w) === v && !w.tags.length && !w.x);
  if (t) t.tags.push({ k: "v", v: String(v) }); else p.side.push({ k: "v", v: String(v) });
  ev(s, { t: "info", by: pi, v, random: true, beside: !t });
}
function syncRing(s) { for (const p of s.players) p.constraint = null; for (const r of s.m.ring) if (r.pi != null) s.players[r.pi].constraint = r.c; }

function infoCount(s, pi) {
  const c = s.cfg;
  if (c.info === "none" || c.info === "random") return 0;
  if (s.players.length === 2 && (c.noCaptainInfo || c.randomCaptainInfo) && pi === s.captain) return 0;
  if (c.info === "false2" || (c.rhett && pi === s.m.rhett)) return 2;
  if (c.info === "negative") return Math.min(2, missingValues(s, pi).length);
  return 1;
}
function missingValues(s, pi) {
  const have = new Set(known(s.players[pi]).map(value)), vals = NUMS.filter((v) => v >= s.cfg.blue[0] && v <= s.cfg.blue[1]);
  if (s.cfg.yel[1]) vals.push("Y");
  return vals.filter((v) => !have.has(v));
}
function goSetup(s) {
  s.queue = seatOrder(s).filter((pi) => infoCount(s, pi) > 0);
  s.players.forEach((p, i) => { p.setupLeft = infoCount(s, i); });
  if (!s.queue.length) return goPlay(s);
  s.phase = "setup"; s.pending = null;
}
function goPlay(s) {
  s.phase = "play"; s.queue = []; s.pending = null;
  if (s.m.timerMins) s.m.timerEnd = Date.now() + s.m.timerMins * 60000;
  if (s.cfg.freeOrder) { s.turn = null; ev(s, { t: "open" }); return; }
  s.turn = s.captain;
  if (!live(s.players[s.turn]).length) return nextTurn(s);
  ev(s, { t: "turn", by: s.turn, first: true });
  beginTurn(s);
}

// ---------- number decks ----------
function drawNumber(s, rng = draw) {
  for (let guard = 0; guard < 40; guard++) {
    if (!s.m.deck?.length) s.m.deck = shuffle(NUMS.filter((v) => totalOf(s, v) > 0 && !fullyCut(s, v)), rng);
    if (!s.m.deck.length) return null;
    const v = s.m.deck.shift();
    if (!fullyCut(s, v)) return v;
  }
  return null;
}

// ---------- constraints ----------
function activeConstraints(s, pi) {
  const c = s.cfg, m = s.m, p = s.players[pi];
  if (!c.constraints || !p) return [];
  if (c.constraints === "choose" || c.constraints === "shift") return p.constraint && !p.cOff ? [p.constraint] : [];
  if (c.constraints === "weakest") return !m.revealed && pi === m.weakest ? [p.constraint] : [];
  return m.visible ? [m.visible] : [];
}
const hasC = (s, pi, L) => activeConstraints(s, pi).includes(L);
function valueAllowedBy(L, v) {
  const num = typeof v === "number";
  switch (L) {
    case "A": return num && v % 2 === 0; case "B": return num && v % 2 === 1;
    case "C": return num && v <= 6; case "D": return num && v >= 7; case "E": return num && v >= 4 && v <= 9;
    case "F": return !num || v < 4 || v > 9;
  }
  return true;
}
function targetAllowed(s, pi, f) {
  for (const L of activeConstraints(s, pi)) {
    if (L === "H" && (f.t.tags.length)) return "Your constraint (H): you cannot cut a wire indicated by an info token.";
    const st = s.players[f.pi].stands[f.si].filter((t) => !t.cut);
    if (L === "I" && st.at(-1) === f.t) return "Your constraint (I): you cannot cut a teammate's far-right wire.";
    if (L === "J" && st[0] === f.t) return "Your constraint (J): you cannot cut a teammate's far-left wire.";
  }
  if (s.cfg.xFirst && f.t.x && yellowLeft(s)) return "X wires can be cut only after all 4 yellow wires.";
  if (f.t.flip && s.cfg.flip === "captain") return "Only the captain can cut their own flipped wire.";
  return null;
}
const yellowLeft = (s) => remainingOf(s, "Y").length > 0;

// Throws if value v may not be cut by expert pi this turn.
function checkValue(s, pi, v) {
  const c = s.cfg, m = s.m;
  for (const L of activeConstraints(s, pi)) if (!valueAllowedBy(L, v)) fail(`Your constraint (${L}): ${CONSTRAINTS[L]}`);
  if (v === "R") fail("You cannot name a red wire.");
  if (c.sevens && v === 7) fail("The 7s must be cut last, all four together (special action).");
  if (m.asRed != null && v === m.asRed) fail(`The ${m.asRed}s act like red wires this mission.`);
  if ((c.fordwich || c.noble) && v === m.noble && !m.done) fail(`The ${m.noble}s must be cut all four together (special action).`);
  if ((c.tripwires || c.yellowSpecial) && v === "Y") fail("Yellow wires are cut only with the special action.");
  if (m.seq) { const i = m.seq.cards.indexOf(v); if (i > m.seq.pos) fail(`Priorities: cut the ${m.seq.cards[m.seq.pos]}s first.`); }
  if (m.palm?.line.length) { const i = m.palm.line.indexOf(v), next = m.palm.end === "L" ? m.palm.line[0] : m.palm.line.at(-1); if (i >= 0 && v !== next) fail(`The line must be cut in order: next is ${next}.`); }
  if (m.force && v !== m.force.v) fail(`You must cut the ${m.force.v}s this turn.`);
  if (m.turnV != null && v !== m.turnV) fail(`This turn you must cut the ${m.turnV}s.`);
  if (c.handme && !s.players[pi].numbers.some((x) => x.up && x.v === v)) fail("You can only cut a value on one of your face-up number cards.");
}
const safe = (f) => { try { f(); return true; } catch { return false; } };
function oxyCost(s, v) { const o = s.cfg.oxygen; if (!o || typeof v !== "number") return 0; return o === "round" || o === "spend" ? depth(v) : v; }
function canAfford(s, pi, v) {
  const o = s.cfg.oxygen, k = oxyCost(s, v);
  if (!o) return true;
  if (o === "round") return s.m.oxy.reserve - s.m.oxy.used >= k;
  if (o === "titanic") return s.m.carry >= k;
  return s.players[pi].oxygen >= k;
}
// Can expert pi take any cutting action this turn?
export function canPlay(s, pi, opts = {}) {
  const p = s.players[pi];
  if (!live(p).length) return false;
  if (canRevealNow(s, pi)) return true;
  const vals = new Set(known(p).filter((t) => !isRedish(s, t)).map(value));
  if (p.stands.flat().some((t) => !t.cut && t.flip)) for (const v of NUMS) vals.add(v);
  const targets = s.players.flatMap((q, qi) => (qi === pi ? [] : q.stands.flatMap((st, si) => st.map((t, i) => ({ pi: qi, si, i, t }))))).filter((f) => !f.t.cut && !targetAllowed(s, pi, f) && !(opts.noFlip && f.t.flip));
  for (const v of vals) {
    if (!safe(() => checkValue(s, pi, v)) || !canAfford(s, pi, v)) continue;
    if (targets.length) return true;
    const rem = remainingOf(s, v), mine = rem.filter((t) => live(p).includes(t));
    if (mine.length === rem.length && !hasC(s, pi, "K")) return true;
  }
  return false;
}
const canRevealNow = (s, pi) => { const l = live(s.players[pi]); return l.length > 0 && l.every((t) => isRedish(s, t)) && !s.cfg.redSpecial; };

// ---------- turn flow ----------
function win(s) { s.phase = "won"; s.result = { won: true }; s.pending = null; s.record[s.mission] = { ...(s.record[s.mission] ?? {}), won: (s.record[s.mission]?.won ?? 0) + 1 }; ev(s, { t: "won" }); }
function lose(s, why, at) { s.phase = "lost"; s.result = { won: false, why }; s.pending = null; s.record[s.mission] = { ...(s.record[s.mission] ?? {}), lost: (s.record[s.mission]?.lost ?? 0) + 1 }; ev(s, { t: "boom", why, at }); return true; }
const over = (s) => s.phase !== "play";
function mistake(s, by, k = 1) {
  if (s.stabilized) { ev(s, { t: "stabilized", by }); return false; }
  if (s.cfg.nano === "dial") return false;
  s.mistakes += k;
  ev(s, { t: "dial", by, mistakes: s.mistakes, left: s.maxMistakes - s.mistakes, k });
  if (s.mistakes >= s.maxMistakes) return lose(s, "dial");
  return false;
}
function dialBack(s, why) { if (s.mistakes > 0) { s.mistakes--; ev(s, { t: "dial", mistakes: s.mistakes, left: s.maxMistakes - s.mistakes, back: true, why }); } }

function beginTurn(s, rng = draw) {
  const c = s.cfg, m = s.m, pi = s.turn;
  s.stabilized = false; m.fresh = true; m.turnV = null;
  if (!c.bat) s.radar = null;
  if (pi == null || over(s)) return;
  const p = s.players[pi];
  if (c.constraints === "choose" && p.constraint && !p.cOff && !canPlay(s, pi)) { p.cOff = true; ev(s, { t: "cOff", by: pi, c: p.constraint }); }
  if (c.pickNumber && !m.up.length) { m.up = m.down.filter((v) => !fullyCut(s, v)); m.down = []; ev(s, { t: "numbersUp" }); }
  if (c.calc && m.avail.length < 2) { m.avail = [...NUMS]; ev(s, { t: "numbersUp" }); }
  if ((c.bat || c.sir) && !m.force) {
    const v = drawNumber(s, rng); if (v == null) return;
    m.dir = pi; m.card = v;
    if (c.bat) s.radar = { v, has: s.players.map((q) => live(q).some((t) => t.kind === "blue" && t.n === v && !t.x)) };
    ev(s, { t: "draw", by: pi, v, radar: c.bat ? s.radar : undefined });
    s.pending = { type: "designate", by: pi, v };
  }
  if (c.volunteers && !m.force) {
    const v = drawNumber(s, rng); if (v == null) return;
    m.card = v; ev(s, { t: "draw", by: s.captain, v });
    s.pending = { type: "volunteer", by: s.captain, v };
  }
  if (c.guessing && !m.force) {
    const r = right(s, pi);
    if (r !== pi && s.players[r].hand.length) s.pending = { type: "guess", by: r, for: pi };
  }
}

// Called after an expert's action; r = { ok: true|false|null, v, solo }
function endTurn(s, pi, r = {}) {
  if (over(s)) return;
  const c = s.cfg, m = s.m;
  afterCuts(s); if (over(s)) return;
  m.fresh = false; m.turnV = null;
  if (r.ok !== "skip") m.roundPlayed = true;
  m.roundTurns++;
  m.hist.push({ pi, ok: r.ok, v: r.v, solo: !!r.solo }); if (m.hist.length > 8) m.hist.shift();
  if (c.challenges) { checkChallenges(s); if (over(s)) return; }
  if (c.nano === "robot") { const nn = m.nano; nn.pos += nn.dir; if (nn.pos >= 12) { nn.pos = 12; nn.dir = -1; } else if (nn.pos <= 1) { nn.pos = 1; nn.dir = 1; } ev(s, { t: "nano", pos: nn.pos }); }
  if (c.nano === "dial") {
    const nn = m.nano, before = nn.pos;
    if (r.ok === true) nn.pos += r.v === before ? -1 : 1; else if (r.ok === false) nn.pos += 2; else if (r.ok === null) nn.pos += 1;
    nn.pos = Math.max(0, nn.pos); ev(s, { t: "nano", pos: nn.pos });
    if (nn.pos >= 12) return lose(s, "nano");
  }
  if (c.guessing && m.guess) {
    const g = m.guess; m.guess = null;
    ev(s, { t: "guessReveal", by: pi, v: g.v, from: g.from, hit: r.ok === true && r.v === g.v });
    if (r.ok === true && r.v === g.v && mistake(s, pi)) return;
    if (!fullyCut(s, g.v)) s.players[pi].hand.push(g.v);
    refillHands(s);
  }
  if (c.yellowDraft && !m.draftDone && cutCount(s, "Y") >= 2) {
    m.draftDone = true;
    const toks = shuffle([...NUMS], draw).slice(0, s.players.length);
    m.draft = { tokens: toks, order: seatOrder(s) };
    s.pending = { type: "draft", by: m.draft.order[0], then: { pi, r } };
    ev(s, { t: "draftStart", tokens: toks });
    return;
  }
  return finishTurn(s, pi, r);
}
function finishTurn(s, pi, r) {
  const c = s.cfg, m = s.m;
  if (c.palm && m.palmRemoved && m.palm.line.length) { m.palmRemoved = false; s.pending = { type: "seqEnd", by: pi, then: { pi, r } }; return; }
  m.palmRemoved = false;
  if (c.handme && !m.gave && s.players[pi].numbers.some((x) => x.up) && s.players.length > 1) { s.pending = { type: "give", by: pi, then: { pi, r } }; return; }
  m.gave = false;
  if (c.freeOrder) { m.lastActor = pi; s.turn = null; if (allCut(s)) return win(s); ev(s, { t: "open", last: pi }); return; }
  const director = m.dir;
  m.force = null;
  if (c.bat || c.sir) return nextTurn(s, (director + 1) % s.players.length, true);
  if (c.volunteers) return nextTurn(s, s.captain, true);
  return nextTurn(s);
}
function refillHands(s) {
  for (const p of s.players) p.hand = p.hand.filter((v) => !fullyCut(s, v));
  s.m.deck = (s.m.deck ?? []).filter((v) => !fullyCut(s, v));
  for (const p of s.players) while (p.hand.length <= 1 && s.m.deck.length) p.hand.push(s.m.deck.shift());
}

function nextTurn(s, forced, exact = false) {
  if (allCut(s)) return win(s);
  const n = s.players.length, from = s.turn;
  let k, crossed = false;
  const step = (x) => { const y = (x + 1) % n; if (y === s.captain) crossed = true; return y; };
  if (forced != null) { k = forced; if (k === s.captain && k !== from) crossed = true; else if (from != null && ((k - from + n) % n) >= ((s.captain - from + n) % n) && s.captain !== from) crossed = true; }
  else k = step(from ?? s.captain);
  const needsWires = !(s.cfg.volunteers && exact);
  for (let tries = 0; needsWires && tries < n && !live(s.players[k]).length; tries++) k = step(k);
  s.turn = k;
  if (crossed && roundStart(s)) return;
  ev(s, { t: "turn", by: k });
  if (s.pending?.type === "shift") return;
  beginTurn(s);
}
// Returns true if the mission ended.
function roundStart(s, rng = draw) {
  const c = s.cfg, m = s.m;
  m.round++;
  if (c.oxygen === "round") m.oxy.used = 0;
  if (c.oxygen === "titanic") { m.carry += m.reserve; m.reserve = 0; }
  if (c.fordwich && !m.done && m.eqDeck.length) { m.eqDeck.shift(); ev(s, { t: "burn", left: m.eqDeck.length }); }
  if (c.noble && !m.done) { if (!m.nobleDeck.length) return lose(s, "noble"); m.nobleDeck.shift(); ev(s, { t: "burn", left: m.nobleDeck.length }); }
  if (m.roundTurns > 0 && !m.roundPlayed && ["rotate", "paired", "shift"].includes(c.constraints)) {
    ev(s, { t: "stuckRound" });
    if (c.constraints === "rotate") { if (mistake(s, null)) return true; m.visible = m.cdeck.shift() ?? null; ev(s, { t: "cVisible", c: m.visible }); }
    else return lose(s, "stuck");
  }
  if (m.roundTurns > 0 && !m.roundPlayed && c.constraints === "captain") { m.visible = m.cdeck.shift() ?? null; ev(s, { t: "cVisible", c: m.visible, stuck: true }); }
  m.roundTurns = 0; m.roundPlayed = false;
  if (c.constraints === "shift" && m.round > 0) s.pending = { type: "shift", by: s.captain };
  return false;
}

export const waitingOn = (s) => {
  if (s.phase === "pick" || s.phase === "play") { if (s.pending) return s.players[s.pending.by]?.id ?? null; return s.turn == null ? null : s.players[s.turn]?.id; }
  if (s.phase === "setup") return s.players[s.queue[0]]?.id;
  return s.phase !== "lobby" ? s.host : null;
};

// ---------- cuts ----------
function cutTile(s, t, by) { t.cut = true; ev(s, { t: "cut", by, id: t.id, v: value(t), real: t.v }); }
function addTag(s, owner, t, tag) {
  if (s.cfg.blackest) s.players[owner].side.push(tag); else t.tags.push(tag);
}
function failInfo(s, cutter, f, stated) {
  const c = s.cfg, t = f.t, real = value(t);
  if (c.doubleNothing) return;
  if (hasC(s, cutter, "H") || hasC(s, f.pi, "H")) return;
  if (c.fakeAll || (c.rhett && f.pi === s.m.rhett)) return addTag(s, f.pi, t, { k: "not", v: String(stated[0]) });
  if (c.info === "evenodd" && typeof real === "number") return addTag(s, f.pi, t, { k: "eo", v: real % 2 ? "odd" : "even" });
  if (c.info === "count" && typeof real === "number") { const st = s.players[f.pi].stands[f.si]; return addTag(s, f.pi, t, { k: "cnt", v: String(st.filter((w) => value(w) === real).length) }); }
  addTag(s, f.pi, t, { k: "v", v: String(real) });
}
function afterCuts(s, rng = draw, guard = 0) {
  if (guard > 6 || over(s)) return;
  const c = s.cfg, m = s.m;
  for (const v of NUMS) {
    if (!totalOf(s, v) || s.validated.includes(v) || !fullyCut(s, v)) continue;
    s.validated.push(v); ev(s, { t: "validated", v });
    onValidated(s, v, rng); if (over(s)) return;
  }
  let again = false;
  for (const e of s.equipment) {
    if (e.state !== "locked") continue;
    const info = EQUIPMENT[e.id];
    if (cutCount(s, info.unlock) < info.need) continue;
    if (e.tape != null && cutCount(s, e.tape) < 2) continue;
    e.state = "ready"; ev(s, { t: "unlock", id: e.id });
    if (info.when === "instant") { instant(s, e, rng); again = true; }
  }
  if (c.novo && m.visible != null && fullyCut(s, m.visible)) {
    const e = s.equipment.find((x) => x.state === "hidden");
    if (e) { e.state = "ready"; ev(s, { t: "unlock", id: e.id, novo: true }); if (EQUIPMENT[e.id].when === "instant") { instant(s, e, rng); again = true; } }
    m.visible = drawNumber(s, rng); ev(s, { t: "novoNext", v: m.visible });
  }
  if (m.seq) while (m.seq.pos < 3 && cutCount(s, m.seq.cards[m.seq.pos]) >= m.seq.need) { m.seq.pos++; ev(s, { t: "seqNext", pos: m.seq.pos }); }
  if (again) afterCuts(s, rng, guard + 1);
}
function instant(s, e, rng) {
  e.state = "used";
  if (e.id === "FB") { const add = (s.m.eqPool ?? []).splice(0, 2); for (const id of add) s.equipment.push({ id, state: "locked" }); ev(s, { t: "equip", id: "FB", added: add }); }
  if (e.id === "ED") { for (const x of s.equipment) if (x.state === "used" && EQUIPMENT[x.id].when !== "instant") x.state = "ready"; ev(s, { t: "equip", id: "ED" }); }
  if (e.id === "DI") {
    const v = NUMS[Math.floor(rng() * 12)]; ev(s, { t: "equip", id: "DI", v });
    for (const t of remainingOf(s, v)) if (t.kind === "blue") { const f = findTile(s, t.id); cutTile(s, t, f?.pi ?? null); }
    if (s.m.nano?.wires) s.m.nano.wires = s.m.nano.wires.filter((t) => !t.cut);
  }
}
function onValidated(s, v) {
  const c = s.cfg, m = s.m;
  if (c.constraints === "rotate" && m.visible != null) { m.visible = m.cdeck.shift() ?? null; ev(s, { t: "cVisible", c: m.visible }); }
  if (c.constraints === "paired") { m.visible = m.pairs[v]; ev(s, { t: "cVisible", c: m.visible, v }); }
  if (c.roulette && m.roulette.includes(v)) { m.roulette = m.roulette.filter((x) => x !== v); dialBack(s, "roulette"); }
  if (c.oxygen === "spend") for (const p of s.players) { p.oxygen++; m.reserve = Math.max(0, m.reserve - 1); }
  if (c.pickNumber) { m.up = m.up.filter((x) => x !== v); m.down = m.down.filter((x) => x !== v); }
  if (c.nano === "line" && !m.lineDown.includes(v)) m.lineDown.push(v);
  if (c.handme) for (const p of s.players) for (const x of p.numbers) if (x.v === v) x.up = false;
  if (c.guessing) refillHands(s);
}

function prepTurn(s, pi, a) {
  const c = s.cfg, m = s.m, p = s.players[pi];
  if (c.pickNumber) {
    const v = Number(a.pick); if (!m.up.includes(v)) fail("Choose one of the face-up number cards.");
    m.turnV = v; m.up = m.up.filter((x) => x !== v); m.down.push(v);
  }
  if (c.calc) {
    const [x, y] = (a.calc ?? []).map(Number), op = a.op === "-" ? "-" : "+";
    if (x === y || !m.avail.includes(x) || !m.avail.includes(y)) fail("Choose 2 different available number cards.");
    const v = op === "+" ? x + y : Math.abs(x - y);
    if (v < 1 || v > 12) fail("That makes no wire value (1–12).");
    m.turnV = v; m.avail = m.avail.filter((z) => z !== x && z !== y);
  }
  if (c.nano === "line") {
    const to = a.nanoTo == null ? m.idx : Number(a.nanoTo);
    if (!(to >= 0 && to < 12) || (to - m.idx) * m.dir < 0) fail("Nano only moves forward.");
    const v = m.line[to];
    if (m.lineDown.includes(v)) fail("That number card is face down.");
    if (to !== m.idx && !known(p).some((t) => value(t) === v)) fail("Move Nano only to a value you hold.");
    m.idx = to; m.turnV = v; m.nanoFace = a.face === "turn";
  }
}
function payOxygen(s, pi, v, a) {
  const o = s.cfg.oxygen, k = oxyCost(s, v), m = s.m, p = s.players[pi];
  if (!o || !k) return;
  if (!canAfford(s, pi, v)) fail(`Not enough oxygen (${k} needed).`);
  if (o === "round") m.oxy.used += k;
  if (o === "titanic") { m.carry -= k; m.reserve += k; }
  if (o === "spend") { p.oxygen -= k; m.reserve += k; }
  if (o === "give") {
    const to = Number(a.oxyTo); if (!(to >= 0) || to === pi || !s.players[to]) fail("Choose a teammate to give your oxygen to.");
    p.oxygen -= k; s.players[to].oxygen += k;
  }
  ev(s, { t: "oxygen", by: pi, k, to: o === "give" ? Number(a.oxyTo) : undefined });
}
function afterSuccessHooks(s, pi, v, a) {
  const c = s.cfg, m = s.m;
  if (c.nano === "robot" && m.nano.wires.length && v === m.nano.pos) {
    const k = Math.floor(draw() * m.nano.wires.length), t = m.nano.wires.splice(k, 1)[0], p = s.players[pi];
    const st = p.stands[Math.min(Number(a.stand) || 0, p.stands.length - 1)];
    st.push(t); sortStand(st); ev(s, { t: "nanoTake", by: pi, id: t.id, left: m.nano.wires.length });
  }
  if (m.palm?.line.length) {
    const next = m.palm.end === "L" ? m.palm.line[0] : m.palm.line.at(-1);
    if (v === next) { m.palm.line = m.palm.line.filter((x) => x !== v); m.palmRemoved = true; ev(s, { t: "palm", v }); }
  }
  if (c.nano === "line" && m.nanoFace) { m.dir = -m.dir; m.nanoFace = false; }
}

function toolFor(s, pi, a) {
  const tool = a.tool || null; if (!tool) return null;
  const c = s.cfg, m = s.m, p = s.players[pi], src = a.src === "eq" ? "eq" : "char";
  if (hasC(s, pi, "G")) fail("Your constraint (G): no equipment or personal equipment.");
  if (c.careless && pi === s.captain) fail("Captain Careless cannot use equipment.");
  if (src === "char") {
    if (c.constraints === "weakest" && !m.revealed) fail("Personal equipment is off until the weakest link is found.");
    const ok = (tool === "double" && (p.char === "double" || p.char === "captain")) || p.char === tool;
    if (!ok) fail("Your character does not have that equipment.");
    if (p.charUsed && !c.doubleNothing) fail("Your personal equipment is already used this mission.");
    return { tool, use: () => { if (!c.doubleNothing) p.charUsed = true; } };
  }
  const id = { triple: "3", super: "5", xray: "10" }[tool];
  const e = s.equipment.find((x) => x.id === id && x.state === "ready");
  if (!e) fail("That equipment is not ready.");
  if (c.rhett && pi === m.rhett) fail("Rhett cannot use equipment cards.");
  return { tool, use: () => { e.state = "used"; ev(s, { t: "equip", by: pi, id }); } };
}

function dualCut(s, pi, a) {
  const c = s.cfg, m = s.m, p = s.players[pi];
  const own = findTile(s, a.mine);
  if (!own || own.pi !== pi || own.t.cut) fail("Choose one of your own uncut wires.");
  if (c.tripwires && own.t.trip) fail("Your tripwire is cut only by a teammate's special action.");
  const tl = toolFor(s, pi, a);
  let values;
  if (own.t.flip) {
    if (tl) fail("Cut your flipped wire with a plain cut — no detectors or equipment.");
    const v = a.value === "Y" ? "Y" : Number(a.value);
    if (!(v === "Y" || (v >= 1 && v <= 12))) fail("Name the value you think your flipped wire is.");
    values = [v];
  } else {
    if (isRedish(s, own.t)) fail("You cannot name a red wire.");
    values = [value(own.t)];
  }
  if (tl?.tool === "xray") {
    const two = findTile(s, a.second);
    if (!two || two.pi !== pi || two.t.cut || two.t.flip || isRedish(s, two.t) || value(two.t) === values[0]) fail("X or Y Ray: choose a second, different value from your hand.");
    values.push(value(two.t));
  }
  if (c.xFirst && own.t.x && yellowLeft(s)) fail("X wires can be cut only after all 4 yellow wires.");
  if ((tl?.tool === "triple" || tl?.tool === "super") && values.includes("Y")) fail("That detector cannot be used on yellow.");
  for (const v of values) checkValue(s, pi, v);
  let tg = (a.targets ?? []).map((id) => findTile(s, id));
  if (tl?.tool === "super") {
    const tp = Number(a.player);
    if (!(tp >= 0) || tp === pi || !s.players[tp]) fail("Choose a teammate's stand.");
    tg = s.players[tp].stands.flatMap((st, si) => st.map((t, i) => ({ pi: tp, si, i, t }))).filter((f) => !f.t.cut && !f.t.x);
  }
  if (!tg.length || tg.some((f) => !f || f.pi === pi || f.t.cut)) fail("Point at a teammate's uncut wire.");
  if (new Set(tg.map((f) => f.pi)).size !== 1) fail("All pointed wires must be on one teammate's stand.");
  if (new Set(tg.map((f) => f.t.id)).size !== tg.length) fail("Point at different wires.");
  const want = tl?.tool === "super" ? tg.length : tl?.tool === "triple" ? 3 : tl?.tool === "double" ? 2 : 1;
  if (tg.length !== want) fail(`Point at ${want} wire${want > 1 ? "s" : ""}.`);
  if (tl && tg.some((f) => f.t.x)) fail("Equipment cannot be used on X wires.");
  for (const f of tg) { const why = targetAllowed(s, pi, f); if (why) fail(why); }
  payOxygen(s, pi, Math.max(...values.map((v) => (typeof v === "number" ? v : 0))) || values[0], a);
  tl?.use();
  m.fresh = false;
  const tp = tg[0].pi;
  ev(s, { t: "point", by: pi, to: tp, ids: tg.map((f) => f.t.id), values, mode: tl?.tool ?? "single", flipOwn: own.t.flip || undefined });
  if (tg.some((f) => f.t.flip) && (c.flip === "one" || c.flip === "two")) { if (mistake(s, pi)) return; }
  const hits = tg.filter((f) => !isRedish(s, f.t) && values.includes(value(f.t)));
  if (hits.length > 1 && !own.t.flip) {
    // Several pointed wires match: the teammate whose wires they are chooses which one is cut.
    s.pending = { type: "chooseCut", by: tp, actor: pi, ids: hits.map((f) => f.t.id), own: own.t.id, v: value(hits[0].t), a: { ...a } };
    ev(s, { t: "chooseCut", by: tp, actor: pi, ids: hits.map((f) => f.t.id) });
    return;
  }
  if (hits[0]) return dualHit(s, pi, hits[0], own, tp, a);
  if (own.t.flip) return lose(s, "flip", own.t.id);
  if (tg.every((f) => isRedish(s, f.t))) { if (!s.stabilized) return lose(s, "red", tg[0].t.id); ev(s, { t: "stabilized", by: pi }); }
  const tell = tg.find((f) => !isRedish(s, f.t)) ?? tg[0];
  failInfo(s, pi, tell, values);
  ev(s, { t: "miss", by: pi, to: tp, id: tell.t.id, real: value(tell.t), values });
  if (c.rookie && pi === m.rookie && !s.stabilized) return lose(s, "rookie");
  if (c.careless && pi === s.captain && !s.stabilized) return lose(s, "careless");
  if (mistake(s, pi, hasC(s, pi, "L") ? 2 : 1)) return;
  if (c.nano === "line" && m.nanoFace) { m.dir = -m.dir; m.nanoFace = false; }
  return endTurn(s, pi, { ok: false, v: values[0] });
}

function dualHit(s, pi, hit, own, tp, a) {
  const p = s.players[pi], v = value(hit.t);
  let mineT;
  if (own.t.flip) { if (value(own.t) !== v) { cutTile(s, hit.t, tp); return lose(s, "flip", own.t.id); } mineT = own.t; }
  else mineT = value(own.t) === v ? own.t : known(p).find((t) => value(t) === v && !isRedish(s, t));
  cutTile(s, hit.t, tp);
  if (mineT) cutTile(s, mineT, pi);
  ev(s, { t: "success", by: pi, to: tp, v });
  afterSuccessHooks(s, pi, v, a);
  afterCuts(s);
  if (over(s)) return;
  return endTurn(s, pi, { ok: true, v });
}

function soloCut(s, pi, a) {
  const c = s.cfg, p = s.players[pi];
  if (hasC(s, pi, "K")) fail("Your constraint (K): no Solo Cut.");
  const v = a.value === "Y" ? "Y" : Number(a.value);
  checkValue(s, pi, v);
  const rem = remainingOf(s, v), mine = rem.filter((t) => live(p).includes(t));
  let cut;
  if (a.fastpass) {
    const e = s.equipment.find((x) => x.id === "FP" && x.state === "ready");
    if (!e) fail("The Fast Pass card is not ready.");
    const vis = mine.filter((t) => !t.flip);
    if (vis.length < 2) fail("Fast Pass needs 2 identical wires in your hand.");
    cut = vis.slice(0, 2); e.state = "used"; ev(s, { t: "equip", by: pi, id: "FP" });
  } else {
    if (!mine.length || mine.length !== rem.length) fail("Solo cut needs every remaining wire of that value to be in your hand.");
    if (v !== "Y" && mine.length !== 2 && mine.length !== 4) fail("Solo cut takes the last 2 or all 4 wires of a value.");
    if (c.xFirst && mine.some((t) => t.x) && yellowLeft(s)) fail("X wires can be cut only after all 4 yellow wires.");
    cut = mine;
  }
  payOxygen(s, pi, v, a);
  s.m.fresh = false;
  ev(s, { t: "solo", by: pi, v });
  for (const t of cut) cutTile(s, t, pi);
  afterSuccessHooks(s, pi, v, a);
  afterCuts(s);
  if (over(s)) return;
  return endTurn(s, pi, { ok: true, v, solo: true });
}

function special(s, pi, a) {
  const c = s.cfg, m = s.m, p = s.players[pi];
  const tg = (a.targets ?? []).map((id) => findTile(s, id));
  if (tg.some((f) => !f || f.t.cut) || new Set(tg.map((f) => f.t.id)).size !== tg.length) fail("Point at different uncut wires.");
  m.fresh = false;
  switch (a.kind) {
    case "reds": {
      if (!c.redSpecial) fail("Not on this mission.");
      if (tg.length !== 3) fail("Point at exactly 3 wires.");
      if (s.players.length < 4 && !live(p).some((t) => t.kind === "red")) fail("With 2–3 experts you need a red wire in hand to do this.");
      ev(s, { t: "special", by: pi, kind: "reds", ids: tg.map((f) => f.t.id) });
      if (tg.some((f) => f.t.kind !== "red")) return lose(s, "special");
      for (const f of tg) cutTile(s, f.t, f.pi);
      afterCuts(s); return endTurn(s, pi, { ok: true, v: "R" });
    }
    case "yellows": {
      if (!c.yellowSpecial) fail("Not on this mission.");
      if (tg.length !== 3) fail("Point at exactly 3 wires.");
      if (s.players.length < 4 && !live(p).some((t) => t.kind === "yellow")) fail("With 2–3 experts you need a yellow wire in hand to do this.");
      ev(s, { t: "special", by: pi, kind: "yellows", ids: tg.map((f) => f.t.id) });
      if (tg.some((f) => isRedish(s, f.t)) && !s.stabilized) return lose(s, "red");
      if (tg.every((f) => f.t.kind === "yellow")) { for (const f of tg) cutTile(s, f.t, f.pi); afterCuts(s); return endTurn(s, pi, { ok: true, v: "Y" }); }
      for (const f of tg) addTag(s, f.pi, f.t, { k: "v", v: String(value(f.t)) });
      if (mistake(s, pi)) return;
      return endTurn(s, pi, { ok: false });
    }
    case "four": {
      if (!(c.fordwich || c.noble) || m.done) fail("Not available.");
      if (tg.length !== 4) fail("Point at exactly 4 wires.");
      ev(s, { t: "special", by: pi, kind: "four", v: m.noble, ids: tg.map((f) => f.t.id) });
      if (tg.some((f) => value(f.t) !== m.noble)) return lose(s, "special");
      for (const f of tg) cutTile(s, f.t, f.pi);
      m.done = true;
      if (c.fordwich) { for (const id of m.eqDeck) s.equipment.push({ id, state: "ready" }); ev(s, { t: "eqArrive", ids: m.eqDeck }); m.eqDeck = []; }
      if (c.noble) {
        const order = seatOrder(s); let k = 0;
        for (const v of m.nobleDeck) { const q = s.players[order[k++ % order.length]]; const t = known(q).find((w) => value(w) === v && !w.tags.length); if (t) t.tags.push({ k: "v", v: String(v) }); }
        ev(s, { t: "nobleDeal", cards: m.nobleDeck.length }); m.nobleDeck = [];
      }
      afterCuts(s); return endTurn(s, pi, { ok: true, v: m.noble });
    }
    case "sevens": {
      if (!c.sevens) fail("Not on this mission.");
      if (tg.length !== 4) fail("Point at all 4 wires.");
      if (known(p).some((t) => !isRedish(s, t) && value(t) !== 7) || !known(p).some((t) => value(t) === 7)) fail("You may do this only when you hold nothing but 7s (and reds).");
      ev(s, { t: "special", by: pi, kind: "sevens", ids: tg.map((f) => f.t.id) });
      if (tg.some((f) => value(f.t) !== 7)) return lose(s, "special");
      for (const f of tg) cutTile(s, f.t, f.pi);
      afterCuts(s); return endTurn(s, pi, { ok: true, v: 7 });
    }
    case "trip": {
      if (!c.tripwires) fail("Not on this mission.");
      if (tg.length !== 1 || tg[0].pi === pi) fail("Point at one of a teammate's wires.");
      const f = tg[0];
      ev(s, { t: "special", by: pi, kind: "trip", ids: [f.t.id] });
      if (isRedish(s, f.t) && !s.stabilized) return lose(s, "red", f.t.id);
      if (f.t.kind === "yellow") { cutTile(s, f.t, f.pi); dialBack(s, "trip"); afterCuts(s); return endTurn(s, pi, { ok: true, v: "Y" }); }
      failInfo(s, pi, f, ["Y"]);
      if (mistake(s, pi)) return;
      return endTurn(s, pi, { ok: false });
    }
    case "callRed": {
      if (!m.ch?.includes(1)) fail("That challenge is not in play.");
      if (tg.length !== 1 || tg[0].pi === pi) fail("Point at one of a teammate's wires.");
      const f = tg[0];
      ev(s, { t: "special", by: pi, kind: "callRed", ids: [f.t.id] });
      if (f.t.kind !== "red") return lose(s, "callRed", f.t.id);
      cutTile(s, f.t, f.pi); completeChallenge(s, 1);
      afterCuts(s); return endTurn(s, pi, { ok: null });
    }
  }
  fail("Unknown special action.");
}

// ---------- challenges (55, 60) ----------
function completeChallenge(s, id) { s.m.ch = s.m.ch.filter((x) => x !== id); ev(s, { t: "challenge", id }); dialBack(s, "challenge"); }
function checkChallenges(s) {
  const m = s.m, h = m.hist, stands = s.players.flatMap((p) => p.stands);
  const done = (id) => m.ch.includes(id);
  const lastN = (k) => (h.length >= k ? h.slice(-k) : null);
  const tests = {
    2: () => lastN(4)?.every((x) => x.ok === true && typeof x.v === "number" && x.v % 2 === 0),
    3: () => stands.some((st) => { const groups = []; let g = 0; for (const t of st) { if (t.cut) { if (g) groups.push(g); g = 0; } else g++; } if (g) groups.push(g); return groups.length >= 1 && st.some((t) => t.cut) && groups.every((x) => x === 2); }),
    4: () => s.validated.length >= 3 && s.validated.slice(0, 3).reduce((a, b) => a + b, 0) === 18,
    5: () => lastN(2)?.every((x) => x.solo),
    6: () => stands.some((st) => st.filter((t, i) => !t.cut && st.length > 1 && (i === 0 || st[i - 1].cut) && (i === st.length - 1 || st[i + 1].cut)).length >= 5),
    7: () => { const l = lastN(3); if (!l || !l.every((x) => x.ok === true && typeof x.v === "number")) return false; const d1 = l[1].v - l[0].v, d2 = l[2].v - l[1].v; return Math.abs(d1) === 1 && d1 === d2; },
    8: () => s.validated.length >= 2 && [...s.validated.slice(0, 2)].sort((a, b) => a - b).join() === [...m.ch8].sort((a, b) => a - b).join(),
    9: () => s.players.some((p) => p.stands.some((st) => { const b = st.filter((t) => !t.cut && t.kind === "blue"); return b.length >= 6 && b.every((t) => t.n % 2 === 1); })),
    10: () => stands.some((st) => st.length >= 11 && st.filter((t) => t.cut).length >= 7 && [0, 1, st.length - 2, st.length - 1].every((i) => !st[i].cut)),
  };
  for (const id of [...m.ch]) if (done(id) && tests[id]?.()) completeChallenge(s, id);
}

// ---------- equipment ----------
function useEquipment(s, pi, a, rng) {
  const c = s.cfg, m = s.m, id = String(a.id), e = s.equipment.find((x) => x.id === id), info = EQUIPMENT[id];
  if (!e || e.state !== "ready") fail("That equipment is not ready.");
  if (["3", "5", "10"].includes(id)) fail("Use that detector as part of a Dual Cut.");
  if (id === "FP") fail("Use the Fast Pass with a Solo Cut.");
  if (hasC(s, pi, "G")) fail("Your constraint (G): no equipment.");
  if (c.careless && pi === s.captain) fail("Captain Careless cannot use equipment.");
  if (c.rhett && pi === m.rhett) fail("Rhett cannot use equipment cards.");
  if (info.when === "turn" && s.turn !== pi) fail("Use that on your turn.");
  if (info.when === "start" && (s.turn !== pi || !m.fresh)) fail("Use the Stabilizer at the start of your turn.");
  if (id === "9" && c.rookie && pi === m.rookie) fail("The rookie cannot use the Stabilizer.");
  const p = s.players[pi], mineT = (tid, allowCut) => { const f = findTile(s, tid); if (!f || f.pi !== pi || (f.t.cut && !allowCut)) fail("Choose your own wire."); if (f.t.x || f.t.flip) fail("Equipment cannot be used on that wire."); return f; };
  let consume = !e.perm;
  switch (id) {
    case "1": case "12": {
      const x = mineT(a.a, true), y = mineT(a.b, true);
      if (x.si !== y.si || Math.abs(x.i - y.i) !== 1) fail("Choose two neighbouring wires on the same stand.");
      if (x.t.cut && y.t.cut) fail("At least one of the two wires must be uncut.");
      const same = value(x.t) === value(y.t);
      if ((id === "12") !== same) fail(id === "12" ? "Those wires do not have the same value." : "Those wires have the same value.");
      s.labels.push({ a: x.i < y.i ? x.t.id : y.t.id, b: x.i < y.i ? y.t.id : x.t.id, eq: id === "12" }); break;
    }
    case "2": return startWalkie(s, pi, a, () => { e.state = "used"; ev(s, { t: "equip", by: pi, id }); });
    case "4": { if (hasC(s, pi, "H")) fail("Your constraint (H): no Post-It."); const x = mineT(a.tile); if (x.t.kind !== "blue") fail("The Post-It goes on a blue wire."); addTag(s, pi, x.t, { k: "v", v: String(x.t.n) }); break; }
    case "6": if (!s.mistakes) fail("The dial is already at its start."); dialBack(s, "rewinder"); break;
    case "7": { let k = 0; for (const q of s.players) if (k < 2 && q.charUsed) { q.charUsed = false; k++; } if (!k) fail("No personal equipment has been used yet."); break; }
    case "8": {
      const v = Number(a.value); if (!(v >= 1 && v <= 12)) fail("Name a number 1–12.");
      s.radar = { v, has: s.players.map((q) => live(q).some((t) => t.kind === "blue" && t.n === v && !t.x)) }; break;
    }
    case "9": s.stabilized = true; break;
    case "11": {
      const nx = Number(a.next);
      if (!(nx >= 0) || nx === pi || !s.players[nx] || !live(s.players[nx]).length) fail("Choose a teammate who still has wires.");
      e.state = "used"; ev(s, { t: "equip", by: pi, id });
      if (c.nano === "robot") { const nn = m.nano; nn.pos += nn.dir; if (nn.pos >= 12) { nn.pos = 12; nn.dir = -1; } else if (nn.pos <= 1) { nn.pos = 1; nn.dir = 1; } }
      m.force = null;
      return nextTurn(s, nx, true);
    }
    case "SL": {
      const x = mineT(a.tile, true); if (x.t.kind !== "blue") fail("Choose a blue wire.");
      const st = p.stands[x.si]; if (st.filter((t) => value(t) === x.t.n).length !== 1) fail("That value appears more than once on that stand.");
      addTag(s, pi, x.t, { k: "cnt", v: "1" }); break;
    }
    case "GH": {
      const f = findTile(s, a.target); if (!f || f.pi === pi || f.t.cut || f.t.x || f.t.flip) fail("Choose a teammate's uncut wire.");
      s.players[f.pi].stands[f.si].splice(f.i, 1); f.t.tags = [];
      const st = p.stands[Math.min(Number(a.stand) || 0, p.stands.length - 1)]; st.push(f.t); sortStand(st);
      s.labels = s.labels.filter((l) => l.a !== f.t.id && l.b !== f.t.id);
      ev(s, { t: "grapple", by: pi, from: f.pi, id: f.t.id }); break;
    }
    default: fail("Unknown equipment.");
  }
  if (consume) e.state = "used";
  ev(s, { t: "equip", by: pi, id, radar: id === "8" ? s.radar : undefined });
}
function startWalkie(s, pi, a, use) {
  const own = findTile(s, a.mine), to = Number(a.to);
  if (!own || own.pi !== pi || own.t.cut || own.t.x || own.t.flip) fail("Choose one of your uncut wires to give.");
  if (!(to >= 0) || to === pi || !s.players[to] || !live(s.players[to]).length) fail("Choose a teammate who still has wires.");
  use();
  s.pending = { type: "walkie", by: to, from: pi, mine: own.t.id, then: s.pending };
  ev(s, { t: "walkieAsk", by: pi, to });
}
function finishWalkie(s, pi, a) {
  const pd = s.pending, mine = findTile(s, pd.mine), theirs = findTile(s, a.tile);
  if (!theirs || theirs.pi !== pi || theirs.t.cut || theirs.t.x || theirs.t.flip) fail("Choose one of your own uncut wires to give back.");
  s.players[pd.from].stands[mine.si][mine.i] = theirs.t; s.players[pi].stands[theirs.si][theirs.i] = mine.t;
  mine.t.tags = []; theirs.t.tags = [];
  for (const q of [s.players[pd.from], s.players[pi]]) for (const st of q.stands) sortStand(st);
  s.labels = s.labels.filter((l) => ![mine.t.id, theirs.t.id].includes(l.a) && ![mine.t.id, theirs.t.id].includes(l.b));
  s.pending = pd.then ?? null;
  ev(s, { t: "walkie", by: pd.from, to: pi, gave: mine.t.id, got: theirs.t.id });
}


// The hub lobby's settings (party.json) go through the host's own mission and opts actions, so their checks still run.
export function configure(s, o) {
  act(s, s.host, { type: "mission", n: o.mission });
  const charPool = Object.keys(CHARACTERS).filter((k) => o["pool_" + k]);
  act(s, s.host, { type: "opts", equip: o.equip, randomChar: !!o.randomChar, ...(charPool.length ? { charPool } : {}) });
}

// Every random draw inside one action uses that action's rng, so a seeded game replays exactly. Actions run to the end
// synchronously, so the draw is set for exactly one action.
let draw = Math.random;
export function act(s, id, a, rng = Math.random) {
  draw = rng;
  try { return dispatch(s, id, a, rng); } finally { draw = Math.random; }
}

// ---------- the action dispatcher ----------
function dispatch(s, id, a, rng) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not on this team.");
  const isHost = s.host === id, c = s.cfg, m = s.m;
  switch (a?.type) {
    case "mission": {
      if (!isHost) fail("Only the host chooses the mission.");
      if (!["lobby", "won", "lost"].includes(s.phase)) fail("Finish or abandon the current mission first.");
      if (!MISSIONS.some((x) => x.n === Number(a.n))) fail("Unknown mission.");
      s.mission = Number(a.n); return;
    }
    case "wish": {
      if (!["lobby", "won", "lost"].includes(s.phase)) fail("Suggest a mission between games.");
      const n = Number(a.n);
      if (a.n != null && !MISSIONS.some((x) => x.n === n)) fail("Unknown mission.");
      p.wish = a.n == null || p.wish === n ? null : n; return;
    }
    case "opts": {
      if (!isHost) fail("Only the host changes the room options.");
      if (!["lobby", "won", "lost"].includes(s.phase)) fail("Change options between missions.");
      const o = (s.opts ??= { randomChar: false, charPool: Object.keys(CHARACTERS), equip: "all" });
      if (a.randomChar != null) o.randomChar = !!a.randomChar;
      if (Array.isArray(a.charPool)) { const ok = [...new Set(a.charPool.filter((k) => CHARACTERS[k]))]; if (!ok.length) fail("Keep at least one ability in the pool."); o.charPool = ok; }
      if (a.equip === "all" || a.equip === "starter") o.equip = a.equip;
      return;
    }
    case "start": {
      if (!isHost) fail("Only the host can start.");
      if (s.phase !== "lobby") fail("Start the next mission from the lobby.");
      if (s.players.length < 2) fail("Bomb Busters needs 2 to 5 experts.");
      s.captain = s.captain == null ? Math.floor(rng() * s.players.length) : (s.captain + 1) % s.players.length;
      return startMission(s, rng);
    }
    case "abandon": {
      if (!isHost || !["pick", "setup", "play"].includes(s.phase)) fail("Nothing to abandon.");
      lose(s, "abandoned"); return;
    }
    case "timeout": {
      if (s.phase === "play" && m.timerEnd && Date.now() >= m.timerEnd - 1500) return lose(s, "timer");
      fail("The timer has not run out.");
    }
  }
  if (s.phase === "pick") return pickAction(s, pi, a, rng);
  if (s.phase === "setup") return setupAction(s, pi, a);
  if (s.phase !== "play") fail("No mission is running.");
  if (m.timerEnd && Date.now() > m.timerEnd) return lose(s, "timer");
  if (s.pending) return pendingAction(s, pi, a, rng);
  // Any-time actions.
  if (a?.type === "equip" && EQUIPMENT[String(a.id)]?.when === "any") return useEquipment(s, pi, a, rng);
  if (a?.type === "char" && (a.use === "walkie" || a.use === "radar")) return charAction(s, pi, a);
  if (a?.type === "swapC") return swapConstraint(s, pi, rng);
  if (a?.type === "replaceC") {
    if (c.constraints !== "captain" || pi !== s.captain) fail("Only the captain may replace the constraint.");
    if (!m.fresh) fail("Replace the constraint at the start of a turn.");
    if (!m.cdeck.length) fail("The constraint deck is empty.");
    m.visible = m.cdeck.shift(); ev(s, { t: "cVisible", c: m.visible, by: pi }); return;
  }
  if (a?.type === "snip" && c.freeOrder) {
    if (s.turn != null) fail("Someone is already cutting.");
    if (!live(p).length) fail("You have no wires left.");
    if (s.players.length > 2 && m.lastActor === pi) fail("You cannot take two turns in a row.");
    s.turn = pi; ev(s, { t: "snip", by: pi }); beginTurn(s, rng); return;
  }
  if (s.turn !== pi) fail("It is not your turn.");
  switch (a?.type) {
    case "dual": prepTurn(s, pi, a); return dualCut(s, pi, a);
    case "solo": prepTurn(s, pi, a); return soloCut(s, pi, a);
    case "reveal": {
      if (!canRevealNow(s, pi)) fail(c.redSpecial ? "Use the special action to cut the 3 red wires." : "You can only reveal when every wire you have left is red.");
      ev(s, { t: "reveal", by: pi });
      for (const t of live(p)) cutTile(s, t, pi);
      afterCuts(s); return endTurn(s, pi, { ok: null });
    }
    case "special": return special(s, pi, a);
    case "equip": return useEquipment(s, pi, a, rng);
    case "char": return charAction(s, pi, a);
    case "skip": return skipTurn(s, pi);
    case "lack": return lackValue(s, pi, a);
    case "decline": {
      if (!c.volunteers || !m.force) fail("Nothing to decline.");
      ev(s, { t: "decline", by: pi }); if (mistake(s, pi)) return; return endTurn(s, pi, { ok: "skip" });
    }
    case "accuse": return accuse(s, pi, a);
  }
  fail("Unknown action.");
}

function charAction(s, pi, a) {
  const c = s.cfg, p = s.players[pi];
  if (c.constraints === "weakest" && !s.m.revealed) fail("Personal equipment is off until the weakest link is found.");
  if (hasC(s, pi, "G")) fail("Your constraint (G): no personal equipment.");
  if (c.careless && pi === s.captain) fail("Captain Careless has no personal equipment.");
  if (p.charUsed) fail("Your personal equipment is already used this mission.");
  if (a.use === "walkie") { if (p.char !== "walkie") fail("You do not have the Walkie-Talkies."); return startWalkie(s, pi, a, () => { p.charUsed = true; ev(s, { t: "charUse", by: pi, k: "walkie" }); }); }
  if (a.use === "radar") {
    if (p.char !== "radar") fail("You do not have the General Radar.");
    const v = Number(a.value); if (!(v >= 1 && v <= 12)) fail("Name a number 1–12.");
    p.charUsed = true; s.radar = { v, has: s.players.map((q) => live(q).some((t) => t.kind === "blue" && t.n === v && !t.x)) };
    ev(s, { t: "charUse", by: pi, k: "radar", radar: s.radar }); return;
  }
  fail("Use that during a Dual Cut.");
}
function swapConstraint(s, pi, rng) {
  const c = s.cfg, m = s.m;
  if (c.constraints !== "shift") fail("Not on this mission.");
  const slot = m.ring.find((r) => r.pi === pi); if (!slot) fail("You have no constraint.");
  if (!m.spare.length) fail("No constraint cards left.");
  const k = Math.floor(rng() * m.spare.length); const old = slot.c; slot.c = m.spare.splice(k, 1)[0]; syncRing(s);
  ev(s, { t: "swapC", by: pi, from: old, to: slot.c });
  mistake(s, pi);
}
function skipRule(s, pi) {
  const c = s.cfg, m = s.m, p = s.players[pi];
  if (c.calc) return 1;
  if (c.constraints === "weakest" && pi === m.weakest && !m.revealed) return canPlay(s, pi) ? null : 2;
  if (["captain", "rotate", "paired", "shift"].includes(c.constraints)) return canPlay(s, pi) ? null : 0;
  if (c.pickNumber) return known(p).some((t) => m.up.includes(value(t))) ? null : 0;
  if (c.handme) return known(p).some((t) => p.numbers.some((x) => x.up && x.v === value(t))) ? null : 1;
  if (c.nano === "line") { const reach = m.line.filter((v, i) => (i - m.idx) * m.dir >= 0 && !m.lineDown.includes(v)); return reach.some((v, k) => known(p).some((t) => value(t) === v) || (k === 0 && false)) && canPlayNano(s, pi) ? null : 1; }
  if (c.oxygen) return canPlay(s, pi) ? null : 1;
  if (c.flip === "captain" && pi !== s.captain) return canPlay(s, pi, { noFlip: true }) ? null : 1;
  if (c.tripwires) return live(p).every((t) => t.trip || isRedish(s, t)) ? 0 : null;
  // Nothing you may legally cut this turn (order rules, constraints): pass without penalty.
  return canPlay(s, pi) ? null : 0;
}
const canPlayNano = (s, pi) => { const m = s.m, p = s.players[pi]; const here = m.line[m.idx]; return (!m.lineDown.includes(here) && known(p).some((t) => value(t) === here)) || m.line.some((v, i) => (i - m.idx) * m.dir > 0 && !m.lineDown.includes(v) && known(p).some((t) => value(t) === v)); };
function skipTurn(s, pi) {
  const k = skipRule(s, pi);
  if (k == null) fail("You can still play this turn.");
  ev(s, { t: "skip", by: pi, k });
  if (s.cfg.nano === "line") s.m.dir = -s.m.dir;
  if (k && mistake(s, pi, k)) return;
  return endTurn(s, pi, { ok: "skip" });
}
function lackValue(s, pi, a) {
  const m = s.m, p = s.players[pi];
  if (!m.force || m.force.pi !== pi) fail("Nothing to answer.");
  if (known(p).some((t) => value(t) === m.force.v)) fail(`You have a ${m.force.v} — cut it.`);
  const f = findTile(s, a.tile); if (!f || f.pi !== pi || f.t.cut) fail("Choose one of your wires to reveal.");
  addTag(s, pi, f.t, { k: "v", v: String(value(f.t)) });
  ev(s, { t: "lack", by: pi, v: m.force.v, id: f.t.id });
  if (mistake(s, pi)) return;
  return endTurn(s, pi, { ok: "skip" });
}
function accuse(s, pi, a) {
  const m = s.m;
  if (s.cfg.constraints !== "weakest" || m.revealed) fail("Not available.");
  if (!m.fresh) fail("Accuse at the start of your turn.");
  if (pi === m.weakest) fail("You cannot accuse yourself.");
  const who = Number(a.who), L = String(a.letter);
  m.fresh = false;
  const right_ = who === m.weakest && s.players[who].constraint === L;
  ev(s, { t: "accuse", by: pi, who, letter: L, right: right_ });
  if (right_) { m.revealed = true; for (const q of s.players) q.constraint = null; return; }
  mistake(s, pi);
}

function pendingAction(s, pi, a, rng) {
  const pd = s.pending, c = s.cfg, m = s.m;
  if (pd.type === "volunteer") {
    if (a.type === "snip") {
      const q = s.players[pi]; if (!live(q).length) fail("You have no wires left.");
      s.pending = null; ev(s, { t: "snip", by: pi, v: pd.v });
      if (canRevealNow(s, pi)) { m.force = { v: pd.v, pi }; s.turn = pi; return; }
      if (!known(q).some((t) => value(t) === pd.v)) { ev(s, { t: "noValue", by: pi, v: pd.v }); if (mistake(s, pi)) return; s.turn = pi; return endTurn(s, pi, { ok: "skip" }); }
      m.force = { v: pd.v, pi }; s.turn = pi; return;
    }
    if (a.type === "designate") { if (pi !== pd.by) fail("Only the captain picks."); return designate(s, a); }
    fail("Waiting for a volunteer.");
  }
  if (pi !== pd.by) fail("Waiting for another expert.");
  switch (pd.type) {
    case "designate": if (a.type !== "designate") fail("Choose who must cut."); return designate(s, a);
    case "walkie": if (a.type !== "walkieGive") fail("Choose a wire to give back."); return finishWalkie(s, pi, a);
    case "chooseCut": {
      if (a.type !== "chooseCut") fail("Choose which of your wires is cut.");
      if (!pd.ids.includes(String(a.id)) && !pd.ids.includes(a.id)) fail("Choose one of the matching wires.");
      const hit = findTile(s, a.id), own = findTile(s, pd.own);
      s.pending = null;
      ev(s, { t: "chosenCut", by: pi, id: hit.t.id });
      return dualHit(s, pd.actor, hit, own, pi, pd.a);
    }
    case "guess": {
      if (a.type !== "guess") fail("Put one of your number cards face down.");
      const v = Number(a.card), h = s.players[pi].hand; if (!h.includes(v)) fail("Choose one of your number cards.");
      h.splice(h.indexOf(v), 1); m.guess = { v, from: pi }; s.pending = null; ev(s, { t: "guess", by: pi }); return;
    }
    case "give": {
      if (a.type !== "give") fail("Give one of your number cards to a teammate.");
      const v = Number(a.card), to = Number(a.to), mine = s.players[pi].numbers, k = mine.findIndex((x) => x.v === v && x.up);
      if (k < 0) fail("Choose one of your face-up number cards."); if (!(to >= 0) || to === pi || !s.players[to]) fail("Choose a teammate.");
      s.players[to].numbers.push(mine.splice(k, 1)[0]); ev(s, { t: "give", by: pi, to, v });
      s.pending = null; m.gave = true; return finishTurn(s, pd.then.pi, pd.then.r);
    }
    case "seqEnd": {
      if (a.type !== "seqEnd") fail("Choose which end the arrow goes to.");
      m.palm.end = a.end === "R" ? "R" : "L"; s.pending = null; ev(s, { t: "seqEnd", by: pi, end: m.palm.end });
      return finishTurn(s, pd.then.pi, pd.then.r);
    }
    case "draft": {
      if (a.type !== "draftPick") fail("Choose an info token.");
      const k = Number(a.i), v = m.draft.tokens[k]; if (v == null) fail("Choose an info token.");
      m.draft.tokens.splice(k, 1);
      const q = s.players[pi], t = known(q).find((w) => value(w) === v && !w.tags.length);
      if (t) addTag(s, pi, t, { k: "v", v: String(v) }); else q.side.push({ k: "v", v: String(v) });
      ev(s, { t: "draftPick", by: pi, v, beside: !t });
      m.draft.order.shift();
      if (m.draft.order.length && m.draft.tokens.length) { s.pending = { ...pd, by: m.draft.order[0] }; return; }
      s.pending = null; return finishTurn(s, pd.then.pi, pd.then.r);
    }
    case "shift": {
      if (a.type !== "shift") fail("Choose how to shift the constraints.");
      const d = Number(a.dir);
      if (d === 1 || d === -1) { const cs = m.ring.map((r) => r.c); m.ring.forEach((r, i) => { r.c = cs[(i - d + cs.length) % cs.length]; }); syncRing(s); }
      ev(s, { t: "shift", dir: d }); s.pending = null; return beginTurn(s, rng);
    }
  }
  fail("Unknown response.");
}
function designate(s, a) {
  const m = s.m, pd = s.pending, to = Number(a.to);
  if (!(to >= 0) || !s.players[to] || !live(s.players[to]).length) fail("Choose an expert who still has wires.");
  s.pending = null; m.force = { v: pd.v, pi: to }; s.turn = to; m.fresh = true;
  ev(s, { t: "designate", by: pd.by, to, v: pd.v });
}

function pickAction(s, pi, a, rng) {
  const pd = s.pending, m = s.m;
  if (!pd || pi !== pd.by) fail("Waiting for another expert to choose.");
  if (pd.type === "pickC") {
    if (a.type !== "pickC" || !pd.options.includes(a.letter)) fail("Choose one of the constraint cards.");
    s.players[pi].constraint = a.letter; ev(s, { t: "pickC", by: pi, c: a.letter });
    s.queue.shift();
    const options = pd.options.filter((x) => x !== a.letter);
    if (s.queue.length) { s.pending = { type: "pickC", by: s.queue[0], options }; return; }
    s.pending = null; return goSetup(s, rng);
  }
  if (pd.type === "pickEnd") {
    if (a.type !== "pickEnd") fail("Choose where the arrow starts.");
    m.palm.end = a.end === "R" ? "R" : "L"; ev(s, { t: "seqEnd", by: pi, end: m.palm.end });
    s.pending = null; return goSetup(s, rng);
  }
}

function setupAction(s, pi, a) {
  const c = s.cfg, p = s.players[pi];
  const queueIndex = s.queue.indexOf(pi);
  if (queueIndex === -1) fail("You have no setup tokens left to place.");
  if (a?.type !== "info") fail("Place your setup info token first.");
  if (c.info === "negative") {
    const v = a.value === "Y" ? "Y" : Number(a.value);
    if (!missingValues(s, pi).includes(v)) fail("Choose a value you do NOT have.");
    if (p.side.some((x) => x.v === String(v))) fail("You already showed that value.");
    p.side.push({ k: "not", v: String(v) }); ev(s, { t: "info", by: pi, v, neg: true });
  } else if (c.info === "false2" || (c.rhett && pi === s.m.rhett)) {
    const f = findTile(s, a.tile), v = Number(a.value);
    if (!f || f.pi !== pi || f.t.cut || f.t.kind === "red" || f.t.tags.length) fail("Choose one of your wires (not red, without a token).");
    if (!(v >= 1 && v <= 12) || value(f.t) === v) fail("The token must show a value that does NOT match the wire.");
    f.t.tags.push({ k: "not", v: String(v) }); ev(s, { t: "info", by: pi, v, fake: true });
  } else {
    const f = findTile(s, a.tile);
    if (!f || f.pi !== pi || f.t.kind !== "blue" || f.t.tags.length || f.t.x || f.t.flip) fail("Choose one of your own blue wires.");
    const t = f.t;
    if (c.info === "evenodd") addTag(s, pi, t, { k: "eo", v: t.n % 2 ? "odd" : "even" });
    else if (c.info === "count") addTag(s, pi, t, { k: "cnt", v: String(p.stands[f.si].filter((w) => value(w) === t.n).length) });
    else addTag(s, pi, t, { k: "v", v: String(t.n) });
    ev(s, { t: "info", by: pi, v: c.info === "evenodd" ? (t.n % 2 ? "odd" : "even") : t.n, setup: true, beside: !!c.blackest });
  }
  p.setupLeft--;
  if (p.setupLeft <= 0) s.queue.splice(queueIndex, 1);
  if (!s.queue.length) goPlay(s);
}

// ---------- chat rule (mission 25) ----------
const NUMBER_WORDS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b|\d/i;
export function chatPenalty(s, id, text) {
  if (s.phase !== "play" || !s.cfg?.noSpeak || !NUMBER_WORDS.test(text)) return false;
  const pi = s.players.findIndex((p) => p.id === id);
  ev(s, { t: "spoke", by: pi }); mistake(s, pi); return true;
}

// ---------- view ----------
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), done = missionEnded(s), c = s.cfg, m = s.m ?? {};
  const show = (t, mine) => {
    const vis = done || t.cut || (mine ? !t.flip : t.flip);
    const base = { id: t.id, cut: t.cut, tags: t.tags ?? [], x: t.x, flip: t.flip, pin: t.pin, trip: c?.tripwires && t.trip && !mine ? undefined : t.trip };
    return vis ? { ...base, kind: t.kind, n: t.n, v: t.v } : { ...base, kind: null };
  };
  const pub = {};
  if (c) {
    const keep = ["timerEnd", "asRed", "seq", "palm", "visible", "noble", "done", "up", "down", "avail", "line", "lineDown", "idx", "dir", "oxy", "reserve", "carry", "ch", "ch8", "roulette", "pairs", "revealed", "rookie", "rhett", "lastActor", "card", "force", "round", "fresh"];
    for (const k of keep) if (m[k] !== undefined) pub[k] = m[k];
    if (m.nano) pub.nano = { pos: m.nano.pos, dir: m.nano.dir, count: m.nano.wires?.length };
    if (m.eqDeck) pub.eqDeck = m.eqDeck.length;
    if (m.nobleDeck) pub.nobleDeck = m.nobleDeck.length;
    if (m.cdeck) pub.cdeck = m.cdeck.length;
    if (m.spare) pub.spare = m.spare.length;
    if (m.ring) pub.ring = m.ring;
    if (m.draft) pub.draft = { tokens: m.draft.tokens };
    if (m.deck && c.guessing) pub.deck = m.deck.length;
    if (m.guess) pub.guess = { from: m.guess.from, v: m.guess.from === you ? m.guess.v : null };
    if (c.constraints === "weakest") pub.weakest = done || m.revealed || you === m.weakest ? m.weakest : null;
  }
  return {
    code: s.code, phase: s.phase, mission: s.mission, missions: MISSIONS.map(({ n, name, level, brief, red, yel, blue, eq, unavailable, min, provisional }) => ({ n, name, level, brief, red, yel, blue, eq, unavailable, min, provisional })),
    equipmentInfo: EQUIPMENT, characters: CHARACTERS, constraintsInfo: CONSTRAINTS, challengesInfo: CHALLENGES,
    cfg: c, opts: s.opts ?? { randomChar: false, charPool: Object.keys(CHARACTERS), equip: "all" }, you, isHost: s.host === id, captain: s.captain, turn: s.turn, queue: s.queue, mistakes: s.mistakes, maxMistakes: s.maxMistakes,
    markers: c?.blackest && !done ? [] : s.markers, validated: c?.blackest && !done ? [] : s.validated,
    equipment: s.equipment.map((e) => (e.state === "hidden" ? { id: null, state: "hidden" } : e)), labels: s.labels, radar: s.radar, stabilized: s.stabilized,
    record: s.record, result: s.result, seq: s.seq, events: s.events, pending: s.pending ? { ...s.pending, then: undefined } : null, m: pub,
    players: s.players.map((p, i) => ({
      name: p.name, color: p.color, kind: p.kind, online: online.includes(p.id), host: p.id === s.host, wish: p.wish ?? null,
      char: c?.constraints === "weakest" && !m.revealed && !done && i !== you ? "hidden" : p.char, charUsed: p.charUsed,
      constraint: c?.constraints === "weakest" && !m.revealed && i !== you && !done ? (p.constraint ? "?" : null) : p.constraint, cOff: p.cOff,
      side: p.side ?? [], oxygen: p.oxygen, numbers: p.numbers ?? [], hand: i === you ? p.hand ?? [] : null, handCount: p.hand?.length ?? 0, setupLeft: p.setupLeft,
      left: live(p).length, stands: p.stands.map((st) => st.map((t) => show(t, i === you))),
    })),
  };
}

// Party stats: the team wins or loses together, and a won mission's number is the furthest the team got. A mission the
// host abandons does not count.
export function result(s) {
  if (!s.result || s.result.why === "abandoned") return null;
  const { won, mission = s.cfg?.n ?? s.mission } = s.result;
  return { kind: "coop", mode: null, players: s.players.map((p) => p.id), success: won, reached: won ? mission : 0, unit: "mission", goal: 0, of: 0 };
}
