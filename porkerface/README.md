# Porkerface

Three bluffing games at a 3D pig bar, in one Cloudflare Worker (`porkerface`).
Pepper and Pest Poker seat 3 to 6 pigs and Hogshit seats 3 to 10. The host picks
the game in the lobby and again after each game, and cannot pick a six-seat game
while more than six pigs are at the table.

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

- **Hogshit** is BS with a pig deck (apples, carrots, grapes and potatoes, with
  pigs on the face cards). The leader names a rank and the others follow or
  pass; the **Standard** variant plays Aces, 2s, 3s in seat order instead.
  **Jokers** are wild and **Two decks** suit big tables. Anyone can yell
  "Hogshit!" at the last play. A pig's last cards only count once nobody calls
  them, and then the table votes to play on (the winner spectates) or go back
  to the lobby.

Every seat gets a pig breed (Landrace, Berkshire, Large White, Duroc, Mangalica,
Hampshire; breeds repeat past six pigs) and its own colour. Your cards or
coasters sit in your hooves at the bottom of the screen: click to pick, Space
to raise them (other pigs see your cards cover your eyes, never what you pick).
Drag, or push the mouse to a side edge, to look around; the wheel zooms, and
zoomed-in pigs grow eye stalks for everyone else. G opens the gestures (point,
shake, nod, wave, roll eyes) and keys 1 to 6 are emotes. Each game has its own
generated music and card sounds. Settings (⚙) has music and sound sliders and
Low, Medium and High graphics (High by default: the full bar and more detailed pigs). The host can
add bots.

## Layout

- `src/engine.js` runs the room: lobby, seats, pigs, bots and the event log.
- `src/pepper.js`, `src/pest.js` and `src/hs.js` hold each game's rules, views, bot moves and timers.
- `src/worker.js` has one Durable Object per room. It also relays emotes and head-look and never stores them.
- `public/scene.js` holds the bar, the camera, the seats and the shared
  animation kit. It mirrors the table, has the game's `mode-*.js` module play
  each server event, then eases the props to where the server says they rest.
- `public/viewmodel.js` draws your own hooves and hand. `public/cardart.js` draws
  the pig deck, `public/pestcards.js` the plain Pest Poker cards, and `public/audio.js`
  synthesizes the music and sounds. `public/room.js` builds the bar at each graphics level.
- `public/pigs.js` builds the pig model and the bacon and skeleton remains. `public/pests.js` builds the pests and crowns.
- `public/app.js` handles the landing, lobby and HUD. It only offers a move once every animation has finished.

```bash
npm install
npm run dev
npm test
npm run deploy
```
