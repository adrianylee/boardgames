# Engine design

The engine is a headless rules reducer for El Grande. All inputs are commands, all outputs are new JSON states, and content lives in a separate validated pack. A rejected command throws and leaves the input state unchanged.

The default content is the base pack in `src/base-pack.js`. It has the real Spain board from the 2023 rulebook and the user's 45-card action deck from `data/deck-spec.md`. The synthetic scenario pack in `src/content.js` stays available for tests.

Supported scope is the base game for 3 to 5 players, the short game, and merged stacks 2 and 3 for 3 players. The two-player dummy, New Regency, Old Hands and Power Shift are rejected.

## API

All functions are exported from `src/engine.js` unless noted.

- `createGame(playerIds, {pack, seed, firstPlayer, shortGame, mergeStacks})` creates a game. `pack` defaults to `createBasePack()`. `seed` defaults to 1. `firstPlayer` is a player ID and defaults to the first ID. Player IDs are lowercase ASCII starting with a letter.
- `applyAction(state, playerId, command)` returns a new state or throws.
- `legalCommands(state, playerId)` returns concrete commands that `applyAction` accepts right now, or `[]` when the player is not being asked. Discrete choices are listed in full. Movement and placement list one representative command per source, destination and owner, at the largest allowed count, so a UI should build its own split moves from the rules below. `{type:'special', skip:true}` is always included in the special phase.
- `awaitingPlayers(state)` returns the IDs that may act now. It has several IDs only during a secret-disc choice.
- `getPlayerView(state, playerId)` returns the redacted state to send to that player.
- `scoreLocation(state, location)` returns `{playerId: points}` for a region or `'castillo'` without changing state.
- `assertInvariants(state)` checks conservation of 30 Caballeros per player, legal King, Grande and scoreboard positions, and Power cards.
- `createBasePack()` from `src/base-pack.js` and `createScenarioPack()`, `validatePack(pack)` from `src/content.js`.
- `playBot(state, playerId, {random})` and `chooseCommand(view, commands, {random})` from `src/bots.js`. The bot sees only `getPlayerView` output plus the legal command list.

The server keeps the authoritative state. Each turn it asks `awaitingPlayers`, sends `getPlayerView` to clients, and calls `applyAction` with what a client or bot sent.

## Phases and commands

| Phase | Who acts | Command |
| --- | --- | --- |
| `power` | Clockwise from the first player | `{type:'play-power', value}`. The value must be in hand and not yet played this round. |
| `recruit` | Turn player | `{type:'recruit', count, fallback?:[{region, count}]}`. `count` is at most the recruitment limit of the played Power card. The Province is used first. `fallback` must exactly cover any shortage from your own Caballeros in regions other than the King's region. |
| `choose-action` | Turn player | `{type:'choose-action', cardId, order:'place-first'\|'special-first'}` |
| `place` | Turn player | `{type:'place', placements:[{to, count}]}`. `to` is a region neighbouring the King's region or `'castillo'`. Total at most the card's placements and your Court. |
| `special` | Turn player | `{type:'special', skip:true}` or `{type:'special', ...fields}` with the fields in the card table below. |
| `veto` | Veto holder | `{type:'veto', prevent:false}` lets the announced action run. `{type:'veto', prevent:true, after?:k}` stops it. `after:k` lets the first `k` parts run first. |
| `response` | Each Angry King opponent in turn | `{type:'respond', removals:[{from, count}]}`. `from` is `'court'` or a region other than the King's region. The total is exactly 3. |
| `secret` | Every player in `pending.players` | `{type:'secret', region}`. In general scoring `region:null`, the King's region, or any value that is not a region sends Castillo Caballeros to Court. A value that is not a region is recorded and revealed as `null`. |
| `finished` | Nobody | None. `winners` lists every player tied for the top score. |

Turn completion, card discard, the King card returning to stack 5, Power card discard, the first-player marker, general scoring after rounds 3, 6 and 9, and new-round reveals are automatic.

## Card command table

Card IDs are stable. Every special also accepts `{skip:true}`.

| Card IDs | Fields | Rule |
| --- | --- | --- |
| `intrigue-move-3`, `intrigue-move-4` | `moves:[{player, from, to, count}]` | Up to 3 or 4 Caballeros of any owner. |
| `intrigue-own-4` | `moves` | Up to 4 of your own. |
| `intrigue-foreign-3` | `moves` | Up to 3 opposing. |
| `intrigue-2-2-a`, `intrigue-2-2-b` | `moves` | Up to 2 own and up to 2 opposing. |
| `intrigue-one-region-a`, `-b` | `moves` | Up to 5 of any owner, all from one region, to any destinations. |
| `intrigue-own-region` | `moves` | Any number of your own, all from one region. |
| `intrigue-reinforce` | `placements:[{to, count}]` | Up to 2 from Court into any region except the King's region. Never the Castillo. |
| `intrigue-either` | `option:0, moves` or `option:1, placements` | Option 0 is `intrigue-own-region`. Option 1 is `intrigue-reinforce`. |
| `veto-a`, `veto-b` | none | Holds the Veto. |
| `decay-all`, `decay-3` | none | Each opponent returns all, or 3, Court Caballeros to the Province. |
| `return-one-each` | `removals:[{player, region}]` | Exactly one entry for each opponent who has a Caballero outside the King's region. |
| `angry-king` | none | Opponents then answer in the `response` phase. |
| `secret-withdrawal-all`, `secret-withdrawal-2` | none | Eligible opponents then choose in the `secret` phase. |
| `special-scoring-a/b/c`, `score-chosen` | `region` | Any region, the King's region included. Never `'castillo'`. |
| `score-4-a/b`, `score-5-a/b`, `score-6-7` | `order?:[regionIds]` | Scores regions whose current first-place value is in the tier. |
| `score-castillo-a/b` | none | Scores the Castillo. Its Caballeros stay inside. |
| `score-first-only` | `order?` | First place only in every region. A tie for first scores nobody there. |
| `score-most`, `score-least` | `order?` | Regions tied for the most, or fewest nonzero, Caballeros. |
| `mobile-scoreboard-a/b/c` | `tileId:'tile-1'\|'tile-2', region` | `region` is a region or `'castillo'`. |
| `power-of-the-cards-a/b` | `value` | The Power card you played this round or one from your discard pile. |
| `the-court` | `count?, fallback?:[{region, count}]` | `count` defaults to the Province Caballeros available up to 2. |
| `grande-a`, `grande-b` | `region` | Your Grande's new region. |
| `secret-scoring` | none | Every player then chooses in the `secret` phase. |
| `eviction` | `region` | The source region. Opponents with Caballeros there then choose destinations in the `secret` phase. |
| `royal-advisor` | `region` | A region adjacent to the King's region. |
| `kings-card` | `region` | Any other region. |

A move entry may go to any region other than its source and the King's region, or to `'castillo'`. It never starts in the Castillo, a Court or the King's region. `order`, when given, must list exactly the regions the card scores. It only matters for a partial Veto.

## Player view

`getPlayerView(state, id)` returns the state with these changes.

- `viewer` is the ID. `awaiting` is `awaitingPlayers(state)`.
- `castillo` holds only `{[viewer]: count}`.
- `decks` is replaced by `deckCounts`, the cards left in each stack.
- Opponents lose `powers` and `discardedPowers`. Every player gains `powerCount` and `discardedPowerCount`.
- During a secret choice, `pending.choices` holds only the viewer's own choice and `pending.submitted` lists who has chosen.
- During a Veto decision on Power of the Cards, other players do not see `pending.command.value`.

The rest is public. Key fields are `phase`, `round`, `roundSchedule`, `king`, `regions[{id, name, boardLabel?, scores, neighbors, pieces}]`, `players[{id, court, province, grande, score}]`, `tiles[{id, scores, location}]`, `openCards[{id, name, text, placements, effect, stack}]`, `actionDiscard`, `vetoes[{player, cardId, expires}]`, `bids`, `turnOrder`, `turn{player, cardId, steps}`, `pending`, `lastScoring[{location, points}]`, `lastReveal{kind, choices}` and `winners`. `pending` kinds are `veto{queue, command}`, `withdrawal{players, index, max}`, `general`, `eviction{source}`, `secret-withdrawal{min, count}` and `secret-scoring`.

## Content pack and effect kinds

`validatePack` requires nine regions in scoring order, each with `id`, `name`, three `scores` and symmetric `neighbors`, plus `castilloScores`, two `scoringTiles`, a recruitment value for every Power card, stacks 1 to 4 of 10 or 11 cards and a fifth stack holding only a reusable King card with 5 placements. Each card has `id`, `placements` and one `effect`.

| Effect kind | Content fields |
| --- | --- |
| `king` | `adjacent?:true` |
| `move` | `owner:'own'\|'opposing'\|'any'`, `max?`, `maxOwn?`, `maxOpposing?`, `source?:'one'`. No `max` means unlimited. |
| `place-own` | `max` |
| `either` | `options:[effect, effect]` |
| `veto`, `return-each`, `score-region`, `score-castillo`, `score-first-only`, `scoring-tile`, `recover-power`, `move-grande`, `secret-scoring`, `eviction` | none |
| `decay` | `count: n \| 'all'` |
| `withdrawal` | `max` |
| `secret-withdrawal` | `min`, `count: n \| 'all'` |
| `score-tier` | `values:[n]` |
| `score-extreme` | `which:'most'\|'least'` |
| `court-gain` | `count` |

## Judgement calls

The deck text or rulebook leaves these open. Each choice follows the rulebook where it speaks.

1. Tier scorings use the current first-place value, so a mobile scoreboard changes which tier a region belongs to. The rulebook's Outposts example on page 11 does this.
2. A blank circle on a scoreboard, as Galicia's third, is worth 0. Three players use only the first two values everywhere, the Castillo included.
3. Veto. The announcement of the special is checked for legality before any holder decides. Holders are asked in clockwise order from the active player. Prevention "during execution" is modelled by `after:k` over the action's ordered parts, which are move entries, placements, removals or scored regions. Atomic actions can only be fully prevented. A Veto taken in round r lasts until the end of the next scheduled round. A Veto never blocks Caballero placement.
4. Moves may move fewer than printed. A move whose source equals its destination is rejected. The own-region Intrigue (card 7) has no upper limit and may leave some behind, as the deck text says.
5. `intrigue-reinforce` and option 1 of `intrigue-either` place into regions only, never the Castillo, as for Militia on page 12.
6. Angry King. An opponent with 3 or fewer Caballeros in Court and regions combined returns all of them automatically. Others choose exactly 3.
7. Return one each. An opponent with nothing outside the King's region is skipped.
8. Secret withdrawals. Opponents with no eligible region are skipped, as the rulebook's Civil War note says. The King's region is never eligible.
9. Special scoring of a chosen region applies the King and Grande bonuses. First-place-only scoring also pays the bonuses to a sole leader.
10. Most and least Caballeros count all players' Caballeros in each region. Grandes do not count. The King's region can be scored. The Castillo cannot.
11. Mobile scoreboard ids are `tile-1` `[8,4,0]` and `tile-2` `[4,0,0]`. On the Castillo one tile replaces both printed boards.
12. The Court card must take every Province Caballero available up to 2. Taking from your regions when the Province is short is optional, following the special case on page 5.
13. Eviction. Opponents with no Caballeros in the source are not asked. The source must be outside the King's region. A destination may be any other region. The King's region sends those Caballeros to Court.
14. Secret-disc scoring. Any region may be chosen, the King's region included. Regions are scored in board order, since points are additive and order cannot change the result.
15. The King's card and the Royal Advisor must move the King to a different region. Leaving him in place is a skip. Neither can reach the Castillo, France or Portugal.
16. The Grande card needs a different region and refuses a Grande standing in the King's region.
17. The Castillo split per player is hidden in views. Court and Province counts stay public as at the table, so a client that tracks history could derive it. That matches the physical game, where throws are announced.
18. Cards without a supplied name keep a neutral name such as Special Scoring or Return One Each. The rulebook names Outposts, Fiesta, Fair, Revelation and Civil War where the effect matches.

## Verification scope

`npm test` runs `test/`. It covers each of the 45 cards by observable behaviour, board and deck data, setup, bidding, recruitment for every Power value, placement, ties and bonuses, general scoring, views, rejected commands, the short game, merged stacks, a whole game where every offered legal command is applied, seeded random 9-round games for 3, 4 and 5 players, and bot games for 3, 4 and 5 players.
