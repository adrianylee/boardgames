# Beananza

## November 11 update: compact table, visual trades, themes and sound

- Room details, invitation, leave, theme, mute and How to Play share the top banner. Rules/reminders sit below the table.
- A compact right-side 2×2 market sits above a fixed-size activity panel with Table talk (default), At the table, and Controls tabs. Chat/log entries have minimal spacing and player-color borders; vote events use grey.
- Random distinct player colors persist with the room, decorate player names and tied Bean Honour winners, and accompany chat. Paying harvest log entries show a coin.
- Your slogan sits beside Your Bean Plots. Own fields retain the 190px field area and rectangular miniature cards; compact metadata and stacked action buttons sit below. Other players' fields show current gold instead of threshold meters.
- Trade-with buttons open a modal with exact selectable hand/market cards, giving previews, and visual requested beans with +/− counters. Incoming trades open a review/selection modal; all transfers still require acceptance. No hidden opponent hand is exposed.
- End planting reveals both market beans in one server action, subject to normal exhaustion rules. The final draw remains one click for the selected mode. The compact phase banner names players who still must plant.
- Skip votes unlock only after 120 seconds of the active turn, enforced by the server and persisted across reconnects. Phase changes do not restart the timer. Vote changes are logged and close undo history.
- Dark/light and sound/mute buttons save preferences in the browser. Short synthesized sounds play for planting, harvesting, trading, draws and turns after browser interaction enables audio. No audio files or external sound services are required.
- Native browser confirmation prompts have been replaced with in-page dialogs. Rule/connection errors remain visible; internal server errors receive a friendly message.

### Updating your existing deployment

1. Make a backup of your current project folder.
2. Extract this ZIP. Copy its `public`, `src`, and `test` folders into your existing project, replacing those folders completely. This avoids old scripts or tests remaining behind.
3. Keep your existing `wrangler.jsonc`, especially its Worker name and bindings. This update does not require changing them.
4. In your existing project folder run `npm run check`, then `npm test`, then `npm run deploy`.
5. Refresh the website with Ctrl+Shift+R. Both client and server must be updated. Prefer updating between games.

The desktop layout is compact; smaller screens, long hands, many offers, and the bottom rules section can still require scrolling. The live Cloudflare deployment has not been changed by this update.


A private, browser-based Bohnanza adaptation for friends, with original cartoon bean art and a server-authoritative rules engine. Deploy the included project to **your Cloudflare account**.

## Run it

Install **Node.js 22 or newer**. Extract the ZIP, open a terminal in the `bean-table` folder, then run:

```sh
npm ci
npm test
npm run dev
```

Open the local address printed by Wrangler (normally `http://localhost:8787`). Opening `index.html` directly does not run the multiplayer server. Use different browsers/profiles for multiple test players, or join separately in different tabs. A tab retains its own seat across reloads; the home screen also remembers the most recently used seat for each room on that device.

## Deploy to Cloudflare

```sh
npx wrangler login
npm run deploy
```

Wrangler will show your deployed `workers.dev` URL. Open that URL to create a room. This project uses **Workers with static assets and a SQLite-backed Durable Object per room**. It is not a static-only Pages upload. No separate database, Redis, WebSocket server, or API key is needed.

- Change `name` in `wrangler.jsonc` before your first deployment if you want a different Worker name.
- The `ROOMS` binding and `v1` SQLite migration are already configured. Keep them when deploying updates, so rooms retain their identity.
- An optional custom domain can be added to this Worker from the Cloudflare dashboard.
- The development inspector port setting is local-only. If port 9230 is occupied, choose another `dev.inspector_port`.
- Check your Cloudflare account's Workers/Durable Objects limits for hosting usage.

Cloudflare references: [Durable Object WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) · [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/).

## Create and play

1. Enter your name, game type, exact player count, and an optional room password. Leave it blank for a passwordless room. There are no password-specific minimum/maximum length or character rules; the general 16,384-character API request limit still applies.
2. Send friends the invite link and, if set, **the password separately**. No public room directory exists.
3. Everyone joins and marks themselves ready. The host starts; the server chooses the starting player randomly. Join order is clockwise seating order.
4. Select a card and choose a field. Harvest controls show the exact gold value before confirmation. Coin cards are selected automatically from that harvested field and permanently leave circulation; all remaining cards go to discard.
5. During trading, select your offered cards, select a recipient, and add the requested bean types. The recipient selects matching cards and accepts. To give or request a gift, leave one side empty. Use **Revise / reoffer** to withdraw an open proposal and edit a replacement. The replacement still needs acceptance. Chat is available for negotiation.
6. Reveal/draw controls advance one card at a time. This lets people harvest between individual draws. The active player operates the draw button, including when expanded-mode cards are dealt to other players.
7. Rules & reminders are available on the home page, in the lobby, and at the game table, with a full bean-value reference. The first hand card is labelled **PLANT FIRST · LEFT**; new cards join the right end.
8. After final scoring, the host can reopen the lobby for a rematch.

## Modes

| Setting | Seats | Cards in the deck | Fields each |
|---|---:|---:|---:|
| Original | 3 | 104 | 3 |
| Original | 4–5 | 104 | 2 |
| Expanded | 3 | 150 | 3 |
| Expanded | 4–5 | 130 | 2 |
| Expanded | 6–7 | 144 | 2 |

The chosen reference is **Rio Grande Games Bohnanza, Version 5.0, 2017**, [official PDF](https://www.riograndegames.com/wp-content/uploads/2013/02/Bohnanza-Rules.pdf). This edition has no third-field purchase. Choose **Rio Grande rules → Base game (3–5)** or **Expansion (3–7)** in room setup. The live setup summary shows the field count, exact bean set, end-of-turn drawing rule, and deck exhaustion limit before creation. Expansion uses Wax/Coffee without Cocoa at three players; Cocoa/Wax without Coffee at four/five; and Wax/Coffee without Cocoa or Garden at six/seven. Base draws three cards to the active player. Expansion draws one to each player clockwise from the active player. Three-player expansion ends on the second deck exhaustion; all other supported games end on the third. The separate two-player Bean Duel on page 8 is not included.

The server enforces ordered hands, mandatory/optional hand planting, active-player trading, accepted gifts, no re-trading received cards, required phase-3 planting, whole-field harvests, singleton protection, card-backed coins, mode-specific drawing, mode-specific final deck exhaustion, final harvests, and the clockwise-seat tie-breaker. `public/beans.js` contains all eleven verified quantities and beanometers, including Garden and Cocoa's missing one-gold level.

See `RULES_AUDIT.md` for the source-to-test map. The publisher's rulebook remains the authoritative reference; the app does not silently combine older editions or house rules.

## Privacy, recovery, and persistence

- New rooms get a four-letter code (A–Z). Existing 20-character codes remain supported. Short codes can be guessed; use the optional password when you want restricted access. Password-protected rooms store a salted PBKDF2 hash, never the password itself. Blank-password rooms have no password check.
- Each seat gets a private token stored automatically in the browser. The visible recovery-key panel has been replaced with a slogan editor.
- Rejoin through Your Saved Seats in the same browser. Clearing browser data or switching devices loses automatic seat access. Name/password alone cannot take over an existing seat.
- The server sends each player only their own hand and gold total. Public fields, pending beans, offers, and chat are visible to room members. Scores are revealed at the end.
- Room state is saved after accepted actions. Sockets reconnect automatically. A stale action is rejected and the table refreshed rather than applied to a changed state.
- Rooms close and delete their saved game/seats **60 seconds after the last connection is detected gone**. A broken network connection can take up to 90 seconds to detect before that grace starts. Refreshing/reconnecting within the grace preserves your seat. One connected game tab keeps the room open. The homepage alone does not. Deployment to the same Worker/binding preserves rooms that have not expired.
- Hosts can remove lobby seats. New players cannot join after the game starts, and disconnected players keep their original seat/hand. Existing players use their own saved seat to reconnect while the room exists. No one can take over a seat using only its name/password. The host role does not transfer automatically when the host leaves.
- Rooms are unlisted: anyone with a link can join a passwordless lobby; protected rooms additionally require the password. The homepage is accessible at your URL. If you want the entire site restricted to specific people, you can put it behind Cloudflare Access separately.

## Verification

```sh
npm run check
npm test
npx wrangler deploy --dry-run
```

`npm test` includes payout boundaries, invalid moves, deck/field setup, hidden-state projections, end-game timing, and **160 complete seeded simulations** across all eight mode/player-count combinations. Each simulated action checks conservation of every card.

With a development server already running, a second terminal can run:

```sh
npm run test:integration
```

This tests the actual HTTP and WebSocket endpoints, including duplicate/concurrent requests and a complete game. To target a different local port, set `TEST_URL` first. For example, in PowerShell:

```powershell
$env:TEST_URL = "http://localhost:8787"
npm run test:integration
```

Alternatively, `npm run dev -- --verify` starts the dev server with the integration checks alongside it. The results are written to `.qa/integration.txt`; the server remains running afterward. This creates disposable test rooms only in the development server you selected. Do not point integration tests at a live room environment you wish to keep uncluttered.

Actual verification results and remaining limits are recorded in `VERIFICATION.md`. Tests substantially reduce mistakes but are not a proof that software is bug-free.

## Files

| Path | Purpose |
|---|---|
| `src/engine.js` | Pure transactional rules engine; rejects illegal actions without partial changes |
| `src/worker.js` | Cloudflare routing, authentication, Durable Object persistence, WebSocket updates |
| `public/rules.js` | Shared Rio Grande setup, drawing counts, and deck exhaustion limits |
| `public/beans.js` | Card quantities, payout thresholds, and sprite mapping |
| `public/app.js` | Browser interface and multiplayer client |
| `public/style.css` | Responsive interface styles |
| `public/assets/beans.png` | Original generated cartoon bean atlas |
| `public/index.html` | Page shell and field guide |
| `test/engine.test.js` | Rules tests and full-game simulations |
| `test/integration.js` | HTTP/WebSocket integration checks |
| `wrangler.jsonc` | Cloudflare deployment configuration |

Original software and illustrations; unofficial and not affiliated with the game's publisher. No publisher card images or rulebook pages are bundled.

## Small updates to an existing deployment

Keep your local project folder as the source of truth. Change the relevant files, run `npm run check` and `npm test`, then `npm run deploy` from that folder. This updates the existing Worker when its name and account stay the same. Keep `wrangler.jsonc`, the ROOMS binding, and migration history intact. Deploy between games where possible because connections may briefly restart.

For the four-letter room-code update, copy only `src/worker.js` and `public/app.js` from this ZIP into the same paths in your existing project, overwriting those files. Also copy `test/server.test.js` to update the tests. No changes to artwork, game rules, dependencies, or configuration are needed. New rooms use four letters; old invitations and recovery keys still work. Code allocation retries collisions and never replaces an existing room.

## Visual table update and optional table controls

- Active players can save/unsave revealed market beans as visible “plan to keep” reminders. Markers persist across reconnects, clear when their cards leave the market, and do not change which trades the rules permit.
- Draft and received offers show miniature bean illustrations, with both directions labelled by player name. Requested cards remain requests until the recipient chooses matching cards and accepts.
- Fields show soil/seedling artwork, a card stack, bean count, every harvest threshold, and current value. Original bean illustrations and payout values are unchanged.
- Gold icons are bright yellow. The draw pile has a coin back, and your private coin-card collection appears below your slogan editor.
- Optional table controls appear below At the table. Both votes need a strict majority of **all seated players**, including away players: 2/3, 3/4, 3/5, 4/6 or 4/7. Each player has one retractable vote. Skip votes reset on turn change; draw votes persist until withdrawn or the game ends.
- **Skip** means legally complete this active turn without trades. It plants the required first hand card (not the optional second), reveals, ends trading, plants the active player's received beans, and performs the correct mode-specific draw. Matching fields are preferred, then empty fields; if needed, a legal field with the smallest current gold payout is harvested (then fewest beans, then field index). It never reorders a hand, bypasses singleton protection, chooses another player's planting, or removes the skipped player. If another player must plant received beans, it waits and resumes after they act. It can also wait for a voluntary harvest to refill an empty draw/discard pile.
- **End as draw** stops by agreement with no winner or final harvest/scoring. It is separate from the normal rulebook ending; the host can reopen the lobby for a rematch.
- **Remind** sends the active player a 3.5-second notification. The room allows one reminder per 30 seconds.

### Install this update on your existing site

Copy the updated `src/`, `public/`, and `test/` folders plus `package.json` from this ZIP into your local project, preserving their relative paths. Keep your existing `wrangler.jsonc` unchanged. This includes the new required `src/table-controls.js` file. Dependencies did not change. Run `npm run check`, `npm test`, then `npm run deploy`. Prefer doing this between games. Normal game rules are unchanged; room cleanup now uses the empty-room grace policy described above.


## November 10 field and lobby display update

- Homepage intro text is in `public/app.js`, inside `landing()`. Branding and browser title are in `public/index.html` (now Beananza).
- Saved seats are checked on home entry, window focus, and every 30 seconds while home. Confirmed expired rooms/invalid seats are removed; network failures retain them. These checks do not keep a room alive.
- Your fields show one small planted sprite per bean. Opponent fields retain compact cards. Two-line beanometers show required beans above coin payouts.
- The market shows the discard's most recent card with a total badge at its right edge. The draw pile remains face down; no future card is exposed.
- Slogans can be updated or cleared in the lobby and during play (50-character maximum). They appear beside names on opponents' plots. Saving a slogan never advances gameplay.
- Rules use illustrated bean cards for beanometers and 18px body text throughout.

To update, copy `public`, `src`, and `test` from this archive over the matching folders in your existing project. Keep your `wrangler.jsonc` and installed dependencies. Run `npm run check`, `npm test`, then `npm run deploy`. Refresh the site with Ctrl+Shift+R. If you customized homepage copy, merge your text into `public/app.js` before deploying.


## Scores, awards, undo, and interface update (November 10)

Copy `public`, `src`, and `test` over those folders in your existing project, preserving `wrangler.jsonc`. Include the four new `public/assets/award-*.png` files. Run `npm run check`, `npm test`, then `npm run deploy` and hard-refresh the browser. No dependency or binding changes are needed. Start a new game for complete statistics; games already underway are labeled as partial statistics.

Your planted beans are small square sprite-only cards. Legal zero-value harvests say Dig Up; positive-value harvests say Harvest on yellow. Protection and all ordinary game rules still apply. The server randomly chooses a starter while maintaining clockwise join order.

At game end, a scrollable modal lists every place and gold total, highlights the winner in yellow, and shows illustrated awards plus selectable personal statistics. Tied award winners all appear (including all players when everyone has zero). Normal tied scores retain the official clockwise-distance ranking. An agreed draw lists gold held without assigning places or performing a final harvest. See final game state shows the fields immediately before final scoring with scored gold totals. Each player returns individually to the lobby; others can keep examining results. Everyone must return and mark ready before the host starts the next game.

Statistics definitions:
- Trades: each completed two-way exchange counts once for each participant. Offers and one-way gifts do not count.
- Given/received free: numbers of bean cards in accepted one-way gifts, regardless of which player proposed the gift.
- Waste: harvested beans minus the minimum threshold for the gold earned. Nine Blue Beans earning three coins waste one bean; a zero-value dig-up wastes the entire field. Includes automatic final harvests. Unplanted hands do not count as harvest waste.

Undo restores the latest legal plant or harvest in the same phase, including gold, discard, hand/pending order, log, and waste statistics. Up to 20 reversible actions are retained in reverse order; only the latest actor can undo. A trade/offer, draw/reveal, phase transition, automatic turn, reshuffle, or game end clears history. The last required received-bean planting advances the phase immediately, so it cannot subsequently be undone. History uses private compact deltas, not copies of the whole game, and is never sent to clients.

Turn reminders randomly select one of the ten requested messages, stack independently, and disappear after three seconds. Each sender has a 30-second cooldown. Rules keep a sticky close button; chat and game logs are more compact. Homepage copy and branding have been updated as requested.


## Automatically fitted planted cards
All players' fields now show one rectangular portrait mini-card per bean. Card size is calculated from the field's available width and height, with centered rows and resizing on viewport changes. Counts 1–24 are supported; fewer cards are larger, more cards are smaller. No circular clipping or stacked field-card placeholders remain in the field renderer. Only `public/app.js` and `public/style.css` need replacing for this change; copy `test/ui-render.test.js` as well for updated checks, then deploy and hard-refresh. Gameplay code is unchanged.


## Owner plot rebuild, adjustable lobby, and fewer turn clicks

This update supersedes the earlier shared owner/opponent plot renderer. Owner plots now draw rectangular SVG card frames and explicitly rectangular-clipped atlas images. They do not use the old sprite CSS or ResizeObserver. Opponent rendering is unchanged. The layout adapts to bean count (1–24, including expansion), stays inside a fixed SVG field, and scales with the plot. `docs/owner-card-preview.png` is an actual SVG render at 1, 4, 12, and 20 beans.

Create asks only for a player name and optional password, initially making a Base/4-seat lobby. All mode/player-count settings and bean composition appear inside the lobby. Only the host edits them, with updates broadcast to everyone. The host can kick other players and start as soon as all seats are filled; ready clicks are no longer required. Shrinking below the number currently seated is rejected, and settings are locked after start. Join behavior and passwords are unchanged.

End planting & reveal first bean performs both actions in one request, preserving mandatory planting checks. Reveal the second bean with its own button. Draw remaining cards & end turn completes the mode's final draw: three to the active player in Base, one to everyone in Expansion. It stops immediately at the final exhaustion or pauses if there are no cards available. Partial draws resume without duplicating cards. Harvest before clicking the batch draw button; it does not pause for voluntary harvests between its individual draws. These buttons are irreversible like individual reveals/draws.

Replace the complete `public`, `src`, and `test` folders from this package. Preserve your existing `wrangler.jsonc`, including any Beananza rename. Run `npm run check`, `npm test`, then `npm run deploy`. Hard-refresh with Ctrl+Shift+R. `index.html` includes versioned app/style URLs to request this update rather than stale assets.
