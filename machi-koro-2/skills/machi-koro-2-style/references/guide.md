# Machi Koro 2 (shown as "Dice Mogul 2") style reference

Source: the repo's `machi-koro-2` folder. Paths below are relative to that folder. Vite + React 19 + three.js 0.187. All page CSS lives in one file, `src/client/style.css` (708 lines). Design history: `c3cbebb` "3D low-poly city with 2D toggle and end-game finale", `b5383d1` "rename, Wits streamers, missile finale from the winner". `AGENTS.md:7` sets the brief: "Beananza-style split", market and city in the main area, players and tabbed activity in the side, "warm isometric miniature illustrations, local assets, both themes, accessible controls, and reduced-motion support".

## 1. Identity

The screen is a sunny toy-town tabletop: a pale sky-blue page with white rounded panels holding cream "paper" cards, each topped by a hand-painted isometric clay-and-wood miniature building, and below them your city as a faceted low-poly island floating in a pastel sea. The mood is cheerful, tidy, and civic: sky blue chrome, a navy ink, a deep cobalt accent, and coin-coloured bronze/silver/gold discs. You know it at a glance by the 4px coloured top border on every card (red, blue, green, purple, amber), the cut-out diorama illustrations floating on cream, and the flat-shaded 3D island with a stone town square.

## 2. Tokens

### Colour (`src/client/style.css:2-95`)

Light theme (`:root`, `style.css:38-70`):

| Token | Hex | Role |
|---|---|---|
| `--bg` | `#e6f5ff` | Page, inset rows inside panels, inputs, 3D scene background and fog |
| `--surface` | `#fff` | Panels |
| `--ink` | `#112e4e` | Text |
| `--muted` | `#3e5972` | Secondary text, eyebrows |
| `--outline` | `#a9d3ef` | All 1px borders |
| `--soft` | `#d4eeff` | Hover fill, segmented track, turn banner |
| `--accent` | `#005bb8` | Primary button, brand tile, focus ring of selections |
| `--on-accent` | `#fff` | Text on accent |
| `--banner` | `#a9e1ff` | Masthead, winner row, current turn step; also `<meta name="theme-color">` (`index.html:8`) |
| `--danger` | `#a02d23` | Form errors, Remove |
| `--alert` | `#d84130` | Unread dot, nudge counter, modifier pulse |
| `--focus` | `#d17b40` | `:focus-visible` outline (orange, not blue) |
| `--highlight` | `#ffd230` | Rolled number in odds table; "+N" 3D labels |
| `--highlight-ink` | `#2c2100` | Text on highlight |
| `--scrim` | `#071d30a0` | `dialog::backdrop` |
| `--shadow` | `0 12px 35px #112e4e14` | The one panel shadow |
| `--red` `--blue` `--green` `--purple` `--brown` | `#9c253b` `#205c9b` `#276638` `#734296` `#86502b` | Icon strokes and turn-step stripes |
| `--card-paper` | `#f5e7d0` | Card face (warm cream) |
| `--card-text` | `#3b3029` | Card text (warm brown-black) |
| `--card-red` `--card-blue` `--card-green` `--card-purple` `--card-landmark` | `#b94948` `#3873ab` `#5a8e58` `#8d61a2` `#b77a34` | Card top border by category |
| `--card-bank` | `#050506` | Bank card top border |

Dark theme (`:root[data-theme="dark"]`, `style.css:73-95`), toggled by the moon/sun icon and stored in `localStorage['machi-theme']`, defaulting to `prefers-color-scheme` (`main.tsx:272-298`). It is neutral graphite, not navy:

`--bg #191a1c`, `--surface #242527`, `--ink #f3f4f6`, `--muted #c8cbd0`, `--outline #555960`, `--soft #36393d`, `--accent #a5d8ff`, `--on-accent #142744`, `--banner #303236`, `--danger #ffb8a9`, `--scrim #000000a6`, `--shadow 0 12px 35px #080e0a25`, `--red #ff9baa`, `--blue #92c9ff`, `--green #a1dba9`, `--purple #d9aaf5`, `--brown #f3bc87`, `--card-paper #171719`, `--card-text #f4eee6`, `--card-bank var(--highlight)`. Card category colours, `--highlight`, `--alert` and `--focus` are unchanged.

Dark exception: the turn banner stays a light grey slab in dark mode so it reads as a physical tray (`style.css:296-300`):

```css
:root[data-theme="dark"] .turn-controls {
  --ink: #20262d; --muted: #3b4550; --accent: #005bb8; --on-accent: #fff;
  --surface: #e8eaed; --soft: #dce2ea; --outline: #8b939e;
  background: #c9cdd3; color: var(--ink);
}
```

Player seat colours (`main.tsx:16`): `['#ff4cab', '#ff781f', '#269dff', '#bd64ff', '#31ce67']`, passed as `--player-color` on roster rows, leaderboard rows, results rows and chat message stripes. Seat number discs use `color: #10131a` on the player colour (`style.css:204-207`).

Coins (`style.css:438-445`): bronze `#e9ac74` fill / `#734522` rim / `#482a18` text; silver `#dae2ec` / `#596f8d` / `#263750`; gold `#ffcf69` / `#906023` / `#493010`; the cost coin on a card is `#a56333` fill, `#5a3219` rim, white text.

Activation number chip (`style.css:415-418`): `color #152137; background #f4f7fc; border 1px solid #0002` in both themes.

Confetti (`Results.tsx:31`): `['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff', '#b58cff']`. Streamers (`ribbons.ts:3`): `['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff']`.

3D scene light/dark looks (`src/client/city3d/world.ts:43-52`):

```ts
light: { water: 0x9cd6f5, shallows: 0xc3ecf8, foam: 0xffffff, sun: 0xfff1d6, sunPower: 2.5, sky: 0xe4f3ff, bounce: 0xf5e3b5, skyPower: 1.7,
  palette: { glass: 0x86c6ea, lamp: 0x000000, lit: 0 } },
dark:  { water: 0x1b2f49, shallows: 0x2a4d70, foam: 0x8fb0d4, sun: 0xa9bfff, sunPower: 1.5, sky: 0x7088bd, bounce: 0x1d2536, skyPower: 2,
  palette: { glass: 0xffe3a3, lamp: 0xffbf52, lit: 1.25 } },
```

In dark mode the island turns to night: windows and lamps glow amber.

### Fonts (`main.tsx:12-13`, `style.css:4-7`)

Self-hosted through Fontsource, no Google request: `@fontsource-variable/dm-sans` 5.3.0 and `@fontsource/dm-serif-text` 5.3.0 (`package.json`). The equivalent Google Fonts URL, if a new build loads from Google instead:

`https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,100..1000&family=DM+Serif+Text&display=swap`

- `--font-ui: "DM Sans Variable", system-ui, sans-serif` for everything. Weights used: 400, 700 (all headings, buttons, labels), 800 (coin numerals).
- `--font-display: "DM Serif Text", Georgia, serif` for `h1` only, weight 400, `letter-spacing: -.03em` (`style.css:101`).
- The 3D "+N" sprite label is drawn on canvas in `700 84px "DM Sans Variable"` (`city3d/effects.ts:105`).

Type scale (`style.css:9-16`, comment: "every font size in the app is one of these steps"):

```css
--text-2xs: .6875rem;  /* 11px odds table, traveling card */
--text-xs: .75rem;     /* 12px eyebrow, chips, mini cards */
--text-sm: .8125rem;   /* 13px card effect, h3 */
--text-md: .875rem;    /* 14px body UI, chat */
--text-base: 1rem;     /* 16px h2, card title */
--text-lg: 1.125rem;   /* 18px main-area panel titles */
--text-title: clamp(1.75rem, 3vw, 2.25rem);
```

Outliers: home hero `h1` `clamp(3rem, 6.9vw, 6.4rem)` with `line-height: .98` (`style.css:168`); lede `clamp(1rem, 1.6vw, 1.25rem)` (`:170`); winner row `clamp(1.35rem, 3vw, 2rem)` (`:572`); stats table `clamp(var(--text-2xs), 1.2vw, var(--text-md))` (`:593`). Eyebrow: `--text-xs`, 700, uppercase, `letter-spacing: .08em` (`:111`). Numbers use `font-variant-numeric: tabular-nums` (room code, clock, odds, stats).

### Spacing, radii, controls (`style.css:18-36`)

```css
--space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px; --gutter: 24px;
--radius-xs: 4px; --radius-sm: 6px; --radius-md: 8px; --radius-lg: 12px; --radius-xl: 16px; --radius-pill: 999px;
--control: 44px; --control-sm: 36px; --header: 64px;
```

Panels are `--radius-xl` (16px), cards `--radius-lg` (12px), buttons and inputs `--radius-md` (8px), inset rows `--radius-sm` (6px), stripes `--radius-xs`.

### Borders, shadows, textures

- Every border is `1px solid var(--outline)`. Panel: `.panel { background: var(--surface); border: 1px solid var(--outline); border-radius: var(--radius-xl); box-shadow: var(--shadow); }` (`style.css:145`).
- Coloured left stripes mark ownership: `border-inline-start: 4px solid var(--player-color)` on roster and leaderboard rows (`:199`, `:485`), 3px on chat messages and turn steps (`:220`, `:271`).
- Stack shadow for multiple copies: `.table-card[data-stacked] { box-shadow: 1px 2px var(--outline), 2px 4px var(--soft); }` (`:405`).
- Coin bevel: `box-shadow: inset 0 0 0 1px #ffffff48` (`:441`); wallet coin `inset 0 0 0 2px #ffffff66, 0 2px 5px #0003` (`:308`).
- Selected segmented button: `box-shadow: 0 1px 4px #0002` (`:134`).
- No CSS textures: no noise, grain or weave. All texture comes from the painted illustrations and the faceted 3D shading.

### Z-layers

`.nudge-counter` 1, mobile `.turn-controls` 2, `.dice-flight` 8, `.notification-stack` 12, `.confetti` 13, `.honor-tooltip` 25, legal footer 30 (`public/legal.js`), `.table-motion` 32, `.odds-tooltip` / `.odds-stat-tooltip` 40, `.card-preview` 50 (`style.css:316, 659, 507, 553, 604, 580, 544, 241, 258, 461`).

## 3. Layout

### Room (desktop, over 1000px)

```
+--------------------------------------------------------------------------------------------+
| [#] Dice Mogul 2 · ABCD                     [Copy invite link] (moon) (sound) (?) (exit)   |  masthead 64px, --banner
+--------------------------------------------------------------------------------------------+
|  content width min(1820px, 100% - 48px), padding-block 24px                                |
| +------------------------------------------------------------------+ +-------------------+ |
| | TURN BANNER (--soft): Your turn / Roll dice | gold coin  ...  0:42 [1][2][Throw] [Pass]| | | Player order      | |
| +------------------------------------------------------------------+ | 1 Ann (you) Online| |
| +-----------------+ +----------------------------------------------+ | 2 Bo        +3(c) | |
| | Leaderboard     | | Market                                       | +-------------------+ |
| | 1. Ann  (c)(c)  | |  Establishments · 1–6            12 in deck  | | Dice odds  42% 1.3c| |
| |   [1 grain][..] | |  [card][card][card][card][card] ->scroll     | |  odds tables x2   | |
| | 2. Bo ...       | |  Establishments · 7–12                       | | Turn order (steps)| |
| +-----------------+ |  [card][card][card][card][card]              | +-------------------+ |
| | Landmark mods   | |  Landmarks                                   | | Chat|Game Log|Ctrl| |
| | [56px tiles]    | |  [card][card][card][card][card]              | |  feed 192px       | |
| +-----------------+ |  (dice fly over this panel)                  | |  [input ][Send]   | |
| | Bank card       | |                                              | +-------------------+ |
| +-----------------+ +----------------------------------------------+ | Your city (span 2)| |
| +------------------------------------------------------------------+ | View Bo | View Cy | |
| | Your city   (c)(c) 1/3 landmarks          [2D|3D] [filters x10]  | +-------------------+ |
| | +--------------------------------------------------------------+ |                       |
| | |   3D island canvas, height clamp(300px, 46vh, 500px)         | |                       |
| | +--------------------------------------------------------------+ |                       |
| +------------------------------------------------------------------+                       |
+--------------------------------------------------------------------------------------------+
                                                     notifications stack bottom-right, 340px
```

Grid definitions:

```css
.room-view { width: min(1820px, calc(100% - 2 * var(--gutter))); padding-block: var(--space-5); }        /* :184 */
.table-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 320px); gap: var(--space-3); align-items: start; } /* :186 */
.table-sidebar { display: grid; min-width: 0; gap: var(--space-3); }                                     /* :187 */
.game-stage { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-3); } /* :289 */
.market-neighborhood { display: grid; grid-template-columns: minmax(145px, 22%) minmax(0, 1fr); gap: var(--space-3); align-items: stretch; } /* :344 */
.market-side { min-width: 0; display: flex; flex-direction: column; gap: var(--space-3); }               /* :345 */
@media (min-width: 1001px) { .market-side { contain: size; min-height: 400px; } }                        /* :627-629 */
```

`contain: size` makes the left column match the market's height, and the leaderboard scrolls inside it (`flex: 1; overflow-y: auto`, `:481`). The bank card is pushed to the bottom with `margin-top: auto` (`:504`).

Card rows are horizontal scrollers sized to show five cards:

```css
.card-row {
  display: grid; grid-auto-flow: column; grid-auto-columns: max(205px, calc((100% - 4 * var(--space-2)) / 5)); gap: var(--space-2);
  padding: var(--space-1); margin: calc(-1 * var(--space-1)); overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin;
}
.market .card-row { grid-auto-columns: max(142px, calc((100% - 4 * var(--space-2)) / 5)); }
```
(`style.css:387-391`). The mouse wheel scrolls rows sideways (`scroll.ts`, wired in `GameTable.tsx:107-116`).

The turn banner is a three-column grid: heading left, roll total centred, actions right (`style.css:292-312`):

```css
.turn-controls { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: var(--space-2) var(--space-3); padding: var(--space-3) var(--space-4); background: var(--soft); }
.turn-controls:has(.dice-tray) { grid-template-columns: minmax(0, 1fr) auto; }
```

The 3D city scene is a fixed-height box: `height: clamp(300px, 46vh, 500px)`, `border-radius: var(--radius-lg)`, `background: var(--bg)`, `touch-action: pan-y` (`:355-358`). In the finale it grows to `clamp(380px, 62vh, 680px)` and takes the market's place (`:360`, `GameTable.tsx:153-158`). The canvas resizes with a `ResizeObserver` (`CityScene.tsx:74`); the camera frames the built area, not the whole island, so buildings stay large (`world.ts:333-347`). No `cqw` or container queries.

### Home (`main.tsx:70-102`, `style.css:163-181`)

```
+----------------------------------------------------------------------+
| masthead (content width min(1200px, 100% - 48px) on home)            |
+----------------------------------------------------------------------+
|  A PRIVATE TABLE FOR 2–5 PLAYERS          +------------------------+ |
|  Dice Mogul 2   (huge serif, "2" blue)    | [Create game|Join game]| |
|  Roll the dice, earn coins, and build...  | Start a private table  | |
|   /wheat\ [radio tower] /bakery\          | Display name [_______] | |
|   -7deg     overlap      +7deg            | Room password  Optional| |
|                                           | [ Create game ]        | |
|                                           +------------------------+ |
+----------------------------------------------------------------------+
                       legal footer pill, fixed bottom centre
```

```css
.home { display: grid; grid-template-columns: 1.5fr 1fr; align-items: center; gap: clamp(24px, 5vw, 76px);
  min-height: calc(100svh - var(--header) - 1px); padding-block: var(--space-6); }
.city-art img { width: 36%; border: 4px solid var(--surface); border-radius: 20px; box-shadow: var(--shadow); }
.field-art { transform: rotate(-7deg); }
.tower-art { z-index: 1; margin-inline: -3%; }
.bakery-art { transform: rotate(7deg); }
```

Lobby (before the game) puts `.room-stage` in the main column: a panel with the radio tower art at `width: 40%` beside "Lobby" in `--text-title` (`style.css:188-192`). Join screen: `.centered` 480px panel, `margin: 56px auto` (`:181`).

### Breakpoints (`style.css:626-696`)

- `max-width: 1000px`: sidebar `minmax(248px, 280px)`; market-neighborhood becomes one column; `.market-side` becomes a grid `minmax(0, 1fr) minmax(90px, 130px)` with the leaderboard spanning two rows and `max-height: min(45dvh, 390px)`; landmark modifiers `min-height: 68px`.
- `max-width: 780px`: `--gutter: 14px`; icon buttons 36px; home becomes one column and the art strip `width: min(75%, 320px)` with 3px borders; `.table-grid` one column, sidebar first in the lobby and last in game (`.room-view:has(.game-stage) .table-sidebar { grid-row: auto; }`); cards `max(140px, 43%)`; city buttons three across; **the turn banner becomes a fixed bottom bar**: `position: fixed; inset-inline: var(--gutter); bottom: max(8px, env(safe-area-inset-bottom)); z-index: 2;` with `padding-bottom: calc(145px + env(safe-area-inset-bottom))` on the room and the notification stack lifted to `bottom: calc(135px + …)`.
- `max-width: 600px`: banner is a two-row grid `minmax(0, 1fr) auto` / `auto minmax(17px, auto)`; the second row is always reserved so the bar never changes height; the wallet word hides, leaving the coin; dice tray moves to row two.
- `max-width: 575px`: masthead wraps to two rows when a room code is shown; market side column `100px`; modifier tiles 36px; leaderboard rows one column; stats table uses compact column labels at `.625rem`.

## 4. Components

**Masthead** (`main.tsx:302-325`, `style.css:149-160`). Banner-blue strip, 64px, 1px outline bottom border. Brand is a 34px accent tile holding a 19px stroked city icon, then the name in 700.

```css
.brand span { display: grid; place-items: center; width: 34px; height: 34px; border-radius: var(--radius-md); background: var(--accent); color: var(--on-accent); }
```
Icons are inline SVG, `viewBox 0 0 24 24`, `stroke-width 1.7`, round caps and joins, `fill none` (`main.tsx:29-42`). The favicon repeats the tile: `rect rx=11 fill=#005bb8` with the white city stroke (`public/favicon.svg`).

**Buttons** (`style.css:115-134`).

```css
.primary, .secondary { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2);
  border: 1px solid var(--accent); border-radius: var(--radius-md); font-weight: 700; padding: var(--space-2) var(--space-4); }
.primary { background: var(--accent); color: var(--on-accent); }
.secondary { background: var(--surface); color: var(--accent); }
.primary:hover:not(:disabled) { filter: brightness(1.12); }
.secondary:hover:not(:disabled) { background: var(--soft); }
button, .icon-button { min-height: var(--control); cursor: pointer; }
button:disabled { opacity: .55; cursor: not-allowed; }
```
Icon buttons are 44px transparent squares that fill `--soft` on hover. Segmented control and activity tabs: `--soft` track with 4px padding; the pressed button becomes a white chip with `box-shadow: 0 1px 4px #0002`.

**Inputs** (`style.css:135-142`): label is a grid with 8px gap, 700 weight; input `min-height: 44px; border: 1px solid var(--outline); border-radius: 8px; background: var(--bg)`. Optional hints sit beside the label in `--text-sm` 400 muted via `label:has(> .muted)`.

**Market card** (`Cards.tsx:221-258`, `style.css:394-428`). Structure: `.table-card > .card-picture > (.card-meta [activation chip, ×count, cost coin] + img)` then `.card-title` (name with the category symbol glued to the last word) and `.card-effect`.

```css
.table-card, .card-preview { --category: #577578; background: var(--card-paper); color: var(--card-text); }
:is(.table-card, .card-preview)[data-color="red"] { --category: var(--card-red); }
/* blue, green, purple, landmark likewise; bank uses --card-bank */
.table-card { min-width: 0; min-height: 0; display: grid; align-content: start; gap: var(--space-2); padding: var(--space-2);
  border: 1px solid var(--outline); border-top: 4px solid var(--category); border-radius: var(--radius-lg); text-align: start; }
.table-card .card-picture img { display: block; width: 100%; height: auto; aspect-ratio: 1.18; object-fit: contain; padding: var(--space-1); }
.card-meta { display: flex; align-items: center; gap: var(--space-1); min-height: 28px; font-size: var(--text-base); font-weight: 700; }
.card-meta > .coin { margin-inline-start: auto; }
.table-card[data-unaffordable] { border-top-color: var(--muted); opacity: .78; }
.table-card[data-unaffordable] .card-picture img { filter: grayscale(1) brightness(.86); }
```
Activation numbers are joined with ` · ` ("2 · 3"); persistent landmarks show `∞` (`Cards.tsx:130-137`). In a city (2D mode) the card is `inline` and prints the full effect, copies, activation numbers and coins earned under a 1px rule (`style.css:423-428`).

**Card preview** (`Cards.tsx:260-288`, `style.css:461-477`). Hover or focus on a market card portals a `.panel.card-preview-expanded` centred on the card, width `max(318px, 1.89 × card width)`, with a 4px category top border, the art at `height: min(232px, 38dvh)`, full text at `--text-base`, and a full-width primary "Buy X for N coins" button. Mini cards get a 192px `.card-preview-mini` below them.

**Category symbols** (`Cards.tsx:10-36`, `style.css:431-436`). 24-unit stroked SVG paths, `stroke-width 2`, sized `1.13em`, coloured by category: cup red; fruit, gear, flower, grain blue; shop, combo, clover green; major, robber purple; landmark, trophy, bag brown. Effect text auto-swaps "N coins" for a coin disc and "grain establishment" for the symbol (`Cards.tsx:57-67`).

**Coins** (`Cards.tsx:38-53`, `style.css:438-450`). A round disc with the number inside; balances are broken into gold 10s, silver 5s and bronze 1s with `×n` counts.

```css
.coin { display: inline-grid; place-items: center; min-width: 1.45em; height: 1.45em; padding-inline: .13em;
  border: 1px solid #734522; border-radius: 50%; background: #e9ac74; color: #482a18;
  font-size: .9em; font-weight: 800; line-height: 1; vertical-align: .03em; box-shadow: inset 0 0 0 1px #ffffff48; }
```

**Mini card chip** (`style.css:452-459`): `inline-flex`, `min-height: 26px`, 6px radius, `--text-xs` 700, showing activation range, symbol and `×n`. Used for leaderboard holdings and the ten city filter toggles (32px squares; pressed gets `outline: 2px solid var(--accent); outline-offset: -2px`).

**Player rows** (roster `style.css:195-212`, leaderboard `:480-492`). Inset rows on `--bg` with a 4px `--player-color` left stripe. The active roster row tints itself: `background: color-mix(in srgb, var(--player-color) 30%, var(--surface)); outline: 2px solid var(--player-color); outline-offset: -2px;`. Seat number is a 24px disc in the player colour. A green `+coin` or red `−coin` shows the last roll's change.

**Landmark modifiers** (`style.css:493-503`): 56px tiles of cream card paper with the art and a 3px `--player-color` bottom border.

**Bank** (`MarketSidebar.tsx:31-34, 494-496`): a `.table-card.bank-card` with an `∞` coin, a black (dark mode: yellow) top border and the `table-bank.webp` art at `aspect-ratio: 1.5`. It is the coin-flight anchor for purchases.

**References panel** (`References.tsx`, `style.css:214-263`). Two `<details>`: "Dice odds" (two compact tables, `--text-2xs`, outlined cells, payout cells tinted `color-mix(in srgb, var(--highlight) 32%, var(--surface))`, the rolled cell solid `--highlight`; hover shows a cream tooltip listing the cards) and "Turn order" (eight steps with a 3px category-coloured stripe; the current step gets `--banner` fill and a 2px outline).

**Activity** (`main.tsx:105-157`, `style.css:265-281`). Tabs Chat / Game Log / Table Controls on a `--soft` track with an 8px `--alert` unread dot; feed 192px tall; messages are `--bg` rows with a 3px stripe in the sender's colour; input and primary Send under a 1px rule.

**Turn banner** (`GameTable.tsx:130-148`). Left: "Your turn" h2 at `--text-lg` with the phase in muted below, then a vertical 1px divider and a 1.75rem gold coin with "your coins". Centre: "Rolled 3 + 4 = 7". Right: a tabular `m:ss` clock, the dice tray or Pass, or "Nudge: Name" with a red `×n` pill counter.

**Dice.** `Dice.tsx`, `dieRenderer.ts` and `style.css:506-541` draw pink `#ff69ae` and green `#14864d` dice that fly over the market panel. Another guide covers dice rendering in full, so they are not described here.

**City panel** (`GameTable.tsx:174-194`). Heading row: "Your city", balance and "1/3 landmarks"; right side a small `2D | 3D` segmented control (`min-height: 32px`, `--text-xs`) and the filter chips. Hovering a 3D building lifts it `.16` units and shows a `.city-tip` card: cream panel, 4px category top border, an uppercase category line in the category colour, effect, and a `dl` of Value / Owned / Coins produced (`CityScene.tsx:25-45`, `style.css:377-386`).

**Effect choice** (`EffectChoice.tsx:50-78`, `style.css:325-341`). An extra panel in the stage. Selectable cards get `role="radio"`; the picked one gets `outline: 3px solid var(--accent)` and a `::after` pill "✓ Selected"; the rest dim to `opacity: .6`.

**Notifications** (`Notifications.tsx`, `style.css:552-563`). Fixed bottom-right stack, 340px wide, panels with a 4px accent left stripe. Votes carry Yes/No buttons, and the button showing your vote is primary.

**Results** (`Results.tsx:256-299`, `style.css:565-601`). This panel replaces the turn banner. The title reads "Final leaderboard · Ann wins!". Each row has a 2px border in the player colour. The winner row is bigger: `--banner` fill, a trophy instead of a rank, and text at `clamp(1.35rem, 3vw, 2rem)`. Honour icons (most nudges, slowest thinker and others) carry tooltips, and the winner row has a Congratulate button. "Show detailed statistics" opens a 1240px dialog with a sortable table, and your own row is tinted with your player colour.

**Dialogs** (`style.css:283-286`): `.panel.rules`, 540px wide with 24px padding, over a `--scrim` backdrop.

**Legal footer** (`public/legal.js`). A fixed pill at the bottom centre: `rgba(17,17,17,.74)` background, white 12px system font, link in `#ffd166`, shown on the home screen only.

## 5. Art direction

There are three art systems.

**Card illustrations: generated raster dioramas** (`ARTWORK.md`, `public/art/*.webp`). There are 40 square WebP files, one per card id (`bakery.webp`, `radio-tower.webp` …), about 33 to 37 KB each and 480px square (inferred from the rendered file). Their style is described as "hand-painted wood and paper clay": a single isometric miniature building on a cobbled or grass plinth, warm material colours, soft contact shadow, all on a flat warm-beige ground (`ARTWORK.md:3`). The bank prompt shows the house style (`ARTWORK.md:9`): "three-quarter isometric view … Detailed hand-painted toy-city diorama, soft highlights and contact shadows, warm material colors … Centre the entire object … No text, no card frame, no numbers, no interface."

Runtime cut-out (`src/client/BuildingArt.tsx:6-49`). The beige ground is removed by a flood fill that starts at the image edges, so cream walls inside the building survive. The art then floats on the card paper in either theme:

```ts
function visit(pixel: number) {
  if (visited[pixel]) return;
  visited[pixel] = 1;
  const index = 4 * pixel;
  const r = data[index], g = data[index + 1], b = data[index + 2];
  if (r < 198 || g < 173 || b < 138 || r < g || g < b ||
    !corners.some(corner => Math.abs(r - data[corner]) + Math.abs(g - data[corner + 1]) + Math.abs(b - data[corner + 2]) < 72)) return;
  queue[size++] = pixel;
  data[index + 3] = 0;
}
// seed every edge pixel, BFS over 4-neighbours, putImageData, canvas.toBlob(..., 'image/webp', .91)
```
`img[data-sprite-pending] { visibility: hidden; }` (`style.css:109`) hides the beige original until the cut-out is ready.

**3D city: baked low-poly vertex-coloured primitives** (`src/client/city3d/`). The renderer is three.js `WebGLRenderer` with antialias, pixel ratio capped at 2, and PCF shadows from a 2048 sun map. The camera is a 30° perspective at pitch `.74` rad, and the sun direction is `(-.5, 1, .42)` (`world.ts:37-41, 89-101`). Fog starts at the page `--bg`, so the sea melts into the page (`world.ts:149-153`). Every building is a `Kit` of boxes, gables, tapers, cylinders and icosahedra merged into one unindexed mesh with per-vertex colour. "Unindexed triangles get one normal per face, which is what gives the models their facets" (`kit.ts:33`). Windows and lamps use a `GLOW` slot that becomes emissive amber at night. Core helper (`kit.ts:16-35, 131-144`):

```ts
function merge(parts: Part[]) {
  const positions: number[] = [], colors: number[] = [];
  const point = new THREE.Vector3();
  for (const part of parts) {
    const flat = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    const source = flat.getAttribute('position');
    scratch.set(part.color === GLOW ? 0xffffff : part.color);
    for (let index = 0; index < source.count; index++) {
      point.fromBufferAttribute(source, index).applyMatrix4(part.matrix);
      positions.push(point.x, point.y, point.z);
      colors.push(scratch.r, scratch.g, scratch.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
// Kit.build(): solid parts -> Mesh(merge(solid)) castShadow/receiveShadow; GLOW parts -> second mesh. Material: MeshLambertMaterial({ vertexColors: true }).
```

Drawing grid. Each model is built in a unit lot at about 1.2 units across and enlarged by `MODEL_SCALE = { establishment: 1.18, landmark: 1.5 }`. An establishment stands on a `.635` tinted disc and a `.59` stone pad that is `.08` high; a landmark stands on `1.12` / `1.06` pads `.1` high (`models.ts:17-21, 587-599`). Lots sit on a hex honeycomb with `LOT_STEP = 1.5` that fills from the centre outwards and front first. The centre hex plus its ring of six is a stone town square with four lamp posts, and the first landmark goes there (`layout.ts:28-60`, `island.ts:73-79`). Islands are a sand skirt plus a grass plateau with a wobbly shoreline: `r + .22 sin 3a + .15 sin 5a + .1 sin 8a` (`island.ts:35-37`). The ring of trees, pines and rocks scales with the radius, and each island gets a small sailboat. Shallows and foam are ribbon rings around it. The sea is a 150×150 plane with 72 segments and jittered vertices, so it renders flat-shaded with irregular facets, and it swells by `.04` (`world.ts:103-122, 403-408`).

3D palette (`models.ts:5-14`):

```ts
cream 0xf6e7cf, white 0xfaf6ee, beige 0xe8d5b0, stone 0xdcd5c8, rock 0xa9a59c, slate 0x5f6883, dark 0x474b55,
wood 0xc9925f, timber 0x8c5c3e, soil 0xbd9166, sand 0xf1dfa6, grass 0xa8db72, leaf 0x74c267, pine 0x4fa46a,
sage 0x8fb893, wheat 0xf4d264, terracotta 0xe8826a, red 0xe55a50, burgundy 0xa63a4c, pink 0xf7a8ba,
orange 0xf59b4c, yellow 0xf9d458, gold 0xf7bb2f, brass 0xc99a3f, teal 0x5fbcae, copper 0x62a58a, blue 0x6ea4dd,
navy 0x4d5d86, sky 0xa9d8f5, purple 0xa98ad2, plum 0x7a4f9a, metal 0xc4cfd6, steel 0x8e9aa6, brick 0xcc6f55
TINT (pad ring by category): red 0xeb9690, blue 0x93bdea, green 0xa3d49d, purple 0xc5a8e0, landmark 0xeabf6c
```
Each model copies its card's illustration, with the same building, colours and props, in a few dozen facets (`models.ts:95`). Striped awnings alternate two colours in 0.12-wide slabs tilted `.5` rad (`models.ts:44-48`).

**UI icons: hand-written SVG strokes** (`Cards.tsx:10-28`, `main.tsx:29-42`) on a 24-unit grid, plus the `DiceGlyph` pip glyph. No emoji, and no icon font.

## 6. Motion and feedback

| Trigger | Motion | Source |
|---|---|---|
| Any button or summary click | WAAPI press: scale 1, .96 at 25%, 1.015 at 62%, 1; 180ms ease-out. Nudge button: .9 / 1.07 over 260ms. A sine click at 630 to 320Hz, 55ms | `sound.ts:60-100` |
| Button hover | `transition: background-color .15s, filter .15s` (only with no-preference) | `style.css:699-701` |
| Card preview open/close | `card-grow` scale .73 to 1, opacity .45 to 1, `.19s ease-out`; `card-shrink` `.16s ease-in` | `style.css:467-477` |
| Mini preview / city tip | opacity fade `.14s ease-out` in, `.12s ease-in` out | `style.css:472-477, 377` |
| Purchase or payout | A coin (metal by amount) or a 96px card flies from the source to the anchor along an arc: scale .72, then 1.08 at 18% rising 28px, then .96 at 82%, then .6 fading out; ease-in-out. The card takes 900ms and finishes at `PURCHASE_FLIGHT_MS`; coins use `COIN_FLIGHT_MS` | `TableMotion.tsx:88-96` |
| Leaderboard reorder | FLIP translateY, 440ms `cubic-bezier(.2,.7,.3,1)` | `MarketSidebar.tsx:443-460` |
| 2D card activates | Shake translateX 0, -4, 4, -2, 2, 0 px over 520ms ease-out | `Cards.tsx:174-184` |
| Landmark modifier triggers | `modifier-pulse` 2.6s: three red glow flashes `0 0 9px 3px` | `style.css:499-503` |
| Nudged | The whole `.room-view` shakes ±5px over 280ms. In 3D the island dips, buildings bob west to east (each 420ms, staggered across 460ms), and a white ripple ring expands for 900ms. A desk-bell sound plays | `Notifications.tsx:342-352`, `city3d/effects.ts:182-207` |
| Nudge counter / notices | `nudge-fade` 1.5s / 3s; timed notices `notice-fade` 8s linear | `style.css:560-563` |
| 3D building earns | Every copy hops (680ms, squash-stretch). Gold coin discs burst out, 45ms apart, each 900ms. A yellow "+N" sprite with a brown outline rises 1.1 units over 1500ms with `ease.back` pop | `city3d/effects.ts:74-144` |
| 3D building built | Grows with `ease.back` over 620ms from .7 above the ground, after the card flight; 8 dust puffs spread out over 700ms | `city3d/effects.ts:154-175` |
| 3D city switch | Camera glides 1100ms with cubic in-out and rises mid-flight by 12% of the distance | `world.ts:375-383` |
| 3D hover | The building lifts .16, easing 22% per frame; the cursor becomes `help` | `world.ts:415-418` |
| Game over (3D) | Scene grows (`finale-rise` .7s `cubic-bezier(.2,.8,.2,1)`). The winner's landmarks cheer. One missile per loser: rise 900ms, hold 250ms, flight 1300ms, impact flash (white overlay .9 to 0 over 700ms), fireball, and the island chars to soot `0x2b2726`. Then a settle of 1500ms and a pull-back of 1800ms | `city3d/finale.ts`, `CityScene.tsx:68`, `style.css:360-361` |
| Winner | Paper confetti: 64 pieces full-screen, 14 in the row. Each piece falls, sways and tumbles in 3D on its own seeded timing | `Results.tsx:150-187`, `style.css:603-624` |
| Congratulate | Confetti burst. With sound 0 it adds canvas streamers (14 ribbons from the sides, 4s, copied from Wits and Wagers) and the `confetti-pop` mp3 | `ribbons.ts`, `Results.tsx:189-216` |

Easings in 3D (`effects.ts:18-22`): `out = 1-(1-t)^3`, `inOut` cubic, `back = 1 + 2.70158(t-1)^3 + 1.70158(t-1)^2`.

Sound cues are synthesised with WebAudio, except the two confetti mp3 files: `roll` (six triangle taps stretched to the dice duration), `income` (rising sine triad), `taken` (falling triangle), `spent`, `win` (arpeggio into a chord), `activation` (85Hz thump), the nudge bell, and the click (`sound.ts:7-33`).

Reduced motion (`style.css:702-707`, plus `matchMedia` checks in every WAAPI and 3D effect) turns these off: confetti, card flights, shakes, the leaderboard FLIP and 3D effects. Previews snap open, and the modifier pulse becomes a stepped blink.

## 7. Skill prompt

```markdown
Build a sunny toy-town tabletop: sky-blue page, white rounded panels, cream cards topped with painted isometric miniatures, and a faceted low-poly 3D island for each city.

Tokens (on :root, nothing else):
--bg #e6f5ff; --surface #fff; --ink #112e4e; --muted #3e5972; --outline #a9d3ef; --soft #d4eeff; --accent #005bb8; --on-accent #fff; --banner #a9e1ff; --danger #a02d23; --alert #d84130; --focus #d17b40; --highlight #ffd230; --highlight-ink #2c2100; --scrim #071d30a0; --shadow 0 12px 35px #112e4e14.
Icon colours: --red #9c253b --blue #205c9b --green #276638 --purple #734296 --brown #86502b.
Card faces: --card-paper #f5e7d0 --card-text #3b3029, plus category borders --card-red #b94948 --card-blue #3873ab --card-green #5a8e58 --card-purple #8d61a2 --card-landmark #b77a34.
Dark theme (:root[data-theme="dark"], moon/sun toggle saved to localStorage): bg #191a1c, surface #242527, ink #f3f4f6, muted #c8cbd0, outline #555960, soft #36393d, accent #a5d8ff, on-accent #142744, banner #303236, danger #ffb8a9, card-paper #171719, card-text #f4eee6, icons #ff9baa #92c9ff #a1dba9 #d9aaf5 #f3bc87. The turn banner stays a light grey tray (#c9cdd3) with light-theme ink and accent.
Spacing: 4px grid (4 8 12 16 24 32), gutter 24px (14px under 780px). Radii: panel 16, card 12, button 8, row 6. Controls 44px, small 36px; header 64px.
Player colours, passed as --player-color: #ff4cab #ff781f #269dff #bd64ff #31ce67.

Fonts. DM Sans Variable for all UI (400, 700, 800 for coin numerals); DM Serif Text 400 only for h1, letter-spacing -.03em. Steps: .6875 .75 .8125 .875 1 1.125rem, titles clamp(1.75rem,3vw,2.25rem), home hero clamp(3rem,6.9vw,6.4rem) at line-height .98 with the last word in --accent. Eyebrows .75rem 700 uppercase .08em. Tabular-nums for numbers.

Layout. Top bar in --banner, 1px outline under it: a 34px accent tile with a white stroke icon, the name in 700, and on the right "Copy invite link" plus 44px icon buttons. The room is min(1820px, 100% - 48px) on a grid of minmax(0,1fr) minmax(280px,320px). Main column: turn banner, then [rail minmax(145px,22%) with leaderboard, modifiers, bank | market], then the city panel. Sidebar: player order, references, tabbed Chat / Game Log / Table Controls. Under 1000px the rail stacks; under 780px one column, and the turn banner becomes a fixed bottom bar with a reserved second row.

Components. Panel: surface, 1px outline, radius 16, --shadow. Card: card-paper, 1px outline, 4px top border in its category colour; a white activation chip ("2 · 3") with the cost coin pushed right, then art at aspect-ratio 1.18 (object-fit contain), a bold title with the category symbol glued to its last word, and the effect at .8125rem. Unaffordable cards: opacity .78, greyscale art. Card rows scroll sideways, five visible. Coins are round numbered discs, weight 800, inset white bevel: bronze #e9ac74/#734522, silver #dae2ec/#596f8d, gold #ffcf69/#906023; balances break into 10s, 5s and 1s. Primary buttons are solid accent; secondary are white with accent border and text. Segmented controls: --soft track, white raised chip. Player rows: --bg insets with a 4px --player-color left stripe; the active row tints 30% toward its colour. Hover previews enlarge the card into a centred panel with a full-width Buy button.

Art. One square isometric "hand-painted wood and paper clay" miniature per card on flat warm beige, no text or frame. At runtime flood-fill the beige from the edges to transparent so the building floats. For 3D, merge boxes, gables, tapers, cylinders and icosahedra into one unindexed vertex-coloured Lambert mesh so every face is a flat facet; windows and lamps go in a second mesh that glows amber in dark mode. Each model stands on a stone pad ringed in a pastel category tint. Islands: grass plateau over a sand skirt, sine-wobbled shore, foam ring, stone town square. Camera 30° at pitch .74; fog colour is the page --bg.

Motion. Button presses squish (.96 then 1.015, 180ms). Previews scale from .73 over .19s ease-out. Coins and cards arc between anchors. Activated cards shake ±4px for 520ms. In 3D, earning buildings hop, throw gold coins and float a yellow "+N"; new ones pop in with back easing and dust. Paper confetti for the winner. Respect prefers-reduced-motion.

Do not:
- add gradients, grain or textures to the chrome;
- use emoji or icon fonts (draw stroked 24-unit SVGs);
- use the serif outside h1;
- use blue focus rings (focus is #d17b40);
- texture or smooth-shade the 3D models;
- box the card art;
- let the phone turn bar change height.
```
