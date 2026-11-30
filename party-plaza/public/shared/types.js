// @ts-check
// JSDoc typedefs only. This file has no imports or exports on purpose: tsc treats it as a script, so
// every typedef below is global and usable by bare name (`@type {GameModule<Sim, View, Cfg>}`) in any
// checked file under src/ and public/. Nothing loads it at runtime.

/** @typedef {string & {__brand?: "SeatId"}} SeatId */
/** @typedef {string} GameSlug  A key of REGISTRY in registry.js, the only file that names games. */
/** @typedef {"special" | "crew"} RoleKind */
/** @typedef {RoleKind | "bench"} ViewerRole  bench joined mid-match or was dropped. It sees the crew audience with no personal fields. */

// ---------------------------------------------------------------------------------------------
// Game module contract (public/games/<slug>/rules.js default export)
// ---------------------------------------------------------------------------------------------

/**
 * @template [Sim=any]
 * @template [View=any]
 * @template [Cfg=object]
 * @typedef GameModule
 * @prop {GameSlug} slug  must equal its REGISTRY key
 * @prop {string} title
 * @prop {string} inspiredBy  one line of credit for the gameplay structure, shown in the lobby
 * @prop {string} blurb  one or two lobby sentences
 * @prop {RoleTable} roles
 * @prop {SettingDef[]} settings  at most two, choice lists only
 * @prop {Cfg & {match: MatchConfig}} config  the one typed balance object
 * @prop {(start: RoundStart) => Sim} init
 *   Called once per round, when its countdown starts. The sim is in host memory only and is never
 *   serialized, so it may hold Maps, Sets and typed arrays.
 * @prop {(sim: Sim, inputs: ReadonlyMap<SeatId, TickInput>, dtMs: number) => void} step
 *   Mutates the sim. Called only while the phase is `playing`, once per 50 ms tick, with one entry for
 *   every roster seat. A seat that is offline or has sent nothing gets the zero input.
 * @prop {(sim: Sim, timeUp: boolean) => RoundOutcome | null} outcome
 *   Called after every step. The host owns the round clock (`config.match.roundMs` of wall time).
 *   When `timeUp` is true the game MUST return an outcome. Returning null then ends the match as
 *   "interrupted".
 * @prop {(sim: Sim, viewer: Viewer) => View} view
 *   The only path sim data takes to a socket. Build it as an allowlist: new objects with named
 *   fields, never a spread or a reference to a sim object. It must survive JSON.stringify.
 *   It is called in countdown, playing and roundEnd, for special, crew and bench viewers.
 * @prop {(sim: Sim, seat: SeatId) => void} dropSeat  a crew seat is gone for good. Remove its avatar.
 * @prop {(sim: Sim, viewer: Viewer) => {x: number, y: number}[]} secrets
 *   Test oracle. Every world position this viewer must not be able to locate right now. Derive it
 *   from the sim's own visibility rule and not from what `view` happened to emit.
 * @prop {(sim: Sim, seat: SeatId, payload: PingPayload) => void} [ping]
 *   Optional callout. Push a sim event with an audience and a ttl. The host has already rate
 *   limited it to one per 700 ms per seat. Events reach clients only through `view`.
 */

/**
 * @typedef MatchConfig
 * @prop {number} rounds       rounds per match
 * @prop {number} roundMs      round length; the host ends the round by timer at this mark
 * @prop {number} roundEndMs   how long roundEnd shows before the next countdown, about 3000
 */

/**
 * @typedef RoleTable
 * @prop {{key: string, label: string, avatars: 1 | 2, buttons: string[]}} special
 * @prop {{key: string, label: string, min: 1, max: 1 | 2 | 3 | 4, buttons: string[]}} crew
 */
/** @typedef {{key: string, label: string, options: string[], default: string}} SettingDef */
/**
 * @typedef RoundStart
 * @prop {Roster} roster
 * @prop {Record<string, string>} settings  validated against the game's SettingDef options
 * @prop {number} round  1-based
 * @prop {() => number} rng  seeded from the match seed and the round, uniform in [0, 1)
 */
/** @typedef {{seat: SeatId, role: ViewerRole}} Viewer */
/**
 * @typedef RoundOutcome
 * @prop {RoleKind} winner  every roster seat on that side earns 1 point; the room adds it
 * @prop {string} headline  such as "The ghost faded at 0:41"
 */
/**
 * What a game sees for one seat on one tick. Seq, tap counters and clamping are already handled.
 * @typedef TickInput
 * @prop {{x: number, y: number}[]} axes  length is roles.special.avatars for the special seat and 1 for crew; each vector has length <= 1
 * @prop {number | null} aim  radians, or null when the client sent none (also null for an offline seat)
 * @prop {number} held  bitmask over the role's buttons, bit i is buttons[i]
 * @prop {number} pressed  bitmask of buttons tapped since the previous step; an edge is never lost
 */
/** @typedef {{zone?: string, x?: number, y?: number}} PingPayload */
/** @typedef {{slug: GameSlug, title: string, inspiredBy: string, blurb: string, roles: RoleTable, settings: SettingDef[]}} CatalogEntry */

// ---------------------------------------------------------------------------------------------
// Game client contract (public/games/<slug>/client.js default export)
// ---------------------------------------------------------------------------------------------

/**
 * @typedef GameClient
 * @prop {{w: number, h: number}} [world]  world size in units, default 1600 x 900
 * @prop {(role: ViewerRole) => {keys: string, action: string}[]} controls
 * @prop {(role: ViewerRole, keys: ReadonlySet<string>, pointer: {x: number, y: number, down: boolean} | null, view: any)
 *          => {axes: {x: number, y: number}[], aim: number | null, held: number, pressed: number}} sample
 *   view is the newest snapshot. Every game view carries `me` (the viewer's own avatar positions), so
 *   aim can be computed from the pointer.
 * @prop {(latest: any, role: ViewerRole, you: string) => ({x: number, y: number, w: number, h: number} | null)} [camera]
 *   World rect to show, such as a follow camera for a local view. Null or absent shows the whole world.
 * @prop {(g: CanvasRenderingContext2D, scene: Scene) => void} draw  the context is already in world units and clipped
 * @prop {(view: any, role: ViewerRole) => Hud} hud
 * @prop {(prev: any, next: any, role: ViewerRole) => string[]} [cues]
 * @prop {(key: string, view: any, role: ViewerRole, pointer: {x: number, y: number} | null) => (null | PingPayload)} [pingFor]
 *   key is Digit1..Digit6 or "RightClick".
 */
/**
 * @typedef Scene
 * @prop {any} prev
 * @prop {any} next
 * @prop {number} alpha  0..1 between prev and next
 * @prop {any} latest  newest snapshot, for drawing your own avatars without interpolation delay
 * @prop {any} viewport  view2d viewport (scale and world rect)
 * @prop {string} you
 * @prop {ViewerRole} role
 * @prop {number} width  CSS px
 * @prop {number} height  CSS px
 * @prop {number} now  performance.now()
 */
/**
 * @typedef Hud
 * @prop {string} objective
 * @prop {{label: string, value: string, tone?: "special" | "crew" | "warn"}[]} chips
 * @prop {string} [alert]
 * @prop {number} [vignette]  0..1
 */

// ---------------------------------------------------------------------------------------------
// Room record (persisted) and phases
// ---------------------------------------------------------------------------------------------

/**
 * Everything a restarted Durable Object needs to keep the room alive. Never the live sim.
 * @typedef RoomRecord
 * @prop {string} code
 * @prop {Seat[]} seats  join order
 * @prop {SeatId} hostSeat
 * @prop {Record<string, SeatId>} sessions  sha256(token) -> seat
 * @prop {GameSlug} game  the selected game
 * @prop {Record<GameSlug, Record<string, string>>} settings  per game, so switching games keeps choices
 * @prop {SeatId | "random"} specialPick
 * @prop {Phase} phase
 * @prop {number | null} emptyAt  when the last socket closed
 */
/**
 * @typedef Seat
 * @prop {SeatId} id
 * @prop {string} name
 * @prop {number} joinedAt
 * @prop {number | null} offlineSince  null while a socket is open
 * @prop {boolean} ready
 */
/**
 * Every non-lobby phase carries its match, so "a match without a phase" cannot be written down.
 * @typedef {{kind: "lobby"}
 *   | {kind: "countdown", match: MatchRecord, endsAt: number}
 *   | {kind: "playing", match: MatchRecord, startedAt: number, endsAt: number}
 *   | {kind: "roundEnd", match: MatchRecord, endsAt: number, outcome: RoundOutcome}
 *   | {kind: "matchEnd", match: MatchRecord, reason: EndReason}} Phase
 */
/** @typedef {"complete" | "specialLeft" | "crewEmpty" | "interrupted" | "hostEnded"} EndReason */
/** @typedef {"countdown" | "playing" | "roundEnd"} LiveKind */
/**
 * @typedef MatchRecord
 * @prop {GameSlug} game
 * @prop {Record<string, string>} settings  frozen at start
 * @prop {Roster} roster
 * @prop {Record<SeatId, string>} names  frozen at start, so a scoreboard outlives a removed seat
 * @prop {number} round  1-based
 * @prop {number} rounds  config.match.rounds at start
 * @prop {Record<SeatId, number>} points  changes only at roundEnd
 * @prop {number} seed  server only
 */
/** @typedef {{special: SeatId, crew: SeatId[]}} Roster  crew shrinks when a seat is dropped */
/** @typedef {{ok: true} | {ok: false, reason: string}} LobbyCheck */

// ---------------------------------------------------------------------------------------------
// Wire shapes
// ---------------------------------------------------------------------------------------------

/**
 * @typedef InputFrame
 * @prop {number} seq  strictly increasing per socket; stale and duplicate frames are ignored
 * @prop {{x: number, y: number}[]} axes
 * @prop {number | null} aim
 * @prop {number} held
 * @prop {number[]} taps  monotonic counter per button, so a tap shorter than a tick still lands
 */
/**
 * @typedef {{op: "pickGame", game: GameSlug}
 *   | {op: "setSetting", key: string, value: string}
 *   | {op: "pickSpecial", seat: SeatId | "random"}
 *   | {op: "ready", value: boolean}
 *   | {op: "start"} | {op: "rematch"} | {op: "toLobby"} | {op: "endMatch"}
 *   | {op: "leave"} | {op: "kick", seat: SeatId} | {op: "rename", name: string}
 *   | ({op: "ping"} & PingPayload)} Command
 */
/** @typedef {{t: "in", frame: InputFrame} | {t: "cmd", cmd: Command} | {t: "sync"}} ClientMsg */

/**
 * Sent to one seat whenever the record changes.
 * @typedef RoomFrame
 * @prop {"room"} t
 * @prop {SeatId} you
 * @prop {ViewerRole | null} role  null in the lobby
 * @prop {number} serverMs  the server clock when this was built; phase endsAt values are on the same clock
 * @prop {RoomView} room
 */
/**
 * @typedef RoomView
 * @prop {string} code
 * @prop {SeatId} hostSeat
 * @prop {{id: SeatId, name: string, online: boolean, ready: boolean}[]} seats
 * @prop {GameSlug} game
 * @prop {Record<string, string>} settings  of the selected game
 * @prop {SeatId | "random"} specialPick
 * @prop {LobbyCheck} check  whether Start or Rematch would be accepted right now, and why not
 * @prop {CatalogEntry[]} catalog
 * @prop {PhaseView} phase
 */
/**
 * Phase with the match seed removed.
 * @typedef {{kind: "lobby"}
 *   | {kind: "countdown", match: MatchView, endsAt: number}
 *   | {kind: "playing", match: MatchView, startedAt: number, endsAt: number}
 *   | {kind: "roundEnd", match: MatchView, endsAt: number, outcome: RoundOutcome}
 *   | {kind: "matchEnd", match: MatchView, reason: EndReason}} PhaseView
 */
/** @typedef {Omit<MatchRecord, "seed">} MatchView */
/**
 * Sent to one seat every tick while a match is live (countdown, playing, roundEnd).
 * @typedef SnapFrame
 * @prop {"snap"} t
 * @prop {number} tick
 * @prop {number} serverMs
 * @prop {unknown} game  GameModule.view(sim, viewer) and nothing else from the sim
 */
/** @typedef {{t: "err", message: string}} ErrFrame */

// ---------------------------------------------------------------------------------------------
// Host internals
// ---------------------------------------------------------------------------------------------

/**
 * In host memory only. Exists exactly while the phase is countdown, playing or roundEnd.
 * @typedef Live
 * @prop {GameModule} game
 * @prop {any} sim
 * @prop {Map<SeatId, InputFrame>} inputs  one slot per seat; only that seat's socket writes it
 * @prop {Map<SeatId, number[]>} lastTaps  tap counters already turned into `pressed`
 * @prop {Map<SeatId, number>} pingAt  last accepted ping per seat
 * @prop {number} tick
 * @prop {number | null} simAt  wall-clock ms the sim has been stepped up to; null until the first playing tick
 */
/**
 * What the room machine asks the host to do to the live sim. The machine never touches a sim.
 * @typedef {"none" | "startRound" | "stopLive" | {drop: SeatId} | {ping: PingPayload}} Effect
 */
/**
 * The transport a RoomHost runs on. The Worker and the node server each implement it once.
 * @typedef HostPort
 * @prop {() => number} now
 * @prop {() => SeatId[]} connected  seats with an open socket
 * @prop {(seat: SeatId, data: string) => void} send
 * @prop {(seat: SeatId, code: number, reason: string) => void} close  closes every socket of the seat
 * @prop {(record: RoomRecord | null) => void} save  null deletes the room
 * @prop {(at: number | null) => void} wakeAt  call host.wake() at this time; replaces any earlier request
 * @prop {(fn: () => void, ms: number) => () => void} every  interval; returns its stop function
 */
