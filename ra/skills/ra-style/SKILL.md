---
name: ra-style
description: "Use when building or restyling a browser board game to look like the Ra game in the board-games monorepo, or when the user asks for \"the Ra style/look/layout\". Reproduces Egyptian isometric diorama tiles (default Diorama theme, plus Painted Papyrus and Basalt), Federo and EB Garamond type, and a container-scaled tile board. Aesthetics only."
---

# Ra style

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

## Reference

`references/guide.md` holds the full extraction: every token with its source line, ASCII wireframes per breakpoint, verbatim CSS for each component, the art helpers to copy, and the motion table. Read the section you need before writing that part. The source game lives at `~/boardgames/board-games/ra`; when a value here and the source disagree, the source wins.
