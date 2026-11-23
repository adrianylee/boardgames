# Engine design and API

The goal is a headless Splendor engine whose presentation can be replaced without changing its rules.

A class hierarchy with card objects would make saves depend on executable objects. A plain JSON state and a pure action reducer keep the save format portable. The engine uses the second design. One state owns all token, card, and noble locations.

## Scope and source limits

The engine implements the original 2-4 player rules, with all 90 development cards transcribed from the supplied card list. Four noble tiles are readable in the supplied rulebook. The other six requirements are absent. `createGame` in standard mode requires an externally supplied complete ten-noble pack and rejects the incomplete built-in inventory. It does not invent those requirements. `mode: 'scenario'` runs with the four source-visible nobles for two or three players, or an explicitly supplied scenario pack. A scenario is not a complete official setup.

The supplied rulebook's short overview says the game ends on reaching 15. Its detailed end rule on page 4 takes precedence: finish the current round. The engine uses that rule. The publisher's refreshed rulebook additionally confirms depleted-color token taking, substituting gold even when a matching gem is owned, and sharing victory after both tie-breaks. Those clarifications are recorded in `SOURCE_NOTES.md`.

## Public API

```js
import { createGame, applyAction, getPlayerView, getLegalActions } from './src/engine.js';
const state = createGame({ players: ['a', 'b'], seed: 42, mode: 'scenario' });
const next = applyAction(state, 'a', { type: 'take', colors: ['black', 'white', 'red'] });
const visible = getPlayerView(next, 'a');
```

`applyAction` returns a new state. It throws `RuleError` with a stable `code` for invalid commands. The original state remains unchanged even when a later check fails. Player IDs are opaque unique strings. Their array order is clockwise, with the youngest player supplied first.

Actions are `take` with distinct `colors`, `takeDouble` with `color`, `reserve` with visible `cardId` or blind `tier`, and `buy` with `cardId` and optional `payment`. All color keys use the stable IDs in `src/content.js`. Payment specifies counts by color and `gold`. Automatic payment uses matching colors first. An explicit payment can use gold in their place, but cannot overpay.

When an action leaves more than ten tokens, phase becomes `returnTokens`; only `returnTokens` with a `tokens` count map totaling the exact excess is accepted. The turn then checks nobles. If multiple are eligible, phase becomes `chooseNoble`; `chooseNoble` with `nobleId` resolves it. A sole eligible noble is mandatory and automatic. Only one noble visits in a turn. `getLegalActions` includes these follow-up commands.

The end is triggered at turn completion with at least 15 points. The player immediately before the starting player completes the final round. Rankings sort by points descending, then purchased development count ascending. Remaining ties share victory. `state.result.winners` lists them.

`getPlayerView` strips draw order, the shuffle seed, removed nobles, and other players' reserved identities. It returns reserved counts and tiers only. State is authoritative host data and must never be sent directly to players. Gold, ordinary tokens, purchased cards, nobles, and scores remain public.

## Content and themes

`data/cards.json` contains mechanical data with source page and table row. `data/nobles.json` contains only the four verified tiles. Standard mode requires exactly ten unique noble requirement patterns with three points each. Structural validation does not certify a caller's pack as historically correct.

`src/content.js` exports source labels separately from mechanical IDs. A later presentation can supply its own names, illustrations, and token labels keyed by the same IDs. No theme, renderer, server, deployment configuration, or network transport is included.

Run `npm test` and `npm run verify` with Node 22 or newer. `tools/verify-source.py` regenerates development rows directly from a user-provided card-list PDF and compares every value and source row with the checked-in data. It requires `pypdf`, and takes the PDF path as its only argument. It does not replace visual review of the PDF's table layout.
