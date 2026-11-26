# Core rules

These rules refer to PDF page numbers in the supplied 2023 rulebook, identified in `data/sources.json`. Base rules and optional modules are separated below. Card examples do not establish the full deck inventory.

## Goal and setup

Gain points through majorities in regions and the Castillo. Play nine rounds with general scorings after rounds 3, 6, and 9. Highest total points wins. Tied players share victory. [Rules pp. 4, 8]

For 4-5 players, use that side of the board. Remove the ten New Regency cards and four Old Hands cards. Divide the remaining 41 Action cards into four shuffled ten-card stacks and the one-card fifth stack, Your Majesty. The engine's base pack instead uses the user's 45-card deck in `data/deck-spec.md`, with 11 cards in each of stacks 1 to 4. Each player takes 13 Power cards numbered 1-13, a Secret disc, and 30 Caballeros. [Rules pp. 2-3]

Shuffle nine Region cards. Draw the King's starting region. Give each player a different remaining starting region with their Grande and two Caballeros. Put seven Caballeros in each player's Court and the remaining 21 in their Province. The Court is available reserve. The Province is general supply. Put scoring markers at zero, the Castillo at its space, and both Scoring tiles beside the board. Choose the initial first player as described in the source or supply that player explicitly. [Rules pp. 2-3]

## Round sequence

1. Reveal one card from each Action stack, including Your Majesty.
2. Starting with the first player and continuing clockwise, each player commits one Power card from hand. Its value must differ from every value already played this round.
3. Take turns in descending Power-card order. On your turn, first recruit the number printed on your Power card from Province to Court. Then choose one remaining revealed Action card.
4. Perform the Action card's placement and special action in either order. Complete one before beginning the other. Both are optional up to the amounts permitted by the card. If you choose a special action, complete as much as its text requires, including benefits to rivals.
5. Discard the chosen card. Your Majesty is turned face down for reuse, but is unavailable to anyone else this round.
6. After all turns, discard every unchosen Action card except Your Majesty. The player who played the lowest Power value receives the First Player marker. Discard played Power cards and advance the round marker.
7. Resolve a general scoring if the round was 3, 6, or 9. Otherwise begin the next round.

Power cards are normally single use. Recruitment follows the printed icons: 1-2 recruit 5, 3-4 recruit 4, 5-6 recruit 3, 7-9 recruit 2, 10-11 recruit 1, 12-13 recruit none. The rulebook shows 9, 12 and 13; the rest come from the user's deck spec. If Province cannot meet recruitment, the player may return their own Caballeros from eligible regions to Court. Never take them from the King's region or Castillo. You may recruit fewer. [Rules pp. 4-7]

## Placement and movement

Ordinary placement uses only Caballeros from Court, up to the Action card's placement allowance. Split them between regions adjacent to the King's current region and the Castillo. You may place fewer. You cannot place directly in the King's region. France and Portugal are not regions. [Rules p. 5]

The King's region is protected against Caballero, Grande, and Scoring-tile additions and removals. Scoring it remains legal. Moving the King by an applicable effect changes which region is protected. Optional cards below explicitly override some base restrictions. [Rules pp. 6, 11-12]

A special movement action uses the colors, quantities, sources, and destinations specified on the card. By default, move between eligible regions or into the Castillo. Movement need not stay adjacent to the King. Never move out of the Castillo or Court with an ordinary movement effect. If an action returns pieces to Province, use only its specified sources and return as many as possible. [Rules pp. 10-11]

Grandes do not count as Caballeros for majority. Several Grandes can occupy one region. In the base game they cannot enter the Castillo. [Rules pp. 8, 12]

## Castillo and hidden information

The Castillo is not a region. Announce the number of Caballeros deposited. Contents remain hidden and cannot be inspected or withdrawn during ordinary turns. Open the Castillo only for a general scoring or the Revelation special scoring. Counts of Court and pieces on the map remain public. [Rules pp. 5-7]

At general scoring, everyone secretly commits one destination region before the Castillo opens. Destinations reveal simultaneously after Castillo scoring. All your Castillo Caballeros go to that one region. You cannot split them. If your destination is the King's region or is unclear, all your Castillo Caballeros return to your Court. [Rules p. 7]

## Majority scoring

For each scoring location, count Caballeros only. Players with zero receive no points. Rank distinct positive strengths from largest to smallest. A group tied at a strength all receive the next lower place's points. The next distinct strength follows that lowered position. For example, three players tied for first all receive second-place points. A lower fourth player receives third-place points. This is the example on page 8, rather than the usual sporting competition ranking. [Rules pp. 7-8]

A player with sole first place gains two bonus points in the King's region. A player with sole first place gains two bonus points if their Grande is there. Both can apply. Tied players receive neither bonus. The bonuses apply during general and special scoring. [Rules p. 8]

Scoring tiles replace printed values. Only one tile may occupy a scoring location. The two tiles show `[4, 0, 0]` and `[8, 4, 0]`. Enactment may put a tile onto a free scoring board or move a placed tile to another free scoring board. It may also cover the Castillo's scoring board, replacing both printed copies with one set of values. You cannot remove a placed tile from play or change a protected location. [Rules pp. 8, 12 and diagrams]

### General scoring

1. Commit Secret-disc destinations simultaneously and privately.
2. Open and score the Castillo once. Its normal values are `[5, 3, 1]`.
3. Reveal destinations and distribute Castillo pieces.
4. Score the nine regions in the overview's printed order, including the newly arrived pieces.
5. After the first two general scorings, begin the next round. After the third, end the game.

Region points, adjacency, and the printed scoring order belong in board data. They must come from the board, not geography assumptions. [Rules pp. 7-8]

## Special action reference

The engine capability documentation lists which operations are executable. A reference here does not supply a missing stack number, placement allowance, or copy count.

| Card | Effect established by the rulebook |
| --- | --- |
| Your Majesty | Move the King to a chosen region, or leave him where he is if the special action is declined. |
| Outposts | Score every region whose current first-place award is four, using current Scoring-tile values. |
| Fiesta | Score all five-point regions. |
| Fair | Score one chosen region. |
| Conspiracy | Move up to five Caballeros of chosen colors from one region. |
| Intrigue | Move up to two of your own and two opposing Caballeros. |
| Withdrawal | Each opponent, starting at your left, returns three of their pieces from regions or Court to Province. |
| Coup | Choose a source region. Each opponent uses a Secret disc to choose another region for all of their pieces from that source. Your pieces stay. |
| Militia | Place up to two of your Court pieces in chosen regions. They need not neighbor the King. They cannot enter the Castillo or the King's region. |
| Adopted Home | Move your Grande to an eligible region. |
| Revelation | Score the Castillo, then put its pieces back inside. Do not redistribute to regions. |
| Empowerment | Return your played Power card or a discarded Power card to hand, privately. Returning this round's lowest card does not change who gains the First Player marker. |
| Enactment | Place or move a Scoring tile under the rules above. |

These descriptions are from pages 4-6 and 10-12. Exact card-face values not reproduced there remain missing content.

## Optional modules

### Short game

Start on printed round 2 and skip printed rounds 4 and 7. Play printed rounds 2, 3, 5, 6, 8, and 9, retaining all three general scorings. [Rules p. 9]

### Three players

Use the reverse board. Only the first two scoring positions pay points. You may optionally combine Action stacks 2 and 3 into one shuffled stack, leaving four available stacks. [Rules p. 9]

### Two players

Use the reverse board and a third, non-scoring dummy color. Combine Action stacks 2 and 3. At round start draw two Region cards and place two dummy pieces in each shown region, skipping the King's region. When all 30 dummy pieces are on the board, stop drawing. Reshuffle the Region cards after each general scoring. Reveal a dummy Power card before human bidding. Humans cannot match its value. [Rules p. 9]

At its place in turn order, the dummy removes the remaining Action card with the greatest placement allowance. It neither recruits nor performs either action. It never receives the First Player marker. Dummy pieces affect majority but earn no score. Effects that need a dummy decision skip that decision. Only the first two scoring positions pay points. The source does not explicitly settle every tie in dummy Action-card selection or the partial supply case with fewer than four unused pieces. An implementation must disclose its choices. [Rules p. 9]

### New Regency and Old Hands

New Regency replaces Your Majesty with ten shuffled King-action cards. These cards discard normally. Old Hands replaces random cards in the affected stacks with selected optional cards. Some printed special actions expressly override base restrictions. Infiltration permits King's-region placement for that turn. Competition can send Grandes into the Castillo. Rebellion moves the King beside the Castillo, protects it, makes all regions adjacent, and causes Castillo pieces to remain inside after scoring. Exile can move the King to France or Portugal. Stand-in swaps the King and a Grande under its stated restrictions. [Rules pp. 9-10, 12]

These modules require their complete card faces and executable effect support. They are not implied by base-game support.

### Power Shift

Deal three of the sixteen Modifier cards to each player, pass one left, and add all three to hand. You may play one Modifier with a Power card. Final totals must be unique. Recruitment still follows the underlying Power card. Resolve a Modifier's special ability after recruitment and before choosing an Action card. Discard both played cards. Lowest final total receives the First Player marker. Empowerment can return a Modifier instead of a Power card. [Rules p. 10]
