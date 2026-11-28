# The Crew: Mission Deep Sea

A private online table for the cooperative trick-taking game *The Crew: Mission Deep Sea*, for 3 to 5 divers. Fan-made and not affiliated with KOSMOS or the game's author. Buy the real game.

Deploys as its own Cloudflare Worker (`the-crew-deep-sea`). The rules live in `src/engine.js`, the 96 task cards in `src/tasks.js` and the 32 missions plus endless mode in `src/missions.js`.

```bash
npm install
npm run dev      # wrangler dev on http://127.0.0.1:8963
npm test         # rules and engine tests, no server needed
npm run smoke    # end-to-end over real sockets, needs `npm run dev` running
npm run deploy
```

## Saved lobbies

A normal table is dropped 30 minutes after everyone leaves. A host can instead save the table as a named, PIN-protected lobby. At most three saved lobbies exist at once across the whole game (a `Registry` Durable Object enforces this). A saved lobby keeps its divers, its mission progress and its attempt counts, and even a half-played mission, until the host deletes it. A returning diver picks the lobby on the landing page, enters the PIN and claims a seat, on any device. Five wrong PINs lock claiming for a minute.

## Attempts

Each finished attempt, won or lost, counts once toward the mission and toward the lobby total. The logbook figure for a cleared mission is its attempts plus one if the distress signal was used. Reshuffling before the first trick and automatic redeals for impossible submarine alignments cost nothing. Skipping a mission logs 10, as the logbook says.

## Rules decisions

The rulebook and logbook leave a few things open. This is how the table resolves them.

- **Values on tasks** ("a 6", "any 1s") mean colour cards only, as the rulebook says multicolour card art never means submarines. Submarines are always named on the card.
- **"Win more yellow than blue cards"** counts cards won. The rulebook text says "in your hand", which cannot be right at the end of a mission.
- **"Exactly N tricks in a row"** means exactly N tricks won in total and all consecutive, as the logbook's final mission card words it. "N tricks in a row" is at least N consecutive.
- **Three-player deal** gives the extra card to a random diver. That diver keeps one card unplayed after trick 13.
- **Submarine redeals** are checked against every task on the table the moment cards are dealt, not only the task someone takes.
- **Early success and failure** are called by the table as soon as the outcome is certain, so a lost attempt ends at once and a mission ends the moment the last task becomes unfailable.
- **Mission 10 and 13** passing: if the captain hands the tasks on, every communication must happen before the first trick.
- **Real-time missions** (14, 15, 16, 26) can be played timed or relaxed. Relaxed uses the logbook fallback: currents, rapture of the deep, no communication, or difficulty 12 for mission 26.
- **Unfamiliar terrain** draws a colour card at the start of every attempt (1 to 3 normal, 4 to 6 currents, 7 to 9 rapture of the deep).
- **Distress signal** direction is chosen by the host and labelled with neighbour names. Once sent, the buoy stays active for the mission and each new attempt offers the pass again.
- **Impossible task combinations** can be replaced before assignment with "Replace task". The server also replaces a task automatically when the captain would be stuck holding only captain-banned tasks.
- **Endless mode** starts at mission 33 with difficulty 18 and rises by one each win. Attempts are still recorded.
