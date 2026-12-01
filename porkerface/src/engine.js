// Room rules shared by every mode: lobby, seats, pigs, bots, deadlines and the event log. Each mode's rules live in
// its own file and share one shape: setup, act, view, waiting, bot, and optionally deadline and tick.
import * as pepper from "./pepper.js";
import * as pest from "./pest.js";
import * as hs from "./hs.js";

export const MODES = { pepper, pest, hs };
export const BREEDS = 6, COLORS = 10, MIN = 3;
export const MAX = { pepper: 6, pest: 6, hs: 10 };
const KEEP_EVENTS = 80;
const BOT_NAMES = ["Hamlet", "Truffles", "Chops", "Porkchop", "Wilbur", "Snoutsy", "Bacon Bits", "Sir Oinks", "Pickles", "Mudpie", "Hogwarts", "Sausage"];

function rng(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ctxFor = (s, now) => ({
  now, rand: () => rng(s), int: (n) => Math.floor(rng(s) * n), emit: (e) => emit(s, e),
  isBot: (i) => !!(s.players[i]?.bot || s.players[i]?.away),
  humans: s.players.flatMap((p, i) => (p.bot || p.away ? [] : [i])),
});

function emit(s, e) {
  s.events.push({ seq: ++s.seq, ...e });
  if (s.events.length > KEEP_EVENTS) s.events.splice(0, s.events.length - KEEP_EVENTS);
}

export function createRoom(code, name, id, seed = Date.now()) {
  const s = { code, seq: 0, rng: seed | 0, phase: "lobby", host: id, players: [], game: null, events: [], results: null,
    options: { mode: "pepper", royal: false, loseAt: 4, standard: false, jokers: false, decks: 1 } };
  join(s, name, id);
  return s;
}

// Breeds repeat only once all six are taken; colours never repeat, so every pig still reads as its own.
export function join(s, name, id) {
  if (s.phase !== "lobby") throw Error("That game has already started.");
  if (s.players.length >= MAX[s.options.mode]) throw Error("This table is full.");
  const count = (key, n) => { const c = Array(n).fill(0); for (const p of s.players) c[p[key]]++; return c; };
  const breeds = count("pig", BREEDS), fewest = Math.min(...breeds), freeBreeds = breeds.flatMap((c, i) => (c === fewest ? [i] : []));
  const colors = count("color", COLORS), freeColors = colors.flatMap((c, i) => (c ? [] : [i]));
  s.players.push({ id, name, bot: false, away: false, pig: freeBreeds[Math.floor(rng(s) * freeBreeds.length)], color: freeColors[Math.floor(rng(s) * freeColors.length)] });
}

const seatOf = (s, id) => s.players.findIndex((p) => p.id === id);
const mode = (s) => MODES[s.game.kind];

function start(s, now) {
  const o = s.options, n = s.players.length;
  if (n < MIN || n > MAX[o.mode]) throw Error(`${o.mode === "hs" ? "Hogshit" : "This game"} needs ${MIN} to ${MAX[o.mode]} pigs.`);
  s.results = null;
  s.game = MODES[o.mode].setup(n, ctxFor(s, now), o);
  s.phase = "playing";
  emit(s, { t: "start", mode: o.mode, starter: s.game.starter });
}

function settle(s) {
  if (s.game?.stage !== "over") return;
  if (s.game.kind === "hs" && s.game.reason === "stopped") {
    s.results = { kind: "hs", finished: s.game.finished };
    s.phase = "lobby";
    s.game = null;
    emit(s, { t: "lobby", results: s.results });
    return;
  }
  s.phase = "over";
}

export function act(s, id, a, now = Date.now()) {
  const seat = seatOf(s, id), host = id === s.host;
  if (seat < 0) throw Error("You are not at this table.");
  switch (a?.type) {
    case "opts": {
      if (!host || s.phase === "playing") throw Error("Only the host can change the game.");
      if (a.mode !== undefined) {
        if (!MODES[a.mode]) throw Error("Unknown game.");
        if (s.players.length > MAX[a.mode]) throw Error(`That game seats ${MAX[a.mode]} pigs at most.`);
        s.options.mode = a.mode;
      }
      if (a.royal !== undefined) s.options.royal = !!a.royal;
      if (a.loseAt !== undefined) { if (![3, 4].includes(a.loseAt)) throw Error("Lose at 3 or 4."); s.options.loseAt = a.loseAt; }
      if (a.standard !== undefined) s.options.standard = !!a.standard;
      if (a.jokers !== undefined) s.options.jokers = !!a.jokers;
      if (a.decks !== undefined) { if (![1, 2].includes(a.decks)) throw Error("One or two decks."); s.options.decks = a.decks; }
      s.seq++;
      return;
    }
    case "addBot": {
      if (!host || s.phase !== "lobby") throw Error("Only the host can add bots in the lobby.");
      const names = new Set(s.players.map((p) => p.name));
      join(s, BOT_NAMES.find((n) => !names.has(n)) ?? "Piglet", "bot-" + s.seq + "-" + s.players.length);
      s.players.at(-1).bot = true;
      s.seq++;
      return;
    }
    case "kick": {
      const t = s.players[a.seat];
      if (!host || s.phase !== "lobby" || !t || t.id === s.host) throw Error("Only the host can remove pigs in the lobby.");
      s.players.splice(a.seat, 1);
      s.seq++;
      return;
    }
    case "leave": {
      if (s.phase !== "lobby" || host) throw Error("You can leave from the lobby.");
      s.players.splice(seat, 1);
      s.seq++;
      return;
    }
    case "start": {
      if (!host || s.phase === "playing") throw Error("Only the host can start.");
      return start(s, now);
    }
    case "lobby": {
      if (!host || s.phase !== "over") throw Error("Only the host can reopen the lobby.");
      s.phase = "lobby";
      s.game = null;
      s.players = s.players.filter((p) => !p.away || p.bot);
      emit(s, { t: "lobby" });
      return;
    }
    case "away": {
      const t = s.players[a.seat];
      if (!host || s.phase !== "playing" || !t || t.bot) throw Error("Only the host can hand a seat to a bot.");
      t.away = !!a.on;
      s.seq++;
      return;
    }
  }
  if (s.phase !== "playing") throw Error("The game has not started.");
  mode(s).act(s.game, seat, a, ctxFor(s, now));
  settle(s);
}

export const deadline = (s) => (s.phase === "playing" ? mode(s).deadline?.(s.game) ?? null : null);
// Applies every timer that has run out. Returns whether anything changed.
export function tick(s, now = Date.now()) {
  const due = deadline(s);
  if (due === null || now < due) return false;
  mode(s).tick(s.game, ctxFor(s, now));
  settle(s);
  return true;
}

export function view(s, id, online = []) {
  const me = seatOf(s, id);
  return {
    code: s.code, seq: s.seq, phase: s.phase, me, host: seatOf(s, s.host), options: s.options, results: s.results,
    players: s.players.map((p) => ({ name: p.name, bot: p.bot, away: p.away, pig: p.pig, color: p.color, online: p.bot || online.includes(p.id) })),
    game: s.game ? mode(s).view(s.game, me) : null,
    events: s.events.slice(-40),
  };
}

export const waitingSeats = (s) => (s.phase === "playing" ? mode(s).waiting(s.game) : []);
export const waitingOn = (s) => waitingSeats(s).map((i) => s.players[i].id);
export const waitingSeat = (s) => waitingSeats(s).find((i) => s.players[i].bot || s.players[i].away) ?? -1;
export const botToMove = (s) => waitingSeat(s) >= 0;
export const botMove = (s, seat) => mode(s).bot(s.game, seat, () => rng(s));

// Party stats, one leaderboard per game. Pepper has one winner; Pest Poker has one loser; Hogshit places pigs in the
// order they emptied their hands. A Hogshit table that votes to stop goes back to the lobby with `results`, and the
// pigs still holding cards share the next place.
export function result(s) {
  const side = (seats, place) => ({ players: seats.map((i) => s.players[i].id), place });
  const all = s.players.map((_, i) => i);
  if (s.phase === "lobby" && s.results?.kind === "hs") {
    const done = s.results.finished.filter((i) => s.players[i]);
    return { kind: "versus", mode: "hs", sides: [...done.map((i, k) => side([i], k + 1)), side(all.filter((i) => !done.includes(i)), done.length + 1)].filter((x) => x.players.length) };
  }
  if (s.phase !== "over") return null;
  const g = s.game;
  if (g.kind === "pepper") return { kind: "versus", mode: "pepper", sides: [side([g.winner], 1), side(all.filter((i) => i !== g.winner), 2)] };
  if (g.kind === "pest") return { kind: "versus", mode: "pest", sides: [side(all.filter((i) => i !== g.loser), 1), side([g.loser], 2)] };
  const rest = all.filter((i) => !g.finished.includes(i));
  return { kind: "versus", mode: "hs", sides: [...g.finished.map((i, k) => side([i], k + 1)), side(rest, g.finished.length + 1)].filter((x) => x.players.length) };
}
