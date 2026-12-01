# Pandemic

Base Pandemic for 2 to 4 players on a 3D globe. Private tables with a 4-letter room code, invite links, hand-picked or drafted or random roles, three difficulties, adaptive music and an animated epidemic and outbreak sequence.

Worker: `pandemic` (https://pandemic.beancryptomogul.workers.dev). Hub id: `pandemic`.

```bash
npm install
npm run dev        # wrangler dev on http://127.0.0.1:8963
npm test           # engine, room, client logic (node --test)
npm run test:worker  # end to end through wrangler dev
npm run deploy     # builds public/app.js then wrangler deploy
```

## Layout

| Path | What |
| --- | --- |
| `src/engine/` | Pure rules engine. `base.ts` is the entry the Worker uses (no Legacy rules). |
| `src/room/` | Lobby state machine: seats, difficulty, role modes (random, draft, choose), nudge. |
| `src/worker.ts` | Worker and `Room` Durable Object. Protocol in `docs/PROTOCOL.md`. |
| `src/client/shell/` | Landing, lobby, banner, networking (hub house pattern). |
| `src/client/table/` | HUD, piles popup, animation director. |
| `src/client/globe/` | three.js globe. |
| `src/client/audio/` | Synthesised effects and outbreak-driven music. |
| `src/client/cards/` | Card faces, icons, mini maps. |
| `src/legacy/`, `src/engine/legacy/` | Earlier Pandemic Legacy work. Not used by the base game. |

The rules audit against the official rulebook is `docs/base-rules-audit.md`. Engine event tags for animation are in `docs/engine-events.md`.
