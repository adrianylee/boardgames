# Halli Galli

Real-time online Halli Galli for 2 to 6 players. Flip fruit cards in turn and be first to ring the bell when the
top cards show exactly five of one fruit. One Cloudflare Worker with a Durable Object per room, plain JS, no build step.

```
npm install
npm run dev      # wrangler dev on :8922 (run from a Windows path, not the WSL UNC path)
npm test         # rules and bell logic, node --test
npm run e2e      # 4 WebSocket bots play a whole game against the dev server, two of them behind simulated latency
```

- `src/engine.js` holds the rules and the bell as pure functions. Every clock reading, round-trip time and random
  number is passed in, so the tests drive the bell race one millisecond at a time.
- `src/worker.js` is the shared room plumbing (seats, hashed tokens, chat, nudge, cleanup alarm) plus three things
  for this game: it measures each seat's round trip, stamps messages on arrival, and closes the bell window on a timer.
- `public/` is the client. `app.js` keeps two states: `S`, the server's latest word, and `D`, what is drawn. An
  animation queue plays the events between them in order.
- Live cursors: each seat's pointer is sent at up to 25 Hz as its three nearest table landmarks (bell, decks, piles)
  with offsets in card widths, because every viewer's table is turned to put their own seat at the bottom. The worker
  relays them to the other seats without storing them or counting them as moves, and caps each seat at 40 a second.
  Receivers rebuild the point in their own layout, ease toward it, and hide it on leave, after 4 s idle, or offline.

## How the bell stays fair

1. **Versions.** Every flip and every bell decision bumps the table version. A ring carries the version the player
   was looking at.
2. **Round trips.** Every 2 s the client asks for a probe, the server stamps and sends one, and the client echoes it.
   The server measures the gap, so the number is not the client's to report. A seat's round trip is the median of its
   last 5 probes, which ignores up to two spikes.
3. **Compensation.** A ring's adjusted time is its server arrival time minus `min(round trip, 150 ms)`. The whole
   round trip is forgiven, not half: the flip took one leg to reach the player and the ring took the other leg back.
   The cap bounds what a laggy or lying client can gain. Change `COMP_SHARE` to `0.5` in `engine.js` to forgive one leg only.
4. **Decision window.** The first ring opens a 150 ms window. Because no ring can be forgiven more than 150 ms, no
   ring arriving after the window could have ranked first. Everyone who rang inside it is listed with their gap to
   the winner ("Maya by 43 ms").
5. **Which table a ring is judged on.** A ring on the current version is judged on the current table. A ring on the
   version just covered by a flip is judged on that earlier table if its adjusted time is under 300 ms after the
   flip. Anything else is stale and costs nothing. The client only counts a flipped card as seen 80 ms after its face
   turns up (270 ms after the frame arrives), since nobody reacts faster than that.
6. **Locks.** No flips while a window is open, for 1.9 s while piles are swept, or for 1.4 s while a penalty is paid.
   Rings during a sweep or payout are ignored at no cost. Flips are at least 450 ms apart, which is longer than the
   300 ms grace, so at most one covered table is ever live.

## Rules decisions

Where the rulebook is silent or a physical table rule needs an online meaning:

- **Flipping your last card drops you out at once.** The rulebook says a player who has run out of cards must drop
  out and that fruit-pile cards do not count, so a player with an empty draw pile cannot ring, even on the card they
  just flipped. Their fruit pile stays and still counts toward five until someone wins it.
- **Penalty cards go only to players still in the game**, one each from the top of the ringer's draw pile to the
  bottom of theirs, clockwise from the ringer. A ringer with too few cards pays in that order until empty and is then out.
- **One hand hits the bell.** If nobody in the window was right, only the earliest ringer pays. If somebody was
  right, the earliest correct ring wins and nobody pays.
- **Ringing on an empty table is a mistake** like any other wrong ring.
- **Won cards are shuffled** before going under the winner's draw pile, as a gathered heap would be.
- **Dealing.** The first dealer is random and the deal rotates each game. The player to the dealer's left starts
  and gets the extra cards when 56 does not divide evenly.
- **Variants** are one host choice. Short & Sweet and Fruit Smoothie only apply to games that start with more than
  two players. Short & Sweet and Fruit Salad count draw piles only and share the win on a tie. In Fruit Smoothie the
  duel loser pays no cards, the game just ends. Fruit Salad ends when every player still in the game and online has voted to stop.
- **No auto-flip timer**, since the rules have none. Other players can nudge the flipper, and the host can flip
  for a player who is offline so a dropped connection cannot stall the table.
- **Joining** is open in the lobby only. The host can remove a player there.
