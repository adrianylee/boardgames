// @ts-check
// The room machine. Pure of transport, timers and sims: every function takes the record, the set of
// connected seats and the clock as arguments. Functions that change a record mutate the one they are
// given, except `command`, which works on a clone so a refused command leaves no trace.
import { REGISTRY, catalog, gameFor } from "../public/shared/registry.js";

export const ROOM_CAPACITY = 5;
export const COUNTDOWN_MS = 3000;
export const HOST_GRACE_MS = 5000;
export const MATCH_GRACE_MS = 20000;
export const LOBBY_GRACE_MS = 90000;
import { ROOM_IDLE_MS as EMPTY_TTL_MS } from "../../shared/party/idle-room.js";
export { EMPTY_TTL_MS };


/** @param {Phase} phase @returns {phase is Extract<Phase, {kind: LiveKind}>} */
export const isLive = (phase) => phase.kind === "countdown" || phase.kind === "playing" || phase.kind === "roundEnd";

/** @param {unknown} raw @returns {string} */
export function cleanName(raw) {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 20) throw new Error("Use a name of 1 to 20 characters.");
  return name;
}

/** @param {SeatId} id @param {string} name @param {number} now @returns {Seat} */
const newSeat = (id, name, now) => ({ id, name, joinedAt: now, offlineSince: now, ready: false });

/** @param {string} code @param {string} name @param {SeatId} id @param {number} now @returns {RoomRecord} */
export function createRoom(code, name, id, now) {
  return {
    code,
    seats: [newSeat(id, cleanName(name), now)],
    hostSeat: id,
    sessions: {},
    game: Object.keys(REGISTRY)[0],
    settings: {},
    specialPick: "random",
    phase: { kind: "lobby" },
    emptyAt: now,
  };
}

/**
 * Joins in any phase. A seat that joins during a match sits on the bench until the next start.
 * @param {RoomRecord} room @param {string} name @param {SeatId} id @param {number} now
 */
export function joinRoom(room, name, id, now) {
  const clean = cleanName(name);
  if (room.seats.length >= ROOM_CAPACITY) throw new Error("This room is full.");
  room.seats.push(newSeat(id, clean, now));
}

/**
 * The selected game's settings: each stored choice, or the default when nothing valid is stored.
 * @param {RoomRecord} room @param {GameSlug} [slug] @returns {Record<string, string>}
 */
export function settingsOf(room, slug = room.game) {
  const stored = room.settings[slug] ?? {};
  return Object.fromEntries(gameFor(slug).settings.map((def) => [def.key, def.options.includes(stored[def.key]) ? stored[def.key] : def.default]));
}

/** @param {Roster} roster @param {SeatId} seat @returns {ViewerRole} */
export const roleOf = (roster, seat) => (roster.special === seat ? "special" : roster.crew.includes(seat) ? "crew" : "bench");

/** Seats of this room that have an open socket, in join order.
 * @param {RoomRecord} room @param {readonly SeatId[]} connected */
const presentSeats = (room, connected) => room.seats.filter((s) => connected.includes(s.id));

/**
 * Whether Start or Rematch would be accepted. Reads only the registry tables of the selected game.
 * A seat is present while it has an open socket.
 * @param {RoomRecord} room @param {readonly SeatId[]} connected @returns {LobbyCheck}
 */
export function lobbyCheck(room, connected) {
  const game = gameFor(room.game), present = presentSeats(room, connected), max = 1 + game.roles.crew.max;
  if (present.length < 1 + game.roles.crew.min) return { ok: false, reason: `Need at least ${1 + game.roles.crew.min} players to start.` };
  if (present.length > max) return { ok: false, reason: `${game.title} seats up to ${max} players.` };
  if (room.specialPick !== "random" && !present.some((s) => s.id === room.specialPick)) return { ok: false, reason: `The picked ${game.roles.special.label} is not here.` };
  const waiting = present.filter((s) => s.id !== room.hostSeat && !s.ready).length;
  if (waiting) return { ok: false, reason: `Waiting for ${waiting} ${waiting === 1 ? "player" : "players"} to ready up.` };
  return { ok: true };
}

/**
 * Exactly one special per game, so assignment is generic: the picked seat, or one drawn by rng.
 * Everyone else present is crew, in join order.
 * @param {readonly SeatId[]} present @param {SeatId | "random"} pick @param {() => number} rng @returns {Roster}
 */
export function assignRoles(present, pick, rng) {
  const special = pick !== "random" && present.includes(pick) ? pick : present[Math.min(present.length - 1, Math.floor(rng() * present.length))];
  return { special, crew: present.filter((id) => id !== special) };
}

/** @param {RoomRecord} room @param {SeatId} seat */
function removeSeat(room, seat) {
  room.seats = room.seats.filter((s) => s.id !== seat);
  for (const [hash, id] of Object.entries(room.sessions)) if (id === seat) delete room.sessions[hash];
  if (room.specialPick === seat) room.specialPick = "random";
}

/**
 * The host stays while connected or inside HOST_GRACE_MS. Past that, or when the host seat is gone,
 * the earliest-joined connected seat inherits. With nobody connected the role waits.
 * @param {RoomRecord} room @param {readonly SeatId[]} connected @param {number} now @returns {boolean} changed
 */
function settleHost(room, connected, now) {
  const host = room.seats.find((s) => s.id === room.hostSeat);
  if (host && (connected.includes(host.id) || host.offlineSince === null || now - host.offlineSince < HOST_GRACE_MS)) return false;
  const heir = presentSeats(room, connected)[0] ?? (host ? null : room.seats[0]);
  if (!heir || heir.id === room.hostSeat) return false;
  room.hostSeat = heir.id;
  return true;
}

/**
 * A roster seat is gone for good while a match is live.
 * @param {RoomRecord} room @param {SeatId} seat @returns {Effect}
 */
function dropFromMatch(room, seat) {
  if (!isLive(room.phase)) return "none";
  const match = room.phase.match, role = roleOf(match.roster, seat);
  if (role === "bench") return "none";
  if (role === "special") {
    room.phase = { kind: "matchEnd", match, reason: "specialLeft" };
    return "stopLive";
  }
  match.roster.crew = match.roster.crew.filter((id) => id !== seat);
  if (match.roster.crew.length) return { drop: seat };
  room.phase = { kind: "matchEnd", match, reason: "crewEmpty" };
  return "stopLive";
}

/** @typedef {{now: number, connected: readonly SeatId[], rng: () => number}} CommandContext */
/** @typedef {(room: RoomRecord, seat: SeatId, cmd: any, ctx: CommandContext) => Effect | void} Handler */

/** Start and Rematch are the same act: check the lobby, deal roles, open round 1.
 * @type {Handler} */
function begin(room, _seat, _cmd, { now, connected, rng }) {
  const check = lobbyCheck(room, connected);
  if (check.ok === false) throw new Error(check.reason);
  const game = gameFor(room.game), present = presentSeats(room, connected);
  const roster = assignRoles(present.map((s) => s.id), room.specialPick, rng);
  /** @type {MatchRecord} */
  const match = {
    game: room.game,
    settings: settingsOf(room),
    roster,
    names: Object.fromEntries(present.map((s) => [s.id, s.name])),
    round: 1,
    rounds: game.config.match.rounds,
    points: Object.fromEntries(present.map((s) => [s.id, 0])),
    seed: Math.floor(rng() * 2 ** 31),
  };
  for (const s of room.seats) s.ready = false;
  room.phase = { kind: "countdown", match, endsAt: now + COUNTDOWN_MS };
  return "startRound";
}

const ANY_PHASE = /** @type {Phase["kind"][]} */ (["lobby", "countdown", "playing", "roundEnd", "matchEnd"]);

/**
 * Who may run each command, when, and what it does. `command` reads this table. No handler checks
 * its own rights.
 * @type {Record<Command["op"], {who: "host" | "any", phases: Phase["kind"][], run: Handler}>}
 */
export const COMMANDS = {
  pickGame: {
    who: "host",
    phases: ["lobby", "matchEnd"],
    run(room, _seat, cmd) {
      gameFor(cmd.game);
      if (room.game !== cmd.game) for (const s of room.seats) s.ready = false;
      room.game = cmd.game;
      room.phase = { kind: "lobby" };
    },
  },
  setSetting: {
    who: "host",
    phases: ["lobby"],
    run(room, _seat, cmd) {
      const def = gameFor(room.game).settings.find((d) => d.key === cmd.key);
      if (!def) throw new Error("Unknown setting.");
      if (!def.options.includes(cmd.value)) throw new Error("Unknown option.");
      room.settings[room.game] = { ...room.settings[room.game], [cmd.key]: cmd.value };
    },
  },
  pickSpecial: {
    who: "host",
    phases: ["lobby", "matchEnd"],
    run(room, _seat, cmd) {
      if (cmd.seat !== "random" && !room.seats.some((s) => s.id === cmd.seat)) throw new Error("That player is not in the room.");
      room.specialPick = cmd.seat;
    },
  },
  ready: {
    who: "any",
    phases: ["lobby", "matchEnd"],
    run(room, seat, cmd) {
      room.seats.find((s) => s.id === seat).ready = cmd.value;
    },
  },
  start: { who: "host", phases: ["lobby"], run: begin },
  rematch: { who: "host", phases: ["matchEnd"], run: begin },
  toLobby: {
    who: "host",
    phases: ["matchEnd"],
    run(room) {
      room.phase = { kind: "lobby" };
    },
  },
  endMatch: {
    who: "host",
    phases: ["countdown", "playing", "roundEnd"],
    run(room) {
      if (isLive(room.phase)) room.phase = { kind: "matchEnd", match: room.phase.match, reason: "hostEnded" };
      return "stopLive";
    },
  },
  leave: {
    who: "any",
    phases: ANY_PHASE,
    run(room, seat, _cmd, { now, connected }) {
      const effect = dropFromMatch(room, seat);
      removeSeat(room, seat);
      settleHost(room, connected.filter((id) => id !== seat), now);
      return effect;
    },
  },
  kick: {
    who: "host",
    phases: ["lobby", "matchEnd"],
    run(room, seat, cmd) {
      if (cmd.seat === seat) throw new Error("Use Leave to leave the room.");
      if (!room.seats.some((s) => s.id === cmd.seat)) throw new Error("That player is not in the room.");
      removeSeat(room, cmd.seat);
    },
  },
  rename: {
    who: "any",
    phases: ["lobby", "matchEnd"],
    run(room, seat, cmd) {
      room.seats.find((s) => s.id === seat).name = cleanName(cmd.name);
    },
  },
  ping: {
    who: "any",
    phases: ["playing"],
    run: (_room, _seat, cmd) => ({ ping: { zone: cmd.zone, x: cmd.x, y: cmd.y } }),
  },
};

/**
 * Applies a command to a clone of the record. Throws Error(message) when the command is refused.
 * The effect tells the host what to do to the live sim.
 * @param {RoomRecord} room @param {SeatId} seat @param {Command} cmd @param {CommandContext} ctx
 * @returns {{room: RoomRecord, effect: Effect}}
 */
export function command(room, seat, cmd, ctx) {
  const rule = Object.hasOwn(COMMANDS, cmd.op) ? COMMANDS[cmd.op] : null;
  if (!rule) throw new Error("Unknown command.");
  if (!room.seats.some((s) => s.id === seat)) throw new Error("This seat has expired.");
  if (rule.who === "host" && seat !== room.hostSeat) throw new Error("Only the host can do that.");
  if (!rule.phases.includes(room.phase.kind)) throw new Error("That is not available right now.");
  const next = structuredClone(room);
  return { room: next, effect: rule.run(next, seat, cmd, ctx) || "none" };
}

/**
 * The presence pass. Idempotent: the same record, connected set and clock give the same record.
 * 1. offlineSince is null for connected seats and the time a seat was first seen offline otherwise.
 * 2. Outside a live match a seat offline for LOBBY_GRACE_MS is removed with its sessions.
 *    Inside one, a roster seat offline for MATCH_GRACE_MS is reported in `lapsed`.
 * 3. The host role moves per settleHost.
 * 4. emptyAt is the time the last socket closed, or null while anyone is connected.
 * @param {RoomRecord} room @param {readonly SeatId[]} connected @param {number} now
 * @returns {{changed: boolean, lapsed: SeatId[]}}
 */
export function reconcile(room, connected, now) {
  let changed = false;
  for (const seat of room.seats) {
    const since = connected.includes(seat.id) ? null : (seat.offlineSince ?? now);
    if (since !== seat.offlineSince) {
      seat.offlineSince = since;
      changed = true;
    }
  }
  /** @type {SeatId[]} */
  let lapsed = [];
  /** @type {(seat: Seat, grace: number) => boolean} */
  const overdue = (seat, grace) => seat.offlineSince !== null && now - seat.offlineSince >= grace;
  if (isLive(room.phase)) {
    const roster = room.phase.match.roster;
    lapsed = room.seats.filter((s) => roleOf(roster, s.id) !== "bench" && overdue(s, MATCH_GRACE_MS)).map((s) => s.id);
  } else {
    for (const seat of room.seats.filter((s) => overdue(s, LOBBY_GRACE_MS))) {
      removeSeat(room, seat.id);
      changed = true;
    }
  }
  if (settleHost(room, connected, now)) changed = true;
  const emptyAt = presentSeats(room, connected).length ? null : (room.emptyAt ?? now);
  if (emptyAt !== room.emptyAt) {
    room.emptyAt = emptyAt;
    changed = true;
  }
  return { changed, lapsed };
}

/**
 * A roster seat ran out its grace during a live match. The special lapsing ends the match as
 * "specialLeft". A crew seat lapsing leaves the roster, and the last one ends it as "crewEmpty".
 * The seat itself stays in the room and is on the bench if it comes back.
 * @param {RoomRecord} room @param {SeatId} seat @returns {Effect}
 */
export const lapse = (room, seat) => dropFromMatch(room, seat);

/**
 * The phase clock.
 *   countdown, endsAt passed            -> playing
 *   playing, outcome given              -> roundEnd, 1 point to each seat on the winning side
 *   roundEnd, endsAt passed             -> countdown of the next round, or matchEnd("complete")
 * @param {RoomRecord} room @param {RoundOutcome | null} outcome  from the live sim this tick @param {number} now
 * @returns {Effect}
 */
export function advance(room, outcome, now) {
  const phase = room.phase;
  if (!isLive(phase)) return "none";
  const match = phase.match, timing = gameFor(match.game).config.match;
  if (phase.kind === "countdown") {
    if (now >= phase.endsAt) room.phase = { kind: "playing", match, startedAt: now, endsAt: now + timing.roundMs };
    return "none";
  }
  if (phase.kind === "playing") {
    if (!outcome) return "none";
    const winners = outcome.winner === "special" ? [match.roster.special] : match.roster.crew;
    for (const seat of winners) match.points[seat] = (match.points[seat] ?? 0) + 1;
    room.phase = { kind: "roundEnd", match, endsAt: now + timing.roundEndMs, outcome };
    return "none";
  }
  if (now < phase.endsAt) return "none";
  if (match.round >= match.rounds) {
    room.phase = { kind: "matchEnd", match, reason: "complete" };
    return "stopLive";
  }
  match.round += 1;
  room.phase = { kind: "countdown", match, endsAt: now + COUNTDOWN_MS };
  return "startRound";
}

/**
 * The live sim is gone (the Durable Object restarted, or a game module threw). A live phase becomes
 * matchEnd("interrupted") and keeps the points of finished rounds. Idempotent.
 * @param {RoomRecord} room @returns {boolean} changed
 */
export function interrupt(room) {
  if (!isLive(room.phase)) return false;
  room.phase = { kind: "matchEnd", match: room.phase.match, reason: "interrupted" };
  return true;
}

/**
 * The next moment the presence pass would change this record with nobody sending anything, or null.
 * @param {RoomRecord} room @param {number} now @returns {number | null}
 */
export function nextWake(room, now) {
  /** @type {number[]} */
  const at = [];
  if (room.emptyAt !== null) at.push(room.emptyAt + EMPTY_TTL_MS);
  const live = isLive(room.phase);
  for (const seat of room.seats) {
    if (seat.offlineSince === null) continue;
    if (seat.id === room.hostSeat) at.push(seat.offlineSince + HOST_GRACE_MS);
    at.push(seat.offlineSince + (live ? MATCH_GRACE_MS : LOBBY_GRACE_MS));
  }
  const due = at.filter((t) => t > now);
  return due.length ? Math.min(...due) : null;
}

/** @param {Phase} phase @returns {PhaseView} */
function phaseView(phase) {
  if (phase.kind === "lobby") return { kind: "lobby" };
  const { seed: _seed, ...match } = phase.match;
  return { ...phase, match };
}

/** @param {RoomRecord} room @param {SeatId} you @param {readonly SeatId[]} connected @param {number} now @returns {RoomFrame} */
export function roomFrame(room, you, connected, now) {
  return {
    t: "room",
    you,
    role: room.phase.kind === "lobby" ? null : roleOf(room.phase.match.roster, you),
    serverMs: now,
    room: {
      code: room.code,
      hostSeat: room.hostSeat,
      seats: room.seats.map((s) => ({ id: s.id, name: s.name, online: connected.includes(s.id), ready: s.ready })),
      game: room.game,
      settings: settingsOf(room),
      specialPick: room.specialPick,
      check: lobbyCheck(room, connected),
      catalog: catalog(),
      phase: phaseView(room.phase),
    },
  };
}
