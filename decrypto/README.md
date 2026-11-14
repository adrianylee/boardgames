# Decrypto · Private Table

A self-hosted, private-room adaptation for 3–12 players, built for **Cloudflare Workers + SQLite Durable Objects + static assets**. There is no paid database, external authentication service, framework build, or polling loop.

**Start here:** follow [DEPLOYMENT.md](DEPLOYMENT.md). Do not upload only `public/` to Cloudflare Pages: multiplayer needs the Worker and Durable Object together.

## Included

- Simple Create / Join home page: player name, optional room password, four-letter codes.
- Fixed 12-player limit, three-player rules (enabled only at exactly three lobby players), Laser Drive, team shuffle, team movement, and first-seat selection.
- Unique player-color dots, everyone-ready gate, and clockwise rotation without repeating an encryptor until their teammates have each had a turn.
- Server-private red-window word stands; 1,356 single-word entries from your supplied word bank. Opponent words, decks, and undisclosed codes are omitted from client payloads.
- One pregame replacement ballot per team. Each teammate chooses one slot or skip. Strict majority of the full team replaces that slot with a new, unused word.
- Separate 24-card code decks, drawn **without replacement** for each game.
- 50-character clues, exact text preservation, finished-clue table notification, and an animated 35-second hourglass with synchronized ticking and local mute.
- Draft clues saved after a 500 ms typing pause. Expiration submits the last draft received by the server, including blanks.
- Direct submission for a lone guesser, with visible ballots and unanimous confirmation when multiple teammates guess.
- Public table chat and team-private guesser chat. The current encryptor cannot receive or send guesser chat; the channel is cleared each round.
- Independently flippable black/white sheets, immutable prior round entries, consolidated clue banks, one shared comment per clue with contributor dots, and five-second team-private pen strokes.
- Normal scoring, no first-round interceptions, simultaneous-outcome resolution, eight-round maximum, and your simultaneous final-chance house rule with “correct / close enough” decisions by the next encryptor.
- Laser Drive categories, claims, seconded contests, strict-majority votes, category penalties, red tokens, and end-of-round keyword attacks.
- Kicked players may rejoin with fresh seats; short-handed games pause automatically until team minimums are restored.
- Saved browser seats, invite URLs, late joining, host transfer, kick and draw votes based on connected players, and empty-room deletion after 60 seconds.
- Custom team names, Full Rules dialog, current-step game order, Chat/Team/Log tabs, on-stand replacement pointers, simultaneous sealed finale guesses, single-person verification, visual tokens and fading award banners.

## Local use

Install Node.js 22.12+ (24 LTS recommended), then run:

```sh
npm ci
npm test
npm run dev
```

Open the local address printed by Wrangler. Test with separate browser profiles or private browser windows, or different devices. **A single browser profile stores one seat per room**; another tab for the same seat takes over its connection.

See [CODEX-WORKFLOW.md](CODEX-WORKFLOW.md) for chat prompts, preview steps, and the automated local multiplayer smoke test.

## Rule choices and edge cases

See [RULES-AND-DECISIONS.md](RULES-AND-DECISIONS.md) for the exact phase order, finale, tied votes, and the three-player adaptations.

The interface is original HTML/CSS in the requested charcoal, cream, black, and red palette. Publisher illustrations, logos, fonts, and card artwork are not bundled. This is an unofficial private adaptation of the game by Thomas Dagenais-Lespérance.

## Source map

| File | Purpose |
| --- | --- |
| `src/engine.js` | Game state machine, rules, actions, and per-player visibility |
| `src/worker.js` | Room routing, passwords, seat authentication, WebSockets, storage, alarms |
| `src/words.js` | Supplied keyword bank, server-side only |
| `public/app.js` | Lobby, game screens, chat, sheets, notes, laser input |
| `public/style.css` | Responsive interface and original stand/sheet styling |
| `wrangler.jsonc` | Cloudflare deployment and SQLite Durable Object migration |
| `test/` | Rules, server contract, and HTML-render tests |

## Validation status

The automated suite covers rules, role privacy, unanimity, exact clue text, timer expiration, three-player scoring, finale outcomes, category contests, password/rejoin behavior, object restoration, empty-room deletion, laser privacy, and HTML generation for the game screens. The server tests use a Durable Object/WebSocket test harness; they do not replace a real-network multiplayer test.

The local Wrangler smoke test verifies HTTP and WebSocket behavior with four independent seats. For a full browser playthrough and hosted Cloudflare verification, follow the smoke test in [DEPLOYMENT.md](DEPLOYMENT.md#6-smoke-test-before-inviting-a-full-group). The Worker name is `decrypto`. See [UPDATE-NOTES.md](UPDATE-NOTES.md) before deploying over an older name.
