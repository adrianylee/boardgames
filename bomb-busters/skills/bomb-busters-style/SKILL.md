---
name: bomb-busters-style
description: "Use when building or restyling a browser board game to look like the Bomb Busters game in the board-games monorepo, or when the user asks for \"the Bomb Busters style/look/layout\". Reproduces a drafting-sheet look: warm paper ruled with a blue grid, Space Grotesk, black wire tiles and an SVG traffic-light detonator dial. Aesthetics only."
---

# Bomb Busters style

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

## Reference

`references/guide.md` holds the full extraction: every token with its source line, ASCII wireframes per breakpoint, verbatim CSS for each component, the art helpers to copy, and the motion table. Read the section you need before writing that part. The source game lives at `~/boardgames/board-games/bomb-busters`; when a value here and the source disagree, the source wins.
