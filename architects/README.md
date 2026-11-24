# Architects

A source-linked rules engine and the online table built on it. The table is the V2 Terrace Cliffs design, served by a Cloudflare Worker with one Durable Object per room.

The server holds the engine state and sends each seat only `getPlayerView` output plus its own legal moves. The live game runs the engine's scenario pack (`public/scenario.js`), shown to players as a sample deck, because the sources lack the printed card faces that standard mode needs. Tables seat 2 to 5. Empty seats are bots that pick from the legal moves.

## Layout

- `src/engine.js`, `src/content.js`, `src/presentation.js` are the rules engine. The server adds `src/legal.js` (legal moves and the bot), `src/table.js` (seats, log and automatic moves for one game) and `src/worker.js` (rooms and sockets).
- `public/` is the client. `public/art/` is a copy of `prototypes/board3/shared/`; refresh it with `npm run sync-art`.
- `tools/play-check.mjs` plays a three-seat game through the browser against `wrangler dev`. `tools/cover-art.mjs` renders the hub cover inputs.

## Run

Use Node 22 or newer.

```sh
cd architects
npm test
npx wrangler dev
```

On Windows over the WSL share, copy the folder to a local directory first, because `wrangler dev` cannot watch UNC paths.

See [ENGINE.md](ENGINE.md) for setup, commands, state phases, player views, and executable test scenarios. Scenario mode is explicit. It does not claim to contain every original game component.

## Read

- [Core rules](CORE_RULES.md) explains setup, play, scoring, and source references.
- [Engine API and capabilities](ENGINE.md) defines the implemented mechanics and unsupported options.
- [Verification record](VERIFICATION.md) records the tested artifact and source checks.
- [Source notes](SOURCE_NOTES.md) records missing components and unresolved interpretations.
- [Theme interface](THEME_INTERFACE.md) explains how to add display labels and assets later without changing mechanics.
- `data/sources.json` identifies the exact supplied PDFs by SHA-256.

## Content status

Full printed card faces and expansion rules are missing. Some base card-effect patterns and the final Small Market refresh edge case remain unsupported. The engine documents these limits, supported effects, and player powers in ENGINE.md.

The default standard setup rejects absent required content. A caller-supplied content pack is structurally validated. Structural validation cannot certify that its values match physical cards. Keep source citations when completing content, and add tests for any newly implemented effects.

Keep authoritative engine state private. Send clients only `getPlayerView` output. A future theme changes presentation keys and assets through [theme.schema.json](theme.schema.json), not costs, IDs, points, or effects.
