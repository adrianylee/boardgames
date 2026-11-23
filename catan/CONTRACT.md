# Catan client contract

This file describes everything the browser client needs from the server half: the HTTP endpoints, the WebSocket protocol, the state the server sends, the board geometry, the prompts, and the events to animate. The code behind it is `src/worker.js` (room, lobby, sockets, dice timing) and `src/engine.js` with `src/core.js` and `src/ck.js` (rules). `public/board.js` holds the geometry and is importable from the client.

All ids are integers. A seat is a player's index, 0 to 5, in join order. A hex, vertex, or edge id is its index in the board arrays. Card names are the strings `brick`, `lumber`, `wool`, `grain`, `ore` (resources) and `paper`, `cloth`, `coin` (commodities). A bag of cards is either an object of counts (`{ "brick": 2, "ore": 1 }`) or an array of names (`["brick", "brick", "ore"]`). The server accepts both and always sends objects.

## HTTP endpoints

All bodies are JSON. Errors come back as `{ "error": "message" }` with a 4xx or 5xx status. The Worker rejects a request whose `Origin` header differs from its own origin.

| Request | Body | Response |
|---|---|---|
| `POST /api/create` | `{ name }` | `{ code, id, token }`. Creates a room with a 4-letter code and seats the caller as host. |
| `POST /api/CODE/join` | `{ name }` | `{ code, id, token }`. Fails with 400 when the name is taken, the table has 6 players, or the game has started. Fails with 404 for an unknown code. |
| `POST /api/CODE/resume` | `{ token }` | `{ code, id, token }` when the token still owns a seat, else 403. |
| `GET /api/CODE/socket?token=TOKEN` | WebSocket upgrade | The table's socket. 403 for a bad token. |

A name is 1 to 20 characters after whitespace is collapsed. Store `code` and `token` in `localStorage`. On page load, call `resume`, then open the socket. Reconnecting with the same token keeps the seat, the hand, and the turn. Opening a second socket for the same seat closes the first with code 4001.

The socket answers the text frame `ping` with `pong` without waking the room. An empty room is deleted after 30 minutes.

## Server messages

Every message is a JSON object with a `type`.

| Type | Fields | When |
|---|---|---|
| `state` | `state` | After every change, to every socket. Each socket gets its own copy with private data for its seat only. |
| `board` | `game`, `board`, `rules` | Once when a game starts, on every socket connect while a game exists, and in reply to `sync`. Static for the whole game. |
| `error` | `message` | To the sender only, when the server refuses a message. The text is written for the player. Show it as a toast. |

### The `state` frame

```
state = {
  code,                 // room code
  serverNow,            // server clock in ms when the frame was built
  you,                  // your seat
  host,                 // host's seat
  online: [seat],       // seats with an open socket
  lobby: {
    players: [{ name, color }],     // seat order
    opts: { seafarers, ck, players56, fixedBoard, target },
    colors: [hex],      // the six piece colours: red #d6392f, blue #2f6fd6, orange #ee8f22, white #f3efe4, purple #8a4fd0, brown #7a4a2a
    seats: [min, max],  // players needed for the current options: [2, 4] or [5, 6]
    maxSeats: 6
  },
  game: null | { id, ...view },     // null in the lobby. See "The game view".
  dice: null | { ... },             // the latest throw. See "Dice".
  chat: [{ id, p, name, text }],    // last 120 messages. p is the sender's seat.
  nudge: null | { id, from, to: [seat], count },
  cheer: null | { id, from, count }
}
```

`lobby` is present in every frame, also during a game, so player names and colours always come from the same place. `game.id` increases by one for each game played in the room and matches `board.game`.

`nudge.id` and `cheer.id` increase with every nudge or cheer. Play the effect when the id changes. `nudge.count` is the xN counter. It grows when the same sender nudges the same seats again within 1.5 seconds and starts again at 1 after that. `cheer.count` uses a 2 second window.

### The `board` frame

```
{ type: "board", game, board, rules }

board = {
  rows: [string],       // terrain letters, one string per hex row
  bounds: { minX, maxX, minY, maxY },
  mainIsland,           // island index of the big island
  islands,              // number of islands
  hexes:    [{ id, row, col, x, y, terrain, land, island, corners: [6 vertex ids], edges: [6 edge ids], nbrs: [hex ids] }],
  vertices: [{ id, x, y, hexes: [hex ids], edges: [edge ids], nbrs: [vertex ids], land, coast, island }],
  edges:    [{ id, a, b, x, y, angle, hexes: [hex ids], land, sea }],
  harbors:  [{ edge, type, x, y, vertices: [a, b], sea, land }]
}

rules = {
  cost: { road, ship, settlement, city, dev, knight, promote, activate, wall },   // bags
  limits: { road: 15, ship: 15, settlement: 5, city: 4, wall: 3, knight: 2 },    // knight is per rank
  progress: { cardName: { track, n, vp? } },   // the 25 progress cards, their deck and copy count
  tracks: { trade: "cloth", politics: "coin", science: "paper" },
  cityCommodity: { forest: "paper", pasture: "cloth", mountains: "coin" }
}
```

Number tokens are not in the board frame because the Inventor card can swap them. Read them from `game.board.numbers`.

## Board geometry

The client can render from the `board` frame alone. `public/board.js` exports `geometry(rows)`, which returns the same hexes, vertices, and edges, if you prefer to compute them.

- Hexes are pointy-top with circumradius 1. The grid uses odd-r offset rows, so odd rows sit half a hex to the right. A hex centre is at `x = sqrt(3) * (col + 0.5 * (row & 1))`, `y = 1.5 * row`. The y axis points down the screen. Scale x and y to pixels or world units.
- The grid is a rectangle of hexes. Row 0, the last row, column 0, and the last column are always sea, so the sea frames the board. A hex id is `row * width + col`.
- `terrain` is `forest`, `pasture`, `fields`, `hills`, `mountains`, `desert`, `gold`, or `sea`. Forest yields lumber, pasture wool, fields grain, hills brick, mountains ore. `land` is false for sea. `island` is the island index for a land hex and null for sea.
- `corners[i]` is the vertex at angle `60 * i - 30` degrees from the hex centre, with y down. Corner 0 is the upper right, 1 the lower right, 2 the bottom, 3 the lower left, 4 the upper left, 5 the top. `edges[i]` joins `corners[i]` and `corners[(i + 1) % 6]`, so edge 0 is the right side and the order runs clockwise on screen.
- A vertex is an intersection. `land` is true when it touches a land hex. `coast` is true when it touches both land and sea. `island` is the island of its land hexes. `nbrs` lists the vertices one edge away.
- An edge is a path. `a` and `b` are its vertices, `x` and `y` its midpoint, and `angle` its direction in radians from `a` to `b`. `land` is true when it borders a land hex, so a road may use it. `sea` is true when it lies between two hexes and at least one is sea, so a ship may use it with Seafarers. A coast edge has both flags.
- A harbor sits on a coast edge of the main island, never sharing an intersection with another harbor. `type` is `any` (3:1) or a resource name (2:1). `x` and `y` are the edge midpoint, `vertices` the two intersections that use the harbor, `sea` the sea hex to draw the harbor in, and `land` the land hex behind it.

Board sizes:

| Options | Grid | Land hexes |
|---|---|---|
| 3-4 players | 7 x 7 | 19 |
| 3-4 players, Seafarers | 11 x 7 | 19 on the main island, two small islands of 3 |
| 5-6 players | 8 x 9 | 30 |
| 5-6 players, Seafarers | 13 x 9 | 30 on the main island, small islands of 4, 3 and 3 |

Cities & Knights uses the same boards.

A Seafarers board is new every game, built from the game seed in the "Heading for New Shores" style, also when `fixedBoard` is set. The main island sits at the west end. The small islands are grown at random in the open water to the east, off the sea frame, and no small-island hex touches another island, so no intersection or path joins two islands. Two gold fields lie on two different small islands. The robber starts on a desert and the pirate on a random sea hex inside the frame. Seafarers harbors are one 2:1 harbor per resource plus 3:1 harbors (4 at 3-4 players, 6 at 5-6), spread around the main island from a random starting point. Everything needed to draw the board is in the `board` frame: the island of each hex and intersection, the terrain, and each harbor's sea and land hex. Do not assume a fixed layout.

## The game view

`state.game` is the engine's `view(state, playerId)` plus `id`.

```
game = {
  id,
  you,                 // your seat
  phase,               // effective phase: a prompt type when a prompt waits, else turnPhase
  turnPhase,           // "setup" | "roll" | "main" | "special" | "over"
  current,             // seat whose turn it is
  turnNo,              // 0 in setup, then counts turns from 1
  opts, target,        // options and the victory point target
  waiting: [seat],     // seats that must act now
  prompt,              // the waiting prompt, or null. See "Prompts".
  winner,              // seat, or null
  players: [player],
  board: {
    numbers: [n | null],                      // per hex id
    robber, pirate,                           // hex ids. pirate is null without Seafarers
    merchant: null | { hex, owner },
    buildings: { vertexId: { owner, type, wall, metropolis } },   // type "settlement" | "city". metropolis is null or a track name
    roads: { edgeId: { owner, kind, turn } }, // kind "road" | "ship". turn is the turn it was placed
    knights: { vertexId: { owner, level, active, activatedTurn, promotedTurn } }   // level 1 basic, 2 strong, 3 mighty
  },
  barbarian: null | { pos, steps: 7, attacks, strength, defense },   // null without Cities & Knights
  robberActive,        // false in Cities & Knights until the first barbarian attack
  metropolis: { trade, politics, science },   // owning seat or null
  longestRoad: { owner, length },
  largestArmy: { owner, size },
  bank: { card: count },
  devDeck,             // cards left
  progressDecks: { trade, politics, science },   // cards left
  dice: null | { a, b, event, total, n, player },   // last roll. In Cities & Knights a is the yellow die and b the red die
  turn: { devPlayed, shipMoved, free: { road, ship, any }, freePromote, fleet: [card], alchemist: null | [a, b] },
  offer: null | { id, from, give, want, responses: { seat: "accept" | "decline" | { give, want } } },
  steal: null | { thief, victim, slots, shuffles, cause },   // the open steal. See "Stealing". Never names a card
  setup: null | { step, round, last },        // step "settlement" | "road". round 1 or 2. last is the vertex just placed
  special: null | { player, order: [seat] },  // Special Building Phase
  legal: { ... },      // what you may do now. See "Legal moves".
  afford: { road, ship, settlement, city, dev, knight, promote, activate, wall },   // booleans for your hand
  seq,                 // id of the newest event
  events: [event]      // the last 150 events. See "Events".
}

player = {
  seat, name, color,
  vp,                  // victory points. Includes your own hidden victory point cards, never an opponent's
  cards,               // hand size (resources and commodities)
  hand,                // your own bag with all 8 card names, null for opponents
  handLimit,           // 7, plus 2 per city wall
  devCount, dev,       // dev is [{ type, playable }] for you, null for opponents
  progressCount, progress,   // progress is [cardName] for you, null for opponents
  vpCards: [cardName], // Printer and Constitution, shown to everyone
  improvements: { trade, politics, science },   // levels 0 to 5
  army,                // knights played (base game)
  defender,            // Defender of Catan points
  islandBonus,         // number of 2-point island chips
  route,               // length of the longest trade route
  knightStrength,      // sum of active knight levels
  pieces: { road, ship, settlement, city, wall, knights: [basic, strong, mighty] },   // pieces left in supply
  harbors: [type],     // harbors the player has built on
  rates                // yours only: { card: 2 | 3 | 4 }, the bank rate for each card you could give
}
```

When the game is over, every `hand`, `dev`, and `progress` is revealed and `vp` counts hidden cards for everyone.

`turn.free` counts roads and ships you may place at no cost (Road Building, Diplomat). `free.any` covers a road or a ship. `turn.freePromote` counts free knight promotions (Smith). `turn.fleet` lists cards that trade 2:1 this turn (Merchant Fleet).

### Phases

`turnPhase` moves through `setup`, then `roll` and `main` for each turn, with `special` after each turn in a 5-6 player game, and ends at `over`. A prompt can interrupt any of them. While a prompt waits, `phase` is the prompt's type and only the seats in `waiting` may act. Drive the UI from `phase`, `waiting`, `prompt`, and `legal`.

### Legal moves

`legal` lists where you may act. It is `{}` when you are not in `waiting`. Lists ignore your hand. Use `afford` and `turn.free` to grey out buttons.

| Phase | Keys |
|---|---|
| `setup` | `settlement: [vertex]` when `setup.step` is `settlement`. `road: [edge]` and `ship: [edge]` when it is `road`. |
| `main`, `special` | `road: [edge]`, `ship: [edge]`, `settlement: [vertex]`, `city: [vertex]`. With Cities & Knights also `wall: [vertex]`, `knight: [vertex]`, `activate: [vertex]`, `promote: [vertex]`, `metropolisCities: [vertex]`. |
| `main` only | `moveShip: { fromEdge: [toEdge] }` with Seafarers. `moveKnight: { fromVertex: { move: [vertex], displace: [vertex] } }` and `chase: [vertex]` with Cities & Knights. |
| `robber` | `robber: { robber: [{ hex, victims: [seat] }], pirate: [{ hex, victims }] }`. Only the pieces the prompt allows are present. `victims` lists the seats there with at least one card. |
| `stealAim` | `stealAim: [seat]` for the thief. |
| `stealPick` | `stealPick: [slot]` for the thief. The victim, who is not in `waiting`, gets `shuffleHand: true`. |
| `displaced`, `deserterPlace` | `placeKnight: [vertex]` |
| `deserterRemove` | `removeKnight: [vertex]` |
| `pillage` | `pillage: [vertex]` |

A list is empty when the piece supply is exhausted.

## Client messages

Send JSON text frames of at most 2000 characters. The server allows 60 messages per 10 seconds per seat. A refused message produces an `error` frame and changes nothing.

### Table messages

| Message | Fields | Notes |
|---|---|---|
| `sync` | | Replies with `board` (if a game exists) and `state`. |
| `chat` | `text` | Trimmed to 300 characters. |
| `nudge` | `to?` | With `to` (a seat), nudges that player if they are online. Without it, nudges everyone in `waiting`. |
| `congratulate` | | Only when the game is over. |

### Lobby messages

These work while `state.game` is null.

| Message | Fields | Notes |
|---|---|---|
| `color` | `color` | One of `lobby.colors` that nobody else holds. |
| `opts` | `opts` | Host only. Send the whole options object: `{ seafarers, ck, players56, fixedBoard, target? }`. Leave `target` out for the default (10, 13 with Cities & Knights, 14 with Seafarers, 16 with both). A custom target is an integer from 5 to 25. |
| `leave` | | Gives up the seat. |
| `start` | | Host only. Needs `lobby.seats[0]` to `lobby.seats[1]` players. |
| `rematch` | | Host only, when the game is over. Returns everyone to the lobby. |

### Game actions

Every other message is a game action, checked by the engine. The table lists the phase each is legal in and who may send it. "You" means a seat in `waiting`.

| Action | Fields | Phase | Effect |
|---|---|---|---|
| `build` | `kind`, `at` | `setup`, `main`, `special` | `kind` is `road`, `ship`, `settlement`, `city`, `wall`, or `knight`. `at` is an edge id for roads and ships, else a vertex id. In setup send `settlement` then `road` or `ship`. The second setup placement becomes a city in Cities & Knights. |
| `roll` | | `roll` | Rolls the dice. See "Dice". |
| `endTurn` | | `main` | |
| `pass` | | `special` | Ends your Special Building turn. |
| `moveShip` | `from`, `to` | `main` | Edge ids. One per turn. |
| `buyDev` | | `main`, `special` | Base game only. |
| `playDev` | `card`, params | `roll`, `main` | `card` is `knight`, `roadBuilding`, `yearOfPlenty` (`resources: [a, b]`), or `monopoly` (`resource`). One per turn, not a card bought this turn. |
| `bankTrade` | `give`, `want`, `n?` | `main` | Trades `rates[give] * n` cards of `give` for `n` of `want`. `n` defaults to 1. |
| `offer` | `give`, `want` | `main` | Bags. Replaces any open offer. Only the player on turn. |
| `respond` | `accept` | `main` | Any other player. `accept: true` needs the cards in `offer.want`. |
| `counter` | `give`, `want` | `main` | Any other player. Bags from the sender's side: what they give and what they want. |
| `confirm` | `with` | `main` | The offerer picks a seat that accepted or countered. A counter trades on the counter's terms. |
| `cancelOffer` | | `main` | The offerer withdraws the offer. |
| `discard` | `cards` | `discard` | Exactly `prompt.need[you]` cards. |
| `moveRobber` | `piece?`, `hex` | `robber` | `piece` is `robber` or `pirate` and defaults to the first allowed. A steal follows. See "Stealing". |
| `stealAim` | `victim` | `stealAim` | The thief picks one of `prompt.victims`. |
| `stealPick` | `slot` | `stealPick` | The thief takes the card in that face-down slot, 0 to `steal.slots - 1`. |
| `shuffleHand` | | `stealPick` | Victim only, any number of times, while their hand is being picked from. |
| `pick` | `cards` | `pick` | Exactly `prompt.need[you]` resources (gold field, Aqueduct). |

Cities & Knights adds:

| Action | Fields | Phase | Effect |
|---|---|---|---|
| `improve` | `track`, `city?` | `main`, `special` | `track` is `trade`, `politics`, or `science`. Costs the next level's number in the track's commodity. `city` picks the metropolis city when the level wins a metropolis and you have more than one in `legal.metropolisCities`. |
| `activate` | `at` | `main`, `special` | Costs 1 grain. |
| `promote` | `at` | `main`, `special` | Costs wool and ore, or uses `turn.freePromote` in `main`. |
| `moveKnight` | `from`, `to` | `main` | `to` from `legal.moveKnight[from].move` moves. `to` from `.displace` displaces the knight there. |
| `chase` | `at` | `main` | The knight at `at` chases the robber or pirate. A `robber` prompt follows. |
| `playProgress` | `card`, params | `main` (`alchemist`: `roll`) | See "Progress cards". |
| `pillage` | `at` | `pillage` | The city you lose to the barbarians. |
| `drawProgress` | `track` | `defender` | The deck you draw from as a tied defender. |
| `discardProgress` | `card` | `progressDiscard` | Brings your hand back to 4. |
| `placeKnight` | `to` | `displaced`, `deserterPlace` | |
| `skip` | | `deserterPlace` | Declines to place the Deserter's knight. |
| `removeKnight` | `at` | `deserterRemove` | |
| `take` | `card` or `cards` | `spy`, `masterMerchant` | Spy takes one progress `card`. Master Merchant takes `cards`, a bag of 2 (or the whole hand if smaller). |
| `give` | `cards` | `give` | Exactly `prompt.need[you]` cards (Wedding). |
| `harborGive` | `target`, `resource` | `harbor` | Commercial Harbor: offer one resource to a seat. |
| `harborReply` | `commodity` | `harborReply` | The commodity you hand back. |
| `harborDone` | | `harbor` | Ends the Commercial Harbor. |

### Progress cards

`playProgress` takes these extra fields.

| Card | Fields | Follow-up |
|---|---|---|
| `alchemist` | `dice: [yellow, red]` | Play in the `roll` phase, then send `roll`. |
| `crane` | `track`, `city?` | |
| `engineer` | `at` (city vertex) | |
| `inventor` | `hexes: [a, b]` | Not tokens 2, 6, 8, or 12. |
| `irrigation`, `mining`, `smith`, `roadBuilding`, `warlord` | | Smith sets `turn.freePromote` to 2. Road Building adds 2 to `turn.free.any`. |
| `medicine` | `at` (settlement vertex) | |
| `bishop` | | `robber` prompt with `bishop: true`. |
| `deserter` | `target` (seat) | `deserterRemove` for the target, then `deserterPlace` for you. |
| `diplomat` | `edge` | Removing your own road or ship adds one free piece of that kind to `turn.free`. |
| `intrigue` | `at` (knight vertex) | `displaced` for the knight's owner if it can retreat. |
| `saboteur` | | `discard` prompt for the affected seats. |
| `spy` | `target` | `spy` prompt. `prompt.cards` shows you the target's hand. |
| `wedding` | | `give` prompt for the richer seats. |
| `commercialHarbor` | | `harbor` prompt. |
| `masterMerchant` | `target` | `masterMerchant` prompt. `prompt.hand` shows you the target's hand. |
| `merchant` | `hex` | |
| `merchantFleet` | `item` (any card) | |
| `resourceMonopoly` | `resource` | |
| `tradeMonopoly` | `commodity` | |

`printer` and `constitution` are never in a hand. The server reveals them when drawn.

## Prompts

`game.prompt` is null or one of these objects. A prompt names either one `player` or a `need` map from seat to an amount. Seats leave `need` as they answer.

| `type` | Fields | Answer |
|---|---|---|
| `discard` | `need` | `discard` |
| `robber` | `player`, `pieces: ["robber", "pirate"]`, `bishop?`, `knight?` | `moveRobber`. `knight` marks a Knight development card. |
| `stealAim` | `player`, `victims: [seat]`, `cause` | `stealAim` |
| `stealPick` | `player`, `victim`, `cause` | `stealPick` from the thief, `shuffleHand` from the victim |
| `pick` | `need`, `why: { seat: "gold" \| "aqueduct" }` | `pick` |
| `pillage` | `need` | `pillage` |
| `defender` | `need` | `drawProgress` |
| `progressDiscard` | `player` | `discardProgress` |
| `displaced` | `player`, `knight`, `from`, `options: [vertex]` | `placeKnight` |
| `deserterRemove` | `player`, `by` | `removeKnight` |
| `deserterPlace` | `player`, `level`, `active` | `placeKnight` or `skip` |
| `spy` | `player`, `target`, `cards` (player only) | `take` |
| `masterMerchant` | `player`, `target`, `hand` (player only) | `take` |
| `give` | `need`, `to` | `give` |
| `harbor` | `player`, `done: [seat]` | `harborGive` or `harborDone` |
| `harborReply` | `player`, `from`, `resource` | `harborReply` |

## Stealing

Every random steal uses the steal fan from Sea Salt & Paper: the robber after a 7, the Knight development card, the pirate, and the Bishop. `cause` is `robber`, `pirate`, `knight` (a Knight card moving the robber; a Knight card moving the pirate gives `pirate`), or `bishop`. A knight chasing the robber or pirate in Cities & Knights gives `robber` or `pirate`.

1. The thief moves the robber or pirate with `moveRobber`. A seat is an eligible victim when it has a piece on the hex and at least one card (resources, plus commodities with Cities & Knights). With no eligible victim nothing is stolen. With one, the server aims at it. With more, a `stealAim` prompt waits and the thief sends `{ type: "stealAim", victim }`.
2. The steal opens with a `stealAim` event and `game.steal = { thief, victim, slots, shuffles: 0, cause }`. A `stealPick` prompt names the thief. Every seat, the thief and the victim included, sees only the number of slots, never which card is in which slot.
3. While it is open, the victim may send `{ type: "shuffleHand" }` any number of times. Each one reshuffles the slots on the server, adds 1 to `steal.shuffles`, and emits `stealShuffle`. Animate the fan shuffling when `shuffles` changes.
4. The thief sends `{ type: "stealPick", slot }`. The card in that slot moves to the thief, a `steal` event names it for the thief and the victim only, and `game.steal` returns to null.
5. The Bishop steals once from each eligible seat on the hex, in seat order after the thief. Each steal opens after the previous one is picked.

Errors: "Nobody is choosing from your hand." for a shuffle by anyone but the victim of an open steal, "Choose one of their cards." for a bad slot, "Choose who to steal from first." for a pick before the aim.

## Dice

The server rolls first and the clients replay the throw, as in Machi Koro 2 (see the `machi-dice` skill).

```
state.dice = {
  values: [a, b],        // the two number dice
  total,
  event,                 // "ship" | "trade" | "politics" | "science", or null without Cities & Knights
  player,                // seat that rolled
  rollVersion,           // increases by one per roll in a game
  colors: ["pink", "green"] | ["yellow", "red"],   // die 0 and die 1. Cities & Knights uses yellow and red
  presentation: { startedAt, duration, seed },     // duration is 3000 to 5000 ms. seed is a uint32
  rolling                // true while the throw is in the air
}
```

When a player sends `roll`, the server computes the whole outcome at once and then holds it back. Until `startedAt + duration + 100` ms, every `state` frame still shows the game as it was before the roll (`turnPhase` is `roll`) with `dice.rolling` true, and the server refuses game actions with "The dice are still rolling." Chat and nudges still work. When the dice land, the server broadcasts the real state with `dice.rolling` false. That frame carries the `roll` event and everything the roll caused.

Start the throw animation when `dice.rollVersion` changes. Seek it to `max(0, serverNow - startedAt)` plus the local time since the frame arrived, so a client that joins mid-throw sees the dice in the same place. Die `i` uses seed `seed + i * 719`. Draw the event die yourself. It has no physics seed, so derive one from `seed` if you animate it. Animate production and the other roll events when the frame with `rolling` false arrives.

## Events

`game.events` holds the last 150 events, oldest first. Each has a unique increasing `seq`. Remember the highest `seq` you have animated and animate only newer ones. On first load, skip animation and set that mark to `game.seq`.

Some events carry a private field. The server includes it only for the seats involved, and for everyone once the game is over.

| `type` | Fields | Meaning |
|---|---|---|
| `turn` | `player`, `turnNo` | A turn begins. |
| `special` | `player` | That seat's Special Building turn begins. |
| `roll` | `player`, `dice: [a, b]`, `total`, `event` | |
| `produce` | `total`, `gains: [{ hex, vertex, player, item, n }]`, `gold: [{ hex, vertex, player, n }]` | Cards fly from `hex` to the player. `gold` entries are picks still to come. |
| `shortage` | `item` | The bank could not pay that card. |
| `gain` | `player`, `cards`, `why?`, `vertex?`, `hexes?` | Cards from the bank. `why` is `setup`, `gold`, `aqueduct`, or `yearOfPlenty`. Irrigation and Mining send `hexes`. |
| `discard` | `player`, `cards` | Cards to the bank. |
| `robber`, `pirate` | `player`, `hex`, `from` | The piece moves from hex `from` to `hex`. |
| `stealAim` | `by`, `from`, `cause`, `slots` | A steal opens: `by` will pick one of `slots` face-down cards of `from`. |
| `stealShuffle` | `by`, `shuffles` | The victim shuffled their fanned hand. |
| `steal` | `by`, `from`, `slot`, `cause`, `card` (private to `by` and `from`) | |
| `build` | `player`, `kind`, `at`, `setup?` | `kind` as in the `build` action. |
| `moveShip` | `player`, `from`, `at` | |
| `remove` | `player`, `kind`, `at` | The Diplomat removed that player's road or ship. |
| `islandBonus` | `player`, `vertex`, `island`, `vp: 2` | |
| `longestRoad` | `player`, `from`, `length` | `player` is the new holder or null. |
| `largestArmy` | `player`, `from`, `size` | |
| `dev` | `player`, `card` (private) | A development card was bought. |
| `devPlay` | `player`, `card` | |
| `bankTrade` | `player`, `give`, `get` | |
| `offer`, `counter` | `player`, `give`, `want` | |
| `trade` | `player`, `with`, `give`, `get` | `player` gave `give` and got `get`. |
| `give` | `player`, `to`, `cards` or `count` with private `cards` | Monopoly, Wedding, Master Merchant. |
| `win` | `player`, `vp` | |
| `barbarian` | `pos` | The ship advanced. |
| `attack` | `strength`, `defense`, `contrib: [per seat]`, `win`, `defenders: [seat]`, `losers: [seat]` | `win` is true when the knights held. |
| `defender` | `player` | That seat earned a Defender of Catan point. |
| `pillage` | `player`, `vertex`, `removed` | The city became a settlement, or left the board when `removed` is true. |
| `improve` | `player`, `track`, `level` | |
| `metropolis` | `player`, `track`, `vertex`, `from` | `from` is the previous holder or null. |
| `progressDraw` | `player`, `track`, `card` (private, public for Printer and Constitution) | |
| `progressPlay` | `player`, `card` | |
| `progressDiscard` | `player`, `card` (private) | |
| `knight` | `action`, `player`, more | `activate` (`at`), `promote` (`at`, `level`), `move` and `displace` (`from`, `at`), `displaced` (`at`, `removed`), `chase` (`at`), `place` (`at`, `level`, `active`), `desert` (`at`, `by`), `warlord`. |
| `numbers` | `hexes: [a, b]` | The Inventor swapped two tokens. |
| `merchant` | `player`, `hex` | |
| `spy` | `player`, `victim`, `card` (private) | |
| `harbor` | `player`, `target`, `traded`, `resource?`, `commodity` (private) | |

A barbarian attack arrives as `barbarian`, `attack`, then `defender` or `pillage` events. Pillages that need a choice arrive after the loser answers the `pillage` prompt.

## Engine API

For tests and tools, `src/engine.js` exports:

- `createGame({ players: [{ id, name, color }], opts, seed })` returns the state in the setup phase.
- `apply(state, playerId, action)` returns `{ state, events }` and leaves the input untouched. It throws an `Error` with a player-facing message for an illegal action.
- `view(state, playerId)` returns the game view. An id that is not seated gets `you: -1` and no private data.
- `boardView(state)`, `waitingOn(state)`, `normalizeOpts(opts)`, `seatRange(opts)`, `RULES`.

The state is plain JSON and holds its own random number state in `state.rng`, so the same seed and actions replay the same game.
