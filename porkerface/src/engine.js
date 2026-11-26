// Room rules shared by both modes: lobby, seats, pigs, bots, the event log. Each mode's rules live in its own file.
import * as pepper from "./pepper.js";
import * as pest from "./pest.js";

export const MODES = { pepper, pest };
export const PIGS = 6;
const MAX = 6, MIN = 3, KEEP_EVENTS = 80;
const BOT_NAMES = ["Hamlet", "Truffles", "Chops", "Porkchop", "Wilbur", "Snoutsy", "Bacon Bits", "Sir Oinks", "Pickles", "Mudpie"];

function rng(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ctxFor = (s) => ({ int: (n) => Math.floor(rng(s) * n), emit: (e) => emit(s, e) });

function emit(s, e) {
  s.events.push({ seq: ++s.seq, ...e });
  if (s.events.length > KEEP_EVENTS) s.events.splice(0, s.events.length - KEEP_EVENTS);
}

export function createRoom(code, name, id, seed = Date.now()) {
  const s = { code, seq: 0, rng: seed | 0, phase: "lobby", host: id, players: [], options: { mode: "pepper", royal: false, loseAt: 4 }, game: null, events: [] };
  join(s, name, id);
  return s;
}

export function join(s, name, id) {
  if (s.phase !== "lobby") throw Error("That game has already started.");
  if (s.players.length >= MAX) throw Error("This table is full.");
  const used = new Set(s.players.map((p) => p.pig)), free = [...Array(PIGS).keys()].filter((i) => !used.has(i));
  s.players.push({ id, name, bot: false, away: false, pig: free[Math.floor(rng(s) * free.length)] });
}

const seatOf = (s, id) => s.players.findIndex((p) => p.id === id);
const mode = (s) => MODES[s.game.kind];

function start(s) {
  if (s.players.length < MIN) throw Error(`You need ${MIN} to ${MAX} pigs to start.`);
  const o = s.options;
  s.game = o.mode === "pest" ? pest.setup(s.players.length, ctxFor(s), o) : pepper.setup(s.players.length, ctxFor(s));
  s.phase = "playing";
  emit(s, { t: "start", mode: o.mode, starter: s.game.starter });
}

export function act(s, id, a) {
  const seat = seatOf(s, id), host = id === s.host;
  if (seat < 0) throw Error("You are not at this table.");
  switch (a?.type) {
    case "opts": {
      if (!host || s.phase === "playing") throw Error("Only the host can change the game.");
      if (a.mode !== undefined) { if (!MODES[a.mode]) throw Error("Unknown game."); s.options.mode = a.mode; }
      if (a.royal !== undefined) s.options.royal = !!a.royal;
      if (a.loseAt !== undefined) { if (![3, 4].includes(a.loseAt)) throw Error("Lose at 3 or 4."); s.options.loseAt = a.loseAt; }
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
      return start(s);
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
  mode(s).act(s.game, seat, a, ctxFor(s));
  if (s.game.stage === "over") s.phase = "over";
}

export function view(s, id, online = []) {
  const me = seatOf(s, id);
  return {
    code: s.code, seq: s.seq, phase: s.phase, me, host: seatOf(s, s.host), options: s.options,
    players: s.players.map((p) => ({ name: p.name, bot: p.bot, away: p.away, pig: p.pig, online: p.bot || online.includes(p.id) })),
    game: s.game ? mode(s).view(s.game, me) : null,
    events: s.events.slice(-40),
  };
}

export const waitingSeats = (s) => (s.phase === "playing" ? mode(s).waiting(s.game) : []);
export const waitingOn = (s) => waitingSeats(s).map((i) => s.players[i].id);
export const waitingSeat = (s) => waitingSeats(s).find((i) => s.players[i].bot || s.players[i].away) ?? -1;
export const botToMove = (s) => waitingSeat(s) >= 0;
export const botMove = (s, seat) => mode(s).bot(s.game, seat, () => rng(s));
