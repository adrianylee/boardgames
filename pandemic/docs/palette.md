# Pawn palette

Role (pawn) colours live in `src/client/cards/palette.ts` as `ROLE_COLOUR`. The globe pawns, table HUD, card pulses, hand rings and the role tooltips all read that one table. Lobby seat colours (`SEAT_COLOURS` in `src/client/shell/model.ts`) are the four most mutually distinct of the same eight.

Rules, enforced by `node scripts/palette-check.mjs` (also run by `test/client/palette.test.ts`, which fails on any violation):

- CIELAB deltaE (CIE76, D65) of at least 25 from every disease colour (card base, dark and light, microbe halo, globe fill, glow, top and side) and from both flight-line colours (`ROUTE` in `src/client/globe/colors.ts`), and between every pair of roles.
- HSL saturation 45 to 70 percent and lightness 55 to 72 percent: bright, not neon.
- WCAG contrast of at least 3:1 against the HUD backgrounds and the dark sea.
- Hues near white, grey, cyan, blue, red, orange and yellow are avoided, since those belong to the diseases and the routes.

The set was found by search (random restarts plus local improvement) maximising the smallest CIEDE2000 distance between roles, with every candidate at least 30 CIE76 from the avoid set.

Re-run `node scripts/palette-check.mjs --md` to regenerate the tables.

| Role | Colour | H | S% | L% | Nearest disease or route | deltaE | Contrast |
|---|---|---|---|---|---|---|---|
| contingencyPlanner | `#7e54d4` | 260 | 60 | 58 | blue globe fill #3a86ff | 30.3 | 3.36 |
| dispatcher | `#c86f9f` | 328 | 45 | 61 | red light #ff9d96 | 34.2 | 5.09 |
| medic | `#d29f65` | 32 | 55 | 61 | red light #ff9d96 | 30.3 | 7.27 |
| operationsExpert | `#59cf78` | 136 | 55 | 58 | yellow globe top #fff2a6 | 50.0 | 8.69 |
| quarantineSpecialist | `#7acdab` | 155 | 45 | 64 | route base #6fe6ff | 33.3 | 9.12 |
| researcher | `#a9d454` | 80 | 60 | 58 | yellow globe glow #ffe066 | 32.0 | 10.00 |
| scientist | `#b088dd` | 268 | 56 | 70 | blue base #2468c8 | 31.2 | 6.06 |
| generalist | `#cf59cf` | 300 | 55 | 58 | blue globe fill #3a86ff | 51.3 | 4.89 |

| Closest role pairs | deltaE76 | deltaE2000 |
|---|---|---|
| contingencyPlanner / generalist | 28.1 | 16.6 |
| dispatcher / scientist | 29.5 | 16.1 |
| operationsExpert / researcher | 30.7 | 13.7 |
| scientist / generalist | 30.8 | 12.6 |
| operationsExpert / quarantineSpecialist | 31.0 | 11.3 |
| contingencyPlanner / scientist | 31.4 | 17.8 |
| dispatcher / generalist | 35.8 | 11.9 |
| quarantineSpecialist / researcher | 48.3 | 20.3 |
| medic / researcher | 50.6 | 29.4 |
| contingencyPlanner / dispatcher | 51.3 | 23.6 |

CIE76 overstates distance between saturated colours, so CIEDE2000 is shown too. The three greens (operationsExpert, researcher, quarantineSpecialist) are the closest trio by eye. Pawn shape and role icons carry the rest of the identification for colour-blind players.

Seat colours: `#7e54d4`, `#c86f9f`, `#d29f65`, `#59cf78` (smallest pair deltaE 51).
