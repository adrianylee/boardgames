# Sea Salt & Paper: style reference

Source: `board-games/sea-salt-and-paper/public/` at commit `e42db17` (2026-11-17). All paths below are relative to `public/` unless they start with `src/` or `prototypes/`. Two themes ship. **Paper & Cloth** (`themes/origami/`, id `origami`) is the default because it is first in `themes/index.json:2-10`. **Craft Table** (id `craft`) is the base stylesheet with no overrides (`themes/index.json:11-16`). Paper & Cloth is layered on top of Craft Table, so everything in Craft Table applies to both unless a `[data-theme="origami"]` rule overrides it.

**About the hub screenshot.** `hub/public/art/shots/sea-salt-and-paper-960.jpg` was taken on 2026-11-16 (hub commit `d72c71c`) during the corkboard version of Paper & Cloth (`4e152f6`: "Home and lobby become pinned notes on a corkboard; the board gets pinned craft tools and a pinned log"). Commit `f09bafd` (2026-11-17) deleted the corkboard, the green cutting-mat board, the knitted sea, the pinned tools and the "vivid field" card faces. The screenshot is still right about the column layout, the tilted taped notes in the sidebar, the three-pile sea row, the dashed opponent boxes and the Played | Your hand mat. It is wrong about the page background (now kraft, not cork), the board surface (no cutting mat), and the card faces (now linen with a deckle-cut panel). This file describes the current source. Corkboard leftovers in the markup do nothing: `index.html:43-44` still has `.pc-tagart.pc-only` spans, and no stylesheet styles them.

---

## 1. Identity

The screen is a kraft-paper craft table. Hand-lettered paper notes are taped to it at slight angles. A shallow teal "sea" tray holds the piles, and a translucent paper mat holds your hand. Under Craft Table the cards are cream paper with thick dark-brown ink outlines, hard offset shadows like a sticker sheet, and outlined folded-paper models. Under Paper & Cloth the cards are linen-textured with a deckle-cut coloured paper panel, soft lifted shadows, a stitched name label and a teal cloth back. The mood is warm, tactile and seaside. You know it at a glance from the Caveat handwriting on taped, tilted notes, the teal and coral accents on tan, and the faceted low-poly sea creatures.

## 2. Tokens

### Colour variables (Craft Table base, `style.css:3-11`)

| Variable | Value | Role |
|---|---|---|
| `--table` | `#c9a777` | page kraft colour (also `<meta name="theme-color">`, `index.html:6`) |
| `--table-grain` | `rgba(90,60,20,.06)` | diagonal grain lines on the page |
| `--ink` | `#3a2c1c` | all text, outlines, borders, facet strokes |
| `--paper` | `#fbf5e6` | notes, buttons, card face, toasts, modals |
| `--accent` | `#2f8f8a` | teal: score bars, room code, calm banner, card backs |
| `--accent2` | `#e2634a` | coral: primary button, your score bar, selection, focus ring, turn highlight |
| `--sea` | `rgba(47,143,138,.2)` | sea tray fill (teal at 20%) |
| `--mat` | `rgba(251,245,230,.5)` | hand mat fill (paper at 50%) |
| `--shadow` | `var(--ink)` | hard offset shadows |
| `--muted` | `rgba(58,44,28,.7)` | secondary text |
| `--card-face` | `var(--paper)` | card background |
| `--facet-line` | `var(--ink)` | stroke on folded-paper polygons |
| `--back` | `var(--accent)` | card back colour |
| `--tape1` / `--tape2` | `rgba(47,143,138,.55)` / `rgba(226,99,74,.55)` | translucent washi tape on notes (teal, coral) |
| `--font-hand` | `Caveat,cursive` | headings, numbers, banner |
| `--font-body` | `Nunito,system-ui,sans-serif` | everything else |
| `--font-card` | `"Josefin Sans",system-ui,sans-serif` | Craft Table card names (`style.css:190`) |
| `--card-w` / `--card-h` | `177px` / `246px` (138 / 192 under 900px) | table and hand cards (ratio about 0.72) |
| `--mini-w` / `--mini-h` | `75px` / `105px` (60 / 84 under 900px) | played duos, result rows, opponents' open hands |

Hard-coded colours outside the variables:

- End-turn red `#d8432f`, its sub-label `#ffe9e3` (`style.css:244-245`). Low-deck count `#c8452f` (`style.css:73`).
- Modal scrim `rgba(40,28,14,.55)` (`style.css:110`). End-turn glow `rgba(255,150,132,.95)` and `rgba(255,120,100,.75)` (`style.css:146`).
- Player seat colours `["#e2634a", "#2f8f8a", "#d79a2b", "#7a5fc0"]` in seat order (`src/engine.js:47`). They are passed as `--pc` to avatar discs and result-row left borders.
- Card suit colours, `COLORS` (`cards.js:119-120`): navy `#27457c`, sky `#7cc4e8`, black `#3a3f4b`, yellow `#f1c84b`, green `#9ccf8e`, purple `#a58ad6`, grey `#b9c0cc`, light orange `#f6bd8c`, orange `#e8792e`, pink `#f0a9c0`, white `#f6f3ea`. Each card sets `--c` to its hex. Confetti cycles through the same list (`app.js:200`).
- Event hues, `EVENT_HUE` (`cards.js:72-73`), and Paper & Cloth event group colours `--g`: points `#f1c84b`, rule `#f0a9c0`, new `#9ccf8e`, default `#f6bd8c` (`themes/origami/theme.css:194-196`).
- Legal footer: `rgba(17,17,17,.74)` pill, white 12px system font, link `#ffd166` (`legal.js:9-10`).

### Paper & Cloth additions (`themes/origami/theme.css:6`, `themes/origami/cards.js:96-105,140-141`)

It does not override any `:root` colour. It adds:

- `--ori-r: calc(var(--card-w) * .0763)` (card corner, 13.5px at 177px) and `--ori-mini-r: calc(var(--mini-w) * .1)`.
- `--ori-linen`, a `url(data:...)` 96px canvas linen tile, and `--ori-back`, a blob URL of the cloth back SVG. Both are set on `<html>` by `cards.js:140-141`.
- Card linen `#eee4cf`. Art panel `mix(hex,"#fffaf0",.3)`. Wave strip `mix(hex,"#fffaf0",.58)`. Label `#fbf5e6` with a dashed `#a08a6a` stitch.
- Back cloth `#2a6f6b`. Wave layers `#3f8d86`, `#5aa39b`, `#86c0b6`. Boat and stitch `#f3ead6`.
- Soft shadow colour `rgba(50,30,10,.35)` and `rgba(50,30,10,.28)`. SVG drop-shadow flood `#3a2410`.
- The theme swatches shown in Settings are `#c9a777 #2a6f6b #eee4cf #e2634a` (`themes/index.json:6`).

There is no dark mode in either theme.

### Fonts (`index.html:10-12`)

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Nunito:wght@500;700;900&family=Josefin+Sans:wght@600;700&display=swap" rel="stylesheet">
```

- **Caveat 600/700.** Every h1, h2 and h3, score numbers, pile captions, the deck count, the banner headline, End turn and Play duo labels, the room code, and the winner line. In Paper & Cloth it also sets the card names and event names.
- **Nunito 500/700/900.** Body text, labels, buttons (900), pills and flags (900, uppercase).
- **Josefin Sans 700.** Craft Table card names only: uppercase, `letter-spacing:.08em` (`style.css:191`).

Type scale as used:

| Element | Size | Source |
|---|---|---|
| `h1` | 40px, line-height .9 | `style.css:17` |
| home/lobby `h1` | 58px | `style.css:38` |
| `h2` | 26px, line-height 1 | `style.css:17` |
| modal `h2` | 34px | `style.css:111` |
| `h3` | 22px | `style.css:17` |
| note `p` | 13.5px / 700 / line-height 1.45 | `style.css:29` |
| `.hint` | 13px / 700 | `style.css:18` |
| log | 12.5px / 700 | `style.css:54` |
| score number | Caveat 24px | `style.css:53` |
| opponent score | Caveat 30px | `style.css:57` |
| pile caption | Caveat 22px | `style.css:69` |
| deck count | Caveat 28px, "left" 18px (23 / 15 under 900px) | `style.css:72-73,123` |
| card name (Craft) | Josefin 19px (15px under 900px) | `style.css:191-192` |
| card name (P&C) | Caveat 700 `16.95cqw` | `themes/origami/theme.css:149-150` |
| role tag (P&C) | Nunito 900 `6.78cqw` | `themes/origami/theme.css:145` |
| corner pill (Craft) | 10px / 900, uppercase | `style.css:81` |
| banner headline | `clamp(48px,9vw,96px)`; P&C `clamp(46px,8vw,88px)` | `style.css:103`, `theme.css:188` |
| End turn / Play duo | Caveat 34px (26px under 640px), wide variant 38px | `style.css:241,255,186` |
| `.flag` | 10.5px uppercase, `.06em` | `style.css:58` |

### Radii, borders, shadows

Wobbly asymmetric radii mark hand-cut paper. Hard offset shadows in ink colour mark Craft Table.

```css
/* style.css */
.btn { border:2px solid var(--ink); border-radius:10px 14px 10px 16px; box-shadow:3px 3px 0 var(--shadow); }      /* :31 */
.sea { border:2px solid var(--ink); border-radius:30px 22px 34px 20px; }                                            /* :68 */
.banner > div { border:4px solid var(--ink); box-shadow:8px 8px 0 var(--ink); border-radius:14px 22px 16px 26px; } /* :100 */
.tip { border:2.5px solid var(--ink); border-radius:12px 16px 12px 18px; box-shadow:5px 5px 0 var(--shadow); }    /* :127 */
.card { border:3px solid var(--ink); border-radius:12px; box-shadow:4px 4px 0 var(--shadow); }                     /* :77 */
.note { box-shadow:3px 5px 0 rgba(0,0,0,.22); }                                                                     /* :26 */
.mat { border:2px solid var(--ink); border-radius:20px; }                                                           /* :86 */
.opp { border:2px dashed color-mix(in srgb,var(--ink) 55%,transparent); border-radius:16px; }                      /* :55 */
```

Pills use `border-radius:99px`, and `input` uses `10px` (`style.css:41`).

Paper & Cloth replaces the hard shadows on cards with soft lifted ones and drops the ink border (`themes/origami/theme.css:9,14`):

```css
[data-theme="origami"] .card { background:none; border-color:transparent; border-radius:var(--ori-r); box-shadow:none; }
.ori-f { ... border-radius:var(--ori-r); box-shadow:0 1px 2px rgba(50,30,10,.35),0 9px 16px rgba(50,30,10,.28); }
```

### Textures

- **Page grain** (`style.css:13-14`). It is fixed, so it does not scroll:
  ```css
  body { background-color:var(--table);
    background-image:repeating-linear-gradient(12deg,var(--table-grain) 0 1px,transparent 1px 7px),radial-gradient(rgba(255,255,255,.18),transparent 70%);
    background-attachment:fixed; }
  ```
- **Craft card back stripes** (`style.css:62`): `background:var(--back) repeating-linear-gradient(90deg,transparent 0 6px,rgba(255,255,255,.25) 6px 8px);`
- **Paper & Cloth linen and fibre** are canvas tiles seeded by a hashed PRNG so they never change between loads (`themes/origami/cards.js:69-71`). Linen is 96px of alternating horizontal brown rows and vertical white columns every 2px plus 260 brown flecks. Fibre is 128px with 280 short quadratic strokes, half white and half brown. They are used as SVG `<pattern>`s, 48px and 64px, inside the card art. Linen is also used as a CSS background via `var(--ori-linen)` on role tags, the deck count tag, the banner and event cards.
- **Deckle cut** is an SVG filter: fractal-noise displacement at scale 1.5 plus a drop shadow (`themes/origami/cards.js:74`). Section 5 has it verbatim.

### Z-layering

| z-index | Layer | Source |
|---|---|---|
| 1 / 5 | `.hand` at rest / hovered or focused | `style.css:89-90` |
| 2 | card corner pill, P&C role and dot | `style.css:81`, `theme.css:145-147` |
| 3 | P&C shine sweep | `theme.css:151` |
| 30 | modal (and the legal footer) | `style.css:110`, `legal.js:9` |
| 44 | P&C flight layer `.ori-fx` | `theme.css:223` |
| 45 | confetti | `style.css:104` |
| 50 | banner | `style.css:100` |
| 60 | toasts | `style.css:106` |
| 80 | hover card tip | `style.css:127` |

## 3. Layout

### Screens

There are three top-level screens (`index.html:16-72`). Only one is visible at a time, toggled with `hidden`.

- `#home` and `#lobby` are `main.screen`: `min-height:100vh; display:grid; place-items:center; padding:30px 16px;` (`style.css:37`). Each holds one `.note.big` card, `width:min(440px,100%)` (`style.css:38`).
- `#game` is the table.
- Fixed overlays: `#banner`, `#confetti`, `#toasts`, `#modal`.

### Table at desktop width (`style.css:50`)

```css
#game { max-width:1240px; margin:0 auto; padding:22px 24px 34px; display:grid; grid-template-columns:240px 1fr; gap:26px; align-items:start; }
```

```
 ┌───────────────────────── #game (max 1240, centred on kraft) ─────────────────────────┐
 │ aside 240px            │ main (1fr)                                                    │
 │ ┌─tape─┐               │ ┌ .opps (flex, gap 18, wrap) ─────────────────────────────┐   │
 │ │Sea Salt│ note.title  │ │┌ .opp dashed ─────────┐ ┌ .opp dashed ─────────┐        │   │
 │ │& Paper │ -1.2deg     │ ││(T) Theo        [0]   │ │(I) Iris  PLAYING [0] │        │   │
 │ │Room..  │             │ ││ fanned backs 51x72   │ │ fanned backs         │        │   │
 │ │(Rules)(Settings)     │ ││ minis of duos        │ │ minis of duos        │        │   │
 │ └────────┘             │ ││ 6 cards in hand ·..  │ │ 5 cards · 1 duo      │        │   │
 │ ┌─tape─┐ +1deg         │ │└──────────────────────┘ └──────────────────────┘        │   │
 │ │Scores  │ srow+bar    │ └──────────────────────────────────────────────────────────┘   │
 │ └────────┘             │ ┌ .sea teal tray, wobbly radius, gap 34, pad 24 ──────────┐   │
 │ ┌─tape─┐ -1.2deg       │ │ [event?]   [Left discard]  [DECK 30 left]  [Right disc.] │   │
 │ │Your turn│ #turnCard  │ │             caption Caveat 22 under each pile             │   │
 │ │status, actions       │ └──────────────────────────────────────────────────────────┘   │
 │ └────────┘             │ ┌ .endbar 1fr 1fr gap 14 (only when it has buttons) ──────┐   │
 │ log (ul, no note)      │ │ [ Play a duo  (white) ] [ End turn  (red #d8432f) ]      │   │
 │  newest first, ink     │ └──────────────────────────────────────────────────────────┘   │
 │  older rows muted      │ ┌ .mat paper 50%, radius 20 ──────────────────────────────┐   │
 │                        │ │ Played (fit-content 260) │ Your hand · N points          │   │
 │                        │ │ mini duos, held event    │ one overlapping row of cards  │   │
 │                        │ └──────────────────────────────────────────────────────────┘   │
 └────────────────────────────────────────────────────────────────────────────────────────┘
                                       legal footer pill shows on #home only (fixed, bottom 8px)
```

Structural rules:

- Sea row (`style.css:68,199`): `display:flex; justify-content:center; gap:34px; margin:22px 0; padding:24px; flex-wrap:wrap;`. With Extra Pepper on, the order is `[event][left][deck][right]` (`app.js:251`).
- Mat (`style.css:86`): `display:grid; grid-template-columns:fit-content(260px) minmax(0,1fr); gap:22px; padding:16px 18px; align-items:start;`.
- End bar (`style.css:185,240`): `display:grid; grid-template-columns:1fr 1fr; gap:14px; margin:-6px 0 18px;`. It is hidden when `:empty`.
- Opponents (`style.css:55`): `.opps { display:flex; gap:18px; flex-wrap:wrap; }` and `.opp { flex:1; min-width:220px; padding:12px 14px; }`.

### The hand: one row that never wraps (`style.css:89`, `app.js:265-325`)

```css
.hand { position:relative; z-index:1; min-width:0; contain:inline-size; display:grid; grid-template-columns:var(--cols); grid-auto-flow:column; grid-auto-rows:var(--card-h); justify-content:center; padding-top:22px; min-height:calc(var(--card-h) + 22px); transition:grid-template-columns .28s cubic-bezier(.2,.8,.3,1); }
.hand .card:nth-child(odd) { rotate:-2deg; } .hand .card:nth-child(even) { rotate:2deg; }   /* Craft only; P&C sets rotate:none */
```

`layoutHand()` measures the hand with a ResizeObserver and writes `--cols` as px tracks. At rest every track is `even*0.85`, so the cards overlap. The card under the pointer, or the focused card, gets a full card-width column and the others squeeze ("spread" mode). If two whole cards will not fit, as on phones, the row keeps even spacing and the open card is raised on top by z-index ("raise" mode). The last track is always `--card-w`. The `grid-template-columns` transition animates the opening.

### Card sizes and scaling

Cards are fixed px through variables, with no `cqw` board scaling. Paper & Cloth card overlays do use container units: `.ori-f { container-type:inline-size }` and the tag, dot and name are sized in `cqw` so they keep their proportions at every card size (`themes/origami/theme.css:15,18-23`). The SVG face is drawn on a 100x140 viewBox stretched with `preserveAspectRatio="none"` (`themes/origami/cards.js:110`).

### Breakpoints

```css
/* style.css:122-123: tablet and phone, one column */
@media (max-width:900px) { #game { grid-template-columns:1fr; padding:14px 12px 30px; } aside { display:grid; grid-template-columns:1fr 1fr; gap:0 14px; } aside .note.title, aside .log { grid-column:1/-1; } .mat { grid-template-columns:1fr; } .sea { gap:14px; padding:16px 8px; }
  :root { --card-w:138px; --card-h:192px; --mini-w:60px; --mini-h:84px; } .cname { font-size:17px; } .deck b { top:calc(var(--card-h) - 40px); font-size:23px; } .deck b i { font-size:15px; } }
@media (max-width:900px) { .cname { font-size:15px; bottom:11px; } }          /* :192 */
@media (max-width:900px) { .card { padding-bottom:27.5px; } }                  /* :196 */
```

At 900px and below the aside moves above the table as a two-column grid. The title note and the log span both columns, and Scores sits beside Your turn.

```css
/* style.css:159,173,236-237,255,281-288: phones */
@media (max-width:640px) { .fancard { --w:96px; height:134px; } .fan { min-height:180px; padding-inline:8px; } .tip { width:250px; } .modal { padding:8px; } .modal-card { padding:20px 12px 16px; } .pickrow { gap:10px; } .dpile { padding:4px; } }
@media (max-width:640px) { .keepwrap { grid-template-columns:1fr; } }
@media (max-width:640px) { .endbar .btn.half { font-size:26px; } .evcard { width:150px; } }
/* keep-picker hand wraps at 76x106 */
```

Paper & Cloth adds one phone rule: `.ev2 .evname { font-size:18px; margin:0 2px 2px; }` (`themes/origami/theme.css:211`).

## 4. Components

### Taped note (the signature panel), `style.css:26-29`

```css
.note { background:var(--paper); padding:16px 16px 18px; box-shadow:3px 5px 0 rgba(0,0,0,.22); position:relative; transform:rotate(-1.2deg); margin-bottom:22px; }
.note::before { content:""; position:absolute; top:-12px; left:50%; width:90px; height:24px; margin-left:-45px; background:var(--tape1); transform:rotate(-3deg); }
aside .note:nth-child(even) { transform:rotate(1deg); } aside .note:nth-child(even)::before { background:var(--tape2); }
```

The notes alternate -1.2deg with teal tape and +1deg with coral tape down the sidebar. Notes have no border.

### Buttons, `style.css:30-34`

```css
.btn { cursor:pointer; font-weight:900; width:100%; margin-bottom:9px; padding:10px 12px; background:var(--paper); border:2px solid var(--ink); border-radius:10px 14px 10px 16px; box-shadow:3px 3px 0 var(--shadow); text-align:left; transition:transform .15s, box-shadow .15s; }
.btn:not(:disabled):hover { transform:translate(-2px,-2px); box-shadow:5px 5px 0 var(--shadow); }
.btn:not(:disabled):active { transform:translate(2px,2px); box-shadow:1px 1px 0 var(--shadow); }
.btn.primary { background:var(--accent2); color:#fff; } .btn.ghost { border-style:dashed; box-shadow:none; background:none; }
.mini { cursor:pointer; background:none; border:1.5px solid var(--ink); border-radius:99px; padding:3px 12px; font-weight:900; font-size:12px; } .mini:hover { background:var(--ink); color:var(--paper); }
```

Buttons are full width and left-aligned by default. They lift up and left on hover and press down and right on click. A `<small>` inside gives a second line (`style.css:32`).

**End bar** (`style.css:240-264`). Big Caveat 34px buttons with `border-width:3px`. "Play a duo" is white with a coral 3px ring when enabled. "End turn" is `#d8432f` with white text. When ending the turn is the only move left, `.done::after` pulses a soft red glow by animating opacity only (`style.css:146-147`).

### Cards (Craft Table), `style.css:77-85,189-196`, markup `cards.js:142-149`

```html
<div class="card" data-t="crab" data-c="navy" style="--c:#27457c" aria-label="Crab, Dark blue">
  <span class="corner">Duo</span><span class="dot" title="Dark blue"></span>
  <svg viewBox="..." class="orig">…facets…</svg><span class="cname">Crab</span></div>
```

```css
.card { position:relative; flex:none; width:var(--card-w); height:var(--card-h); background:var(--card-face); border:3px solid var(--ink); border-radius:12px; box-shadow:4px 4px 0 var(--shadow); display:grid; place-items:center; transition:transform .2s cubic-bezier(.3,1.5,.5,1), box-shadow .2s; user-select:none; }
.card::before { content:""; position:absolute; inset:7px; border-radius:5px; background:color-mix(in srgb,var(--c) 55%,#fff); }
.corner { position:absolute; top:-10px; left:-10px; z-index:2; background:var(--ink); color:var(--paper); font-weight:900; font-size:10px; padding:4px 7px; border-radius:99px; text-transform:uppercase; letter-spacing:.04em; }
.dot { position:absolute; top:12px; right:12px; width:12px; height:12px; border-radius:50%; background:var(--c); border:2px solid var(--ink); z-index:1; }
.cname { font-family:var(--font-card); font-weight:700; font-size:19px; letter-spacing:.08em; text-transform:uppercase; bottom:14px; line-height:1.1; }
.card { padding:24px 0 35px; } .card.mini { padding:0; }
.card.mini { width:var(--mini-w); height:var(--mini-h); border-width:2px; border-radius:7px; box-shadow:2px 2px 0 var(--shadow); }
.card.empty { background:none; border-style:dashed; box-shadow:none; opacity:.45; }
```

States: `.card.can:hover` lifts by translateY(-12px). `.card.sel` lifts by -18px with a coral border and shadow. A clickable pile turns coral and plays `nudge` (`style.css:75,95`). `fitNames()` shrinks a name by 0.5px steps until it fits within 12px of the card width (`cards.js:154-163`). Played duos overlap by -24px and the last card turns 6deg (`style.css:96`).

### Cards (Paper & Cloth), markup `themes/origami/cards.js:120-124`, CSS `theme.css:9-26`

```html
<div class="card …" style="--c:#27457c" …><span class="ori-b"><span class="ori-f">
  <img class="ori-art" src="blob:…face|crab|navy"><span class="ori-role">Duo</span><span class="ori-dot"></span>
  <span class="cname">Crab</span><i class="ori-shine"></i></span></span></div>
```

```css
.ori-b { position:absolute; inset:-3px; transform-origin:50% 0; will-change:transform; }
.ori-f { position:absolute; inset:0; overflow:hidden; container-type:inline-size; border-radius:var(--ori-r); transform-origin:50% 0; box-shadow:0 1px 2px rgba(50,30,10,.35),0 9px 16px rgba(50,30,10,.28); }
.ori-role { position:absolute; z-index:2; top:7.63cqw; left:7.63cqw; font:900 6.78cqw/1 Nunito,sans-serif; letter-spacing:.06em; text-transform:uppercase; white-space:nowrap; pointer-events:none;
  background:#3a2c1c var(--ori-linen); color:#fbf5e6; padding:3.39cqw 5.93cqw; border-radius:2.54cqw; outline:1px dashed rgba(251,245,230,.6); outline-offset:-2.54cqw; rotate:-4deg; box-shadow:1px 2px 2px rgba(0,0,0,.3); }
.ori-dot { position:absolute; z-index:2; top:7.63cqw; right:7.63cqw; width:11.86cqw; height:11.86cqw; border-radius:50%; background:var(--c); border:1.69cqw solid #3a2c1c; pointer-events:none;
  box-shadow:inset 0 0 0 1.27cqw rgba(255,255,255,.4),1px 2px 2px rgba(0,0,0,.35); }
[data-theme="origami"] .card .ori-f .cname { position:absolute; z-index:2; left:0; right:0; top:81.5%; bottom:auto; height:12.5%; display:grid; place-items:center; pointer-events:none;
  font:700 16.95cqw/1 Caveat,cursive; letter-spacing:0; text-transform:none; color:#3a2c1c; white-space:nowrap; }
[data-theme="origami"] .card.sel .ori-f, [data-theme="origami"] .pile.can .card .ori-f { outline:3px solid var(--accent2); outline-offset:2px; }
```

The role tag is a sewn appliqué: dark linen with a dashed inner stitch, tilted -4deg. The name sits on the stitched paper label drawn into the SVG. Selection is a coral outline offset 2px, not a border. The hand lies flat (`rotate:none`, `theme.css:34`).

### Card backs

- **Craft** (`style.css:62-67`): opponent backs are 51x72 with a 2px ink border, radius 6, teal with white stripes, and fanned with `rotate(calc((var(--i) - (var(--n) - 1) / 2) * min(4deg, 28deg / var(--n))))`. They overlap more as the hand grows: `margin-left:min(-15px, calc((100% - var(--n) * 51px) / (var(--n) - 1)))`. The draw pile `.back.big` is full card size, tilted -3deg, with a double shadow `4px 4px 0 var(--shadow), 8px 8px 0 color-mix(in srgb,var(--back) 70%,#000)` that reads as a stack.
- **Paper & Cloth** (`theme.css:40-51`): the back image is `var(--ori-back)`. The draw pile is two pseudo-element backs, with `::before` turned `rotate:4deg; translate:5px 4px` under `::after`.

### Deck count tag, `style.css:72-73`, P&C `theme.css:49`

```css
.deck b { position:absolute; top:calc(var(--card-h) - 46px); left:50%; translate:-50% 0; rotate:-3deg; display:flex; align-items:baseline; gap:5px; padding:1px 12px 3px; background:var(--paper); color:var(--ink); border:2px solid var(--ink); border-radius:8px; box-shadow:2px 2px 0 var(--shadow); font-family:var(--font-hand); font-size:28px; line-height:1; white-space:nowrap; pointer-events:none; }
[data-theme="origami"] .deck b { rotate:none; background:#fbf5e6 var(--ori-linen); color:#3a2c1c; border:0; border-radius:3px; outline:1px dashed rgba(60,40,20,.55); outline-offset:-4px; padding:3px 14px 5px; font-family:Caveat,cursive; font-weight:700; box-shadow:0 1px 2px rgba(50,30,10,.35); }
```

At 8 cards or fewer the count turns `#c8452f` (`.deck.low`).

### Scoreboard, `style.css:52-53`, markup `app.js:217`

```css
.srow { display:grid; grid-template-columns:1fr 34px; font-weight:800; margin:8px 0; } .srow .bar { grid-column:1/-1; height:8px; border:1.5px solid var(--ink); border-radius:9px; margin-top:3px; overflow:hidden; }
.bar i { display:block; height:100%; background:var(--accent); transition:width .8s cubic-bezier(.2,.8,.2,1); } .srow.me .bar i { background:var(--accent2); } .srow b { text-align:right; font-family:var(--font-hand); font-size:24px; line-height:.9; }
```

The bar is an outlined capsule that fills toward the target score: teal for others, coral for you. Small pills (`.evchip`, coral, or teal for "reef") sit after the name (`style.css:208`).

### Opponent panel, `style.css:55-59`, markup `app.js:236-242`

A dashed box. On their turn it goes solid coral with a coral 4px offset shadow and a 35% paper wash (`.opp.turn`). The avatar is a 28px disc in `--pc` with a 2px ink border and a white initial. The score is Caveat 30px pushed right. Flags are tiny uppercase ink pills, and "Playing" is a coral pill. The footer is muted `small` text.

### Log, `style.css:54`

```css
.log { list-style:none; margin:0; padding:0 4px; font-size:12.5px; font-weight:700; color:var(--muted); display:grid; gap:5px; } .log li:first-child { color:var(--ink); } .log b { color:var(--ink); }
```

It shows the last 9 events, newest first, straight on the kraft without a note (`app.js:398`).

### Toasts, `style.css:106-107`

A bottom-right stack, `width:min(340px,calc(100vw - 36px))`. Each toast is a paper box with a 2px ink border, a 3px hard shadow, radius 10 and 800/13.5px text, and it drops in. `.bad` adds a coral border. Toasts fade at 3.6s and are removed at 4.1s (`app.js:194-197`).

### Banner, `style.css:100-103`, P&C `theme.css:56-63`

- **Craft:** a coral stamp (`.calm` is teal) with a 4px ink border, an `8px 8px 0` shadow, a wobbly radius and Caveat clamp(48px,9vw,96px).
- **Paper & Cloth:** a cloth pennant:
  ```css
  [data-theme="origami"] .banner > div { position:relative; overflow:hidden; background:#e2634a var(--ori-linen); color:#fff; border:2px dashed rgba(255,255,255,.75); outline:8px solid #e2634a; border-radius:6px; box-shadow:0 18px 30px rgba(40,20,5,.35); padding:18px 44px 22px; transform-origin:50% -240px; }
  ```
  The dashed white stitch sits inside an 8px solid outline of the same colour, so it reads as a hemmed edge. The subtitle is Caveat 18px.

### Modal, `style.css:110-111`

A scrim of `rgba(40,28,14,.55)` holds a `.modal-card.note`: a taped paper note `width:min(960px,100%); max-height:92vh;` tilted -.4deg that drops in.

### Hover card tip, `style.css:127-138`

A 290px paper box with a 2.5px ink border, a wobbly radius and a 5px hard shadow. The header is Caveat 24px plus an ink role pill. The scoring ladder is a row of dashed mini-boxes, with the current step solid coral on a coral 18% wash.

### Home and lobby

`.note.big` (`style.css:38`) is centred, padded 28px 26px, tilted -.6deg, with a 58px Caveat title, and drops in.

- **Hero art.** Craft shows a 110px outlined folded boat that bobs (`index.html:18`, `style.css:23`). Paper & Cloth hides it and inserts a fan of 62x86 card faces swaying at `rotate:calc(var(--i)*11deg)` (`themes/origami/cards.js:133-139`, `theme.css:85-89`). Home uses fish/sky, boat/navy and crab/yellow. Lobby uses shell/green, mermaid/white, seahorse/white and starfish/pink.
- **Inputs** (`style.css:41-42`): white, 2px ink border, radius 10, 16px/700. The room code is spaced `.35em` and uppercase.
- **Lobby seats** (`style.css:44-47`): bordered rows. Empty seats are dashed at 50% opacity.
- **Expansion toggles** (`style.css:249-254`) are dashed boxes holding a 44x25 paper switch with an ink knob. When checked the track turns coral and the knob white.

### Results, `style.css:114-117`, markup `app.js:472-475`

```css
.res { border:2px solid var(--ink); border-left:10px solid var(--pc); border-radius:12px; padding:10px 12px; margin:12px 0; animation:drop .45s both; animation-delay:calc(var(--d) * 140ms + 150ms); }
.res.won { box-shadow:4px 4px 0 var(--accent2); border-color:var(--accent2); border-left-color:var(--pc); }
```

Each row has the name, muted points detail, a coral Caveat `+gained`, an ink Caveat running total after "→ ", mini cards and muted score lines. The winner line is Caveat 34px coral.

### Extra Pepper event card, `style.css:224-235`, P&C `theme.css:66-84`

It is card-sized and laid out as a column: kind pill and award pill on top, a picture box filled with `--c` at 55%, and the name at the bottom. In Paper & Cloth it becomes a linen card with an inset 4px paper frame. The kind pill is a dark linen stitched tag tilted -3deg, and the name sits on a stitched paper label in Caveat 22px. A held event shrinks to a horizontal chip: 42px picture plus name.

### Settings theme picker, `style.css:118-120`, markup `themes.js:49-53`

`.theme-list` is `repeat(auto-fill,minmax(180px,1fr))`. Each option is a paper tile with four 22px swatch discs. The active one has a coral border and shadow.

### Legal footer (home only), `legal.js:9`

A dark translucent pill, fixed bottom-centre, 12px system font, with the buy link in `#ffd166`.

## 5. Art direction

**Technique.** The art is folded-paper ("origami") low-poly SVG. Every model is a handful of flat `<polygon>` facets on a **100x100 grid**. Each facet has a shade class `f0` to `f3`, from lit paper to deep fold, and the card's `--c` colours it. A few pieces keep fixed colours through inline `style="fill:…"` (penguin black and white, skin `#f3cfae`, mermaid tail teal, beak orange `#f2a23a`). Eyes are small `.ink` circles. There are no faces beyond dots, and the seahorse and penguins are faceless. Multi-figure cards reuse a model inside `<g transform="translate(x y) scale(s)">` (shoal, colony, cast of crabs). There are no raster files, no emoji in card art, no canvas drawing beyond the texture tiles, and no 3D.

**Craft Table palette ramp** (`style.css:21-22`): flat fills with an ink outline on every facet.

```css
.f0 { fill:#fff; } .f1 { fill:color-mix(in srgb,var(--c) 35%,#fff); } .f2 { fill:color-mix(in srgb,var(--c) 75%,#fff); } .f3 { fill:var(--c); } .ink { fill:var(--ink); }
.orig polygon, .hero-art polygon { stroke:var(--facet-line); stroke-width:1.1; stroke-linejoin:round; }
```

**Model helper and an example** (`cards.js:5,30,37`):

```js
const P = (pts, s, extra = "") => `<polygon points="${pts}" class="f${s}" ${extra}/>`;
boat:  P("50,12 50,58 18,58", 0) + P("50,12 82,58 50,58", 1) + P("10,60 90,60 72,82 28,82", 2) + P("10,60 50,60 28,82", 3),
shell: P("50,86 10,46 26,22", 0) + P("50,86 26,22 50,12", 2) + P("50,86 50,12 74,22", 0) + P("50,86 74,22 90,46", 2) + P("40,86 60,86 50,96", 3),
```

The Craft card centres the model's own bounding box with a computed `viewBox` (`cards.js:140-141`) and the card's `padding:24px 0 35px`. The SVG is `width:78%` (`style.css:80`).

**Paper & Cloth renderer** (`themes/origami/cards.js`). It parses the same `ART` strings into geometry. It re-colours the facets with a warm ramp, puts deep folds under a stronger shadow than lit facets, and composes a 100x140 card. Each face, back and icon is built once as a standalone SVG blob URL and cached by `type|colour`, so every copy is an `<img>`.

```js
// ramp: lit, light, base, deep (cards.js:79)
const ramp4 = (hex) => [mix(hex, "#fffaf0", 0.84), mix(hex, "#fffaf0", 0.48), hex, mix(hex, "#3b2a1a", 0.28)];
function icon(geo, hex) {   // cards.js:80-85
  const ramp = ramp4(hex), polys = geo.filter((s) => s.k === "poly"), under = polys.filter((s) => !s.skin && (s.fill ? lum(s.fill) < 0.5 : s.shade >= 2));
  const face = (s) => `<polygon points="${ps(s.pts)}" fill="${s.fill ?? ramp[s.shade]}" stroke="rgba(60,40,20,.28)" stroke-width=".45" stroke-linejoin="round"${s.glow ? ' opacity=".7"' : ""}/>`;
  const rest = geo.filter((s) => s.k !== "poly").map((s) => s.k === "dot" ? `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.r}" fill="#2a2018"/>` : s.k === "ring" ? `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.r}" fill="none" stroke="${ramp[3]}" stroke-width="3.4"/>` : `<polyline points="${ps(s.pts)}" fill="none" stroke="#2a2018" stroke-width="1.5" stroke-linecap="round"/>`).join("");
  return `<g filter="url(#lift2)">${under.map(face).join("")}</g><g filter="url(#lift)">${polys.filter((s) => !under.includes(s)).map(face).join("")}</g>${rest}`;
}
function face(t, c) {       // cards.js:94-102: linen card, deckle panel, wave strip, model at 72%, stitched label, fibre
  const hex = COLORS[c][0];
  return `<rect width="100" height="140" fill="#eee4cf"/><rect width="100" height="140" fill="url(#linen)"/>`
    + `<rect x="7" y="7" width="86" height="103" rx="4" fill="${mix(hex, "#fffaf0", 0.3)}" filter="url(#cut)"/>`
    + `<path d="M7 88Q13.5 83 20 88T33 88T46 88T59 88T72 88T85 88T93 88V110H7Z" fill="${mix(hex, "#fffaf0", 0.58)}" filter="url(#cut)"/>`
    + `<g transform="${centred(GEO[t])}">${icon(GEO[t], hex)}</g>`
    + '<rect x="14" y="114" width="72" height="18" rx="2" fill="#fbf5e6" filter="url(#lift)"/><rect x="16.5" y="116.5" width="67" height="13" rx="1.5" fill="none" stroke="#a08a6a" stroke-width=".5" stroke-dasharray="1.6 1.2"/>'
    + '<rect width="100" height="140" fill="url(#fibre)" opacity=".6"/>';
}
```

Filters and patterns (`themes/origami/cards.js:72-76`):

```html
<pattern id="linen" patternUnits="userSpaceOnUse" width="48" height="48"><image href="${LINEN}" width="48" height="48"/></pattern>
<pattern id="fibre" patternUnits="userSpaceOnUse" width="64" height="64"><image href="${FIBRE}" width="64" height="64"/></pattern>
<filter id="cut" x="-10%" y="-10%" width="120%" height="125%"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.5" xChannelSelector="R" yChannelSelector="G" result="d"/><feDropShadow in="d" dx=".5" dy="1.1" stdDeviation=".8" flood-color="#3a2410" flood-opacity=".45"/></filter>
<filter id="lift" x="-15%" y="-15%" width="130%" height="135%"><feDropShadow dx=".4" dy=".9" stdDeviation=".6" flood-color="#3a2410" flood-opacity=".4"/></filter>
<filter id="lift2" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow dx=".8" dy="1.8" stdDeviation="1.3" flood-color="#3a2410" flood-opacity=".38"/></filter>
```

The model is placed at scale 0.72 with its bounding box centred on the panel area between the tag row (y 22.6) and the panel bottom (y 110) (`cards.js:88-93`). The cloth back (`cards.js:103-106`) is a `#2a6f6b` rect plus linen, three `#cut` wave layers (`#3f8d86` at y84, `#5aa39b` at y102, `#86c0b6` at y120), a cream boat icon at `translate(26 34) scale(.48)`, a dashed cream stitch rect inset 5, and fibre at .5 opacity.

Blob caching (`cards.js:109-112`):

```js
const image = (key, w, h, body) => {
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" overflow="visible"><defs>${DEFS}</defs>${body()}</svg>`], { type: "image/svg+xml" })));
  return urls.get(key);
};
```

**Extra Pepper pictures** use the same facet language built from helpers: `ribbon` (a tapered strip along a spine), `WAVES`, `ROCK` (grey `#7d756b/#9a9186/#6a6259`), `BRANCH` (coral `#e0574a/#b8392f`) and `BLADE` (kelp `#5f9a5a/#3f7a45`) (`cards.js:51-97`).

**Theme kit contract** (`themes/README.md`). A theme registers `window.ThemeKits[kit] = { card(c, extra, attrs), eventArt, eventPic, onEvents }`. `cardHTML` defers to `kit.card` and must keep the `.card` classes and `data-*` attributes. A theme can also swap single card images through an `art` map. `<html data-theme="…">` scopes every theme rule.

**Favicon** (`favicon.svg`): the folded boat in fixed colours on a teal `#2f8f8a` rounded square with an ink stroke.

## 6. Motion and feedback

| Trigger | Animation | Timing | Source |
|---|---|---|---|
| Home/lobby note, modal, toast, lobby seat appear | `drop`: from `opacity:0; translateY(-30px) rotate(-6deg)` | .6s / .45s / .3s / .4s, `cubic-bezier(.3,1.3,.5,1)` (overshoot) | `style.css:38-39,45,107,111` |
| Craft hero boat idle | `bob`: 50% `translateY(-6px) rotate(-3deg)` | 4s ease-in-out infinite | `style.css:23` |
| New card arrives (Craft) | `deal`: from `translate(-40px,-160px) rotate(-25deg) scale(.6)`, opacity 0 | .55s `cubic-bezier(.3,1.3,.5,1)` | `style.css:85` |
| New card arrives (P&C, no flight) | `ori-deal`: from `translateY(-26px) scale(.94)`, opacity 0 | .34s `cubic-bezier(.3,.1,.25,1)` | `theme.css:28-29` |
| Card hover/select | lift -12 / -18px | .2s `cubic-bezier(.3,1.5,.5,1)` | `style.css:77,95` |
| Hand opens a card | `grid-template-columns` transition | .28s `cubic-bezier(.2,.8,.3,1)` | `style.css:89` |
| Clickable pile/discard | `nudge`: 50% `translateY(-4px) rotate(-1deg)` | 1.4s ease-in-out infinite | `style.css:75-76,167` |
| Score change | bar width | .8s `cubic-bezier(.2,.8,.2,1)` | `style.css:53` |
| Banner (Craft) | `stamp`: from scale 2.4 rotate -14deg, lands at rotate -4deg, holds, exits up 30px | 1.9s `cubic-bezier(.3,1.4,.5,1)` | `style.css:101-102` |
| Banner (P&C) | `ori-banner`: drops from -120% at -12deg and swings 6, -3, 1.5, 0deg on a pivot 240px above (`transform-origin:50% -240px`), exits down 30px. `ori-sheen` sweeps a white gradient at .3s | 1.9s ease-in-out; sheen .9s | `theme.css:56-62` |
| Round end / mermaid win | 46 confetti triangles (`clip-path:polygon(50% 0,100% 100%,0 70%)`) in card colours fall with random `--x` and `--r` | 1.8 to 3.2s linear, delay to .5s | `style.css:104-105`, `app.js:199-205` |
| Steal / swap victim | `shake` on the panel: ±8px with ±1deg | 600ms | `app.js:198`, `style.css:99` |
| Nudge received | `#game.rock`: whole table rocks like a boat | .9s ease-in-out | `style.css:181-182`, `app.js:87` |
| Nudge button | `ring` on the bell icon; count bubble `nudgefade` | .5s / 2s | `style.css:178-180` |
| End turn is the last move | `endglow` opacity pulse of a fixed red glow | 1.6s ease-in-out infinite | `style.css:146-147` |
| Shark/swimmer face-down pick | `.fancard` hover lift -34px scale 1.12; `shuf` shuffle | .2s; .6s staggered 25ms | `style.css:152-158`, `app.js:121` |
| Hover tip | `tipin`: from `translateY(4px)`, opacity 0 | .14s ease-out | `style.css:127-128` |
| P&C hand idle | `ori-shine`: a gradient sweep across a card | 9s cycle, 4s delay | `theme.css:35-37` |
| P&C hero fan | `ori-sway`: ±.7deg rotate with skew | 4.6s, delay `--i * -1.4s` | `theme.css:36,85-87` |
| P&C draw (your own) | `fly`: a ghost leaves the deck face down, lifts, turns edge-on (scaleX .02 at 38%), shows its face, arcs to the hand | 700ms; keep/discard 560 to 600ms | `themes/origami/fx.js:38-77` |
| P&C duo / stop / last chance | `POP`: lift -12px, rotate -3deg, skewX 2deg, scale 1.06, then wobble back. Hand cards use `HAND_POP` (straight up) | 700ms ease-in-out, 70ms stagger | `fx.js:23-27,146-151` |
| P&C boat duo | a folded boat sails left to right across the sea, bobbing on a sine | 2100ms, 31 keyframes | `fx.js:92-99` |
| P&C steal | a folded shark glides through the victim's panel | 1500ms `cubic-bezier(.45,.05,.35,1)` | `fx.js:101-108` |
| P&C mermaids | 12 gold sparks burst from each mermaid | 1100ms, 45ms stagger | `fx.js:110-119`, `theme.css:229` |

P&C event batches play 320ms apart (`fx.js:19`). Flights run only for the player who acted. Everyone else's table just updates.

**Reduced motion.** Every animation and transition is cut to .01ms (`style.css:124`). The hand transitions are off (`style.css:92`). End turn shows a static glow at .7 opacity (`style.css:148`). P&C sheen and sway stop (`theme.css:231`), and `fx.js` returns early (`fx.js:156`).

**Sounds** (`sound.js`) are all synthesised with Web Audio and use no files.

- `card`: water swish on a draw or select.
- `discard`: a splash.
- `fold`: a new round or an event.
- `duo`: bubbles and two triangle notes.
- `shuffle`.
- `steal`.
- `wave`.
- `stop`: two ship's bells and a wave.
- `lastChance`: a foghorn.
- `win`: an arpeggio and a bell.
- `void`.
- `turn`: bubbles and a ping when your turn starts.
- `nudge` / `nudgeSoft`: the ship's bell.

## 7. Skill prompt

```markdown
Build this game's UI in the "Sea Salt & Paper" craft-table style: a kraft table with taped, tilted paper notes, a teal tray for shared piles, a paper mat for your hand, and folded-paper low-poly cards. Use plain HTML, CSS and SVG, no raster art.

**Tokens.** Put these on :root and use only them:
--table:#c9a777; --table-grain:rgba(90,60,20,.06); --ink:#3a2c1c; --paper:#fbf5e6; --accent:#2f8f8a; --accent2:#e2634a; --sea:rgba(47,143,138,.2); --mat:rgba(251,245,230,.5); --shadow:var(--ink); --muted:rgba(58,44,28,.7); --tape1:rgba(47,143,138,.55); --tape2:rgba(226,99,74,.55); --card-w:177px; --card-h:246px; --mini-w:75px; --mini-h:105px.
Seat colours are #e2634a, #2f8f8a, #d79a2b and #7a5fc0. Body background is var(--table) with repeating-linear-gradient(12deg,var(--table-grain) 0 1px,transparent 1px 7px) and radial-gradient(rgba(255,255,255,.18),transparent 70%), attachment fixed. There is no dark mode.

**Fonts.** Load https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Nunito:wght@500;700;900&family=Josefin+Sans:wght@600;700&display=swap. Use Caveat for every heading, number, caption and banner: h1 40px with line-height .9, h2 26px, h3 22px. Use Nunito for everything else; buttons are 900 and notes are 700 at 13.5px. Card names are Josefin Sans 700, uppercase, letter-spacing .08em, 19px.

**Layout.** #game is a grid with max-width 1240px and columns 240px 1fr, gap 26px. The aside holds stacked notes (title with Rules and Settings pills, Scores, Your turn) and then an unboxed log, newest line first. Main holds, in order: opponent boxes (flex, wrap, min-width 220px), the sea tray (flex, centred, gap 34px, padding 24px), a two-button bar (Play a duo, End turn), and the mat (grid fit-content(260px) | 1fr). The hand is one overlapping grid row that never wraps; widen the hovered card's column to a full card. At max-width 900px use one column, make the aside a 2-column grid, and shrink cards to 138x192 and minis to 60x84. At 640px, stack the pickers.

**Recipes.**
- Note: paper background, padding 16px, box-shadow 3px 5px 0 rgba(0,0,0,.22), rotate(-1.2deg). Its ::before is a 90x24 tape strip at top -12px, rotated -3deg. Every even note rotates +1deg and uses --tape2.
- Button: paper, 2px ink border, border-radius 10px 14px 10px 16px, box-shadow 3px 3px 0 ink. On hover translate(-2px,-2px) with a 5px shadow; on active translate(2px,2px) with a 1px shadow. Primary is coral with white text; ghost is dashed with no shadow.
- Card: paper face, 3px ink border, radius 12, box-shadow 4px 4px 0 ink. A ::before inset 7px fills with color-mix(var(--c) 55%, #fff). Add an ink pill at the top-left corner (offset -10px), a 12px colour dot at top-right, and the name 14px from the bottom. Hover lifts 12px; selected lifts 18px with a coral border and shadow.
- Sea tray: --sea fill, 2px ink border, radius 30px 22px 34px 20px. Mat: --mat fill, 2px ink border, radius 20.
- Opponent box: 2px dashed ink at 55%, radius 16. On their turn make it solid coral with a 4px coral offset shadow. Draw card backs at 51x72 in teal with white stripes, fanned by index.
- Score row: Caveat number, then an 8px capsule bar with an ink outline that fills teal (coral for you).
- Banner: a centre stamp in coral (teal when calm) with a 4px ink border and an 8px offset shadow.

**Art.** Draw every piece as 3 to 8 flat polygons on a 100x100 viewBox. Give each polygon class f0 to f3: f0 is #fff, f1 is color-mix(var(--c) 35%, #fff), f2 is color-mix(var(--c) 75%, #fff), f3 is var(--c). Stroke them in ink at 1.1 with round joins. Eyes are ink dots; there are no other facial features. Group figures reuse one model via translate and scale. For the linen theme, render each face once to an SVG blob: a #eee4cf linen card, a deckle-cut panel (feTurbulence .7 into feDisplacementMap 1.5) in mix(hex, #fffaf0, .3), the model at scale .72 with soft feDropShadow lifts, and a stitched cream name label.

**Motion.** Panels drop in from translateY(-30px) rotate(-6deg) over .6s with cubic-bezier(.3,1.3,.5,1). New cards deal in from (-40px,-160px) rotate(-25deg) scale(.6). Clickable piles bob 4px every 1.4s. The banner stamps from scale 2.4 and holds for 1.9s. Confetti is card-colour triangles. Honour prefers-reduced-motion everywhere.

**Do not:**
- use blur shadows on Craft pieces (offsets only), pure black, or square radii on paper;
- use gradients on facets, or add outlines in the linen theme;
- use emoji or photos as card art, or give creatures faces beyond dot eyes;
- centre notes without tilting them, or use a sans-serif for headings;
- let the hand wrap into rows on desktop.
```
