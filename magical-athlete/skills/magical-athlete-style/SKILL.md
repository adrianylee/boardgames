---
name: magical-athlete-style
description: "Use when building or restyling a browser board game to look like the Magical Athlete game in the board-games monorepo, or when the user asks for \"the Magical Athlete style/look/layout\". Reproduces rubber-stamp pop art: navy outlines with hard offset shadows, Rubik Mono One headings, 1930s rubber-hose SVG racers and per-map page colours. Aesthetics only."
---

# Magical Athlete style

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

## Reference

`references/guide.md` holds the full extraction: every token with its source line, ASCII wireframes per breakpoint, verbatim CSS for each component, the art helpers to copy, and the motion table. Read the section you need before writing that part. The source game lives at `~/boardgames/board-games/magical-athlete`; when a value here and the source disagree, the source wins.
