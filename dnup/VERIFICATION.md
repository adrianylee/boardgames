# Verification

Checks run on 2026-11-27 against the actual game folder.

- `node --test dnup/test/*.test.js` passed 28 tests. Twelve complete game traces cover two through five players. Every transition checks card conservation, unique set sizes, matching active values, and the active play area's mandatory discard.
- `node dnup/test/transport-smoke.mjs http://127.0.0.1:8957 3` passed against the local server. It verifies distinct seat tokens, invalid-token rejection, reconnect, host-only start, state broadcast, hidden-deck exclusion, and invalid-command rejection.
- Browser checks used two independent tabs. The host created a room, the guest joined, and both received the start. Each saw its own distinct hand. The host played the starred 1/5 card. The guest took it and received the rotated 5/1 card, then moved from Area 1 to Area 2. Refresh restored the guest's same seat, hand, and turn.
- The independent reviewer checked the engine and found a transport mismatch. A complete deck import exceeded the copied Worker's 2,000-character message limit. The Worker now accepts up to 8,192 characters, matching the local transport. The deck import was later removed when the real card list replaced the provisional one. Tests invoke the real `Room.webSocketMessage` handler and verify persistence, private projections, oversized-message rejection, and state restoration.

The Worker handler tests use a storage and socket fixture. They do not prove a deployed Cloudflare Durable Object survives a production restart. The card list now follows the published deck by player count, as the README describes.
