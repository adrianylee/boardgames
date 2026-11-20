# Bomb Busters style reference

Source: `bomb-busters/public/` (`index.html`, `style.css`, `art.js`, `app.js`, `sound.js`, `favicon.svg`, `legal.js`). The shipped UI is "prototype D" (`README.md:9-10`): prototype C's layout with prototype A's "drafting sheet" visuals (`prototypes/d.html:6-7`, `public/style.css:1`). Design history: `6220b9f` add prototype D (C layout, A visuals), `d47edf4` bright blue wire on tile backs, `87fc736` round 270-degree dial and icons for all 12 equipment cards, `fe16b68` final UI with character ability card.

## 1. Identity

The screen is an engineer's drafting sheet: warm off-white paper ruled with a faint blue 28px grid, with white index-card panels pinned on top. On it sit glossy black wire tiles in grey plastic stands, a chunky round 270-degree detonator dial (green to red wedges, skull at the end), and flat line-icon equipment cards. Mood is calm, technical and friendly, with loud cartoon punctuation (BOOM! word, confetti, dial jolt). At a glance you recognise it by the blue grid paper, the navy ink type in Space Grotesk, the black tiles with a glowing cyan stripe on their backs, and the traffic-light dial top right.

## 2. Tokens

### Colour variables (`style.css:2-3`)

```css
:root { --bg:#f2efe8; --card:#fff; --ink:#24304a; --muted:#6b7690; --line:#dcd8cc; --accent:#2f6df6; --ok:#2f9e6e; --yel:#f0b429; --red:#e5484d; --blue:#3a8dde;
  --tile:#141720; --tile-edge:#000; --tile-ink:#fff; --shadow:0 10px 24px -16px rgba(36,48,74,.4); }
```

| Token | Hex | Role |
|---|---|---|
| `--bg` | `#f2efe8` | warm paper page background; also `theme-color` (`index.html:6`) |
| `--card` | `#fff` | every panel, card, chip |
| `--ink` | `#24304a` | text, primary button fill, selected states, bomb body |
| `--muted` | `#6b7690` | secondary text, labels, log entries without a player |
| `--line` | `#dcd8cc` | all 1.5px borders (warm grey, matches paper) |
| `--accent` | `#2f6df6` | logo "BUSTERS", focus ring, selection, grid lines (at 7%) |
| `--ok` | `#2f9e6e` | validated numbers, ready equipment, wins |
| `--yel` | `#f0b429` | yellow wires, fuse spark |
| `--red` | `#e5484d` | red wires, errors, badges, lost |
| `--blue` | `#3a8dde` | blue wire swatch, dial direction arc |
| `--tile` | `#141720` | wire tile face, number squircles on equipment |
| `--tile-edge` | `#000` | wire tile border |
| `--tile-ink` | `#fff` | wire numbers |

Hard-coded neutrals used everywhere: button/input fills `#f4f5f8` and `#fafbfd`; equipment card fill `#f6f8fd`; stand fill `#eef0f5` with lip `#d5d9e3`; disabled grey text `#9aa3b8`; scrollbar thumb `#c9cede` (`style.css:13,24,83,119-120`). Dark tooltip/flash surface `#111827` with gold title `#f2b632` (`style.css:272-273,296-297`). Purple family for constraints and swaps: `#6d5ce0`, `#4c3fb8`, `#f3efff`, `#8b5cf6`, `#a855f7`, `#5b4fd6` (`style.css:208,213,232-233,275`). Amber info line `#fff7e6` / `#f2c27a` / `#b45309` (`style.css:292-293`).

Seat colours (`src/engine.js:4`): `["#e5484d", "#e8590c", "#2f6df6", "#8b5cf6", "#2f9e6e"]`, passed into markup as `--c`.

Dial wedge ramp, index = mistakes left (`art.js:57`): `["#e03131", "#f76707", "#fd7e14", "#fab005", "#94d82d", "#40c057"]`. Dial rim `#2b2f3a`, face `#f7f5ef`, needle/hub `#1b1e27` (`style.css:94-99`).

Confetti ramp (`app.js:157`): `["#3a8dde", "#f0b429", "#e5484d", "#2f9e6e", "#8b5cf6", "#24304a"]`.

No dark mode and no themes. One light palette only.

### Fonts (`index.html:10-12`)

```html
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
```

One family, Space Grotesk, stack `"Space Grotesk",system-ui,sans-serif` (`style.css:5`). Weights: 700 for headings, buttons, numbers; 600 for names and pills; 500 for the accent half of the logo; 400 body. Only the legal footer uses `system-ui` at 12px (`legal.js:9`).

Type scale actually used (px): 9 to 11 (counts, tags, badges), 11 uppercase label (`small`, letter-spacing .14em), 12 to 12.5 (card body), 13 to 14.5 (log, chips, toasts), 15 to 17 (card titles, wire numbers on mates, panel heads), 18 (mission name, lede), 20 (room code), 22 (HUD logo, dial readout), 24 (own wire numbers), 26 to 28 (timer, modal h2), 44 (home logo), `min(26vw,220px)` (BOOM!). Logo: `font-weight:700; font-size:22px; letter-spacing:-.02em` with `b { color:var(--accent); font-weight:500 }` (`style.css:11`).

Label style, used for every section heading (`style.css:9`):

```css
small { display:block; font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:var(--muted); }
```

### Radii, borders, shadows

- Border: always `1.5px solid var(--line)`; dashed variant for empty slots and totals.
- Radii: panels 14px, modal 16px, mission cards 12px, buttons/inputs/actions 10px, tabs 9px, number cells 7px, wire tiles 7px (48x72 own tiles 10px), avatars 12px, chips/pills 99px.
- Panel shadow: `--shadow: 0 10px 24px -16px rgba(36,48,74,.4)`. Modal: `0 30px 60px -20px rgba(0,0,0,.5)`. Dark pop-overs: `0 16px 30px -10px #000a`.
- Wire tile shadow: `0 3px 0 rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.12)` (a hard drop plus a top gloss).
- Stand lip: `box-shadow:inset 0 -4px 0 #d5d9e3`.

Shared card surface (`style.css:10`):

```css
.card, .board, .mates, .hand, .panel > *, .home-card { background:var(--card); border:1.5px solid var(--line); border-radius:14px; box-shadow:var(--shadow); }
```

### Texture: the drafting grid (`style.css:5-6`)

```css
background:linear-gradient(rgba(47,109,246,.07) 1px, transparent 1px) 0 0/28px 28px,
           linear-gradient(90deg, rgba(47,109,246,.07) 1px, transparent 1px) 0 0/28px 28px, var(--bg);
```

Hatching for face-down or disabled things: `repeating-linear-gradient(45deg,#eceef3 0 6px,#f6f7fa 6px 12px)` (`style.css:250`), purple on flipped tile backs `#2a2347 0 6px,#352c5c 6px 12px` (`style.css:214`).

### Z-layering

`.mk` 1, `.lbl`/`.badge` 2, legal note 30, modal 50, toasts 60, confetti 65, boom 70, peek bar 70, flash banner 85, equipment tooltip 90 (`style.css:78,136,165,167,172,174,212,272,295,296`; `legal.js:9`).

## 3. Layout

Desktop (over 980px), `#game` max 1360px centred (`style.css:43`):

```
+--------------------------------------------------------------------------------+
| BOMB BUSTERS  [ROOM ABCD]                                    (music)(sfx)(?)   |  .hud
+----------------------+---------------------------------------------------------+
| .now  YOUR TURN      | .board                                     +---------+ |
|  head / text / nudge |  MISSION 3 . name                          |  dial   | |
+----------------------+  [blue 24 1-12][red 1][total]              | 200x200 | |
| #actionCard          |  WIRE TRACKER [1][2]...[12] (12 cols)      |         | |
|  Dual cut / Solo ... |  EQUIPMENT [card][card][card]  (auto-fill 150px)      | |
|  number pad 7 cols   +---------------------------------------------------------+
+----------------------+ .mates  one lane per teammate                           |
| .logcard             |  [av] name    | stand: [#][#][#][#] ->scroll | badge   |
|  [Log][Chat] tabs    |  ---------------- dashed ---------------------------    |
|  220px scroll list   +------------------------------------------+--------------+
|                      | .hand  YOUR STAND  big 48x72 tiles       | .charcard    |
| 300px                |                                          | 200px bunny  |
+----------------------+------------------------------------------+--------------+
                       | All equipment  (details, + / -)                         |
                       +---------------------------------------------------------+
```

```css
#game { display:grid; grid-template-columns:300px minmax(0,1fr); grid-template-areas:"hud hud" "panel sheet"; gap:16px; max-width:1360px; margin:0 auto; padding:14px 18px 28px; }
.panel { grid-area:panel; display:flex; flex-direction:column; gap:12px; min-width:0; } .panel > * { padding:13px 15px; margin:0; }
.sheet { grid-area:sheet; display:grid; gap:14px; min-width:0; align-content:start; }
.board { display:grid; grid-template-columns:minmax(0,1fr) 200px; grid-template-areas:"mission gauge" "track gauge" "equip equip"; gap:12px 18px; padding:14px 16px; }
.mate { display:grid; grid-template-columns:auto 128px minmax(0,1fr) auto; align-items:center; gap:10px; padding:12px 14px 8px; ... }
.handrow { display:grid; grid-template-columns:minmax(0,1fr) 200px; gap:14px; align-items:stretch; }
```
(`style.css:43,45,67,68,110,139`)

Home and lobby are centred single cards on the grid paper: `.screen { min-height:100vh; display:grid; place-items:center; padding:24px 16px; }`, `.home-card` `width:min(440px,100%)`, lobby `.home-card.wide` `width:min(880px,100%)` with `.lobby-grid { grid-template-columns:240px 1fr; gap:22px }` (`style.css:17-19,28`). Home card stacks: 96px bomb icon, 44px logo, lede, sub, form (`index.html:17-27`).

Scaling: no container queries, `cqw` or transforms. Fixed px sizes; the board column is `minmax(0,1fr)`; stands never wrap and scroll sideways (`style.css:118`); grids use `repeat(auto-fill,minmax(150px|180px|250px,1fr))`.

Breakpoint `@media (max-width:980px)` (`style.css:179-185`):

```css
#game { grid-template-columns:1fr; grid-template-areas:"hud" "sheet" "panel"; padding:10px 10px 30px; }
.board { grid-template-columns:1fr; grid-template-areas:"mission" "gauge" "track" "equip"; } .gauge { justify-self:center; }
.mate { grid-template-columns:auto minmax(0,1fr) auto; } .mate .stands { grid-column:1/-1; grid-row:2; }
.handrow { grid-template-columns:1fr; } .charcard { width:100%; min-height:0; display:grid; grid-template-columns:84px 1fr; text-align:left; align-items:center; } .charcard small, .charcard .use { grid-column:1/-1; }
.mine .w { width:40px; height:60px; font-size:20px; } .lobby-grid { grid-template-columns:1fr; } .log { height:160px; }
```

So on narrow screens the panel (turn prompt, actions, log) drops below the sheet, the dial centres under the mission, and each teammate's stand drops to its own row. `@media (prefers-reduced-motion:reduce)` kills all animation (`style.css:186`).

## 4. Components

**Buttons, chips, icon buttons** (`style.css:12-14,190-193`)

```css
.btn { border-radius:10px; padding:9px 16px; font-weight:700; background:#f4f5f8; border:1.5px solid var(--line); } .btn.primary { background:var(--ink); color:#fff; border-color:var(--ink); }
.btn:not(:disabled):hover { filter:brightness(1.06); transform:translateY(-1px); }
.chip, .ib { background:var(--card); border:1.5px solid var(--line); border-radius:99px; padding:4px 12px; font-size:13px; white-space:nowrap; } .ib { width:34px; height:34px; padding:0; border-radius:10px; }
.ib.tog.on { background:var(--ink); color:#fff; border-color:var(--ink); } .ib.tog:not(.on) svg { opacity:.55; }
```
Rule: dark ink fill means on/selected, white means off. Inputs: `background:#fafbfd; border:1.5px solid var(--line); border-radius:10px; padding:10px 12px; font-size:16px`; room code `letter-spacing:.4em; text-transform:uppercase` (`style.css:24-25`). Labels are 12px bold uppercase muted, tracking .12em (`style.css:23`). Segmented control `.seg` is an ink-bordered pill with ink-filled active button (`style.css:262`).

**Wire tile** (always black, `style.css:123-133`)

```css
.w { position:relative; flex:none; width:30px; height:44px; border-radius:7px; display:grid; place-items:center; font-weight:700; font-size:16px; background:var(--tile); color:var(--tile-ink);
  border:1.5px solid var(--tile-edge); box-shadow:0 3px 0 rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.12); transition:translate .12s, box-shadow .12s, opacity .2s; padding:0; }
.w.back::before { content:""; width:4px; height:58%; border-radius:2px; background:#2fb4ff; box-shadow:0 0 6px rgba(47,180,255,.75); }
.w.can:hover { translate:0 -3px; } .w.sel { translate:0 -6px; box-shadow:0 0 0 3px var(--accent), 0 6px 10px rgba(0,0,0,.3); }
.w.cut { background:#2a2f3c; color:#9aa3b8; box-shadow:none; transform:translateY(8px) rotate(-4deg); border-color:#2a2f3c; }
.w.cut::after { content:""; position:absolute; left:3px; right:3px; top:50%; height:2px; background:#9aa3b8; transform:rotate(-30deg); opacity:.7; }
.w .core { width:50%; height:30%; border-radius:4px; } .w.yel .core { background:var(--yel); } .w.red .core { background:var(--red); }
.mine .w { width:48px; height:72px; font-size:24px; border-radius:10px; } .mine .w.back::before { width:6px; }
```
Face markup: blue wire shows `<b>7</b>`; yellow/red show a coloured `.core` bar plus a tiny `.dec` value; back shows the glowing cyan stripe (`app.js:254-262`). Info tokens hang under a tile as tiny black `.tag` squares 16px tall at `bottom:-19px` (`style.css:134`); coloured variants `.tag.eo #5b4fd6`, `.tag.cnt #0f766e`, `.tag.not` white with red border (`style.css:208`).

**Stand** (`style.css:118-120`): a grey tray, one line, sideways scroll.

```css
.stands { display:flex; gap:16px; overflow-x:auto; overflow-y:hidden; overscroll-behavior-x:contain; scrollbar-width:thin; padding:6px 4px 24px; scroll-behavior:smooth; min-width:0; }
.stand { display:flex; gap:5px; flex-wrap:nowrap; flex:none; padding:4px 6px 4px; border-radius:10px; background:#eef0f5; box-shadow:inset 0 -4px 0 #d5d9e3; }
```

**Teammate lane** (`style.css:110-115`): colour stripe and wash from the seat colour.

```css
.mate { ... border-bottom:1.5px dashed var(--line); border-left:5px solid var(--c);
  background:linear-gradient(90deg, color-mix(in srgb, var(--c) 9%, #fff), #fff 40%); transition:background .3s; }
.mate.turn { background:linear-gradient(90deg, color-mix(in srgb, var(--c) 22%, #fff), #fff 55%); }
.mh .flag { font-size:10.5px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; padding:1px 7px; border-radius:99px; background:var(--c); color:#fff; }
.av { width:38px; height:38px; border-radius:12px; background:var(--c); display:grid; place-items:center; } .av svg { width:24px; height:24px; fill:none; stroke:#fff; stroke-width:2; ... }
```

**Mission header and requirement pills** (`style.css:69-73`): `.req` is a 10px-radius `#fafbfd` pill with a mini wire swatch `.rw` (14x22 black rounded rect with an 8px coloured square inside). The total pill is dashed with no fill.

**Wire tracker** (`style.css:74-77,263-269`): 12 equal columns of 34px number cells; validated cells go solid green with a `pop`; red markers stack above, yellow below in `.tcol` columns; uncertain markers get a dashed black border and a `?`.

```css
.n { position:relative; height:34px; border-radius:7px; display:grid; place-items:center; font-weight:700; font-size:15px; background:#f4f5f8; border:1.5px solid var(--line); }
.n.done { background:var(--ok); border-color:var(--ok); color:#fff; }
.mk.r { background:var(--red); } .mk.y { background:var(--yel); color:#3a2a00; }
```

**Equipment card** (`style.css:83-89`): number squircle top left, line icon beside it, title and state below.

```css
.eq { position:relative; text-align:left; border:1.5px solid var(--line); border-radius:10px; padding:8px 8px 8px 64px; min-height:56px; font-size:12.5px; line-height:1.2; background:#f6f8fd; }
.eq .eqi { position:absolute; left:32px; top:9px; width:26px; height:26px; } .eqi { fill:none; stroke:var(--ink); stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
.eq i { position:absolute; left:8px; top:8px; width:21px; height:21px; border-radius:6px; background:var(--tile); color:#fff; font:700 12px/21px inherit; text-align:center; }
.eq.ready { border-color:var(--ok); box-shadow:inset 0 0 0 1px var(--ok); } .eq.on { background:var(--ok); color:#fff; } .eq.used b { text-decoration:line-through; }
```
Hover tooltip `#eqtip`: 320px, `#111827`, 12px radius, gold 16px title (`style.css:272-273`).

**Dial / gauge** (`style.css:92-104`, `art.js:52-75`): 200x200 SVG top right of the board, drop-shadowed, with a big readout under it (`.g-read b` 22px plus muted "mistakes left").

**Character card** (`style.css:144-150`): 200px white card with a 5px red top border, round 84px portrait well `radial-gradient(circle at 50% 40%, #fff, #eef2fb)`, black `×2` mark chip, uppercase 15px name, full-width ink-outlined "Use" button. Used state greys the art and drops the red border.

**Panel cards**. `.now` turn prompt: `small` label, 17px bold head, 14px muted text, pulses blue ring when it is your turn (`style.css:46-48`). Actions `.act` are left-aligned 10px-radius tiles, `#f4f5f8`; `.act.on` accent-filled, `.act.go` ink-filled and pulsing (`style.css:49-52`). Number pad `.nums` 7 columns of 34px buttons (`style.css:53-54`). Log/chat tabs: two equal buttons, selected one ink-filled, red count badge (`style.css:56-58`). Log rows tint by player: `border-left:3px solid var(--c); background:color-mix(in srgb, var(--c) 14%, transparent)` (`style.css:60`).

**Lobby** (`style.css:26-39`): player rows with `border-left:6px solid var(--c)` and dashed empty seats; mission cards `.mcard` in `auto-fill minmax(180px,1fr)`, selected = accent border plus `0 0 0 3px rgba(47,109,246,.18)` halo, big pale number at top right.

**Toasts** (`style.css:165-166,252`): bottom right, 380px wide max, white with a 5px left stripe in `--c` (red bad, green good), 10px radius, `rise` in, fade out after 4.2s (`app.js:154`).

**Modal / results** (`style.css:174-177`): scrim `rgba(20,23,32,.45)`, card `min(760px,100%)`, 16px radius, 22px 24px padding, 28px h2 coloured green (won) or red (lost).

**Flash banner** (`style.css:296-298`): fixed, top 86px, centred, `#111827` with a 3px `#f2b632` border, 16px radius, gold 24px title; pops in and fades after 3.3s.

**Equipment guide** (`style.css:156-162`): a `<details>` card with `+`/`−` summary and a `minmax(250px,1fr)` grid of 46px icon wells with a black number corner.

**Legal footer** (`legal.js:9-10`): fixed bottom centre on the home screen only, `rgba(17,17,17,.74)` pill, 12px system font, link `#ffd166`.

## 5. Art direction

All art is original inline SVG strings in `art.js`, no raster files, no canvas, no 3D (prototypes started 3D in `prototypes/3d-first-pass/`; the shipped look is flat 2D).

- **Line icons on a 24x24 grid**, strokes only, painted by CSS (`.eqi { fill:none; stroke:var(--ink); stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round }`). Avatars are the same 24 grid with white stroke on a seat-colour squircle (`art.js:3-10,30-50`).
- **Flat character illustration** on a 120x120 grid: thick `#24304a` 3px outlines, white fills, pink `#f4a7b9` inner ears, black sunglasses, red suit `#e5484d`, ground shadow ellipse at 12% (`art.js:12-19`). The Nano robot uses the same style on 64x78 with `#3b4252` outlines, `#f2b632` belly, `#7ee0ff` eyes (`app.js:8`).
- **The bomb mark**: navy circle, 25% white highlight, curved fuse, `#f0b429` spark (`index.html:18`, `favicon.svg`).
- **Generated dial**: polar math to annular wedges (`art.js:52-75`).

Core helpers, verbatim:

```js
window.avatarHTML = (p, cls = "") => `<span class="av ${cls}" style="--c:${p.color}"><svg viewBox="0 0 24 24" aria-hidden="true">${AVATAR[p.kind] ?? AVATAR.owl}</svg></span>`;
window.eqIcon = (n) => `<svg viewBox="0 0 24 24" class="eqi" aria-hidden="true">${EQUIP_ICON[n] ?? ""}</svg>`;

const CX = 100, CY = 100, R = 80, SEG = 45, START = 225, TOP = 5;
const P = (deg, r) => [CX + r * Math.sin(deg * Math.PI / 180), CY - r * Math.cos(deg * Math.PI / 180)];
const segStart = (n) => START + (TOP - n) * SEG;
window.needleDeg = (n) => segStart(n) + SEG / 2;
const COLOURS = ["#e03131", "#f76707", "#fd7e14", "#fab005", "#94d82d", "#40c057"];
window.dialSVG = (left, start) => {
  const wedge = (n) => {
    const a0 = segStart(n) + 1.2, a1 = segStart(n) + SEG - 1.2, [x0, y0] = P(a0, R), [x1, y1] = P(a1, R), [x2, y2] = P(a1, 30), [x3, y3] = P(a0, 30);
    return `<path class="seg ${n === left ? "cur" : n > start ? "gone" : ""}" data-n="${n}" fill="${COLOURS[n]}" d="M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} L${x2} ${y2} A30 30 0 0 0 ${x3} ${y3}Z"/>`;
  };
  // labels at radius 58 (numbers 5..1, skull for 0), blue direction arc 150..210deg, needle, hub
  return `<svg viewBox="0 0 200 200" class="gauge-svg" aria-hidden="true">
    <circle cx="${CX}" cy="${CY}" r="${R + 12}" class="rim"/><circle cx="${CX}" cy="${CY}" r="${R + 4}" class="face"/>
    ${Array.from({ length: TOP + 1 }, (_, n) => wedge(n)).join("")}${labels}
    <g class="needle" style="transform:rotate(${needleDeg(left)}deg)"><path d="M${CX - 6} ${CY} L${CX} ${CY - R + 10} L${CX + 6} ${CY}z"/></g>
    <circle cx="${CX}" cy="${CY}" r="11" class="hub"/></svg>`;
};
```
Dial CSS: `.rim{fill:#2b2f3a} .face{fill:#f7f5ef} .seg{stroke:#2b2f3a;stroke-width:1.5;opacity:.5} .seg.cur{opacity:1} .seg.gone{opacity:.18}` and `.gauge-svg { filter:drop-shadow(0 8px 10px rgba(36,48,74,.25)) }` (`style.css:93-99`).

## 6. Motion and feedback

| Trigger | Effect | Source |
|---|---|---|
| Home/lobby/modal open | `rise` from `opacity:0; translateY(12px)`, .45s (.4s modal, .3s toasts) | `style.css:18-19,166,175` |
| Your turn | `.now.pulse` `nowpulse` 1.6s ease-in-out infinite, adds `0 0 0 5px rgba(47,109,246,.22)` | `style.css:46-47` |
| Ready-to-confirm action | `gopulse` 1.3s infinite ring `rgba(36,48,74,.18)` | `style.css:51` |
| Hover a cuttable tile / select | `translate:0 -3px` / `-6px` plus accent ring, .12s | `style.css:126` |
| Teammate points at a wire | `pointed` 1.6s ease-out yellow glow and lift | `style.css:128` |
| Wire cut | tile settles `translateY(8px) rotate(-4deg)` with a diagonal slash; fresh cut `snip` .7s `cubic-bezier(.3,1.5,.5,1)` from white, lifted and scaled 1.15 | `style.css:129-131` |
| Number validated / new token / dial readout | `pop` from `scale(1.8)`, .5 to .6s `cubic-bezier(.3,1.6,.5,1)` | `style.css:76,104,106,135` |
| Mistake | needle swings .75s `cubic-bezier(.3,1.9,.45,.8)` (overshoot), dial `jolt` .55s, red flash disc `flash` .7s; green flash on rewind | `style.css:98,103-106` |
| One mistake left | `danger` 1.2s infinite red drop-shadow glow | `style.css:101-102` |
| Equipment unlocks | `unlock` 1.2s green ring and scale 1.05 | `style.css:88-89` |
| Swapped wires | purple outline `swp` 1.1s infinite plus `⇄` chip | `style.css:275-276` |
| Explosion | full-screen `.boom` 2.6s (white flash, red, navy, fade) with `BOOM!` word `boomword` spring-in at -14deg, 8px tile-coloured text stroke; `#game` shakes | `style.css:167-171`, `app.js:134` |
| Nudged | `shake` .6s linear (±9px), red count badge `nudgefade` 2s | `style.css:63-64,171`, `app.js:102` |
| Win | 70 confetti pieces 9x14, 1.8 to 3.4s fall, random drift ±100px, spin ±450deg | `style.css:172-173`, `app.js:156-159` |
| Robot (Nano) | `bob` 1.4s, slides `left .75s cubic-bezier(.45,1.35,.5,1)` | `style.css:286-289` |
| Flash banner | `fbin` .4s spring, `fbout` .5s at 3.3s | `style.css:296-298` |

Sound (Web Audio synth, `sound.js`): `click`, `point`, `cutBlue`, `cutYellow`, `cutRed`, `wrong`, `defused`, `tick` (dial advances), `rewind`, `boom`, `win`, `unlock`, `fuse` (your turn starts), `arm` (mission start, flash banner), `alarm` (nudged, swap request), `chat`, `card`. Optional music loop of sawtooth bass and triangle lead whose tempo rises with tension, `104 + tension * 16` bpm (`sound.js:57-68`).

## 7. Skill prompt

```markdown
Build this game's UI in the Bomb Busters "drafting sheet" style: blue-gridded warm paper, white card panels, glossy black tiles, flat line icons, loud cartoon feedback. Light theme only.

Tokens. Put these on :root and use nothing else for core colour:
--bg:#f2efe8; --card:#fff; --ink:#24304a; --muted:#6b7690; --line:#dcd8cc; --accent:#2f6df6; --ok:#2f9e6e; --yel:#f0b429; --red:#e5484d; --blue:#3a8dde; --tile:#141720; --tile-edge:#000; --tile-ink:#fff; --shadow:0 10px 24px -16px rgba(36,48,74,.4).
Neutral fills: buttons #f4f5f8, inputs and inner pills #fafbfd, icon cards #f6f8fd, trays #eef0f5. Dark pop-overs #111827 with gold #f2b632 titles. Player seat colours #e5484d, #e8590c, #2f6df6, #8b5cf6, #2f9e6e, always passed as --c.

Page background, exactly:
background: linear-gradient(rgba(47,109,246,.07) 1px, transparent 1px) 0 0/28px 28px, linear-gradient(90deg, rgba(47,109,246,.07) 1px, transparent 1px) 0 0/28px 28px, var(--bg);

Fonts. Load https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap and use "Space Grotesk",system-ui,sans-serif everywhere. Section labels are <small>: 11px, uppercase, letter-spacing .14em, --muted. Headings 700. The logo is two words in 22px 700 with letter-spacing -.02em; the second word is wrapped in <b> coloured --accent at weight 500 (44px on the home screen).

Surfaces. Every panel: background var(--card); border 1.5px solid var(--line); border-radius 14px; box-shadow var(--shadow). All borders are 1.5px. Radii: 16 modal, 14 panels, 12 list cards, 10 buttons and inputs, 7 small cells, 99px pills. Dashed borders mean empty or totals.

Layout. Home and lobby are one centred card on the grid paper (440px, lobby 880px), fading up 12px on load. The table is a grid: columns 300px and minmax(0,1fr), areas "hud hud" / "panel sheet", gap 16px, max-width 1360px, padding 14px 18px 28px. The HUD holds the logo, a room chip and right-aligned 34px icon toggles. The left panel stacks a turn prompt, the actions, and a Log/Chat tabbed card (220px scroll). The sheet stacks the board card (info left, 200px dial top right), one lane per opponent, your hand row (tray plus 200px ability card), and a collapsible reference card. At max-width 980px switch to one column with areas "hud" "sheet" "panel", centre the dial, and drop each opponent's tiles onto their own row.

Components.
- Buttons: #f4f5f8 fill, line border, 10px radius, 700 weight; primary is ink-filled white text; hover lifts 1px and brightens. Ink fill always means on or selected, white means off.
- Tiles: 30x44 (yours 48x72) black --tile, 1.5px #000 border, radius 7 (10), white 700 numbers, box-shadow 0 3px 0 rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.12). Hidden backs show a centred 4px cyan stripe #2fb4ff with a 6px glow. Hover lifts 3px, selected lifts 6px with a 3px accent ring. A used tile goes #2a2f3c, drops 8px, rotates -4deg, and gets a grey diagonal slash.
- Trays: a non-wrapping, sideways-scrolling flex row on #eef0f5 with box-shadow inset 0 -4px 0 #d5d9e3.
- Player lanes: border-left 5px solid var(--c), background linear-gradient(90deg, color-mix(in srgb, var(--c) 9%, #fff), #fff 40%), going up to 22% on that player's turn; 38px avatar squircle filled --c with a white-stroke 24-grid icon.
- Log rows and toasts: a left stripe in --c (toasts: red bad, green good).

Art. Draw everything as inline SVG strings in one art.js. Icons use a 24x24 viewBox with stroke only, styled by CSS (fill:none; stroke:var(--ink); stroke-width:1.8; round caps and joins). Characters are flat illustrations with 3px #24304a outlines and white fills. Gauges are generated with polar maths into annular wedges coloured #40c057, #94d82d, #fab005, #fd7e14, #f76707, #e03131, on a #2b2f3a rim and #f7f5ef face, with a #1b1e27 needle and a drop-shadow(0 8px 10px rgba(36,48,74,.25)).

Motion. Use springy cubic-bezier(.3,1.6,.5,1) for pops (scale from 1.8). The needle swings over .75s cubic-bezier(.3,1.9,.45,.8). Your turn pulses a 5px rgba(47,109,246,.22) ring every 1.6s. A failure jolts the gauge and flashes it red. A loss shows a full-screen BOOM! word (white, 8px dark text stroke, springs in from -14deg) and shakes the table ±9px. A win drops 70 confetti pieces in the six game colours. Honour prefers-reduced-motion.

Do not:
- add a dark mode, gradients on panels, or glassmorphism;
- use any second font, or icons with fills;
- colour the tiles (the tiles stay black, and colour appears only as small inner cores, tags and markers);
- use borders thicker or thinner than 1.5px on cards;
- wrap a tile row;
- drop the grid-paper background;
- replace the flat SVG art with emoji, raster images or 3D.
```
