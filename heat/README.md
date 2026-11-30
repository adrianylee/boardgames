# Heat: Pedal to the Metal

An online table for Heat: Pedal to the Metal. Up to six cars race one of six themed circuits in a low-poly toy
diorama. Everyone plans a gear and cards at the same time, then the cars move one by one from the leader back.
Bots (Normal or Hard) can fill the grid, and a bot can drive for a player who drops out.

The host can add three optional modules, each set up at random when the race starts: the Garage (an upgrade-card
draft, Basic or Basic + Advanced, with our own upgrade deck), Weather and Road Conditions. Legends are not in.

## The modules at the table

- **Lobby**: a Modules box under the Race box, host-only and lobby-only like every setting. Everyone sees the
  choice, and the box header sums it up. The server sends `{type: 'opts', garage}`, `{weather}` or `{road}`.
- **Garage draft**: before the lights go out, the draft panel (`#draft`) replaces the HUD. It shows the offer as big
  cards, the pick order from the back of the grid with an arrow for this round's direction, and one garage row per
  car. Each pick flies to its row, bots' picks too; at the end your three upgrades fly to your deck and the hand deals.
- **Upgrade cards**: `upgradeHTML()` draws category, name, speed (fixed, the Brakes choices, or ? for a flip) and a
  badge per symbol, mandatory ones filled dark. Each badge's tooltip is its `SYMBOLS` text from `modules.js`.
- **Decisions**: `brake` picks a value per Brakes card with a speed and corner-Heat preview. React adds Direct Play
  (click the card in hand or its chip), Cooldown, Reduce Stress (click Stress cards in hand), Salvage (a picker over
  your own discard pile), Boost (marked free in a Heat Control sector), Accelerate and Refresh, all feeding one live
  preview, `reactPreview()`, of the speed and corner Heat.
- **Weather and road**: `table.setModules({weather, road})` in `scene.js` puts a 3D token on the post of each
  corner sign it changes (the sign is repainted with the new limit) and a token halfway along each sector it
  covers, with a tinted road edge over that stretch. Weather falls over the whole board and more thickly over
  Weather sectors; the sky gets a CSS tint from `html[data-wx]`. The weather chip in the top bar opens its text.
  `tokenSVG()` draws the same token icons for the HUD; the Turns list shows each corner's token and modified limit.

## Run it

```
npm run local        # node local-server.mjs, http://localhost:8962, rooms held in memory, no install needed
npm run dev          # wrangler dev on the same port, with the real Durable Object
npm test             # rules and room-layer tests (node --test)
npm run e2e          # two socket players and a server bot race over real sockets against local-server.mjs
npm run tracks       # checks every layout closes and keeps its asphalt apart
npm run deploy       # wrangler deploy (worker name "heat")
```

`http://localhost:8962/tools/theme-preview.html?track=<id>` shows one circuit with its theme, parked cars, a car that
drives the lap, the landing line and the podium. It is served by `local-server.mjs` only.

## How a race travels

1. `public/rules.js` holds the race as plain JSON and applies one decision at a time. `act` returns the events that
   decision caused, in order.
2. `src/engine.js` wraps a race in a room: seats, host settings, bots, and an event log where every event gets a
   `seq`. `view(state, id)` is what one seat may see.
3. `src/worker.js` (or `local-server.mjs`) stores the room, checks who is asking, and sends each seat its view after
   every action.
4. `public/app.js` keeps a drawn state and plays the new events one at a time until the picture matches the server.

## Files

| File | Role |
| --- | --- |
| `public/rules.js` | Race rules as pure functions over JSON, plus the bots. Shared by server and browser. |
| `public/tracks.js` | Every circuit as one list of straights and turns. The same list draws the road and places the corner lines. |
| `public/modules.js` | Data for the optional modules. |
| `src/engine.js` | Room layer: `createRoom`, `join`, `act`, `view`, `botToMove`, `botMove`, `botDelay`, `upgrade`. |
| `src/worker.js` | Cloudflare worker and the `Room` Durable Object: sessions, sockets, bot alarm. |
| `local-server.mjs` | The same API with in-memory rooms and plain Node. Also serves `tools/`. |
| `public/kit.js` | What every circuit shares in 3D: plinth, road, kerbs, corner signs, gantry, grid, name sign, podium, light. |
| `public/themes/` | One module per circuit dressing the board, written against `CONTRACT.md`. `index.js` is the registry. |
| `public/scene.js` | The 3D table: cars, camera, particles, the landing line and every race animation. |
| `public/app.js` | Site shell (landing, lobby, banner), race HUD and the event queue. |
| `public/style.css` | The Long Shot look: frosted cream panels, Fredoka and Nunito. |
| `test/rules.test.js`, `test/engine.test.js` | Rules and room-layer behaviour. |
| `test/e2e.mjs` | A full race over sockets, a rematch, and a bot taking over a seat. |
| `tools/theme-preview.html` | Preview page for theme authors. |
| `tools/tracks.mjs` | Layout checker. |
| `prototypes/` | The four throwaway looks the Long Shot diorama was picked from. |

## Room rules

- A room is a 4-letter code. `/?room=ABCD` is the invite link and the only URL state.
- The host picks the circuit and the lap count. Short circuits run 2 or 3 laps, long ones 1 or 2. The choices come
  from each track's `laps` in `tracks.js`, and the server refuses anything else.
- Settings, bots and removing players are host-only and lobby-only. The pace (1x, 2x, 4x) is the one setting the host
  can change mid-race. It speeds up the animations on every screen and the bots' thinking time with them.
- Joining stops when the race starts. A rematch keeps the seats. "Change circuit" returns everyone to the lobby.
- If a player is offline when the table is waiting on them, anyone can hand their car to a bot. Coming back takes it
  back.

## Hidden information

`view` sends your own hand as cards and everything else as counts: other hands, every deck and discard pile, and
cards played face down. A played card becomes public in its car's `reveal` event. A `discard` or `salvage` event
carries the cards only for its own seat. `me.discard` sends your own discard pile, for Salvage. The draft is open
information: the offer, the pick order and each car's `garage` (upgrade keys, never card ids).

## Where to extend

- **Room settings**: `defaults()` and the `opts` case in `src/engine.js`, and `renderLobby()` in `public/app.js`,
  where each setting is one `.rule` row in the Race or Modules box. `options.modules` is passed to `rules.createRace`.
- **Decisions**: `raceView().me.decision` in `src/engine.js` carries what the rules offer. `renderDecide()` in
  `public/app.js` has one branch per decision kind, and `autoAnswer()` skips decisions with nothing to choose. Race
  actions are passed to `rules.act` as sent, so a new field in the `react` action needs no server change.
- **Events**: the `ON` table in `public/app.js` has one handler per event type. Unknown types fall through to
  `ON.other`. `screenMs()` in `src/engine.js` should know roughly how long a new event plays, so bots wait for it.
- **Circuits**: add a layout to `tracks.js`, a theme module, and its id to `public/themes/index.js`.

## The landing line

While you pick cards, `rules.projection` gives the space they reach. The scene draws a ribbon from your car to
it, a fainter stretch on to the furthest space a Stress card could add, and a ghost car on each, labelled with the
speed and the Heat each corner on the way would cost. It ignores Heat you spend, Slipstream, Adrenaline and other cars.

## Sources

Rules follow the published rulebook. All art is original. `legal.js` shows the fan-project notice on the landing and
lobby screens.
