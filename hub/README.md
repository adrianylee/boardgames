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

   For a fanned cover use
   `"cover": { "type": "fan", "card": "#fff", "images": ["a.jpg", "b.jpg", "c.jpg"] }`.
3. Deploy: `npx wrangler deploy` from this folder.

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
