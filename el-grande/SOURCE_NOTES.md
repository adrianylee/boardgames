# Source coverage

Two sources define the base pack. The action deck is the user's 45-card list in `data/deck-spec.md`, which is authoritative over the rulebook's statement that stacks 1 to 4 hold 10 cards. Everything else comes from the 2023 English rulebook identified in `data/sources.json`. Page references mean PDF page numbers.

## Board

Region order follows the scoring overview on pages 3 and 8. Galicia, Pais Vasco, Aragon, Cataluna, Castilla la Vieja, Castilla la Nueva, Valencia, Sevilla, Granada. The 2023 board prints Pais Vasco as Navarra, Castilla la Vieja as Castilla and Castilla la Nueva as Toledo, so the pack records those as `boardLabel`.

Adjacency comes from the board on page 3. Page 5 confirms Castilla's neighbours are Galicia, Navarra, Aragon and Toledo. France and Portugal are not regions. Only cards from other editions move the King there, and none is in this deck.

Scoreboard confidence differs by value.

| Region | Scores | Evidence |
| --- | --- | --- |
| Galicia | 4 2 0 | Page 8 example, readable |
| Pais Vasco | 5 3 1 | Page 8 example, readable |
| Sevilla | 4 3 1 | Page 8 example text and board |
| Granada | 6 3 1 | Pages 7 and 8 examples |
| Castillo | 5 3 1 | Pages 3 and 7 |
| Aragon | 5 4 1 | First value from page 6 and the user. Others read from a blurred board |
| Cataluna | 4 2 1 | First value from page 11 and the user. Others read from a blurred board |
| Castilla la Vieja | 6 4 2 | First value from the board digit shape. Others read from a blurred board |
| Castilla la Nueva | 7 4 2 | First value from the board digit shape. Others read from a blurred board |
| Valencia | 5 3 1 | First value from page 6 and the user. Others read from a blurred board |

The PDF embeds the board at about six pixels per digit, so second and third values in the lower rows are best readings. Check them against a physical board and change `src/base-pack.js` if they differ. The tests pin first-place values, which decide tier scoring.

Scoring tiles are `[8,4,0]` and `[4,0,0]`, from pages 2 and 11.

## Rules

Setup, bidding, recruitment, placement, the King's taboo, the Castillo, general scoring, ties and bonuses follow pages 3 to 8. The recruitment table comes from the user's deck spec and agrees with page 5 for values 9, 12 and 13. Three-player scoring and the optional merged stacks 2 and 3 follow page 9.

Where the deck text and the rulebook leave a choice open, `ENGINE.md` lists the decision.

## Not covered

The two-player dummy, New Regency, Old Hands and Power Shift are rejected at setup. `data/action-reference.json` keeps the rulebook's card explanations for those modules as reference only.
