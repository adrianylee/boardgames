# The Estates

Online The Estates (Klaus Zoch, Capstone Games) for 2 to 5 players, on a 3D construction site at golden hour. Each turn
one player auctions a floor cube, rooftop, permit, the Mayor or the Cancel cube, and whoever ends up with it builds at
once. When two rows are complete, their buildings score plus and the unfinished row scores minus. One Cloudflare Worker
with a Durable Object per room, plain JS, no build step. three.js comes from a pinned CDN build.

```
npm install
npm run dev        # wrangler dev on :8961 (run from a Windows path, not the WSL UNC path)
npm run dev:fast   # the same on :8962 with bots that do not wait for animations, for the e2e run
npm test           # rules, auction, privacy and 500 whole simulated games, node --test
npm run e2e        # socket players and server bots play whole games against dev:fast, with reconnects and a rematch
```

`JOIN=ABCD BOTS=2 BASE=http://127.0.0.1:8961 npm run e2e` seats socket players at a table you opened in the browser.
From a deep Windows folder add `--persist-to C:/Users/<you>/AppData/Local/Temp/<short>` to the dev command, as in
`no-thanks/README.md`.

- `public/rules.js` holds the board rules as pure functions over a plain `board`: what may be auctioned, where a
  piece may go, row lengths, scoring and the end of the game. The server and the browser import the same file.
- `src/engine.js` holds the room, the turn stages (choose, bid, decide, place) and money. Randomness comes in as
  `rng`. `view()` is the only way state leaves the server, and it strips what a seat may not see.
- `src/bots.js` is the bot brain. It returns an ordinary action for `engine.act`, so bots play by the same moves as
  people.
- `src/worker.js` is the shared room plumbing (seats, hashed tokens, reconnect, nudge, cleanup alarm, congratulate
  relay). The same alarm clocks the bots, with pauses long enough for every screen to finish the crane.
- `public/app.js` keeps two states: `S`, the server's latest word, and `D`, what is drawn. Events play one at a time
  from `D` toward `S`: the piece lifts off the yard, bids pop up beside each tycoon, a cheque flies from payer to
  payee, and the tower crane carries the piece to its lot. The site is always laid out from `D`, so a reload or a
  missed event redraws it exactly. A hidden or unpainted tab skips the animations, so the queue never stalls.
- `prototypes/` holds the five style prototypes. `3d-site.html` (Golden-hour Construction Site) was picked.

## Table features

- Create a room, share the 4-letter code or the link, join, and the host starts. The host can add bots to empty seats
  and remove players between games. Rematch at the end moves the start one seat left.
- If a player drops out mid-game the host can let a bot cover the seat. The seat goes back to the player the moment
  they reconnect.
- Nudge a stalled player: their screen shakes, a bell rings and a note appears bottom-right.

## Hidden information

The rulebook says players "are never required to reveal the amount of money they have" and that a cash box "may never
be inspected by other players". So each seat is sent only its own cash and cash box. Other seats show `$?` and
`sealed`. Bids, payments and the act of stashing happen in the open, as they do at a table. The face-down rooftop
stack never leaves the server: a rooftop's number is sent when it is turned up for its auction. Everything is shown at
the end, because the scores and the tie-break need it.

## Rules decisions

The rulebook is `16V9429D7Tm36j639X342d8j8z380o8P.pdf` (20 pages). Where it is silent or a component is not printed:

- **Player count: 2 to 5.** The rulebook never states it. It gives each player $12M from 60 $1M checks, which is
  exactly five players, so the table seats up to five. Two is the practical minimum for an auction.
- **Floor cubes: six colours, numbered 1 to 6.** The rulebook says "36 floor cubes with numbers in 6 different
  colors" and its setup picture shows 1 to 6 in every colour.
- **Rooftops: 1 to 6, twice.** The 12 rooftop values are not printed. The end-of-game example shows nine of them: 1, 1, 2, 3, 4,
  5, 5, 6, 6, which fits two of each. This is an inference, kept in one constant (`ROOFTOPS` in `public/rules.js`).
- **The board has 10 lots per row**: 4 on the site and 6 in the meadow, counted off the board picture. The five
  white-dirt lots are row 1 lots 1 and 7, row 2 lots 3 and 5, and row 3 lot 2.
- **Where a permit stands.** The rulebook's examples put the permit on the first lot past the row's new end, and all
  permits in a row share that lot. So a row can be at most 9 lots long, because the permit needs the tenth to stand on.
- **A row keeps at least 1 lot.** The rulebook only forbids shortening below the lots already developed. Read
  literally, an empty row could be cut to zero and count as complete. That is not allowed here (`MIN_REQ`).
- **Lengthen or shorten is the placer's choice**, limited only by the two rules above and by the lots already built.
- **Cancel cube.** It removes one permit and the row's length follows the permits that remain (4 if none). It cannot
  remove a permit if that would leave the row shorter than the lots already developed. With no permit it can legally
  remove, it leaves the game.
- **Buildings without a rooftop score.** The scoring page says "all buildings in incomplete rows score negative
  points", and an unroofed stack can only be in an incomplete row, so it counts against the owner of its top cube.
  The certificate paragraph on page 11 words it as cubes "directly underneath a Rooftop", which reads the other way.
  The scoring page wins here.
- **A piece that cannot be placed leaves the game.** The rulebook says the winner places or discards "if able to".
  A floor cube or rooftop with no legal spot is removed. Permits, the Mayor and the Cancel cube may also be thrown
  away by choice, as the rulebook allows.
- **Bids start at $1M**, in whole millions, and never above the bidder's cash. The cash box cannot be bid.
- **Keeping the piece** costs the auctioneer the high bid, so it is only offered when they can pay it.
- **Illegal earnings**: one $1M check per turn, before choosing the piece to auction.
- **The game ends** the moment two rows are complete, or when no building can be finished any more: the last rooftop
  is placed, or no cube is left and every building is roofed.
- **Ties** go to the tied player with the most checks, cash box included. A tie that survives that is shared.
- **Who starts** is random, as in the rulebook. Each rematch moves the start one seat left.
- **Several rounds.** The optional "The Estates in several rounds" mode, which carries money across rounds, is left
  out. A rematch is a fresh game.
- **Joining** is open in the lobby and between games.
