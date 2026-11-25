# Voidwake online: five in-game screen prototypes

Goal: the user is choosing the visual direction for **Voidwake**, an online space strategy card game for 2 to 4 players. It plays exactly like a trick-taking-driven space conquest game (lead / surpass / pivot / copy action cards, initiative, declared ambitions scored at chapter end, battle dice, a court of cards you place envoys on), but every name, card text and piece of art is original. Each prototype is one full in-game screen in its own style, driven by the shared model in `mock.js`. They are throwaway: speed and visual polish matter, code quality does not.

Do NOT use the names "Arcs", "the Reach", "Leder", "Buried Giant", or the original card names, and do not imitate the original game's painted art style or logo. Everything must be our own.

## Vocabulary (use these words on screen)

| Concept | On screen |
|---|---|
| Power / points | **Renown** (target: 27 with 4 players, 30 with 3, 33 with 2) |
| Chapter | Chapter (game lasts up to 5) |
| Action card suits | **Governance** (Tax / Repair / Influence), **Warfare** (Battle / Move / Secure), **Industry** (Build / Repair), **Transit** (Move / Influence) |
| Resources | **Alloy, Fuel, Arms, Artifact, Psi** (planet types match) |
| Ambitions | **Magnate** (alloy+fuel), **Despot** (captives), **Conqueror** (trophies), **Curator** (artifacts), **Seer** (psi) |
| Court | **The Council** (row of 3-4 face-up cards); its cards are **Syndicate** cards (have a resource suit and raid cost) and **Signal** cards (one-shot) |
| Agents | **Envoys** |
| Leaders / Lore | **Leaders** / **Legacies** (optional mode, host toggle) |
| Outrage | **Infamy** |
| Catapult move | **Slipstream** |
| Clusters | **Sectors** (6, each = 1 gate + 3 planets); out-of-play sectors are dimmed/covered |
| Battle dice | **Skirmish**, **Assault**, **Raid** |
| Pieces | ships (fresh upright / damaged tipped), cities, starports (fresh / damaged flipped), envoys |

## Files

- Folder: `/home/user/boardgames/voidwake/prototypes/`.
- Write only your own file `<letter>.html` (plus `<letter>.js` / `<letter>.css` / assets prefixed `<letter>-` if you want). Do not edit `mock.js`, `BRIEF.md`, `index.html`, other letters' files, or anything else in the repo. If `mock.js` lacks something, work around it inside your file.
- Load the model with `<script src="mock.js"></script>`. Everything else inline, or from CDN only: unpkg.com, cdn.jsdelivr.net/npm, cdnjs.cloudflare.com (pin exact versions; for three.js use exactly `https://unpkg.com/three@0.160.0/build/three.module.js` and `https://unpkg.com/three@0.160.0/examples/jsm/` via an importmap). Fonts from Google Fonts only. All art must be made by you: inline SVG, CSS, canvas, or three.js geometry. No external images.
- Do not commit, push or deploy.

## The model (`mock.js`, read it in full first)

`const game = VoidMock.createGame({ players: 4, leaders: true })`. Constants on `VoidMock`: `RES`, `RES_INFO` (name, color, glyph), `SUITS` (name, color, actions), `AMBITIONS`, `COLORS`, `DICE`, `COURT`, `LEADERS`, `LEGACIES`.

- `game.map`: `systems` (id like `g3` or `3b`, kind gate|planet, sector 1-6, type (planets), slots 1-2, angle in degrees, r, x/y in unit coords around a centre at 0,0 with radius about 0.9, adj[]), `sectors` (id, angle, gate, planets, out), `byId`, `center`. The real map is a ring of 6 wedge sectors around an empty core; gates sit on the inner ring, planets on the outer ring. You may lay the systems out however suits your style as long as adjacency reads clearly.
- `game.state`: chapter, round, initiative (pid), seized, phase (`lead`|`follow`), turn (pid), lead (played entry), played[] ({pid, card, mode lead|surpass|pivot|copy, faceDown, seizeCard}), zero (lead number covered after declaring), acting ({pid, suit, actions, pips}), players[] (id, name, color, colorName, bot, renown, res[] (resource ids, held in slots), slots (open resource slots, max 6), citiesLeft, starportsLeft, shipsLeft, envoys, trophies[], captives[], infamy[], cards[] (syndicate cards owned), hand[] (action cards {id, suit, n 1-7, pips, ambition}), handCount, leader, legacies[]), pieces {systemId: {ships: {pid: {fresh, damaged}}, buildings: [{owner, kind city|starport, damaged}]}}, court[] ({card, envoys {pid: n}}), ambitions {ambition: [markers {hi, lo, flipped}]}, markers (available), dice (last battle report), log[], winAt.
- Card play: `canPlay(pid, card, mode)`, `playCard(pid, cardId, mode, {declare: true|ambitionId, seize: true})`. After playing, `state.acting.pips` actions remain from `state.acting.actions`.
- Actions (spend a pip): `legal(type)` for build|ship|move|battle|tax|repair|influence|secure (returns system ids, or council indexes), `moveTargets(from)`, `build('city'|'starport'|'ship', sys)`, `move(from, to, n)`, `tax(sys)`, `repair(sys)`, `influence(i)`, `secure(i)`, `battle(sys, defenderPid, {skirmish, assault, raid})` returns a report {roll[{type, face[symbols]}], selfHits, intercept, hits, bhits, keys, destroyed, stolen}. Dice symbols: hit, self, intercept, bhit, key.
- Flow: `endTurn()` (async; bots take their turns with `game.botDelay` ms pauses; returns when it is your turn again or the round ends; a new round led by a bot runs automatically), `pass()`, `endChapter()` (scores ambitions, emits `score`), `controller(sys)`, `ambitionCounts(amb)`, `turnOrder()`, `pipsLeft()`, `reset(opts)`.
- Demo helpers: `game.demo.battle()`, `game.demo.score()`, `game.demo.cheat()`, `game.demo.nudge(from, to)`.
- Events via `game.on(type, fn)`: reset, log, play, seize, declare, build, move, tax, repair, influence, secure, battle, turn, turn-end, round-end, score, chapter, cheat, nudge. `change` fires after every event; `*` gets (type, data).

## What every prototype must show and do

Frame: a 1440×900 page (shown in a scaled iframe). Everything fits on that one screen with no page scroll.

Visible on screen (4 players, leaders on):
- The map: 6 sectors in a ring, each with a gate and 3 planets; planet type (resource icon + colour), building slots (1-2) with cities/starports in player colours, ships in player colours with fresh vs damaged clearly different and counts readable, controller of a system hinted, out-of-play sectors visibly covered when players < 4.
- Action hand (6 cards): suit colour + name, number 1-7, pips, the ambition it can declare, its actions. Clear affordances for Lead / Surpass / Pivot / Copy, with illegal ones disabled, plus Declare ambition and Seize initiative options.
- The trick area: lead card (with the zero marker when declared) and the cards played this round (face-down copies shown as backs), whose turn it is, initiative marker (and seized state).
- Pips remaining and the available actions this turn as buttons; legal targets highlight on the map/council when an action is chosen.
- The Council: 3-4 cards with envoys stacked in player colours; secure affordance when you lead it.
- Ambitions board: the 5 ambitions, markers placed on declared ones (hi/lo values), available markers, and a live standings preview (who is first/second right now).
- Renown track to the win target, chapter track 1-5.
- 4 player panels: name, colour, renown, cards in hand, resource slots (filled / empty / locked), envoys left, trophies, captives, infamy, syndicate cards, leader + legacy names (when leaders on); whose turn; a Nudge button on rivals.
- Your board: resource slots, cities left (building cities opens slots), trophies/captives boxes, leader and legacy card text.
- Battle: dice pickers (skirmish / assault / raid up to ship count), roll animation with the face symbols, then the result applied to the map (damage tips, destruction, trophies, stolen resources).
- Log, and a host Game options control: players 2/3/4 (calls `game.reset({players})`, out-of-play sectors appear), Leaders & Legacies on/off, a Randomize setup button (can just call reset with a new seed).
- Nudge: the notification appears bottom-right (never over the map) and the sender's button shows a ×count that resets after 1.5 s.
- A small tidy demo strip: Battle, Score chapter, +Resources, Nudge.

Interactive and animated (through the real model):
- Play a card: it flies from the hand to the trick area; declaring places a marker on the ambitions board with an animation.
- Move: choose a source, see targets (including Slipstream chains), ships glide along the route.
- Build / tax / repair / influence / secure each give visible feedback (pieces drop in, resource token flies to your slots, envoy flies to a council card, secured card flies to your board).
- Battle: dice tumble, symbols resolve in order, pieces tip or explode.
- End turn: bots take their turns visibly (turn indicator moves, their cards land in the trick area, their pieces move).
- Round end: initiative marker travels to the new holder.
- Score chapter: a short, satisfying scoring sequence (renown markers advance).

Quality: this is a design-direction pick, so it must look finished and beautiful in its own style, not like a wireframe. Typography, palette, shadows, motion easing all considered. Pieces readable at a glance. Nothing overlaps or clips at 1440×900.

## Verify before you report

The container blocks CDNs, so use the helper, which serves three.js from a local copy and prints console errors:

```
cd /home/user/boardgames/voidwake/prototypes
node /tmp/claude-0/-home-user/61539a78-b138-5e31-bcbf-b4f26040d08a/scratchpad/tools/shot.mjs <letter>.html /tmp/claude-0/-home-user/61539a78-b138-5e31-bcbf-b4f26040d08a/scratchpad/shots/<letter>-1.png [steps.js]
```

`steps.js` is an optional file whose body runs as an async function in the page (e.g. click buttons, `await new Promise(r=>setTimeout(r,800))`, return a string to print). Env `WAIT` / `AFTER` set the waits in ms. Google Fonts may not load in the container, so judge typography with that in mind. Look at the screenshots with the Read tool. Drive: playing a lead card with a declare, a move with slipstream, build, tax, influence + secure, a battle, end turn with bots, chapter scoring, the 2/3/4 players toggle and leaders off. Fix what looks wrong. Report: file path, what you verified, anything not working, and paths of 2 screenshots.
