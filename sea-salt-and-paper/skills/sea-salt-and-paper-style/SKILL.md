---
name: sea-salt-and-paper-style
description: "Use when building or restyling a browser board game to look like the Sea Salt & Paper game in the board-games monorepo, or when the user asks for \"the Sea Salt & Paper style/look/layout\". Reproduces a kraft-paper craft table with taped notes and folded-paper facet card art, plus the Paper & Cloth linen and deckle-cut theme. Aesthetics only."
---

# Sea Salt & Paper style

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

## Reference

`references/guide.md` holds the full extraction: every token with its source line, ASCII wireframes per breakpoint, verbatim CSS for each component, the art helpers to copy, and the motion table. Read the section you need before writing that part. The source game lives at `~/boardgames/board-games/sea-salt-and-paper`; when a value here and the source disagree, the source wins.
