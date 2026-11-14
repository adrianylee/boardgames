# Deploy on your Cloudflare account

This is a separate Worker from Beananza. Give it its own Worker name; your existing game does not need changes.

## 1. Install the prerequisites

1. Install **Node.js 24 LTS** from https://nodejs.org/ (Node 22.12+ also works).
2. Extract this ZIP. Open the extracted `decrypto-cloudflare` folder.
3. In Windows File Explorer, click the address bar, type `powershell`, and press Enter. The terminal should be inside the folder containing `package.json` and `wrangler.jsonc`.

If PowerShell blocks `npm.ps1`, use Command Prompt (`cmd` in the address bar) or type `npm.cmd` instead of `npm`. There is no need to weaken your system execution policy.

## 2. Install and verify

```sh
npm ci
npm run check
npm test
```

To play locally first:

```sh
npm run dev
```

Open the address Wrangler prints. Stop the local server with Ctrl+C when finished.

## 3. Choose your Worker name

Open `wrangler.jsonc` in a text editor. Change this only if you want a different subdomain:

```json
"name": "decrypto"
```

Use a unique lowercase name with hyphens. **Do not use the name of your Beananza Worker** unless you intend to replace it. Keep the `ROOMS` binding, `Room` class, and migration as supplied. The `new_sqlite_classes` migration is what makes this compatible with the Workers Free plan.

## 4. Log in and deploy

```sh
npx wrangler login
npm run deploy
```

Wrangler opens Cloudflare sign-in in your browser. Approve access to the Cloudflare account where you want the game. If you have several accounts, select the intended one. No API token belongs in this project or in a chat message.

Wrangler creates the Worker, uploads the static files, and applies the Durable Object migration. On success it prints a URL such as:

```text
https://decrypto.YOUR-SUBDOMAIN.workers.dev
```

Use **the actual URL printed by your deployment**. Share it with your friends, then give them the four-letter room code and password if you set one.

If prompted to register a `workers.dev` subdomain, finish that step in the Cloudflare dashboard and retry the deploy.

## 5. Optional custom domain

In Cloudflare, open **Workers & Pages → your Worker → Settings → Domains & Routes → Add → Custom Domain**. Add a hostname on a domain you control, for example `decrypto.example.com`. Use that same hostname for every player; saved browser seats and cookies belong to the hostname where they were created.

## 6. Smoke test before inviting a full group

Use at least four independent browser profiles/windows or devices:

1. Create a password-protected table. Verify a wrong password is rejected.
2. Join three more players. Move one between teams, take the first seat, rename teams, and shuffle. Verify readiness resets.
3. Ready everyone and start. Confirm each team sees only its own words.
4. Cast replacement votes and skip votes. Confirm a tied vote keeps the original words.
5. Have one encryptor finish, click the hourglass, and allow the other to time out with a partial clue.
6. Decode both teams' codes. Confirm round one does not offer interceptions. Confirm the encryptor cannot read guesser chat.
7. Advance to round two, agree on interception guesses, and verify scores and consolidated clue banks.
8. Add/edit/delete a note. Draw a laser stroke; check it appears on a teammate's screen and disappears after five seconds.
9. Reload a client, then use Home → Ongoing games → Rejoin. The player should regain their exact seat, role, and private state.
10. Close all game clients. Wait more than 60 seconds after the server detects the final disconnect. Rejoining should report that the table closed.
11. Run another game with Laser Drive enabled: declare category matches, contest, second with another person, finish the vote, and have everyone confirm review.
12. Reach a finale by intentionally missing two own codes; try a rejected word, an accepted “close enough” set, and a successful counterguess.

For the three-player mode, set **two White players and one Black interceptor** in the lobby. The special finale behavior is documented in RULES-AND-DECISIONS.md.

## Updating later

This release explicitly sets the Worker name to `decrypto`. If your previous deployment was `eucalyptus-private-table` or `decrypto-private-table`, deploying creates/updates `decrypto` separately; it does not rename or remove the old Worker. Use the newly printed URL and new rooms. Keep the supplied migration for the new Worker.

Replace source files with this package, then run:

```sh
npm ci
npm run check
npm test
npm run deploy
```

Deploy between games. Changes to the state schema can make active rooms incompatible; empty rooms self-delete, so there is no need to migrate saved game archives.

## Request and storage budget

The application uses one hibernating WebSocket per player. It does **not** poll for game state. The browser timer is local; it does not request a countdown update each second.

- Game actions and submitted chat messages are WebSocket messages.
- Clue drafts are debounced by 500 ms.
- The pen sends one packet per completed stroke, up to 120 points. The Worker accepts quick consecutive strokes with a per-player cap of 120 per 10 seconds. Strokes stay within the team and use no storage writes.
- A tiny heartbeat is sent every 25 seconds and handled by Cloudflare's WebSocket auto-response facility.
- A room alarm runs at most every 30 seconds for connection/cleanup checks, plus the exact hourglass deadline.
- Important state is persisted after each accepted non-laser action. This also consumes storage writes, which have a separate allowance.

Cloudflare currently documents Workers Free and SQLite Durable Object free allowances, including 100,000 Durable Object requests/day, 100,000 SQLite rows written/day, and 5 million rows read/day. Incoming WebSocket messages have a **20:1 compute-request billing ratio**; outgoing messages are not charged as requests. The front Worker has its own account-wide request allowance. These are shared allowances across your account's applications, not a separate pool per game.

Illustrative workload, **not a measured benchmark**: a 90-minute, 12-player game with 2,000 gameplay/chat/stroke messages adds 2,592 heartbeats. At the documented 20:1 ratio that is about 230 compute-request equivalents, plus roughly 180 lifecycle alarms and connection/API requests. Storage writes depend on actual non-laser actions and serialized state size. Usage may differ, so monitor both Worker and Durable Object metrics after your first games. This architecture avoids spending a request for every player's copy of every update, but it cannot promise unlimited play under every free-tier dimension.

Sources checked November 10, 2026:
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://developers.cloudflare.com/durable-objects/platform/limits/
- https://developers.cloudflare.com/workers/platform/pricing/

## Troubleshooting

- **Do not use Pages drag-and-drop.** It hosts only static files and will not create the multiplayer backend.
- **Blank page or old interface:** hard-refresh after deploying; verify you deployed the complete project.
- **Missing Durable Object binding:** deploy from the directory containing the supplied `wrangler.jsonc`.
- **Game ended after everyone left:** expected. Rooms are removed 60 seconds after no active connections remain. Silent network failures take additional time to detect (up to roughly 95 seconds), then the 60-second empty-room window begins.
- **Rejoin fails in another browser:** saved-seat tokens are browser-local. Use the original browser profile and hostname. Clearing site data loses the saved seat.
- **Another tab disconnected:** one connection per seat is intentional. Use separate profiles/devices for different players.
- **Waiting for unanimous confirmation:** when there are multiple eligible guessers, each must share the same code. A lone guesser can submit directly. Disconnected teammates must rejoin or be removed by a majority kick vote.
- **Free-limit errors:** check both Workers and Durable Objects metrics. Free-plan limits can stop requests until reset. Enable a paid plan only if you choose to do so.
- **Private means room-private:** the home page is reachable by URL. Set a room password for controlled entry. Your four-letter code alone is not a strong secret. The Cloudflare account owner controls the server and its stored state.
