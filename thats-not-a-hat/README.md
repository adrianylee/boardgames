# That's Not a Hat

Online table for the gift-passing memory and bluffing game, 2 to 8 players, one Cloudflare Worker with a Durable Object per room. Plain JS, no build step.

- `src/engine.js` holds the rules (`createRoom / join / act / view / waitingOn`), pure and unit-tested.
- `src/worker.js` is the shared room plumbing (seats, sockets, chat, nudge, cleanup), copied from `spot-it`.
- `public/` is the client. `gifts.js` holds the 60 original gift doodles, `app.js` the table and its animations.

```
npm install
npm run dev        # wrangler dev on port 8921
npm run check      # syntax check
npm test           # rules: node --test test/*.test.js
npm run e2e        # 4 WebSocket clients against a running `npm run dev`, with hidden-information checks
```

## Hidden information

The server never sends the face of a face-down card to anyone, its holder included. A face-down card in a view is `{ up: false, dir }` with no id, so a client cannot follow a card from seat to seat. Animations are driven by move events (`draw`, `give`, `accept`, `refuse`) that name seats and slots. A `give` event carries the face only if the card was face up when it left.

## Rules decisions

Where the rulebook is silent or assumes a physical table:

1. **Naming a gift** is a pick from the list of all 60 gift names, so the server can judge a refusal. The claim shows as a speech bubble while the offer is pending.
2. **Starting player** is random. In a multi-round game the player who ended the previous round (took the last penalty) draws first in the next.
3. **The opening shop gift** is face up for everyone for at least 2 seconds before it can be flipped and given. After a penalty, the drawer places the replacement face up above all existing gifts and passes the oldest first. Its arrow is revealed when it is drawn, not while it sits on the shop pile.
4. **The giver may misname any gift**, including one everybody just saw. The true name is offered as the one-tap default for face-up gifts.
5. **Arrows**: 30 cards pass to the holder's right (black → arrow, counter-clockwise) and 30 to their left (white ← arrow, clockwise), assigned at random each round. The seat that will receive a gift is highlighted.
6. **"Too simple?" variant** (host option *One direction*): every arrow points the same way, chosen at random each round. All 60 cards stay in play rather than half the deck.
7. **Two players**: each holds a column of 2 gifts, new gifts go on top and the bottom one is passed. This applies automatically at 2 players. The rulebook also offers it as a harder mode for more players, so it is a host option (*Two gifts each*) for 3 to 8.
8. **Game end**: when a player has 3 penalty points, lowest score wins, ties share the win. If the shop runs out when a new gift must be drawn, the round ends and is scored as it stands.
9. **Rounds mode** (host option): as many rounds as players, penalty points add up, lowest total wins.
10. **When a round ends** every gift is turned face up, since nothing is secret any more.
11. **Refusing** does not ask the refuser to name the gift, as in the rulebook.
12. **Joining** is only possible in the lobby. The host can remove players in the lobby and can send the table back to the lobby at any time. If the host disconnects, the next connected player becomes host.
13. **Nudge** rings whoever must act: the drawer, the giver, the player deciding on an offer, or the host between rounds.
