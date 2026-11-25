# Engine design and API

The goal is a headless Tiny Towns engine whose presentation can be replaced without changing its rules.

State is plain JSON and the reducer is pure. One state owns every grid, coin, deck and card location. A class hierarchy would make saves depend on executable objects. `applyAction` returns a new state and leaves its input untouched. Log entries are frozen and shared between successive states, because they never change once written. Everything else is copied. Every construction writes a `build` entry with `how`: `build`, `prism`, `grove`, `masons`, `opaleye`, `treasury` or `cathedral`. A Guild replacement writes `replace`. Coins write `coin`, `spend` and `lose` entries with `amount` and `why`.

## Public API

```js
import { createGame, applyAction, getPlayerView, getLegalActions, projectScores, charterChoices, randomCharter, BASE_CHARTER } from './src/engine.js';
const state = createGame({ players: ['a', 'b', 'c'], seed: 42 });
const named = applyAction(state, state.masterBuilder, { type: 'name', resource: 'wood' });
const placed = applyAction(named, 'a', { type: 'place', cell: [1, 2] });
const view = getPlayerView(placed, 'a');
const moves = getLegalActions(placed, 'a');
```

`charterChoices({ players, variant, fortune })` lists the buildings each type slot may hold. `randomCharter(options, seed)` deals one charter. `BASE_CHARTER` is the rulebook's first-game set (base p2 and p3): Cottage, Farm, Well, Chapel, Tavern, Theater and Factory.

`applyAction` throws `RuleError` with a stable `code` for invalid commands. Player IDs are opaque unique strings, in clockwise order. The hammer passes to the next seat.

### createGame options

| Option | Meaning |
| --- | --- |
| `players` | 1 to 6 unique IDs. One player means Solo. |
| `variant` | `standard` (default), `townHall` or `solo`. |
| `fortune` | Host toggle for the Fortune expansion: coins, the chest, and the 12 Fortune buildings and 10 Fortune monuments. |
| `cavern` | Host toggle for the Cavern rule. |
| `monuments` | Host toggle. Every player is dealt 2 monuments and keeps 1 before round 1. The pool is the 14 base monuments, plus the 10 Fortune ones with Fortune, less those the variant removes. `state.monumentDeal` is `{ perPlayer: 2, pool }`. |
| `buildings` | Optional charter: one building of each of the 6 types, with or without `cottage` (at most once). The Cottage is always in. Each must be usable with these options, or `INVALID_SUPPLY`. Without it the charter is dealt at random, keeping to at most 4 Fortune buildings (fortune p2). |
| `firstPlayer` | Who starts with the hammer. Default first seat. |
| `seed` | Integer seed for shuffling. |
| `allowPartial` | Allow cards with `status: partial`. No card is partial now, so it has no effect. Kept for compatibility. |
| `allowUnimplemented` | Allow cards with `status: unimplemented`. They score 0 and do nothing. For tests and previews. |

### Phases and steps

`state.phase` is `setup` (choosing monuments), `name` (Master Builder names), `turns`, or `ended`. In `turns` each player has a `step`: `place`, `build`, `done`, or `complete`. Players act in any order within a round. The round ends when every active player is `done` with no decision waiting.

A player's `tasks` is a queue of decisions opened by cards: a construction's follow-ups (Architect's Guild, Grove University, Opaleye's Watch, Petal Promenade, Masons' Guild, The Prism Forge, Cathedral) and interruptions from outside the turn (a neighbour building something on Opaleye's Watch, the chest filling under The Treasury at Okaver, Southern Semaphore after a placement). The first task must be resolved before anything else that player does, in any phase. A construction's own follow-ups go to the front, so they resolve before the decision that caused them continues. A task that can no longer be made, for want of an empty square, is dropped. A player's `status` is `active`, `complete` (town finished) or `left` (removed with `removePlayer`).

### Actions

- `keepMonument { monument }`
- `oddityTake { from, shop: [r, c], cell }` by the Master Builder before naming, once a turn: takes another player's Oddity Shop resource onto an empty square and gains 1 coin. If it fills the town, the town is complete and the hammer moves on.
- `name { resource }` by the Master Builder. A resource held by one of the Master Builder's Banks is refused with `BANK_BLOCKED`. A player whose Banks hold all 5 resources is skipped as Master Builder and the hammer goes to the next active player that round.
- `place { cell: [r, c] }` places the named resource.
  - Town Hall choice rounds add `resource`.
  - Solo adds `card`, the revealed card chosen.
  - `via: 'coin'` with `resource` spends 1 coin to place a different resource (Fortune, not the Master Builder).
  - `via: 'factory'` with `resource` swaps the resource when you hold a Factory with the named resource.
  - `via: 'cavern'` sets the named resource aside (Cavern, not the Master Builder).
  - `via: 'warehouse'` with `warehouse: [r, c]` stores the named resource. Add `swap: { resource, cell }` to move a stored resource onto an empty square.
  - `via: 'oddity'` with `shop: [r, c]` stores the named resource on an empty Oddity Shop.
  - `via: 'museum'` returns a named resource that one of your Museums holds and gains 1 coin.
  - `via: 'bondmaker'` with `cell` puts the named resource on one of your Cottages (Statue of the Bondmaker), 1 per Cottage.
  - Every `via` route except `normal` needs a resource named by another player. In Town Hall and Solo the drawn card counts. While a Petal Promenade coin square is empty, such a resource must go on one (`PETAL`), so only `normal`, `coin` and `factory` remain.
- `build { building, cells, at, choose? }`. `cells` are all squares of the matched pattern. `at` is one of the squares whose cubes were removed, or any empty square for a Shed or once Obelisk of the Crescent stands. `choose` is the resource for a Factory or Bank, or a sorted pair of resources for a Museum. Each of a player's Banks needs a different resource (`BANK_RESOURCE_USED`). A Trading Post cell in `cells` is wild and stays.
- `guildReplace { cell, building, choose? }` and `guildSkip`, after constructing Architect's Guild.
- `grovePlace { building, cell, choose? }`, after constructing Grove University. It puts any charter building on an empty square for free. It is mandatory and has no skip. Monuments are not allowed. It does not count as a construction for Fortune coins.
- `opaleyePick { building }` three times after constructing Opaleye's Watch, then `opaleyePlace { cell, choose? }` when a neighbour builds one of them.
- `petalMark { cell }` up to three times after constructing The Petal Promenade.
- `masonsSpend { coins }`, then `masonsPlace { building, cell, choose? }` once per coin, after constructing Masons' Guild.
- `prismBuild { building, cells, at, choose? }` or `prismSkip`, offered right after a construction when The Prism Forge stands and another layout shared its cubes.
- `cathedralPay` or `cathedralSwap { cell, choose? }` after constructing a Cathedral.
- `treasuryBuild { cell }` or `treasurySkip` when the chest fills to 4 under The Treasury at Okaver.
- `semaphorePlace { cell }` or `semaphoreSkip` after placing a resource named by another player, under Southern Semaphore.

Every construction, free or not, pays its building's cost and gets its benefit (fortune p3 special note): Mine, Root Cellar, Statue, Gamblers' Den, Teahouse and Shrine of the Windseed coins, the Jeweler's coin, the Parsonage check, Estival Festival's 2 coins, and Caterina's Grotto's coins on the center squares. Only constructions that remove resources (`build`, `prismBuild`) count towards the coin for building twice in a round.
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
| `opaleyePick` | `remaining`, `chosen` | `opaleyePick` |
| `opaleyePlace` | `building` | `opaleyePlace` |
| `petal` | `remaining` | `petalMark` |
| `masonsSpend` | `max`: the most coins worth spending | `masonsSpend` |
| `masons` | `remaining`, `used` | `masonsPlace` |
| `prism` | `built`, `buildings`: what the second building may be | `prismBuild`, `prismSkip` |
| `cathedral` | `cell`, `canPay`, `civic`: the charter's civic building | `cathedralPay`, `cathedralSwap` |
| `treasury` | none | `treasuryBuild`, `treasurySkip` |
| `semaphore` | `resource` | `semaphorePlace`, `semaphoreSkip` |

The `name` pending adds `oddity`, the offers `{ from, shop, resource }`, when an Oddity Shop holds something to take.

### Views

`getPlayerView` removes the seed and the draw order, replaces other players' dealt monuments with a count and unbuilt kept monuments with `true`, adds each player's `coinCap` (4, or 5 once a monument with a coin slot stands), and adds `viewer`, `pending` and `projected`. `projected` is `projectScores(state)`, the scores if every town ended now, with full breakdown per player. Boards, coins and buildings are public.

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

## Content status

Every card is implemented: 25 base buildings, 14 base monuments, 12 Fortune buildings and 10 Fortune monuments. The base box should hold 15 monuments, and one is still unknown. SOURCE_NOTES.md lists the values that are recalled rather than read from a card, and the rule questions waiting on the user.
