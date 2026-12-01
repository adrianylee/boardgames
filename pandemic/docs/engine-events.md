# Engine events for UI animation

**Status: final. UI workers can build on this table now.** The tags and data keys below are pinned by `test/engine/eventTags.test.ts`, and the source of truth in code is `BASE_EVENT_TAGS` in `src/engine/eventTags.ts`. Later rule fixes keep these names and keys.

## Rule changes UI code must not assume away

These came from the base-rules audit (`docs/base-rules-audit.md`) and change what a base game does.

- The first player is no longer always `players[0]`. Base games start with the player holding the most populous City card. Read `state.turn.player`, or the `setup` event's `first`. To keep seat order (for scripted demos or tests), add `firstPlayer: 'seat'` to the config object.
- Base games have no event window inside an epidemic or before an outbreak. The windows are before each infection card, between two epidemics drawn together, and before Intensify, where only Resilient Population may be played. `legalActions` already lists only the admitted event plays.
- Resolved Epidemic cards go to `state.removedFromGame`, not `state.playerDiscard`.

## Entry points and setup

- Import `src/engine/base.ts` for a base game (the worker and room do). It exports `createGame`, `reduce`, `legalActions`, `viewFor`, `epidemicsFor` and `BASE_EVENT_TAGS`, and never loads `src/engine/legacy`. `src/engine/api.ts` and `index.ts` add the Legacy rules.
- `createGame` deals a random game when `config.seed` is omitted (seeded from `crypto.getRandomValues`). Pass `seed` only to replay a game in tests.
- `config.difficulty` is `'introductory' | 'standard' | 'heroic'` and sets 4, 5 or 6 epidemics through `epidemicsFor(difficulty)`. With neither `difficulty` nor `epidemics`, a game is `standard` (5). Passing both with different counts throws.

## GameView fields for the table

`viewFor(state, viewer)` returns everything in `GameState` except `playerDeck`, `infectionDeck` and `rng`, plus:

| Field | Shape | Meaning |
|---|---|---|
| `deck` | `{ playerDeck, playerDiscard, infectionDeck, infectionDiscard, epidemicsTotal, epidemicsLeft }` | Pile sizes. `epidemicsTotal` is 4, 5 or 6; `epidemicsLeft` is how many are still in the player deck (public: every drawn epidemic was seen). |
| `supplyLimit` | `Record<Disease, number>` | 24 per colour. Cubes left are `cubeSupply[colour]`; at 0 the next placement of that colour loses. |
| `playerDiscard` | `Card[]` | The player discard in pile order: oldest first, top card last. |
| `infectionDiscard` | `CityId[]` | The infection discard in pile order: oldest first, top card last. Intensify empties it. |
| `removedFromGame` | `Card[]` | Resolved epidemics, the Contingency Planner's played event, and Resilient Population's infection card. |
| `playerDeckCount`, `infectionDeckCount` | `number` | Same as `deck.playerDeck` and `deck.infectionDeck` (kept for older callers). |
| `options` | `ActionOption[]` | The viewer's legal inputs now. Includes `playEvent` options whenever the viewer holds an event (hand or Contingency Planner store) and the rules allow it, on anyone's turn. |
| `forecastPeek` | `CityId[] \| null` | The Forecast cards, only for the player resolving Forecast. |

Deck order never leaves the engine: the view has no deck contents, and `forecast` events carry only a count.

## When event cards are playable

`legalActions(state, p)` lists a `playEvent` option for every event `p` holds (in hand or stored by the Contingency Planner), for every seated player, turn player or not, whenever the rules allow:

- any time during the actions phase, including mid-turn and off-turn;
- while any player discards down to the hand limit;
- in the infection windows: before each infection card, after the draw and before the first infection card, and between two epidemics drawn together;
- between an epidemic's Infect and Intensify steps, Resilient Population only.

Never between drawing a card and resolving it (inside an epidemic, during an outbreak), and never while a consent or Forecast decision is open. Only the holder plays a card (`owner` must equal the actor).

## How to read events

`reduce` returns `{ ok: true, state, events }`. `events` is the slice of `state.log` that the input produced, in the order things happened. Every `GameEvent` is `{ n, text, tag, data }`. `n` is the event's index in `state.log`, `text` is a sentence for the log panel, and `tag` plus `data` are for code. `createGame` also writes events: the `setup` line and the nine starting infections.

The log is complete for the board. Replaying every `cubes` and `treat` event rebuilds each city's cubes, every `move` rebuilds each pawn's city, and every `station` rebuilds the stations. The test does this for 40 random games. So a UI can animate events one by one and finish on the same board the state shows.

Every key listed for a tag is always present. A value that does not apply is `null`, never missing. Card values use the engine's `Card` shape (`{ kind: 'city', city }`, `{ kind: 'event', event }`, `{ kind: 'epidemic', n }`).

## Tags

| Tag | Data keys | When |
|---|---|---|
| `setup` | `first`, `epidemics`, `players` | Once, from `createGame`. `first` is the starting player id. `players` is `[{ id, role }]` in seat order. |
| `turn` | `player` | A new turn starts. |
| `move` | `player`, `from`, `to`, `via`, `by` | Any pawn changes city. `player` is the pawn, `by` is who caused it (the Dispatcher, or the Airlift player). `via` is `drive`, `directFlight`, `charterFlight`, `shuttleFlight`, `dispatch`, `opsMove` or `airlift`. |
| `infect` | `city`, `disease`, `source`, `index`, `of` | An infection card is revealed. `source` is `setup` or `infect`. `index` is this flip's 1-based position in its step and `of` the step's size (the infection rate, or 9 at setup), so `index === of` marks the last flip of an Infect Cities step. The epidemic's bottom card is the `epidemic` event with `step: 'infect'` instead. |
| `cubes` | `city`, `disease`, `n`, `total`, `source` | Cubes land on a city. `n` is how many this event placed, `total` the city's count of that colour afterwards. `source` is `setup`, `infect`, `epidemic` or `outbreak`. One event per placement batch, so an epidemic that fills a city emits one `cubes` event before its `outbreak`. |
| `cubesPrevented` | `city`, `disease`, `source`, `reason` | A cube would have landed but did not. `reason` is `eradicated` or `protected` (Quarantine Specialist, or the Medic for a cured disease). |
| `outbreak` | `city`, `disease`, `count`, `chain`, `cause` | A city outbreaks. `count` is the outbreak track after it (1 to 8). `chain` is its 1-based position in the current chain reaction. `cause` is the city whose outbreak triggered it, or `null` for the first. Outbreaks are emitted in resolution order and each is followed by the `cubes` events of its spread. |
| `epidemic` | `step`, `ordinal`, `of`, `rate`, `rateIndex`, `city`, `disease`, `cards` | One of the three epidemic steps, always in the order `increase`, `infect`, `intensify`. The three events of one epidemic share `ordinal` (which epidemic of the game, 1-based; `of` is the game's epidemic total), so two epidemics drawn together are two groups. `rate` and `rateIndex` are the infection rate after the step. `city` and `disease` are the bottom infection card on `step: 'infect'` (its `cubes`, `cubesPrevented` and any `outbreak` events follow) and `null` on the other steps. `cards` is the number of cards Intensify shuffled back on top, `null` on the other steps. |
| `draw` | `player`, `card` | A player card is drawn, epidemics included. |
| `discard` | `player`, `card` | A card is discarded to meet the hand limit. |
| `station` | `city`, `removed`, `by` | A research station is built. `removed` is the city it was moved from when all six were in play, or `null`. `by` is the builder or Government Grant player. (Legacy games also use `station` for structures destroyed by riots, with only `city`.) |
| `treat` | `player`, `city`, `disease`, `n`, `remaining`, `auto` | Cubes are removed. `n` is how many, `remaining` the count left. `auto: true` is the Medic's free removal of a cured disease. |
| `share` | `from`, `to`, `city`, `players`, `by` | Share Knowledge moved a city card between players. `players` is `[from, to]`, `by` the player who took the action. |
| `cure` | `player`, `disease`, `cards` | A cure is discovered. `cards` are the city cards discarded. |
| `eradicate` | `disease` | A cured disease has no cubes left on the board. |
| `event` | `event`, `player` | An event card is played. Its effect follows as its own event (`move`, `station`, `forecast`, `removeInfectionCard`, `quietNight`). |
| `store` | `player`, `event` | The Contingency Planner stores an event from the discard. |
| `forecast` | `player`, `cards` | Forecast reveals the top `cards` infection cards to `player` only. The cities stay hidden in the event. |
| `forecastOrdered` | `player` | The Forecast player put the cards back. |
| `removeInfectionCard` | `city` | Resilient Population removed this infection card from the game. |
| `quietNight` | `player` | One Quiet Night was played. The next Infect Cities step is skipped. |
| `infectSkipped` | `player` | One Quiet Night took effect: `player`'s Infect Cities step flipped no cards. |
| `consent` | `player`, `accept` | A player answered a request (Share Knowledge, a Dispatcher move or an Airlift of their pawn). |
| `win` | `reason` | All four diseases are cured. `reason` is `cures`. |
| `lose` | `reason` | The game is lost. `reason` is `outbreaks` (8th outbreak), `cubes` (a colour ran out) or `playerDeck` (fewer than 2 cards to draw). Also in `state.endReason`. |

## Legacy games

Legacy games emit the same core tags from the same code paths, plus tags written by `src/engine/legacy/*` (`tableRule`, `peek`, and others). Those extra tags are not part of this contract and may lack data keys.
