// Bots play through the same movesFor/act path as people. They search with the stacks the table has
// seen being built (a player remembers who is hiding under each doll), never the opponent's plans.
import { LINES, movesFor } from "./engine.js";

const ERR = { normal: 0.22, hard: 0.03 };
const DEPTH = { normal: 2, hard: 3 };
const WIN = 10000;
const LINE_W = [0, 1, 7, 45, 0];
const tos = (st) => st[st.length - 1];

export const botToMove = (s) => s.phase === "play" && !!s.players[s.turn]?.bot;

function make(s, p, [kind, i, to]) {
  const pc = kind === "r" ? s.res[p][i].pop() : s.cells[i].pop();
  s.cells[to].push(pc);
  return pc;
}
function unmake(s, p, [kind, i, to], pc) {
  s.cells[to].pop();
  (kind === "r" ? s.res[p][i] : s.cells[i]).push(pc);
}

// The mover wins if the move completes its own line, even when lifting a doll also exposes the opponent's.
function winner(s, p) {
  let theirs = false;
  for (const l of LINES) {
    const o = tos(s.cells[l[0]])?.p;
    if (o == null) continue;
    if (l.every((c) => tos(s.cells[c])?.p === o)) { if (o === p) return p; theirs = true; }
  }
  return theirs ? 1 - p : null;
}

function evaluate(s, p) {
  let v = 0;
  for (const l of LINES) {
    let a = 0, b = 0;
    for (const c of l) { const t = tos(s.cells[c]); if (t) t.p === p ? a++ : b++; }
    if (!b) v += LINE_W[a]; else if (!a) v -= LINE_W[b];
  }
  for (const c of [5, 6, 9, 10]) { const t = tos(s.cells[c]); if (t) v += t.p === p ? 1.5 : -1.5; }
  for (const c of s.cells) { const t = tos(c); if (t) v += (t.p === p ? 0.3 : -0.3) * t.s; }
  return v;
}

function search(s, p, depth, alpha, beta) {
  const ms = movesFor(s, p);
  if (!ms.length) return evaluate(s, p);
  let order = ms;
  if (depth >= 2) {
    order = ms.map((m) => { const pc = make(s, p, m); const k = evaluate(s, p); unmake(s, p, m, pc); return [k, m]; })
      .sort((x, y) => y[0] - x[0]).map((x) => x[1]);
  }
  let best = -Infinity;
  for (const m of order) {
    const pc = make(s, p, m), w = winner(s, p);
    const v = w != null ? (w === p ? WIN + depth : -WIN - depth) : depth === 1 ? evaluate(s, p) : -search(s, 1 - p, depth - 1, -beta, -alpha);
    unmake(s, p, m, pc);
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function bestMoves(s, p, depth, rng) {
  let best = -Infinity, top = [];
  for (const m of movesFor(s, p).sort(() => rng() - 0.5)) {
    const pc = make(s, p, m), w = winner(s, p);
    const v = w != null ? (w === p ? WIN + depth : -WIN - depth) : -search(s, 1 - p, depth - 1, -Infinity, -(best - 0.01));
    unmake(s, p, m, pc);
    if (v > best + 1e-9) { best = v; top = [m]; } else if (Math.abs(v - best) <= 1e-9) top.push(m);
  }
  return top;
}

export function botMove(s, seat, rng = Math.random) {
  const level = s.players[seat].bot in ERR ? s.players[seat].bot : "normal";
  const pool = rng() < ERR[level] ? movesFor(s, seat) : bestMoves(s, seat, DEPTH[level], rng);
  const m = pool[Math.floor(rng() * pool.length)];
  return { type: "move", from: [m[0], m[1]], to: m[2] };
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first.
export function botMoves(s, id, level, rng = Math.random) {
  return botToMove(s) && s.players[s.turn].id === id ? [botMove(s, s.turn, rng)] : [];
}
