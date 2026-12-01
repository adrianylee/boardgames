// Pepper: Skull with truffle and pepper coasters. Each seat owns up to four coasters ("T" truffle, "P" pepper).
// `hand` is what a pig still holds, `mat` is its face-down stack (bottom first). Revealed coasters count from the top.

const DISCARD_MS = 10000;

export function setup(n, ctx) {
  return {
    kind: "pepper", stage: "setup", round: 1, starter: ctx.int(n), turn: null,
    seats: Array.from({ length: n }, () => ({ hand: ["T", "T", "T", "P"], mat: [], revealed: 0, plate: false, out: false, passed: false })),
    bid: 0, bidder: null, challenger: null, flips: 0, chooser: null, pool: null, owner: null, winner: null,
  };
}

const alive = (g) => g.seats.flatMap((s, i) => (s.out ? [] : [i]));
const inPlay = (g) => g.seats.reduce((t, s) => t + s.mat.length, 0);
function nextSeat(g, from) {
  const n = g.seats.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n, s = g.seats[i];
    if (!s.out && !(g.stage === "bid" && s.passed)) return i;
  }
  return from;
}

export function waiting(g) {
  if (g.stage === "setup") return alive(g).filter((i) => !g.seats[i].mat.length);
  if (g.stage === "turns" || g.stage === "bid") return [g.turn];
  if (g.stage === "reveal") return [g.challenger];
  if (g.stage === "discard" || g.stage === "chooseStarter") return [g.chooser];
  return [];
}

function place(g, seat, face, ctx) {
  const s = g.seats[seat], i = s.hand.indexOf(face);
  if (i < 0) throw Error("You do not hold that coaster.");
  s.hand.splice(i, 1);
  s.mat.push(face);
  ctx.emit({ t: "place", seat, n: s.mat.length });
}

function startReveal(g, seat, ctx) {
  g.stage = "reveal";
  g.challenger = seat;
  g.turn = null;
  g.flips = 0;
  ctx.emit({ t: "challenge", seat, n: g.bid });
}

function newRound(g, starter, ctx) {
  for (const s of g.seats) { s.hand.push(...s.mat); s.mat = []; s.revealed = 0; s.passed = false; }
  Object.assign(g, { stage: "setup", round: g.round + 1, starter, turn: null, bid: 0, bidder: null, challenger: null, flips: 0, chooser: null, pool: null, owner: null });
  ctx.emit({ t: "round", starter, round: g.round });
}

function finish(g, winner, ctx) {
  g.stage = "over";
  g.winner = winner;
  g.turn = null;
  ctx.emit({ t: "over", winner });
}

export function act(g, seat, a, ctx) {
  const s = g.seats[seat];
  if (!s || (s.out && g.stage !== "chooseStarter")) throw Error("You are out of this game.");
  if (!waiting(g).includes(seat)) throw Error("It is not your move.");

  if (g.stage === "setup") {
    if (a.type !== "place") throw Error("Put a coaster down first.");
    place(g, seat, a.face, ctx);
    if (!waiting(g).length) { g.stage = "turns"; g.turn = g.starter; ctx.emit({ t: "turns", seat: g.turn }); }
    return;
  }

  if (g.stage === "turns" && a.type === "place") {
    if (!s.hand.length) throw Error("You have no coasters left. Open the bidding.");
    place(g, seat, a.face, ctx);
    g.turn = nextSeat(g, seat);
    return;
  }

  if ((g.stage === "turns" || g.stage === "bid") && a.type === "bid") {
    const n = Math.floor(Number(a.n)), total = inPlay(g);
    if (!(n > g.bid && n >= 1 && n <= total)) throw Error(`Bid between ${g.bid + 1} and ${total}.`);
    g.stage = "bid";
    g.bid = n;
    g.bidder = seat;
    ctx.emit({ t: "bid", seat, n });
    if (n === total) return startReveal(g, seat, ctx);
    g.turn = nextSeat(g, seat);
    return;
  }

  if (g.stage === "bid" && a.type === "pass") {
    s.passed = true;
    ctx.emit({ t: "pass", seat });
    const left = alive(g).filter((i) => !g.seats[i].passed);
    if (left.length === 1) return startReveal(g, left[0], ctx);
    g.turn = nextSeat(g, seat);
    return;
  }

  if (g.stage === "reveal" && a.type === "flip") {
    const t = Math.floor(Number(a.seat)), ts = g.seats[t];
    if (!ts || ts.revealed >= ts.mat.length) throw Error("No face-down coaster there.");
    const own = g.seats[seat];
    if (t !== seat && own.revealed < own.mat.length) throw Error("Flip all of your own coasters first.");
    const face = ts.mat[ts.mat.length - 1 - ts.revealed];
    ts.revealed++;
    ctx.emit({ t: "flip", by: seat, seat: t, face, depth: ts.revealed });
    if (face === "P") {
      const pool = [...own.hand, ...own.mat];
      for (let i = pool.length - 1; i > 0; i--) { const j = ctx.int(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      Object.assign(g, { stage: "discard", owner: t, chooser: t, pool, discardAt: ctx.now + DISCARD_MS });
      ctx.emit({ t: "spice", seat, owner: t });
      return;
    }
    if (++g.flips < g.bid) return;
    ctx.emit({ t: "success", seat, win: own.plate });
    if (own.plate) return finish(g, seat, ctx);
    own.plate = true;
    return newRound(g, seat, ctx);
  }

  if (g.stage === "discard" && a.type === "discard") {
    const i = Math.floor(Number(a.i)), ch = g.challenger, cs = g.seats[ch];
    if (!(i >= 0 && i < g.pool.length)) throw Error("Pick one of the coasters.");
    const [lost] = g.pool.splice(i, 1);
    cs.hand = g.pool;
    cs.mat = [];
    cs.revealed = 0;
    g.discardAt = null;
    ctx.emit({ t: "discard", seat: ch, by: seat, left: cs.hand.length, ...(g.owner === ch ? {} : { blind: true }), ...(a.auto ? { auto: true } : {}) });
    if (!cs.hand.length) {
      cs.out = true;
      ctx.emit({ t: "eliminated", seat: ch, plate: cs.plate });
      const rest = alive(g);
      if (rest.length === 1) return finish(g, rest[0], ctx);
      if (g.owner !== ch) return newRound(g, g.owner, ctx);
      Object.assign(g, { stage: "chooseStarter", chooser: ch, pool: null });
      return;
    }
    return newRound(g, ch, ctx);
  }

  if (g.stage === "chooseStarter" && a.type === "starter") {
    const t = Math.floor(Number(a.seat));
    if (!alive(g).includes(t)) throw Error("Pick a pig still at the table.");
    return newRound(g, t, ctx);
  }

  throw Error("That move is not allowed now.");
}

// The spiced pig keeps drinking until a coaster is picked; after ten seconds one is picked at random.
export const deadline = (g) => (g.stage === "discard" ? g.discardAt ?? null : null);
export function tick(g, ctx) {
  if (g.stage === "discard" && ctx.now >= g.discardAt) act(g, g.chooser, { type: "discard", i: ctx.int(g.pool.length), auto: true }, ctx);
}

export function view(g, me) {
  return {
    kind: g.kind, stage: g.stage, round: g.round, starter: g.starter, turn: g.turn, bid: g.bid, bidder: g.bidder,
    challenger: g.challenger, flips: g.flips, chooser: g.chooser, owner: g.owner, winner: g.winner, inPlay: inPlay(g), discardAt: g.discardAt ?? null,
    pool: g.pool ? (me === g.chooser && g.owner === g.challenger ? g.pool : g.pool.length) : null,
    seats: g.seats.map((s, i) => ({
      hand: s.hand.length, mat: s.mat.length, plate: s.plate, out: s.out, passed: s.passed,
      shown: s.mat.slice(s.mat.length - s.revealed).reverse(),
      ...(i === me ? { myHand: s.hand, myMat: s.mat } : {}),
    })),
  };
}

export function bot(g, seat, rand) {
  const s = g.seats[seat], total = inPlay(g), pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const faceToPlace = () => (s.hand.includes("P") && (rand() < 0.3 || !s.hand.includes("T")) ? "P" : "T");
  const others = total - s.mat.length;
  const guess = Math.max(1, Math.min(total, (s.mat.includes("P") ? 0 : s.mat.length) + Math.round(others * (0.35 + rand() * 0.3))));
  if (g.stage === "setup") return { type: "place", face: faceToPlace() };
  if (g.stage === "turns") {
    if (s.hand.length && (rand() < 0.55 || total < alive(g).length + 1)) return { type: "place", face: faceToPlace() };
    return { type: "bid", n: guess };
  }
  if (g.stage === "bid") return g.bid < guess && rand() < 0.7 ? { type: "bid", n: g.bid + 1 } : { type: "pass" };
  if (g.stage === "reveal") {
    if (s.revealed < s.mat.length) return { type: "flip", seat };
    return { type: "flip", seat: pick(g.seats.flatMap((x, i) => (x.revealed < x.mat.length ? [i] : []))) };
  }
  if (g.stage === "discard") return { type: "discard", i: Math.floor(rand() * g.pool.length) };
  if (g.stage === "chooseStarter") return { type: "starter", seat: pick(alive(g)) };
  return null;
}
