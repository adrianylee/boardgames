// Toybox Skirmish rules (a tribute to Toy Battle). Two generals, Blue (seat 0) and Red (seat 1).
// The room keeps every hidden thing (reserves, racks, the boxed toys); view() hides what a player may not see.
import { TROOPS, STRENGTHS, COPIES, RACK_MAX, TERRAINS, terrainById, isBase, adjacency } from "../public/terrains.js";

export const SIDES = ["B", "R"];
const other = (p) => 1 - p;
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const T = (s) => terrainById(s.terrain);
const topOf = (s, n) => s.stacks[n]?.at(-1) ?? null;
const str = (v) => (v === "J" ? "J" : Number(v));

export function createRoom(code, name, id) {
  return { code, host: id, players: [{ id, name }], phase: "lobby", terrain: TERRAINS[0].id, randomTerrain: false, baseEffects: true, score: [0, 0], seq: 0, log: [] };
}

export function join(s, name, id) {
  if (s.players.some((p) => p.id === id)) return;
  if (s.players.length >= 2) throw Error("This table already has two generals.");
  s.players.push({ id, name });
}

export function newGame(s, seed = Date.now()) {
  const rnd = rng(seed);
  if (s.randomTerrain) s.terrain = TERRAINS[Math.floor(rnd() * TERRAINS.length)].id;
  const first = Math.floor(rnd() * 2);
  const reserve = [0, 1].map(() => shuffle(STRENGTHS.flatMap((v) => Array(COPIES).fill(v)), rnd));
  const boxed = reserve.map((r) => r.splice(0, 4));
  const rack = [0, 1].map((p) => reserve[p].splice(0, p === first ? 3 : 4));
  Object.assign(s, {
    phase: "play", seed: Math.floor(rnd() * 2 ** 31), first, turn: first, reserve, boxed, rack,
    stacks: Object.fromEntries(Object.keys(T(s).nodes).filter((k) => isBase(T(s).nodes[k])).map((k) => [k, []])),
    medals: [0, 0], regionsTaken: T(s).regions.map(() => null), discard: [], locked: [null, null],
    pending: null, troopQ: [], baseQ: [], winner: null, reason: null, endedBy: null, last: null, log: [],
  });
}

// ---------- placement ----------
function connected(s, p) { // every node reachable from p's H.Q.(s) through bases p occupies
  const t = T(s), adj = adjacency(t), seen = new Set(), q = Object.keys(t.nodes).filter((k) => t.nodes[k].kind === "hq" && t.nodes[k].side === SIDES[p]);
  q.forEach((k) => seen.add(k));
  const reach = new Set();
  while (q.length) {
    const n = q.shift();
    for (const m of adj[n]) {
      reach.add(m);
      if (seen.has(m)) continue;
      seen.add(m);
      if (isBase(t.nodes[m]) && topOf(s, m)?.p === p) q.push(m);
    }
  }
  return reach;
}

const allowedOnSpot = (s, node, v) => !s.baseEffects || !node.allow || node.allow.includes(v);

export function slotsFor(s, p, v) {
  const t = T(s), reach = connected(s, p), out = [];
  for (const [k, node] of Object.entries(t.nodes)) {
    if (!allowedOnSpot(s, node, v)) continue;
    if (node.kind === "hq") { if (node.side !== SIDES[p] && reach.has(k)) out.push(k); continue; }
    if (!reach.has(k) && v !== 4) continue;
    const top = topOf(s, k);
    if (!top || top.p === p || v === "J" || top.v === "J" || (v > top.v)) out.push(k);
  }
  return out;
}

function placeable(s, p) {
  return s.rack[p].some((v, i) => s.locked[p] !== i && slotsFor(s, p, v).length);
}
const canDraw = (s, p) => s.rack[p].length < RACK_MAX && s.reserve[p].length > 0;

function draw(s, p, n) {
  const k = Math.min(n, RACK_MAX - s.rack[p].length, s.reserve[p].length);
  for (let i = 0; i < k; i++) s.rack[p].push(s.reserve[p].pop());
  return k;
}

function note(s, text) { s.log.push({ seq: ++s.seq, text }); if (s.log.length > 40) s.log.shift(); }
const who = (s, p) => s.players[p]?.name ?? SIDES[p];
const tname = (v) => `${TROOPS[v].name} (${v === "J" ? "★" : v})`;

function checkRegions(s, mover) {
  const t = T(s);
  for (const p of [mover, other(mover)]) {
    t.regions.forEach((r, i) => {
      if (s.regionsTaken[i] != null) return;
      const bases = r.ring.filter((k) => isBase(t.nodes[k]));
      if (bases.length && bases.every((k) => topOf(s, k)?.p === p)) {
        s.regionsTaken[i] = p; s.medals[p] += r.medals;
        note(s, `${who(s, p)} takes a region: +${r.medals} medal${r.medals > 1 ? "s" : ""}.`);
      }
    });
  }
  for (const p of [mover, other(mover)]) if (s.medals[p] >= t.objective[SIDES[p]]) return finish(s, p, "medals");
}

function finish(s, p, reason) {
  if (s.phase !== "play") return true;
  s.phase = "over"; s.winner = p; s.reason = reason; s.pending = null; s.troopQ = []; s.baseQ = [];
  s.score[p]++;
  note(s, reason === "hq" ? `${who(s, p)} captures the enemy H.Q.!` : reason === "medals" ? `${who(s, p)} reaches the medal objective!` : `${who(s, p)} wins on medals.`);
  return true;
}

function put(s, p, rackIdx, node) {
  const v = s.rack[p][rackIdx];
  if (v === undefined) throw Error("Pick a toy from your rack.");
  if (s.locked[p] === rackIdx) throw Error("That toy is pinned down this turn.");
  if (!slotsFor(s, p, v).includes(node)) throw Error("That spot is not open to this toy.");
  s.rack[p].splice(rackIdx, 1);
  if (s.locked[p] != null && s.locked[p] > rackIdx) s.locked[p]--;
  const t = T(s), n = t.nodes[node];
  s.last = { seq: s.seq + 1, by: p, v, node };
  note(s, `${who(s, p)} places ${tname(v)}.`);
  if (n.kind === "hq") return finish(s, p, "hq");
  const covered = topOf(s, node);
  s.stacks[node].push({ p, v });
  s.last.covered = covered;
  if (checkRegions(s, p)) return true;
  const shield = s.baseEffects && t.troopEffects === false && n.kind === "sp";
  if (!shield) queueTroop(s, p, v, node);
  if (n.kind === "sp" && s.baseEffects && t.effect !== "none") s.baseQ.push({ kind: t.effect, node, p, placed: node });
  return false;
}

function queueTroop(s, p, v, node) {
  const k = { 1: "draw2", 2: "extra", 3: "smash", 5: "zap", 6: "draw1" }[v];
  if (!k) return;
  s.troopQ.unshift({ kind: k, node, p });
}

// Pull the next effect that actually has something to do; skip the rest silently.
function advance(s) {
  while (s.phase === "play") {
    const e = s.troopQ.shift() ?? s.baseQ.shift();
    if (!e) { s.pending = null; return endTurn(s); }
    if (options(s, e)) { s.pending = e; return; }
  }
}

function options(s, e) {
  const p = e.p, o = other(p), t = T(s), adj = adjacency(t);
  switch (e.kind) {
    case "draw2": case "draw1": case "draw": return canDraw(s, p);
    case "extra": return placeable(s, p);
    case "smash": return adj[e.node].some((k) => isBase(t.nodes[k]) && topOf(s, k)?.p === o);
    case "zap": return s.rack[o].length > 0;
    case "retreat": return s.rack[p].length < RACK_MAX && Object.keys(s.stacks).some((k) => k !== e.placed && topOf(s, k)?.p === p);
    case "erupt": return adj[e.node].some((k) => isBase(t.nodes[k]) && topOf(s, k)?.p === o && adj[k].some((d) => isBase(t.nodes[d])));
    case "revive": return s.rack[p].length < RACK_MAX && s.discard.some((d) => d.p === p);
    case "snipe": return s.rack[o].length > 0;
  }
  return false;
}

function resolve(s, p, a) {
  const e = s.pending, o = other(p), t = T(s), adj = adjacency(t);
  if (a.skip) { note(s, `${who(s, p)} skips the effect.`); s.pending = null; return advance(s); }
  switch (e.kind) {
    case "draw2": draw(s, p, 2); note(s, `${who(s, p)} draws.`); break;
    case "draw1": case "draw": draw(s, p, 1); note(s, `${who(s, p)} draws.`); break;
    case "extra": s.pending = null; if (put(s, p, a.rack, a.node)) return; return advance(s);
    case "smash": {
      if (!adj[e.node].includes(a.node) || topOf(s, a.node)?.p !== o) throw Error("Pick a visible enemy toy next to Clank.");
      const x = s.stacks[a.node].pop(); s.discard.push(x); note(s, `${who(s, p)} knocks ${tname(x.v)} into the discard.`);
      if (checkRegions(s, p)) return; break;
    }
    case "zap": {
      const i = Math.floor(rng(s.seed++)() * s.rack[o].length), [v] = s.rack[o].splice(i, 1);
      if (s.locked[o] != null) s.locked[o] = s.locked[o] === i ? null : s.locked[o] > i ? s.locked[o] - 1 : s.locked[o];
      s.discard.push({ p: o, v }); note(s, `${who(s, p)} zaps ${tname(v)} off ${who(s, o)}'s rack.`); break;
    }
    case "retreat": {
      if (a.node === e.placed || topOf(s, a.node)?.p !== p) throw Error("Pick one of your other visible toys.");
      const x = s.stacks[a.node].pop(); s.rack[p].push(x.v); note(s, `${who(s, p)} pulls ${tname(x.v)} back to the rack.`);
      if (checkRegions(s, p)) return; break;
    }
    case "erupt": {
      if (!adj[e.node].includes(a.node) || topOf(s, a.node)?.p !== o) throw Error("Pick a visible enemy toy next to the volcano.");
      if (!adj[a.node].includes(a.to) || !isBase(t.nodes[a.to])) throw Error("Move it to a base next to where it stands.");
      const x = s.stacks[a.node].pop(); s.stacks[a.to].push(x); note(s, `${who(s, p)} blasts ${tname(x.v)} to a new base.`);
      if (checkRegions(s, p)) return; break;
    }
    case "revive": {
      const i = s.discard.findIndex((d) => d.p === p && String(d.v) === String(a.v));
      if (i < 0) throw Error("Pick one of your toys in the discard.");
      const [x] = s.discard.splice(i, 1); s.rack[p].push(x.v); note(s, `${who(s, p)} revives ${tname(x.v)}.`); break;
    }
    case "snipe": {
      if (!Number.isInteger(a.rack) || a.rack < 0 || a.rack >= s.rack[o].length) throw Error("Point at a toy on their rack.");
      s.locked[o] = a.rack; note(s, `${who(s, p)} pins down one of ${who(s, o)}'s toys.`); break;
    }
  }
  s.pending = null;
  advance(s);
}

function endTurn(s) {
  const p = s.turn;
  if (s.locked[p] != null) s.locked[p] = null; // the pinned toy stands back up at the end of its owner's turn
  s.turn = other(p);
  startTurn(s);
}

function startTurn(s) {
  const p = s.turn;
  if (canDraw(s, p) || placeable(s, p)) return;
  // A general who can neither draw nor place ends the game; medals decide, and that general loses a tie.
  s.endedBy = p;
  const w = s.medals[p] > s.medals[other(p)] ? p : other(p);
  note(s, `${who(s, p)} cannot draw or place. The game ends.`);
  finish(s, w, "stalled");
}

export function act(s, id, a) {
  const me = s.players.findIndex((p) => p.id === id);
  if (me < 0) throw Error("You are not seated at this table.");
  if (a?.type === "setup") {
    if (s.host !== id) throw Error("Only the host sets up the table.");
    if (s.phase === "play") throw Error("A game is already running.");
    if (a.lobby) { s.phase = "lobby"; return; }
    if (a.terrain !== undefined) { if (!TERRAINS.some((t) => t.id === a.terrain)) throw Error("Unknown Terrain."); s.terrain = a.terrain; s.randomTerrain = false; }
    if (a.random !== undefined) s.randomTerrain = !!a.random;
    if (a.baseEffects !== undefined) s.baseEffects = !!a.baseEffects;
    return;
  }
  if (a?.type === "start") {
    if (s.phase === "play") throw Error("A game is already running.");
    if (s.players.length < 2) throw Error("Waiting for a second general.");
    newGame(s, a.seed);
    return;
  }
  if (s.phase !== "play") throw Error("The game is not running.");
  if (me !== s.turn) throw Error("It is not your turn.");
  if (a?.type === "effect") {
    if (!s.pending) throw Error("There is no effect to resolve.");
    return resolve(s, me, a);
  }
  if (s.pending) throw Error("Finish the current effect first.");
  if (a?.type === "draw") {
    if (!canDraw(s, me)) throw Error(s.rack[me].length >= RACK_MAX ? "Your rack is full." : "Your reserve is empty.");
    const n = draw(s, me, 2); note(s, `${who(s, me)} draws ${n}.`);
    s.last = { seq: s.seq, by: me, drew: n };
    return endTurn(s);
  }
  if (a?.type === "place") {
    if (!Number.isInteger(a.rack) || typeof a.node !== "string") throw Error("Bad move.");
    if (put(s, me, a.rack, a.node)) return;
    return advance(s);
  }
  throw Error("Unknown action.");
}

export const waitingOn = (s) => (s.phase === "play" ? s.players[s.turn]?.id ?? null : null);

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id);
  const base = {
    code: s.code, phase: s.phase, you, isHost: s.host === id, score: s.score, terrain: s.terrain, randomTerrain: s.randomTerrain, baseEffects: s.baseEffects,
    players: s.players.map((p, i) => ({ name: p.name, side: SIDES[i], online: online.includes(p.id) })),
    log: s.log.slice(-14),
  };
  if (s.phase === "lobby") return base;
  return {
    ...base, turn: s.turn, first: s.first, winner: s.winner, reason: s.reason, endedBy: s.endedBy,
    stacks: s.stacks, medals: s.medals, regionsTaken: s.regionsTaken, discard: s.discard,
    reserve: s.reserve.map((r) => r.length), rackCount: s.rack.map((r) => r.length),
    rack: you >= 0 ? s.rack[you] : null, locked: s.locked.map((l, i) => (l == null ? null : i === you ? l : true)),
    pending: s.pending && { kind: s.pending.kind, node: s.pending.node, placed: s.pending.placed },
    slots: you === s.turn && s.phase === "play" ? (s.rack[you] ?? []).map((v, i) => (s.locked[you] === i ? [] : slotsFor(s, you, v))) : null,
    canDraw: you === s.turn && s.phase === "play" && !s.pending && canDraw(s, you),
    last: s.last,
    // After the game, the boxed toys are shown so nobody wonders what was missing.
    boxed: s.phase === "over" ? s.boxed : null,
  };
}

export const _test = { slotsFor, connected, topOf, str };

// Party stats: the engine names the winner when the game ends (H.Q. captured, medals, or a stalled general).
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: i === s.winner ? 1 : 2 })) };
}
