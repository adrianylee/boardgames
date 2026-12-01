// Dutch Blitz: rules engine. Pure; time comes in as `now` and randomness as `rng`, so tests can fix both.
// Card-level rules live in ../public/rules.js, shared with the browser.
import { MIN_PLAYERS, MAX_PLAYERS, BLITZ_SIZE, DECKS, deckCards, deckOf, postCount, setsFor, moveError, applyMove } from "../public/rules.js";

export { MIN_PLAYERS, MAX_PLAYERS };
export const COUNTDOWN = 3000, IDLE = 20000, TARGETS = [50, 75, 100, 150];
const fail = (m) => { throw Error(m); };

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 40) s.events.splice(0, s.events.length - 40); };
const freeDeck = (s) => DECKS.findIndex((_, d) => !s.players.some((p) => p.deck === d));
const newPlayer = (id, name, deck) => ({ id, name, deck, ready: false, total: 0, blitz: [], posts: [], wood: [], hand: [], lastAt: 0 });
const between = (s) => s.phase === "lobby" || s.phase === "scored";

export function createRoom(code, name, id) {
  return {
    code, host: id, phase: "lobby", players: [newPlayer(id, name, 0)], options: { target: 75 },
    piles: [], nextPile: 1, round: 0, goAt: 0, blitzBy: null, rounds: [], winners: [], seq: 0, events: [],
  };
}

export function join(s, name, id) {
  if (!between(s)) fail("A round is being played. Join between rounds.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, freeDeck(s)));
}

// Who the table is waiting on: anyone not Ready between rounds, or anyone idle for IDLE ms during a round.
export function waitingOn(s, now) {
  if (between(s)) return s.players.filter((p) => !p.ready).map((p) => p.id);
  if (s.phase === "play") return s.players.filter((p) => now - p.lastAt >= IDLE).map((p) => p.id);
  return [];
}

function deal(s, rng, now) {
  const n = s.players.length;
  if (n < MIN_PLAYERS) fail(`Dutch Blitz needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  // Before the first round decks follow seat order, so up to four players use only the first set.
  if (s.round === 0) s.players.forEach((p, i) => (p.deck = i));
  for (const p of s.players) {
    const cards = shuffle(deckCards(p.deck), rng);
    p.posts = cards.splice(0, postCount(n)).map((c) => [c]);
    p.blitz = cards.splice(0, BLITZ_SIZE);
    p.hand = cards;
    p.wood = [];
    p.ready = false;
    p.lastAt = now + COUNTDOWN;
  }
  s.piles = []; s.nextPile = 1; s.blitzBy = null; s.winners = [];
  s.round++;
  s.phase = "countdown";
  s.goAt = now + COUNTDOWN;
  ev(s, { t: "deal", round: s.round });
}

// Moves the countdown into play once its time has come. Returns true when it changed the state.
export function tick(s, now) {
  if (s.phase !== "countdown" || now < s.goAt) return false;
  s.phase = "play";
  ev(s, { t: "go" });
  return true;
}

function score(s, by) {
  const owner = new Map(s.players.map((p, i) => [p.deck, i]));
  const rows = s.players.map((p) => ({ id: p.id, name: p.name, dutch: 0, left: p.blitz.length, pts: 0 }));
  for (const pile of s.piles) for (const c of pile.cards) { const i = owner.get(deckOf(c)); if (i != null) rows[i].dutch++; }
  rows.forEach((r, i) => { r.pts = r.dutch - 2 * r.left; s.players[i].total += r.pts; });
  s.rounds.push({ round: s.round, by, rows });
  s.blitzBy = by;
  const best = Math.max(...s.players.map((p) => p.total));
  if (best >= s.options.target) {
    s.phase = "over";
    s.winners = s.players.map((p, i) => (p.total === best ? i : -1)).filter((i) => i >= 0);
  } else s.phase = "scored";
  ev(s, { t: "blitz", by });
}

function maybeStart(s, rng, now, online) {
  const here = s.players.filter((p) => online.includes(p.id));
  if (s.players.length >= MIN_PLAYERS && here.length >= MIN_PLAYERS && here.every((p) => p.ready)) deal(s, rng, now);
}

export function act(s, id, a, { now = Date.now(), rng = Math.random, online = [] } = {}) {
  const seat = s.players.findIndex((p) => p.id === id);
  if (seat < 0) fail("You are not at this table.");
  const me = s.players[seat], host = s.host === id;
  tick(s, now);
  switch (a?.type) {
    case "ready": {
      if (!between(s)) fail("The round is already under way.");
      me.ready = !!a.on;
      if (me.ready) maybeStart(s, rng, now, online);
      return;
    }
    case "start": {
      if (!host) fail("Only the host can start without everyone Ready.");
      if (!between(s)) fail("The round is already under way.");
      return deal(s, rng, now);
    }
    case "opts": {
      if (!host || s.phase !== "lobby") fail("Only the host can change the setup, before the game starts.");
      if (!TARGETS.includes(a.target)) fail("Pick a target score from the list.");
      s.options.target = a.target;
      return;
    }
    case "remove": {
      if (!host) fail("Only the host can remove players.");
      if (!between(s)) fail("Remove players between rounds.");
      const i = Number.isInteger(a.seat) ? a.seat : s.players.findIndex((p) => p.id === a.target);
      if (!s.players[i]) fail("No such player.");
      if (i === seat) fail("You cannot remove yourself.");
      s.players.splice(i, 1);
      // Round history is kept per seat, so drop their rows too.
      for (const r of s.rounds) { r.rows.splice(i, 1); r.by = r.by === i ? -1 : r.by > i ? r.by - 1 : r.by; }
      if (s.blitzBy != null) s.blitzBy = s.blitzBy === i ? -1 : s.blitzBy > i ? s.blitzBy - 1 : s.blitzBy;
      return maybeStart(s, rng, now, online);
    }
    case "again": {
      if (!host || s.phase !== "over") fail("Only the host can start a new game once this one ends.");
      Object.assign(s, { phase: "lobby", round: 0, rounds: [], piles: [], winners: [], blitzBy: null });
      for (const p of s.players) Object.assign(p, { ready: false, total: 0, blitz: [], posts: [], wood: [], hand: [] });
      ev(s, { t: "again" });
      return;
    }
  }
  if (s.phase === "countdown") fail("Not yet! Wait for GO.");
  if (s.phase !== "play") fail("The round is over.");
  me.lastAt = now;
  switch (a?.type) {
    case "play": {
      const m = { card: a.card, from: a.from, fi: a.fi, to: a.to, ti: a.ti };
      const err = moveError(me, s.piles, m);
      if (err) fail(err);
      const pile = applyMove(me, s.piles, m, s.nextPile);
      if (pile?.id === s.nextPile) s.nextPile++;
      ev(s, { t: m.to, by: seat, card: m.card, from: m.from, fi: m.fi, pile: pile?.id, ti: m.ti });
      if (!me.blitz.length) score(s, seat);
      return;
    }
    case "flip": {
      if (!me.hand.length) {
        if (!me.wood.length) fail("You have no cards left to turn.");
        me.hand = me.wood.reverse();
        me.wood = [];
      }
      // Count off three face down and turn them over together, so the third card counted ends on top.
      for (let k = 0; k < 3 && me.hand.length; k++) me.wood.push(me.hand.pop());
      ev(s, { t: "flip", by: seat });
      return;
    }
    case "shift": {
      if (me.hand.length) fail("Turn through your whole hand before moving a Wood card to the bottom.");
      if (me.wood.length < 2) fail("Nothing to shift.");
      me.wood.unshift(me.wood.pop());
      ev(s, { t: "shift", by: seat });
      return;
    }
  }
  fail("Unknown action.");
}

const top = (a) => (a.length ? a[a.length - 1] : null);
// What one seat may see: every face-up card, card counts, and for your own Blitz and Wood the card underneath the top
// (so your browser can show your next card the instant you play, before the server answers).
export function view(s, id, online = [], now = Date.now()) {
  const you = s.players.findIndex((p) => p.id === id);
  const idle = new Set(waitingOn(s, now));
  const live = new Map(s.players.map((p) => [p.deck, 0]));
  for (const pile of s.piles) for (const c of pile.cards) if (live.has(deckOf(c))) live.set(deckOf(c), live.get(deckOf(c)) + 1);
  return {
    code: s.code, phase: s.phase, round: s.round, goAt: s.goAt, now, options: s.options,
    you, host: s.players.findIndex((p) => p.id === s.host), isHost: s.host === id,
    sets: setsFor(s.players.length), blitzBy: s.blitzBy, winners: s.winners, seq: s.seq,
    players: s.players.map((p, i) => ({
      name: p.name, deck: p.deck, ready: p.ready, online: online.includes(p.id), total: p.total, waiting: idle.has(p.id), quiet: s.phase === "play" ? now - p.lastAt : 0,
      dutch: live.get(p.deck) ?? 0, hand: p.hand.length, posts: p.posts,
      blitz: { n: p.blitz.length, top: top(p.blitz), ...(i === you ? { next: p.blitz.at(-2) ?? null } : {}) },
      wood: { n: p.wood.length, top: top(p.wood), ...(i === you ? { next: p.wood.at(-2) ?? null } : {}) },
    })),
    piles: s.piles,
    rounds: s.rounds.map((r) => ({ round: r.round, by: r.by, rows: r.rows.map(({ name, dutch, left, pts }) => ({ name, dutch, left, pts })) })),
    events: s.events,
  };
}

// Party stats: the game ends when a round takes someone to the target; everyone is ranked by total, ties share a place.
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "versus", mode: null, sides: s.players.map((p) => ({ players: [p.id], place: 1 + s.players.filter((q) => q.total > p.total).length })) };
}
