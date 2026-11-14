# Latest verification — November 11, 2026

- `npm run check`: passes.
- `npm test`: 149 passing tests, including 160 complete seeded games across all eight mode/player-count configurations.
- New checks cover both-bean reveal equivalence, exact 119999/120000ms skip boundaries, persistence of the turn clock and player colors, colored chat, grey vote events, visual trade request counters and selected-card payloads, tab state, theme/mute preference persistence, unsupported audio, and colored tied award winners.
- Existing tests continue checking rules, card conservation, hidden-hand privacy, actual coin removal, consent, hand order, final exhaustion, and compact reversible undo including bounded structured logs.
- UI tests execute render functions and event handlers in a simulated DOM. A live browser visual/audio check and live Cloudflare integration run were not performed for this revision. Therefore this is not a claim of pixel-perfect fit on every screen.
- Original bean atlas and bean definitions were retained; no new artwork was generated.

## Earlier verification history

# Verification record

Date: November 9, 2026. Runtime: Node.js 24.22.1; Wrangler 4.158.0. Rule reference: Rio Grande Bohnanza Version 5.0, 2017.

## Current revision: passed

- New UI-render checks cover two-sided sprite offers, escaped player names, saved markers, field beanometers, private visual coin cards, sidebar placement, and agreed-draw rendering. These execute rendering functions locally without a browser.
- New control checks cover strict-majority and withdrawable votes, one-turn legal auto-completion for all eight setups, waiting for other players’ mandatory planting, turn-scoped skip votes, draw semantics, targeted/rate-limited reminders, and market marker ownership.
- Presence checks cover the last connection closing, multiple tabs, reconnection and object reconstruction, silent heartbeat timeout, grace expiration and stale recovery/heartbeat rejection.
- Compared the normal engine with the prior ZIP: the only engine-file change adds the agreed-draw outcome to its client projection. Bean definitions and original atlas match the prior bytes.

- Four-letter code generation, collision retry without room replacement, bounded retry failure, and legacy 20-character invitation/recovery compatibility.

- JavaScript syntax checks for engine, Worker, browser client, development launcher, and integration runner.
- **113 Node tests:** 75 engine tests, 27 room-server tests, 7 table-control tests, and 4 UI-render tests. Zero failures.
- The engine suite includes **160 complete seeded simulated games** across base 3/4/5 and expansion 3/4/5/6/7. It verifies card conservation and uniqueness after every simulated action.
- Payout boundaries for all eleven beans; printed page 2 and page 7 illustrations visually checked.
- Room-server tests use an in-process persistent-storage adapter, including object reconstruction. They cover authentication, password checks, readiness, stale revisions, duplicate requests, simultaneous requests, privacy, removal, expiry, and a complete game through the Worker/room API.
- Additional Rio Grande coverage: 3/4-player expansion setup, all eight setups’ reveal/draw final-exhaustion boundaries and off-turn harvest protection, the 3-player expansion’s second exhaustion, and rejection of unsupported rulesets. Original sprite atlas, bean definitions and card rendering verified unchanged.
- Existing coverage: passwordless rooms, one-character/whitespace/Unicode/2,500-character passwords, five-player mode selection, revised proposals requiring new consent, appended expanded-mode draws, independent printed quantities, and physical coin removal at every payout threshold.

## Previous revision checks (not rerun for this update)

- **27 live integration checks** against the local Cloudflare development runtime, including HTTP, authenticated WebSockets, reconnection, simultaneous requests, duplicate request IDs, gifts, rematch, and a seven-player expanded lobby. One three-player game completed in **307 actions**.
- Browser interaction with three separate player tabs: room creation/join, readiness/start, first hand planting, market reveal, an accepted gift, mandatory received-card planting, three-card draw, next-player turn, and reload/reconnection.
- Desktop landing page and live table visually inspected; generated sprites loaded and displayed on cards.
- Cloudflare `wrangler deploy --dry-run` successfully bundled the Worker and recognized the static assets, Durable Object binding, and migration.

## Boundaries

- Refreshing the existing browser preview for this update was blocked by the browser URL security policy. The earlier preview restriction remains unresolved. This revision’s visual changes and presence/WebSocket controls were not rechecked in a live browser or deployed runtime. Local UI rendering tests and in-process socket doubles passed. An additional offline visual render was attempted, but its rendering dependency was unavailable; no screenshot-based verification is claimed. Current results above are local syntax, engine, and in-process room-server tests, not a new live deployment/integration result.

- This package has not been deployed to the owner's Cloudflare account. Account/domain setup and production behavior still need verification after deployment.
- Browser checks covered desktop Chrome. Responsive styles are implemented, but phone/tablet and cross-browser behavior were not independently exercised.
- Hibernation authentication metadata is implemented with Cloudflare's attachment API; forced production eviction and long-duration reconnection were not separately exercised. Object reconstruction with persisted state was tested in-process.
- The full integration run had already started and produced its PASS log when automatic approval review rejected a follow-up preview operation over possible source transmission to an unverified Cloudflare telemetry endpoint. No approval override or alternate transmission was used. Subsequent checks were local-only.
- No automated suite proves the absence of every possible defect. The source and tests are included so behaviors can be reviewed and reproduced.

The rulebook-undefined empty-deck/empty-discard situation is documented explicitly in `RULES_AUDIT.md`; the engine pauses instead of inventing an ending or replacement cards.


## November 10 planted fields, slogans, and saved-seat cleanup

`npm run check` passes. All 118 automated tests pass, including the existing 160 seeded complete games. New tests cover authenticated slogan updates, persistence, length validation, unchanged gameplay, planted sprite counts, two-line payout markup, discard/reference rendering, escaped slogans, and expired/invalid saved-seat cleanup without deleting seats on network failures. `src/engine.js`, bean data, and sprite atlas are unchanged from the prior package. Browser visual verification and live Cloudflare testing were not performed for this update; render tests inspect generated markup rather than screenshots.


## Scores, awards, undo, and interface update

135 tests pass, including existing full-game seeded simulations. New tests cover exact multi-step undo, other-player ownership, phase/draw/reveal/trade boundaries, reshuffles, zero-value protection, log restoration and compact undo deltas; all bean-type waste thresholds; two-way trade and both gift directions; final field snapshots and rankings; server-side random starter selection, authentication and persisted undo; individual return-to-lobby flow; all scoreboard places and tied awards; results modal opening/closing/reopening; three-second independently expiring reminders; and Dig Up/Harvest labels. Syntax checks pass. Four generated award images are included. Original bean quantities, payout tables and original sprite atlas are unchanged.

UI tests use generated markup and DOM doubles. Browser visual inspection, sticky-close scrolling in a real browser, and live Cloudflare deployment were not performed for this update. The CSS implements the close button using a sticky dialog header. Check desktop/mobile layout after deployment.


## Fitted rectangular plot cards
Syntax checks and all 13 UI tests pass. Layout tests verify rectangular aspect ratio, width/height bounds and non-increasing size for all counts 1–24 over six plot widths and three heights. Owner and opponent renderers both produce one card per bean. These are layout-math and markup tests, not real-browser visual inspection. Gameplay code was not changed.


## Owner plot rebuild and adjustable lobby

All 143 tests pass; syntax checks pass. Added checks cover rectangular owner SVG frames/images, unchanged opponent markup, editable host/read-only guest lobby settings, default room creation, mode and capacity validation, live settings projection, kick/revoked seats, starting a full room without ready clicks, locking settings after start, combined first reveal equivalence, bulk draws for all eight supported setups, partial draws, exhausted decks and immediate final exhaustion. Original sprites, bean data, rule setup module and Worker configuration match the prior archive.

Rendered the actual owner SVG markup using Inkscape at 1, 4, 12 and 20 beans and visually inspected it. An initial nested-SVG clipping failure was corrected with explicit rectangular clip paths before final packaging. Final render has complete rectangular cards with contained artwork and no overflow. This verifies the SVG artwork, not a live browser deployment. Full-browser integration and deployment remain unperformed.
