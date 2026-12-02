# party-plaza design (candidate 1): one transport-free RoomHost, pure room machine, declarative game modules

## Problem

Three real-time asymmetric games share one room, one lobby, one Worker + DO namespace and one local node
server. The existing monorepo pattern (KoT) is turn-based: clone, act, persist, broadcast on each message,
and the worker and local server each re-implement room plumbing. Real time breaks three of its assumptions.
State changes 20 times a second with no message arriving. Persisting every change is too expensive. One
broadcast per room is a leak, because each viewer needs a different payload. The constraints this design
must honor are server authority over everything but raw input, per-viewer filtered snapshots as a security
boundary, one typed balance config per game, no slug conditionals outside the registry, seat-token reconnect
to the same role, and a room that survives anyone leaving.

## Usage (caller's view)

Three real call sites. The shells are thin. Games are four pure functions plus two tables.

### 1. The Durable Object is a port adapter (src/worker.js)

```js
export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      this.host = RoomHost.restore(await ctx.storage.get("room"), cfPort(ctx));
    });
  }
  async fetch(req) {
    const url = new URL(req.url), [, , code, action] = url.pathname.split("/");
    if (action === "socket") {
      const seat = await this.host.authorize(url.searchParams.get("token"));
      if (!seat) return json({ error: "This seat has expired." }, 403);
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment({ seat });
      this.host.connected(seat);           // closes an older tab (4001), clears offlineSince, starts ticking if live
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    const { status, body } = await this.host.http(action, code, await req.json().catch(() => ({})));
    return json(body, status);
  }
  webSocketMessage(ws, data) { this.host.message(ws.deserializeAttachment().seat, data); }
  webSocketClose(ws)         { this.host.disconnected(ws.deserializeAttachment().seat); }
  webSocketError(ws)         { this.host.disconnected(ws.deserializeAttachment().seat); }
  alarm()                    { this.host.wake(); }  // grace expiry, empty-room TTL
}
```

`local-server.mjs` builds the same `RoomHost` with a `memoryPort(sockets)` and forwards the same five
events. The tick loop, rate limits, sessions and broadcast live once, in `src/host.js`.

### 2. A game module (src/games/ghost-mansion.js)

```js
// @ts-check
import { CONFIG } from "../../public/games/ghost-mansion/config.js";
import { MAP } from "../../public/games/ghost-mansion/map.js";
import { moveAvatar } from "../../public/games/ghost-mansion/motion.js";

/** @type {GameModule<GhostSim, GhostView, GhostConfig>} */
export default {
  slug: "ghost-mansion",
  title: "Lantern Mansion",
  roles: {
    special: { key: "ghost",  label: "Ghost",  avatars: 1, buttons: ["dash"] },
    crew:    { key: "hunter", label: "Hunter", min: 1, max: 4, buttons: ["beam"] },
  },
  settings: [
    { key: "battery", label: "Battery", options: ["short", "normal", "long"], default: "normal" },
    { key: "lights",  label: "Mansion lights", options: ["dim", "dark"], default: "dim" },
  ],
  config: CONFIG,
  init: (start) => { throw Error("not implemented"); },
  step: (sim, inputs, dtMs) => { throw Error("not implemented"); },
  outcome: (sim) => { throw Error("not implemented"); },
  view(sim, viewer) {
    const ghost = sim.ghost;
    const seen = viewer.role === "special" || sim.revealedThisTick;
    return {
      hunters: sim.hunters.map(publicHunter),          // allowlist builders, never spread sim objects
      ghost: seen ? { x: q(ghost.x), y: q(ghost.y), hp: ghost.hp } : { hp: ghost.hp },
      near: viewer.role === "crew" ? proximityBand(sim, viewer.seat) : null,
      clock: Math.ceil(sim.msLeft / 1000),
      events: sim.events.filter((e) => e.audience === "all" || e.audience === viewer.role),
    };
  },
  dropSeat: (sim, seat) => { throw Error("not implemented"); },
  secrets: (sim, viewer) => (viewer.role === "special" || sim.revealedThisTick ? [] : [sim.ghost]),
};
```

### 3. The leak test drives every registered game through the real view path (test/leaks.test.js)

```js
for (const game of Object.values(REGISTRY)) {
  test(`${game.slug}: no viewer payload locates a secret`, () => {
    const { sim, viewers } = fuzzMatch(game, { seed: 7, crew: 4 });
    for (let t = 0; t < 2000; t++) {
      game.step(sim, randomInputs(viewers, t), TICK_MS);
      for (const v of viewers) {
        const payload = JSON.parse(encodeSnap({ tick: t, ack: 0, game: game.view(sim, v) }));
        assert.deepEqual(locatedSecrets(payload, game.secrets(sim, v)), [], `tick ${t} viewer ${v.role}`);
      }
    }
  });
}
```

`locatedSecrets` walks every object and array in the parsed payload and flags any numeric pair within
0.5 units of a secret position. A new game is covered the moment it enters the registry.

## Module map

```
party-plaza/
  package.json              dev (node local-server.mjs), test (node --test), check (tsc --noEmit --checkJs)
  tsconfig.json             checkJs over src/ and public/games/*/{config,map,motion}.js and public/geom.js
  wrangler.jsonc            one Worker, one DO class `Room` bound as ROOMS, assets = public/
  local-server.mjs          node:http + hand-rolled ws framing; memoryPort; same routes as the worker
  src/worker.js             Worker router (/api/create, /api/CODE/(join|resume|socket)), origin check, DO shell
  src/host.js               RoomHost: sessions, sockets-to-seats, rate limits, tick loop, input slots, broadcast, save policy
  src/room.js               pure room machine: seats, presence reconcile, host transfer, command table, phases, lobby check
  src/match.js              pure live-match ops: start round, step, drop seat, input edge detection, acks
  src/protocol.js           parse untrusted client JSON into ClientMsg; encode RoomFrame / SnapFrame
  src/registry.js           slug -> GameModule; assertGame() runs at import for every entry
  src/types.js              JSDoc typedefs for everything below (no runtime code)
  src/games/ghost-mansion.js  GameModule: ghost vs hunters, flashlight cones, battery, reveal flag
  src/games/sweet-day.js      GameModule: one player, two guards, candy pickup/drop, carry limit
  src/games/mario-chase.js    GameModule: runner vs chasers, distance band + zone clue cadence
  public/geom.js            vec math, circle-vs-AABB slide, segment raycast, cone test (shared by sims and client)
  public/games/<slug>/config.js   the typed balance object for that game (one per game)
  public/games/<slug>/map.js      static geometry and zones
  public/games/<slug>/motion.js   pure moveAvatar(avatar, axis, dtMs, map, cfg): server step and client prediction
  public/games/<slug>/render.js   canvas draw(view, interpolated, you)
  public/games/<slug>/controls.js keys -> axes/held/taps (sweet-day maps WASD to axes[0], arrows to axes[1])
  public/client-games.js    slug -> { render, controls, motion }; client side of the registry
  public/net.js             socket, seq counter, 20 Hz input sampler, snapshot buffer, interpolation, reconciliation
  public/app.js             landing (Create | Join), lobby (rendered from catalog in RoomFrame), table, post-match
  public/index.html, style.css, legal.js
  test/room.test.js         lobby check, role assignment, host transfer, grace expiry, rematch
  test/<slug>.test.js       rules per game against the pure module
  test/leaks.test.js        the registry-wide hidden-info fuzz above
  test/smoke.mjs            drives local-server over websockets: 3 games x create/join/start/reconnect/leave
```

Each game lives in two places: `src/games/<slug>.js` (authority, never served) and `public/games/<slug>/`
(what the client also needs: geometry, motion, balance, art). Code is not secret. Data is.

## Shape

### Shared room model (src/types.js)

```js
/** @typedef {string & {__brand: "SeatId"}} SeatId */
/** @typedef {"ghost-mansion" | "sweet-day" | "mario-chase"} GameSlug */
/** @typedef {"special" | "crew"} RoleKind */
/** @typedef {RoleKind | "bench"} ViewerRole  // bench: joined mid-match or dropped; sees the crew view */

/**
 * Persisted. Everything a restarted DO needs to keep the room alive; never the live sim.
 * @typedef RoomRecord
 * @prop {string} code
 * @prop {Seat[]} seats                      join order; earliest present seat inherits host
 * @prop {SeatId} hostSeat
 * @prop {Record<string, SeatId>} sessions   sha256(token) -> seat
 * @prop {GameSlug} game                     currently selected game
 * @prop {Record<GameSlug, Record<string,string>>} settings   per game, so switching games keeps choices
 * @prop {SeatId | "random"} specialPick
 * @prop {Phase} phase
 * @prop {number | null} emptyAt
 */

/**
 * @typedef Seat
 * @prop {SeatId} id
 * @prop {string} name
 * @prop {number} joinedAt
 * @prop {number | null} offlineSince    null while a socket is open; persisted so grace survives hibernation
 */

/**
 * The match is carried by every non-lobby phase, so "match without phase" cannot be written down.
 * @typedef {{kind: "lobby"}
 *   | {kind: "countdown", match: MatchRecord, endsAt: number}
 *   | {kind: "playing",   match: MatchRecord, startedAt: number}
 *   | {kind: "roundEnd",  match: MatchRecord, endsAt: number, outcome: RoundOutcome}
 *   | {kind: "matchEnd",  match: MatchRecord, reason: EndReason}} Phase
 */
/** @typedef {"complete" | "specialLeft" | "crewEmpty" | "interrupted" | "hostEnded"} EndReason */

/**
 * @typedef MatchRecord
 * @prop {GameSlug} game
 * @prop {Record<string,string>} settings   frozen at start
 * @prop {Roster} roster
 * @prop {number} round                     1-based
 * @prop {Record<SeatId, number>} points    updated only at roundEnd, so it is always persistable
 * @prop {number} seed
 */
/** @typedef {{special: SeatId, crew: SeatId[]}} Roster   crew shrinks when a seat is dropped */

/** In host memory only. Exists iff phase.kind is countdown | playing | roundEnd.
 * @typedef Live
 * @prop {GameModule<any, any, any>} game
 * @prop {unknown} sim
 * @prop {Map<SeatId, InputFrame>} inputs   one slot per seat; only that seat's socket writes it
 * @prop {Map<SeatId, number[]>} lastTaps   tap counters consumed by the previous step
 * @prop {Map<SeatId, number>} acks         seq of the frame each seat had in its slot at the last step
 * @prop {number} tick
 */
```

### Game module interface (src/types.js)

```js
/**
 * @template Sim, View, Cfg
 * @typedef GameModule
 * @prop {GameSlug} slug
 * @prop {string} title
 * @prop {RoleTable} roles
 * @prop {[] | [SettingDef] | [SettingDef, SettingDef]} settings   "max two" is the type
 * @prop {Cfg & {match: {rounds: number, roundMs: number}}} config  the one typed balance object
 * @prop {(start: RoundStart) => Sim} init                          called at countdown start of each round
 * @prop {(sim: Sim, inputs: ReadonlyMap<SeatId, TickInput>, dtMs: number) => void} step   mutates sim; single writer
 * @prop {(sim: Sim) => RoundOutcome | null} outcome
 * @prop {(sim: Sim, viewer: Viewer) => View} view                  the only path sim data takes to a socket
 * @prop {(sim: Sim, seat: SeatId) => void} dropSeat                crew seat gone for good; remove its avatar
 * @prop {(sim: Sim, viewer: Viewer) => {x: number, y: number}[]} secrets   test oracle; positions viewer must not locate
 */

/**
 * @typedef RoleTable
 * @prop {{key: string, label: string, avatars: 1 | 2, buttons: string[]}} special
 * @prop {{key: string, label: string, min: 1, max: 1 | 2 | 3 | 4, buttons: string[]}} crew
 */
/** @typedef {{key: string, label: string, options: string[], default: string}} SettingDef  choices only */
/** @typedef {{roster: Roster, settings: Record<string,string>, round: number, rng: () => number}} RoundStart */
/** @typedef {{seat: SeatId, role: ViewerRole}} Viewer */
/**
 * @typedef RoundOutcome
 * @prop {"special" | "crew"} winner
 * @prop {Record<SeatId, number>} points
 * @prop {string} headline                 e.g. "The ghost faded at 0:41"
 */

/** Domain input a game sees. Seq, counters and clamping are gone by now.
 * @typedef TickInput
 * @prop {{x: number, y: number}[]} axes   length === role.avatars, each |v| <= 1
 * @prop {number | null} aim               radians, or null when the role has no aim
 * @prop {number} held                     bitmask over role.buttons
 * @prop {number} pressed                  bitmask of buttons tapped since the previous step (edge, never lost)
 */
```

### Wire shapes (src/protocol.js)

```js
/** Client -> server, after parsing. Anything else is dropped with an error frame.
 * @typedef {{t: "in", frame: InputFrame}
 *   | {t: "cmd", cmd: Command}
 *   | {t: "sync"}} ClientMsg
 *
 * @typedef InputFrame
 * @prop {number} seq                     strictly increasing per seat; stale or duplicate frames are ignored
 * @prop {{x: number, y: number}[]} axes
 * @prop {number | null} aim
 * @prop {number} held
 * @prop {number[]} taps                  monotonic counter per button; a tap shorter than a tick still lands
 *
 * @typedef {{op: "pickGame", game: GameSlug}
 *   | {op: "setSetting", key: string, value: string}
 *   | {op: "pickSpecial", seat: SeatId | "random"}
 *   | {op: "start"} | {op: "rematch"} | {op: "toLobby"} | {op: "endMatch"}
 *   | {op: "leave"} | {op: "rename", name: string}} Command
 */

/** Server -> client. Two frame kinds with different cadences.
 * RoomFrame: on any record change (join, leave, presence, settings, phase). Small, rare.
 * @typedef RoomFrame
 * @prop {"room"} t
 * @prop {SeatId} you
 * @prop {ViewerRole | null} role          null in lobby
 * @prop {RoomView} room
 *
 * @typedef RoomView
 * @prop {string} code
 * @prop {SeatId} hostSeat
 * @prop {{id: SeatId, name: string, online: boolean}[]} seats
 * @prop {GameSlug} game
 * @prop {Record<string,string>} settings  of the selected game
 * @prop {SeatId | "random"} specialPick
 * @prop {LobbyCheck} check                start button state and its reason, computed by the server
 * @prop {CatalogEntry[]} catalog          title, roles, settings defs per game, straight from the registry
 * @prop {PhaseView} phase                 Phase minus seed; roster and points are public
 *
 * SnapFrame: every tick while live. Built per viewer.
 * @typedef SnapFrame
 * @prop {"snap"} t
 * @prop {number} tick
 * @prop {number} ack                      last input seq applied for this viewer
 * @prop {number} serverMs
 * @prop {unknown} game                    GameModule.view(sim, viewer), nothing else from the sim
 */
/** @typedef {{ok: true} | {ok: false, reason: string}} LobbyCheck */

/** @param {SeatId} seat @param {Live | null} live @param {unknown} raw @returns {ClientMsg} */
export function parseClient(raw, seat, live) { throw Error("not implemented"); }
// TODO: JSON.parse under 1 KB; for "in": clamp each axis to unit length, slice axes to
// registry role.avatars for this seat's role, mask held to role.buttons, reject non-finite numbers.
// Bench seats and lobby phases drop "in" frames silently. Role shape comes from the registry, not the slug.

/** @param {RoomFrame | SnapFrame} frame @returns {string} */
export function encode(frame) { throw Error("not implemented"); }
```

### Pure room machine (src/room.js)

```js
/** @param {string} code @param {string} name @param {SeatId} id @param {number} now @returns {RoomRecord} */
export function createRoom(code, name, id, now) { throw Error("not implemented"); }

/** Joins in any phase. A seat that joins mid-match is bench until the next start or rematch. */
export function joinRoom(room, name, id, now) { throw Error("not implemented"); }

/**
 * Who may run each command and when. The dispatcher reads this table; no command checks its own rights.
 * @type {Record<Command["op"], {who: "host" | "any", phases: Phase["kind"][]}>}
 */
export const COMMANDS = {
  pickGame:    { who: "host", phases: ["lobby", "matchEnd"] },   // from matchEnd it also returns to lobby
  setSetting:  { who: "host", phases: ["lobby"] },
  pickSpecial: { who: "host", phases: ["lobby", "matchEnd"] },
  start:       { who: "host", phases: ["lobby"] },
  rematch:     { who: "host", phases: ["matchEnd"] },
  toLobby:     { who: "host", phases: ["matchEnd"] },
  endMatch:    { who: "host", phases: ["countdown", "playing", "roundEnd"] },
  leave:       { who: "any",  phases: ["lobby", "countdown", "playing", "roundEnd", "matchEnd"] },
  rename:      { who: "any",  phases: ["lobby", "matchEnd"] },
};

/**
 * Applies a command to a clone. Throws Error(message) on a refused command, like KoT's act().
 * Returns what the host must do to the live sim, so room.js never touches a sim.
 * @returns {{room: RoomRecord, effect: "none" | "startRound" | "stopLive" | {drop: SeatId}}}
 */
export function command(room, seat, cmd, now, connected) { throw Error("not implemented"); }

/**
 * Table-driven start check. Reads only registry tables; no slug branches.
 * present = online or inside grace. 2..5 present seats; crew count within roles.crew min..max;
 * a picked special seat must be present; settings values must be in their SettingDef.options.
 * @param {RoomRecord} room @param {SeatId[]} present @returns {LobbyCheck}
 */
export function lobbyCheck(room, present) { throw Error("not implemented"); }

/**
 * Exactly one special per game, so assignment is generic: the picked seat, or rng over present seats;
 * every other present seat is crew. Seats in excess of roles.crew.max cannot exist because lobbyCheck failed first.
 * @param {SeatId[]} present @param {SeatId | "random"} pick @param {() => number} rng @returns {Roster}
 */
export function assignRoles(present, pick, rng) { throw Error("not implemented"); }

/**
 * Idempotent presence pass; run on every connect, disconnect, tick and alarm. Same inputs give the same record.
 * 1. offlineSince := null for connected seats, now for newly offline seats.
 * 2. Lobby/matchEnd: a seat offline longer than LOBBY_GRACE_MS (90 s) is removed with its session.
 *    In a live match: a seat offline longer than MATCH_GRACE_MS (20 s) is reported in `lapsed`.
 * 3. hostSeat := hostSeat if present, else the earliest-joined present seat, else unchanged.
 * 4. specialPick := "random" if it names a removed seat.
 * 5. emptyAt := now when no seat is connected, else null.
 * @returns {{room: RoomRecord, lapsed: SeatId[]}}
 */
export function reconcile(room, connected, now) { throw Error("not implemented"); }

/**
 * Phase clock. Pure: reads phase timers and the live outcome, returns the next phase.
 * countdown(endsAt passed) -> playing
 * playing(outcome != null or roundMs elapsed) -> roundEnd, points added to match.points
 * roundEnd(endsAt passed) -> countdown(round + 1) or matchEnd("complete") after config.match.rounds
 * @param {RoomRecord} room @param {RoundOutcome | null} outcome @param {number} now
 * @returns {{room: RoomRecord, effect: "none" | "startRound" | "stopLive"}}
 */
export function advance(room, outcome, now) { throw Error("not implemented"); }

/**
 * A lapsed seat during a live match. Special lapsed -> matchEnd("specialLeft").
 * Crew lapsed -> removed from roster (effect drop); last crew gone -> matchEnd("crewEmpty").
 * Inside the grace window nothing happens here: the avatar idles because its input slot is cleared on disconnect.
 */
export function lapse(room, seat, now) { throw Error("not implemented"); }

/** DO restarted with no live sim. Any live phase becomes matchEnd("interrupted"), points kept. Idempotent. */
export function restoreAfterEviction(room) { throw Error("not implemented"); }

/** @param {RoomRecord} room @param {SeatId} you @param {SeatId[]} connected @returns {RoomFrame} */
export function roomFrame(room, you, connected) { throw Error("not implemented"); }
```

### Live match ops (src/match.js)

```js
/** game.init with a seeded rng derived from match.seed + round. Fresh input slots. @returns {Live} */
export function startRound(match) { throw Error("not implemented"); }

/**
 * One fixed step. For each roster seat: read its slot (zero input if empty or offline), turn taps into
 * the `pressed` edge against lastTaps, record ack = slot.seq. Then game.step(sim, inputs, TICK_MS).
 * @param {Live} live @returns {RoundOutcome | null}
 */
export function stepLive(live) { throw Error("not implemented"); }

/** Stores a parsed frame if seq is newer than the slot's. Older or equal seq is a no-op (replays are harmless). */
export function offerInput(live, seat, frame) { throw Error("not implemented"); }

/** @param {Live} live @param {Roster} roster @param {SeatId} seat @returns {SnapFrame} */
export function snapFor(live, roster, seat, serverMs) { throw Error("not implemented"); }
// TODO: role = special | crew from roster, else bench. Bench gets view(sim, {seat, role: "bench"}),
// which every game must treat as the crew audience with no personal fields.
```

### Transport-free actor (src/host.js)

```js
/**
 * The only stateful object. Both shells construct one per room and forward five events to it.
 * @typedef HostPort
 * @prop {() => number} now
 * @prop {() => SeatId[]} connected                 seats with an open socket
 * @prop {(seat: SeatId, data: string) => void} send
 * @prop {(seat: SeatId, code: number, reason: string) => void} close
 * @prop {(record: RoomRecord | null) => void} save  fire-and-forget; DO output gates order the writes
 * @prop {(at: number | null) => void} wakeAt        DO alarm / setTimeout
 * @prop {(fn: () => void, ms: number) => () => void} every   interval; returns stop
 */

export const TICK_MS = 50;           // 20 Hz sim and snapshot rate
export const COUNTDOWN_MS = 3000;
export const ROUND_END_MS = 5000;

export class RoomHost {
  /** @param {RoomRecord | null} record @param {HostPort} port */
  static restore(record, port) { throw Error("not implemented"); }   // runs restoreAfterEviction, then reconcile

  /** create | join | resume. Seat tokens and hashing as in KoT. @returns {Promise<{status: number, body: object}>} */
  async http(action, code, body) { throw Error("not implemented"); }

  /** @param {string | null} token @returns {Promise<SeatId | null>} */
  async authorize(token) { throw Error("not implemented"); }

  /** Closes any older socket for the seat (4001), reconciles, sends RoomFrame, then a SnapFrame if live. */
  connected(seat) { throw Error("not implemented"); }

  /** Clears the seat's input slot (avatar idles), reconciles, broadcasts RoomFrame, schedules wakeAt for grace expiry. */
  disconnected(seat) { throw Error("not implemented"); }

  /**
   * Rate limit then parse. "in" -> offerInput only: no save, no broadcast; the next tick picks it up.
   * "cmd" -> room.command, apply effect to this.live, save, broadcast RoomFrame. Errors go back as {t:"err"}.
   * Buckets: inputs 40/s burst 20; commands 5/s burst 5.
   */
  message(seat, data) { throw Error("not implemented"); }

  /**
   * The tick. Runs only while this.live exists; started by effect "startRound", stopped by "stopLive".
   *   reconcile -> lapse each lapsed seat -> (playing) stepLive -> advance
   *   -> apply effect -> on phase change: save + RoomFrame to all -> SnapFrame per connected seat.
   * Synchronous end to end, so no message interleaves inside a tick.
   */
  tick() { throw Error("not implemented"); }

  /** Alarm: reconcile; delete the room after 30 min empty; otherwise re-arm for the next grace expiry. */
  wake() { throw Error("not implemented"); }
}
```

### Registry (src/registry.js)

```js
import ghostMansion from "./games/ghost-mansion.js";
import sweetDay from "./games/sweet-day.js";
import marioChase from "./games/mario-chase.js";

/** @type {Record<GameSlug, GameModule<any, any, any>>} */
export const REGISTRY = { "ghost-mansion": ghostMansion, "sweet-day": sweetDay, "mario-chase": marioChase };

/** Throws at import if a module breaks a table rule: slug matches its key, 1 + crew.max <= 5,
 * at most two settings, every default is in its options, config.match present. */
export function assertGame(game) { throw Error("not implemented"); }
for (const g of Object.values(REGISTRY)) assertGame(g);

/** @param {string} slug @returns {GameModule<any, any, any>} throws on an unknown slug */
export function gameFor(slug) { throw Error("not implemented"); }
```

### Tick and authority flow

1. A client samples its controls module at 20 Hz and on any change. It sends `{t:"in", seq, axes, aim, held, taps}`
   and applies the same frame locally through `public/games/<slug>/motion.js` to predict its own avatars.
2. `host.message` parses and clamps the frame against the registry role shape, then writes it into the seat's
   own slot. Nothing else happens on input. Sockets never share a write target, and the sim has one writer, the tick.
3. Each 50 ms `host.tick` reconciles presence, steps the sim with each seat's latest frame, advances the phase
   clock, and sends each connected seat `snapFor(live, roster, seat)`.
4. The client buffers snapshots and renders remote entities 100 ms behind `serverMs`. For its own avatars it
   drops inputs with `seq <= ack`, re-runs the rest from the authoritative position, and blends over 100 ms
   when the error is under `config.correction.snapDistance`. Above it, the client snaps.

### Hidden information

`GameModule.view` is the only function whose output reaches a socket from the sim. It is an allowlist
builder. It quantizes coordinates and never spreads sim objects. The ghost's position appears only when the
viewer is the ghost or `sim.revealedThisTick` is set by a beam hit or proximity this step. Chasers in
mario-chase get `{band: "far" | "near" | "close", zone: string}`, refreshed every `config.clue.everyMs`,
and never coordinates. The runner gets everything. sweet-day has little hidden state but goes through the
same path. Events carry an `audience` field and are filtered in the same `view`. The `secrets` oracle plus
`test/leaks.test.js` turn "no leaks" into a test that fails on the first leaky payload of any registered game.

### Reconnect, permanent disconnect, host transfer

Reconnect posts the seat token to `/resume` and opens `/socket`. The roster is keyed by `SeatId`, so the
role and avatar come back with no special path. Inside the 20 s grace the avatar idles, because the input
slot is cleared on disconnect. After grace, `reconcile` reports the seat lapsed and `lapse` ends the match
(`specialLeft`) or drops a crew avatar (`crewEmpty` when none remain). A seat that comes back after lapsing
is bench until the next start. Host transfer is step 3 of `reconcile`, so every event re-derives it the
same way. The lobby check recomputes from `present` on every RoomFrame, so the start button tracks departures.

## Tradeoffs accepted

- We accept losing a live round on DO eviction (`matchEnd: interrupted`, completed rounds' points kept) in
  exchange for a sim that never needs to be serializable or resumable. An active interval keeps the DO awake,
  so eviction is rare.
- We accept `step` mutating the sim in place, against KoT's clone-and-act, in exchange for no 20 Hz structuredClone.
  It is safe because the tick is the sim's only writer.
- We accept computing up to five views per tick (100 calls/s at most) in exchange for a per-viewer boundary with no
  audience caching that could serve the wrong cache entry.
- We accept settings being choice lists only. Lobby UI and validation then come from the table, and a numeric
  slider is a list of presets.
- We accept per-game client files outside `src/` (config, map, motion), so prediction and authority run the same code.

## Alternatives considered

- **Each shell owns its room plumbing, as in KoT.** It lost because the tick loop, grace timers and rate limits would
  exist twice and drift. The exposed surface is two big files, and the hidden capability is zero.
- **Games as reducers over a sim cloned each tick (`act(clone, input)`).** It lost because it costs a deep clone per tick
  and still needs a separate per-viewer filter. Mutation by a single writer is the same guarantee for less.
- **A game declares visibility rules (entity -> audience predicate) and a generic serializer filters them.** It lost
  because reveal logic such as cones, line of sight and clue cadence is game logic, and a generic filter either grows a
  DSL or leaks through "default visible". An allowlist `view` plus a registry-wide oracle test keeps the boundary honest.
- **A separate DO per match, linked to the room DO.** It lost because cross-DO input forwarding adds a hop of latency,
  and the room and match share one lifecycle anyway.
- **Persisting a sim checkpoint every few seconds.** It lost because resuming a real-time round after an eviction pause
  is worse play than ending it cleanly, and every sim would have to become serializable.

## Open questions and risks

- Should a match whose special player lapses end, or should the host be offered "pick a new special and restart the
  round"? This design ends the match and leaves rematch one click away.
- Is 20 s grace right for phones that background the tab? The sketch keeps it as one constant in `room.js`.
- Does 20 Hz carry the flashlight aim feel, or does aim need its own higher-rate field? Measure with the smoke harness first.
- The leak oracle catches coordinates. It does not catch an exact distance with a bearing that triangulates. View authors
  must quantize derived values too, and the oracle could grow a "derived" check if a game ships one.

## Next implementation step

Write `src/types.js`, `src/room.js` and `test/room.test.js` against a stub game module, then the host and the leak test,
before the first real game.
