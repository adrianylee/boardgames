# Quacks All In

Private 2–8 player implementation of the *Quacks: All-In Edition* booklet. The booklet is authoritative; record sources
and reconstructed data in RULES_AUDIT.md. Keep publisher artwork out of the app — use original art or files the owner
supplies through `src/client/art/manifest.ts`.

Keep game data (`src/game/data.ts`), deterministic rules (`src/game/engine.ts`), per-player views (`src/game/view.ts`),
presentation (`src/client`) and Cloudflare transport (`src/worker`) separate. The Worker and SQLite Durable Object own
randomness, bags and fortune decks. Run `npm test` (includes random full-game fuzzing) and `npx playwright test` before
pushing. GitHub Actions is the only production deploy path, to the `quacks` Worker.
