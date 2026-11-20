# No Thanks!

Online No Thanks! for 3 to 7 players. Turn over a card and either take it, with every chip on it, or pay a chip and
pass it to your left. Runs of consecutive cards count only their lowest number, and each chip held takes off a point.
Lowest total wins. One Cloudflare Worker with a Durable Object per room, plain JS, no build step.

```
npm install
npm run dev      # wrangler dev on :8931 (run from a Windows path, not the WSL UNC path)
npm test         # rules, run scoring and auto No thanks, node --test
npm run e2e      # bots play 3, 5 and 7 player games over real sockets, then a rematch
```

`JOIN=ABCD BOTS=2 npm run e2e` seats bots at a table you opened in the browser and plays until it ends. One bot nudges
a player who stalls, and they congratulate the winner.

- `src/engine.js` holds the rules as pure functions. Randomness comes in as `rng`.
- `src/worker.js` is the shared room plumbing (seats, hashed tokens, nudge, cleanup alarm) plus the congratulate
  message, which is relayed and never stored, so a reload never replays it.
- `public/app.js` keeps two states: `S`, the server's latest word, and `D`, what is drawn. Events play one at a time
  from `D` toward `S`: a chip flies to the card on each No thanks, the card and its chips fly to whoever takes it,
  and the next card flips. A hidden tab skips the animations so the queue never stalls.
- `prototypes/index.html` holds the five theme prototypes. Riso Zine was picked.

## Auto No thanks

A player can leave a standing order on the current card: keep paying while the card reaches them with at most N chips
on it. The four choices are the chip counts the card will carry on its next four visits if everyone else keeps
passing, so picking the third pays up to three chips. The server plays the order the moment the card arrives,
including straight away when it is already that player's turn. The order ends when the card is taken, when it arrives
over the limit, or when the player has no chips left, and the choice goes back to the player. Nobody else can see it.

## Rules decisions

- **Who starts.** The rulebook has the oldest player start. Online the first game picks at random and each rematch
  moves one seat left.
- **Hidden chips.** The rulebook suggests keeping chips hidden, so other players' counts show as "?". The host can
  show them. All counts and the nine removed cards are revealed at the end.
- **Ties** share the win. The rulebook does not break them.
- **Joining** is open in the lobby and between games. The host can remove a player there.
