# Castle Combo

A private online table for Castle Combo (2 to 5 players). Cloudflare Worker + one SQLite Durable Object per room +
static assets, no build step. Players share a 4-letter room code or invite link, then play in real time over WebSockets.

- `src/cards.js` is the real 78-card set (data only; the header documents the Card, Count, Effect and Score shapes)
- `src/engine.js` is the authoritative rules (pure functions, unit-tested), including `view()`, which is exactly what each client receives
- `src/worker.js` handles rooms, hashed seat tokens, chat, nudges and alarm cleanup (same plumbing as Sea Salt & Paper)
- `public/app.js` is the table client: state, one render function per screen region, event animations, actions
- `public/art.js` and `public/art.css` draw every card, icon, ability and scoring line and the backdrop from data (comic "Funny Pages" look; the portraits are seeded caricatures keyed off the card name)
- `public/style.css`, `public/sound.js` (synthesised Web Audio), `public/legal.js` (buy-the-original footer, home screen only)

```bash
npm run check            # syntax check
npm test                 # rules tests
npx wrangler dev         # local table
npx wrangler deploy
```

`wrangler dev` refuses UNC paths, so on Windows run it from a copy of the folder that is not under `\\wsl.localhost`.

## Testing with several players

A seat token lives in `localStorage` per browser profile, so two tabs of the same browser share one seat. For a
multi-player test use different browser profiles (or a private window), or join the extra seats through the API:
`POST /api/<CODE>/join` with `{"name":"Ben"}` returns `{id, token}`, and the WebSocket at
`/api/<CODE>/socket?token=<token>` accepts the same messages the client sends (`start`, `key`, `buy`, `chat`, `nudge`, `rematch`).

## How the table works

- **Animations** are driven by the engine's numbered event log. The DOM is rendered in its final state first; then the
  events newer than the last one seen schedule effects on a shared clock: a bought card flies (FLIP) from its display slot
  to its tableau cell, refills flip in, a refresh sweeps the old cards to the discard, gain bubbles rise from the receiving
  HUD or panel, coins fly onto purse cards, a discarded card sweeps to its pile, and the messenger slides. On first load nothing is replayed. `prefers-reduced-motion` skips the movement.
- **Tableau grid.** Coordinates are relative and can be negative, so each grid shows a window: the cards plus every cell a
  card could still go. The box is always a fixed 3 by 3 cells; a larger window shrinks inside it, so the pixel size never changes.
- **Fitting one screen.** `fit()` in `app.js` measures the room left under the top bar and opponent strip and sets the card
  widths (`--mw`, `--tw`, `--ow`). On phones (700px or less) the table stacks and scrolls vertically.

## Rules notes

- The card set is the published one (names, costs, shields, messenger icons, abilities and scoring). It matches the rulebook's
  shield table (Castle: noble 14, faith 12, scholar 11, military 8, craft 7. Village: noble 1, faith 5, scholar 6, military 10,
  craft 11, peasant 20). Card art is original caricature; no artwork from the published game is used.
- The messenger starts at the Village. A Castle card's icon sends it to the Village and a Village card's icon sends it to the Castle.
- A card's ability runs right after it is placed and counts the card itself. Some cards offer "A or B": you pick one when you buy.
  A count over shields uses face-up cards only; face-down, occupied and empty spaces count the 3 by 3 grid.
- With 2 players, a card that counts a neighbour counts the opponent. With 3 or more you choose left or right (one neighbour per card).
- Purse cards hold gold from the supply (limit on each card). Gold on a purse is not spendable. At the end of the game your leftover
  gold goes onto your purse cards, in the order they were placed, and each gold stored scores. Gold that is not stored is worth
  nothing but breaks ties: equal points go to the most loose gold, and players still tied share the win.
- A discard effect takes a card from the other row's display, puts it on that row's discard pile and pays you its printed cost.
  If that row is empty or closed nothing happens.
- Your first card always goes to the grid origin; every later card must touch one of your cards and keep the castle inside 3 by 3.
- Spending a key is optional, at most once a turn, before you buy. A face-down card gives 6 gold and 2 keys and scores nothing.
- When a deck and its discard pile run out, that location closes for good. The game ends when everyone has 9 cards or both locations are closed.
