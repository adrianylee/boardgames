# Faraway

A private online table for 2–7 travellers, deployed as the `faraway` Cloudflare Worker (one SQLite Durable Object per room, static assets, no build step). The host can add People from Below, Under Starry Skies, Beyond the Veil and the advanced 5-card draft.

- `src/engine.js` — authoritative rules and end-game scoring (pure functions, unit-tested)
- `src/worker.js` — rooms, seats, WebSockets, chat, nudges and the congratulate streak (adapted from Azul)
- `public/cards.js` — the card catalog shared by the engine and the client
- `public/` — the Score Pad table, synthesised sound, confetti pop clips
- `prototypes/` — the three table designs; B (Score Pad) was chosen

Card images and the base / People from Below card data come from [Maximus220/faraway-cardgame](https://github.com/Maximus220/faraway-cardgame) (MIT; licence copied to `public/cards/`). The art belongs to Catch Up Games. Under Starry Skies Meteors and most Beyond the Veil Spirits are not in that repo; they are reconstructions marked `recon: 1` in `public/cards.js` and drawn as original 2D cards.

```bash
npm test
npx wrangler deploy      # https://faraway.beancryptomogul.workers.dev
```

`wrangler dev` cannot watch files on the WSL share: mirror the folder to a Windows temp dir (`robocopy ... /MIR`) and run it there.
