// Shadows in the Forest: real-time rules engine. Geometry (forest, light, movement) lives in the shared map module.
// Phases: lobby -> ready (dark countdown) -> play -> over -> ready ...
// Players send a walking direction; tick() advances the world and decides every freeze, thaw and win.
import { RULES, SH_R, LAMP_R, lampSpeed, makeMap, moveBody, bodyLit } from "../public/shared/map.js";
import { thinkBots } from "./bots.js";

const fail = (m) => { throw Error(m); };
export const SEATS = ["#e8364e", "#2f6df6", "#2e9b4f", "#f59f00", "#8b5cf6"];
export const MAX_PLAYERS = SEATS.length;
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 80) s.events.splice(0, s.events.length - 80); };
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k % SEATS.length] });
const running = (s) => s.phase === "ready" || s.phase === "play";
const between = (s) => s.phase === "lobby" || s.phase === "over";
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [newPlayer(id, name, 0)], seeker: 0, rules: { ...RULES }, map: null, lamp: null, sh: [], t: 0, ready: 0, gather: 0, winner: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (!between(s)) fail("A game is in progress. Join between games.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, s.players.length));
}
export const waitingOn = (s) => (between(s) ? s.host : null);

function start(s, a, rng) {
  const n = s.players.length;
  if (n < 2) fail(`Shadows in the Forest needs 2 to ${MAX_PLAYERS} players.`);
  s.seeker = s.phase === "lobby" ? (a.seeker != null && s.players[Number(a.seeker)] ? Number(a.seeker) : Math.floor(rng() * n)) : (s.seeker + 1) % n;
  const humans = s.players.map((_, i) => i).filter((i) => i !== s.seeker), count = Math.max(s.rules.minShadows, humans.length);
  const owners = Array.from({ length: count }, (_, k) => humans[k] ?? -1);
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [owners[i], owners[j]] = [owners[j], owners[i]]; }
  s.map = makeMap(Math.floor(rng() * 2 ** 31), count, s.rules.obstacles);
  s.sh = s.map.spawns.map((p, k) => ({ id: k, owner: owners[k], x: p.x, z: p.z, ix: 0, iz: 0, frozen: false, thaw: 0, cd: 0, slide: null, moved: false }));
  s.lamp = { x: 0, z: 0, ix: 0, iz: 0, reach: s.rules.reach };
  s.t = 0; s.ready = s.rules.ready; s.gather = 0; s.winner = null; s.phase = "ready";
  ev(s, { t: "start", seeker: s.seeker });
}
function win(s, side) { s.phase = "over"; s.winner = side; s.gather = 0; ev(s, { t: "win", side }); }

export function shove(s, by) {
  const R = s.rules;
  if (s.phase !== "play") fail("Not now.");
  if (by.frozen) fail("Frozen Shadowlings can't shove.");
  if (s.t < by.cd) fail("Catch your breath first!");
  let target = null, best = R.touch;
  for (const o of s.sh) if (o !== by) { const d = gap(o, by); if (d <= best) { best = d; target = o; } }
  if (!target) fail("Nobody in reach to shove.");
  const dx = best > 1e-6 ? (target.x - by.x) / best : 1, dz = best > 1e-6 ? (target.z - by.z) / best : 0;
  target.slide = { dx, dz, left: R.shove };
  by.cd = s.t + R.shoveCd;
  ev(s, { t: "shove", by: by.id, target: target.id, frozen: target.frozen });
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not at this table.");
  const mine = () => (pi === s.seeker ? null : s.sh.find((x) => x.owner === pi));
  switch (a?.type) {
    case "start":
      if (s.host !== id) fail("Only the host can start.");
      if (!between(s)) fail("A game is running.");
      return start(s, a, rng);
    case "input": {
      if (!running(s)) return;
      const e = pi === s.seeker ? s.lamp : mine();
      let x = Number(a.x), z = Number(a.z);
      if (!e || !Number.isFinite(x) || !Number.isFinite(z)) return;
      const m = Math.hypot(x, z);
      if (m > 1) { x /= m; z /= m; }
      e.ix = x; e.iz = z;
      return;
    }
    case "shove": {
      const me = mine();
      if (!me) fail("Only Shadowlings shove.");
      return shove(s, me);
    }
  }
  fail("Unknown action.");
}

// Advances the world by dt seconds. `away` lists the ids of players who are offline: a bot
// minds their Shadowling until they return.
export function tick(s, dt, away = []) {
  if (s.phase === "ready") {
    s.ready -= dt;
    if (s.ready <= 0) { s.ready = 0; s.phase = "play"; ev(s, { t: "go" }); }
    return;
  }
  if (s.phase !== "play") return;
  const R = s.rules, map = s.map, L = s.lamp;
  s.t += dt;
  thinkBots(s, s.sh.filter((x) => !x.frozen && (x.owner < 0 || away.includes(s.players[x.owner].id))));

  if (L.ix || L.iz) Object.assign(L, moveBody(map, L, L.ix * lampSpeed(R) * dt, L.iz * lampSpeed(R) * dt, LAMP_R));
  for (const x of s.sh) {
    const px = x.x, pz = x.z;
    if (x.slide) {
      const step = Math.min(x.slide.left, R.shoveSpeed * dt);
      Object.assign(x, moveBody(map, x, x.slide.dx * step, x.slide.dz * step, SH_R));
      x.slide.left -= step;
      if (x.slide.left <= 1e-6 || gap(x, { x: px, z: pz }) < step * 0.4) x.slide = null;
    } else if (!x.frozen && (x.ix || x.iz)) Object.assign(x, moveBody(map, x, x.ix * R.shadowSpeed * dt, x.iz * R.shadowSpeed * dt, SH_R));
    x.moved = gap(x, { x: px, z: pz }) > 1e-4;
  }

  for (const f of s.sh) {
    if (!f.frozen) continue;
    const helper = s.sh.find((u) => !u.frozen && gap(u, f) <= R.touch);
    f.thaw = helper ? f.thaw + dt : 0;
    if (f.thaw >= R.thaw) { f.frozen = false; f.thaw = 0; ev(s, { t: "thaw", id: f.id, by: helper.id }); }
  }
  const hit = [];
  for (const x of s.sh) if (!x.frozen && bodyLit(map, L, x.x, x.z)) { x.frozen = true; x.thaw = 0; hit.push(x.id); }
  if (hit.length) ev(s, { t: "freeze", ids: hit });
  if (s.sh.every((x) => x.frozen)) return win(s, "seeker");

  let spread = 0;
  for (const a of s.sh) for (const b of s.sh) spread = Math.max(spread, gap(a, b));
  if (spread <= R.gather && s.sh.every((x) => !x.frozen && !x.moved)) {
    if (!s.gather) ev(s, { t: "gather" });
    s.gather += dt;
    if (s.gather >= R.hold) win(s, "shadows");
  } else if (s.gather) { s.gather = 0; ev(s, { t: "scatter" }); }
}

// The Seeker never sees a Shadowling the light has not touched.
const r3 = (v) => Math.round(v * 1000) / 1000;
export function snap(s, id, since = 0) {
  const you = s.players.findIndex((p) => p.id === id), blind = you === s.seeker && running(s);
  return {
    phase: s.phase, t: r3(s.t), ready: r3(s.ready), gather: r3(s.gather), seq: s.seq,
    lamp: s.lamp && { x: r3(s.lamp.x), z: r3(s.lamp.z) },
    sh: s.sh.filter((x) => !blind || x.frozen).map((x) => ({ id: x.id, owner: x.owner, x: r3(x.x), z: r3(x.z), frozen: x.frozen, thaw: r3(x.thaw), cd: r3(Math.max(0, x.cd - s.t)), sliding: !!x.slide })),
    total: s.sh.length, frozenCount: s.sh.filter((x) => x.frozen).length,
    events: s.events.filter((e) => e.seq > since && !(blind && e.t === "shove" && !e.frozen)),
  };
}
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id);
  return {
    ...snap(s, id),
    code: s.code, you, isHost: s.host === id, isSeeker: you === s.seeker && s.phase !== "lobby", seeker: s.seeker, rules: s.rules, map: s.map, winner: s.winner,
    players: s.players.map((p, i) => ({ name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host, role: s.phase === "lobby" ? null : i === s.seeker ? "seeker" : "shadow" })),
  };
}
