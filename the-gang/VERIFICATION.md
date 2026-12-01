# Verification

`node --test the-gang/test/*.test.js` passes 36 tests. The suite runs complete five-success games with Jokers and Extra Vaults at every player count from three to ten. It checks the poker evaluator, best-five selection across alternative positions, true ties, two unordered zero-star chips, exit-chip completion, private views, invalid-action rollback, all ten Burner Phone specialists, the four tool effects, next-heist vault locks, persistent spent tools, and restart cleanup.

`node --check the-gang/public/app.js`, `node --check the-gang/src/engine.js`, and `node --check the-gang/src/poker.js` pass.

The live check `node test/transport-smoke.mjs http://127.0.0.1:8958 3` from this folder passes against the actual local server. It verifies the served HTML, health endpoint, distinct seat tokens, rejection of an invalid resume token, a valid resumed seat, rejection of a non-host start, broadcasting the host start, exclusion of the shuffled deck from client state, and rejection of an unknown action.

The Durable Object test invokes its real `webSocketMessage` handler with a memory-backed storage context. It verifies persisted transitions, JSON serialization, private seat projections, restoration of a spent tool, and rollback when that tool is used again. This is a handler test, not a Cloudflare deployment test.

The first local transport attempt was denied by the Windows sandbox's loopback restriction. The server and verification client were then run with approved escalation, and the check passed. No deployment was performed.

Browser QA used three independent seats. The host enabled Tools from the base-only lobby defaults and started without importing JSON. Goggles exposed one chosen pocket card publicly. A Burner Phone used Informant, and only the nominated viewer received the other chosen card. After all three players confirmed readiness, claiming the white chips advanced every client to the yellow round and revealed three community positions. The independent reviewer found a missing public Muscle holder cue. The engine projection and table badge now expose it; a regression checks every player's view without exposing private pockets.

Tools remains a component-data limitation. All effects are implemented and the user approved a labeled provisional ten-card mix because the supplied rulebook does not specify tool multiplicities. The host can import a replacement inventory. Tests verify that Tools starts without JSON input, that every view carries the provisional notice, and that imported inventories are labeled host-provided. These mixes are not a claim about the physical deck.
