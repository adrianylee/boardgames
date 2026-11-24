# Engine design and API

The goal is a headless Tiny Towns engine whose presentation can be replaced without changing its rules.

State is plain JSON and the reducer is pure. One state owns every grid, coin, deck and card location. A class hierarchy would make saves depend on executable objects. `applyAction` returns a new state and leaves its input untouched. Log entries are frozen and shared between successive states, because they never change once written. Everything else is copied. A `grovePlace` writes a `grove` log entry.

## Public API

```js
import { createGame, applyAction, getPlayerView, getLegalActions, projectScores } from './src/engine.js';
const state = createGame({ players: ['a', 'b', 'c'], seed: 42 });
const named = applyAction(state, state.masterBuilder, { type: 'name', resource: 'wood' });
const placed = applyAction(named, 'a', { type: 'place', cell: [1, 2] });
const view = getPlayerView(placed, 'a');
const moves = getLegalActions(placed, 'a');
```

`applyAction` throws `RuleError` with a stable `code` for invalid commands. Player IDs are opaque unique strings, in clockwise order. The hammer passes to the next seat.

### createGame options

| Option | Meaning |
| --- | --- |
| `players` | 1 to 6 unique IDs. One player means Solo. |
| `variant` | `standard` (default), `townHall` or `solo`. |
| `fortune` | Host toggle for the Fortune expansion: coins, chest, and the Fortune buildings that are implemented. |
| `cavern` | Host toggle for the Cavern rule. |
| `monuments` | Host toggle. Deal 2 implemented monuments to each player to keep 1. With too few for 2 each (6 players), each player gets 1 and keeps it at once. `state.monumentDeal` is `{ perPlayer, pool }`. |
| `buildings` | Optional list of 6 building IDs, one per type. The Cottage is always added. |
| `firstPlayer` | Who starts with the hammer. Default first seat. |
| `seed` | Integer seed for shuffling. |
| `allowPartial` | Allow cards with `status: partial`. No card is partial now, so it has no effect. Kept for compatibility. |
| `allowUnimplemented` | Allow cards with `status: unimplemented`. They score 0 and do nothing. For tests and previews. |

### Phases and steps

`state.phase` is `setup` (choosing monuments), `name` (Master Builder names), `turns`, or `ended`. In `turns` each player has a `step`: `place`, `build`, `guild` (resolving Architect's Guild), `grove` (placing Grove University's free building), `done`, or `complete`. Players act in any order within a round. The round ends when every active player is `done`. A player's `status` is `active`, `complete` (town finished) or `left` (removed with `removePlayer`).

### Actions

- `keepMonument { monument }`
- `name { resource }` by the Master Builder. A resource held by one of the Master Builder's Banks is refused with `BANK_BLOCKED`, unless their Banks hold all 5.
- `place { cell: [r, c] }` places the named resource.
  - Town Hall choice rounds add `resource`.
  - Solo adds `card`, the revealed card chosen.
  - `via: 'coin'` with `resource` spends 1 coin to place a different resource (Fortune, not the Master Builder).
  - `via: 'factory'` with `resource` swaps the resource when you hold a Factory with the named resource.
  - `via: 'cavern'` sets the named resource aside (Cavern, not the Master Builder).
  - `via: 'warehouse'` with `warehouse: [r, c]` stores the named resource. Add `swap: { resource, cell }` to move a stored resource onto an empty square.
- `build { building, cells, at, choose? }`. `cells` are all squares of the matched pattern. `at` is one of the squares whose cubes were removed, or any empty square for a Shed. `choose` is the resource for a Factory or Bank. Each of a player's Banks needs a different resource (`BANK_RESOURCE_USED`). A Trading Post cell in `cells` is wild and stays.
- `guildReplace { cell, building, choose? }` and `guildSkip`, after constructing Architect's Guild.
- `grovePlace { building, cell, choose? }`, after constructing Grove University. It puts any charter building on an empty square for free. It is mandatory and has no skip. Monuments are not allowed. It does not count as a construction for Fortune coins.
- `finishTown` for a full town that could still construct.
- `done` ends a player's round after placing.

`getLegalActions(state, playerId)` lists every legal action for a player as a plain object with a `type`, including every matching placement of every available building and every resource choice. A client can render any prompt from `pending` and offer exactly these actions.

### Pending decisions

`getPlayerView(state, viewer).pending` is the viewer's current decision, or `null` while they wait. It is non-null exactly when `getLegalActions` for the viewer is non-empty.

| `kind` | Fields | Actions |
| --- | --- | --- |
| `keepMonument` | `monuments`: the dealt IDs | `keepMonument` |
| `name` | `resources`: the resources this Master Builder may name | `name` |
| `place` | `resource`: the named or drawn resource, or `null` when the player chooses. Solo adds `cards`, the revealed cards. | `place` |
| `build` | `canFinish`: the town is full | `build`, `finishTown`, `done` |
| `guild` | `remaining`: replacements left | `guildReplace`, `guildSkip` |
| `grove` | `empty`: empty squares available | `grovePlace` |

### Views

`getPlayerView` removes the seed and the draw order, replaces other players' dealt monuments with a count and unbuilt kept monuments with `true`, and adds `viewer`, `pending` and `projected`. `projected` is `projectScores(state)`, the scores if every town ended now, with full breakdown per player. Boards, coins and buildings are public.

## Removing a player

`removePlayer(state, playerId)` returns a new state with that seat out of the game. It is a state function, not an action, because a seat can be removed while it has nothing to act on. The rest of the public API is unchanged, and `applyAction` for a removed player throws `PLAYER_LEFT`.

- The player's `status` becomes `left` and their `step` `complete`. A `left` log entry is written.
- Their board stays exactly as it is and still scores. The cube they placed this round, if any, stays on the board.
- Any pending decision is dropped: an unmade monument pick, a Guild or Grove step, a build or a Done they had not made. They have no legal actions and `pending` is `null`.
- They no longer block a round. If they were the last player the round waited for, the round ends at once. Monument setup finishes once the others have chosen.
- The hammer skips them. If they held it before naming, it passes to the next player and their Master Builder turn is not counted. If they held it after naming, the resource stays and the hammer moves on at round end as usual.
- One player left means that player keeps playing alone until their town is done. No active player left ends the game now.
- `result.left` lists the removed seats. They stay in `result.scores` with the score they had and in `result.ranking`, below everyone who stayed. They can only win if every seat left.

`removePlayer` throws `UNKNOWN_PLAYER`, `GAME_OVER` or `PLAYER_LEFT` for a stranger, a finished game, or a seat already removed.

## Results

`state.result` has `scores` (per player: `rows` for each building, `fed`, `cottageCount`, `empty`, `emptyPenalty`, `coinVp`, `total`), `ranking`, `winners`, and for Solo the `skill` level.

## Content and themes

`data/buildings.json` and `data/monuments.json` hold patterns, scoring text, status and page citations. Scoring is computed in `src/scoring.js` keyed by building ID. A card's `status` is `complete`, `partial` or `unimplemented`. `SOURCE_NOTES.md` lists every gap.

`src/presentation.js` exposes `createPresentation` for display labels and asset paths keyed by the same IDs. No theme, renderer, server, deployment configuration, or network transport is included.

Run `npm test` and `npm run verify` with Node 22 or newer. `npm run verify -- <folder with the PDFs>` also checks the PDF hashes.

## Unsupported

Oddity Shop, Statue, Cathedral, Parsonage, Gamblers' Den, Schoolhouse, Jeweler, Teahouse, Museum, Mine, Opaleye's Watch, Statue of the Bondmaker and all 8 documented Fortune monuments. None of them is dealt or drawn. Values still waiting on the user are listed under "Pending user confirmation" in SOURCE_NOTES.md.
