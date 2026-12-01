# Verification record

Verified on November 26, 2026 with Node 26.13.0 on Windows against the WSL checkout.

`npm test` (which runs `node --test test/`) passed 62 tests with no failures or skips in about 2.2 seconds.

- 30 tests in `test/cards.test.js` exercise every one of the 45 action cards through commands and check what players can observe. A final test fails if any card ID lacks a behaviour test.
- `test/engine.test.js` checks the board and deck data, setup for 3 to 5 players, bidding, recruitment for all 13 Power values, Province exhaustion, placement, ties and bonuses, three-player scoring, general scoring with secret discs, player views, rejected commands with atomic state, the short game and merged stacks.
- One seeded 4-player game applies every command `legalCommands` offers at every step, over a thousand checks.
- Seeded random legal play finishes two 9-round games each for 3, 4 and 5 players with three general scorings, `assertInvariants` after every step and private views checked after every step.
- Bots finish full games for 3, 4 and 5 players using only `getPlayerView` output.

`prototypes/themes/test-core.mjs` is outside this suite. It bundles its own copy of the old engine API and a pack with the retired effect kinds, so it fails against the new content schema. It needs updating with the prototype.

The board's second and third scoreboard values for Aragon, Cataluna, both Castillas and Valencia are best readings of a low-resolution image. See `SOURCE_NOTES.md`.
