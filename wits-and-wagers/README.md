# Wits & Wagers

An online estimation and betting game for 2–20 players. Create a room and share the four-letter code or invite link. Pick a unique chip color in the lobby, add a slogan, and chat with the table. The host can set the number of rounds and the guessing and betting timers.

Each round, the picker chooses between two full prompts from different categories. Everyone submits a number. Bet on the closest guess without going over. Place both $100 chips to lock early. A slider adds cash in $100 steps. Extra cash follows its numbered chip when it moves. All wagers are visible. Betting closes at the timer or as soon as everyone locks. After the reveal, everyone still connected and playing that round clicks Ready. Disconnected players are skipped in picker rotation.

The two base chips return after every round. Winning bets earn the card odds on the $100 base chip plus any extra cash attached to it, and retain the extra stake. Losing bets forfeit their extra cash. Each author of the winning guess receives $300. The center pays 2:1, outer odds increase up to 10:1, and All guesses too high pays one more than the outer edge. Highest cash balance wins and tied balances share the win.

Late arrivals can bet this round if they submit a guess before the timer expires. Arrivals during betting or reveal start with the next round. The correct answer and its source appear after betting closes. See [the question bank documentation](docs/question-bank.md) for how the deck is sourced and refreshed.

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

GitHub Actions runs these checks before deploying main with the repository's `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets. The production check verifies a live room, its WebSockets, a complete round, a reconnect, and the payout. With a configured local Wrangler account, `npm run deploy` can also deploy a built checkout.

The bank illustration is from the user's Machi Koro 2 project. This is an unofficial adaptation of Wits & Wagers.
