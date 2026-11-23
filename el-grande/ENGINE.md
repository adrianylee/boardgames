# Engine design

The goal is a headless rules engine whose presentation can be replaced later.

A class hierarchy would put rules in mutable player and board objects. A JSON state machine gives one reducer ownership of every change and makes rejection atomic. This engine uses the second shape. All inputs are commands, all outputs are new JSON states, and content lives in a separate validated pack.

The supplied 2023 rulebook explains the core, but does not reproduce the 41-card base deck or the entire power-card recruitment table. The default constructor therefore rejects missing content. The bundled scenario pack is explicitly synthetic test content. It is not an official deck.

Supported scope is the base game for 3-5 players, including the optional short game and the optional merged action stacks for 3 players. The two-player dummy, New Regency, Old Hands, and Power Shift are rejected. Their descriptions are references for later work, not supported options.

## API

- `createGame(playerIds, {pack, seed, firstPlayer, shortGame, mergeStacks})` validates a pack and creates a game. `firstPlayer` is a player ID. Default seed is 1.
- `applyAction(state, playerId, command)` returns a new state. Invalid commands throw and leave the input unchanged.
- `getPlayerView(state, playerId)` returns a redacted state for that player. The authoritative state must remain on a trusted host.
- `scoreLocation(state, location)` returns points without changing state.
- `assertInvariants(state)` checks piece conservation and nonnegative integers.

Phases and commands:

1. `power`: `{type:'play-power', value}` in clockwise order from the first player.
2. `recruit`: `{type:'recruit', count, fallback:[{region,count}]}`. Take up to the power card limit. Use the province first. Only when exhausted can the deficit come from unlocked regions.
3. `choose-action`: `{type:'choose-action', cardId, order:'place-first'|'special-first'}`.
4. `place`: `{type:'place', placements:[{to,count}]}`. Regions must neighbor the current king. Castillo is always an alternative.
5. `special`: `{type:'special', skip:true}` or `{type:'special', ...choices}`. The chosen card determines allowed choices.
6. `response`: `{type:'respond', ...choices}` by the indicated player. Used for withdrawal choices.
7. `secret`: `{type:'secret', region}` by each required player. Choices are hidden until all submit.
8. `veto`: `{type:'veto', prevent:boolean}` by the veto holder, after a special is announced and before it starts.
9. `finished`: no commands.

See the tests for executable command sequences. Turn completion, action discards, power discards, the first-player marker, scoring, and new-round reveals are automatic.

## Content pack

`src/content.js` documents the schema and validates it. Each region has a stable ID, symmetric neighbor IDs, and three score values. Provide nine regions in scoring order. Each power value 1-13 has a recruitment limit. Four action stacks contain ten cards each; the fifth contains the reusable king card. Each card has a globally unique ID, placement limit, and one supported effect. `provenance` must describe the source of a production pack. Structural validation does not independently authenticate supplied metadata.

Effect kinds are `king`, `move`, `place-own`, `score-region`, `score-value`, `move-grande`, `revelation`, `recover-power`, `scoring-tile`, `withdrawal`, `coup`, `veto`, and `rivalries`. Movement supports ownership and source/destination constraints. This vocabulary covers the printed base examples and the interactive response patterns. It does not claim all unprovided card faces are known. Unsupported effect kinds fail before a game starts.

## Presentation boundary

Use stable IDs for commands and saves. Keep labels, art, colors, sounds, and theme prose in a presentation map keyed by IDs. Source names in content are reference labels. No rule reads them. A theme must not alter costs, movement edges, placement limits, recruitment, or scoring.

## Verification scope

Tests cover turn order, exhaustion fallback, King restrictions, action order, movement constraints, hidden information, tie ranks, bonuses, Castillo redistribution, all nine rounds, short-game rounds, end-game ties, and rejected commands. Tests use explicit scenario packs and do not verify an absent production deck.

## Effect choices

| Effect | Required special command fields |
| --- | --- |
| `king` | `region` |
| `move` | `moves: [{player, from, to, count}]`; `to` may be `castillo` |
| `place-own` | `placements: [{to, count}]` |
| `score-region` | `region` |
| `score-value` | None. The content effect has `value`. |
| `move-grande` | `region` |
| `revelation` | None. Pieces stay in Castillo. |
| `recover-power` | `value` |
| `scoring-tile` | `tileId`, `region`; destination may be `castillo` |
| `withdrawal` | None. Opponents answer with `removals: [{from, count}]`; `from` is a region or `court`. |
| `coup` | Source `region`. Each opponent then submits a secret destination. |
| `veto` | None. Retain the Veto until used or the following round ends. |
| `rivalries` | None. Every player then submits a secret region. |

A `move` content effect has `max`, `owner: 'own'|'opposing'|'any'`, optional `source:'one'`, optional `destination:'one'`, and optional `maxOwn` and `maxOpposing` quotas. Intrigue uses `max:4`, `owner:'any'`, `maxOwn:2`, and `maxOpposing:2`.

Player IDs use lowercase ASCII letters followed by lowercase letters, digits, or hyphens. Labels may use any text. Commands use IDs, never labels.

## Source verification

Source is the attached `ElGrande_2023_rule_EN_20-07-23-komprimiert.pdf`, also published at [Hans im Gluck](https://www.hans-im-glueck.de/wp-content/uploads/2023/07/ElGrande_2023_rule_EN_20-07-23-komprimiert.pdf). The publisher game page links this rulebook but does not provide a complete card-face manifest.

| Rule | Source pages | Behavioral verification |
| --- | --- | --- |
| 30 pieces, 7 Court, 21 Province, 2 starting pieces | 2-3 | Setup and conservation tests |
| Unique clockwise bids and descending turns | 4 | Ordering and rejected duplicate tests |
| Recruitment, power 9, power 12 and 13, fallback | 5 | Limits, shortage, and atomic rejection tests |
| Placement adjacency and indivisible action order | 5-6 | King movement before placement, forbidden command tests |
| King taboo, Castillo secrecy and movement limits | 6, 10 | Placement, movement, and player-view tests |
| Round discard, reusable King card, first player | 6-7 | Full nine-round run, Empowerment test |
| Secret discs, Castillo before regions, invalid discs | 7 | Redistribution and hidden commitments tests |
| Ties, zero counts, Grande and King bonuses | 8 | Multiway tie and bonus tests |
| Short game and three-player scoring | 9 | Six-round schedule and two-rank test |
| Withdrawal and Coup | 11 | Ordered responses and secret movement tests |
| Militia, Enactment, Revelation, Empowerment, Veto | 12 | Effect-specific tests |

Unsupported setup options and unknown effect operations are rejected before play. An input pack can describe facts that structural validation cannot independently verify. Its publisher/card-face provenance must be checked before treating it as a production pack.
