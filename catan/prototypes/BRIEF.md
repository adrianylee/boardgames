# Catan online: five in-game screen prototypes

Goal: the user is choosing the visual direction for an online Catan (base game, with Seafarers and Cities & Knights as host-selectable options, alone or together). Each prototype is one full in-game screen in its own style, driven by the shared model in `mock.js`. They are throwaway: speed and visual polish matter, code quality does not.

## Files

- Folder: `\\wsl.localhost\ubuntu\home\adria\boardgames\board-games\catan\prototypes\` (WSL `~/boardgames/board-games/catan/prototypes/`).
- Write only your own file `<letter>.html` (plus `<letter>.js` / `<letter>.css` next to it if you want). Do not edit `mock.js`, `BRIEF.md`, other letters' files, or anything else in the repo. If `mock.js` lacks something, work around it inside your file.
- Load the model with `<script src="mock.js"></script>`. Everything else inline, or from CDN only: cdnjs.cloudflare.com, cdn.jsdelivr.net/npm, unpkg.com (pin exact versions, e.g. three@0.160.0). Fonts from Google Fonts only.
- Files written from Windows may come out CRLF; that is fine.
- Do not commit, push or deploy.

## The model (`mock.js`, read it in full first)

`const game = CatanMock.createGame({ seafarers: true, citiesKnights: true })`.
- `game.geo`: `hexes` (x, y in hex units, pointy-top, circumradius 1; terrain forest/pasture/fields/hills/mountains/desert/gold/sea; number; island; corners; edges), `vertices` (id, x, y, land, coast, island), `edges` (id, a, b, x, y, angle, land, sea), `vmap`, `emap`, `harbors` (edge, type, sea hex, x, y), `bounds`.
- `game.state`: opts, turn, phase (`roll`, `main`, `robber`, `bots`), dice, log, buildings{vertexId: {type settlement|city, owner, wall, metropolis}}, roads{edgeId: {owner, kind road|ship}}, knights{vertexId: {owner, level 1-3, active}}, robber, pirate, barbarian {pos, length}, players[] (name, color, res, comm, improvements {trade, politics, science}, progress[], dev[], army, bonusVp).
- Actions: `roll(force?)` (force `{total:7}`, `{event:'ship'}`, `{event:'science', red:1}`), `legal(type)`, `build(type, id)` for road, ship, settlement, city, wall, knight, activate, promote; `moveRobber(hex)`, `movePirate(hex)`, `bankTrade(give, get)`, `bankRate(item)`, `offerTrade(giveObj, getObj)`, `improve(track)`, `playProgress(i)`, `buyDev()`, `playDev(i)`, `barbarianAttack()`, `advanceBarbarians()`, `endTurn()` (async, runs the 3 bots with `game.botDelay` ms pauses), `cheat()` (+2 of everything), `nudge(from, to)`, `reset(opts)`, `vp(pid)`, `handSize`, `handLimit`, `knightStrength(pid?)`, `barbarianStrength()`.
- Events via `game.on(type, fn)`: reset, roll, produce {gains:[{hex, vertex, player, item, kind res|comm, n}]}, phase, build, robber, pirate, steal, discard, barbarian, attack {strength, defense, contrib, success, defenders, losers}, progress, progress-play, improve, trade, offer, dev, dev-play, turn, log, nudge, cheat. `change` fires after every event; `*` gets (type, data).

## What every prototype must show and do

Frame: a 1440×900 page (it is shown in a scaled iframe). Everything fits on that one screen with no page scroll. No 3D character models.

Must be visible on the screen when both expansions are on:
- Board: hexes with numbers (6 and 8 red, pip dots), sea frame, harbors with rates, gold field, three islands, robber, pirate ship.
- Pieces in player colors: roads, ships, settlements, cities, city walls, metropolises, knights at 3 levels, active vs inactive clearly different.
- Your hand: 5 resources and 3 commodities (paper, cloth, coin) with counts and hand limit; progress cards (green science, yellow trade, blue politics) you can click to play.
- City improvement tracks: three tracks of 5 levels each, your level, cost of the next level, metropolis markers.
- Barbarian track: 7 steps, ship position, barbarian strength (cities) vs knight strength.
- Dice: red, yellow and the event die (ship or a coloured city gate).
- 4 player panels: name, color, VP, hand size, progress card count, active knight strength, longest road, defender points; whose turn it is.
- Build bar with costs (road, ship, settlement, city, wall, knight, activate, promote, improvement), trade (bank with your rates, offer to players with their responses), log, end turn.
- A game-options control (for the host) that toggles Seafarers and Cities & Knights and calls `game.reset`. With an expansion off, its UI disappears and the layout still looks deliberate (base mode shows development cards and largest army instead).
- Footer, small, in the options/lobby panel: "Not affiliated with CATAN GmbH. Made using AI assistance. Please support the original creators and buy the game here:" linking to https://www.catan.com/
- Nudge: a nudge button on rival panels. The nudge notification appears bottom-right (never over the board) and the sender's button shows a ×count that resets after 1.5 s.

Must be interactive and animated (the demo is driven through the real model):
- Roll: dice tumble, then resources visibly fly from the producing hexes to the player panels (your cards land in your hand). Commodities fly too.
- Build: click a build button, legal spots highlight on the board, click one to place with an animation. Roads, ships, settlements, cities, walls, knights.
- Robber and pirate: on a 7 (offer a "Roll 7" demo button) choose a hex; the piece moves with an animation and a card is stolen visibly.
- Trading: bank trade and a player offer with visible accept/decline from bots.
- Knights: activate (visible lit state) and promote.
- Barbarian: a "Barbarian ship" demo button rolls the ship face; the ship sails along the track; at the end an attack plays out with a dramatic but short sequence showing strength vs defense and the result (defender or a city pillaged back to a settlement).
- Progress cards: draw animation on a gate roll, play animation.
- End turn: bots take turns visibly (turn indicator moves, their dice roll, their builds appear).
- A small demo strip of buttons (Roll 7, Barbarian ship, Gate roll, +Resources via `cheat`) so a reviewer can trigger everything fast. Keep it tidy and out of the way.

Quality: this is a design-direction pick, so it must look finished and beautiful in its own style, not like a wireframe. Typography, palette, shadows, motion easing all considered. Pieces readable at a glance. Make sure nothing overlaps or clips at 1440×900.

## Verify before you report

Serve the folder and open your page in a browser at 1440×900 (the in-app browser tools `mcp__Claude_Browser__*` are available: `preview_start` with a `url` such as `file:///...` or a local server you start in the background, e.g. `npx http-server` from the folder via `cmd /c "pushd \\wsl.localhost\ubuntu\home\adria\boardgames\board-games\catan\prototypes && npx -y http-server -p <port> -c-1"`; pick a port 8960 to 8969 by your letter, A=8961 ... E=8965). Check the console for errors, drive roll, build, robber, trade, knight, barbarian attack, options toggle (all four combinations) and end turn, and take screenshots. Fix what looks wrong. Report: file path, what you verified, anything not working.
