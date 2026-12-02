# Ink Atlas

A tile-laying map game for 2 to 6 players, with bots. Each turn a player lays one tile so its edges match the map, then may stand a follower on a road, city, monastery or field to score it. Five supplements can be switched on at the setup screen: Taverns & Spires, Merchants & Masons, Wyrm & Sprite, The River and The Hermit.

## Layout

- `public/core/` holds the tile rules: `tiles.js` (the tile catalog), `engine.js` (the `Game` class) and `shapes.js` (tile geometry for drawing). The Worker and the browser both load it, so the client highlights legal moves with the same code the server judges them with.
- `src/engine.js` is the room: seats, colours, supplements, bots and the hub contract (`createRoom`, `join`, `act`, `view`, `result`, `waitingOn`, `configure`).
- `src/bots.js` is `botMoves`, at two levels.
- `src/worker.js` is the shared room plumbing: one Durable Object per room code.
- `public/app.js`, `art.js` and `rules.js` are the table client, its canvas art and the rules book.

## State

A room is plain data. `game` is `Game.toJSON()`, and every action rebuilds the game with `Game.fromJSON()`, applies one move and stores the snapshot again. The random generator's state and a pending wyrm choice are fields of that snapshot, so a room restored from storage continues exactly where it stopped.

Players are sent the whole map but never the order of the tiles to come.

## Run

```sh
npm test                               # from ink-atlas/
cd ../hub && node scripts/dev.mjs ink-atlas   # hub on :8787, the game on its own port
```
