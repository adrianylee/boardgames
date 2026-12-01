# Pandemic + Pandemic Legacy (Reset Kit) architecture

Goal: one browser game. Base Pandemic playable on its own. Pandemic Legacy Season 1 as a persistent campaign in two fixed password-protected lobbies that remember players and progress.

## Shape

```
src/data/map.ts        48 cities, colours, edges, lon/lat (frozen, mine)
src/engine/            pure rules engine: createGame / reduce / legalActions / viewFor
  types.ts             frozen state, action, pending, overlay types
  api.ts               frozen signatures; re-exports the implementation
src/legacy/            campaign layer (between games): stickers, packets, calendar, funding
  ids.ts types.ts api.ts   frozen contracts
src/protocol.ts        frozen WebSocket messages
src/server/            HTTP + ws, rooms, auth, persistence (JSON files under data/)
src/client/            vanilla TS + SVG board, bundled by esbuild into public/app.js
test/                  node --test
```

Three layers, one dependency direction: `client -> protocol -> server -> {engine, legacy}`, and `legacy -> engine/types` only.

## Domain model

- Engine state is plain JSON. `reduce(state, actor, action)` is pure and returns a new state plus events. Randomness is a seeded mulberry32 whose state lives in `GameState.rng`, so a saved game resumes identically and tests replay.
- Anything that needs another player or an interrupt is a `Pending` decision (consent, hand limit, Forecast reorder, event window, outbreak-order choice, tableRule). While `pending` is set only the matching `respond`/`discard`/`proceed` family of actions is legal, plus event cards where the rules allow them.
- Turn is a state machine: `actions -> draw -> infect -> next player`. Epidemics and infections are resolved by the engine step by step. Before each infection card flip, epidemic infect, and outbreak, an `eventWindow` opens only if some player holds a playable event; otherwise it auto-continues.
- Rules are data. Role abilities, scars, upgrades, relationships, mutations and CODA variants are rows in a table keyed by id. The engine asks modifier queries (`handLimit`, `actionsPerTurn`, `cardsToCure`, `treatCount`, `moveCost`, ...) that fold the active rows. There is no `if (role === ...)` outside the table.
- Legacy actions are registered in an action registry keyed by `RuleId`. A rule id unlocks its action. Base game has an empty rule set, so the legacy code is never reached.
- Legacy state that survives a game is a `Campaign`. A game gets a `LegacyOverlay` built from it. A finished game returns a `GameOutcome` that `finishGame` folds back into the campaign.

## Rooms and persistence

- `base` rooms: user-created, any number, optional password, in-memory with a 12 hour idle expiry.
- `legacy` rooms: exactly two fixed slots, `campaign-1` and `campaign-2`. Claiming a slot requires a password. Persistence is on only because the password is on. A slot stores `Campaign`, members, and the running `GameState`, written after every accepted action to `data/rooms/<id>.json` via write-temp-then-rename.
- Members are remembered by `{memberId, name, tokenHash}`. The server hands the client a random token on join. Reconnect with the token, or with name plus password when the token is lost. Passwords are hashed with scrypt, per-room salt, compared in constant time.
- Hidden information: deck order is never sent. The client gets `GameView`.

## Ownership (parallel workers write disjoint files)

| Area | Owner files |
|---|---|
| Base engine | `src/engine/*` except `types.ts`, `api.ts` head; `test/engine/*` |
| Campaign layer | `src/legacy/*` except `ids.ts`, `types.ts`; `test/legacy/*` |
| Server | `src/server/*`; `test/server/*` |
| Legacy rules in the engine (phase 2) | `src/engine/legacy/*`; `test/engine-legacy/*` |
| Client | `src/client/*`, `public/index.html`, `public/style.css` |

Frozen files change only through me.

## Rule decisions (from the supplied PDFs)

Base game (rulebook p6 to p15 plus the standard 4th edition card set): 4 actions, draw 2, hand limit 7, infection rate 2 2 2 3 3 4 4, 8 outbreaks loses, 24 cubes per colour, 6 stations, 4 to 6 epidemics, 5 event cards, 7 roles, hands public, deck exhaustion loses. Epidemic: increase, infect bottom card with 3 cubes, intensify (reshuffle discard onto the deck).

Legacy overlay from the rulebook: funding 0..10 starts at 4, win -2, lose +2, win moves on, lose early half replays the month; hands public; 2 to 4 players with 4/3/2 starting cards; funded events equal funding level; panic levels 1..5 with cumulative effects; outbreak raises panic and gives the standing characters a scar; fallen city or no scar room loses a character; 8 outbreak panic cap; starting research station in Atlanta; unfunded event stickers; game end upgrades (2 per game) of: unfunded event, starting station, character upgrade, positive mutation (eradicated this game only), and the kit extensions (military base, vaccine factory, permanent roadblocks, equipment).

From the Reset Kit: packets zero to XV, the door to packet map, packages 1 to 8, the COdA-403 a to d chain, the rule cards that unlock actions at fixed Legacy Deck positions (LD 07 quarantine, LD 16 military shuttle, LD 25 build roadblocks + accelerated incubation, LD 29 equip, LD 32 search, LD 37 self sacrifice, P6-5 sabotage + their network is expanding).

## Not in the supplied material (modelled as stubs or table rules)

See `docs/MISSING.md`. The engine never invents hidden Season 1 text. Where the supplied material names an action but gives no effect, the action exists, costs one action, and opens a `tableRule` prompt the group resolves by hand.
