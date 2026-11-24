# The Great Dalmuti

Online The Great Dalmuti for 4 to 8 players: a card-shedding game where finishing order decides your seat, your
class and the tax you pay next hand. One Cloudflare Worker with a Durable Object per room, plain JS, no build step.
Live at https://great-dalmuti.beancryptomogul.workers.dev

```
npm install
npm run dev      # wrangler dev on :8943 (run from a Windows path, not the WSL UNC path)
npm test         # rules, node --test
npm run e2e      # bots play 5, 8 and 4 player games over real sockets (needs `npm run dev` running)
```

`JOIN=ABCD BOTS=4 npm run e2e` seats bots at a table you opened in the browser and plays until it ends.

## Rules implemented

Faithful to the rulebook, from the 80-card deck (rank r has r copies, plus two Jesters) through seating by class,
the deal by the Greater Peon, taxes (2 cards for the Greater pair, 1 for the Lesser pair, the Peon always giving
their best, Jesters counting as worst), revolution and greater revolution, topping a set with the same number of
better cards, round end when everyone passes, the lead moving to the last player to play (or, if that player went
out, clockwise to the next player with cards), going out and next-hand classes, and joining mid-game as a Merchant
(the Greater Dalmuti picks the gap when there is a choice).

Host-selectable room settings: stripped decks for 4 and 5 players (57 and 68 cards), first-deal revolution,
scoring (1 point per player beaten, a chosen number of hands) and the Merchant exchange (6 or more players).

Interpretations, where the rules are silent:

- Two Jesters played together with no other card are a pair of rank 13 (the worst pair). One Jester alone is a single 13.
- The Merchant exchange: the highest Merchant picks one of their cards and another Merchant; that Merchant hands over
  one card chosen at random, so the swap is blind. It exists only with 6 or more players (two Merchants).
- Seating draw for hand one: everyone draws, ties redraw among themselves, Jesters are worst.
- A player dealt both Jesters on a first-deal revolution is only asked if they are the Greater Peon.
- With scoring off the game runs until the host ends it between hands; the Greater Dalmuti then wears the crown.
- Newcomers who arrive in the lobby just sit; newcomers during a game wait for the next deal. Tables hold 8.

## Layout

- `src/engine.js` holds every rule as pure functions on plain JSON state. Randomness is a seeded generator kept in the state.
- `src/worker.js` is the room plumbing (seats, hashed tokens, nudge, cleanup alarm) plus the congratulate message,
  which is relayed and never stored. A seat the table waits on whose player is offline is played by `autoMove`
  (a pass, the worst cards for taxes, no revolution, the deal) after a short grace period, one step per alarm, and
  the player gets the seat back by reconnecting.
- `public/art.js` draws the twelve court characters, the Jester, the class hats and seats as inline SVG.
- `public/app.js` draws the latest state and animates the difference from the last one: cards fly from a seat to the
  table, passes pop a bubble, the Greater Peon sweeps the table clear, seats slide to their new class, taxes slide
  between each pair.
