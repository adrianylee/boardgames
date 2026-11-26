// Hogshit: BS with a pig deck. cards[id] = { r: 0..13, s: 0..3 } (r 0 is a joker, wild for any claim).
// The free game: the leader names a rank, others follow with that rank or pass, and when everyone passes back to the
// leader they add more or bin the pile. The standard variant plays Aces, 2s, 3s... in seat order and nobody passes.
// A play can be called "Hogshit!" by anyone until the next play. Emptying your hand only counts once the next pig
// plays on top of it (or everyone passes back round) without anyone calling it.

const VOTE_MS = 20000, LOCK_MS = 1800;

export function setup(n, ctx, { standard = false, jokers = false, decks = 1 } = {}) {
  const cards = [];
  for (let d = 0; d < decks; d++) {
    for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) cards.push({ r, s });
    if (jokers) cards.push({ r: 0, s: 0 }, { r: 0, s: 1 });
  }
  const deck = cards.map((_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) { const j = ctx.int(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const first = ctx.int(n), hands = Array.from({ length: n }, () => []);
  deck.forEach((id, k) => hands[(first + k) % n].push(id));
  const most = Math.max(...hands.map((h) => h.length)), top = hands.flatMap((h, i) => (h.length === most ? [i] : []));
  const starter = top[ctx.int(top.length)];
  return {
    kind: "hs", standard, jokers, decks, cards, hands, pile: [], discarded: 0,
    stage: standard ? "play" : "lead", turn: starter, starter, rank: standard ? 1 : null, leader: starter, passes: 0,
    last: null, playId: 0, lockUntil: 0, finishing: null, finished: [], vote: null, resume: null, botCall: null, loser: null, reason: null,
  };
}

const active = (g) => g.hands.flatMap((h, i) => (g.finished.includes(i) || g.finishing?.seat === i ? [] : [i]));
function nextActive(g, from) {
  const n = g.hands.length, act = active(g);
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (act.includes(i)) return i; }
  return from;
}
const info = (g, id) => ({ id, ...g.cards[id] });
const sortKey = (g) => (id) => (g.cards[id].r || 14) * 4 + g.cards[id].s;

export function waiting(g) {
  if (g.stage === "vote" || g.stage === "over") return [];
  return [g.turn];
}

export function deadline(g) {
  const times = [g.vote?.at, g.botCall?.at].filter((t) => t !== undefined && t !== null);
  return times.length ? Math.min(...times) : null;
}

function play(g, seat, ids, claim, ctx) {
  const hand = g.hands[seat], uniq = [...new Set(ids.map(Number))];
  if (!uniq.length) throw Error("Pick at least one card.");
  if (!uniq.every((id) => hand.includes(id))) throw Error("Those cards are not in your hand.");
  if (ctx.now < g.lockUntil) throw Error("Give the table a moment to call it.");
  for (const id of uniq) hand.splice(hand.indexOf(id), 1);
  g.pile.push({ seat, ids: uniq, claim });
  g.playId++;
  g.last = { seat, n: uniq.length, claim, id: g.playId };
  g.lockUntil = ctx.now + LOCK_MS;
  ctx.emit({ t: "hsplay", seat, n: uniq.length, claim, left: hand.length, pile: g.pile.reduce((t, p) => t + p.ids.length, 0) });
  planBotCall(g, seat, ctx);
  if (!hand.length) {
    g.finishing = { seat, playId: g.playId };
    ctx.emit({ t: "lastcards", seat });
  }
}

// One bot at most gets to shout, after a human-feeling pause; the odds rise with the cards it can see itself.
function planBotCall(g, seat, ctx) {
  g.botCall = null;
  const { claim, n } = g.last, max = 4 * g.decks + (g.jokers ? 2 * g.decks : 0);
  let best = null;
  const callers = active(g).filter((i) => i !== seat && ctx.isBot(i)), share = Math.max(1, callers.length) ** 0.75;
  for (const i of callers) {
    const mine = g.hands[i].filter((id) => g.cards[id].r === claim).length;
    const short = g.hands[seat].length <= 2 ? 0.35 : g.hands[seat].length <= 5 ? 0.12 : 0;
    const p = mine + n > max ? 1 : Math.min(0.75, 0.05 + 0.45 * ((n + mine) / max) ** 2 + short) / share;
    const roll = ctx.rand();
    if (roll < p && (!best || roll < best.roll)) best = { seat: i, roll };
  }
  if (best) g.botCall = { seat: best.seat, at: ctx.now + 700 + ctx.int(700), playId: g.playId };
}

function afterPlay(g, seat) {
  if (g.standard) {
    g.rank = (g.rank % 13) + 1;
    g.turn = nextActive(g, seat);
    return;
  }
  g.stage = "play";
  g.rank = g.last.claim;
  g.leader = seat;
  g.passes = 0;
  g.turn = nextActive(g, seat);
}

function callHogshit(g, seat, ctx) {
  const last = g.last, played = g.pile.at(-1);
  if (!last || !played) throw Error("There is nothing to call.");
  if (seat === last.seat) throw Error("You cannot call your own play.");
  const truthful = played.ids.every((id) => g.cards[id].r === last.claim || g.cards[id].r === 0);
  const taker = truthful ? seat : last.seat, all = g.pile.flatMap((p) => p.ids);
  g.hands[taker].push(...all);
  ctx.emit({ t: "hogshit", by: seat, target: last.seat, claim: last.claim, cards: played.ids.map((id) => info(g, id)), truthful, taker, n: all.length });
  g.pile = [];
  g.last = null;
  g.botCall = null;
  g.lockUntil = ctx.now + LOCK_MS;
  const finisher = g.finishing?.seat;
  if (finisher !== undefined) {
    g.finishing = null;
    if (truthful && finisher === last.seat) return finish(g, finisher, ctx);
  }
  if (g.standard) return;
  const lead = truthful ? last.seat : seat;
  Object.assign(g, { stage: "lead", turn: lead, leader: lead, rank: null, passes: 0 });
}

// A pig is out once its last play stands. The rest of the table votes on playing on.
function finish(g, seat, ctx, resumeTurn) {
  g.finished.push(seat);
  if (g.finishing?.seat === seat) g.finishing = null;
  ctx.emit({ t: "finished", seat, place: g.finished.length });
  const left = active(g);
  // The last two pigs both emptied their hands: the second has nobody left to play on top, so it is the last pig in.
  if (!left.length && g.finishing) { left.push(g.finishing.seat); g.finishing = null; }
  if (left.length <= 1) {
    // Someone else also emptied their hand and the game is ending: they are out too.
    if (g.finishing) { g.finished.push(g.finishing.seat); ctx.emit({ t: "finished", seat: g.finishing.seat, place: g.finished.length }); g.finishing = null; }
    Object.assign(g, { stage: "over", loser: left[0] ?? null, reason: "last", turn: null });
    ctx.emit({ t: "over", loser: g.loser, finished: g.finished, kind: "hs" });
    return;
  }
  const turn = left.includes(resumeTurn) ? resumeTurn : nextActive(g, seat);
  const resume = { stage: g.standard || g.pile.length ? "play" : "lead", turn };
  if (resume.stage === "lead") Object.assign(g, { leader: resume.turn, rank: null, passes: 0 });
  g.resume = resume;
  g.stage = "vote";
  g.vote = { at: ctx.now + VOTE_MS, votes: {} };
  ctx.emit({ t: "vote", seat, ms: VOTE_MS });
  settleVote(g, ctx);
}

function settleVote(g, ctx, force = false) {
  const voters = ctx.humans, votes = g.vote.votes;
  const cast = voters.filter((i) => i in votes).length;
  if (!force && cast < voters.length) return;
  // Only cast votes count, so a pig who wandered off cannot end the game; nobody voting means play on.
  const yes = voters.filter((i) => votes[i] === true).length, no = voters.filter((i) => votes[i] === false).length;
  const go = yes > no || yes + no === 0;
  ctx.emit({ t: "voted", yes, no, go });
  g.vote = null;
  if (!go) {
    Object.assign(g, { stage: "over", reason: "stopped", turn: null });
    ctx.emit({ t: "over", finished: g.finished, kind: "hs", stopped: true });
    return;
  }
  Object.assign(g, g.resume);
  g.resume = null;
}

export function tick(g, ctx) {
  if (g.botCall && ctx.now >= g.botCall.at) {
    const c = g.botCall;
    g.botCall = null;
    if (g.last && g.last.id === c.playId && active(g).includes(c.seat)) callHogshit(g, c.seat, ctx);
  }
  if (g.vote && ctx.now >= g.vote.at) settleVote(g, ctx, true);
}

export function act(g, seat, a, ctx) {
  if (g.stage === "over") throw Error("The game is over.");
  if (a.type === "vote") {
    if (g.stage !== "vote" || !ctx.humans.includes(seat)) throw Error("There is no vote right now.");
    g.vote.votes[seat] = !!a.yes;
    ctx.emit({ t: "ballot", seat });
    return settleVote(g, ctx);
  }
  if (g.finished.includes(seat)) throw Error("You are out of cards. Enjoy the show.");
  if (a.type === "bs") {
    if (g.stage === "vote") throw Error("Wait for the vote.");
    return callHogshit(g, seat, ctx);
  }
  if (g.stage === "vote" || g.turn !== seat) throw Error("It is not your move.");
  if (a.type === "play" && ["lead", "play", "choose"].includes(g.stage)) {
    const r = g.stage === "lead" ? Math.floor(Number(a.rank)) : g.rank;
    if (!(r >= 1 && r <= 13)) throw Error("Name a rank.");
    const pending = g.finishing;
    play(g, seat, a.cards ?? [], r, ctx);
    afterPlay(g, seat);
    // A play on top of someone's last cards means nobody called them: they are out.
    if (pending) finish(g, pending.seat, ctx, g.turn);
    return;
  }
  if (g.stage === "play" && a.type === "pass" && !g.standard) {
    g.passes++;
    ctx.emit({ t: "hspass", seat });
    const next = nextActive(g, seat), leaderIn = active(g).includes(g.leader);
    if (next === g.leader && leaderIn) { g.stage = "choose"; g.turn = g.leader; return; }
    if (!leaderIn && g.passes >= active(g).length) {
      const pending = g.finishing;
      binPile(g, next, ctx);
      if (pending) finish(g, pending.seat, ctx, next);
      return;
    }
    g.turn = next;
    return;
  }
  if (g.stage === "choose" && a.type === "discard") return binPile(g, seat, ctx);
  throw Error("That move is not allowed now.");
}

function binPile(g, lead, ctx) {
  const n = g.pile.reduce((t, p) => t + p.ids.length, 0);
  g.discarded += n;
  g.pile = [];
  g.last = null;
  g.botCall = null;
  ctx.emit({ t: "binned", seat: lead, n });
  Object.assign(g, { stage: "lead", turn: lead, leader: lead, rank: null, passes: 0 });
}

export function view(g, me) {
  return {
    kind: g.kind, standard: g.standard, jokers: g.jokers, decks: g.decks, stage: g.stage, turn: g.turn, rank: g.rank, leader: g.leader,
    starter: g.starter, discarded: g.discarded, lockUntil: g.lockUntil, loser: g.loser, reason: g.reason, finished: g.finished,
    finishing: g.finishing && { seat: g.finishing.seat },
    vote: g.vote && { at: g.vote.at, cast: Object.keys(g.vote.votes).map(Number), mine: g.vote.votes[me] ?? null },
    pile: g.pile.reduce((t, p) => t + p.ids.length, 0),
    last: g.last && { seat: g.last.seat, n: g.last.n, claim: g.last.claim },
    hands: g.hands.map((h) => h.length),
    myHand: (g.hands[me] ?? []).slice().sort((a, b) => sortKey(g)(a) - sortKey(g)(b)).map((id) => info(g, id)),
  };
}

export function bot(g, seat, rand) {
  const hand = g.hands[seat], byRank = {};
  for (const id of hand) (byRank[g.cards[id].r] ??= []).push(id);
  const jokers = byRank[0] ?? [];
  const pick = (xs, k) => xs.slice().sort(() => rand() - 0.5).slice(0, k);
  const plain = hand.filter((id) => g.cards[id].r !== 0), bluff = (k) => pick(plain.length ? plain : hand, k);
  if (g.stage === "lead") {
    const ranks = Object.keys(byRank).map(Number).filter((r) => r > 0).sort((a, b) => byRank[b].length - byRank[a].length);
    if (!ranks.length) return { type: "play", rank: 1 + Math.floor(rand() * 13), cards: jokers.slice(0, 1) };
    const r = ranks[0];
    if (rand() < 0.2 && hand.length > 3) return { type: "play", rank: 1 + Math.floor(rand() * 13), cards: bluff(1 + Math.floor(rand() * 2)) };
    return { type: "play", rank: r, cards: byRank[r] };
  }
  const want = byRank[g.rank] ?? [];
  if (g.stage === "choose") {
    if (want.length || jokers.length) return { type: "play", cards: [...want, ...jokers.slice(0, 1)] };
    return { type: "discard" };
  }
  if (g.stage === "play") {
    if (want.length) return { type: "play", cards: rand() < 0.15 && hand.length > want.length ? [...want, ...bluff(1).filter((id) => !want.includes(id))] : want };
    if (jokers.length && rand() < 0.6) return { type: "play", cards: jokers.slice(0, 1) };
    if (g.standard || rand() < 0.35) return { type: "play", cards: bluff(rand() < 0.75 ? 1 : 2) };
    return { type: "pass" };
  }
  return null;
}
