---
name: cryptid-style
description: "Use when building or restyling a browser board game to look like the Cryptid game in the board-games monorepo, or when the user asks for \"the Cryptid style/look/layout\". Reproduces \"Lantern Expedition\": a moonlit low-poly three.js forest under a field-journal HUD, in Special Elite, Caveat and Lora. Aesthetics only."
---

# Cryptid style

Build this game's UI in the "Lantern Expedition" style: a moonlit forest clearing at night, seen from a lantern-lit camp, with an expedition field journal as the HUD. Dark only; there is no light theme.

Tokens. Put these on :root and use nothing else for chrome:
--panel:rgba(12,18,28,.88); --panel-line:rgba(243,215,154,.22); --ink:#e9dfc8; --muted:#9fb0c6; --gold:#f3d79a; --amber:#ffc66b; --paper:#eadbb8; --paper-ink:#2b2016; --red:#e0533f.
Body background: radial-gradient(120% 80% at 30% 0%,#1d3250 0%,#0e1828 55%,#080d16 100%) fixed. theme-color #0e1828. Player colours: #c0392b, #2f7d4f, #2f63b8, #d58a1b, #7a4fa3, passed to every per-player element as the CSS variable --pc. Board colours must stay saturated under night lighting (reference: water #2a7cc8, swamp #7a52ae, desert #dcaa45, forest #2d8c48, rock #9a9eae).

Fonts. Load https://fonts.googleapis.com/css2?family=Special+Elite&family=Caveat:wght@600;700&family=Lora:ital,wght@0,400;0,600;1,400&display=swap. Special Elite (typewriter) for the logo, every button, tab, pill, label and uppercase small caps (11px, letter-spacing .14em to .16em, gold). Caveat 700 only for secret or handwritten notes. Lora for body text (16px), names (600) and logs (13.5px). Logo: Special Elite, gold, letter-spacing .32em to .4em, text-shadow 0 0 18px rgba(255,190,90,.5); 52px on the home screen, 22px in game.

Layout. In game, a full-bleed fixed WebGL canvas (z 1) sits under a pointer-events:none HUD (z 10) whose panels opt back in. Centred brand at top. Pill tool buttons top-left at 16px. Player list top-left at top 64px, 220px wide, column, gap 8px. Legend bottom-left, 250px. Journal on the right: right 16px, top 60px, bottom 16px, 330px wide, column, gap 12px: a paper note, a "now" card, then a tabbed log that takes the remaining height. Measure the free rectangle between those panels and fit the 3D camera into it with setViewOffset; never let a panel cover the board. At 1080px and below, hide the legend behind a Key toggle. At 820px and below, the player list becomes a horizontal scroll row under the brand, tools move top-right, and the journal becomes a 44dvh bottom sheet with a gradient top edge and safe-area padding. Home and lobby are one centred card (max 440px, lobby 540px) over 12 CSS fireflies.

Components. Panels: var(--panel), 1px var(--panel-line), radius 6px (cards 8px), shadow 0 18px 40px rgba(0,0,0,.5). Buttons: Special Elite 14px, radius 5px, 1px border in var(--pc,var(--gold)), faint gold fill, inset glow color-mix(in srgb,var(--pc,var(--gold)) 28%,transparent), lift 1px and glow outward on hover. Primary: solid gold, text #1a1208, outer glow. Pill buttons: radius 99px, gold text on rgba(12,18,28,.72). Each player is a flickering lantern: 14x19px, border-radius 40% 40% 30% 30%, radial-gradient(#fff6d0, var(--pc) 48%, darker), box-shadow 0 0 12px var(--pc). The active player's row borders and glows in its colour, slides 4px right and shows a tiny typewriter "on watch". The secret note is a paper slip: var(--paper), torn edge via a jagged polygon clip-path, rotate(1deg), Caveat 25px. Log lines carry a 2px left rule in the actor's colour. Toasts: dark panel, 4px gold left edge (red for errors). Banners: huge glowing Special Elite word near the top. Modals: blurred backdrop, gold headings.

Art. Use three.js r128 from cdnjs. Build everything from primitives merged per tile into one flat-shaded vertex-coloured mesh with ±3.5% per-face colour jitter. Tiles are prisms whose height varies by type. Ring the board with low-poly pines and rocks; add a moon sprite, drifting fog sprites, FogExp2 #121c2c, additive fireflies and blinking yellow eyes. Light with a cool hemisphere, a moon directional and warm lantern point lights, plus slight terrain self-illumination so hues read. Seats are lanterns on posts with glowing halos and typewriter name tags. Pieces are self-lit in player colour with a dark back-face outline.

Motion. Lanterns flicker. Tiles rise out of the fog on load while the camera sweeps in. Actions travel as glowing arcs in the actor's colour. Pieces drop with bounce, squash, dust and a slight camera shake. Turn handoff is an ember flying between lanterns. New log lines type in with steps(). Respect prefers-reduced-motion everywhere.

Do not:
- add a light theme, white panels, or flat material-style cards;
- use system fonts or a sans-serif for chrome;
- use emoji or raster art for the board;
- light the scene so dark that tile colours merge, or bloom it so bright that it loses the night;
- put notices or panels over the centre of the board;
- use smooth shading or textures on the low-poly meshes.

## Reference

`references/guide.md` holds the full extraction: every token with its source line, ASCII wireframes per breakpoint, verbatim CSS for each component, the art helpers to copy, and the motion table. Read the section you need before writing that part. The source game lives at `~/boardgames/board-games/cryptid`; when a value here and the source disagree, the source wins.
