# Egyptian Rat Screw

Online Egyptian Rat Screw for 2–12 players. It runs as a Cloudflare Worker (`egyptianratscrew`) with one SQLite Durable Object per room.

- `src/engine.js`: the rules (slap patterns, face-card challenges, burns, slap-back-in chances). Pure functions.
- `src/worker.js`: room plumbing (create/join/resume, WebSocket, nudges, cursor relay, draw votes). The Durable Object alarm runs the 3 s slap window, the 7 s reveal, the 1.2 s challenge grace, the 10 s draw vote and the 11 s disconnect grace.
- `public/`: the vanilla JS client. You sit at the bottom of the circle and the table rotates to match.

## Rules as built
- Click your own deck to flip. There are at least 0.6 s between flips.
- Slap by clicking the centre pile. The first correct slap opens a 3 s window. Later slaps are ranked by reaction time (+x.xxx s). Then for 7 s nobody can flip while everyone sees the slapped stack and a banner naming the slap. After that the fastest slapper takes the pile under their deck, in order.
- A wrong slap burns 1–3 cards (host setting) to the bottom of the pile.
- When you run out of cards you are out but can slap back in. Your cursor must be resting in your seat box when the card lands. Each wrong slap-in costs a chance (1–5, default 2). Being correct but too slow costs nothing.
- A correct slap takes the pile even during a face-card challenge, or during the 1.2 s after a challenge is won. A won challenge gets the same 7 s reveal, with a banner naming whose face card won it.
- Anyone can press End round to call a draw vote. It passes as soon as a simple majority of connected players say yes, and everyone returns to the lobby. It fails after 10 s.
- Patterns: Doubles and Sandwich are on by default. The optional ones are Top & bottom, Tens (A = 1), Jokers (an instant slap), Four in a row (no wrap), Flush (5 of one suit), Marriage, Divorce, Gay divorce, 69, 69 sandwich and Affair.
- Table options: Two decks, No hover (entering the red zone counts as a slap), and Far Away (cards are half size and decks sit at the table edges).

Deploy (from Windows): `cmd /c "pushd \\wsl.localhost\ubuntu\home\adria\boardgames\board-games\egyptian-rat-screw && npx --yes wrangler deploy"`

## Disconnects
A player who disconnects mid-round has 11 s to rejoin, with a countdown on their seat. After that their cards are dealt one at a time to the players still holding cards, clockwise, starting with whoever holds the fewest. Players who are out waiting to slap in get none. The player who left becomes out and can slap back in if they return.
