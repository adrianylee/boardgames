# Carcassonne: four play-surface prototypes

Goal: the user is choosing how an online Carcassonne should look and feel before the real build. It must play with any combination of the three big-box expansions (Inns & Cathedrals, Traders & Builders, Dragon & Fairy), from none to all, plus the River and Abbot mini-expansions. The board is an infinite canvas that grows as tiles land, with smooth zoom. Four prototypes, each visually AND interactively distinct, all driven by the same tested rules core. They are throwaway prototypes, but they must look polished and be fully playable.

## Files

- Folder: `\\wsl.localhost\ubuntu\home\adria\boardgames\board-games\carcassonne\prototypes\` (WSL `~/boardgames/board-games/carcassonne/prototypes/`).
- Write only your own folder `<letter>/` (`a/`, `b/`, `c/` or `d/`) with an `index.html` and any `.js`/`.css` beside it. Do not edit `../core/`, this brief, `index.html` in the prototypes folder, other letters, or anything else in the repo. If the core lacks something, work around it in your own files and say so in your report.
- Load the core as ES modules: `<script type="module">import { Game, COLORS, DIRS } from '../../core/engine.js'; import { TILES, EXPANSIONS, MINIS, GOODS } from '../../core/tiles.js'; import { tileShapes } from '../../core/shapes.js';`
- CDN scripts only from cdnjs.cloudflare.com, cdn.jsdelivr.net/npm or unpkg.com with exact versions; fonts from Google Fonts only. No images from the web. Draw all art yourself (canvas, SVG, CSS). Never imitate the publisher's tile art; original style only. 2D only, no three.js.
- Files written from Windows may come out CRLF. That is fine.
- Do not commit, push or deploy.
- Served at `http://localhost:8991/prototypes/<letter>/` by `carcassonne/serve.mjs` (already running, started by the parent session). Do not start another server on 8991.

## The core (read `core/engine.js`, `core/tiles.js`, `core/shapes.js` in full first)

- `new Game({ players: [{ name, color?, bot? }, ...], exp: { inns, traders, dragon, river, abbot }, seed? })`. 2 to 6 players. `COLORS[i].hex` gives default colours.
- State: `g.tiles` (Map "x,y" -> `{ id, x, y, rot }`), `g.order`, `g.figures` (`{ id, owner, kind: meeple|large|abbot|builder|pig, x, y, f, attach? }`; builder/pig `attach` to a meeple id), `g.players[i]` (`name, color, score, supply{meeple,large,abbot,builder,pig}, goods{chicken,grain,cloth}, bot`), `g.current`, `g.phase`, `g.tile` (id in hand), `g.tilesLeft`, `g.lastPlaced` (`{x,y,rot,cells}`), `g.dragon` (`{x,y,dir}` or null), `g.dragonOwner`, `g.fairy` (figure id or null), `g.builderAtStack`, `g.extraTurn`, `g.log`.
- Phases and the calls that advance them:
  - `place`: `g.legalPlacements()` -> `[{x,y,rot,cells}]`; `g.rotations(x,y)`; `g.fits(id,x,y,rot)`; `g.placeTile(x,y,rot)`. Two-cell tiles (Dragon & Fairy double lake) have `TILES[id].pair`; `cells` lists both cells.
  - `meeple`: `g.meepleOptions()` -> `[{x,y,f,kind,type,portal,builder,pig}]` plus maybe `{kind:'abbotReturn'}`; `g.placeMeeple(opt | null, { builder: bool, pig: bool })`. `portal: true` options are on OTHER tiles (magic portal).
  - `dragonOrient`: `g.dragonOptions()` -> directions 0..3 (N,E,S,W); `g.orientDragon(dir)`.
  - `dragonReturn`: `g.hoardTiles()`; `g.returnDragon(x,y)`.
  - `fairy`: `g.fairyOptions()` -> figures; `g.placeFairy(figId | null)`.
  - `over`: final scores applied.
  - `g.autoStep()` makes one bot decision for whatever phase it is in. Run it on a timer for bot players and for an "auto-play" toggle.
- `g.takeEvents()` drains events since the last call: `draw`, `place`, `meeple`, `score {feature, cells:["x,y"], points, players, final}`, `goods`, `dragonMove {path, removed}`, `dragonPlace`, `fairy`, `fairyScare`, `builder`, `discard`, `turn {extra}`, `over`. Most carry a `text` for a log. Drive animations from these.
- `g.analyze()` -> `{ feats: Map(root -> {type, cells:Set, complete, shields, ...}), rootOf(x,y,f) }` to highlight a whole feature.
- `tileShapes(id, rot)` gives the tile's geometry in unit coords (0..1, y down), already rotated: `cities[{poly, shield, cathedral, goods, anchor}]`, `roads[{lines, inn, end, internal, anchor}]`, `rivers[...]`, `fields[{anchor}]`, `center {type: monastery|garden}`, `flags {hoard, dragon, portal, tunnel}`, `anchors[featureIndex]` (where a figure on that feature stands). Fill the tile with field colour, then rivers, cities, roads, then centre art. You may restyle freely (wobbly ink, paper cutout, flat vector) but keep features readable.
- `TILES[id].exp` tells you which set a tile comes from. Mark expansion tiles subtly (a small icon in a corner).

## Every prototype must have

1. A setup screen or drawer: 2-6 players, each human or bot; toggles for the 3 expansions and the 2 minis; Start. Default: 2 players (you + 1 bot), all expansions on.
2. An infinite canvas: drag to pan in any direction (mouse and touch), no edges, the map grows as tiles land. Smooth zoom with mouse wheel (zoom toward the cursor), two-finger pinch, and +/- buttons, plus a "recentre/fit" button. Zoom range roughly 0.2x to 3x, eased, never jumpy.
3. The current tile shown large in a preview, with rotate buttons (and a keyboard key). Legal placements highlighted on the board. Hover/ghost preview of the tile on the board before committing, showing only rotations that fit there.
4. Meeple placement after a tile: show each legal spot (from `meepleOptions`) on the tile as a clickable marker, a choice of figure kind (meeple / large / abbot) when more than one applies, builder and pig attach toggles when offered, portal targets on other tiles, recall-abbot, and Skip.
5. Dragon & Fairy UI: dragon figure on the board, direction picker arrows for `dragonOrient`, hoard picker for `dragonReturn`, fairy picker, animated dragon walk along `dragonMove.path` with eaten figures popping off.
6. Animated scoring: highlight the scored feature's cells, float the points from the feature to the player's score, tick the score up. Final scoring screen with a breakdown and winner.
7. HUD: players with colour, score, supply counts (meeples, large, abbot, builder, pig), goods tokens, whose turn it is, tiles left, and a short log.
8. Bots play their turns automatically with short delays so the human can follow; an auto-play toggle for the human seat too.
9. Footer line, small and tasteful: `Not affiliated with Hans im Glück / Z-Man Games. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://www.zmangames.com/game/carcassonne/" target="_blank" rel="noopener">Carcassonne at Z-Man Games</a>`
10. A small corner label naming the prototype, e.g. `A · Ink Atlas`.
11. Performance: a full game reaches ~180 tiles with everything on. Keep rendering smooth: cache each tile's art (offscreen canvas per id+rot, or SVG `<symbol>`/`<use>`), render only what is visible, and do not call `legalPlacements()` every frame (compute once per phase change).
12. Fits one viewport (`html,body{height:100%;margin:0;overflow:hidden}`), good at 1440x900 and usable down to ~390px wide.

## Your direction

Your parent message names your letter and direction. Make it look like its own product, not a reskin of the others.

## Verify before reporting

Open `http://localhost:8991/prototypes/<letter>/` in the built-in browser (`mcp__Claude_Browser__preview_start` with `url`). Check the console has no errors. Play several turns by hand (place, rotate, meeple, skip), with all expansions on and then with all off. Zoom with the buttons and pan. Let auto-play run to the end of a game at least once (speed it up if needed) and confirm the final screen. Take one screenshot. Report: the URL, what you verified, anything that is still rough, and any core gap you worked around.
