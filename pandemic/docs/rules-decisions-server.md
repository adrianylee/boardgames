# Server decisions

Owner: `src/server/*`. Frozen contracts were not touched.

## Structure
- `rooms.ts` RoomManager is transport-neutral (`Conn {send, close}`) and takes `Engine` and `LegacyApi` by injection. `server.ts` is the HTTP and ws adapter. `main.ts` only wires real modules, `DATA_DIR` (default `data/rooms`), `PUBLIC_DIR`, `PORT`.
- Every handler throws a private `Reject`; `handle` turns it into one `error` message to the sender. Any other exception becomes `internal server error` and is logged.

## Auth
- Password: scrypt (N 16384, 64 byte key), per-room random salt, compared with `timingSafeEqual`. Unicode normalised NFKC.
- Member token: 32 random bytes, only its SHA-256 is stored. A fast hash is fine because the token has 256 bits of entropy.
- Rejoin order: token, else name plus password, else new member. A token that matches nobody is ignored.
- A remembered name (case-insensitive, trimmed) cannot be taken without the token or the room password. In a base room without a password a lost token cannot be recovered, because nothing proves identity.
- Name plus password recovery rotates the token, so the old token stops working.
- Five failed password or name-hijack attempts on one connection close it. No cross-connection rate limit (gap).
- Names are 1 to 40 characters.

## Rooms
- Base: any number up to 200, optional password, never persisted, expire when `lastActive` is older than 12 hours (`sweep()`, run every 10 minutes). `lastActive` moves on joins and every accepted state change, not on disconnects or listRooms. Expiry notifies and detaches connected members.
- Max 4 members in every room (members, not only seated ones). Legacy remembers at most 4 members total, so a 5th regular player cannot be added (gap, no kick).
- Base lobby: `leave` removes the member, host passes to the next member, empty room is deleted. After the game starts, leaving only disconnects.
- Legacy slots: ids `campaign-1` and `campaign-2` always exist. Claim needs a non-empty password (no minimum length). Claimer is host. Never expire. Written after claim, every join, configure, seat, start, accepted act and legacy command, finish. Not written on connect or disconnect, since presence is not persisted.
- A corrupt room file makes boot fail loudly. Starting empty would let someone claim the slot over the lost campaign.
- Joining an unclaimed slot is rejected.

## Lobby and play
- Host only: start, configure, finishToCampaign, and every legacy command except createCharacter for yourself. `createCharacter` by a non-host is allowed only with `owner` equal to the sender. Host may create for any member.
- Configure only in the lobby. Epidemics 4/5/6, base only. Base events must be among the five base events. Legacy events must be in `fundedEventPool` and at most `funding` long. Legacy default is the first `funding` events of the pool, set at claim and after finishToCampaign, and re-defaulted at start if invalid.
- Base start: every member plays, minimum 2. Roles picked in the lobby are passed; others are left to the engine. Roles are unique per room.
- Legacy start: members who seated a character play, minimum 2, `upgradesOwed` must be 0, seats come from `overlayFor`. Players get the character's role. Epidemics 5. Seed is `crypto.randomInt`. `campaign.inGame` is set to true by the server at start.
- Legacy seating: `characterId` seats; role must match the character or be null/omitted by the client; no `characterId` unseats. Own, living, unseated characters only.
- Act: needs phase `playing`, game status `playing`, and the sender in `game.players`. Members who joined mid-game are spectators. Engine errors go back to the sender only.
- Base game end: phase returns to `lobby` and the finished `game` stays in the snapshot until the next start.
- Legacy game end: the server builds a `GameOutcome` and calls `finishGame`; phase becomes `between`; the finished game stays visible until `finishToCampaign`, which also clears seating and re-defaults funded events. `legacy` commands are allowed only in `between` and `lobby`.
- Outcome derivation from `GameState` (best effort, the engine contract has no outcome field): `won` from status; lost characters and scars map player id to character id via the member; `panic` counts `panickedThisGame` occurrences per city; `eradicated` from cures; `fadedCities` and `cityZero` are cities whose game legacy flags are new relative to the campaign; `destroyedStations` is always `[]` because the state does not record it.
- If `finishGame` fails the game stays ended in phase `playing`, an event line reports it, and nothing retries (gap).

## Snapshots
- One `room` message per connected member after every change, built with `engine.viewFor(state, memberId)`. The server additionally deletes `playerDeck`, `infectionDeck` and `rng` from the view. Campaign is sent to all members. `events` lines follow the broadcast of an act or start.
- Persisted files do contain the full `GameState` including deck order (server side only).

## Static
- `public/` served with a MIME table, `index.html` for directories, path traversal refused (403). No SPA fallback, no caching headers.

## Gaps for the caller
- The snapshot has no field for the selectable funded-event pool, so the client cannot list choices beyond the current `settings.events` (needs a protocol addition, or the client can import the pool logic from `src/legacy`).
- No host transfer, member removal, or slot reset.
- Writes are synchronous (`fsync` plus rename), which blocks the event loop for a few milliseconds per save.
