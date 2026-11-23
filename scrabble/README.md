# Scrabble reading room

Scrabble uses a single Candy Pop theme. Two to four players can create online rooms with private racks, reconnect, stage tiles by click or drag, assign blanks, score crosswords and premiums, exchange, pass, and finish games with rack deductions.

## Run locally

Use Node.js 22 or newer. From this folder run npm run dev. Open http://localhost:8945. No dependency installation is needed for the local server. The gallery is at http://localhost:8950. Rooms are in memory; restarting the server clears them.

## Dictionary

OSPD is the default. Before accepting a play, the server validates every formed word through Merriam-Webster's official online Scrabble dictionary lookup at https://scrabble.merriam.com/finder/hello. Internet access is required. No offline dictionary file or alternate lexicon is substituted. An invalid word leaves the original board and rack intact. An unavailable or unrecognized response never silently accepts the move. The lookup stores only limited temporary per-word boolean results. It does not download definitions or bulk dictionary data.

Room messages remain serialized while external validation is pending. Only server code can settle dictionary results. Clients cannot submit trusted validity flags.

Optional table challenge mode lets opponents accept or challenge, then the host records the agreed dictionary verdict. An invalid challenged play is restored and loses the turn; a failed challenger skips their next turn. House mode explicitly trusts words without dictionary checks. Choose either optional mode before starting.

## Presentation

The landing has the game title, letter artwork, room controls, Settings, and Legal notice. Settings only toggles animations. A separate sample table allows placement and score previews without another player. The table is Candy Pop: Fredoka type, a pink-to-orange board frame, lemon tiles and bright premium squares, with the rack, review, players and ledger/chat/rules tabs in the sidebar (stacked under the board on phones).

## Rules and scope

Standard English 100-tile bag and 15-by-15 board. Full placement, crossword, premium, blank, seven-tile bonus, and bag-empty finishing rules are implemented. Two complete scoreless rounds end this version. The supplied task did not include a Scrabble rulebook, so official Hasbro rules were downloaded from https://www.hasbro.com/common/instruct/Scrabble_%281999%29.pdf into this folder.

## Verify

Run npm test for all engine and dictionary tests. Run node test/transport-smoke.mjs against the local server for two-player privacy, turns, and reconnect. Run node test/ospd-live.mjs for an accepted official word and invalid-word rollback over actual room connections. Evidence is retained in the game and gallery verification logs.

The hosted Cloudflare Worker uses the same authoritative rules engine with persistent Durable Object rooms.

## Published Worker

Live game: https://scrabble.beancryptomogul.workers.dev/

This version uses the Candy Pop presentation and one persistent Durable Object per room. `npm run deploy` publishes this game independently. Root release checks passed all 87 selected rules tests and real remote room flows. Local-only server room persistence differs from the hosted Durable Object adapter.
