// @ts-check
// Live match ops. The only code that calls into a game module while a match runs. It turns raw input
// frames into the TickInput a game sees, and builds the one snapshot each viewer is allowed.
import { gameFor } from "../public/shared/registry.js";
import { clampUnit, seededRng } from "../public/shared/geom.js";
import { roleOf } from "./room.js";

export const TICK_MS = 50;
export const PING_GAP_MS = 700;

/** How many axes and buttons a seat's role has.
 * @param {GameModule} game @param {RoleKind} role */
function inputShape(game, role) {
  return { avatars: role === "special" ? game.roles.special.avatars : 1, buttons: game.roles[role].buttons.length };
}

/** `game.init` with an rng seeded from the match and the round, and fresh input slots.
 * @param {MatchRecord} match @returns {Live} */
export function startRound(match) {
  const game = gameFor(match.game);
  const sim = game.init({
    roster: structuredClone(match.roster),
    settings: { ...match.settings },
    round: match.round,
    rng: seededRng(match.seed + match.round * 7919),
  });
  return { game, sim, inputs: new Map(), lastTaps: new Map(), pingAt: new Map(), tick: 0, simAt: null };
}

/**
 * Stores a frame in the seat's slot, cut to the seat's role: one axis per avatar, held masked to the
 * role's buttons. A frame whose seq is not newer than the slot's is ignored, so replays are harmless.
 * The first frame after `resetInput` only sets the tap baseline. It cannot press anything.
 * @param {Live} live @param {Roster} roster @param {SeatId} seat @param {InputFrame} frame @returns {boolean} stored
 */
export function offerInput(live, roster, seat, frame) {
  const role = roleOf(roster, seat);
  if (role === "bench") return false;
  const prev = live.inputs.get(seat);
  if (prev && frame.seq <= prev.seq) return false;
  const { avatars, buttons } = inputShape(live.game, role);
  /** @type {InputFrame} */
  const shaped = {
    seq: frame.seq,
    axes: Array.from({ length: avatars }, (_, i) => clampUnit(frame.axes[i] ?? { x: 0, y: 0 })),
    aim: frame.aim,
    held: frame.held & ((1 << buttons) - 1),
    taps: Array.from({ length: buttons }, (_, i) => frame.taps[i] ?? 0),
  };
  if (!prev) live.lastTaps.set(seat, shaped.taps);
  live.inputs.set(seat, shaped);
  return true;
}

/** Empties the seat's slot, so its avatars idle and its next socket may restart seq and tap counters.
 * @param {Live} live @param {SeatId} seat */
export function resetInput(live, seat) {
  live.inputs.delete(seat);
  live.lastTaps.delete(seat);
}

/**
 * One fixed step: every roster seat's latest frame becomes a TickInput, then `step`, then `outcome`.
 * Throws when the game breaks its contract, so the host can end the match instead of the room.
 * @param {Live} live @param {Roster} roster @param {boolean} timeUp @returns {RoundOutcome | null}
 */
export function stepLive(live, roster, timeUp) {
  /** @type {Map<SeatId, TickInput>} */
  const inputs = new Map();
  for (const seat of [roster.special, ...roster.crew]) {
    const slot = live.inputs.get(seat);
    if (!slot) {
      const { avatars } = inputShape(live.game, /** @type {RoleKind} */ (roleOf(roster, seat)));
      inputs.set(seat, { axes: Array.from({ length: avatars }, () => ({ x: 0, y: 0 })), aim: null, held: 0, pressed: 0 });
      continue;
    }
    const last = live.lastTaps.get(seat) ?? slot.taps;
    let pressed = 0;
    slot.taps.forEach((count, i) => {
      if (count > (last[i] ?? 0)) pressed |= 1 << i;
    });
    live.lastTaps.set(seat, slot.taps);
    inputs.set(seat, { axes: slot.axes, aim: slot.aim, held: slot.held, pressed });
  }
  live.game.step(live.sim, inputs, TICK_MS);
  live.tick += 1;
  const outcome = live.game.outcome(live.sim, timeUp);
  if (!outcome) {
    if (timeUp) throw new Error(`${live.game.slug}: outcome(sim, true) returned nothing`);
    return null;
  }
  if (outcome.winner !== "special" && outcome.winner !== "crew") throw new Error(`${live.game.slug}: outcome has no winner`);
  return { winner: outcome.winner, headline: String(outcome.headline ?? "") };
}

/** A crew seat is gone for good.
 * @param {Live} live @param {SeatId} seat */
export function dropLive(live, seat) {
  live.game.dropSeat(live.sim, seat);
  resetInput(live, seat);
}

/**
 * Routes a callout to the game, at most one per PING_GAP_MS per seat. Bench seats have no voice.
 * @param {Live} live @param {Roster} roster @param {SeatId} seat @param {PingPayload} payload @param {number} now
 * @returns {boolean} delivered
 */
export function pingLive(live, roster, seat, payload, now) {
  if (!live.game.ping || roleOf(roster, seat) === "bench") return false;
  const last = live.pingAt.get(seat);
  if (last !== undefined && now - last < PING_GAP_MS) return false;
  live.pingAt.set(seat, now);
  live.game.ping(live.sim, seat, payload);
  return true;
}

/** The only place a sim becomes bytes for a socket: `view` for this seat's role, nothing else.
 * @param {Live} live @param {Roster} roster @param {SeatId} seat @param {number} serverMs @returns {SnapFrame} */
export function snapFor(live, roster, seat, serverMs) {
  return { t: "snap", tick: live.tick, serverMs, game: live.game.view(live.sim, { seat, role: roleOf(roster, seat) }) };
}
