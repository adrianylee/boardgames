// Hot Streak bots. A bot sees only what a seated player sees: the public tickets, stacks and runners, plus its own hand.
// Every choice below is picked from a list of legal actions, so a bot can never send an illegal move.
import { MASCOT_TIERS, SIDE_TIERS, addEach } from "./engine.js";

export const ERR = { normal: 0.22, hard: 0.03 };

// Measured over 13,500 races of random play (any table size): how often each lane finished 1st to 4th,
// and how often each side-bet question came up YES. Lanes 1 and 4 swerve off the track more often.
const PLACE = [[0.22, 0.207, 0.248, 0.325], [0.281, 0.269, 0.26, 0.191], [0.28, 0.297, 0.262, 0.161], [0.22, 0.227, 0.23, 0.323]];
const YES = [0.937, 0.659, 0.819, 0.414, 0.44, 0.966, 0.003, 0.016, 0.211, 0.719, 0.427, 0.108];

// Rough value of one racing card to its mascot, in spaces. Every race starts with runners on space 3, facing forward, upright.
function cardGain(c) {
  switch (c.k) {
    case "num": return c.n;
    case "star": return 3;
    case "recover": return 0.5;
    case "fall": case "turn": return -3;
    case "swerve": { const lane = c.m + (c.dir === "R" ? 1 : -1); return lane < 0 || lane > 3 ? -8 : c.n * 0.8 - 0.4; }
    default: return 0;
  }
}

function ticketEV(s, t) {
  let ev;
  if (t.kind === "mascot") ev = PLACE[t.m].slice(0, 3).reduce((v, pr, i) => v + pr * MASCOT_TIERS[t.tier][t.side][i], 0);
  else { const yes = YES[s.sideBet], [right, wrong] = SIDE_TIERS[t.tier][t.side], p = t.yes ? yes : 1 - yes; ev = p * right + (1 - p) * wrong; }
  return t.double ? ev * 2 : ev;
}

function draftOptions(s, seat) {
  const me = s.players[seat], rival = Math.max(...s.players.filter((_, i) => i !== seat).map((p) => p.money));
  const lean = Math.max(-1, Math.min(1, (rival - me.money) / 12)) * 0.35; // trail the leader: lean risky; lead: lean safe
  const out = [];
  s.stacks.forEach((st, stack) => {
    if (!st.tiers.length) return;
    const ticket = (tier, side) => ({ kind: st.kind, m: st.m, yes: st.yes, tier, side });
    const best = (tier) => (tier == null ? 0 : Math.max(ticketEV(s, ticket(tier, "safe")), ticketEV(s, ticket(tier, "risky"))));
    const denial = 0.25 * (best(st.tiers[0]) - best(st.tiers[1]));
    for (const side of ["safe", "risky"]) out.push({ action: { type: "draft", stack, side }, score: ticketEV(s, ticket(st.tiers[0], side)) + denial + (side === "risky" ? lean : -lean) });
  });
  return out;
}

const doubleOptions = (s, seat) => s.players[seat].tickets.map((t, i) => ({ action: { type: "double", ticket: i }, score: ticketEV(s, t) }));

function submitOptions(s, seat) {
  const n = s.players.length, me = s.players[seat], need = addEach(n);
  // Stake per mascot: what my tickets win if it does well, minus a share of what rivals' tickets win.
  const stake = [0, 0, 0, 0];
  s.players.forEach((p, i) => p.tickets.forEach((t) => {
    if (t.kind !== "mascot") return;
    const top = MASCOT_TIERS[t.tier][t.side][0] * (t.double ? 2 : 1) / 10;
    stake[t.m] += i === seat ? top : -0.4 * top / (n - 1);
  }));
  const worth = (c) => cardGain(c) * (c.m == null ? 0 : stake[c.m]);
  const combos = need === 1 ? me.hand.map((c) => [c]) : me.hand.flatMap((a, i) => me.hand.slice(i + 1).map((b) => [a, b]));
  return combos.map((cs) => ({ action: { type: "submit", cards: cs.map((c) => c.id) }, score: cs.reduce((v, c) => v + worth(c), 0) }));
}

export function botSeat(s) {
  if (s.phase === "draft") return s.players[s.draft.order[0]]?.bot ? s.draft.order[0] : -1;
  if (s.phase === "double") return s.players.findIndex((p) => p.bot && p.tickets.length && !p.tickets.some((t) => t.double));
  if (s.phase === "submit") return s.players.findIndex((p) => p.bot && !p.submitted);
  return -1;
}
export const botToMove = (s) => botSeat(s) >= 0;

export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat];
  if (!p?.bot) throw Error("That seat is not a bot.");
  const level = ERR[p.bot] != null ? p.bot : "normal";
  const build = { draft: draftOptions, double: doubleOptions, submit: submitOptions }[s.phase];
  const waiting = s.phase === "draft" ? s.draft.order[0] === seat : s.phase === "double" ? p.tickets.length && !p.tickets.some((t) => t.double) : s.phase === "submit" ? !p.submitted : false;
  if (!build || !waiting) throw Error("That bot has nothing to do.");
  const opts = build(s, seat).sort((a, b) => b.score - a.score);
  if (!opts.length) throw Error("That bot has no legal move.");
  if (opts.length > 1 && rng() < ERR[level]) return opts[rng() < 0.5 ? 1 : 1 + Math.floor(rng() * (opts.length - 1))].action;
  return opts[0].action;
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first.
export function botMoves(s, id, level, rng = Math.random) {
  const seat = s.players.findIndex((p) => p.id === id);
  try { return [botMove(s, seat, rng)]; } catch { return []; }
}
