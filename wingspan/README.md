# Featherfield

A private online table for 1 to 5 players, deployed as the `featherfield` Cloudflare Worker (one SQLite Durable Object per room, static assets, no build step). It plays like Wingspan, with the Europe and Oceania expansions as lobby options, painted in a watercolour field-journal style.

The species are real birds, picked and statted for this game. Power text, card art, bonus cards and round goals are written and drawn fresh.

- `src/engine.js`: authoritative rules (setup, the three habitat actions, brown/white/pink/teal/yellow powers, round goals, end scoring), unit-tested
- `src/worker.js`: rooms, seats, WebSockets, chat and nudges (shared with Azul)
- `public/birds.js`, `public/rules.js`: the 246-bird deck, foods, habitats, bonus cards, goals and scoring helpers, shared by client and server
- `public/paint.js`: the watercolour bird painter (SVG, no image files)
- `prototypes/`: the five early design directions; the watercolour Field Journal was chosen

Simplifications: pink powers resolve automatically, and food is paid automatically from your supply.

```bash
npm test
npx wrangler dev         # http://localhost:8787
npx wrangler deploy      # https://featherfield.beancryptomogul.workers.dev
```
