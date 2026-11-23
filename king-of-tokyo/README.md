# King of Midnight

A local online multiplayer prototype of **King of Tokyo plus Wickedness**, with original monster art and an original power catalog. Two to six people join private rooms. Bots are not included.

## Run locally

With Node.js 22 or newer:

```sh
npm run dev
```

Open `http://localhost:8944`. Create a room, then send the invite URL to the other players. On another device on the same network, replace `localhost` with the host computer's LAN address. The host must allow the port through its firewall.

The local server has no npm dependencies. Its rooms stay in memory until the server closes. Reloading a tab restores that tab's seat. The Cloudflare Worker version uses persistent Durable Object storage and the existing repository's authenticated WebSocket room pattern. Deployment is not part of this prototype delivery.

For Cloudflare local development, install the package's dev dependencies and run `npm run dev:worker` instead.

## Look: Pixel Brawl Arcade

The table looks like a 16-bit fighting game. A canvas draws a scrolling pixel city at dusk. Each monster stands on its own rooftop, the Tokyo City tower sits in the middle, and a Tokyo Bay pier appears while five or six monsters remain. All six engine monsters (Nightjaw, Velvet Moth, Coil King, Moon Ape, Static Ghost and Iron Bloom) have original 20x20 pixel sprites with idle, attack and hurt frames. They hop into Tokyo, flash white when hit, and blink out on a K.O.

Fighting-game HUD panels show each player's health bar (with a delayed red chip), victory points, an energy meter, their wickedness and a row of pixel mini cards for every kept power card and claimed tile. Hovering, focusing or tapping a mini card opens the full card in a floating layer that stays on screen. With five or six players the HUD switches to a compact layout. Below the HUD, a dice strip holds the dice, the rolls left and the roll, resolve and nudge controls. A wickedness track on the right runs from 0 to 10, with a token for each monster and the still-available tiles beside the 3, 6 and 10 thresholds. It stays visible, dimmed and marked OFF, when the expansion is off. The item shop at the bottom shows the three market cards as large pixel cards with Buy, Sweep and End Turn, next to the battle log and the room chat. Yield decisions and wickedness tile choices appear as prompts on the stage.

Every power card and wickedness tile has 16x16 pixel art in `public/cardart.js`, keyed by catalog id. A card without its own entry falls back to an icon for its effect, so a new catalog renders without code changes.

Visual effects are driven by state changes from the server, so every player sees the same show. An attacker dashes across the city to each monster it damages, strikes with a hit-stop and returns. Healing raises green pluses, energy bolts fly from the dice into the energy meter, and stars fly to the VP counter as it ticks up. Bought cards fly to their buyer, swept cards flip out and in, wickedness tokens climb the track, and a K.O. explodes. Fonts are Press Start 2P and Silkscreen from Google Fonts. Chiptune sound is off by default and can be turned on from the table or the landing settings. The nudge plays a bell and shakes the nudged player's screen, with its notice at the bottom right. Reduced-motion preferences and the Animations setting stop the effects.

The art and layout come from `prototypes/5-pixel-brawl-arcade.html`. `public/sprites.js` holds the monster sprites and dice glyphs, `public/cardart.js` holds the card art and card frames, `public/stage.js` draws the city, `public/sound.js` plays the effects, and `public/app.js` renders the table.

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

This version uses one persistent Durable Object per room. `npm run deploy` publishes this game independently. Root release checks passed all 87 selected rules tests and real remote room flows. Local-only server room persistence differs from the hosted Durable Object adapter.
