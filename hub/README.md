# Game Night hub

The landing site that links to every game. Static assets only, served by the
`boardgames` Cloudflare Worker.

## Add a game

1. Put cover art in `public/art/` — either one full-bleed image (4:3, SVG or
   raster) or three card images for a fanned cover.
2. Add an entry to `public/games.json`:

   ```json
   {
     "id": "my-game", "name": "My Game", "kind": "Genre",
     "blurb": "One sentence.", "players": "2–5", "time": "30 min",
     "url": "https://my-game.example.workers.dev/",
     "bg": "#123456",
     "cover": { "type": "image", "src": "my-game.svg" }
   }
   ```

   Add `"dev": "Lots of bugs, in development"` to flag an unfinished game: the card gets the
   warning badge (`public/art/warning.png`) on its picture and that note above the blurb.

   For a fanned cover use
   `"cover": { "type": "fan", "card": "#fff", "images": ["a.jpg", "b.jpg", "c.jpg"] }`.
3. Deploy: `npx wrangler deploy` from this folder.

## Extras page

The dice button at the top left (labelled "Extras") switches the grid to a second page of links to sites other
people made. The view lives in the URL hash: `/#extras` is the Extras page, no hash is the games, so the browser
Back button and shared links work. The page title and heading follow the view. Search works on both pages. The
player-count menu only applies to games, so it is disabled on Extras (those sites have no seat count here).

Extras come from `public/extras.json`, not `games.json`. Each entry has `id`, `name`, `kind`, `blurb`, `url`,
`bg` and `cover`, with no `players` or `time`. Cards show an "External site" tag and a "Visit" hover label, and open
in a new tab. Covers are 16:10 WebP in `public/art/covers/` (hanabi, carcassonne, bga, yucata).

## Screenshots of the live games

A card shows a screenshot of the real table when its entry has a `"shot"` field;
otherwise it shows the cover (4:3 art is shown whole, banded by `bg`).
`scripts/capture.mjs` makes those screenshots from production:

```sh
node scripts/capture.mjs                 # every game with a recipe
node scripts/capture.mjs sea-salt-and-paper   # just one
```

It opens a throwaway room on the live game, seats bots that play until the
table looks like a game in progress, screenshots it from one seat in a private
headless Chrome (or Edge), and writes `public/art/shots/<id>-{640,960}.{webp,jpg}`.
It adds the `"shot"` line to `games.json` the first time. The bots disconnect
when the shot is taken, and the empty room expires on its own.

To capture another game, add a recipe to `scripts/recipes.mjs`: the seat
storage key, the players, and a `policy(state)` that returns each bot's next
move until `done(states)` holds.

`prototypes/` holds the three design explorations; design A was chosen.

## Selected game covers

Modern Art links directly to the Salon table. Avalon links to the Dossier table. Their standalone SVG covers include the game name and embedded artwork from those presentations. Rebuild both with `node hub/scripts/build-selected-covers.mjs` from the repository root.

Secret Hitler remains an external site under Extras, with its original cover and URL.
