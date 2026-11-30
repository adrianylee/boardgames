# Heat prototypes: shared brief

Goal: four throwaway, single-file looks for an online version of Heat: Pedal to the Metal, so the user can pick a
direction. Each is a solo race: seat 0 is the human, the rest are bots. Each must be as interactive and animated as
possible. All four play the same rules through `heat.js` in this folder. Never re-implement rules in a page.

Rules source: the base rules booklet (no Garage or Legends modules). `heat.js` already encodes them. Use original art
only. Do not copy the published game's illustrations, logo, or card art. Calling it "Heat" in the title is fine.

## Running

`node serve.mjs` in this folder serves on http://localhost:8961 (index.html links all four). Pages load the engine
with `<script type="module">` and `import * as H from './heat.js'`. CDN libraries are fine (three.js via an import map
pinned to a version, Google Fonts). No build step.

## Engine API (`heat.js`)

- `createRace({players = 4, laps = 1, seed, humans = 1})` returns `state`. Offer 2 to 6 players and 1 or 2 laps.
- `state.cars[seat]`: `{seat, name, color, bot, pos, spot, gear, hand, deck, discard, engine, play, finished, place}`.
  `pos` is a space index. It is negative on the starting grid and keeps counting past `track.length` on lap 2.
  `spot` 0 is the race-line side of the space, 1 is the outside. `engine` is the array of Heat cards still available.
- `state.track`: `{length, corners, at(d), spacePose(space, spot), bounds}`. One space is one unit. `at(d)` gives
  `{x, y, angle}` on the centreline at distance `d` (wraps). `spacePose(pos, spot)` gives where a car sits.
  `corners[i]`: `{line, limit, name, turn}`. The corner line sits between space `line - 1` and `line`. `turn` is
  signed degrees (positive is a left turn). `bounds` is `{minX, maxX, minY, maxY}`. Start/finish line is at distance 0.
- Cards: `{id, kind, value}` with kind `speed` (1 to 4), `upgrade` (0 or 5), `stress`, `heat`. Helpers `isSpeed`,
  `playable` (not heat), `discardable` (speed or upgrade only).
- `legal(state)` lists who must act: `[{seat, kind}]`, kind is `plan`, `react`, `slip` or `discard`. In the plan
  phase every unfinished car appears; later phases have exactly one entry (the resolving car).
- `planOptions(state, seat)` gives `{gears: [{gear, heatCost}], hand, playableCount}`. Shifting two gears costs 1 Heat.
  The number of cards played equals the gear. If `playableCount < gear` the hand is cluttered: send `cards: []` and the
  engine fills with Heat and the car does not move.
- `reactOptions(state)` for the resolving car: `{cooldown, canBoost, adrenaline, speed, corner}`.
  `cooldown` is how many Heat cards in hand may return to the engine (1st gear 3, 2nd gear 1, +1 with adrenaline).
  Boost pays 1 Heat and flips cards until a speed card, adding its value. Adrenaline (+1 space) applies automatically.
- `canSlipstream(state, car)`.
- `act(state, action)` applies one action and returns an array of events. Actions:
  `{type:'plan', seat, gear, cards:[ids]}`, `{type:'react', seat, cooldown:n, boost:bool}`,
  `{type:'slip', seat, take:bool}`, `{type:'discard', seat, cards:[ids]}`.
- `botAction(state, seat)` returns the bot's action for the pending decision.
- `standings(state)`, `lapOf(state, car)`, `nextCorner(state, pos)` gives `{...corner, abs}` (the next corner line
  ahead of `pos`, absolute), `COOLDOWN_BY_GEAR`, `HAND_SIZE`.

Event types (all carry `seat` where it applies): `shift {from,to}`, `heat {n, reason}` (reason: double shift, boost,
corner), `planned {count}`, `resolve {order}`, `turn`, `reveal {cards}`, `flip {card, kept, reason}` (stress or boost
flips), `speed {speed}`, `move {from, fromSpot, to, spot, reason, blocked}` (reason: speed, adrenaline, boost,
slipstream), `adrenaline`, `cooldown {n}`, `boost {value}`, `slipstream`, `corner {corner, speed, over}`,
`spinout {corner, from, to, spot, stress}`, `cluttered`, `discard {n}`, `reshuffle`, `draw {n}`, `cross`,
`finish {place}`, `round {round}`, `over {order}`.

## Driving the page

Keep one async event queue and animate events one at a time with awaits. A good loop:

1. At the start of each round, have every bot `plan` first (they plan simultaneously anyway, show them as face-down
   cards sliding into their play area), then let the human pick gear and cards.
2. After the human's plan, resolution starts. While `legal(state)[0]` is a bot, apply `botAction` and animate its
   events. When the human must `react`, `slip` or `discard`, show controls for exactly that decision.
3. When the human has finished, offer "skip to results" that runs the bots without animation.

Show the human, at all times: gear, hand, engine Heat count, the next corner's limit and distance, lap, position, and
what the cards selected would do (speed total range, and the Heat the next corner would cost). Show the round's step
list (Shift, Play, Reveal and Move, Adrenaline, React, Slipstream, Check Corner, Discard, Replenish) with the current
step lit. A short "How to play" overlay. A podium at the end with confetti, and Rematch.

Animation wish list: cars driving along the track path (interpolate `at(d)` space by space, not a straight jump),
card deal, flip and play animations, the stress flip reveal, Heat cards flying from the engine to the discard, a
spin-out (car spins and slides back), slipstream draft lines, corner limit signs that flash when exceeded, gear lever
moves, camera or view following the acting car, finish flag.

Verify before you report: serve the folder, open your page, play at least one full race, and confirm the browser
console has no errors. Report what you verified and anything left rough.
