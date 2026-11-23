# Ticket to Ride

Ticket to Ride with the Europe and Nordic Countries maps, each with its own rules. Up to 5 players on Europe and 3 on Nordic Countries, with optional bots. It is drawn as an engraved atlas, and a split-flap board lists your destination tickets.

Live at https://ticket-to-ride.beancryptomogul.workers.dev/ (Worker `ticket-to-ride`).

## Layout

- `public/rules.js` holds the map data and the read-only rule checks (payment options, double routes, ticket completion, ticket paths). The Worker and the browser both import it, so the client offers exactly the payments the server accepts.
- `src/engine.js` is the rules engine. It is pure over a plain JSON state, and `view()` sends each player only their own hand, tickets and private events.
- `src/worker.js` is the room plumbing shared with the other vanilla tables: one SQLite Durable Object per room. Bots move on the room's alarm, about once a second.
- `public/app.js` is the table client. It replays server events in order to animate draws, claims, tunnels and the split-flap board.
- `prototypes/` holds the three throwaway style prototypes the look was chosen from.

## Develop

```bash
npm test     # engine tests, including 15 all-bot games per map
npm run e2e  # two scripted players and a bot play a full game against `wrangler dev` (BASE, MAP=nordic)
npm run deploy
```

On Windows over the WSL share, `wrangler dev` cannot watch `\\wsl.localhost` paths. Mirror the folder to a Windows directory and run it there with `--persist-to` pointing at a short path.

The Nordic Countries routes are entered from memory of the board and are approximate. Its destination tickets are generated from city pairs and valued by shortest train distance.
