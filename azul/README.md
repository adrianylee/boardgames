# Azul

A private online table, deployed as the `azul` Cloudflare Worker (one SQLite Durable Object per room, static assets, no build step).

- `src/engine.js` — authoritative rules (pure functions, unit-tested)
- `src/worker.js` — rooms, seats, WebSockets, chat and nudges (shared with Ra)
- `public/` — the table UI, original artwork and synthesised sound
- `prototypes/` — the three design directions; A (Azulejo) was chosen, on a neutral table

```bash
npm test
npx wrangler deploy      # https://azul.beancryptomogul.workers.dev
```
