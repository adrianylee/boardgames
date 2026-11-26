# Porkerface

Two bluffing games for 3 to 6 players at a 3D pig bar, in one Cloudflare Worker
(`porkerface`). The host picks the game in the lobby and again after each game.

- **Pepper** is Skull. Each pig has three truffle coasters, one pepper coaster
  and a plate that starts face down. A pig who flips a pepper eats it and
  gulps water, and the pepper's owner removes one of their coasters. Two wins
  turn the plate over and then pile it with truffles. A pig who loses every
  coaster eats a plate of peppers, catches fire and is left as bacon.
- **Pest Poker** is Cockroach Poker: 64 cards, eight pests, one party cup. The
  **Royal** variant follows Cockroach Poker Royal: seven pests, crowned cards,
  a penalty pile, the Shadow Joker and the blank. A wrong call sets the pest
  on the pig who was wrong. The loser is eaten down to a skeleton. The host
  can pick four of a kind (the rulebook) or three to lose.

Every seat gets one of six pig breeds (Landrace, Berkshire, Piétrain, Duroc,
Mangalica, Hampshire) and a matching colour. Players can drag to look around,
and other players see their pig's head turn. Six emotes are on keys 1 to 6.
The host can add bots to fill seats.

## Layout

- `src/engine.js` runs the room: lobby, seats, pigs, bots and the event log.
- `src/pepper.js` and `src/pest.js` hold each game's rules, views and bot moves.
- `src/worker.js` has one Durable Object per room. It also relays emotes and head-look and never stores them.
- `public/scene.js` holds the bar, the table and every animation. It mirrors the
  table, plays each server event, then eases the props to where the server
  says they rest.
- `public/pigs.js` builds the pig model and the bacon and skeleton remains. `public/pests.js` builds the pests and crowns.
- `public/app.js` handles the landing, lobby and HUD. It only offers a move once every animation has finished.

```bash
npm install
npm run dev
npm test
npm run deploy
```
