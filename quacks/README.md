# Quacks All In — private online table

A private, browser-based adaptation of *Quacks: All-In Edition* for 2–8 friends, built on a single Cloudflare Worker
with a SQLite Durable Object per room. Works on desktop, tablet and phone, in light and dark themes.

## Features

- Home page, password-optional rooms with 4-letter codes and invite links.
- Lobby with up to 8 seats, unique board colors (5 box colors + Lagoon, Rose, Slate), seat ordering, host settings:
  book set 1–6 / random / custom per color, locoweed book, cauldron side (book or test tubes), The Witches,
  overflow bowls, The Alchemists, expansion fortune cards, and pull statistics.
- Full rules engine (server-authoritative, hidden bags, deterministic and tested) including every book, witches,
  patients, overflow, test tubes, rats, final-round rules and tie-breaks.
- Animated kawaii cauldron with slowly turning cloud spaces, stirring potion, slime drips, token drop-in,
  splashes, explosions, bonus-die rolls, fortune-card reveals and a shop that swaps in for the board.
- Right-hand player aid that highlights the current phase, a brewer roster with nudge bells, chat, game log,
  and table votes (move a stuck brewer along, end the game).
- Exact pull odds from your bag: explode next draw, within two draws, white chance, average move, ruby chance.
- Synthesized sound effects, vibration on phones, reduced-motion support, and a potion favicon.

## Swapping in artwork

Every token, the board backdrop and the home hero can be replaced by image files. Put images in `public/art/`
and set their paths in `src/client/art/manifest.ts` — the vector art is used for anything left `null`.

## Development

```bash
npm install
npm test            # rules engine unit tests + full random-game fuzzing
npm run check       # TypeScript
npx wrangler dev    # local Worker at http://127.0.0.1:8787
npx playwright test # browser end-to-end tests
```

Pushing to `main` runs the GitHub Actions workflow, which validates and then deploys the `quacks` Worker using the
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.

See `RULES_AUDIT.md` for sources and the few values reconstructed because they are not printed in the booklet.
