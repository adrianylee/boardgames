// Halli Galli: rules engine. Pure. Every clock reading, RTT and random number comes in through `env`,
// so the bell race is decided by plain functions the tests can drive millisecond by millisecond.
const fail = (m) => { throw Error(m); };

export const FRUITS = ["banana", "strawberry", "lime", "plum"];
const PIPS = [1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5]; // per fruit: 5×one, 3×two, 3×three, 2×four, 1×five
export const DECK_SIZE = FRUITS.length * PIPS.length;
export const card = (id) => ({ f: FRUITS[Math.floor(id / PIPS.length)], n: PIPS[id % PIPS.length] });
export const SEATS = ["#d9483b", "#2f7fd6", "#3f9a4d", "#e09a1f", "#8a5ca8", "#1f9c9c"];
export const VARIANTS = {
  classic: { name: "Classic", text: "Play until only one player has cards left in their draw pile." },
  short: { name: "Short & Sweet", text: "With more than two players, the game ends when two are left. Most cards wins." },
  smoothie: { name: "Fruit Smoothie", text: "With more than two players, once two are left the next wrong ring loses the game." },
  salad: { name: "Fruit Salad", text: "Play until everyone agrees to stop. Most cards wins." },
};

// ---------- bell timing ----------
export const COMP_CAP = 150;   // most latency a ring can be forgiven, and the length of the decision window
export const COMP_SHARE = 1;   // share of the measured round trip that is forgiven (see README: why not half)
export const GRACE = 300;      // a ring on the table just covered by a flip still counts for this long
export const FLIP_GAP = 450;   // minimum time between flips; longer than GRACE, so only one covered table can be live
export const LOCK_WIN = 1900;  // no flips or rings while the piles are swept to the winner
export const LOCK_WRONG = 1400; // ... or while penalty cards are paid out

// A seat's round trip is the median of its last RTT_KEEP probes. An average would let one spike (a Wi-Fi hiccup,
// a stalled tab) hand that player most of the cap for the next few bells; the median ignores up to two.
export const RTT_KEEP = 5;
export const pushRtt = (samples, sample) => [...(samples ?? []), Math.min(2000, Math.max(0, Number(sample) || 0))].slice(-RTT_KEEP);
export const rttOf = (samples) => (samples?.length ? [...samples].sort((a, b) => a - b)[Math.floor((samples.length - 1) / 2)] : null);
// A flip takes rtt/2 to reach the player and their ring takes rtt/2 to come back, so the whole round trip is latency.
export const compensation = (rtt) => Math.min(COMP_CAP, Math.max(0, (Number(rtt) || 0) * COMP_SHARE));

// Which table is a ring about? `table` = { version, bumpedBy, flipAt }; `adj` = arrival time minus compensation.
export function ringStanding(table, v, adj) {
  if (v === table.version) return "current";
  if (v === table.version - 1 && table.bumpedBy === "flip" && adj - table.flipAt < GRACE) return "grace";
  return "stale";
}
// The fruit that shows exactly five across the visible top cards, or null.
export function fiveOf(tops) {
  const sum = {};
  for (const id of tops) if (id != null) { const c = card(id); sum[c.f] = (sum[c.f] ?? 0) + c.n; }
  return FRUITS.find((f) => sum[f] === 5) ?? null;
}
// rings: [{ p, adj, fruit }] in arrival order. The earliest correct ring wins; with none, the earliest ring pays.
export function judge(rings) {
  const order = [...rings].sort((a, b) => a.adj - b.adj);
  const best = order.find((r) => r.fruit) ?? order[0];
  return { by: best.p, ok: !!best.fruit, fruit: best.fruit, rings: order.map((r) => ({ p: r.p, ms: Math.round(r.adj - best.adj), ok: !!r.fruit })) };
}

// ---------- helpers ----------
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 60) s.events.splice(0, s.events.length - 60); };
const newPlayer = (id, name) => ({ id, name, draw: [], pile: [], out: false, vote: false });
const tops = (s) => s.players.map((p) => p.pile.at(-1) ?? null);
const alive = (s) => s.players.map((_, i) => i).filter((i) => !s.players[i].out);
function nextAlive(s, from) {
  for (let k = 1; k <= s.players.length; k++) { const i = (from + k) % s.players.length; if (!s.players[i].out) return i; }
  return from;
}
const bump = (s, by) => { s.version++; s.bumpedBy = by; };
function dropOut(s, pi) { s.players[pi].out = true; s.players[pi].vote = false; s.outOrder.push(pi); ev(s, { t: "out", p: pi }); }

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", settings: { variant: "classic" }, players: [newPlayer(id, name)],
    dealer: -1, turn: 0, startCount: 0, duel: false, outOrder: [],
    version: 0, bumpedBy: "bell", flipAt: 0, prevTops: [], bell: null, lockUntil: 0,
    result: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("A game is in progress. Join when the table is back in the lobby.");
  if (s.players.length >= 6) fail("The table is full (6 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name));
}
// Who the table is waiting for: the host in the lobby, the player who must flip during play.
export function waitingOn(s) {
  if (s.phase === "play") return s.players[s.turn].id;
  if (s.phase === "lobby" && s.players.length >= 2) return s.host;
  return null;
}

function start(s, rng) {
  const n = s.players.length;
  if (n < 2) fail("Halli Galli needs at least 2 players.");
  for (const p of s.players) Object.assign(p, { draw: [], pile: [], out: false, vote: false });
  s.dealer = s.dealer < 0 ? Math.floor(rng() * n) : (s.dealer + 1) % n;
  const first = (s.dealer + 1) % n;
  shuffle(Array.from({ length: DECK_SIZE }, (_, i) => i), rng).forEach((c, k) => s.players[(first + k) % n].draw.push(c));
  Object.assign(s, { phase: "play", turn: first, startCount: n, duel: false, outOrder: [], bell: null, lockUntil: 0, flipAt: 0, prevTops: [], result: null });
  bump(s, "bell");
  ev(s, { t: "deal", dealer: s.dealer, first });
}

function finish(s, reason, winners, loser = -1) {
  const live = alive(s).sort((a, b) => (reason === "smoothie" ? (a === loser) - (b === loser) : s.players[b].draw.length - s.players[a].draw.length));
  const ranking = [...live, ...[...s.outOrder].reverse()].map((p) => ({ p, cards: s.players[p].draw.length, out: s.players[p].out, win: winners.includes(p) }));
  s.phase = "over"; s.bell = null; s.lockUntil = 0;
  s.result = { reason, winners, ranking };
  ev(s, { t: "over", reason, winners });
  return true;
}
const mostCards = (s) => { const a = alive(s), max = Math.max(...a.map((i) => s.players[i].draw.length)); return a.filter((i) => s.players[i].draw.length === max); };
function checkEnd(s) {
  const a = alive(s);
  if (a.length <= 1) return finish(s, "last", a);
  if (a.length === 2 && s.startCount > 2) {
    if (s.settings.variant === "short") return finish(s, "short", mostCards(s));
    if (s.settings.variant === "smoothie" && !s.duel) { s.duel = true; ev(s, { t: "duel", ps: a }); }
  }
  if (s.players[s.turn].out) s.turn = nextAlive(s, s.turn);
  return false;
}

function flip(s, me, a, now, env) {
  if (s.phase !== "play") fail("No game is running.");
  let pi = me;
  if (a.seat != null && a.seat !== me) {
    const t = s.players[a.seat];
    if (s.players[me].id !== s.host) fail("Only the host can flip for another player.");
    if (!t || (env.online ?? []).includes(t.id)) fail("That player is here and can flip their own card.");
    pi = a.seat;
  }
  if (pi !== s.turn) fail("It is not your turn to flip.");
  if (s.bell || now < s.lockUntil || now - s.flipAt < FLIP_GAP) return "wait";
  const p = s.players[pi];
  s.prevTops = tops(s);
  const c = p.draw.pop();
  p.pile.push(c);
  bump(s, "flip"); s.flipAt = now;
  ev(s, { t: "flip", p: pi, card: card(c), v: s.version });
  if (!p.draw.length) dropOut(s, pi);
  s.turn = nextAlive(s, pi);
  checkEnd(s);
  return "flipped";
}

function ring(s, pi, a, now, env) {
  if (s.phase !== "play") return "idle";
  const p = s.players[pi];
  if (p.out) return "out";
  if (now < s.lockUntil) return "locked";
  if (s.bell?.rings.some((r) => r.p === pi)) return "dup";
  const adj = now - compensation(env.rtt?.[p.id]);
  const standing = ringStanding(s, a.v, adj);
  if (standing === "stale") return "stale";
  s.bell ??= { closeAt: now + COMP_CAP, rings: [] };
  s.bell.rings.push({ p: pi, adj, fruit: fiveOf(standing === "current" ? tops(s) : s.prevTops) });
  ev(s, { t: "ring", p: pi });
  return "rang";
}

// Closes the decision window once it has run out. Safe to call at any time and any number of times.
export function settleBell(s, now, rng = Math.random) {
  if (s.phase !== "play" || !s.bell || now < s.bell.closeAt) return false;
  const verdict = judge(s.bell.rings), w = s.players[verdict.by];
  s.bell = null;
  bump(s, "bell");
  if (verdict.ok) {
    const won = shuffle(s.players.flatMap((p) => p.pile.splice(0)), rng);
    w.draw.unshift(...won);
    s.turn = verdict.by;
    s.lockUntil = now + LOCK_WIN;
    ev(s, { t: "bell", ...verdict, took: won.length });
    return true;
  }
  if (s.duel) {
    ev(s, { t: "bell", ...verdict, paid: [], lost: true });
    return finish(s, "smoothie", alive(s).filter((i) => i !== verdict.by), verdict.by);
  }
  const paid = [];
  for (let i = nextAlive(s, verdict.by); i !== verdict.by && w.draw.length; i = nextAlive(s, i)) {
    s.players[i].draw.unshift(w.draw.pop());
    paid.push(i);
  }
  s.lockUntil = now + LOCK_WRONG;
  ev(s, { t: "bell", ...verdict, paid });
  if (!w.draw.length) dropOut(s, verdict.by);
  checkEnd(s);
  return true;
}

export function act(s, id, a, env = {}) {
  const now = env.now ?? Date.now(), rng = env.rng ?? Math.random;
  settleBell(s, now, rng);
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not seated at this table.");
  const host = s.host === id;
  switch (a?.type) {
    case "flip": return flip(s, pi, a, now, env);
    case "ring": return ring(s, pi, a, now, env);
    case "settings":
      if (!host) fail("Only the host can change the options.");
      if (s.phase !== "lobby") fail("Options can only change in the lobby.");
      if (!VARIANTS[a.variant]) fail("Unknown variant.");
      s.settings.variant = a.variant;
      return;
    case "kick": {
      if (!host) fail("Only the host can remove players.");
      if (s.phase !== "lobby") fail("Players can only be removed in the lobby.");
      if (!s.players[a.seat] || a.seat === pi) fail("Pick another player to remove.");
      s.players.splice(a.seat, 1);
      s.dealer = -1;
      return;
    }
    case "start":
      if (!host) fail("Only the host can start the game.");
      if (s.phase !== "lobby") fail("A game is already running.");
      return start(s, rng);
    case "voteEnd": {
      if (s.phase !== "play" || s.settings.variant !== "salad") fail("Ending by agreement is the Fruit Salad variant.");
      const p = s.players[pi];
      if (p.out) fail("Only players still in the game can vote.");
      p.vote = !p.vote;
      ev(s, { t: "vote", p: pi, on: p.vote });
      const voters = alive(s).filter((i) => !env.online || env.online.includes(s.players[i].id));
      if (p.vote && voters.every((i) => s.players[i].vote)) finish(s, "salad", mostCards(s));
      return;
    }
    case "again":
      if (!host) fail("Only the host can reopen the lobby.");
      if (s.phase !== "over") fail("The game is not over.");
      s.phase = "lobby";
      for (const p of s.players) Object.assign(p, { draw: [], pile: [], out: false, vote: false });
      s.result = null; s.duel = false; s.outOrder = [];
      bump(s, "bell");
      return;
    default: fail("Unknown action.");
  }
}

// Only pile sizes and the visible top cards leave the server. Draw piles and buried fruit cards stay secret.
export function view(s, id, online = [], now = 0) {
  return {
    code: s.code, phase: s.phase, settings: s.settings, variants: VARIANTS,
    you: s.players.findIndex((p) => p.id === id), host: s.players.findIndex((p) => p.id === s.host),
    turn: s.turn, version: s.version, duel: s.duel, startCount: s.startCount,
    players: s.players.map((p, i) => ({ name: p.name, color: SEATS[i], online: online.includes(p.id), draw: p.draw.length, pile: p.pile.length,
      top: p.pile.length ? card(p.pile.at(-1)) : null, out: p.out, vote: p.vote })),
    bell: s.bell ? { rang: s.bell.rings.map((r) => r.p) } : null,
    lock: Math.max(0, s.lockUntil - now),
    result: s.result, events: s.events,
  };
}

// Party stats: places follow the engine's own ranking. Every winner (a tie can share the win) is first; among the other
// players still in, equal draw piles tie, and players knocked out rank by elimination, last out first.
export function result(s) {
  if (s.phase !== "over" || !s.result) return null;
  const sides = [];
  s.result.ranking.forEach((r, i) => {
    const prev = s.result.ranking[i - 1];
    const tied = prev && !r.win && !prev.win && !r.out && !prev.out && prev.cards === r.cards;
    sides.push({ players: [s.players[r.p].id], place: r.win ? 1 : tied ? sides[i - 1].place : i + 1 });
  });
  return { kind: "versus", mode: null, sides };
}
