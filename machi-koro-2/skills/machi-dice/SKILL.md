---
name: machi-dice
description: "Use when a browser game needs rolling dice, a dice tray, a dice-throw animation or synced multiplayer dice, or when the user asks for \"the Machi Koro dice\". Reproduces the Machi Koro 2 dice: a seeded hand-written throw simulation driving Web Animations, a WebGL ray-marched rounded cube with pips, server-authoritative results and late-joiner sync. No physics or 3D library."
---

# Machi Koro 2 dice

There is no physics engine and no three.js in the dice. The server rolls the numbers first. The client runs a small hand-written 2D-plus-height simulation (100 samples, seeded from the server) to build Web Animations API keyframes for position, spin and shadow. A shared WebGL context ray-marches a signed-distance rounded cube, reading the rotation straight out of a hidden CSS 3D cube's computed transform, and copies the image into each die's own 2D canvas. The spin always ends on whole turns, so the rolled face points at the viewer when the die stops. A flat CSS die then cross-fades in at the same size and place.

## What the player sees

The throw duration is random per roll, between 3000 and 5000 ms (`3000 + Math.floor(Math.random() * 2001)`, server side). Call it `D`. The simulation has 100 samples spread over `D`, so one sample is 30 to 50 ms.

1. **Choose and throw (active player only).** Under the turn heading are two small toggle buttons drawn as SVG dice glyphs (one die, two dice) and a primary button labelled "Click to throw die". Choosing a count is sent to the server (`dice-select`) so other players see the odds table switch. Clicking throw sends `{ type: 'roll', dice }`, disables the controls and changes the label to "Throwing…" for up to 2500 ms.
2. **Entry, t = 0.** The die (76 x 76 px) appears at a random point on one of the four edges of the Market panel. That panel is the dice tray. It starts tilted (rotateX 38°, rotateY -26°, rotateZ 16°) and lifted 23 to 37 px toward the viewer, so it looks bigger and higher up. With two dice, die 0 is pink and die 1 is green. A single die is pink or green at random.
3. **Flight and tumble.** The die flies inward at 3.6 to 5.9 % of the tray width or height per sample. It arcs up and drops under gravity. It turns 3 full turns about X, 2 about Y and 1 about Z, in a random direction for X and Y. The spin's progress follows a simulated angular speed, so it spins fast in the air and slows hard on each landing. The soft table shadow stays on the table and grows and fades as the die rises (scale up to about 1.3, opacity down to 0.3).
4. **Bounces.** On each touchdown that is faster than 2.6 units per sample, the die bounces back up at 44 % of its fall speed, and loses 22 % of its travel speed and 26 % of its spin. When it reaches a tray edge (32 px inside the panel border), it reflects off the wall at 62 % speed with 15 % of its spin lost. On the table it slides and slows by 11 % per sample.
5. **Settle, t = D.** The die stops. Its rotation is now exactly whole turns, so the rolled number faces the viewer, sitting half a die deep so the top face is at the table plane. About 100 ms after `D` (the server's `resolution.at`), the game moves on to the red-card stage.
6. **Flat swap, D to D + 250 ms.** A flat CSS face (rounded square, CSS-grid pips) fades in over the 3D die in 250 ms ease-out. The 3D canvas and cube are hidden after that 250 ms, so there is no pop.
7. **Result highlight, D + about 100 ms.** Once the server leaves the `roll` stage, the turn panel shows "Rolled 3 + 5 = 8" (or "Rolled 4" with one die). The odds tables highlight the rolled total's column header and the cell for that total and dice count in `--highlight` colours. Nothing glows on the die itself.
8. **Rest and fade.** The flat dice stay on the market for `DICE_REST_MS` = 7000 ms, then fade out over 600 ms together with their shadows. They are gone at `D + 7600` ms.

Sound. Six short triangle-wave clacks (210, 155, 230, 160, 260 and 180 Hz) at 0, 0.20, 0.39, 0.75, 1.08 and 1.34 s, with every offset scaled by `D / 1650`. The clacks therefore spread across the whole throw.

Reduced motion (`prefers-reduced-motion: reduce`). The die is placed at its resting spot with its final rotation at once, `settled` is set immediately, the flat face appears with no transition, and the rAF repaint loop runs only once.

Late joiners and slow clients. Every animation is seeked to the roll's true age, so a player who reconnects at 2 s sees the die mid-air at the same spot as everyone else.

Several rolls in quick succession. `DiceBoard` keeps a list keyed by `rollVersion` and keeps an older roll on screen until its own 7.6 s fade ends.

## Build it

**Minimal file set** (React, no other runtime dependencies):

1. `dieRenderer.ts`. Copy as is. It is framework-free and exports `drawDie` and `DIE_CANVAS_SCALE`.
2. `Dice.tsx`. Copy `pips`, `faces`, `Pips`, `dieFaces`, `Die`, `seeded`, `throwFrames`, `rollAge`, `DiceBoard` and `RolledDice`. `DiceTray` and `DiceGlyph` are optional UI. Replace the `GameView` import with a small type of your own, and define `DICE_REST_MS` locally.
3. The CSS block "Dice" (`style.css` lines 505 to 541) plus the reduced-motion line. It needs `--radius-xl` (16 px here) or a literal value.
4. On the server, or the host in a peer game, per roll: `{ dice: number[], rollVersion: number, dicePresentation: { startedAt: Date.now(), duration: 3000 + rand(0..2000), seed: rand32() }, dieColors?: ('pink'|'green')[], serverNow: Date.now() }`. Hold game resolution until `startedAt + duration`.
5. Mount `<DiceBoard game={view} />` inside any `position: relative` element. That element becomes the tray.

To carry over:

- More colours: add `[data-die-color="..."]` rules with `--die-base` and `--die-pip` as 6-digit hex. The shader's `rgb()` parses only `#rrggbb`.
- A different die size: change `--die-size` (76 px). The shader is size-independent.
- Single-player or offline: set `serverNow` to `undefined` and use `startedAt = Date.now()`.

**Interface the components read** (from `GameView`): `dice: number[] | null`, `rollVersion?: number`, `dicePresentation?: { startedAt: number; duration: number; seed: number }`, `serverNow?: number`, `dieColors?: ('pink' | 'green')[]`.

**Prompt to recreate it.**

> Build reusable dice for a browser board game in React + TypeScript with no physics or 3D library. The server (or host) rolls the values and broadcasts `{ dice, rollVersion, dicePresentation: { startedAt, duration (3 to 5 s random), seed (uint32) }, serverNow }`. Each client overlays the play area with a `perspective: 850px` layer clipped to the panel's rounded corners. For each die, run a seeded (LCG) 100-step hand-written simulation. The die enters from a random tray edge, lifts and falls under gravity, bounces off the floor and the tray walls with restitution and friction, and slows its spin with the speed. Turn the samples into Web Animations API keyframes for position (`translate3d(x, y - lift*0.4, lift)`), a separate table shadow (scale and fade with height), and rotation that ends on whole turns (±1080° X, ±720° Y, 360° Z) so the rolled value, placed on the front face, faces the viewer at rest. Seek every animation to `(serverNow - startedAt) + (now - receivedAt)` so all clients match, including late joiners. Render the die by ray-marching a rounded-box SDF (corner radius 17 % of the side) in one shared off-screen WebGL canvas, 2x supersampled. Read the 3x3 rotation each frame from a hidden CSS 3D cube's computed transform, draw standard pip layouts per face (opposites sum to 7), and use one directional light normalised so a face pointing at the viewer keeps its exact base colour. Copy the result into a per-die 2D canvas at 175 % of the die size. Fall back to the visible CSS cube when WebGL fails. When it lands, cross-fade in 250 ms to a flat CSS die face at the same size and spot, keep it for 7 s, then fade it over 600 ms. Colours: pink `#ff69ae` with pips `#30203a`, green `#14864d` with pips `#fff8ee`; two dice are pink and green. Respect `prefers-reduced-motion` by jumping to the resting state. Hold game resolution until the dice land, and only then show the total.

## Reference

`references/guide.md` holds everything else: rendering details (geometry, materials, lighting, colours), every physics constant with its source line, and the complete verbatim code. That means `dieRenderer.ts` and `Dice.tsx` in full, the CSS dice block, and the server roll, timing and sound code. Copy the code from there rather than rewriting it. The live source is `~/boardgames/board-games/machi-koro-2/src/client/`. Known gaps: two dice have no die-to-die collision, and the server's `throwMotion` field is never used by the client.
