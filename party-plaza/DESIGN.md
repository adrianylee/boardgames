# Party Plaza design contract

Party Plaza is one Cloudflare Worker that hosts three real-time asymmetric party games in one room. A
player opens one URL, creates or joins a room, and the host picks a game. Everyone stays in the same
room, socket and seat while games load, end, rematch or switch.

| Slug | Title | Special role | Crew role |
| --- | --- | --- | --- |
| `ghost-mansion` | Lantern Mansion | Ghost (1 avatar) | Hunters with flashlights |
| `sweet-day` | Candy Orchard | Keeper driving two guards (2 avatars) | Candy collectors |
| `mario-chase` | Plaza Chase | Runner | Chasers |

The games borrow gameplay structure from Nintendo Land minigames. All names, art, sound and maps are
original. No Nintendo media is used.

`SKETCH.md` is the base design (arena candidate 1). This file is the contract. Where they differ, this
file wins. Every implementer reads both, this file first.

## Synthesis decisions

All four arena candidates converged on the same shape. It is a pure room machine plus one transport-free
`RoomHost` behind thin Worker and Node adapters, registry-driven game modules, and allowlist per-viewer
views guarded by a registry-wide leak test. No cross-judge ran, because convergence settled the base.
These grafts and overrides apply on top of `SKETCH.md`.

1. **One game list (graft from candidate 2).** `public/shared/registry.js` is the only file that names
   games. It maps slug to the isomorphic rules module. The server imports it from `../public/shared/`.
   The client loads `./games/<slug>/client.js` with `import()` by slug. There is no `client-games.js`
   and no `src/games/`. Rules code is public. Only sim data is secret.
2. **No client physics prediction.** Remote entities are interpolated 100 ms behind `serverMs`. Your own
   avatars are drawn at the newest snapshot position, eased toward it over about 60 ms (conservative
   correction). `ack` is dropped from `SnapFrame`. `seq` stays, and stale or duplicate input is ignored.
3. **Host transfer (graft from candidate 2).** `hostSeat` moves to the earliest-joined connected seat
   when the host has been offline longer than `HOST_GRACE_MS = 5000`. This is derived inside
   `reconcile` from `offlineSince`.
4. **Grace windows.** `MATCH_GRACE_MS = 20000` before a live seat lapses, and `LOBBY_GRACE_MS = 90000`
   before an offline lobby or matchEnd seat is removed. `ROOM_CAPACITY = 5`. A join past 5 is refused
   with "This room is full."
5. **Rounds.** `config.match = {rounds, roundMs, roundEndMs}`. `roundEnd` lasts `roundEndMs` (about
   3 s) and shows the outcome headline plus the game's confirmation animation, such as Plaza Chase's
   tag freeze. Then it goes to `countdown` of the next round or to `matchEnd`. `COUNTDOWN_MS = 3000`.
   Each player on the winning side earns 1 point per round.
6. **Pings and callouts.** Add `{op: "ping", zone?: string, x?: number, y?: number}` to `Command` with
   `who: "any", phases: ["playing"]`. The host routes it to an optional `GameModule.ping(sim, seat,
   payload)`. That pushes a sim event with an audience and a ttl, rate limited at 1 per 700 ms per seat.
   Events reach clients only through `view`, filtered by audience.
7. **Plaza Chase visibility.** A chaser's view contains the runner only while the runner is inside that
   chaser's `sightRadius` with an unblocked line of sight. That is the chaser's own local camera.
   Otherwise the view has no runner coordinates at all. It gets only `band` ("far" | "mid" | "near")
   and `zone` ({id, label, color}), refreshed every `config.clue.everyMs`. Chasers never get the
   minimap. The runner gets everything. `secrets` reports the runner for every chaser that cannot see it.
8. **Lantern Mansion visibility.** A hunter's view contains the ghost only while it is revealed. That
   means it sits in an active flashlight cone with line of sight, or within `config.reveal.afterglowMs`
   of the last reveal, or it is grabbing a hunter. Otherwise the hunter view has no ghost coordinates,
   no ghost-attributable particles and no directional hints. It carries only `proximity` (0..1,
   quantized to 4 steps, nondirectional), which drives a pulse, vignette and static. `ghostHp` is public.
9. **Routing.** The URL is `/?room=ABCD` per the house `boardgame-site-ui` skill, one origin. The API
   is `/api/create`, `/api/<CODE>/(join|resume|socket)`.
10. **Typed config.** Each `public/games/<slug>/config.js` starts with `// @ts-check` and declares a JSDoc
    `@typedef` for its config, then `export const CONFIG = Object.freeze({...})`. `npm run check` runs
    `tsc --noEmit -p .` with `checkJs` over `src/` and `public/`.

11. **Ready states.** `Seat.ready: boolean`, persisted. Add a Command `{op: "ready", value: boolean}`
    with `who: "any", phases: ["lobby", "matchEnd"]`. `lobbyCheck` fails with "Waiting for N players to
    ready up." until every present non-host seat is ready. The host's Start counts as their ready.
    `ready` resets to false for every seat when the selected game changes and when a match starts.
    `RoomView.seats[i]` carries `ready`.

## Deviations accepted during implementation

- `outcome(sim, timeUp)` takes a second argument. The host owns the round clock and the game must
  name a winner when `timeUp` is true. `RoundOutcome` is `{winner, headline}`, and the room adds points.
- A seat counts as present only while its socket is open, so a match never deals in an absent player.
- Input frames are accepted only during `playing`. The first frame on a new socket sets the tap baseline.
- The host steps the sim by elapsed wall time (`Live.simAt`, at most 4 catch-up steps per timer
  firing). Node's 50 ms interval fires about every 62 ms on Windows, which ran every game 20% slow.
- Host-only `{op: "kick", seat}` in `lobby` and `matchEnd` removes a stuck seat and its session, per
  the house site-shell rule that the host can remove other seats before a game starts.
- `GameClient` gained optional `world` and `camera`, `Scene` gained `latest` and `viewport`, and
  `pingFor` receives the pointer. Every game view carries `me`.
- Lantern Mansion ships with the ghost dash off (`CONFIG.ghost.dash.enabled: false`), decided by the
  scripted playtest in `test/ghost-mansion.test.js`.

## Module map (overrides SKETCH.md)

```
party-plaza/
  package.json             dev (node local-server.mjs --port 8971), test, check (tsc), smoke, deploy (wrangler deploy)
  tsconfig.json            allowJs + checkJs + noEmit, lib dom + es2023, includes src/ and public/
  wrangler.jsonc           name "party-plaza", main src/worker.js, assets ./public, DO class Room bound as ROOMS
  local-server.mjs         node:http server: static files, the same /api routes, hand-rolled websockets, memory HostPort
  src/worker.js            Worker router + DO `Room` port adapter (no rules)
  src/host.js              RoomHost: sessions, sockets, rate limits, tick loop, input slots, broadcast, save policy
  src/room.js              pure room machine: COMMANDS table, lobbyCheck, assignRoles, reconcile, advance, lapse
  src/match.js             live ops: startRound, offerInput, stepLive, snapFor
  src/protocol.js          parse untrusted client JSON into ClientMsg; encode frames
  public/shared/types.js   JSDoc typedefs only (Room, Seat, Phase, GameModule, GameClient, frames)
  public/shared/registry.js  slug -> GameModule, assertGame at import, gameFor(slug), catalog()
  public/shared/geom.js    vec math, circle-vs-rect slide (wall collision), segment LOS against rects, cone test, clamp
  public/shared/view2d.js  canvas fit (letterbox 16:9, ultrawide side decor), world<->screen, follow camera, lerp helpers
  public/games/<slug>/config.js  the one typed balance object
  public/games/<slug>/map.js     original geometry: walls (rects), zones, spawns, pickups
  public/games/<slug>/rules.js   GameModule (authority, runs on the server, importable by tests)
  public/games/<slug>/client.js  GameClient (controls help, input sampling, canvas draw, HUD, sound cues)
  public/index.html, style.css, app.js (screens), net.js (socket, input sampler, snapshot buffer), sound.js, legal.js, favicon.svg
  test/room.test.js        lobby 2..5, role pick and random, game switch, reconnect role, transitions, host transfer
  test/<slug>.test.js      rules per game against the pure module
  test/leaks.test.js       registry-wide fuzz: no viewer payload locates a secret
  test/smoke.mjs           drives local-server over real websockets for all three games through one room
```

## GameClient interface (new)

```js
/**
 * @typedef GameClient
 * @prop {(role: ViewerRole) => {keys: string, action: string}[]} controls
 *   Rows for the controls panel shown before each match, such as {keys: "W A S D", action: "Move guard A"}.
 * @prop {(role: ViewerRole, keys: ReadonlySet<string>, pointer: {x: number, y: number, down: boolean} | null, view: any)
 *          => {axes: {x: number, y: number}[], aim: number | null, held: number, pressed: number}} sample
 *   keys holds KeyboardEvent.code values. pointer is in world units, from view2d. pressed is a bitmask of
 *   buttons that went down since the last sample. net.js turns it into the monotonic taps counters.
 * @prop {(g: CanvasRenderingContext2D, scene: Scene) => void} draw
 * @prop {(view: any, role: ViewerRole) => Hud} hud
 * @prop {(prev: any, next: any, role: ViewerRole) => string[]} [cues]  sound names from sound.js
 * @prop {(key: string, view: any, role: ViewerRole) => (null | {zone?: string, x?: number, y?: number})} [pingFor]
 *   Maps Digit1..Digit6 or a right-click to a ping payload. app.js sends it as {t:"cmd", op:"ping", ...}.
 */
/** @typedef Scene
 * @prop {any} prev  @prop {any} next  @prop {number} alpha  0..1 between prev and next
 * @prop {string} you  @prop {ViewerRole} role  @prop {number} width  @prop {number} height  CSS px
 * @prop {number} now  performance.now()
 */
/** @typedef Hud
 * @prop {string} objective                     one line
 * @prop {{label: string, value: string, tone?: "special" | "crew" | "warn"}[]} chips
 * @prop {string} [alert]                       a transient banner line
 * @prop {number} [vignette]                    0..1 warning intensity (Lantern Mansion proximity)
 */
```

app.js owns everything else: screens, keyboard capture, `preventDefault` on gameplay keys while the
table is focused, the controls panel, the countdown overlay, the timer, team and role banners, and the
roundEnd and matchEnd overlays with Rematch, Choose another game and Back to lobby.

## Wire shapes (overrides SKETCH.md where different)

Client to server:
- `{t: "in", seq, axes: [{x, y}], aim, held, taps: number[]}`
- `{t: "cmd", op, ...}`
- `{t: "sync"}`

Server to client:
- `{t: "room", you, role, room: RoomView}` whenever the record changes
- `{t: "snap", tick, serverMs, game}` per viewer per tick while live
- `{t: "err", message}`

`RoomView.catalog` comes from `registry.catalog()`: per game the slug, title, inspiredBy, blurb, roles
table and settings defs. The lobby renders entirely from it, with no slug branches in app.js.

## Phases

`lobby` -> `countdown` -> `playing` -> `roundEnd` -> (`countdown` | `matchEnd`). From `matchEnd`, the
host can `rematch` (same game and settings, new roles from the current pick), `pickGame` (back to the
lobby with that game selected), or `toLobby`. A host `endMatch` during a live phase goes to
`matchEnd("hostEnded")`. Illegal transitions throw from `command` and come back as `err`.
