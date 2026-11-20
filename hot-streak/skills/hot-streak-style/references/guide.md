# Hot Streak style reference

Source: `board-games/hot-streak/public/` (`index.html`, `style.css`, `app.js`, `mascots.js`, `favicon.svg`, `legal.js`). Paths below are relative to `public/` unless noted. The look was chosen as option "A · Racetrack Program" out of five in `prototypes/index.html:14` (others: Broadcast, Velvet Casino, Sticker Field Day, Odds Board; commit `daa4e2c`). The untracked `prototypes/styles/` folder (Retro 3D, Kart, Arcade, Low-poly) is a later exploration and is not shipped.

## 1. Identity

The screen is a printed race-day program for a county racetrack: cream newsprint, dark brown ink, a Western wood-type masthead between double rules, and a green turf track. The mood is cheerful and slightly absurd, like a fairground meet run by food mascots. It is recognisable by the red Rye headline, hard offset "letterpress" shadows (solid ink, no blur), square 2px ink borders everywhere, and googly-eyed SVG mascots in sneakers.

## 2. Tokens

### Colour (`style.css:1`)

```css
:root { --paper:#f4ead6; --ink:#2b2420; --red:#c8382a; --green:#2f6b45; --turf:#3c7a52; --turf2:#356e49; --gold:#f2c230; }
```

| Token | Hex | Role |
|---|---|---|
| `--paper` | `#f4ead6` | page background, modal and announcer card fill, `theme-color` (`index.html:6`) |
| `--ink` | `#2b2420` | text, every border, offset shadows, dark side-bet card, toasts |
| `--red` | `#c8382a` | headline, primary button, errors, "NO" tickets, selection outline, ordinal places |
| `--green` | `#2f6b45` | section headings (h3), cash, team names, favicon tile |
| `--turf` / `--turf2` | `#3c7a52` / `#356e49` | track lanes 0/2 and 1/3 (alternating stripes) |
| `--gold` | `#f2c230` | deck back, gold button, medals, 1st podium block, side-bet shadow, doubled outline |

Per-element custom properties set inline from JS: `--accent` (mascot or ticket colour), `--bg` (mascot's pastel backdrop), `--c` (player seat colour), `--d` (animation delay), `--n` (hop repeat count).

Literal colours used in CSS:

- Card stock `#fffaf0` (`.box`, `.mc`, `.prevbox`, `.rc .face`), white `#fff` (inputs, buttons, tickets), hover cream `#fff3d6`, doubled-mini tint `#fff6d0`.
- Primary hover `#a92c20`; gold stripe partner `#e9b31c`; dark gold text `#a07800`.
- Track: border well `#1d3a28`, lane divider `#1d4a2f`, post-finish lanes `#2a5d3e` / `#265538`, star `#ffd75e`, folded stub stripes `#1a2a20` / `#22352a`, flap back cardboard `#c9b48c` with edge `#8a7550`.
- YES green `#2f8a4e`, multi-card green `#3f8a4e`, side-bet arrows `#7ee29a` (YES) and `#ff8a7a` (NO).
- Podium silver `#dfe3e8`, bronze `#e3b58a`.
- Hairlines `#0002`, `#0001`, `#0003`; modal scrim `#2b242099`.

Seat colours (`src/engine.js:5`): `#c8382a #2f6b45 #2d4f86 #b07b1e #6b3fa0 #1f7a8c #a8326e #5a6b2f`.

Mascot accents (`mascots.js:59`, index-aligned with the 20 mascots): `#e9a53a #5fa043 #f28c28 #9aa3ad #f2d14b #f2c230 #8e98a8 #4db6a2 #f2b33d #b78bd6 #c47a3c #5fa043 #d7372b #e9c46a #3a5ea8 #e8b416 #7aa7c7 #f28b6b #d7372b #4a7a2a`. Each mascot also has a pastel `bg` (for example `#ffe6b8`, `#e4f1c9`, `#d8ecf7`, `#ead9f2`, `mascots.js:16-55`).

Confetti palettes: `["#f2c230","#c8382a","#2f6b45","#2d4f86","#fff"]` (`app.js:358`, `app.js:472`), congrats spray `["#f2c230","#c8382a","#2f6b45"]` (`app.js:203`).

No dark mode and no theme switcher. One light palette only.

### Fonts (`index.html:9-10`)

```html
<link href="https://fonts.googleapis.com/css2?family=Rye&family=Libre+Franklin:wght@400;700;900&display=swap" rel="stylesheet">
```

- **Rye** (400 only, always `font-weight:400`): every headline, mascot name, numeral, cash amount, ordinal, card big glyph, medal. The "wood-type poster" voice.
- **Libre Franklin** 400 / 700 / 900: body (`body` default), labels. 900 is used for uppercase tracked micro-labels and buttons.
- Legal footer uses `system-ui` (`legal.js:10`).

Type scale actually used (px):

| Size | Where |
|---|---|
| 40 | home and masthead h1 (Rye), `.rc .big` |
| 36 / 30 | `.an.big b` / `.an b`, `.modal-card h2` 30, `.pcol .pm.av` 30 |
| 32 | `.deck` count |
| 26 | `.rc.small .big` |
| 22 | `.panel h2`, `.pcol .blk b` |
| 20 | `.hand h2`, `.sp.star` glyph |
| 19 | `.subh` |
| 18 | `.field h3`, `.side h3`, `.pl .cash`, `.mc .ln` |
| 17 | `.sbq b`, `.tk .row b` |
| 16 | `.mc b`, `.prevbox h3` |
| 15 | `.an small` |
| 14 | `#mastSide`, `.pays` |
| 13 | `.btn`, `.log`, `.prow`, `.an em`, `.tok .fx` |
| 12 | `.kick`, `.mast p`, `.mc .st`, `.rc .word`, `.sbq .arr`, `.pcol .nm`, legal |
| 11 | `.btn.sm`, `.cheer`, `.tk .row`, `.mini`, `.deck small` |
| 10 | `.mc small`, `.tk .row span`, START label, stub, `.sbq small`, `.pside span` |
| 9 | `.mini em`, `.rc.small .word` |

Micro-label recipe: `font-size:10-12px; letter-spacing:.1em-.3em; text-transform:uppercase; font-weight:900`.

### Borders, radii, shadows (`style.css`)

- Borders: `2px solid var(--ink)` on boxes, inputs, buttons, tickets (`:6`, `:9`, `:10`, `:113`); `3px solid var(--ink)` on track, deck, cards, modal, announcer (`:54`, `:93`, `:97`, `:135`, `:156`); `4px double var(--ink)` masthead rules (`:16`); thick accent stripes `border-left:8px solid var(--accent)` on mascot cards (`:27`) and `12px` on announcer (`:135`).
- Dashed hairlines between list rows: `border-bottom:1px dashed #0002` (`:41`, `:125`, `:158`).
- Radii: none on boxes, buttons, cards, tickets. Round only for icon buttons and avatars (`border-radius:50%`, `:20`, `:42`, `:99`, `:115`, `:138`), medal pill `12px` (`:77`), cheer count `8px` (`:34`), legal `10px`.
- Shadows are hard offsets, never blurred: `2px 2px 0 var(--ink)` (cheer), `3px 3px 0 var(--ink)` (racing card), `4px 4px 0 var(--ink)` (track, deck), `4px 4px 0 var(--gold)` (side-bet card), `7px 7px 0 var(--ink)` (announcer), `8px 8px 0 var(--ink)` (modal), `2px 2px 0 #0002` (ticket). Mascot runners: `filter:drop-shadow(2px 3px 0 #0007)` (`:74`). Text on colour: `text-shadow:1px 1px 0 #0005`.
- Only blurred shadow: the folding flap, `box-shadow:0 0 30px #0008` (`:65`).

### Textures (`style.css`)

```css
.stub { background:repeating-linear-gradient(135deg,#1a2a20 0 10px,#22352a 10px 20px); }            /* :59 folded track */
.face.back { background:#c9b48c repeating-linear-gradient(90deg,#0000 0 6px,#00000010 6px 7px); }  /* :63 cardboard */
.fin { background:conic-gradient(#111 25%, #fff 0 50%, #111 0 75%, #fff 0) 0 0/13px 13px; }         /* :70 checkered finish */
.deck { background:repeating-linear-gradient(45deg,var(--gold) 0 8px,#e9b31c 8px 16px); }           /* :93 deck back */
```

No noise or grain; the paper is a flat colour.

### Z-layering

`.sp`/`.flap` 1, START label 2, `.fpod .cfx` 4, `.fold-anim .flap` 6, `.cfx` 7, `.toks` 8 (`:36-37`, `:58`, `:60`, `:65`, `:73`); legal note 30 (`legal.js:10`); `.announce` 45 (`:134`); `.modal` 50 (`:155`); `#toasts` 60 (`:160`).

## 3. Layout

Desktop (`style.css:16-24`, `index.html:27-41`):

```
                   max-width 1400px, centered
================================================================ 4px double
          RACE 2 OF 3 · BETTING WINDOW      (12px, .24em caps)
                HOT STREAK DOWNS            (Rye 40px red)      [Nudge][snd][mus]
               Side bet: <text>             (14px bold)
================================================================ 4px double
 14px gap
+-- 220px ----+  +------------- 1fr ---------------+-----126px-+  +-- 270px ------+
| Today's     |  | TRACK  height 262px             | DECK      |  | The punters   |
| field (h3)  |  | 3px ink border, 4px ink shadow  | 110x118   |  |  name   $cash |
| [mc] x4     |  | [sec3][sec3][sec4][sec3][fin][post]  [card]  |  |  [mini]...    |
| [prevbox]   |  +---------------------------------+  110x150  |  +---------------+
|             |  | PANEL .box  Betting window      | [Pause]   |  | Race log      |
|             |  |  [tk][tk]  2x2 mascot stacks    +-----------+  |  ol max 260px |
|             |  |  [tk][tk]                                   |  +---------------+
|             |  |  [YES tk] [ side-bet q ] [NO tk]            |
|             |  |  Your tickets  auto-fill minmax(220px,1fr)  |
|             |  +---------------------------------------------+
|             |  HAND: Your secret cards [rc][rc][rc] [Slip it]
+-------------+
                         (announcer floats at top:110px, centred, 640px wide)
                                                         (toasts bottom-right)
```

```css
.mast { position:relative; max-width:1400px; margin:14px auto 0; text-align:center; border-top:4px double var(--ink); border-bottom:4px double var(--ink); padding:6px 0; }
.mr { position:absolute; right:10px; top:50%; transform:translateY(-50%); display:flex; gap:8px; align-items:center; }
.layout { max-width:1400px; margin:14px auto 30px; padding:0 14px; display:grid; grid-template-columns:220px 1fr 270px; gap:16px; align-items:start; }
.trackwrap { display:grid; grid-template-columns:1fr 126px; gap:12px; align-items:start; }
.mstacks { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.siderow { display:grid; grid-template-columns:1fr minmax(170px,.9fr) 1fr; gap:10px; margin-top:12px; align-items:center; }
.mytk { display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:10px; }
.side { display:grid; gap:12px; }   .field { display:grid; gap:10px; }
```

Home screen (`style.css:5-7`): `.screen { min-height:100vh; display:grid; place-items:center; padding:20px; }` with a single `.box.home` of `width:min(440px,100%)`, centred text.

Breakpoints (`style.css:161-162`):

```css
@media (max-width:1100px) { .layout { grid-template-columns:1fr; } .field { grid-template-columns:repeat(2,1fr); } .mast .mr { position:static; transform:none; justify-content:center; margin-top:6px; } }
@media (max-width:640px) { .trackwrap { grid-template-columns:1fr; } .flips { flex-direction:row; justify-content:center; } .siderow { grid-template-columns:1fr; } .sbq::before, .sbq::after { display:none; } .mstacks { grid-template-columns:1fr; } .track { height:220px; } .tok { width:34px; height:40px; } }
```

At 1100px the three columns stack (field, then main, then sidebar) and the field becomes a 2-column grid; the icon buttons drop under the title. At 640px the deck column moves under the track as a row, all ticket grids go single column, and the track shrinks to 220px with smaller runners.

Track scaling (`app.js:118-120`, `app.js:262-272`, `style.css:55-71`). The track is a fixed-height flex row; each section takes `flex:n` (n = 3, 3, 4, 3 spaces), then a `.fin` band at `flex:.5`, then a 1-unit post-finish section. Inside, each section's front face is a CSS grid of `repeat(4,1fr)` rows (lanes) by `repeat(n,1fr)` columns. Runners are absolutely placed by percentage, so the board scales with width only:

```js
const UNITS = 13 + 0.5 + 1; // 13 spaces + finish band + post-finish space
const xPct = (p) => (p >= S.track ? 14 : Math.min(13, p) - 0.5) / UNITS * 100;
const yPct = (lane) => ((lane + 0.5) / 4) * 100;
```

No container queries or `cqw`.

## 4. Components

**Box** (`style.css:6`). The universal panel: `.box { background:#fffaf0; border:2px solid var(--ink); padding:12px 14px; }`. Section headings inside are Rye 18px green: `.field h3, .side h3 { font-family:Rye; font-weight:400; font-size:18px; margin:0 0 6px; color:var(--green); }` (`:26`).

**Masthead** (`style.css:16-18`). Kicker line, Rye h1 in red, side-bet line. Kicker text comes from `app.js:242`, for example "Race 2 of 3 · betting window", "Official program · gates open".

```css
.mast h1 { font-family:Rye; font-weight:400; font-size:40px; margin:0; color:var(--red); }
.mast p { margin:0; font-size:12px; letter-spacing:.24em; text-transform:uppercase; }
.mast #mastSide { letter-spacing:.04em; text-transform:none; font-size:14px; font-weight:700; margin-top:2px; }
```

**Buttons** (`style.css:10-13`, `:20-22`). Square, ink-bordered, uppercase 900.

```css
.btn { border:2px solid var(--ink); background:#fff; padding:8px 16px; font-weight:900; text-transform:uppercase; letter-spacing:.06em; font-size:13px; }
.btn:hover:not(:disabled) { background:#fff3d6; } .btn.sm { padding:4px 9px; font-size:11px; }
.btn.primary { background:var(--red); color:#fff; border-color:var(--red); } .btn.primary:hover:not(:disabled) { background:#a92c20; }
.btn.gold { background:var(--gold); } .btn:disabled { opacity:.45; cursor:default; }
.ib { width:38px; height:38px; border-radius:50%; border:2px solid var(--ink); background:#fff; color:var(--ink); display:grid; place-items:center; padding:0; transition:background .15s, color .15s; }
.ib svg { width:19px; height:19px; } .ib.on { background:var(--ink); color:#fff; }
```

Icons are inline 24x24 stroke SVGs, `stroke-width="2.2"`, round caps and joins (`index.html:29-30`, `app.js:4`, `app.js:7`).

**Inputs** (`style.css:8-9`). Bold block label, then `input { display:block; width:100%; margin-top:5px; padding:9px 12px; border:2px solid var(--ink); background:#fff; font:inherit; }`. The room code field is `letter-spacing:.3em; text-transform:uppercase`.

**Home / lobby screen** (`index.html:15-23`, `style.css:7`).

```html
<div class="box home">
  <p class="kick">Official program</p><h1>Hot Streak Downs</h1>
  <p class="lede">Bet on three races between the world's most off-brand mascots.</p>
  <form>…<button class="btn primary">Start a table</button></form>
</div>
```

`.kick { font-size:12px; letter-spacing:.3em; text-transform:uppercase; }`. The legal note floats bottom-centre as a dark translucent pill only on this screen (`legal.js:10`): `background:rgba(17,17,17,.74); color:#fff; border-radius:10px; font:12px/1.45 system-ui`, link `#ffd166`. The in-game lobby is a `.box` with Rye h2 "Gates open" plus a primary "Start the meeting" and a plain "Copy invite" (`app.js:308`).

**Mascot card** (field roster, `style.css:27-35`, `app.js:254`). Portrait tile on the left, thick accent stripe, Rye lane number top right.

```css
.mc { display:grid; grid-template-columns:64px 1fr; gap:8px; align-items:center; border:2px solid var(--ink); background:#fffaf0; padding:6px 8px; position:relative; border-left:8px solid var(--accent); }
.mc .art { width:64px; height:72px; background:var(--bg); border-right:2px solid var(--ink); margin:-6px 0 -6px -8px; display:grid; place-items:end center; }
.mc b { font-family:Rye; font-weight:400; font-size:16px; line-height:1.1; display:block; padding-right:16px; }
.mc small { font-size:10px; letter-spacing:.1em; text-transform:uppercase; font-weight:900; color:var(--green); }
.mc .ln { position:absolute; right:6px; top:4px; font-family:Rye; color:var(--accent); font-size:18px; }
```

During a race a cheer button appears in the card: accent fill, white 900 caps, ink 2px shadow that collapses on press (`:33-34`).

**Track** (`style.css:53-71`). Dark green well with ink border and offset shadow; white section dividers; alternating lane turf; dashed white cell lines; stars as `★` pseudo-content; rotated "START" label on the starting line; checkered finish.

```css
.track { border:3px solid var(--ink); background:#1d3a28; height:262px; position:relative; overflow:hidden; box-shadow:4px 4px 0 var(--ink); }
.sec + .sec, .sec + .fin { border-left:3px solid #fffffff0; }
.sec.startsec { border-left:5px double #fff; }
.sec.startsec::before { content:"START"; position:absolute; left:-15px; top:50%; transform:translateY(-50%) rotate(-90deg); color:#fff; font-weight:900; font-size:10px; letter-spacing:.3em; z-index:2; background:#1d3a28; padding:1px 4px; }
.sp { position:relative; display:grid; place-items:center; background:var(--turf); border-left:1px dashed #ffffff2a; border-bottom:1px solid #1d4a2f; }
.sp.l1, .sp.l3 { background:var(--turf2); }
.sp.star::after { content:"★"; color:#ffd75e; font-size:20px; text-shadow:0 1px 0 #0006; opacity:.9; }
```

**Runner token** (`style.css:73-81`, `app.js:279`). 46x52 mascot SVG with a coloured oval "ring" shadow under its feet and a gold Rye medal pill that appears on finish. Facing and falling are transforms on `.body`: `scaleX(-1)` for backwards, `rotate(90deg)` for fallen (`app.js:286`).

```html
<div class="tok" style="--accent:…"><div class="hop"><div class="body"><svg viewBox="-10 -16 140 200">…</svg></div></div><i class="ring"></i><b class="medal"></b><i class="fx"></i></div>
```

```css
.tok .ring { position:absolute; left:8px; right:8px; bottom:-3px; height:6px; border-radius:50%; background:var(--accent); z-index:-1; }
.tok .medal { position:absolute; right:-8px; top:-6px; min-width:24px; height:24px; border-radius:12px; background:var(--gold); border:2px solid var(--ink); font-family:Rye; font-weight:400; font-size:11px; display:none; place-items:center; padding:0 3px; }
```

**Deck and racing cards** (`style.css:92-102`, `app.js:121-126`). Deck is a gold candy-striped block with a Rye count. Racing cards are 110x150 slabs in the mascot accent colour, with a round cream portrait window at top, a Rye glyph (number, `★`, `⤵`, `⟲`, `↺`) in the middle, and an uppercase word at the bottom. A `.start` card gets an inset dashed white frame; `.small` is 74x100.

```css
.rc { width:110px; height:150px; border:3px solid var(--ink); background:var(--accent); color:#fff; display:flex; flex-direction:column; align-items:center; justify-content:space-between; padding:6px; box-shadow:3px 3px 0 var(--ink); text-shadow:1px 1px 0 #0005; position:relative; }
.rc .big { font-family:Rye; font-size:40px; line-height:1; } .rc .word { font-weight:900; font-size:12px; text-align:center; text-transform:uppercase; letter-spacing:.06em; }
.rc .face { width:40px; height:44px; background:#fffaf0; border-radius:50%; border:2px solid var(--ink); display:grid; place-items:center; overflow:hidden; } .rc .face svg { width:46px; height:52px; margin-top:10px; }
.rc.start::after { content:""; position:absolute; inset:3px; border:2px dashed #fff; pointer-events:none; }
.rc.sel { outline:4px solid var(--red); outline-offset:3px; } .rcb:not(:disabled):hover .rc { transform:translateY(-4px); }
```

**Betting ticket** (`style.css:113-121`, `app.js:129-133`). A stub with the label set vertically (`writing-mode:vertical-rl; transform:rotate(180deg)`) in the accent colour, a round portrait badge top right, then SAFE and RISKY payout rows with Rye dollar figures. The chosen row is tinted cream and its label turns red; the other fades to 35%. A doubled ticket gets a 3px gold outline.

```css
.tk { border:2px solid var(--ink); display:grid; grid-template-columns:auto 1fr; background:#fff; position:relative; box-shadow:2px 2px 0 #0002; }
.tk .s { background:var(--accent); color:#fff; writing-mode:vertical-rl; transform:rotate(180deg); padding:6px 5px; font-weight:900; font-size:11px; letter-spacing:.08em; text-align:center; text-shadow:1px 1px 0 #0004; }
.tk .row b { font-family:Rye; font-weight:400; font-size:17px; }
.tk .row.on span { color:var(--red); } .tk .row.on { background:#fff3d6; margin:0 -4px; padding:1px 4px; } .tk .row.off { opacity:.35; }
.tk.dbl { outline:3px solid var(--gold); outline-offset:2px; }
```

**Side-bet card** (`style.css:107-112`). An ink slab with a gold offset shadow and CSS-triangle arrows pointing left to the YES stack and right to the NO stack.

```css
.sbq { position:relative; background:var(--ink); color:#fff; padding:12px 14px; text-align:center; box-shadow:4px 4px 0 var(--gold); }
.sbq small { display:block; font-size:10px; letter-spacing:.24em; text-transform:uppercase; color:var(--gold); font-weight:900; }
.sbq::before, .sbq::after { content:""; position:absolute; top:50%; margin-top:-9px; border:9px solid transparent; }
.sbq::before { left:-18px; border-right-color:var(--ink); } .sbq::after { right:-18px; border-left-color:var(--ink); }
```

**Player panel** (`style.css:125-131`, `app.js:332`). Rows split by dashed hairlines: name (red when it is their turn) and Rye green cash, then mini-tickets, each a 6px accent stripe, truncated label, an outlined SAFE/RISKY tag, and payouts.

```css
.pl .cash { font-family:Rye; color:var(--green); font-size:18px; }
.mini { display:grid; grid-template-columns:6px 1fr auto auto; gap:6px; align-items:center; font-size:11px; background:#fff; border:1px solid #0003; padding:2px 6px 2px 0; }
.mini em { font-style:normal; font-weight:900; font-size:9px; letter-spacing:.08em; padding:1px 4px; border:1px solid currentColor; }
```

**Previous race standings** (`style.css:39-45`). Rows of Rye red ordinal, 30px round portrait ringed in accent, name, cheer count; a red `DQ` tag; and a last-side-bet line with a solid green YES or red NO chip.

**Race log** (`style.css:132`): `.log { list-style:none; margin:0; padding:0; max-height:260px; overflow:auto; font-size:13px; } .log li { padding:3px 0; border-bottom:1px dashed #0001; }`.

**Announcer banner** (`style.css:134-140`, `app.js:211-218`). The signature feedback card: paper card, 12px accent stripe on the left, ink 7px offset shadow, a round mascot portrait on its pastel `--bg`, Rye 30px title (36px red for high-priority events), a bold subline, and up to two dim secondary lines.

```css
.announce { position:fixed; left:50%; top:110px; transform:translateX(-50%); z-index:45; pointer-events:none; width:min(640px,92vw); }
.an { display:grid; grid-template-columns:auto 1fr; gap:14px; align-items:center; background:var(--paper); border:3px solid var(--ink); border-left:12px solid var(--accent,var(--red)); box-shadow:7px 7px 0 var(--ink); padding:12px 18px; animation:anin .35s cubic-bezier(.3,1.5,.5,1); }
.an .af { width:62px; height:68px; background:var(--bg,#fff); border:2px solid var(--ink); border-radius:50%; overflow:hidden; display:grid; place-items:end center; }
.an b { display:block; font-family:Rye; font-weight:400; font-size:30px; line-height:1.1; color:var(--ink); }
.an.big b { color:var(--red); font-size:36px; }
```

**Modal** (`style.css:155-159`). Brown scrim, paper card, 8px ink offset shadow, Rye red 30px h2, dashed-row tables with bold right-aligned totals, right-aligned footer buttons.

```css
.modal { position:fixed; inset:0; background:#2b242099; display:grid; place-items:center; z-index:50; padding:20px; }
.modal-card { background:var(--paper); border:3px solid var(--ink); padding:20px; width:min(640px,100%); max-height:90vh; overflow:auto; box-shadow:8px 8px 0 var(--ink); }
.pays td { padding:5px 4px; border-bottom:1px dashed #0002; vertical-align:top; } .pays td:last-child { text-align:right; font-weight:900; white-space:nowrap; }
```

**Results podium** (race payout and final standings, `style.css:142-153`, `app.js:355-363`, `app.js:469-479`). Blocks rise from an ink baseline: 1st gold, 2nd silver `#dfe3e8`, 3rd bronze `#e3b58a`, 4th white. Race podium order is 4th, 2nd, 1st, 3rd with heights `[150,112,84,46]px` by place; final podium shows the top three players as round seat-colour Rye initials (64px, 3px ink border) at heights `[150,108,78]`. 1st gets a gold `♛` crown above. A DQ'd mascot is greyscaled. Falling confetti sits behind.

```css
.podium { display:flex; gap:12px; align-items:flex-end; justify-content:center; margin:10px 0 14px; padding-top:40px; position:relative; border-bottom:3px solid var(--ink); }
.pcol { width:118px; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; }
.pcol .blk { width:100%; background:#fff; border:3px solid var(--ink); border-bottom:0; display:grid; place-items:start center; padding-top:4px; transform-origin:bottom; transform:scaleY(0); animation:rise .55s cubic-bezier(.3,1.4,.5,1) var(--d) forwards; }
.pcol.p0 .blk { background:var(--gold); } .pcol.p1 .blk { background:#dfe3e8; } .pcol.p2 .blk { background:#e3b58a; }
.pcol.p0 .pm::before { content:"♛"; position:absolute; left:50%; top:-26px; transform:translateX(-50%); color:var(--gold); font-size:28px; text-shadow:1px 1px 0 var(--ink); }
```

The final modal adds a gold "Congratulate" button and a "Scoreboard" table whose middle column is a comic life-outcome sentence (`app.js:365-467`).

**Toasts** (`style.css:160`). Bottom-right stack of ink bars: `.toast { background:var(--ink); color:#fff; padding:9px 16px; font-weight:700; }`, fading with `transition:.4s` after 2.6 s (`app.js:481`).

**Nudge** (`app.js:245`). A `.btn.nudgebtn` with a bell icon, placed in the masthead's right cluster, labelled "Nudge <name> ×n".

**Favicon** (`favicon.svg`): green rounded tile `#2f6b45`, dashed white track line, cream zig-zag streak, red dot.

## 5. Art direction

All art is hand-authored inline SVG built from template strings (`mascots.js`). No raster files, no canvas, no 3D, no emoji art (only Unicode glyphs ★ ⤵ ⟲ ↺ ♛ ✦ ✧ for card faces and effects).

- **Drawing grid.** Each mascot is drawn in a 120 x 180 unit space (body roughly x 0-120, feet at y 178) and rendered with `viewBox="-10 -16 140 200"` so arms, sparks and hats can overflow (`app.js:113`). SVGs get `overflow:visible`.
- **Line.** One outline weight everywhere: `stroke="#2b2420" stroke-width="3"`, round joins and caps. Limbs are thick round-capped strokes with no outline (legs 12, arms 10).
- **Construction.** Every mascot shares the same costume kit: two legs from (48,150) and (72,150) with a `stride` spread, rounded sneakers, optional bent arms ending in white cartoon gloves, then a body group `<g class="bob">` that is a food or object (taco, pickle, traffic cone, toaster, rubber glove, light bulb, pigeon, tooth, pineapple, sock, muffin, cactus, hydrant, egg, gnome, corn, cloud, shrimp, bowling pin, avocado). Faces are googly eyes with offset pupils plus a dark-red `#7a1f1f` open grin or "oh" mouth.
- **Palette ramp.** Flat fills, two tones per body (base and a darker detail, e.g. `#5fa043` / `#3e7d2e`), whites `#fff`, `#fbfbf8`, `#fff8ec`, a shared red sneaker `#d7372b`, blue `#2f6fe4`, yellow `#ffd23f`, water `#5cc8ff`. Each mascot has a pastel backdrop `bg` used behind portraits and an accent for UI chrome.
- **Portrait framing.** Portraits are the same SVG clipped in a circle or rectangle with `display:grid; place-items:end center; overflow:hidden`, so the figure stands on the bottom edge and the head peeks out (`style.css:28`, `:42`, `:99`, `:115`, `:138`).

Core helpers, verbatim (`mascots.js:4-13`):

```js
const K = "#2b2420", SW = 'stroke="#2b2420" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
// Googly eye: x, y, radius, pupil offset.
const eye = (x, y, r = 7, dx = 1.5, dy = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${SW}/><circle cx="${x + dx}" cy="${y + dy}" r="${r * 0.45}" fill="${K}"/>`;
const grin = (x, y, w = 14) => `<path d="M${x - w / 2} ${y} q${w / 2} ${w * 0.7} ${w} 0 z" fill="#7a1f1f" ${SW}/>`;
const oh = (x, y, r = 4) => `<ellipse cx="${x}" cy="${y}" rx="${r * 0.8}" ry="${r}" fill="#7a1f1f" ${SW}/>`;
const legs = (c = "#f2f2f2", shoe = "#d7372b", stride = 10) => `<path d="M48 150 l${-stride / 2} 22 M72 150 l${stride / 2} 22" stroke="${c}" stroke-width="12" stroke-linecap="round"/>
  <path d="M${30 - stride / 2} 178 q0-9 13-9 h6 q4 0 4 9 z" fill="${shoe}" ${SW}/><path d="M${66 + stride / 2} 178 q0-9 13-9 h6 q4 0 4 9 z" fill="${shoe}" ${SW}/>`;
const arms = (c, l = "M30 112 q-18 -4 -22 -22", r = "M90 112 q18 -4 22 -22") => `<path d="${l}" stroke="${c}" stroke-width="10" stroke-linecap="round" fill="none"/><path d="${r}" stroke="${c}" stroke-width="10" stroke-linecap="round" fill="none"/>`;
const glove = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="#fff" ${SW}/>`;
```

Example mascot (`mascots.js:18-19`):

```js
{ name: "Dill Withers", team: "Brine Valley Briners", bg: "#e4f1c9",
  svg: () => `${legs("#3e7d2e", "#f2f2f2", 6)}${arms("#3e7d2e")}${glove(8, 90)}${glove(112, 90)}<g class="bob"><rect x="30" y="20" width="60" height="135" rx="30" fill="#5fa043" ${SW}/><circle cx="42" cy="60" r="3" fill="#3e7d2e"/>…${eye(50, 72, 7, 0, -2)}${eye(70, 72, 7, 0, -2)}<path d="M50 96 q10 -6 20 0" fill="none" ${SW}/></g>` },
```

Render helper (`app.js:113`): `const art = (k, view = "-10 -16 140 200") => \`<svg viewBox="${view}">${mascot(k).svg}</svg>\`;`

Confetti is DOM `<i>` chips 8x11 (or 8x12), every third white, every fourth round (`app.js:144-157`, `style.css:36`, `:152`).

## 6. Motion and feedback

All keyframes are in `style.css`; triggers in `app.js`. The house easing is an overshoot spring `cubic-bezier(.3,1.5,.5,1)` (variants `.3,1.4` / `.3,1.6` / `.3,1.3`).

| Effect | Trigger | CSS |
|---|---|---|
| Runner glide | position change (`app.js:284-285`) | `transition-property:left, top; transition-duration:.6s, .45s; cubic-bezier(.35,.1,.3,1), ease-in-out`; JS sets duration `0.25 + steps*0.24`s (`:74`) |
| Hop | each step moved, repeated `--n` times (`app.js:290`) | `hop .24s ease-in-out var(--n,1)`; 50% `translateY(-15px) rotate(-4deg)` (`:82`) |
| Face / fall flip | `.body` transform change | `transition:transform .55s cubic-bezier(.3,1.5,.5,1)` (`:75`) |
| Slip | runner falls | `slip .8s ease-out`, wobble to `rotate(-18deg)` then `14deg` (`:83`) |
| Turn around | facing flips | `turnfx .55s`, `rotateY(0→180→360deg)` with a 10px lift (`:84`) |
| Swerve | lane change | `swerve .5s`, `-14deg` / `12deg` (`:85`) |
| Bump | hit in a collision (`app.js:192`) | `bump .5s linear`, ±6px and ±8deg shake (`:86`) |
| Knockout | DQ by KO | `koed 1.3s ease-in forwards`: leap, 360 spin, shrink to `.4`, fade; dizzy `✦ ✧ ✦` stars spin `.8s linear infinite` above head (`:80`, `:87`) |
| Out of bounds | DQ by fold | `oobed 1.1s`: fling `translate(-70px,-50px) rotate(-560deg) scale(.3)` and fade (`:88`) |
| Finish | crosses line | `jump .55s ease-in-out 3`, up 24px at `scale(1.15)`; medal `pop .5s` (`:78`, `:89`) |
| Track fold | reshuffle (`app.js:266-269`) | flap hinged on its right edge, `fold 1.5s cubic-bezier(.55,.05,.4,1)` to `rotateY(-180deg)`, fades in the last 28%, reveals cardboard back then the striped "folded" stub; parent `perspective:1100px` (`:55`, `:60-66`) |
| Card flip-in | new flipped card | `flipin .5s cubic-bezier(.3,1.3,.5,1)` from `perspective(500px) rotateY(90deg) translateY(-20px)` (`:95`) |
| Side-bet pop | first render each race | `sbpop .6s cubic-bezier(.3,1.6,.5,1)` from `scale(.6) rotate(-4deg)` (`:108`) |
| Announcer | every batch of events (`app.js:211-218`) | in `anin .35s cubic-bezier(.3,1.5,.5,1)` from `scale(.7) translateY(-20px)`; out `anout .35s ease-in` up 16px; held 2.6 s in a race, 2.4 s otherwise |
| Podium | payout / final modal | blocks `rise .55s` scaleY from bottom with `--d` stagger (race: 1.6, 1.0, 0.55, 0.15 s for 1st..4th; final: 1.1, 0.6, 0.2 s); figures `drop .6s` from -90px at `--d + .4s`; names `fadein .3s` at `--d + .7s` (`:144-151`) |
| Podium confetti | same | 26 or 30 chips, `conf 1.8s ease-in` falling 240px with 720deg spin, delays 2.1-2.7 s / 1.6-2.3 s (`:152-153`) |
| Cheer / congrats spray | cheer click, congratulate | WAAPI burst from a random edge into the host, 5 s, `cubic-bezier(.15,.7,.3,1)` (`app.js:144-157`) |
| Nudge shake | you are nudged | `gshake .55s linear` on `#game`, ±9px and ±.4deg (`:23`) |
| Card hover | hand card | `translateY(-4px)` (`:102`) |
| Cheer press | `:active` | `translate(2px,2px); box-shadow:none` (`:34`) |
| Toast | message | fade `opacity:0; transition:.4s` at 2.6 s (`:160`) |

Sound (WebAudio synth only, no files, `app.js:53-77`): steps (per hop), card (flip), slip, turn, swerve, crash (collision), recover, ko (bonk then sad trombone), whistle (out of bounds), finish (arpeggio and crowd), go (three beeps and a high start tone), fold (track folding thud), ticket (draft, race start), flipTk, cash (double, payout), bell (nudged), cheer, congrats, podium (drumroll and fanfare). Music: a pensive triangle arpeggio during betting and a galloping square-wave race theme with crowd murmur during races (`app.js:78-104`). Sound and music toggles are the two round icon buttons.

## 7. Skill prompt

```markdown
Build this game's UI as a printed county-racetrack race-day program: cream newsprint, dark brown ink, a red wood-type masthead between double rules, green turf, and googly-eyed SVG mascots. Flat, square, letterpress. One light theme.

Tokens. Put these on :root and use nothing else for chrome:
--paper:#f4ead6; --ink:#2b2420; --red:#c8382a; --green:#2f6b45; --turf:#3c7a52; --turf2:#356e49; --gold:#f2c230.
Card stock is #fffaf0, white is #fff, hover cream is #fff3d6, primary hover #a92c20. YES is #2f8a4e, NO is --red. Podium: gold, silver #dfe3e8, bronze #e3b58a. Set <meta name="theme-color" content="#f4ead6">. Body: background var(--paper), color var(--ink).

Fonts. Load https://fonts.googleapis.com/css2?family=Rye&family=Libre+Franklin:wght@400;700;900&display=swap. Rye (always font-weight:400) for every headline, name, numeral, dollar figure and ordinal. Libre Franklin for everything else; micro-labels are 10-12px, weight 900, uppercase, letter-spacing .1em to .3em. Scale: h1 40px, modal h2 30px, announcer 30/36px, panel h2 22px, section h3 18px in --green, body 13-14px, small 11px.

Surfaces. Every panel is `background:#fffaf0; border:2px solid var(--ink); padding:12px 14px;` with no radius. Heavier objects (board, cards, modal, banners) use a 3px ink border. Shadows are hard offsets with zero blur in ink: 2px for small buttons, 3px for cards, 4px for the board and deck, 7px for banners, 8px for the modal. Separate list rows with `border-bottom:1px dashed #0002`. Only icon buttons, avatars and portrait windows are round.

Layout. A centred masthead, max-width 1400px, between `4px double var(--ink)` top and bottom rules: a 12px tracked uppercase kicker ("Race 2 of 3 · betting window"), the Rye red title, a 14px bold subline, and a right cluster of 38px round icon buttons (inverted when on). Below, `display:grid; grid-template-columns:220px 1fr 270px; gap:16px; max-width:1400px; padding:0 14px`: roster left, board plus action panel centre, players and log boxes right. At max-width 1100px collapse to one column; at 640px make every inner grid one column. Home: one centred 440px box with kicker "Official program", Rye title, form, red primary button.

Board. A dark green well (#1d3a28), 3px ink border, 4px ink offset shadow. Lanes alternate --turf and --turf2, cells split by `1px dashed #ffffff2a`, sections by 3px white lines, the start a 5px white double rule with a rotated "START" label, special spaces a #ffd75e star, the finish a 13px conic-gradient checker. Place pieces absolutely by percentage.

Components. Buttons: 2px ink border, white, 900 uppercase 13px, padding 8px 16px; primary red with white text; gold variant; disabled at .45 opacity. Roster card: grid 64px | 1fr, 8px accent left border, 64x72 portrait tile on the piece's pastel, Rye name, green uppercase team line. Game cards: 110x150, accent fill, 3px ink border, white text, round cream portrait window, Rye 40px glyph. Tickets: white with a vertical-text accent stub and Rye dollar figures. Announcer: fixed top 110px, 640px wide, paper fill, 12px accent left border, 7px ink shadow, round portrait, Rye 30px title (36px red for big moments). Modal: scrim #2b242099, paper card, Rye red h2. Toasts: bottom-right ink bars. Results: podium blocks rising from a 3px ink baseline, gold ♛ on first, confetti in gold, red, green, #2d4f86 and white.

Art. Draw every character as inline SVG in a 120x180 grid shown through viewBox "-10 -16 140 200", overflow visible. One outline: stroke #2b2420, width 3, round joins and caps. Flat fills, two tones per body. Shared kit: round-capped legs into sneakers, bent arms ending in white glove circles, googly eyes (white circle plus offset ink pupil at 0.45r), a #7a1f1f grin or "oh" mouth. Give each character a pastel background and an accent. Frame portraits with `display:grid; place-items:end center; overflow:hidden`.

Motion. Spring easing cubic-bezier(.3,1.5,.5,1) for pops and banners (.35s). Pieces glide on left/top over 0.25s plus 0.24s per step, hopping 15px per step. Falls rotate 90deg, backwards is scaleX(-1), knockouts spin and shrink out over 1.3s, finishes jump three times. Flipped cards enter from rotateY(90deg) in .5s. Shake the game ±9px for .55s on a nudge.

Do not:
- add border-radius to panels, buttons or cards, or blur any shadow;
- use gradients other than the stripes and checker, or add a dark mode;
- bold Rye, or set body text in Rye;
- use raster images, emoji characters as art, canvas, or 3D;
- vary outline weight or colour on characters;
- drop the double-ruled masthead or the hard ink offset shadows.
```
