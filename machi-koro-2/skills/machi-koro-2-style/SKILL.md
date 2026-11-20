---
name: machi-koro-2-style
description: "Use when building or restyling a browser board game to look like the Machi Koro 2 game in the board-games monorepo, or when the user asks for \"the Machi Koro 2 style/look/layout\". Reproduces a sunny toy-town tabletop: sky-blue page, white rounded panels, cream cards with clay-diorama building art, and a faceted low-poly three.js island city. Aesthetics only."
---

# Machi Koro 2 style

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

## Reference

`references/guide.md` holds the full extraction: every token with its source line, ASCII wireframes per breakpoint, verbatim CSS for each component, the art helpers to copy, and the motion table. Read the section you need before writing that part. The source game lives at `~/boardgames/board-games/machi-koro-2`; when a value here and the source disagree, the source wins.
