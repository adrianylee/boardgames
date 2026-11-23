# Kaiten Party

A private conveyor-belt sushi drafting table for 2–8 diners, deployed as the `kaiten-party` Cloudflare Worker (one SQLite Durable Object per room, static assets, no build step). It plays by the Sushi Go Party! rules with an original name and original 2D art.

- `src/engine.js`: authoritative rules and scoring (pure functions, unit-tested)
- `src/worker.js`: rooms, seats, WebSockets, chat, nudges and the congratulate streak (shared with Faraway and Azul)
- `public/cards.js`: the dish catalog, card faces, the eight printed menus and the player-count limits
- `public/art.js`: the dish illustrations (inline SVG, no faces)
- `public/app.js`: the table: lobby menu builder and house rules, the belt rows, your hand, score sheets

The host picks a printed menu, builds a custom one, or asks for a random legal one. House rules: 2, 3 or 4 rounds, alternate passing direction, gentle scoring (no negative points), secret scores, and lifting the player-count limits.

Two judgement calls the rulebook leaves open: a Spoon asked for a general dish takes the giver's lowest-value version, and the Fruit deck splits its 15 cards as 2 of each double and 3 of each mixed pair.

```bash
npm test
npx wrangler deploy      # https://kaiten-party.beancryptomogul.workers.dev
```

`wrangler dev` cannot watch files on the WSL share: mirror the folder to a Windows temp dir (`robocopy ... /MIR`) and run it there.
