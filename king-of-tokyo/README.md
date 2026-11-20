# King of Midnight

A local online multiplayer prototype of **King of Tokyo plus Wickedness**, with original monster art and an original power catalog. Two to six people join private rooms. Bots are not included.

## Run locally

With Node.js 22 or newer:

```sh
npm run dev
```

Open `http://localhost:8944`. Create a room, then send the invite URL to the other players. On another device on the same network, replace `localhost` with the host computer's LAN address. The host must allow the port through its firewall. Each person can choose a different visual prototype while remaining in the same game.

The local server has no npm dependencies. Its rooms stay in memory until the server closes. Reloading a tab restores that tab's seat. The Cloudflare Worker version uses persistent Durable Object storage and the existing repository's authenticated WebSocket room pattern. Deployment is not part of this prototype delivery.

For Cloudflare local development, install the package's dev dependencies and run `npm run dev:worker` instead.

## Three visual prototypes

| Theme query | Direction |
| --- | --- |
| `?theme=noir` | Ink silhouettes, acid-yellow accents, a comic city and paper power cards. |
| `?theme=neon` | Arcade colors, luminous dice, rounded panels and a left-side control column. |
| `?theme=blueprint` | Light graph paper, technical typography, monochrome monsters and filed evidence cards. |

The visible theme switcher changes the art and layout without changing the game state. No remote fonts or assets are required. Dice animate when rolled, held dice lift, monsters enter the skyline, health and wickedness update live, and a final bulletin announces the winner. Reduced-motion preferences disable animation.

## Implemented rules

- Opening initiative rolls use six dice and compare claws, with ties rerolled.
- Up to three rolls per turn. Held dice can be released for a later reroll.
- Number sets score points. Energy, hearts and claws resolve individually. Players choose symbol resolution order.
- Under the supplied original base rules, a claw result is required to enter an unoccupied Tokyo space. Entering gives one point. Beginning a turn in Tokyo gives two points. Hearts do not heal monsters in Tokyo.
- Smash damages monsters in the other location. Injured Tokyo occupants choose whether to stay or yield before play continues. Card damage does not grant a yield decision.
- Tokyo Bay supports five or six living monsters. Its occupant leaves when four or fewer remain.
- Three public market slots, immediate replacements, repeated purchases while affordable, and a two-energy market sweep.
- Elimination, final scoring at the end of the turn, last-survivor wins, and a host-controlled rematch in the same room.
- Wickedness is on by default. Each complete triple of ones grants two wickedness; each complete triple of twos grants one. At levels 3, 6 and 10, select an available tile. Each player can claim only one tile per level. The host can turn the expansion off before starting.
- Authenticated seats, multiple simultaneous connections, reconnect, room chat, server-side legality checks, and private undealt market order. The Cloudflare Worker adapter also transfers the host role when its host disconnects.

## Reference priority and missing information

The requested rules changed during implementation. `King+of+Tokyo+rules.pdf` and `KOT_Wickedness_Rules_EN.pdf` now define the default. The earlier Dark Edition PDF remains a reference. Dark Edition's mandatory entry without a claw and its two-player energy variant are not used.

The rulebooks describe **66 power cards** and **10 double-sided wickedness tiles**, but do not contain the complete printed effects. The prototype therefore uses **18 original power cards and 10 original wickedness tiles**. Every exact effect is displayed on screen. These are explicitly marked as prototype content, including in the lobby and rules dialog. They are not presented as the official card set or official tile sides.

To finish an exact official implementation, provide readable fronts of the 66 power cards and both sides of the 10 wickedness tiles. That will also settle interactions involving poison and shrink counters, extra yellow dice, copying, token removal, card stealing and opportunist purchases. Those official component effects are not implemented in the original prototype catalog. No Power Up or other expansion is included.

The supplied original base rulebook and the Dark Edition differ on entering Tokyo. This prototype follows the newer-requested base PDF. Confirmation is useful only if a more recent base edition is intended instead.

## Validation

```sh
npm test
npm run check
```

The behavior tests cover room limits, turn authorization, held dice, scoring, Wickedness rewards, claw-triggered Tokyo entry, healing restrictions, yield decisions, Bay closure, card damage, market spending, elimination, victory, tier uniqueness and private market order. `test/transport-smoke.mjs` exercises two real WebSocket clients against a running local server.

```sh
node test/transport-smoke.mjs
```

For an isolated test that starts and stops its own temporary server, run `node test/transport-smoke.mjs --spawn`.

The HTML, CSS and SVG artwork live in `public/`. `src/engine.js` owns the rules. `src/cards.js` owns the original prototype catalog. `src/worker.js` adapts the engine to Cloudflare rooms. `local-server.mjs` provides the dependency-free local adapter.

## Published Worker

Live game: https://king-of-tokyo.beancryptomogul.workers.dev/

This version uses the approved default presentation and one persistent Durable Object per room. `npm run deploy` publishes this game independently. Root release checks passed all 87 selected rules tests and real remote room flows. Local-only server room persistence differs from the hosted Durable Object adapter.
