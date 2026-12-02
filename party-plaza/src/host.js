// @ts-check
// RoomHost: the one stateful object of a room. The Worker's Durable Object and the node server each
// build one over a HostPort and forward the same events to it: http, authorize, connected,
// disconnected, message, wake. It owns the record, the live sim, the tick and the save policy.
import { encode, parseClient } from "./protocol.js";
import { EMPTY_TTL_MS, advance, cleanName, command, createRoom, interrupt, isLive, joinRoom, lapse, nextWake, reconcile, roomFrame } from "./room.js";
import { TICK_MS, dropLive, offerInput, pingLive, resetInput, snapFor, startRound, stepLive } from "./match.js";

const MAX_CATCHUP_STEPS = 4;

/** Token buckets per seat. Inputs arrive at up to about 30 frames a second, so 40 leaves headroom. */
const LIMITS = /** @type {const} */ ({
  input: { perSec: 40, burst: 20 },
  command: { perSec: 5, burst: 5 },
});

/** @param {string} text */
async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export class RoomHost {
  /** @param {RoomRecord | null} record @param {HostPort} port */
  constructor(record, port) {
    /** @type {RoomRecord | null} */
    this.record = record;
    this.port = port;
    /** @type {Live | null} */
    this.live = null;
    /** @type {(() => void) | null} */
    this.stopTick = null;
    /** @type {Map<SeatId, {input: number, command: number, at: number}>} */
    this.buckets = new Map();
  }

  /**
   * A host for a stored record, or an empty host for a code nobody has created yet. A record stored
   * mid-match has lost its sim, so that match ends as "interrupted".
   * @param {RoomRecord | null | undefined} record @param {HostPort} port
   */
  static restore(record, port) {
    const host = new RoomHost(record ?? null, port);
    if (host.record) host.settle(interrupt(host.record));
    return host;
  }

  /**
   * create, join and resume. Seats are bearer tokens; only their sha256 is stored.
   * @param {string} action @param {string} code @param {any} body
   * @returns {Promise<{status: number, body: object}>}
   */
  async http(action, code, body) {
    try {
      if (action === "resume") {
        const seat = await this.authorize(body?.token);
        if (!seat) return { status: this.record ? 403 : 404, body: { error: this.record ? "This seat has expired." : "That room does not exist or has closed." } };
        return { status: 200, body: { code: this.record.code, id: seat, token: body.token } };
      }
      if (action !== "create" && action !== "join") return { status: 404, body: { error: "Not found." } };
      const name = cleanName(body?.name), id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
      // Hash before touching the record: nothing below this line awaits, so no other event interleaves.
      const key = await sha256(token), now = this.port.now();
      if (action === "create") {
        if (this.record) return { status: 409, body: { error: "Code occupied." } };
        this.record = createRoom(code, name, id, now);
      } else {
        if (!this.record) return { status: 404, body: { error: "That room does not exist or has closed." } };
        joinRoom(this.record, name, id, now);
      }
      this.record.sessions[key] = id;
      this.settle(true);
      return { status: 200, body: { code: this.record.code, id, token } };
    } catch (err) {
      return { status: 400, body: { error: /** @type {Error} */ (err).message } };
    }
  }

  /** @param {unknown} token @returns {Promise<SeatId | null>} */
  async authorize(token) {
    if (typeof token !== "string" || !token || token.length > 200) return null;
    const key = await sha256(token), room = this.record;
    if (!room || !Object.hasOwn(room.sessions, key)) return null;
    const seat = room.sessions[key];
    return room.seats.some((s) => s.id === seat) ? seat : null;
  }

  /**
   * A socket for this seat just opened. The adapter has already closed the seat's older sockets.
   * @param {SeatId} seat
   */
  connected(seat) {
    if (!this.record) return;
    if (this.live) resetInput(this.live, seat);
    if (!this.settle(false)) this.sendRoom(seat);
    this.sendSnap(seat);
  }

  /** A socket of this seat closed. @param {SeatId} seat */
  disconnected(seat) {
    if (!this.record) return;
    if (this.live && !this.port.connected().includes(seat)) resetInput(this.live, seat);
    this.settle(false);
  }

  /**
   * One websocket message from a seat. An input frame only lands in the seat's slot for the next
   * tick. A command goes through the room machine, then save and broadcast.
   * @param {SeatId} seat @param {unknown} data
   */
  message(seat, data) {
    if (!this.record) return;
    const now = this.port.now();
    /** @type {ClientMsg} */
    let msg;
    try {
      msg = parseClient(data);
    } catch (err) {
      // Refusals are replies, so they spend command tokens. A seat sending junk cannot make the room echo without bound.
      if (this.take(seat, "command", now)) this.port.send(seat, encode({ t: "err", message: /** @type {Error} */ (err).message }));
      return;
    }
    try {
      if (msg.t === "in") {
        const phase = this.record.phase;
        if (this.take(seat, "input", now) && this.live && phase.kind === "playing") offerInput(this.live, phase.match.roster, seat, msg.frame);
        return;
      }
      if (!this.take(seat, "command", now)) throw new Error("Please slow down.");
      if (msg.t === "sync") {
        this.sendRoom(seat);
        this.sendSnap(seat);
        return;
      }
      const { room, effect } = command(this.record, seat, msg.cmd, { now, connected: this.port.connected(), rng: Math.random });
      if (typeof effect === "object" && "ping" in effect) {
        const phase = this.record.phase;
        if (!this.live || !isLive(phase)) return;
        this.guard(() => pingLive(this.live, phase.match.roster, seat, effect.ping, now));
        if (this.record.phase !== phase) this.settle(true);
        return;
      }
      this.record = room;
      this.apply(effect);
      this.settle(true);
    } catch (err) {
      this.port.send(seat, encode({ t: "err", message: /** @type {Error} */ (err).message }));
    }
  }

  /**
   * One 20 Hz step. Runs only while a match is live. Synchronous, so no message lands inside it.
   * The record is saved and broadcast only when it changed. Snapshots go out every tick.
   */
  tick() {
    const room = this.record;
    if (!room || !this.live) return this.stopLive();
    const now = this.port.now(), before = room.phase;
    let { changed, lapsed } = reconcile(room, this.port.connected(), now);
    for (const seat of lapsed) {
      this.apply(lapse(room, seat));
      changed = true;
    }
    let outcome = null;
    if (this.live && room.phase.kind === "playing") {
      // Timers fire late (about 62 ms on Windows), so step by elapsed wall time to keep game speed real.
      const { match, endsAt, startedAt } = room.phase, live = this.live;
      live.simAt = Math.max(live.simAt ?? startedAt, now - TICK_MS * MAX_CATCHUP_STEPS);
      while (!outcome && this.live === live && live.simAt + TICK_MS <= now) {
        const at = (live.simAt += TICK_MS), lastStep = at + TICK_MS > now;
        outcome = this.guard(() => stepLive(live, match.roster, at >= endsAt || (lastStep && now >= endsAt))) ?? null;
      }
    }
    if (this.live) this.apply(advance(room, outcome, now));
    /** @type {[SeatId, string][]} */
    const snaps = [];
    if (this.live && isLive(room.phase)) {
      const roster = room.phase.match.roster;
      this.guard(() => {
        for (const seat of this.port.connected()) snaps.push([seat, encode(snapFor(this.live, roster, seat, now))]);
      });
    }
    if (changed || room.phase !== before) this.commit();
    if (this.live) for (const [seat, data] of snaps) this.port.send(seat, data);
  }

  /** The port's alarm: grace windows may have run out, or the room has sat empty for EMPTY_TTL_MS. */
  wake() {
    const room = this.record;
    if (!room) return;
    const now = this.port.now();
    if (room.emptyAt !== null && now - room.emptyAt >= EMPTY_TTL_MS) return this.close();
    if (!this.settle(false)) this.port.wakeAt(nextWake(room, now));
  }

  // ---- internals ---------------------------------------------------------------------------

  /**
   * Runs the presence pass and whatever it triggers, then commits when anything changed.
   * @param {boolean} dirty  the caller already changed the record
   * @returns {boolean} committed
   */
  settle(dirty) {
    const room = this.record;
    const { changed, lapsed } = reconcile(room, this.port.connected(), this.port.now());
    for (const seat of lapsed) this.apply(lapse(room, seat));
    if (!dirty && !changed && !lapsed.length) return false;
    this.commit();
    return true;
  }

  /** The record changed: drop sockets whose seat is gone, save, re-arm the alarm, tell everyone. */
  commit() {
    const room = this.record;
    for (const seat of this.port.connected()) {
      if (!room.seats.some((s) => s.id === seat)) this.port.close(seat, 4002, "Removed from the room");
    }
    if (!room.seats.length) return this.close();
    const now = this.port.now(), connected = this.port.connected();
    this.port.save(room);
    this.port.wakeAt(nextWake(room, now));
    for (const seat of room.seats) {
      if (connected.includes(seat.id)) this.port.send(seat.id, encode(roomFrame(room, seat.id, connected, now)));
    }
  }

  /** Deletes the room. */
  close() {
    for (const seat of this.port.connected()) this.port.close(seat, 4002, "Room closed");
    this.record = null;
    this.stopLive();
    this.port.wakeAt(null);
    this.port.save(null);
  }

  /** @param {Effect} effect */
  apply(effect) {
    if (effect === "none") return;
    if (effect === "stopLive") return this.stopLive();
    if (effect === "startRound") {
      const phase = this.record.phase;
      this.live = isLive(phase) ? (this.guard(() => startRound(phase.match)) ?? null) : null;
      if (this.live) this.stopTick ??= this.port.every(() => this.tick(), TICK_MS);
      return;
    }
    if ("drop" in effect && this.live) this.guard(() => dropLive(this.live, effect.drop));
  }

  stopLive() {
    this.live = null;
    this.stopTick?.();
    this.stopTick = null;
  }

  /**
   * Runs game-module code. A game that throws ends its match as "interrupted". The room, its seats
   * and its sockets carry on, and the caller sees the phase change.
   * @template T @param {() => T} fn @returns {T | undefined}
   */
  guard(fn) {
    try {
      return fn();
    } catch (err) {
      console.error(`[party-plaza] room ${this.record?.code}: game module failed`, err);
      if (this.record) interrupt(this.record);
      this.stopLive();
      return undefined;
    }
  }

  /** @param {SeatId} seat */
  sendRoom(seat) {
    const connected = this.port.connected();
    this.port.send(seat, encode(roomFrame(this.record, seat, connected, this.port.now())));
  }

  /** The current snapshot for one seat, when a match is live. @param {SeatId} seat */
  sendSnap(seat) {
    const phase = this.record.phase;
    if (!this.live || !isLive(phase)) return;
    const data = this.guard(() => encode(snapFor(this.live, phase.match.roster, seat, this.port.now())));
    if (data) this.port.send(seat, data);
    else this.settle(true);
  }

  /** Spends one token from a seat's bucket. @param {SeatId} seat @param {keyof typeof LIMITS} kind @param {number} now */
  take(seat, kind, now) {
    let bucket = this.buckets.get(seat);
    if (!bucket) this.buckets.set(seat, (bucket = { input: LIMITS.input.burst, command: LIMITS.command.burst, at: now }));
    const elapsed = Math.max(0, now - bucket.at) / 1000;
    bucket.at = now;
    bucket.input = Math.min(LIMITS.input.burst, bucket.input + elapsed * LIMITS.input.perSec);
    bucket.command = Math.min(LIMITS.command.burst, bucket.command + elapsed * LIMITS.command.perSec);
    if (bucket[kind] < 1) return false;
    bucket[kind] -= 1;
    return true;
  }
}

export { TICK_MS };
