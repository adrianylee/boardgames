# Magical Athlete style reference

Source: `board-games/magical-athlete/public/` (read 2026-11-19, after commit `b3f5b57` "Bui becomes a bell buoy"). All `file:line` refs are relative to `public/`. Design history: `daa4e2c` five prototype styles, the user picked style 7 "Pop-art rubber-hose" (`prototypes/styles/index.html:521`: "thick black ink, offset shadows, solid Ben-Day dots, a still solid backdrop"); boards ported from `prototypes/boards/boards.html` (`board.js:1-3`).

## 1. Identity

The screen is a bright rubber-stamp race table: a flat-ink board game printed slightly off-register, with 1930s rubber-hose cartoon racers (pie eyes, white gloves, hose limbs) standing on it. Mood is loud, toy-like and slapstick. It is recognisable by a navy ink `#1d1838` keyline around every box with a hard 4-7px offset shadow and no blur, Rubik Mono One headings in hot pink with a navy stroke and offset shadow, a yellow Ben-Day dot page on home, and a page background that recolours to match each race map.

## 2. Tokens

### Colour (`style.css:2-7`)

```css
:root {
  --ink:#1d1838; --paper:#fff4dc; --white:#fffaf0; --red:#ec3b2f; --blue:#2f5fe0; --yellow:#ffc72c; --green:#1faa59; --pink:#ff4fa0; --baby:#ffc2dc;
  --orange:#ff7b1c; --teal:#13b3a8; --purple:#7a3fe0; --cyan:#3fd6ff; --lime:#b6f03c;
  --head:'Rubik Mono One','Arial Black',sans-serif; --body:'Nunito',system-ui,sans-serif;
  --bg:#ffc72c; --bg2:#ffb400; --on-bg:#1d1838; --speed:1;
}
```

| Token | Hex | Role |
|---|---|---|
| `--ink` | `#1d1838` | All text, every border, every hard shadow, top bar background, modal scrim (`#1d1838cc`) |
| `--paper` | `#fff4dc` | Secondary surface: tabs, tucked cards, card art background, `.btn.no`, selects |
| `--white` | `#fffaf0` | Card/panel surface (warm white) |
| `#fff` | | Inputs, list rows, `.rcard` body, table cells |
| `--yellow` | `#ffc72c` | Home bg, "Now" panel, active pip, base-set card band, gold, `theme-color` (`index.html:6`) |
| `--bg2` | `#ffb400` | Home Ben-Day dots |
| `--pink` | `#ff4fa0` | Primary button, heading fill, selected tab underline, selection ring, order badges |
| `--baby` | `#ffc2dc` | Custom-racer card band, live-state tag |
| `--cyan` | `#3fd6ff` | Second Wind card band, map button |
| `--green` | `#1faa59` | `.btn.yes`, toggle on |
| `--red` | `#ec3b2f` | Errors, chat badge, bad toast, nudge count |
| `--blue` | `#2f5fe0` | Focus outline, links, default toast stripe |
| `--orange` | `#ff7b1c` | Points coin dot |
| `--teal` | `#13b3a8` | Tucked-card label |
| `--lime` | `#b6f03c` | Refresh pressed |
| `--purple` | `#7a3fe0` | Seat colour, board accents |
| silver | `#d9dde6` | Second place (mini, plinth, medal) |
| bronze | `#e8a26a` | Third plinth |
| finale stage | `#2a2160` | Podium backdrop |

Seat colours (`app.js:5-7`): `["#ec3b2f","#2f5fe0","#1faa59","#ff7b1c","#7a3fe0","#13b3a8","#ff4fa0","#8a5a2b"]`; die pip per seat `#fffaf0` except seat 4 (orange) uses `#1d1838`.

Board ink set (`board.js:6-7`): `ink #1d1838, red #ec3b2f, blue #2f5fe0, yellow #ffc72c, green #1faa59, pink #ff4fa0, orange #ff7b1c, teal #13b3a8, purple #7a3fe0, cream #fff4dc, white #fffaf0, mint #6fe3c1, lilac #b4a6ff, lime #b6f03c, cyan #3fd6ff`.

Racer art palette (`art.js:4-5`), punchier than UI: `pk #ff2e88, sk #ffc49a, lg #3be04a, rd #ff2e3e, or #ff7a00, bl #1e4bff, ye #ffe600, cy #00d2ff, pu #a43cff, br #9a5a2b, gy #b9bcc7, wh #fff, dk #111, tl #00b89c, gn #0a9a4a, nv #232a8c, tn #e8b06a, cr #fff1d0`. Racer keylines are `#111`, not the UI navy.

Per-board page themes (no dark mode; instead the `body[data-board]` swaps background per map, `style.css:11-21`, with `transition:background-color .5s`):

```css
body[data-board="home"] { background:var(--yellow) radial-gradient(circle at 12px 12px, #ffb400 3.5px, transparent 4px) 0 0/26px 26px; }
body[data-board="mildMile"] { --bg:#2fae55; --on-bg:#fff4dc; background:repeating-linear-gradient(90deg, #2fae55 0 80px, #3cc163 80px 160px); }
body[data-board="wildWilds"] { --bg:#1e1b52; --on-bg:#e9ff6a; background:#16133e radial-gradient(circle at 20px 30px, #f6ff7a 1.6px, transparent 2.4px) 0 0/90px 110px; }
body[data-board="whirlyWorld"] { --bg:#2b1670; --on-bg:#3fd6ff; background:#2b1670 radial-gradient(circle at 30px 30px, #3a1f8f 22px, transparent 23px) 0 0/120px 120px; }
body[data-board="twistyTwirl"] { --bg:#fff3df; --on-bg:#2f5fe0; background:#fff3df radial-gradient(circle at 60px 60px, #ffd9cf 34px, transparent 35px) 0 0/172px 172px, radial-gradient(circle at 60px 60px, #d6e2ff 34px, transparent 35px) 86px 86px/172px 172px; }
body[data-board="bouncyBoulevard"] { --bg:#4ab8f0; --on-bg:#ffe14a; background:#4ab8f0 radial-gradient(circle at 30px 30px, #5cc4f6 18px, transparent 19px) 0 0/96px 96px; }
body[data-board="muddyMadness"] { --bg:#6cc04a; --on-bg:#fff4dc; background:repeating-linear-gradient(0deg, #6cc04a 0 60px, #79cc55 60px 120px); }
body[data-board="crumblingCanyon"] { --bg:#e8743b; --on-bg:#fff4dc; background:repeating-linear-gradient(0deg, #e8743b 0 70px, #d4612e 70px 120px, #f08a4b 120px 170px); }
body[data-board="diceyDunes"] { --bg:#ffd27a; --on-bg:#ec3b2f; background:#ffd27a radial-gradient(ellipse 140px 26px at 70px 40px, #f6c160 98%, transparent) 0 0/200px 90px; }
body[data-board="griefingGauntlet"] { --bg:#2a1f3d; --on-bg:#b6f03c; background:#2a1f3d linear-gradient(#33264a 4px, transparent 4px) 0 0/80px 40px; }
body[data-board="magneticMeadows"] { --bg:#c9efb0; --on-bg:#7a3fe0; background:#c9efb0 radial-gradient(circle at 20px 20px, #ffffff 3px, transparent 4px) 0 0/70px 70px; }
```

Each board's SVG theme (`board.js:113-133`) carries `bg, bg2, ink, title, titleUnder, track, sub` and a five-colour square `palette`, e.g. Mild Mile `bg #2fae55, bg2 #3cc163, title #fff4dc, titleUnder #ec3b2f, track #e0572f`, palette `[blue, cyan, white, lime, pink]`; Wild Wilds `bg #1e1b52, ink #0e0b26, title #e9ff6a, titleUnder purple, track #3c2f78`; Whirly World `bg #2b1670, title cyan, titleUnder pink, track #ff9a1f`; Twisty Twirl `bg #fff3df, title blue, titleUnder yellow, track pink`; Bouncy `bg #4ab8f0, title #ffe14a, track #3b3355`; Muddy `bg #6cc04a, track #c98a4b`; Canyon `bg #e8743b, ink #2a120a, track #9a6a48`; Dunes `bg #ffd27a, title red, track #b97a35`; Gauntlet `bg #2a1f3d, ink #0d0816, title lime, track #6b5a8f`; Meadows `bg #c9efb0, title purple, track #ec3b2f`.

### Fonts (`index.html:10-12`)

```html
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800;900&family=Rubik+Mono+One&display=swap" rel="stylesheet">
```

- **Rubik Mono One** (400 only), `--head`: logo, headings, card bands, labels, buttons `.big`, numbers, codes, board titles and every stamped burst.
- **Nunito** 700/800/900, `--body`: body at `font:800 15px/1.4` (`style.css:10`). Secondary text drops to 700 with `opacity:.8`; emphasis is 900. Board subtitle is Nunito 900, letter-spacing 1.5 (`board.js:188`).
- Type scale actually used: logo `clamp(34px, 9vw, 54px)` (small `clamp(24px, 6vw, 34px)`), banner h2 `clamp(18px, 3.4vw, 40px)`, table h2 `clamp(16px, 2.6vw, 26px)`, finale rank `clamp(18px, 4vw, 30px)`, announce `clamp(13px, 2vw, 22px)` / `clamp(12px, 1.5vw, 17px)`, modal h2 20px, players pts 19px, `.btn.big` 17px, lede 17px, now-status 15.5px, brand 15px, racercard h3 14px, label 13px, log 13px, icon-btn 13px, card text 12px, card band 11px, pip 11px, now-title 10px, card power 9px. Heads use letter-spacing `.5px` to `1px`; codes `3px`.
- Legal footer uses `system-ui` 12px (`legal.js:9`).

### Borders, radii, shadows (`style.css:26-37`)

```css
.card, .panel { background:var(--white); border:3px solid var(--ink); border-radius:12px; box-shadow:5px 5px 0 var(--ink); }
.panel { padding:10px 12px; box-shadow:4px 4px 0 var(--ink); }
.btn { border:3px solid var(--ink); border-radius:10px; box-shadow:3px 3px 0 var(--ink); }
.icon-btn { border:2.5px solid var(--ink); border-radius:999px; }
```

Scale: borders 2px (chips, meters) / 2.5px (rows, mini lists) / 3px (cards, buttons, inputs) / 3.5px (announce) / 4px (board, table, banner, finale). Radii 6px (select), 8px (mini), 10px (buttons, inputs, rows), 12px (cards), 14px (finale stage), 16px (board, table, banner), 999px (pills). Shadows are always `Npx Npx 0 var(--ink)`: 3 (buttons), 4 (panels, cards, toasts), 5 (cards), 6 (announce), 7 (board, table), 8 (banner). The only blurred shadow is the die shadow (`blur(6px)`) and legal footer.

### Textures

- Home Ben-Day dots: 3.5px `#ffb400` dots on a 26px grid (`style.css:11`).
- Board SVG stamp filter (`board.js:147-163`): turbulence displacement (scale 6) plus a speckle mask that knocks small holes out of ink, plus `paper` grain at 6-8% black over the background (`paperGrain`, `board.js:190`).
- Racer `inkRough` filter on the live layer: `feTurbulence baseFrequency=.05 numOctaves=2 seed=6` into `feDisplacementMap scale=3` (`app.js:357`).
- Finish checker pattern: 22px cells, `#fffaf0` / `#1d1838` (`board.js:162`).
- Finale stage: `#2a2160 radial-gradient(#ffffff14 1.5px, transparent 1.7px) 0 0/16px 16px` (`style.css:321`).

### Z-layering

`.parade` 0 (fixed), `.screen` 1, board `.banner` 5, `.dice-flight` 6, `.announce` 7, `.confetti-full` 30, legal note 30, `.tip` 40, `.modal` 50, `#toasts` 60 (`style.css:78,141,227,258,286,291,344,354,357`).

## 3. Layout

### Home and lobby (`index.html:16-47`, `style.css:41-80`)

```
+--------------------------------------------------------------+
|  (yellow Ben-Day dot page)                                    |
|                 +----------------------------+                |
|                 |   MAGICAL      (pink, -2deg)|                |
|                 |        ATHLETE (yellow)    |                |
|                 |  lede / sub                |                |
|                 |  [Your name           ]    |                |
|                 |  [Table code          ]    |                |
|                 |  [ OPEN A TABLE (pink) ]   |                |
|                 |  [ Meet the racers (dashed)]|               |
|                 +----------------------------+  460px card    |
|  racer  racer  racer  racer  racer  racer  racer  racer  racer| parade, fixed bottom 180px
|        [ legal note pill, fixed bottom centre ]               |
+--------------------------------------------------------------+
```

```css
.screen { min-height:100vh; display:grid; place-items:center; padding:20px 16px 90px; position:relative; z-index:1; }
.home-card { width:min(460px, 100%); padding:26px 24px 22px; text-align:center; }
.home-card.wide { width:min(620px, 100%); }
.parade { position:fixed; inset:auto 0 0 0; height:180px; display:flex; justify-content:space-around; align-items:flex-end; pointer-events:none; z-index:0; padding:0 10px 62px; }
.parade svg { width:92px; height:118px; flex:none; }
```

The parade is nine random racers (`app.js:97-100`), each idle-bobbing. Lobby uses the 620px card with players list, a 4-column board-slot grid (`.lobby-boards { grid-template-columns:repeat(4, 1fr); gap:6px; }`), a toggle and the start button.

### Game (`index.html:49-80`, `style.css:83-109`)

```
+----------------------------------------------------------------------------+
| MAGICAL ATHLETE ABCD   ( Race 1 )( Race 2 )( Race 3 )( Race 4 )  [Racers][Rules][1x][Sound] |  navy bar
+----------------------------------------------------------------------------+
| +--------------------------------------------------+  +-----------------+ |
| | board 1600x1000 (aspect-ratio 1600/1000)         |  | NOW (yellow)     | |
| |  title stamped top-left, track, squares, racers  |  | status + actions | |
| |        [ announce strip across middle ]          |  +-----------------+ |
| |                                                  |  | players list     | |
| +--------------------------------------------------+  +-----------------+ |
|  (draft / picks / results use a .table card here)    | racer card      | |
|                                                      +-----------------+ |
|                                                      | Race log | Chat  | |
|                                                      +-----------------+ |
+----------------------------------------------------------------------------+   340px side
```

```css
#game { min-height:100vh; display:flex; flex-direction:column; }
.top { display:flex; align-items:center; gap:12px; padding:8px 14px; background:var(--ink); color:var(--paper); flex-wrap:wrap; }
.race-pips { display:flex; gap:6px; margin:0 auto; }
.layout { flex:1; display:grid; grid-template-columns:minmax(0, 1fr) 340px; gap:14px; padding:12px 14px 16px; align-items:start; }
.side { display:grid; gap:10px; align-content:start; }
.boardwrap { position:relative; border:4px solid var(--ink); border-radius:16px; overflow:hidden; box-shadow:7px 7px 0 var(--ink); background:var(--bg); aspect-ratio:1600 / 1000; }
.boardwrap > .static, .boardwrap > .live { position:absolute; inset:0; width:100%; height:100%; }
```

Board scaling: two stacked SVGs share `viewBox="0 0 1600 1000"` with `preserveAspectRatio="xMidYMid meet"` (`board.js:606-610`, `app.js:356-363`). `.static` holds the printed board; `.live` holds `#hits`, `#props`, `#racers`, `#fxl` layers. No container queries; everything scales with the SVG viewBox. Racers are y-sorted in DOM each layout (`app.js:410`).

### Breakpoint `@media (max-width:980px)` (`style.css:398-413`)

```css
.layout { grid-template-columns:1fr; padding:8px; gap:10px; }
.top { padding:6px 8px; gap:6px; } .race-pips { order:3; width:100%; justify-content:center; margin:0; flex-wrap:wrap; gap:4px; } .pip { font-size:10px; padding:1px 7px; } .tools { margin-left:auto; }
.boardscroll { overflow-x:auto; border-radius:14px; } .boardscroll.zoom .boardwrap { width:230%; }
.zoombar { display:flex; justify-content:flex-end; margin-top:6px; }
.boardwrap { border-width:3px; box-shadow:4px 4px 0 var(--ink); border-radius:12px; }
.log { height:130px; }
.cards { grid-template-columns:repeat(auto-fill, minmax(128px, 1fr)); gap:8px; }
.lobby-boards { grid-template-columns:repeat(2, 1fr); }
.parade svg:nth-child(n+5) { display:none; }
```

The side column stacks under the board; pips wrap to a second row; a "Zoom board" button widens the board to 230% inside a horizontal scroller; results banner becomes a static block (`.banner.res { position:static }`, board layers hidden). There is no other breakpoint. `prefers-reduced-motion: reduce` is the only other media query (`style.css:414-420`).

## 4. Components

**Buttons** (`style.css:27-38`): white chunky key with press-down feel.

```css
.btn { border:3px solid var(--ink); background:var(--white); border-radius:10px; padding:8px 14px; font-weight:900; cursor:pointer; box-shadow:3px 3px 0 var(--ink); transition:transform .08s, box-shadow .08s; }
.btn:hover:not(:disabled) { transform:translate(-1px,-1px); box-shadow:4px 4px 0 var(--ink); }
.btn:active:not(:disabled) { transform:translate(2px,2px); box-shadow:1px 1px 0 var(--ink); }
.btn.primary { background:var(--pink); color:#fff; text-shadow:1px 1px 0 var(--ink); }
.btn.yes { background:var(--green); color:#fff; text-shadow:1px 1px 0 var(--ink); }
.btn.big { font-family:var(--head); font-size:17px; padding:13px 18px; letter-spacing:.5px; }
.btn.ghost { background:transparent; box-shadow:none; border-style:dashed; margin-top:12px; }
.icon-btn { border:2.5px solid var(--ink); background:var(--white); border-radius:999px; padding:4px 11px; font-weight:900; font-size:13px; cursor:pointer; }
.icon-btn:hover { background:var(--yellow); }  .icon-btn.on { background:var(--pink); color:#fff; }
```

Focus: `outline:3px solid var(--blue); outline-offset:2px`. Roll button `.diebtn` is a 64px square seat-coloured die face that pulses (`style.css:104-107`).

**Logo** (`style.css:44-47`):

```css
.logo { font-family:var(--head); margin:0 0 8px; line-height:.95; font-size:clamp(34px, 9vw, 54px); transform:rotate(-2deg); }
.logo span { display:block; color:var(--pink); text-shadow:4px 4px 0 var(--ink); -webkit-text-stroke:2px var(--ink); paint-order:stroke fill; }
.logo span + span { color:var(--yellow); margin-left:.5em; }
```

The same "pink fill + navy stroke + hard offset text-shadow" recipe repeats on `.table h2`, `.banner h2`, `.ann.power b`, `.finale .rank`.

**Inputs** (`style.css:52-53`): `display:block; width:100%; padding:10px 12px; border:3px solid var(--ink); border-radius:10px; background:#fff; font-weight:800;` Codes are uppercase Rubik Mono One with `letter-spacing:3px`.

**Toggle switch** (`style.css:71-77`): 44x24 pill, 3px ink border, `#ddd` off, green on, a 16px ink knob sliding `left:1px -> 21px` in `.15s`.

**Top bar pips** (`style.css:85-90`): `.pip { font-size:11px; padding:2px 9px; border-radius:999px; border:2px solid var(--paper); opacity:.55; } .pip.on { background:var(--yellow); color:var(--ink); border-color:var(--yellow); opacity:1; }`. Brand is Rubik Mono 15px yellow, room code paper 12px letter-spacing 2px.

**Now panel** (`style.css:95-97`): yellow panel, 10px Rubik Mono caption at `.8` opacity, 15.5px/900 status.

**Players list** (`style.css:111-122`):

```css
.players li { display:grid; grid-template-columns:auto 1fr auto; gap:2px 8px; align-items:center; padding:5px 8px; border:2.5px solid var(--ink); border-radius:10px; background:#fff; }
.players li.turn { background:var(--paper); box-shadow:inset 0 0 0 3px var(--yellow); }
.players .pts::before { content:""; width:14px; height:14px; border-radius:50%; background:var(--orange); border:2.5px solid var(--ink); }
.mini { display:inline-flex; align-items:center; gap:2px; border:2px solid var(--ink); border-radius:8px; padding:0 6px 0 1px; background:var(--paper); cursor:pointer; }
.mini svg { width:22px; height:28px; }
.dot { width:14px; height:14px; border-radius:50%; border:2.5px solid var(--ink); flex:none; }
```

Seven or eight players collapse to one line each (`.players.many`, `style.css:119`). Each player row owns their racers as `.mini` chips (gold = won, silver = second, struck = gone).

**Racer card (draft, picks, gallery)** (`style.css:298-310`, markup `app.js:176-180`):

```html
<button class="rcard sw" type="button"><span class="band">Name</span><svg viewBox="-80 -190 160 205">…</svg><i>POWER NAME</i><p>Power text</p></button>
```

```css
.cards { display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:10px; }
.rcard { border:3px solid var(--ink); border-radius:12px; background:#fff; box-shadow:4px 4px 0 var(--ink); padding:0 0 8px; text-align:center; position:relative; overflow:hidden; display:flex; flex-direction:column; }
.rcard .band { display:block; font-family:var(--head); font-size:11px; padding:5px 4px; border-bottom:3px solid var(--ink); background:var(--yellow); }
.rcard.sw .band { background:var(--cyan); }  .rcard.custom .band { background:var(--baby); }
.rcard svg { width:100%; height:120px; display:block; background:var(--paper); border-bottom:3px solid var(--ink); }
.rcard i { display:block; font-style:normal; font-family:var(--head); font-size:9px; color:var(--pink); margin:6px 6px 2px; }
button.rcard:hover:not(:disabled) { transform:translate(-2px,-3px) rotate(-1deg); }
.rcard.sel { box-shadow:0 0 0 5px var(--pink), 4px 4px 0 5px var(--ink); } .rcard.dim { opacity:.4; }
.rcard .ord { position:absolute; top:34px; left:6px; width:28px; height:28px; border-radius:50%; background:var(--pink); color:#fff; border:3px solid var(--ink); font-family:var(--head); display:grid; place-items:center; }
```

Band colour encodes the set: yellow base, cyan Second Wind, baby pink custom.

**Side racer card with tucked cards** (`style.css:124-136`): 96px art column; extra held cards sit underneath as paper slips rotated `-1deg` / `.8deg` with a 3px shadow.

**Log / chat** (`style.css:138-145`): tabs fill the panel top, selected tab white with `box-shadow:inset 0 -4px 0 var(--pink)`; log is 170px scroll, 13px/700; chat form separated by `border-top:2px dashed var(--ink)`; chat names coloured by seat (`app.js:835`).

**Draft table** (`style.css:295-297`): `.table` is a white 4px/16px/7px-shadow slab; h2 pink stamped heading; h3 12px Rubik Mono. Hands as `.hand` rows (yellow when it is that player's pick).

**Board banner** (`style.css:286-289`): centred card, 4px border, 8px shadow, `rotate(-2deg)`, pink stamped h2, enters with `bannerin`.

**Announce strip** (`style.css:258-265`): stacked lines across the board middle, seat-coloured 14px left border, power lines on yellow with pink stamped text; max three lines (`app.js:460-470`).

```css
.ann { width:100%; max-width:780px; background:var(--white); border:3.5px solid var(--ink); border-left:14px solid var(--seat); border-radius:12px; box-shadow:6px 6px 0 var(--ink); padding:8px 16px; text-align:center; animation:annlife var(--life, 3.4s) linear forwards; }
```

**Tooltip** (`style.css:291-292`): fixed white box, 3px border, 4px shadow, pink 11px Rubik Mono title.

**Toasts** (`style.css:354-356`): bottom-right stack, white with 10px coloured left stripe (blue default, red bad, yellow nudge with yellow bg), `toastin` slide from right, removed after 4.6s (`app.js:985`).

**Modal** (`style.css:357-362`): scrim `#1d1838cc`, card `width:min(980px, 100%); max-height:90vh; overflow:auto; padding:18px 20px`, pink 20px Rubik Mono h2.

**Final standings / results** (`style.css:316-342`): dark `#2a2160` dotted stage, plinths ordered 2-1-3 (`order`), heights 150/108/76px in yellow/silver/bronze rising in sequence, champions pop in on top, a cream spotlight cone (`clip-path:polygon(44% 0, 56% 0, 100% 100%, 0 100%)`) sweeps onto first place, then verdict, the rest list and `table.score` fade in. Score table: 2.5px ink cell borders, paper header in 10px Rubik Mono, winning row yellow.

**Legal footer** (`legal.js:9`, home and lobby only): fixed bottom-centre pill, `background:rgba(17,17,17,.74); color:#fff; border-radius:10px; font:12px/1.45 system-ui`, link `#ffd166`.

**Refresh vote button** (`style.css:270-276`): inline meter of 9px dots (pink when voted) and a navy count pill.

## 5. Art direction

Everything is hand-coded inline SVG strings. No raster files, no emoji, no canvas except the WebGL die (ported from Machi Koro 2, `die.js:1`) and confetti ribbons (from Wits and Wagers, `party.js:1-2`).

### Racers: rubber-hose kit (`art.js`)

Each racer is an original drawing on a ground origin `(0,0)` between the feet, roughly x -60..60, y -175..0, shown in `viewBox="-80 -190 160 205"` (`app.js:24`). One wrapper sets the ink for the whole figure: `stroke="#111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`, so every filled shape gets a black keyline for free. The kit (`art.js:4-11`):

```js
const eye = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="4.8" ry="7.2" fill="#fff"/><ellipse cx="${x + 1}" cy="${y + 1.6}" rx="2.7" ry="4.7" fill="#111" stroke="none"/><path d="M${x + 1} ${y + 1.6}l2.7-2.6v2.6z" fill="#fff" stroke="none"/>`;
const hose = (d, c, w = 6) => `<path d="${d}" fill="none" stroke="#111" stroke-width="${w + 5}"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const glove = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-6 5Q0 12 6 5Z" fill="#fff"/><circle r="7.5" fill="#fff"/><path d="M-3 -1.5v-3.5M0 -2v-4M3 -1.5v-3.5" fill="none" stroke-width="1.6"/></g>`;
const shoe = (x, y, c, rx = 11, ry = 6) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
const starPts = (r1, r2, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? r2 : r1; return (r * Math.cos(a)).toFixed(1) + ',' + (r * Math.sin(a)).toFixed(1); }).join(' ');

function racer(id, o = {}) {
  const d = draw(id);
  return `<g transform="scale(${d.sc || 1})" stroke="#111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><g class="${o.bob === false ? '' : 'bob'}" style="animation-delay:-${o.delay || 0}s">${d.s}</g></g>`;
}
```

Anatomy rules: pie-cut eyes (white oval, black pupil with a wedge cut), hose limbs as a black stroke 5px wider under a colour stroke, white four-finger gloves, oval shoes, pink cheek circles `#ff7fb6` without stroke, mouth as a filled black D shape. Draw back-to-front: shoes and legs, body, far arm, near arm, head, face. Parts register into `MA_ART_PARTS[id] = (K) => svgString` across `art-1.js` to `art-6.js`; recent racers add a soft ground shadow `<ellipse cx="0" cy="-3" rx="24" ry="4.5" fill="#111" opacity=".2" stroke="none"/>` (`art-6.js:6`) and seeded scribble textures (tumbleweed, `art-6.js:16-25`). On the board each racer is wrapped in a token: dark ground shadow ellipse, seat-coloured base ring (`stroke-width 8`), a yellow `#ffe600` spotlight ring when it is the current racer, a seat-coloured "you" triangle above your own, scaled `.78` with `filter="url(#inkRough)"` (`app.js:291-297`).

### Boards: misregistered stamp print (`board.js`)

1600x1000 SVG per map, 31 squares on a path built from a polyline (oval, Catmull-Rom route, spiral, trochoid, serpentine, blob, sine snake, horseshoe; `board.js:12-108`). Every shape is printed three times by `prn` (`board.js:165-170`):

```js
// One misregistered print: an offset under-ink, the fill, then a keyline that misses the fill by a few px.
function prn(shape, fill, o = {}) {
  const { under = null, ux = 5, uy = 4, key = INK.ink, kx = -2.5, ky = 2, kw = 5 } = o;
  return (under ? `<g transform="translate(${ux} ${uy})" fill="${under}">${shape}</g>` : '') + `<g fill="${fill}">${shape}</g>`
    + (key ? `<g transform="translate(${kx} ${ky})" fill="none" stroke="${key}" stroke-width="${kw}" stroke-linejoin="round" stroke-linecap="round">${shape}</g>` : '');
}
function stext(t, x, y, size, fill, o = {}) {
  const { under = INK.ink, ux = size * 0.06, uy = size * 0.05, rot = 0, anchor = 'middle', font = 'Rubik Mono One', weight = 400, ls = 0, key = null, kw = 0 } = o;
  const base = `x="${f1(x)}" y="${f1(y)}" font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${ls}"`;
  return `<g${rot ? ` transform="rotate(${f1(rot)} ${f1(x)} ${f1(y)})"` : ''}>${under ? `<text ${base} fill="${under}" transform="translate(${f1(ux)} ${f1(uy)})">${esc(t)}</text>` : ''}<text ${base} fill="${fill}"${key ? ` stroke="${key}" stroke-width="${kw}" paint-order="stroke"` : ''}>${esc(t)}</text></g>`;
}
function burst(x, y, r, rot, fill, text, fs, under = INK.ink) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">${prn(`<polygon points="${star(r, r * 0.7, 12)}"/>`, fill, { under, ux: 7, uy: 6 })}${stext(text, 0, fs * 0.36, fs, INK.white, { under })}</g>`;
}
const plainTrack = (d, T, w = 100) => `<path d="${d}" fill="none" stroke="${T.ink}" stroke-width="${w + 12}" stroke-linecap="round" stroke-linejoin="round" transform="translate(6 5)"/><path d="${d}" fill="none" stroke="${T.track}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
```

The stamp filter that roughens and speckles all printed ink (`board.js:147-156`):

```xml
<filter id="stamp" filterUnits="userSpaceOnUse" x="-300" y="-300" width="2200" height="1600" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency=".032" numOctaves="2" seed="4" result="w"/>
  <feDisplacementMap in="SourceGraphic" in2="w" scale="6" xChannelSelector="R" yChannelSelector="G" result="r"/>
  <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="9" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -12 0 0 0 8.9" result="g"/>
  <feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="2" seed="2" result="m0"/>
  <feColorMatrix in="m0" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .8 0 0 0 .55" result="m"/>
  <feComposite in="r" in2="g" operator="in" result="rg"/><feComposite in="rg" in2="m" operator="in"/></filter>
```

Board composition: background layer (stripes, dots or hills in `bg`/`bg2`), paper grain, then under the stamp filter: scenery placed by seeded rejection sampling clear of the track and title (`scatter`, `board.js:427`; `rng` mulberry32, `board.js:184`), the track (ink copy offset `translate(6 5)` under the coloured track), the squares and the checkered finish flag. Square shapes per map: rounded squares `rx 14/13/7/5`, hexes (Dunes), circles (Meadows), dots (Twisty) (`board.js:487-560`). Each square fill is one of the map's five palette colours; numbers print only on 5, 10, 15, 20, 25 with `numInk` choosing navy on light fills or white-with-navy-shadow on dark (`board.js:124-128`). The title prints top-left at 96px Rubik Mono, `rotate(-1.5)`, with an 8/7px offset under-ink in `titleUnder`, and a 22px Nunito 900 all-caps subtitle at y 184 (`board.js:186-189`). Bonus stars are 40/18 five-point stars with a "+1" (`board.js:387-390`), twinkling.

### Effects art (`app.js:416-450`)

Burst stamps above a racer (12-point star, label sized by length), particle "bits" from a shape table (heart, star, drop, zed, spark, note, coin, skull, die, swirl, leaf, bubble, bolt, puff) in a colour with 2.5px navy keylines, scene props per square (root, sun beam, tree arm, mud splat), speech bubbles with an offset ink copy (`bubble`, `app.js:583`). Every power has a `LOOK` line `"shape #colour"` plus one of 12 body moves (`app.js:496-497`).

## 6. Motion and feedback

Global pace: CSS durations are written `calc(Xs / var(--speed))`; JS sets `--speed` to `speed / SLOW` with `SLOW = 2`, so at 1x everything runs at double the written length; speed button cycles 1x/2x/4x (`app.js:9-10, 26, 1012`). `prefers-reduced-motion: reduce` clamps all animations to `.01ms` and kills bob, portal spin and star twinkle (`style.css:414-420`).

| Trigger | Class / keyframes | Duration, easing | Source |
|---|---|---|---|
| Idle racer | `.bob` `scale(1.04,.96)` to `translateY(-3px) scale(.97,1.04)` | 1s ease-in-out infinite, per-racer negative delay | `style.css:225,371` |
| Hover racer | `wiggle` ±6deg | .5s infinite | `style.css:165,373` |
| Step one square | `.hop` `hopSquash` (squash 1.2/.75, up 30px stretch, land squash) | .26s ease-out; token translate `.22s ease`; 235ms per step | `style.css:153-156,372`, `app.js:526-531` |
| Bumped | `bumped` shove left -14px rotate -14deg | .4s ease-out | `style.css:375` |
| Tripped | `.down` `rotate(86deg) translateY(-10px)` | .2s transition | `style.css:155` |
| Warp / portal | `.warp` `scale(0) rotate(200deg)`; portal arms spin 2.4s, zap .35s x3 | | `style.css:157,176-177` |
| Trampoline arc | `fly` up 230px with -14deg tilt then squash; token slides `cubic-bezier(.35,.1,.35,1)` | `--fly` .9s | `style.css:183,210`, `app.js:533-540` |
| Power used | burst `fxin` (scale .2 to 1.15 to 1, drift up 24px, fade) + bits + one `pw-*` move (shake, spin, grow, jump, wiggle, flash, squash, stretch, tilt, pulse, nod, flip) | fxin 1.1s ease-out; moves .6s | `style.css:166-171,173,376,381-393` |
| Particle bits | `bit` translate to `--dx,--dy`, rotate `--rot`, fade | .8s ease-out | `style.css:174,377` |
| Banner | `bannerin` scale .3 rotate -14deg to rotate -2deg | .35s ease-out | `style.css:287,394` |
| Announce line | `annlife` pop in at 6% (scale 1.04), hold to 80%, fade | `--life` 3.4s x SLOW | `style.css:259-265` |
| Speech shout | `shout` pop, wobble ±2deg, rise and fade | 2.6s | `style.css:204,220` |
| Trap / trampoline appear | `appear` scale 0 to 1 | .5s `cubic-bezier(.2,1.6,.5,1)` (overshoot) | `style.css:196,211` |
| Trampoline boing, hole collapse, trap snap, ripple, magnet pull/shove dashed arcs | `boing` / `collapse` / `snap` / `ripple` / `dash` | .45-.9s | `style.css:197-203,212-216` |
| Twist card | `cardflip` thin to scale 2.6 and back | .9s ease-in-out | `style.css:181,395` |
| Bonus star | `twinkle` ±6deg 2.6s infinite; grab `stargrab` scale 1.5 then shrink up | .42s ease-in | `style.css:178-179,369-370` |
| Draft deal / refresh | `deal` from translateY(-14px) rotate(-6deg) scale(.9) | .5s `cubic-bezier(.2,1.4,.5,1)`, stagger .05s/.1s by nth-child | `style.css:277-279` |
| Points change | `.pts.pop` scale 1.5 and red | .5s | `style.css:116,366` |
| Roll button live | `pulse` opacity .55 to 1, scale .94 to 1.06 | 1.1s infinite | `style.css:106,367` |
| Die throw | 3D CSS cube (`perspective:850px`) or WebGL canvas, seat colour, settles to flat face, rest 2400ms | | `style.css:227-256`, `die.js` |
| Final podium | `rise` plinths from translateY(110%) `.7s cubic-bezier(.2,1.4,.5,1)` at `--at`; `popin` champs +.45s; `sweep` spotlight; `fadein` rest at `--after`; then confetti | reveal start .6s, gap 1.6s | `style.css:324-342`, `app.js:199` |
| Confetti | canvas ribbons from both edges, colours `#ffcb62 #f282ad #70d6a0 #68b3ff`, 4s | | `party.js:6-40` |
| Nudge received | `.shake` ±8px on the whole game, yellow nudge toast | .45s linear | `style.css:363,365`, `app.js:110-111` |
| Toast | `toastin` from translateX(30px) | .25s ease-out | `style.css:396` |
| Button press | translate(-1,-1) hover, translate(2,2) active, shadow 4 / 1 | .08s | `style.css:27-29` |

Sound cues (WebAudio synth, `sound.js:31-62`): roll, hop, back, trip, pow, warp, out, chip, card, finish, turn, bell (nudge), chat, click, bounce, squelch, crumble, fall, magnet, scam, build, launch, gavel, taunt, trap, snap. One synthesized music loop per board (`sound.js:64-113`), toggled by the Sound button.

## 7. Skill prompt

```markdown
Build the page as a bright rubber-stamp board-game table: flat inks, thick navy keylines, hard offset shadows, cartoon rubber-hose characters. No gradients, no blur, no glass.

Tokens. Put these on :root and use nothing else for UI colour:
--ink:#1d1838; --paper:#fff4dc; --white:#fffaf0; --red:#ec3b2f; --blue:#2f5fe0; --yellow:#ffc72c; --green:#1faa59; --pink:#ff4fa0; --baby:#ffc2dc; --orange:#ff7b1c; --teal:#13b3a8; --purple:#7a3fe0; --cyan:#3fd6ff; --lime:#b6f03c.
Player seat colours in order: #ec3b2f #2f5fe0 #1faa59 #ff7b1c #7a3fe0 #13b3a8 #ff4fa0 #8a5a2b. Silver #d9dde6, bronze #e8a26a.
Fonts: load https://fonts.googleapis.com/css2?family=Nunito:wght@700;800;900&family=Rubik+Mono+One&display=swap. Body is Nunito `font:800 15px/1.4`; quieter text is 700 at opacity .8; emphasis 900. Every heading, label, card title, number, code and big button is Rubik Mono One 400, small (9-17px) with letter-spacing .5-1px, except the logo clamp(34px,9vw,54px) and banners clamp(18px,3.4vw,40px).

Surfaces. Every card and panel: `background:var(--white); border:3px solid var(--ink); border-radius:12px; box-shadow:5px 5px 0 var(--ink);`. The board and big tables use 4px border, 16px radius, 7px shadow; banners 8px shadow. Shadows are always `Npx Npx 0 var(--ink)`. Rows inside panels: 2.5px ink border, 10px radius, white. Pills: 999px radius.
Headings that shout: pink fill, `-webkit-text-stroke:1-2px var(--ink); paint-order:stroke fill; text-shadow:2-4px 2-4px 0 var(--ink);`, often rotated -2deg.
Buttons: white, 3px ink border, 10px radius, 900 weight, `box-shadow:3px 3px 0 var(--ink)`; hover translate(-1px,-1px) with 4px shadow; active translate(2px,2px) with 1px shadow; .08s. Primary is pink with white text and a 1px ink text-shadow; yes is green; ghost is transparent with a dashed border. Small tools are pill icon-buttons that turn yellow on hover. Focus ring: 3px solid blue, offset 2px.

Page skeleton. Home and lobby: yellow page with Ben-Day dots `radial-gradient(circle at 12px 12px, #ffb400 3.5px, transparent 4px) 0 0/26px 26px`, one centred 460px card (620px for lobby) with a two-line logo (pink line, yellow line indented .5em), a fixed parade of idle-bobbing characters along the bottom, and a fan-made legal pill fixed bottom-centre. Game: a navy top bar (yellow brand, round progress pills, tool pills on the right), then `grid-template-columns:minmax(0,1fr) 340px; gap:14px; padding:12px 14px 16px`. Left is the board at aspect-ratio 1600/1000 made of two stacked SVGs sharing viewBox 0 0 1600 1000 (static print, live pieces and effects). Right is a stack: a yellow "Now" panel, a player list (seat dot, name, orange coin points, piece chips), a detail card, and a tabbed log/chat with an inset 4px pink underline on the selected tab. Recolour the body per map with a two-tone stripe or dot pattern. At max-width 980px: single column, pills wrap to a second bar row, board gets a horizontal scroller with a Zoom button (230% width), board border 3px and shadow 4px.
Cards in a grid `repeat(auto-fill,minmax(150px,1fr))`: a coloured title band (Rubik Mono 11px, 3px bottom rule; yellow, cyan or baby pink by set), a 120px art well on paper, a pink 9px power name, 12px/700 text. Hover lifts translate(-2px,-3px) rotate(-1deg). Selected adds a 5px pink ring outside the shadow.

Art. Draw every character as inline SVG on a ground origin (0,0) between its feet, viewBox -80 -190 160 205, wrapped in `stroke="#111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"` so every fill gets a keyline. Use pie-cut eyes, hose limbs (a #111 stroke 5px wider under a colour stroke), white gloves, oval shoes, saturated fills (#ff2e88 #3be04a #1e4bff #ffe600 #ff7a00 #00d2ff #a43cff, skin #ffc49a). Print board art misregistered: each shape drawn as an offset under-ink (translate 5 4), the fill, then a 5px navy keyline shifted (-2.5, 2); text the same with an offset ink copy. Run board ink through an feTurbulence displacement (scale 6) plus speckle mask, and lay a 6-8% black paper grain over the background. Titles stamp top-left in 96px Rubik Mono at -1.5deg. Effects are 12-point star bursts with stamped labels.

Motion. Durations are calc(Xs / var(--speed)). Idle characters bob (1s squash-stretch, staggered); steps hop with squash and stretch (.26s); pops overshoot with cubic-bezier(.2,1.6,.5,1); banners spin in from scale .3 rotate -14deg to rest at -2deg. Announcements are board-wide strips with a 14px seat-coloured left border that fade themselves. Nudges shake the page ±8px. prefers-reduced-motion kills all animation.

Do not:
- use blurred shadows, surface gradients or 1px borders;
- use pure black for UI ink (only character keylines are #111);
- add a dark mode, a grey palette, emoji or raster pieces;
- use fonts other than Nunito and Rubik Mono One.
```
