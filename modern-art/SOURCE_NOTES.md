# Rules and art sources

## Rules edition

The rules source is the user-supplied `Modern-Art-Ph_Rulebook_English.pdf`, Philippine edition, 2026. The earlier `MDC-Rulebook.pdf` describes Modern Art: The Card Game and is not used.

The supplied auction rulebook establishes the 70-card total, artist totals, auction methods, setup, valuation, deal table, and round endings. It does not list each artist's auction-symbol multiplicities.

## Deck inventory limitation

The engine uses this older standard inventory, in board order:

| Artist group | Open | Double | Fixed | Hidden | One Offer | Total |
| --- | --- | --- | --- | --- | --- | --- |
| Magical Athlete | 2 | 2 | 3 | 2 | 3 | 12 |
| Sea Salt & Paper | 3 | 2 | 3 | 3 | 2 | 13 |
| Architects | 3 | 2 | 3 | 3 | 3 | 14 |
| Kaiten Party | 3 | 3 | 3 | 3 | 3 | 15 |
| Long Shot | 4 | 3 | 3 | 3 | 3 | 16 |

The source investigation found an owner inventory attributed to Bill Eldard in [Card rundown](https://boardgamegeek.com/thread/3500637/card-rundown), linking [Modern Art card distribution and counts](https://boardgamegeek.com/filepage/295788/modern-art-card-distribution-and-counts). Its table was available through [this document mirror](https://www.scribd.com/document/960437945/Modern-Art-Card-Count). The [publisher product page](https://www.cmon.com/products/modern-art/) confirms the 70-card total but does not establish the Philippine edition's exact symbol counts.

These multiplicities are not certified against a physical Philippine-edition deck. `DISTRIBUTION` in `src/engine.js` is the single place to replace them if a verified inventory differs. The auction and scoring rules do not depend on which visual group represents an artist.

## Reused repository art

| Group | Copied source | Use |
| --- | --- | --- |
| Magical Athlete | `magical-athlete/public/art.js` | Existing SVG racer art |
| Sea Salt & Paper | `sea-salt-and-paper/public/cards.js` | Existing folded-paper SVG cards |
| Architects | `architects/public/art/buildings3d.js` and `architects/prototypes/cover-art/card-bld24.png` | Existing 3D building model and card image |
| Kaiten Party | `kaiten-party/public/art.js` | Existing sushi SVG objects |
| Long Shot | `long-shot/public/scene.js` and `hub/public/art/covers/long-shot.webp` | Existing horse model and racecourse image |

The vendor copies still support the older 3D gallery environments. Salon and every card face now use the explicit seventy-record catalog described in [ARTWORK.md](ARTWORK.md), rather than cycling through these few samples. `tools/build-card-art.mjs` exports distinct original racers, folded-paper subjects, apprentices, and sushi, copies distinct Architects captures, and maps the sixteen original Long Shot scene captures. It records source provenance and actual file hashes for every card. `sync-assets.mjs` also rebuilds that catalog after copying its legacy scene dependencies. No source-game files are edited. No new raster image generation was needed.

Three.js and OrbitControls load at version 0.160.0 from jsDelivr. The default fonts are DM Sans and DM Serif Display from Google Fonts.
