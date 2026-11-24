# Dutch Blitz

Online Dutch Blitz for 2 to 8 players, all playing at once. Each player races their own 40-card deck (Blitz, Post and
Wood piles) onto shared Dutch piles in the middle; the first to empty their Blitz pile calls Blitz and the round is
scored. One Cloudflare Worker with a Durable Object per room, plain JS, no build step. Live at
https://dutch-blitz.beancryptomogul.workers.dev.

```
npm install
npm run dev      # wrangler dev on :8942 (run from a Windows path, not the WSL UNC path)
npm test         # rules: decks for one and two sets, legal plays, races, round end, scoring
npm run e2e      # bots race through a whole game over real sockets, then the scores are checked
```

`SEATS=8 TARGET=75 npm run e2e` plays an eight-seat game. `JOIN=ABCD BOTS=3 npm run e2e` seats bots at a table you
opened in the browser. `test/browser-driver.js` plays one browser seat through the real UI (clicks and turns).

- `public/rules.js` holds the card rules (legal Dutch and Post plays, applying a move). The worker's engine and the
  browser both import it, so the browser can apply your play the instant you make it.
- `src/engine.js` is the pure game: deal, Ready and countdown, plays, the gridlock shift, scoring and game end. Time
  comes in as `now` and randomness as `rng`.
- `src/worker.js` is the room plumbing (seats, hashed tokens, nudge, congratulations, cleanup alarm) plus a timer that
  turns the countdown into play.
- `public/app.js` keeps `S`, the server's latest state, and `pending`, your plays not yet confirmed. The table you see
  is `S` with `pending` applied. A play the server refuses drops out of `pending` and the card shakes back home.
- `public/art.js` draws the cards: rubber-hose farm boy (red and blue cards) and farm girl (yellow and green), one
  stamped motif per deck, all as SVG symbols reused with `<use>`.

## Real time

There are no turns. The Durable Object handles one message at a time in arrival order, so when two players send a
card to the same Dutch pile the first to arrive is played and the second is refused ("Too slow! Someone got there
first.") with that player's piles untouched. Every play names the card it expects on top of its source pile, so a stale
click can never move the wrong card.

A round starts when every connected player has pressed Ready (the host can start early). A 3-second countdown runs on
the server's clock; plays sent before GO are refused. A player who drops out mid-round keeps their cards frozen in place
and the round still ends when anyone calls Blitz. They rejoin with the same seat from the same browser.

## Two sets for 5 to 8 players

The base game has four decks (Pump, Carriage, Pail, Plow) for 2 to 4 players. From five players a second set of four
decks joins: Windmill, Lantern, Churn and Barn. Set II cards have teal striped backs, a double frame and a II stamp,
so they never look like the first set. Each deck still has its own motif, so every card on a Dutch pile scores for its
owner exactly as in the base game. The rulebook has no large-game rules and none are needed: more players means more
1s, so more Dutch piles open, and scoring does not change. (The publisher sells expansion packs for the same purpose.)

## Rules decisions

- **Post piles.** Three, or five with two players, as the rulebook says. An emptied Post pile refills from the Blitz
  pile at once; if that uses the last Blitz card it counts as Blitz.
- **Wood pile.** Turning three puts the third card counted on top. When the hand runs out the Wood pile turns back over
  unshuffled. "Top card to bottom" (the rulebook's gridlock rule) is offered only once your hand is empty, so it cannot
  be used to dig through the hand.
- **Mistakes.** The server refuses illegal plays, so the rulebook's "Dutch!" call for mistakes is not needed.
- **Completed piles.** A Dutch pile that reaches 10 stays in its slot marked Done, so piles never move while people race.
- **Game end.** The target is 75 as in the rulebook; the host can pick 50, 100 or 150 in the lobby. The first round that
  takes anyone to the target ends the game. The highest total wins and ties share the win.
- **Joining.** Open in the lobby and between rounds (a newcomer starts on 0 with the next free deck). The host can
  remove a player between rounds.
- **Nudge.** Between rounds anyone can nudge a player who has not pressed Ready. During a round a player who has made no
  move for 20 seconds can be nudged.
