# Wits & Wagers

An online estimation and betting game for 2–20 players. Create a room and share the four-letter code or invite link. Pick a unique chip color in the lobby, add a slogan, and chat with the table. The host can set the number of rounds and the guessing and betting timers.

Each round, the picker chooses between two full prompts from different categories. Everyone submits a number. Bet on the closest guess without going over. Place both $100 chips to lock early. A slider adds cash in $100 steps. Extra cash follows its numbered chip when it moves. All wagers are visible. Betting closes at the timer or as soon as everyone locks. After the reveal, everyone still connected and playing that round clicks Ready. Disconnected players are skipped in picker rotation.

The two base chips return after every round. Winning bets earn the card odds on the $100 base chip plus any extra cash attached to it, and retain the extra stake. Losing bets forfeit their extra cash. Each author of the winning guess receives $300. The center pays 2:1, outer odds increase up to 10:1, and All guesses too high pays one more than the outer edge. Highest cash balance wins and tied balances share the win.

Late arrivals can bet this round if they submit a guess before the timer expires. Arrivals during betting or reveal start with the next round. The correct answer and its source appear after betting closes. See [the question bank documentation](docs/question-bank.md) for how the deck is sourced and refreshed.

## PVP

PVP is a host setting in the lobby. It replaces the betting sliders with an arena that fills the screen, and it changes nothing else. With PVP off, betting works as described above.

Each player who guessed gets two workers in their colour, numbered 1 and 2. A worker is one of that player's $100 base chips, and the cash it carries is the extra wager.

| Worker | Move | Punch | Freeze shot (holding the blue gun) |
| --- | --- | --- | --- |
| 1 | W A S D | Space | Space, the way the worker faces |
| 2 | Right click | Left click (a tap moves it on touch) | Left click, toward the cursor |

The controls are also shown in the strip along the top of the arena, which swaps in the shot key while a worker holds the gun, and in a Controls card during the countdown.

- **Countdown.** Each PVP betting round opens with a 5 second loading stage. A "Load your chips" banner says this is the time to drag the sliders, and the last three seconds count down 3, 2, 1, GO. Workers are frozen in their bays: movement and attack inputs are ignored and power-ups do nothing, but the sliders work. The betting clock then starts, so a round with the default timer lasts 35 seconds. The stage is the arena's `liveAt` timestamp, set by the Worker and stored with the arena, so a restart cannot skip or repeat it.
- **Start row.** Workers start in the bottom row. Every round each player draws a new random bay, never one another player holds, and both workers start side by side in it. Drag a worker's slider with the left mouse button to move cash from the bank onto it. A slider is shown only while its worker stands in the row and fades away when it leaves. A load can only be raised, and the Worker rejects loads from a worker outside the row.
- **Mats.** The answer mats form one strip across the top. An unboosted walk straight up from the start row takes 10 seconds. Each round scatters `round(1.5 to 3 × bettors)` power-ups over the floor, drawn by the weights in the `POWERUPS` table in `src/game/arena.mjs`. Walk over one to take it.
- **Power-ups.** The yellow bolt is a 3 second sprint at triple speed. The red fist gives 3 stun charges, shown as blue crackling fists with a counter: each punch that connects spends one and fully stuns, dropping a chip, whatever the two-hit rule says. A whiff keeps the charge; a hit on an immune worker spends it. On a mat a charged punch knocks back twice as far. The blue gun turns the next attack into a freeze shot, a straight projectile simulated by the Worker that stops at the first rival it touches. A frozen worker cannot move or act for 3 seconds and counts as stunned: every hit drops a chip and grants no immunity.
- **Punches.** A punch reaches the nearest rival within a short radius and has a 1 second cooldown. Off the mats, a hit stuns for a moment. Two hits within 1 second stun the worker fully, knock one random chip out of its stack and give it 0.5 seconds of immunity. On a mat a worker cannot be stunned or frozen, but each punch or shot shoves it away from the attacker.
- **Chips on the floor.** Any worker picks up chips by walking over them. Every stack, carried or on the floor, is always held in its largest chips.
- **The bell.** When the timer ends, a worker on a mat is a bet there for $100 plus its chips. Any other worker spills what it carries where it stands. Spilled chips stay on the floor in later rounds until someone takes them. The workers then march home in a convoy that cannot be hit.

The betting timer defaults to 30 seconds when PVP is on, counted from the end of the 5 second loading stage. The Worker owns the arena: it steps `src/game/arena.mjs` 20 times a second during PVP betting only, and the browser draws other workers between its frames and predicts the player's own.

## Run and test

Use Node.js 24 or newer.

```sh
npm ci
npm run build
npm run preview
```

Open the address Wrangler prints. Use separate browser profiles or independent Playwright contexts for different players. The Cloudflare Worker owns room state and payout calculations.

```sh
npm run verify
npx playwright install chromium
npm run test:e2e
```

The e2e suite starts two `wrangler dev` servers on `WITS_TEST_PORT` (default 8790) and the port after it. The second sets `ARENA_TEST_POWERUPS`, a test-only variable that lays power-ups out above each worker so the power-up test is deterministic; production never sets it. Set `WITS_SHOTS` to a folder to save the PVP screenshots.

GitHub Actions runs these checks before deploying main with the repository's `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets. The production check verifies a live room, its WebSockets, a complete round, a reconnect, and the payout. With a configured local Wrangler account, `npm run deploy` can also deploy a built checkout.

The bank illustration is from the user's Machi Koro 2 project. This is an unofficial adaptation of Wits & Wagers.
