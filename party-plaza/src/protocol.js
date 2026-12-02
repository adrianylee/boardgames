// @ts-check
// The wire boundary. Everything a socket sends is parsed here into a ClientMsg or refused. Code past
// this file trusts the shapes it is handed.

const MAX_MESSAGE_CHARS = 2000;
const MAX_AXES = 2;
const MAX_BUTTONS = 8;

class WireError extends Error {}
/** @param {string} message @returns {never} */
const refuse = (message) => {
  throw new WireError(message);
};

/** @typedef {(v: unknown) => any} Field */
/** @type {(max: number) => Field} */
const text = (max) => (v) => (typeof v === "string" && v.length <= max ? v : refuse("Malformed command."));
/** @type {Field} */
const bool = (v) => (typeof v === "boolean" ? v : refuse("Malformed command."));
/** @type {Field} */
const coord = (v) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e6 ? v : refuse("Malformed command."));
/** @type {(inner: Field) => Field} */
const optional = (inner) => (v) => (v === undefined || v === null ? undefined : inner(v));

/**
 * The fields each command carries. A command op missing here cannot be parsed, and no other field of
 * the client's object survives parsing. Who may run a command, and when, is COMMANDS in room.js.
 * @type {Record<Command["op"], Record<string, Field>>}
 */
export const COMMAND_FIELDS = {
  pickGame: { game: text(40) },
  setSetting: { key: text(40), value: text(40) },
  pickSpecial: { seat: text(64) },
  ready: { value: bool },
  start: {},
  rematch: {},
  toLobby: {},
  endMatch: {},
  leave: {},
  kick: { seat: text(64) },
  rename: { name: text(200) },
  ping: { zone: optional(text(40)), x: optional(coord), y: optional(coord) },
};

/** @param {unknown} v @param {number} max */
const isCount = (v, max) => Number.isInteger(v) && /** @type {number} */ (v) >= 0 && /** @type {number} */ (v) <= max;

/** @param {any} m @returns {InputFrame} */
function parseInput(m) {
  if (!isCount(m.seq, Number.MAX_SAFE_INTEGER)) refuse("Malformed input.");
  if (!Array.isArray(m.axes) || m.axes.length > MAX_AXES) refuse("Malformed input.");
  const axes = m.axes.map((/** @type {any} */ a) => {
    if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) refuse("Malformed input.");
    return { x: a.x, y: a.y };
  });
  const aim = m.aim === null || m.aim === undefined ? null : Number.isFinite(m.aim) ? m.aim : refuse("Malformed input.");
  if (!isCount(m.held, (1 << MAX_BUTTONS) - 1)) refuse("Malformed input.");
  const taps = m.taps ?? [];
  if (!Array.isArray(taps) || taps.length > MAX_BUTTONS || !taps.every((c) => isCount(c, Number.MAX_SAFE_INTEGER))) refuse("Malformed input.");
  return { seq: m.seq, axes, aim, held: m.held, taps: [...taps] };
}

/** @param {any} m @returns {Command} */
function parseCommand(m) {
  if (typeof m.op !== "string" || !Object.hasOwn(COMMAND_FIELDS, m.op)) refuse("Unknown command.");
  /** @type {Record<string, unknown>} */
  const cmd = { op: m.op };
  for (const [key, field] of Object.entries(COMMAND_FIELDS[/** @type {Command["op"]} */ (m.op)])) {
    const value = field(m[key]);
    if (value !== undefined) cmd[key] = value;
  }
  return /** @type {Command} */ (/** @type {unknown} */ (cmd));
}

/**
 * Throws an Error whose message is safe to send back in an err frame.
 * @param {unknown} raw  one websocket message
 * @returns {ClientMsg}
 */
export function parseClient(raw) {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_CHARS) refuse("Message too large.");
  /** @type {any} */
  let m;
  try {
    m = JSON.parse(/** @type {string} */ (raw));
  } catch {
    refuse("Malformed message.");
  }
  if (!m || typeof m !== "object" || Array.isArray(m)) refuse("Malformed message.");
  if (m.t === "in") return { t: "in", frame: parseInput(m) };
  if (m.t === "cmd") return { t: "cmd", cmd: parseCommand(m) };
  if (m.t === "sync") return { t: "sync" };
  return refuse("Unknown message.");
}

/** @param {RoomFrame | SnapFrame | ErrFrame} frame @returns {string} */
export const encode = (frame) => JSON.stringify(frame);
