# Sandcastle Open

An online beach-themed retheme of a capture-the-flag deck-building card tournament, for 1 to 8 players. The rules
follow the original. The names, card text and art are new. The Beach Cup cards are the core, and the six base-game
sets can be turned on in the lobby.

One Cloudflare Worker (`sandcastle-open`) with a Durable Object per room. Plain JS, no build step.

```
npm install
npm run dev      # local server on :8952 with no dependencies (node local-server.mjs)
npm run dev:worker
npm test         # full autoplay tournaments for 1 to 8 players, card counts, theme coverage
npm run deploy
```

## How it is built

- `public/mechanics-beach.js`, `public/mechanics-base.js`: every card as `[id, set, level, power, copies, effect]`.
  Ids are neutral. Effects are short codes the engine implements.
- `public/mechanics-extra.js`: starter decks, the robot deck, the round plan and trophy fans.
  **These are provisional stand-ins** until they are checked against the physical components.
- `public/theme.js`: names, set names, art hints and card text for every card. The text is generated from the effect
  code, so it always matches what the engine does.
- `src/engine.js`: the rules as pure functions over JSON state with a seeded RNG. Deck phase (plan option, draw 5,
  keep N, one redraw, optional removals), matches (pennant, attack totals, six beach chairs, cooler), every card
  effect and prompt, the robot, trophies, the 2-player 11-fan win and the Sunset Final.
- `src/room.js`: the lobby (set picker, base-game toggle, robot strength) around the engine. Robots move one step at
  a time on a timer (`ROBOT_MS`) so people can watch them; the Worker uses the Durable Object alarm for that.
- `src/worker.js`: room plumbing shared with the other tables (seats, hashed tokens, chat, nudge, cleanup).
- `public/app.js`: the table. Both benches are always on screen, the rival's chairs above the beach and yours below.
  The beach tabs switch between every match in the round, so anyone can watch any beach live.
- `public/scene.js`: the 3D beach (three.js from jsDelivr). It loads on demand, so the table still works without it.
- `public/art.js`: the procedural critter art and canvas card faces.
- `prototypes/`: the five look prototypes. Sandcastle Open (3D beach) was picked.

## Terms

| Original idea | Here |
| --- | --- |
| Flag | Pennant |
| Bench | Beach chairs |
| Exhaust pile | Cooler |
| Deck during a match | Tote |
| Final | Sunset Final |
| Robot | Robo-Crab |
