# Game Night hub

The lobby site, served by the `boardgames` Cloudflare Worker. `src/` is the Worker (accounts, lobbies, stats), `public/` the page, `migrations/` the D1 database and `scripts/` the tools below. `docs/party-platform.md` explains how it works, and "Add a game to the hub" in `shared/party/README.md` adds a game.

```sh
npm ci
npm test                         # also runs before every deploy
node scripts/dev.mjs azul        # the hub on :8787 with the named games
```

## The shelf

`public/games.json` lists the games, in the order they were added, and the shelf keeps that order. A card shows the game's cover, `public/art/covers/<id>.webp`, made with `/hubimage`. Add `"dev": "Lots of bugs, in development"` to flag an unfinished game: the card gets the warning badge (`public/art/warning.png`) and that note above the blurb.

Scripts that write into `games.json`:

- `node scripts/game-options.mjs` copies each game's `party.json` settings in.
- `node scripts/theme-colors.mjs` sets each game's `theme`, the banner colour, from its page's `<meta name="theme-color">`.
- `node scripts/build-selected-covers.mjs` (from the repository root) rebuilds the Modern Art and Avalon SVG covers from those games' own artwork.

## Extras page

The dice button at the top left (labelled "Extras") switches the grid to a page of links to sites other people made. The view lives in the URL hash: `/#extras` is the Extras page and no hash is the games, so the Back button and shared links work. Search works on both pages. The player-count menu is disabled on Extras, since those sites have no seat count here.

Extras come from `public/extras.json`. Each entry has `id`, `name`, `kind`, `blurb`, `url`, `bg` and `cover`, with no `players` or `time`. Cards show an "External site" tag and a "Visit" label, and open in a new tab.
