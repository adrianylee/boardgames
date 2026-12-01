// No Thanks!: rules engine. Pure; randomness comes in as `rng` so tests can fix the deal.
const fail = (m) => { throw Error(m); };

export const LOW = 3, HIGH = 35, REMOVED = 9;
export const MIN_PLAYERS = 3, MAX_PLAYERS = 7;
export const chipsFor = (n) => (n <= 5 ? 11 : n === 6 ? 9 : 7);

// Runs of consecutive numbers, each sorted ascending: [3, 13, 14, 15, 16, 25] -> [[3], [13, 14, 15, 16], [25]].
export function runs(cards) {
  const out = [];
  for (const c of [...cards].sort((a, b) => a - b)) {
    const last = out.at(-1);
    if (last && c === last.at(-1) + 1) last.push(c); else out.push([c]);
  }
  return out;
}
// Only the lowest card of each run counts; every chip held takes off one point.
export const cardPoints = (cards) => runs(cards).reduce((t, r) => t + r[0], 0);
export const score = (cards, chips) => cardPoints(cards) - chips;

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 60) s.events.splice(0, s.events.length - 60); };
// `auto` is a private standing order: say No thanks to `card` whenever it reaches you with at most `upTo` chips on it.
const newPlayer = (id, name) => ({ id, name, chips: 0, cards: [], auto: null });

// The chips that will be on the card each time it next reaches `seat`, if everyone between keeps passing.
export function arrivals(s, seat, count = 4) {
  const n = s.players.length, gap = (seat - s.turn + n) % n;
  return Array.from({ length: count }, (_, k) => s.pot + gap + k * n);
}
// Passes standing orders until someone has to decide by hand. An order whose limit is passed, or that cannot be paid, ends.
function runAuto(s) {
  for (let guard = 0; s.phase === "play" && guard < 500; guard++) {
    const p = s.players[s.turn], o = p.auto;
    if (!o) return;
    if (o.card !== s.card || s.pot > o.upTo || p.chips === 0) { p.auto = null; return; }
    pass(s, s.turn, true);
  }
}
function pass(s, pi, auto = false) {
  const p = s.players[pi];
  if (p.chips === 0) fail("You have no chips left, so you must take the card.");
  p.chips--; s.pot++;
  ev(s, { t: "pass", by: pi, card: s.card, pot: s.pot, auto });
  s.turn = (pi + 1) % s.players.length;
}

export function createRoom(code, name, id) {
  return {
    code, host: id, phase: "lobby", players: [newPlayer(id, name)], options: { openChips: false },
    deck: [], removed: [], card: null, pot: 0, turn: 0, starter: null, games: 0, result: null, seq: 0, events: [],
  };
}
export function join(s, name, id) {
  if (s.phase === "play") fail("A game is in progress. Join between games.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name));
}
export const waitingOn = (s) => (s.phase === "play" ? s.players[s.turn].id : null);

function flip(s) {
  s.card = s.deck.pop();
  s.pot = 0;
  ev(s, { t: "flip", card: s.card, by: s.turn, left: s.deck.length });
}
function start(s, rng) {
  const n = s.players.length;
  if (n < MIN_PLAYERS) fail(`No Thanks! needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  const deck = shuffle(Array.from({ length: HIGH - LOW + 1 }, (_, i) => LOW + i), rng);
  s.removed = deck.splice(0, REMOVED).sort((a, b) => a - b);
  s.deck = deck;
  for (const p of s.players) { p.chips = chipsFor(n); p.cards = []; p.auto = null; }
  // The rulebook has the oldest player start. Online the first game picks at random and each rematch moves one seat left.
  s.starter = s.starter == null ? Math.floor(rng() * n) : (s.starter + 1) % n;
  s.turn = s.starter;
  s.phase = "play"; s.result = null; s.games++;
  ev(s, { t: "start", by: s.turn, chips: chipsFor(n) });
  flip(s);
}
function finish(s) {
  s.phase = "over"; s.card = null; s.pot = 0;
  const rows = s.players.map((p, i) => ({ seat: i, cards: [...p.cards].sort((a, b) => a - b), points: cardPoints(p.cards), chips: p.chips, score: score(p.cards, p.chips) }));
  const best = Math.min(...rows.map((r) => r.score));
  s.result = { rows, winners: rows.filter((r) => r.score === best).map((r) => r.seat) };
  ev(s, { t: "over", winners: s.result.winners });
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not at this table.");
  const host = s.host === id;
  switch (a?.type) {
    case "start":
      if (!host) fail("Only the host can start.");
      if (s.phase === "play") fail("A game is in progress.");
      return start(s, rng);
    case "options":
      if (!host) fail("Only the host can change options.");
      if (s.phase === "play") fail("Options are fixed during a game.");
      s.options.openChips = !!a.openChips;
      return;
    case "kick": {
      if (!host) fail("Only the host can remove players.");
      if (s.phase === "play") fail("Players can only be removed between games.");
      if (!s.players[a.seat] || a.seat === pi) fail("Pick another player to remove.");
      s.players.splice(a.seat, 1);
      s.starter = null;
      return;
    }
    case "pass":
    case "take": {
      if (s.phase !== "play") fail("The game is not running.");
      if (pi !== s.turn) fail("It is not your turn.");
      if (a.type === "pass") pass(s, pi);
      else {
        const card = s.card, pot = s.pot;
        p.cards.push(card); p.chips += pot; p.auto = null;
        ev(s, { t: "take", by: pi, card, pot });
        if (s.deck.length) flip(s); else finish(s);
      }
      return runAuto(s);
    }
    case "auto": {
      if (s.phase !== "play") fail("The game is not running.");
      if (a.upTo == null) { p.auto = null; return; }
      const upTo = Number(a.upTo);
      if (!Number.isInteger(upTo) || upTo < 0 || upTo > 400) fail("Pick a chip limit.");
      if (upTo < arrivals(s, pi, 1)[0]) fail("The card will already have more chips than that.");
      p.auto = { card: s.card, upTo };
      return runAuto(s);
    }
    default:
      fail("Unknown action.");
  }
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), over = s.phase === "over";
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, options: s.options, games: s.games,
    card: s.card, pot: s.pot, turn: s.turn, deck: s.deck.length, removed: over ? s.removed : null,
    result: s.result, seq: s.seq, events: s.events,
    auto: s.players[you]?.auto?.card === s.card ? s.players[you].auto.upTo : null,
    arrivals: you >= 0 && s.phase === "play" ? arrivals(s, you) : null,
    players: s.players.map((p, i) => ({
      name: p.name, online: online.includes(p.id), host: p.id === s.host,
      chips: i === you || over || s.options.openChips ? p.chips : null, cards: [...p.cards].sort((a, b) => a - b),
      points: cardPoints(p.cards),
    })),
  };
}

// Party stats: lowest score wins and equal scores share a place, as in the engine's own winners.
export function result(s) {
  if (s.phase !== "over") return null;
  const rows = s.result.rows;
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: 1 + rows.filter((r) => r.score < rows[i].score).length })), scores: Object.fromEntries(s.players.map((p, i) => [p.id, rows[i].score])) };
}

// Bots. Hard weighs the real cost of the card (how it changes this seat's runs, less the chips on it) against its chips
// and keeps passing on a card only it wants to collect more chips. Normal uses the same cost with looser judgment.
export function botMoves(s, id, level, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (s.phase !== "play" || pi !== s.turn) return [];
  if (p.chips === 0) return [{ type: "take" }];
  const cost = cardPoints([...p.cards, s.card]) - cardPoints(p.cards) - s.pot;
  const wanted = (q) => q.cards.some((c) => Math.abs(c - s.card) === 1);
  if (level === "hard") {
    const mine = wanted(p), rivals = s.players.some((q, i) => i !== pi && wanted(q));
    if (mine && !rivals && s.pot < s.players.length && p.chips > 2 && s.deck.length) return [{ type: "pass" }, { type: "take" }];
    const limit = p.chips <= 2 ? 16 : p.chips <= 5 ? 10 : 6;
    return cost <= limit ? [{ type: "take" }, { type: "pass" }] : [{ type: "pass" }, { type: "take" }];
  }
  const limit = (p.chips <= 3 ? 12 : 5) + Math.round((rng() - 0.5) * 8);
  return cost <= limit ? [{ type: "take" }, { type: "pass" }] : [{ type: "pass" }, { type: "take" }];
}
