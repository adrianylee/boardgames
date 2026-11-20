# Ra style reference

Source: `board-games/ra/public/`. Paths below are relative to `public/` unless they start with `src/` or `prototypes/`. Three themes ship, listed in `themes/index.json`. **Diorama** is the default (first entry). **Painted Papyrus** is the base `style.css` with no extra stylesheet. **Basalt** is a dark sample. `themes.js` sets `<html data-theme="…">` and swaps in `/themes/<id>/theme.css` after `style.css`. A theme only overrides custom properties and a few chrome rules. The layout is shared.

## 1. Identity

**Diorama (default).** The screen is a sun-baked tabletop diorama at golden hour. Every card-like piece is a thick limestone or turf slab sitting on an earth layer, and every tile is a tiny animated low-poly isometric scene (a barque rocking, reeds swaying, a sun spinning). Below the table sit low-poly dunes under a warm sky gradient. You recognise it by the stacked brown "slab" drop shadows, gradient buttons with no borders, and flat-shaded SVG miniatures that move.

**Painted Papyrus.** A sheet of dotted papyrus with a painted Egyptian frieze along the top: flat icons on arched "tombstone" tiles, heavy maroon outlines, teal, red and gold. It looks like the rulebook, with chunky 3-4px borders and solid offset shadows.

**Basalt.** The Papyrus layout on a dark slate. Cream ink, teal, ochre and brick-red accents.

## 2. Tokens

### Colour variables

Base / Papyrus, `style.css:5-16`:

| Var | Hex | Role |
|---|---|---|
| `--paper` | `#f6ebc9` | page background, log background |
| `--paper2` | `#efdfb1` | zones, inactive tabs, `.mid` auction band |
| `--card` | `#fffaf0` | cards, buttons, modal |
| `--ink` | `#3a2a1a` | body text, tile outline |
| `--muted` | `#7a6548` | secondary text, labels |
| `--line` | `#c9a55a` | hairline borders, ghost slots |
| `--teal` / `--teal-d` | `#12897b` / `#0b5f57` | primary button, room tag, focus ring, selected tab |
| `--red` | `#c9382c` | logo letters, headings, Ra/disaster |
| `--orange` (= `--gold`) | `#e8960f` | logo plate, current epoch, highlights |
| `--maroon` | `#7d1d22` | outlines, button shadows, frame border, `theme-color` meta |
| `--board` / `--board2` | `#1b2a6b` / `#2a3f95` | Ra track gradient (night blue) |
| `--sun` / `--sun-d` | `#f6a623` / `#9a5a00` | sun disks |
| `--pos` / `--neg` / `--zero` | `#1f7a46` / `#c9382c` / `#a99d84` | score deltas |
| `--ta` | `.75` | tile aspect (w/h) |
| `--frieze` | `16px` | top frieze height |

Tile families (bg / ink), `style.css:11-13`: pharaoh `#cfe9c0`/`#1f6a3a`, nile `#cfe8f7`/`#1f6fa8`, flood `#8cc7ee`/`#0f4f85`, gold `#ffe58a`/`#b27a00`, god `#ffd3a3`/`#b4480e`, civ `#f3ead2`/`#6a4a22`, mon `#3b2a7a`/`#f3c14a`, dis `#c9382c`/`#fff`, ra `#c9382c`/`#ffd98a`, trader `#bfe6df`/`#0b5f57`.

Diorama overrides, `themes/diorama/theme.css:22-33`:

```css
:root[data-theme="diorama"] {
  --dz-beat: 3.2s;
  --t-ra:#2a1d4f; --t-ra-ink:#ffd98a;
  --ta:.97;
  --paper:#f3e2bd; --paper2:#ecd5a6; --card:#fcf3df; --ink:#3b2412; --muted:#86633c; --line:#cfa868;
  --teal:#2f6fb0; --teal-d:#1d4a80; --red:#c9382c; --orange:#f2a24a; --maroon:#6a3f1e; --board:#4f9fd8; --board2:#2f6fb0;
  --earth:#8a5a2b; --earth-d:#5a3a1c; --sand:#e3c088; --lapis:#2f5fb3; --goldc:#f2b632;
  --pos:#1d8a45; --neg:#c9382c; --zero:#a8987a;
  --slab:0 6px 0 var(--earth), 0 7px 0 var(--earth-d), 0 14px 22px rgba(70,35,8,.2);
}
```

In Diorama "teal" is really Nile blue (`#2f6fb0`) and "maroon" is a warm umber (`#6a3f1e`). Secondary shadow tones used throughout: `#b08a50` (button lip), `#13325a` (blue button base), `#a86206` (gold base), `#8a2018`/`#5a1208` (red), `#b4600e`/`#6a3606` (orange).

Diorama 3D palette, `themes/diorama/art.js:9-14`:

```js
const C = { earth:"#7a4f2a", sand:"#e3c088", stone:"#d9a35f", lime:"#efe3c6", gold:"#f2b632", lapis:"#2f5fb3",
  skin:"#a8693c", linen:"#f4ecd8", wood:"#9a6a3c", reed:"#6aa84f", water:"#4aa3dc", red:"#c9382c", ink:"#2a1608" };
const SLAB = { ra:"#d24a32", pharaoh:"#7fbf5e", nile:"#5fb4e6", flood:"#3a86d4", gold:"#f7dd8a", god:"#f2a24a",
  civ:"#efdcb0", mon:"#4b3b8f", dis:"#c9382c", trader:"#59bfae" };
```

Zone turf tints `--zc` (`theme.css:92-94`): pharaoh `#7fbf5e`, river `#5fb4e6`, sun `#f7c548`, gods `#f2a24a`, gold `#f7dd8a`, civ `#e3c088`, mon `#8b7fd0`, trade `#59bfae`.

Basalt, `themes/basalt/theme.css:3-7`: `--paper:#23262d; --paper2:#3a3f4a; --card:#2e323b; --ink:#efe8d8; --muted:#a7a08f; --line:#5a606e; --teal:#4fb3a5; --teal-d:#7fd6c9; --red:#d9604f; --orange:#d9a441; --maroon:#11131a; --board:#15171d; --board2:#262a33; --t-civ:#e9e2d0; --t-civ-ink:#4a3a1c`. Inputs, chips, lobby rows and icon buttons get `#3a3f4a`, outlines become `#11131a`, scores turn `--orange` (`basalt/theme.css:9-17`).

Player colours, `src/engine.js:24`: `["#e2574c", "#2a9d8f", "#e9a23b", "#7c6cf0", "#3d8fe0"]`, passed as inline `--pc` on boards, chips, lobby rows and log lines.

Theme swatches (Settings picker), `themes/index.json`: Diorama `#e3c088 #5fb4e6 #f2b632 #4b3b8f #c9382c`; Papyrus `#f6ebc9 #12897b #c9382c #e8960f #1b2a6b`; Basalt `#23262d #e9e2d0 #d9a441 #4fb3a5 #b8483a`.

No light/dark switch and no `prefers-color-scheme`. Basalt is the only dark look, chosen by the player.

### Fonts

`index.html:12`:
```
https://fonts.googleapis.com/css2?family=Federo&family=Barlow+Condensed:wght@500;600;700&family=EB+Garamond:wght@400;500;600&display=swap
```
`--font-display:Federo,serif` (logo, headings, buttons, names, scores, disk numerals; weight 400 only). `--font-label:"Barlow Condensed",sans-serif` (uppercase tracked labels, 600/700). `--font-body:"EB Garamond",Georgia,serif` (body 17px, inputs, log). `style.css:10,19`.

Type scale actually used: banner `min(30vw,200px)`; hero logo 96px (72px under 600px); modal h2 32px; logo 34px (26px mobile); winner and `.tot` 26px; lede 24px; `.code` 24px; `.score` 24px; modal h3 22px; `.pname` 21px; `.btn`/`.label`/`.act span` 20px; tabs 18px; inputs 18px; body 17px; status 16.5px; log 15px; labels 14px; `.icon-btn` 13px; tags 12px; `.zl` 11.5px; `.tn` `clamp(8px,.75vw,11px)`. Label tracking ranges `.05em` to `.16em`, uppercase.

### Radii, borders, shadows, textures

- Radii: tile arch `40% 40% 8px 8px / 26% 26% 8px 8px` (Papyrus); home/modal 18px; table 18px (Diorama 14px); board 16px (mini 12px, Diorama 14px); card 14px (Diorama 12px); toggle/lobby rows 12px; btn 10px (Diorama 9px); pills 99px.
- Papyrus borders: 3px `--maroon` on buttons, 4-5px on home card/modal/table, 3px `--line` on cards, 2px dashed `#b99a58` on empty slots.
- Papyrus shadow grammar: solid offset `0 4px 0 var(--maroon)` on buttons; `0 10px 0 -4px rgba(125,29,34,.25)` on home card and table; tiles `0 4px 0 rgba(58,42,26,.35)`.
- Diorama shadow grammar: no borders, stacked lips. `--slab` on cards/board/table; buttons `0 4px 0 #b08a50, 0 5px 0 var(--earth-d)`; modal `0 8px 0 var(--earth), 0 9px 0 var(--earth-d), 0 26px 50px rgba(40,18,4,.45)`.
- Textures: Papyrus body dot grain `radial-gradient(rgba(120,80,20,.08) 1px, transparent 1.4px) 0 0 / 9px 9px` (`style.css:20`). Basalt uses `rgba(255,255,255,.04)` dots (`basalt/theme.css:8`). Frieze `repeating-linear-gradient(90deg, var(--red) 0 14px, var(--orange) 14px 28px, var(--teal) 28px 42px, var(--paper) 42px 46px)` with `border-bottom:4px solid var(--maroon)` (`style.css:21-22`). Diorama body is an inline SVG dune strip, `bottom / 100% 26vh no-repeat fixed`, over `linear-gradient(180deg, #fde9c2 0%, #f8dcaa 45%, #f1cc90 100%) fixed`; its frieze is a horizon band `linear-gradient(180deg, #f6d48a 0 45%, var(--sand) 45% 62%, var(--earth) 62%)` (`theme.css:36-42`).
- Z-layers: board with open hint 30; modal 30; legal note 30; `#fly` 40; banner 50; toasts 60; `.hpop` 60; `.cnt` 4; boat 2.

## 3. Layout

Desktop (≥1281px wide and ≥720px tall), fitted to the window with no page scroll:

```
+------------------------------------------------------------------------------------+
| frieze 16px + 4px border                                                           |
+------------------------------------------------------------------------------------+
| [RA] [ROOM ABCD..............................] [I][II][III] Epoch 1 of 3 [Bag][Tiles][Rules][Settings] |
+----------------------+-------------------------------------------+-----------------+
| aside.left           | .center                                   | aside.right 272 |
| minmax(260,340)      | +-------------------------------------+   | +-------------+ |
| +------------------+ | | .table (blue / river)               |   | | Now         | |
| | opp board (mini) | | |  Ra track: Start 1 2 3 ... Epoch end|   | | status      | |
| +------------------+ | |  ~~~~~~~~~~~~~ boat ~~~~~~~~~~~~~~~  |   | | bidbar      | |
| | opp board (mini) | | | +-.mid------------------------+---+ |   | | actions     | |
| +------------------+ | | | auction: 8 slots            |sun| |   | +-------------+ |
| | opp board (mini) | | | +-----------------------------+---+ |   | | Chronicle / | |
| +------------------+ | +-------------------------------------+   | | Chat tabs   | |
| (max 330px each)     | | #me board (fills remaining height)  |   | | log (flex)  | |
|                      | | pharaoh | river | sun | gods | gold  |   | |             | |
|                      | | civ civ civ        | trade trade     |   | |             | |
|                      | | mon mon mon mon mon                 |   | +-------------+ |
+----------------------+-------------------------------------------+-----------------+
```

Frame, `style.css:71-81`:
```css
#game { max-width:1680px; margin:0 auto; padding:10px 16px 16px; display:flex; flex-direction:column; gap:10px; }
.layout { display:grid; grid-template-columns:minmax(260px,340px) minmax(0,1fr) 272px; gap:14px; align-items:start; }
```
Fitted mode, `style.css:289-299`: `#game { height:calc(100dvh - var(--frieze) - 4px); }`, `.board { --row:0px; }`, `#me` flexes to fill, opponents `flex:1 1 0; max-height:330px`, log card flexes.

Board grid, `style.css:150-153`:
```css
.bgrid { display:grid; gap:8px; grid-template-columns:1.25fr 1.25fr 1.1fr .85fr .85fr;
  grid-template-rows:repeat(3, minmax(var(--row), 1fr));
  grid-template-areas:"pharaoh river sun gods gold" "civ civ civ trade trade" "mon mon mon mon mon"; }
```
`--row` is 150px own board, 52px mini (`style.css:142,206`).

Breakpoints:
- `@media (max-width:1280px)` (`style.css:302-308`): two columns `minmax(0,1fr) 270px`; opponents move under the table as `repeat(auto-fill, minmax(330px,1fr))`; right aside `position:sticky; top:10px`; `--row:136px`, mini 58px.
- `@media (max-width:900px)` (`style.css:309-315`): one column; order is Now/log card, then table and own board, then opponents; home stacks hero over form; log 170px, chat 140px; actions `repeat(auto-fit, minmax(150px,1fr))`.
- `@media (max-width:600px)` (`style.css:316-334`): smaller logo and pills; `--rah:40px`; auction 4 columns; centre sun inline; own board becomes a 4-column grid `"pharaoh pharaoh river river" "sun sun gods gold" "civ civ civ civ" "trade trade trade trade" "mon mon mon mon" "mon mon mon mon"` with `grid-auto-rows:var(--row)` (104px); monuments wrap to 4 per row; mini boards keep the 5-column shape at 50px rows.
- `@media (prefers-reduced-motion:reduce)` kills all animation (`style.css:335`; Diorama `theme.css:237-240`).

Scaling technique. Each board slot is a size container and tiles size from it, `style.css:159-166`:
```css
.slot2 { position:relative; min-width:0; min-height:0; container-type:size; border-radius:8px; }
.gh { position:absolute; left:50%; top:50%; width:min(100cqw, 100cqh * var(--ta)); aspect-ratio:var(--ta); transform:translate(-50%,-50%); }
.stack > * { --w:min(100cqw / (1 + (var(--m) - 1) * .24), 100cqh * var(--ta)); --step:min(var(--w) * 1.02, (100cqw - var(--w)) / max(var(--m) - 1, 1));
  position:absolute; width:var(--w); height:calc(var(--w) / var(--ta)); top:calc((100cqh - var(--w) / var(--ta)) / 2);
  left:calc((100cqw - var(--w) - var(--step) * (var(--m) - 1)) / 2 + var(--step) * var(--k)); }
```
Sun disks in a container too: `--d:min(44cqw, calc(50cqh - 3px))`, and a single row when `@container (aspect-ratio >= 1.9)` (`style.css:174-176`). The Ra track is `grid-template-columns:repeat(var(--n),minmax(0,1fr)); grid-template-rows:var(--rah) 30px` with `--rah:62px` (`style.css:84-85`). Boat position is `left: min(n+1, max+.5) * 100/(max+1) %` (`app.js:242`). Auction is `repeat(8,minmax(0,1fr))` with `aspect-ratio:var(--ta)` slots (`style.css:95-97`).

Home, `style.css:37-49`: `#home { grid-template-columns:minmax(0,680px) minmax(0,420px); gap:28px 56px; }`. Hero scene `width:min(680px,100%); aspect-ratio:600/360` holds five absolutely positioned tiles (`nile pharaoh ra pyramids god`, `app.js:75`) in an arch: h0 left 3% top 40% w 24%; h1 19%/21%/26%; h2 35%/2%/30%; h3 55%/21%/26%; h4 73%/40%/24% (`style.css:44-45`). Diorama adds a sand plateau rhombus under them (`theme.css:64-65`). Lobby is one `.home-card.wide` (560px). The legal note is fixed at bottom centre on home only (`legal.js:9`).

## 4. Components

**Logo plate** (`style.css:26-27`):
```css
.logo { display:inline-block; font-family:var(--font-display); font-size:34px; line-height:1; color:var(--red); background:var(--orange); padding:2px 12px 0; border:3px solid var(--maroon); border-radius:6px; letter-spacing:.06em; }
.logo.big { font-size:96px; padding:4px 28px 0; border-width:5px; }
```
Diorama: `background:linear-gradient(180deg,#ffd76a,var(--goldc)); border:0; border-radius:8px; box-shadow:0 4px 0 #a86206, 0 5px 0 var(--earth-d);` (`theme.css:43`). Text is always "RA".

**Buttons.** Papyrus `.btn` (`style.css:30-32`): 3px maroon border, radius 10px, Federo 20px, `box-shadow:0 4px 0 var(--maroon)`, hover lifts 2px to a 6px shadow, active drops 3px to 1px. `.btn.gold` is actually teal with white text. Diorama (`theme.css:50-53`):
```css
.btn { border:0; border-radius:9px; background:linear-gradient(180deg,#fff6e0,#f1dfb6); color:var(--maroon); box-shadow:0 4px 0 #b08a50, 0 5px 0 var(--earth-d); }
.btn.gold { background:linear-gradient(180deg,#4b8fd0,var(--teal)); color:#fff; box-shadow:0 4px 0 var(--teal-d), 0 5px 0 #13325a; }
```
`.icon-btn` is Barlow 700 13px uppercase `.12em` tracking, `border:2px solid var(--line); border-radius:8px; padding:6px 12px` (`style.css:33`). Action buttons `.act` share the btn shape with a Federo 20px title over a Barlow 12px uppercase sub-line; `.act.draw` teal, `.act.invoke` red, godMode orange (`style.css:133-136`, Diorama gradients `theme.css:103-106`).

**Room tag and epoch pips** (`style.css:73-76`): room is a square-cornered teal ribbon, Barlow 700 14px `.16em`, `margin-right:auto`. Epochs are 30px squares with Roman numerals I/II/III in Federo; `.cur` orange fill with maroon border, `.done` teal. Diorama makes the current pip a faceted conic sun `conic-gradient(from 22deg,#ffe08a 0 25%,#f3a12a 0 50%,#ffcf5a 0 75%,#e48c18 0)` (`theme.css:58`).

**Tile** (`style.css:103-110`):
```css
.tile { --tile-bg:var(--t-civ); position:relative; aspect-ratio:var(--ta); background:var(--tile-bg); border-radius:40% 40% 8px 8px / 26% 26% 8px 8px; border:2.5px solid var(--ink); display:grid; place-items:center; padding:16% 12% 24%; box-shadow:0 4px 0 rgba(58,42,26,.35); }
.tn { position:absolute; bottom:5%; left:0; right:0; text-align:center; font-family:var(--font-label); font-weight:600; font-size:clamp(8px,.75vw,11px); letter-spacing:.05em; text-transform:uppercase; }
```
Category class `.c-<cat>` sets `--tile-bg` and `color` (icon ink). Markup from `tiles.js:45-48`: `<div class="tile c-${cat}" title="…">${tileArt(id)}<span class="tn">${name}</span></div>`. Diorama strips all chrome (`theme.css:120-127`): `background:none; border:0; border-radius:0; padding:0`, and the name becomes a dark chip `background:rgba(42,22,8,.78); color:#fff4d6; border-radius:4px; padding:1px 6px`, centred at the bottom.

**Empty slots.** Papyrus: arched 2px dashed `#b99a58` outline. Diorama: a dashed isometric rhombus footprint as a data-URI SVG in the same `-10 -15 20 20.6` viewBox, path `M0 -6.3L8.66 -1.3 0 3.7 -8.66 -1.3Z`, fill `rgba(185,154,88,.16)`, stroke `#b99a58` `.45` dash `1.1 .8` (`theme.css:129-130`). Board ghosts `.gh` show the tile's flat icon at 46% in `--line` colour (Diorama 30%, opacity .5).

**Sun disk** (`style.css:113-114`):
```css
.disk { --d:36px; display:inline-grid; place-items:center; width:var(--d); height:var(--d); border-radius:50%; background:radial-gradient(circle at 35% 30%,#ffd76a,var(--sun)); border:2.5px solid var(--sun-d); font-family:var(--font-display); font-size:calc(var(--d) * .48); color:#5a3200; box-shadow:0 2px 0 var(--sun-d); }
.disk.used { background:#b9bfcc; border-color:#6d7890; color:#5d6880; box-shadow:none; opacity:.75; }
```
Diorama: an eight-facet coin (`theme.css:138-143`):
```css
.disk { border-color:#a86206; color:#4a2600; text-shadow:0 1px 0 rgba(255,236,170,.8);
  background:conic-gradient(from 22deg, #ffe08a 0 12.5%, #f3a12a 0 25%, #ffcf5a 0 37.5%, #e48c18 0 50%, #ffe08a 0 62.5%, #f3a12a 0 75%, #ffcf5a 0 87.5%, #e48c18 0);
  box-shadow:inset 0 0 0 3px rgba(255,244,200,.45), 0 3px 0 #8a4e00, 0 5px 7px rgba(58,30,0,.3); }
```
Used disks use the same conic pattern in greys `#d5dae4 #a9b1c2 #c6ccd8 #98a1b4`.

**Table: Ra track and auction.** Papyrus `.table` is a night-blue gradient `linear-gradient(180deg,var(--board),var(--board2))` with a 5px maroon border; Ra spaces are dashed white outlines; filled ones are red with a `#f6c06a` border; the last is orange-tinted (`style.css:84-90`). Diorama turns it into a quay above a river (`theme.css:69-80`):
```css
.table { border:0; border-radius:14px; box-shadow:var(--slab);
  background:linear-gradient(180deg, #f2d9a6 0 calc(var(--rah) + 6px), #c99a5e calc(var(--rah) + 6px) calc(var(--rah) + 10px), #6fbbe8 calc(var(--rah) + 10px), #4f9fd8 62%, #3a86d4); }
```
Each `.rs` is a limestone rhombus data-URI (`#ead2a0` top, `#b07c44`/`#8a5a2b` sides), the end one gold (`#ffd36a`, `#d9861a`, `#a85f06`). The river strip has two thin repeating-gradient highlight lines. The `.mid` auction causeway is `linear-gradient(180deg,#e9c48a,#d9a35f)` with `0 5px 0 var(--earth), 0 6px 0 var(--earth-d)`. The `.mid` grid is `minmax(0,1fr) 118px`: eight slots and a 64px centre sun disk.

**Player board** (`style.css:142-170`). Papyrus: card with `border:4px solid var(--pc)`, radius 16px; header is a 28px circular initial avatar in `--pc`, Federo name 21px, and Federo score 24px maroon pushed right with a tiny "PTS" label. Zones are `--paper2` boxes with a Barlow 11.5px uppercase label and a score badge. Count pill `.cnt` is a maroon 20px pill bottom-right ("×3"). Turn state is `box-shadow:0 0 0 5px color-mix(in srgb, var(--pc) 38%, transparent)`. Away is opacity .62. Diorama (`theme.css:85-98`):
```css
.board { border:0; border-radius:14px; background:linear-gradient(180deg, #fdf6e6, #f3e1bb); box-shadow:inset 0 5px 0 var(--pc), var(--slab); }
.zone { --zc:#efdcb0; border:0; border-radius:8px;
  background:linear-gradient(180deg, color-mix(in srgb, var(--zc) 30%, #fbf2dd), color-mix(in srgb, var(--zc) 42%, #f3e2bd));
  box-shadow:0 3px 0 color-mix(in srgb, var(--zc) 50%, var(--earth)), 0 4px 0 color-mix(in srgb, var(--zc) 30%, var(--earth-d)); }
.zl { color:color-mix(in srgb, var(--zc) 35%, #3b2412); }
```
Mini boards (`style.css:206-216`) shrink everything, hide zone labels, and float the badge top-right.

**Score badge and popover** (`style.css:185-203`): pill `border-radius:99px; border:1.5px solid var(--line); font:700 13.5px/1.25 var(--font-label)` with a 13px sun icon (end of epoch) and pyramid icon (end of game) from `app.js:302-305`, signed numbers coloured `.pos/.neg/.zero`. Hover opens `.hpop`, 260px, `border:2px solid var(--maroon); box-shadow:0 10px 26px rgba(40,20,5,.35)`, Federo 18px title. Diorama uses a lip shadow instead of the border (`theme.css:98-100`).

**Bid bar and chips** (`style.css:119-130`): `.bidbar` has a 2px orange border on `--paper`. Each `.bidchip` is white with `border-left:6px solid var(--pc)`, Federo 15px name, a 28px disk, three bouncing teal dots while waiting, and "PASSED"/"WAITING" in Barlow uppercase. Diorama replaces the left border with `box-shadow:inset 5px 0 0 var(--pc), 0 2px 0 #cfa868` (`theme.css:108`).

**Chronicle and chat** (`style.css:221-232`): two flex tabs in Federo 18px; selected is teal, white text, `box-shadow:0 3px 0 var(--teal-d)`; red unread badge top-right. The log is a 300px scroller on `--paper`; player lines get `background:color-mix(in srgb, var(--pc) 22%, transparent); border-left:4px solid var(--pc)`, other lines are muted.

**Lobby** (`style.css:57-68`): share row is input plus "Copy invite" ghost button. Player rows are white with `border-left:10px solid var(--pc)`, Federo 19px, and a teal "HOST" pill. Empty seats are dashed. The Traders toggle is a 48x27 pill switch that turns teal when checked.

**Modal** (`style.css:259-286`): scrim `rgba(58,42,26,.55)` (Diorama `rgba(60,32,10,.5)`); card `width:min(760px,100%); max-height:92vh; border:5px solid var(--maroon); border-radius:18px; padding:24px 26px; box-shadow:0 12px 0 -4px rgba(125,29,34,.35)`; h2 Federo 32px red, h3 Federo 22px `--teal-d` (Diorama h2 maroon, h3 lapis). The tile guide is `repeat(auto-fill, minmax(250px,1fr))` with 52px tiles. The bag is `repeat(auto-fill,minmax(96px,1fr))`. The theme picker uses 200px cards with 22px circle swatches.

**Results screen** is a modal (`style.css:266-272`): `.winner` Federo 26px teal-d popping in; `.score-table` with avatar column heads, dotted `--line` row rules, tabular numerals, rows rising in staggered by `calc(var(--d) * 90ms + 200ms)`, and a Federo 26px maroon total row.

**Banner** (`style.css:246-253`): full-screen, rotating conic sun rays `repeating-conic-gradient(rgba(232,150,15,.35) 0 6deg, rgba(246,235,201,.25) 6deg 18deg)` behind a giant logo-plate word ("RA", or "I"/"II"/"III" for an epoch), `font-size:min(30vw,200px); border:10px solid var(--maroon)`, with a Barlow uppercase sub-caption on a card strip. `.calm` (epoch start) is teal. Diorama uses gradient plates with 14px+18px lip shadows (`theme.css:115-117`).

**Toasts** (`style.css:254-256`): stack bottom-right, `width:min(360px,calc(100vw - 36px))`, 3px `--line` border, teal for good, red for bad, orange glow for a nudge.

**Favicon** (`favicon.svg`): maroon rounded square, papyrus inset, red rays, orange sun with a red centre.

## 5. Art direction

Two built-in art sets plus image overrides. `tileArt(id)` picks in this order: theme `art` image, then the Diorama SVG when `renderer === "diorama"`, then the flat glyph (`tiles.js:37-41`).

**Flat glyphs (Papyrus, Basalt, and board ghosts in every theme).** Hand-written SVG on a 48x48 grid, all in `currentColor`, so the tile family ink colours them. Two stroke presets (`tiles.js:5-6, 33`):
```js
const S = 'fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"';
const F = 'fill="currentColor"';
window.tileGlyph = (id) => `<svg viewBox="0 0 48 48" aria-hidden="true">${TILES[id].g}</svg>`;
```
Each `TILES` entry is `{ name, cat, g }`, for example `pyramids: { name:"Pyramids", cat:"mon", g:\`<path ${F} d="M3 40L19 11l8.5 15 3.5-6 14 20z"/>\` }`. Families follow the rulebook: green pharaohs, blue river, gold, orange gods, cream civilisations, purple night-sky monuments, red disasters and Ra (`tiles.js:1-3`). The Sun Boat glyph is a 64x44 hull with a `#ffb53a` sun (`tiles.js:43`).

**Diorama (default).** Each tile is a low-poly isometric scene, flat-shaded and output as SVG polygons by a 112-line projector (`themes/diorama/iso.js`). World axes: x front-right, y front-left, z up. The viewer looks along (1,1,1). Light is `norm([0.3, 0.62, 1])`. Convex meshes are back-face culled and sorted whole by `x + y + 0.6z`. Core helpers, verbatim (`iso.js:6-25, 81-107`):
```js
const C30 = Math.cos(Math.PI / 6);
const LIGHT = norm([0.3, 0.62, 1]);
const VIEW = [1, 1, 1];
const proj = ([x, y, z]) => [(x - y) * C30, (x + y) * 0.5 - z];
// Warm flat shading: lit faces lean to cream, faces turned away lean to umber.
function shade(c, t) {
  const [r, g, b] = hex(c), k = 0.56 + 0.52 * t;
  const warm = t > 0.85 ? (t - 0.85) * 60 : 0;
  const f = (v, w) => Math.max(0, Math.min(255, Math.round(v * k + w)));
  return `rgb(${f(r, warm + 4)},${f(g, warm * 0.8)},${f(b, warm * 0.3 - 6)})`;
}
function faces(m, color, opts = {}) {
  const c = mean(m.v);
  let out = "";
  for (const f of m.f) {
    const p = f.map((i) => m.v[i]);
    let n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
    if (dot(n, sub(mean(p), c)) < 0) n = n.map((k) => -k);
    if (dot(n, VIEW) <= 1e-6) continue;
    const t = Math.max(0, dot(n, LIGHT)), fill = shade(opts.top && n[2] > 0.9 ? opts.top : color, t);
    const pts = p.map((q) => proj(q).map(r1).join(",")).join(" ");
    out += `<polygon points="${pts}" fill="${fill}" stroke="${fill}"/>`;
  }
  return out;
}
const depthOf = (m) => { const c = mean(m.v); return c[0] + c[1] + c[2] * 0.6; };
function draw(parts) {
  const keyed = parts.map((p) => ({ p, d: p.d ?? (p.m ? depthOf(p.m) : p.g ? Math.max(...p.g.filter((q) => q.m).map((q) => depthOf(q.m)), -99) : 0) }));
  keyed.sort((a, b) => a.d - b.d);
  return keyed.map(({ p }) => {
    if (p.svg) return p.svg;
    if (p.g) return `<g class="${p.cls ?? ""}"${p.style ? ` style="${p.style}"` : ""}>${draw(p.g)}</g>`;
    return faces(p.m, p.c, p);
  }).join("");
}
```
Primitives (`iso.js:29-78`): `box(x,y,z,w,d,h)`, `frustum(cx,cy,z,ra,rb,h,n,rot,sx,sy)` (cone when `rb` is 0), `prism`, `pyramid`, `sphere(cx,cy,cz,r,seg,rings,sz)`, `extrude`, `wallX`, `wallY`, and `ring()` for an isometric ellipse. A part is `{m, c, top?, d?}`, `{svg, d}`, or `{g:[parts], cls, style}` for an animated group.

Drawing grid: every tile sits on a 10x10 world slab, an earth layer `box(-5,-5,0,10,10,0.55)` in `#7a4f2a` under a category turf layer 0.75 thick. The slab top is `Z = 1.3`. The viewBox is `-10 -15 20 20.6`, cropped to the tallest scenes. The scene is scaled about the slab top centre by `zoom` (default 1.25, from 1 to 1.5) so small objects read at 48px. Assembly, verbatim (`art.js:359-368`):
```js
const parts = t.build(), sky = parts.filter((p) => p.sky), scene = parts.filter((p) => !p.sky), k = t.zoom ?? 1.25;
const zoom = k === 1 ? "" : ` transform="translate(0 ${-Z}) scale(${k}) translate(0 ${Z})"`;
cache.set(id, `<svg class="dio e-${t.enter}" viewBox="${VB}" stroke-width=".07" stroke-linejoin="round" aria-hidden="true" focusable="false"><g class="dz-slab">${draw(slab(t.slab, t.split))}</g>${draw(sky)}<g class="dz-obj"><g${zoom}>${draw(scene)}</g></g>${ENTRY}</svg>`);
```
The registry entry shape is `{ slab: "<cat>", enter: "rise|blaze|crumble|splash|shine|bustle", zoom?, split?, build: () => parts }` (`art.js:43-46`). Recurring builders: soft ellipse `shadow()` using `url(#dzShadow)`, four-point `glint` stars, `flame`, `smoke` puffs, a five-part low-poly `person`, swaying `reed`, `crate`, and `lathe` for stacked frustums like vases (`art.js:16-41`). Shared gradients `dzShadow`, `dzGlow` and `dzHot` are injected once into `<body>` (`art.js:405-410`). The Sun Boat is a separate barque SVG with viewBox `-9 -10.5 18 13`: gold hull, lapis trim, upturned prows, a linen shrine, a bowing figure, and a spinning 12-ray sun (`art.js:378-403`). Every scene uses one stroke trick: each polygon is stroked in its own fill at `.07` to hide hairline seams.

Image overrides: per-key PNG/WebP/SVG in `themes/<id>/`, about 256px square with a transparent background (`themes/README.md`).

## 6. Motion and feedback

Every animation moves only `transform` and `opacity` (`theme.css:21`). Reduced motion stops everything.

One-shot, base (`style.css`):
- `rise` (fade up 18px): hero and home card `.6s cubic-bezier(.2,.7,.2,1)`, card delayed .1s; lobby rows, bid bar and toasts `.35-.4s`; score rows staggered 90ms.
- `drop`: new auction tile falls from -80px, rotated -14deg, `.7s cubic-bezier(.3,1.5,.5,1)`. Diorama `dzo-drop` falls from -56px, `.6s cubic-bezier(.3,1.35,.5,1)`.
- `raflash`: a new Ra space scales from 1.7 at -8deg with an orange ring, 1.1s ease-out.
- Boat sails `transition:left 1.2s cubic-bezier(.5,0,.2,1)` and bobs on `dzl-bob` 3s.
- Won tiles fly with WAAPI from the auction to the winner's slot. They arc up 70px at the midpoint with ±8deg tilt and 1.15 scale, run 800ms each, stagger 90ms, ease `cubic-bezier(.3,.6,.3,1)`. The landing tile gets `land` (scale 1.5 to 1, .45s springy) and the slot gets `slotflash` .7s (`app.js:210-230`).
- A discarded track drops 140px with ±24deg rotation, 650ms ease-in, staggered 50ms (`app.js:232-239`).
- Board pulses: `bglow` 1.1s orange ring on an auction win; `bquake` .7s shake with a red ring on a disaster.
- `floatText` "+N crates" rises 60px and fades over 1.5s.
- Banner: `rays` 1.7s scale .2 to 1 with 40deg rotation; `btext` 1.7s pop-in, hold, then scale 1.25 out.
- Nudge: `#game.shake` .45s horizontal shake; bell icon `ring` .4s; count badge `nudgefade` 2s.
- `pop` .4s springy on the high-bid disk and the winner line.
- Diorama `dzo-coin`: disks flip `perspective(160px) rotateY(-540deg) scale(.7)` to flat over .8s when turned.
- Diorama arrival effects, keyed by `e-<enter>` (`theme.css:218-235`): a rhombus flash and ring burst at .3s; `rise` (monuments grow from scaleY 0, 1s), `pop` (bustle, shine, splash), `crumble` (disasters jitter), `blaze` (Ra scales .3 to 1.25 to 1). Burst stroke per effect: sand `#e3c088`, water `#e8f6ff`, gold `#ffd36a`, fire `#ffb12e`, red `#ff5a3a`.

Looping:
- Base: `pulse` 3s glow on the centre sun; `bidpulse` 1.15s on live bid disks; `passpulse` 1.15s on the pass button; `hover` 1.2s on God-pick tiles; `dot` 1s with 0/.15/.3s stagger.
- Diorama `dzl-*` loops (`theme.css:150-209`), all on sub-pixel SVG offsets: ripple 3.6s, sway 4s, twinkle and glow on `--dz-beat` 3.2s, glint 4.8s, spin 24s linear, rock, wave 2s, swell 4s, hop 2.4s, coin flip 4s, flicker .9s, smoke 3s, walk 7.2s (uses `--wx/--wy`), paint 1.6s, bow 4s, write .8s, hieroglyph fade 6.4s, shooting star 9.6s, flag 1.8s, crack, heat, clash 3s, lightning flash 3s, quake 4s, falling rubble 4s, sail billow 2.4s. Stagger comes from `.k1`/`.k2`/`.k3` setting `--k`, used as `calc(var(--k,0) * -Ns)` delays.
- Phase lock (`art.js:414-423`): every `dzl-*` animation gets `startTime = 0`, applied on a MutationObserver and on pointer, focus and animationstart events, so a re-render never restarts a loop. Loops are switched off on mini boards, ghosts and covered stack tiles (`theme.css:214-215`).

Sound (Web Audio synth, no files, `sound.js`): `tile` on draw, `ra` on Ra drawn or invoked, `bid`, `pass`, `win` on auction won, `god` on God spent, `disaster`, `discard` on track discard, `crate`, `epoch` on epoch end, `fanfare` on game end, `turn` when your turn or bid starts, `chat` on an incoming message, `bell` on a nudge.

## 7. Skill prompt

```markdown
Build the table in the "Ra Diorama" look: a sun-baked tabletop diorama at golden hour, where every surface is a thick limestone or turf slab on an earth layer and every game piece is a tiny animated low-poly isometric scene. Ship a flat "Painted Papyrus" theme as the base stylesheet and the diorama as the default theme layered on top through `<html data-theme>`.

Tokens. Declare on `:root`: --paper #f3e2bd, --paper2 #ecd5a6, --card #fcf3df, --ink #3b2412, --muted #86633c, --line #cfa868, --teal #2f6fb0 (Nile blue, the primary), --teal-d #1d4a80, --red #c9382c, --orange #f2a24a, --maroon #6a3f1e, --earth #8a5a2b, --earth-d #5a3a1c, --sand #e3c088, --lapis #2f5fb3, --goldc #f2b632, --pos #1d8a45, --neg #c9382c, --zero #a8987a. Define `--slab: 0 6px 0 var(--earth), 0 7px 0 var(--earth-d), 0 14px 22px rgba(70,35,8,.2)` and put it on every card, board and table. Player colours: #e2574c #2a9d8f #e9a23b #7c6cf0 #3d8fe0, passed inline as --pc.

Fonts. Load `https://fonts.googleapis.com/css2?family=Federo&family=Barlow+Condensed:wght@500;600;700&family=EB+Garamond:wght@400;500;600&display=swap`. Federo 400 for the logo, headings, buttons, names, scores and numerals. Barlow Condensed 600/700, uppercase, .08-.16em tracking for labels and pills. EB Garamond 17px for body and logs.

Page. Body background: an inline SVG of low-poly dunes in #e7c48a, #dcb377 and #d9ad6d, `bottom / 100% 26vh no-repeat fixed`, over `linear-gradient(180deg,#fde9c2,#f8dcaa 45%,#f1cc90) fixed`. Add a 16px horizon frieze at the top. Desktop is a three-column grid `minmax(260px,340px) minmax(0,1fr) 272px`, gap 14px, max-width 1680px, fitted to `100dvh` from 1281px wide and 720px tall. Left: opponent mini boards. Centre: shared table over your own board. Right: status card and log. At 1280px or less, opponents move under the table. At 900px, one column. At 600px, a 4-column own board.

Components. Logo is "RA" on a gold plate, `linear-gradient(180deg,#ffd76a,#f2b632)`, red letters, `0 4px 0 #a86206, 0 5px 0 var(--earth-d)`. Buttons have no border, radius 9px, a cream gradient `#fff6e0 to #f1dfb6`, maroon text and a two-step lip `0 4px 0 #b08a50, 0 5px 0 var(--earth-d)`. They lift 2px on hover and drop 3px when pressed. The primary button is a blue gradient `#4b8fd0 to --teal`. Boards are limestone `#fdf6e6 to #f3e1bb` with a 5px inset top stripe in --pc. Board spaces are named grid areas of size containers (`container-type:size`). Tiles size with `min(100cqw, 100cqh * var(--ta))` and fan out in stacks. Each space is a turf tint mixed with `color-mix` from its category colour. Sun disks are eight-facet conic gold coins. Empty places are dashed isometric rhombus footprints. Tile names sit in a dark chip `rgba(42,22,8,.78)` with #fff4d6 text.

Art. Draw tiles with a small isometric projector: `proj = ([x,y,z]) => [(x-y)*cos30, (x+y)*.5 - z]`, light `norm([.3,.62,1])`, back-face cull against (1,1,1), warm flat shading (lit faces toward cream, shaded faces toward umber), convex meshes sorted by x+y+.6z. Stroke each polygon in its own fill at .07. Every tile is a 10x10 slab: an earth layer #7a4f2a 0.55 thick under a category turf 0.75 thick, top at z 1.3, viewBox `-10 -15 20 20.6`, scene scaled about 1.25 around the slab top. Build scenes from box, frustum, prism, pyramid, sphere and extruded walls in the palette sand #e3c088, stone #d9a35f, lime #efe3c6, gold #f2b632, lapis #2f5fb3, linen #f4ecd8, reed #6aa84f, water #4aa3dc. Keep a flat 48x48 `currentColor` glyph set too, for the base theme and for empty-slot ghosts.

Motion. Give scenes ambient loops on sub-pixel transforms (sway, ripple, twinkle, spin, rock, flicker) on a 3.2s beat, staggered with --k, and phase-lock them by setting each animation's `startTime = 0` so re-renders never restart them. When a tile arrives, play a rhombus flash, a ring burst and a per-category effect (rise, pop, crumble, blaze). Won tiles fly in an arc to the winner's slot over 800ms, staggered 90ms. Ra and each new epoch get a full-screen banner with rotating conic rays, 1.7s. Animate only transform and opacity and honour prefers-reduced-motion.

Do not:
- add borders to diorama surfaces. Depth comes only from stacked lip shadows.
- use cool greys, pure black or pure white panels.
- use 3D libraries, raster sprites or emoji for tiles.
- use perspective cameras or gradients inside meshes. Faces are flat colour.
- animate layout properties.
- use fonts other than Federo, Barlow Condensed and EB Garamond.
- stretch tiles off their aspect ratio.
```
