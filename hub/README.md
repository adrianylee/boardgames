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

`prototypes/` holds the three design explorations; design A was chosen.
