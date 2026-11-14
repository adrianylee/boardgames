# Rules audit

Source of truth: the *Quacks All-In Edition* how-to-play booklet (36 printed pages), cross-checked with the original
*Quacks of Quedlinburg* Almanac of Ingredients. Everything below marked **reconstructed** was not printed in the booklet and
lives in `src/game/data.ts`, so it can be corrected without touching rule code.

## Confirmed from the booklet / almanac

- 9 rounds, simultaneous brewing, start player rotates clockwise; shopping clockwise from the start player.
- Starting bag: 4× white 1, 2× white 2, 1× white 3, orange 1, green 1. Each brewer starts with 1 ruby and a full flask.
- Explosion when white total is over 7. Exploded brewers choose VP *or* money, never roll the bonus die; rubies and
  green/purple/black effects still happen. Reaching the last space (printed 33) stops brewing.
- Flask: return the white just placed; not the one that exploded you. Refill or move droplet for 2 rubies.
- Round order: bonus die → green/purple/black (in that order) → bonus ruby → scoring → shop → spend rubies → rats.
- Round 2 mandrakes, round 3 ghosts, round 6 extra white 1, round 9 final shopping (5 money or 2 rubies → 1 VP).
- Tie-break: furthest final space in the final round.
- Cauldron track (money / VP / ruby for each of the 54 spaces): matches every value visible in the booklet art.
- Book costs for every color and set, read from the book images and confirmed by the almanac.
- Every ingredient book effect for sets 1–6, the base moth book (2-player and 3+ sides), set 5 and 6 moth books,
  six locoweed books, twelve witches, overflow bowl rules, Alchemists distilling, and all eight patient texts.
- Gold witch "Rainbow Sage" table: 1–4 colors → 3, 5 → 4, 6 → 7, 7 → 10, 8 → 14.
- Test-tube track (flipped cauldron): ruby, 1 VP, skull 1, 2 VP, moth 1, 2 VP, toadstool 2, 3 VP, ghost 1, 3 VP, mandrake 1.

## Edge cases resolved from the almanac

- Skull set 2 windows never stack: a new skull uses the larger of its value and the remaining window.
- Mandrake set 3: the limit rises to 8 with the first mandrake and 9 with the third.
- Toadstool set 2: placed after stopping, or saved; it can also go back into the bag.
- Moths need at least one moth to score (0 vs 0 is not "the same number").
- Ghost set 4: lower upgrades are always allowed; the upgraded token goes into the bag.

## Reconstructed (please verify against the box)

| Item | Where | Current value |
| --- | --- | --- |
| Rat tails on the 1–50 scoreboard | `RAT_TAILS` | 2, 5, 8, 11, 14, 17, 20, then every 2 spaces to 50 (checked against the booklet example "16 → 21 is 2 tails") |
| Bonus die sixth face | `DIE` | a second 1 VP (as in the original game) |
| Shop supply per token (5-player box) | `SUPPLY_5` | orange 20, orange 6 ×5, 1/2/4-values 14/9/10 (mandrakes 12/8/10), ghost 15, moth 18, locoweed 15 |
| Orange 6 | `ORANGE_COST` | buyable for 22 (printed on the orange book) |
| Fortune teller deck | `FORTUNES` | 24 base + 3 witch + 3 alchemist cards written in the spirit of the originals; "Choices, Choices", "Witch Market", "Essence Pump" and "Cauldron Explosion" follow the cards pictured in the booklet |
| Essence cards (VP / rat / oval bonus per beaker space) | `PATIENTS[].ladder`, `TITAN_BONUS` | designed values |
| Witch tile names | `WITCHES[].name` | descriptive names; effects follow the booklet exactly |

## Scaling beyond 5 players

The All-In box supports 5 brewers. For 6–8, every shop pile becomes `ceil(count × players / 5)`. Starting bags,
round-6 whites and witch pennies are per player; rubies are unlimited. Neighbour effects use seating order.
