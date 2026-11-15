// Bomb Busters — authoritative rules engine (cooperative). Pure functions over plain JSON.
import { MISSIONS, EQUIPMENT } from "./missions.js";
export { MISSIONS, EQUIPMENT };
export const SEATS = ["#e5484d", "#e8590c", "#2f6df6", "#8b5cf6", "#2f9e6e"];
export const KINDS = ["owl", "fox", "bear", "hare", "cat"];
const fail = (m) => { throw Error(m); };

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k], kind: KINDS[k], stands: [], charUsed: false });
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 150) s.events.splice(0, s.events.length - 150); };

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", mission: 1, players: [newPlayer(id, name, 0)], captain: null, turn: 0, setupTurn: 0,
    mistakes: 0, maxMistakes: 0, markers: [], equipment: [], validated: [], labels: [], radar: null, stabilized: false,
    record: {}, result: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase === "setup" || s.phase === "play") fail("A mission is in progress. Join between missions.");
  if (s.players.length >= 5) fail("The team is full (5 experts).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken on this team.");
  s.players.push(newPlayer(id, name, s.players.length));
}

// ---------- helpers ----------
export const tiles = (p) => p.stands.flat();
export const live = (p) => tiles(p).filter((t) => !t.cut);
export const value = (t) => (t.kind === "blue" ? t.n : t.kind === "yellow" ? "Y" : "R");
const findTile = (s, id) => {
  for (let pi = 0; pi < s.players.length; pi++) for (let si = 0; si < s.players[pi].stands.length; si++) {
    const i = s.players[pi].stands[si].findIndex((t) => t.id === id);
    if (i >= 0) return { pi, si, i, t: s.players[pi].stands[si][i] };
  }
  return null;
};
const remainingOf = (s, v) => s.players.flatMap(live).filter((t) => value(t) === v);
export const allCut = (s) => s.players.every((p) => !live(p).length);

// ---------- setup ----------
function standsFor(n, pi, captain) { if (n === 2) return 2; if (n === 3) return pi === captain ? 2 : 1; return 1; }
export function startMission(s, rng) {
  const m = MISSIONS.find((x) => x.n === s.mission) ?? fail("Unknown mission.");
  const n = s.players.length;
  const pool = [];
  for (let v = m.blue[0]; v <= m.blue[1]; v++) for (let c = 0; c < 4; c++) pool.push({ kind: "blue", n: v, v });
  s.markers = [];
  for (const [kind, frac] of [["red", 0.5], ["yellow", 0.1]]) {
    const cfg = m[kind]; if (!cfg.of) continue;
    const vals = shuffle(Array.from({ length: 11 }, (_, k) => k + 1), rng).slice(0, cfg.of).map((x) => x + frac);
    for (const v of vals) s.markers.push({ kind, v, sure: cfg.play === cfg.of });
    for (const v of shuffle([...vals], rng).slice(0, cfg.play)) pool.push({ kind, n: null, v });
  }
  shuffle(pool, rng);
  pool.forEach((t, k) => { t.id = "t" + k + Math.floor(rng() * 1e6).toString(36); t.cut = false; t.info = null; });
  for (const p of s.players) { p.stands = []; p.charUsed = false; }
  const order = [];
  for (let k = 0; k < n; k++) { const pi = (s.captain + k) % n; for (let si = 0; si < standsFor(n, pi, s.captain); si++) order.push([pi, si]); }
  for (const [pi] of order) s.players[pi].stands.push([]);
  const counters = order.map(() => 0);
  pool.forEach((t, k) => { const [pi, si] = order[k % order.length]; s.players[pi].stands[si].push(t); counters[k % order.length]++; });
  for (const p of s.players) for (const st of p.stands) st.sort((a, b) => a.v - b.v);
  s.mistakes = 0; s.maxMistakes = n; s.validated = []; s.labels = []; s.radar = null; s.stabilized = false; s.result = null;
  s.equipment = m.equipment ? shuffle(Object.keys(EQUIPMENT).map(Number), rng).slice(0, n).sort((a, b) => a - b).map((k) => ({ n: k, state: "locked" })) : [];
  s.phase = "setup"; s.setupTurn = s.captain; s.turn = s.captain;
  ev(s, { t: "mission", mission: m.n, captain: s.captain });
}

// ---------- turn flow ----------
function nextTurn(s, forced) {
  s.stabilized = false; s.radar = null;
  if (allCut(s)) return win(s);
  const n = s.players.length;
  let k = forced ?? (s.turn + 1) % n;
  for (let tries = 0; tries < n && !live(s.players[k]).length; tries++) k = (k + 1) % n;
  s.turn = k;
  ev(s, { t: "turn", by: k });
}
function win(s) { s.phase = "won"; s.result = { won: true }; s.record[s.mission] = { ...(s.record[s.mission] ?? {}), won: (s.record[s.mission]?.won ?? 0) + 1 }; ev(s, { t: "won" }); }
function lose(s, why, at) { s.phase = "lost"; s.result = { won: false, why }; s.record[s.mission] = { ...(s.record[s.mission] ?? {}), lost: (s.record[s.mission]?.lost ?? 0) + 1 }; ev(s, { t: "boom", why, at }); }
function cutTile(s, t, by) { t.cut = true; ev(s, { t: "cut", by, id: t.id, v: value(t) }); }
function afterCuts(s) {
  for (let v = 1; v <= 12; v++) {
    const total = s.players.flatMap(tiles).filter((t) => t.kind === "blue" && t.n === v);
    const cut = total.filter((t) => t.cut).length;
    if (total.length && cut === total.length && !s.validated.includes(v)) { s.validated.push(v); ev(s, { t: "validated", v }); }
    const eq = s.equipment.find((e) => e.n === v && e.state === "locked");
    if (eq && cut >= 2) { eq.state = "ready"; ev(s, { t: "unlock", n: v }); }
  }
}
function mistake(s, by) {
  if (s.stabilized) { ev(s, { t: "stabilized", by }); return false; }
  s.mistakes++;
  ev(s, { t: "dial", by, mistakes: s.mistakes, left: s.maxMistakes - s.mistakes });
  if (s.mistakes >= s.maxMistakes) { lose(s, "dial"); return true; }
  return false;
}

export const waitingOn = (s) => (s.phase === "setup" ? s.players[s.setupTurn]?.id : s.phase === "play" ? s.players[s.turn]?.id : s.phase !== "lobby" ? s.host : null);

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not on this team.");
  const isHost = s.host === id;
  switch (a?.type) {
    case "mission": {
      if (!isHost) fail("Only the host chooses the mission.");
      if (s.phase === "setup" || s.phase === "play") fail("Finish or abandon the current mission first.");
      if (!MISSIONS.some((m) => m.n === Number(a.n))) fail("Unknown mission.");
      s.mission = Number(a.n); return;
    }
    case "start": {
      if (!isHost) fail("Only the host can start.");
      if (s.phase === "setup" || s.phase === "play") fail("A mission is already running.");
      if (s.players.length < 2) fail("Bomb Busters needs 2 to 5 experts.");
      s.captain = s.captain == null ? Math.floor(rng() * s.players.length) : (s.captain + (s.phase === "lobby" ? 0 : 1)) % s.players.length;
      return startMission(s, rng);
    }
    case "abandon": {
      if (!isHost || (s.phase !== "setup" && s.phase !== "play")) fail("Nothing to abandon.");
      lose(s, "abandoned"); return;
    }
  }
  if (s.phase === "setup") {
    if (a?.type !== "info") fail("Place your setup info token first.");
    if (pi !== s.setupTurn) fail("Wait for your turn to place an info token.");
    const f = findTile(s, a.tile);
    if (!f || f.pi !== pi || f.t.kind !== "blue" || f.t.info) fail("Choose one of your own blue wires.");
    f.t.info = String(f.t.n);
    ev(s, { t: "info", by: pi, id: f.t.id, v: f.t.n, setup: true });
    const n = s.players.length;
    s.setupTurn = (s.setupTurn + 1) % n;
    if (s.setupTurn === s.captain) { s.phase = "play"; s.turn = s.captain; ev(s, { t: "turn", by: s.turn, first: true }); }
    return;
  }
  if (s.phase !== "play") fail("No mission is running.");
  if (pi !== s.turn) fail("It is not your turn.");
  switch (a?.type) {
    case "dual": return dualCut(s, pi, a);
    case "solo": {
      const v = a.value === "Y" ? "Y" : Number(a.value);
      const rem = remainingOf(s, v), mine = rem.filter((t) => live(p).includes(t));
      if (!mine.length || mine.length !== rem.length) fail("Solo cut needs every remaining wire of that value to be in your hand.");
      if (v !== "Y" && mine.length !== 2 && mine.length !== 4) fail("Solo cut takes the last 2 or all 4 wires of a value.");
      ev(s, { t: "solo", by: pi, v });
      for (const t of mine) cutTile(s, t, pi);
      afterCuts(s); return nextTurn(s);
    }
    case "reveal": {
      const l = live(p);
      if (!l.length || l.some((t) => t.kind !== "red")) fail("You can only reveal when every wire you have left is red.");
      ev(s, { t: "reveal", by: pi });
      for (const t of l) cutTile(s, t, pi);
      return nextTurn(s);
    }
    case "equip": return useEquipment(s, pi, a, rng);
  }
  fail("Unknown action.");
}

function dualCut(s, pi, a) {
  const p = s.players[pi], own = findTile(s, a.mine);
  if (!own || own.pi !== pi || own.t.cut) fail("Choose one of your own uncut wires.");
  if (own.t.kind === "red") fail("You cannot name a red wire.");
  const values = [value(own.t)];
  let mode = "single";
  if (a.equip === 10) {
    const two = findTile(s, a.second);
    if (!two || two.pi !== pi || two.t.cut || two.t.kind === "red" || value(two.t) === values[0]) fail("X or Y ray: choose a second, different value from your hand.");
    values.push(value(two.t)); mode = "xray";
  }
  let targets = (a.targets ?? []).map((tid) => findTile(s, tid));
  if (a.equip === 5) {
    const tp = Number(a.player);
    if (!(tp >= 0) || tp === pi || !s.players[tp]) fail("Choose a teammate's stand.");
    targets = live(s.players[tp]).map((t) => findTile(s, t.id)); mode = "super";
  }
  if (!targets.length || targets.some((f) => !f || f.pi === pi || f.t.cut)) fail("Point at a teammate's uncut wire.");
  if (new Set(targets.map((f) => f.pi)).size !== 1) fail("All pointed wires must be in one teammate's stand.");
  if (new Set(targets.map((f) => f.t.id)).size !== targets.length) fail("Point at different wires.");
  const want = mode === "super" ? targets.length : a.equip === 3 ? 3 : a.ability === "double" ? 2 : 1;
  if (targets.length !== want) fail(`Point at ${want} wire${want > 1 ? "s" : ""}.`);
  if (a.ability === "double") { if (p.charUsed) fail("Your Double Detector is already used this mission."); if (a.equip) fail("Use one detector at a time."); p.charUsed = true; mode = "double"; }
  if (a.equip) {
    const eq = s.equipment.find((e) => e.n === a.equip && e.state === "ready");
    if (!eq || ![3, 5, 10].includes(a.equip)) fail("That equipment is not ready.");
    eq.state = "used"; ev(s, { t: "equip", by: pi, n: a.equip });
    if (a.equip === 3) mode = "triple";
  }
  const tp = targets[0].pi;
  ev(s, { t: "point", by: pi, to: tp, ids: targets.map((f) => f.t.id), values, mode });
  const hit = targets.find((f) => values.includes(value(f.t)));
  if (hit) {
    const v = value(hit.t);
    cutTile(s, hit.t, tp);
    const mineTile = value(own.t) === v ? own.t : live(p).find((t) => value(t) === v && t.kind !== "red");
    if (mineTile) cutTile(s, mineTile, pi);
    ev(s, { t: "success", by: pi, to: tp, v });
    afterCuts(s); return nextTurn(s);
  }
  // Failure
  const reds = targets.filter((f) => f.t.kind === "red");
  if (reds.length === targets.length && !s.stabilized) return lose(s, "red", targets[0].t.id);
  const tell = targets.find((f) => f.t.kind !== "red") ?? targets[0];
  tell.t.info = tell.t.kind === "yellow" ? "Y" : tell.t.kind === "red" ? "R" : String(tell.t.n);
  ev(s, { t: "miss", by: pi, to: tp, id: tell.t.id, real: tell.t.info, values });
  if (mistake(s, pi)) return;
  return nextTurn(s);
}

function useEquipment(s, pi, a, rng) {
  const n = Number(a.n), eq = s.equipment.find((e) => e.n === n);
  if (!eq || eq.state !== "ready") fail("That equipment is not ready.");
  if ([3, 5, 10].includes(n)) fail("Use that detector as part of a dual cut.");
  const p = s.players[pi], mineT = (tid) => { const f = findTile(s, tid); if (!f || f.pi !== pi || f.t.cut) fail("Choose your own uncut wire."); return f; };
  switch (n) {
    case 1: case 12: {
      const x = mineT(a.a), y = mineT(a.b);
      if (x.si !== y.si || Math.abs(x.i - y.i) !== 1) fail("Choose two neighbouring wires in the same stand.");
      const same = value(x.t) === value(y.t);
      if ((n === 12) !== same) fail(n === 12 ? "Those wires do not have the same value." : "Those wires have the same value.");
      s.labels.push({ a: x.t.id, b: y.t.id, eq: n === 12 }); break;
    }
    case 2: {
      const x = mineT(a.mine), y = findTile(s, a.target);
      if (!y || y.pi === pi || y.t.cut) fail("Choose a teammate's uncut wire.");
      s.players[pi].stands[x.si][x.i] = y.t; s.players[y.pi].stands[y.si][y.i] = x.t;
      x.t.info = null; y.t.info = null;
      for (const pl of [s.players[pi], s.players[y.pi]]) for (const st of pl.stands) st.sort((m, k) => m.v - k.v);
      s.labels = s.labels.filter((l) => ![x.t.id, y.t.id].includes(l.a) && ![x.t.id, y.t.id].includes(l.b));
      break;
    }
    case 4: { const x = mineT(a.tile); if (x.t.kind !== "blue") fail("Post-it goes on a blue wire."); x.t.info = String(x.t.n); break; }
    case 6: if (!s.mistakes) fail("The dial is already at its start."); s.mistakes--; ev(s, { t: "dial", by: pi, mistakes: s.mistakes, left: s.maxMistakes - s.mistakes, back: true }); break;
    case 7: { let k = 0; for (let j = 0; j < s.players.length && k < 2; j++) { const q = s.players[(pi + j) % s.players.length]; if (q.charUsed) { q.charUsed = false; k++; } } if (!k) fail("No Double Detector has been used yet."); break; }
    case 8: {
      const v = a.value === "Y" ? "Y" : Number(a.value);
      if (v !== "Y" && !(v >= 1 && v <= 12)) fail("Name a value.");
      s.radar = { v, has: s.players.map((q) => live(q).some((t) => value(t) === v)) }; break;
    }
    case 9: s.stabilized = true; break;
    case 11: {
      const nx = Number(a.next);
      if (!(nx >= 0) || nx === pi || !s.players[nx] || !live(s.players[nx]).length) fail("Choose a teammate who still has wires.");
      eq.state = "used"; ev(s, { t: "equip", by: pi, n });
      return nextTurn(s, nx);
    }
    default: fail("Unknown equipment.");
  }
  eq.state = "used";
  ev(s, { t: "equip", by: pi, n, radar: n === 8 ? s.radar : undefined });
}

// ---------- view ----------
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), over = s.phase === "won" || s.phase === "lost";
  const show = (t, mine) => (t.cut || mine || over ? { id: t.id, kind: t.kind, n: t.n, cut: t.cut, info: t.info } : { id: t.id, kind: null, cut: false, info: t.info });
  return {
    code: s.code, phase: s.phase, mission: s.mission, missions: MISSIONS, equipmentInfo: EQUIPMENT, you, isHost: s.host === id,
    captain: s.captain, turn: s.turn, setupTurn: s.setupTurn, mistakes: s.mistakes, maxMistakes: s.maxMistakes, markers: s.markers,
    equipment: s.equipment, validated: s.validated, labels: s.labels, radar: s.radar, stabilized: s.stabilized, record: s.record, result: s.result,
    seq: s.seq, events: s.events,
    players: s.players.map((p, i) => ({ name: p.name, color: p.color, kind: p.kind, charUsed: p.charUsed, online: online.includes(p.id), host: p.id === s.host,
      left: live(p).length, stands: p.stands.map((st) => st.map((t) => show(t, i === you))) })),
  };
}
