# Modern Art

An online auction table for three to five players. Salon is the default presentation, and five visual prototypes share one rules engine. Every one of the seventy cards has a different artwork drawn or captured from its group’s original game.

## Run the table

From this folder, run `npm run dev`, then open [the table](http://127.0.0.1:8955). Node 22 or newer is enough for local play. Local development needs no dependency installation.

The initial table is an interactive demonstration. Use **Try next auction** to try each auction method. Open **70 artworks** to browse the complete deck or filter one collection. Each card carries its auction symbol, including owned collection thumbnails and both cards in a Double lot. Select a collection thumbnail to inspect its artwork. Use **Play with friends** to create or join a multiplayer room. Each browser tab retains its own seat in session storage. Refreshing resumes that seat. The host selects the youngest collector to start.

Local rooms exist in memory and close when the server restarts. The server listens on all interfaces, so players on the same network can use the host computer's IP address and port 8955.

For Cloudflare development, install the development dependency with `npm install`, then run `npm run dev:cloudflare`. Each deployed room uses its own SQLite Durable Object. Pushing changes to main runs the repository's Cloudflare deployment workflow.

## Compare the prototypes

| Prototype | Rendering | Link |
| --- | --- | --- |
| Sculpture atrium | Orbitable WebGL gallery, daylight, staggered plinths | [Atrium](http://127.0.0.1:8955/?style=atrium) |
| Night vault | Orbitable circular floor, arc of plinths, vault door, spotlights | [Vault](http://127.0.0.1:8955/?style=vault) |
| Evening sale | Flat gallery with framed works | [Salon](http://127.0.0.1:8955/?style=salon) |
| Game night | Flat bright cards with heavy outlines | [Game night](http://127.0.0.1:8955/?style=comic) |
| Curator desk | CSS perspective and raised overlapping cards | [Desk](http://127.0.0.1:8955/?style=desk) |

The two WebGL prototypes need WebGL and access to the Three.js CDN. If scene loading fails, the table displays the five groups in a flat gallery and reports the fallback. Auction controls remain usable. Fonts load from Google Fonts with system fallbacks.

The [artwork catalog notes](ARTWORK.md) describe the seventy subjects, original-game provenance, capture pipeline, auction symbols, and `npm run art:build` rebuild command.

## Rules

The game uses the auction rules in the supplied Philippine edition rulebook. Start with 100M. The artist groups replace the printed artists in board order, preserving their 12, 13, 14, 15, and 16 card totals. This order also resolves popularity ties.

Open auctions allow bids in any order. One Offer proceeds clockwise, with the auctioneer last. Hidden bids are locked until everyone submits, then revealed together. Fixed Price offers first refusal clockwise and forces the auctioneer to buy if everyone declines. Double lets the auctioneer or the next willing player add a non-double painting by the same artist. The second contributor becomes auctioneer and receives all proceeds.

The fifth offered painting for an artist ends the round immediately without being sold. Both paintings remain unsold when the second Double painting is the fifth. Only the current top three artists have value. Their paintings sell for the sum of their current and earlier value tiles. All collections are sold and discarded between rounds, while unoffered hand cards carry forward. The printed deal table is applied before each round. The game ends after round four or when the final available painting is offered.

Open auction timing is adapted for online play. Each player explicitly passes on the current high bid. A new bid resets all passes. The auction closes when every other player has accepted the high bid, or everyone passes without a bid. No timer ends a response window. A zero Fixed Price is accepted because the supplied rulebook gives no positive minimum for setting that price.

Variants are omitted. The deck's symbol-count provenance and the copied art sources are recorded in [SOURCE_NOTES.md](SOURCE_NOTES.md).

## Verify

Run `npm test`. The suite covers all auction methods, payments, hidden bids and hands, tie priorities, Double takeovers across all four resolving auction types, round endings, valuation, invalid-action rollback, all supported player counts, and complete demo traces.

After changing the source engine or demo fixture, run `node sync-assets.mjs`. Tests require the served browser copies to match the source files. The same script refreshes copied game art and extracts the existing Long Shot horse model.

With the server running, run `node test/transport-smoke.mjs http://127.0.0.1:8955 3` from this folder for HTTP and WebSocket authentication, seat resumption, host permissions, rejected commands, and hidden-deck checks.

See [VERIFICATION.md](VERIFICATION.md) for the checks actually performed and their limits.
