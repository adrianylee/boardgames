---
name: hot-streak-style
description: "Use when building or restyling a browser board game to look like the Hot Streak game in the board-games monorepo, or when the user asks for \"the Hot Streak style/look/layout\". Reproduces a printed race-day program: cream paper, Rye and Libre Franklin, square ink-bordered panels, hard offset shadows and SVG mascots. Aesthetics only."
---

# Hot Streak style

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

## Reference

`references/guide.md` holds the full extraction: every token with its source line, ASCII wireframes per breakpoint, verbatim CSS for each component, the art helpers to copy, and the motion table. Read the section you need before writing that part. The source game lives at `~/boardgames/board-games/hot-streak`; when a value here and the source disagree, the source wins.
