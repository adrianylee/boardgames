# Core rules

Source references use PDF page numbers in `data/sources.json`. These rules cover the base game. Appendix content involving Influence, Artisans, Tools, Adornments, Wonders, Donations, the Princess, or the Profiteer needs additional expansion rules. Those entries remain references.

## Goal and setup

Score the most points after the final round. Standard play supports 2-5 players. Each player has 20 workers, a project-level marker below the Cathedral, and 7 Virtue. Each player starts with no resources except Silver. The starting player receives 3 Silver, and each subsequent player clockwise receives one more. Place 4 Silver at the Tax Stand. Resources, Silver, and Debts are unlimited. Use counters if physical pieces run out. [Rules pp. 2-5]

Shuffle Buildings, Apprentices, and double-sided Black Market cards separately. Reveal Apprentices in two rows of four. Put Black Market cards Small side up. Set aside `2 * players + 1` shuffled Reward cards. Draft Buildings by dealing four to each player. Keep one and pass left. Repeat until each player has three. Put each final unchosen card under the Building deck. Building hands are private. [Rules pp. 4-5]

Variable player powers replace the standard starting supplies and add their stated ability. Preserve the initial draft unless a power explicitly changes it. Extra cards described as arriving after the draft arrive then. The supplied appendix mixes base and expansion powers. An engine capability list determines which are executable. [Powers pp. 1-2]

## Turn and workers

Play clockwise. Place one available worker, then resolve that location. Include the placed worker when calculating your strength. Other players' workers do not increase your strength. A large-circle location has no occupancy limit. Workers there remain until captured or retrieved. [Rules pp. 6-8]

If you start a turn without an available worker, spend that entire turn retrieving one of your workers from an ordinary main-board location. You cannot retrieve this way from the Guildhall, Black Market, Prison, or another player's board. You do not place the retrieved worker until a future turn. [Rules p. 6]

Guildhall workers stay for the rest of the game. Fill active spaces left to right, top to bottom. Guildhall capacities are 13, 16, 20, and 24 at 2, 3, 4, and 5 players respectively. The first row has four spaces at 2 players, then three in each remaining row. At 3, 4, or 5 players, each of the four rows has four, five, or six spaces respectively. These counts come from the board diagrams. Black Market spaces hold only one worker each. You cannot choose Prison as an ordinary placement. [Rules pp. 7, 13, 18]

## Ordinary locations

Let `w` be your workers at the chosen location after placement. Card bonuses apply where their text says so. [Rules pp. 8-13]

| Location | Action |
| --- | --- |
| Quarry | Gain `w` Stone. |
| Forest | Gain `w` Wood. |
| Mines | Choose `w + 1` Clay or `floor(w / 2)` Gold. Do not split the choices. |
| Silversmith | Gain `w + 1` Silver. |
| King's Storehouse | Take up to `w` trades. Each trade exchanges any two Clay, Wood, or Stone for 1 Virtue, or any three Wood or Stone for 1 Marble. You may mix eligible resources. Repeat trades or use a hired Apprentice's trade. |
| Workshop | Hire one Apprentice, or draw `1 + floor(w / 2)` Buildings. |
| Town Centre | Pay for up to `w` capture actions, subject to the location limit below. |
| Tax Stand | Take all stored tax and lose 2 Virtue. You cannot place here if the tax supply is empty. |
| Guardhouse | Take up to `w` Guardhouse actions, in your chosen order. |

At turn end, discard Buildings to the bottom of their deck until your hand has at most six. [Rules p. 10]

### Hiring

Pay 4 Silver, of which 2 are tax. Your worker strength determines the furthest accessible column. Each row is independent. To reach further right, pay 1 Silver onto each skipped card, starting at the left edge of that row. Collect any Silver on the Apprentice you hire. Slide that row left, keeping coins with their cards, then reveal a replacement at the right edge. [Rules pp. 9-10]

Keep hired Apprentices face up. Their printed Virtue change happens immediately and is not reversed on dismissal. Duplicate Apprentice types are permitted. You may dismiss Apprentices at any time by putting them under their deck. The standard limit is five. Skills are not consumed when constructing. [Rules pp. 10, 14]

### Captures

A capture takes all workers of one color from one ordinary location. Each capture uses one unit of Town Centre capacity and costs 1 Silver. The first Silver paid for captures is tax. At 2-3 players, captures during the turn may target at most two locations. At 4-5 players, all captures must target one location. [Rules p. 11]

You may capture from the Town Centre, including your newly placed worker. Your own captured workers return to your available supply. Captured opposing workers stay on your board until sent to Prison or released. You cannot capture from the Guildhall, Black Market, Prison, or another player's board. Capturing does not consume the Town Centre workers. [Rules p. 11]

### Guardhouse actions

1. Send all opposing workers held on your board to Prison. Gain 1 Silver per worker.
2. Release all your workers from Prison for free.
3. Release all your workers held on other players' boards. Pay 5 Silver, including 2 tax, or take a Debt and lose 1 Virtue. You need at least one captured worker to choose this action.
4. Pay 6 Silver, including 3 tax, to pay off one unpaid Debt. Turn it to its paid side and gain 1 Virtue. Resolve Debt-payment Apprentice bonuses.

Resolve each chosen action separately. You may repeat affordable Debt payments. [Rules p. 13]

## Buildings and the shared project

Place a worker in the Guildhall to construct one Building from your hand or advance one Cathedral level. Pay all required costs. [Rules pp. 13-15]

For a Building, satisfy every printed skill using hired Apprentices. Return the printed resources to the supply. Put the Building face up in your area. Resolve its immediate Virtue change and immediate effect. Save endgame effects until scoring. Each Building also has printed points. A description of an effect alone does not determine the card's costs, skills, or printed points. [Rules p. 14]

For the Cathedral, you must have at least 5 Virtue and a vacant space on the next level. Pay that level's resource cost, discard one Building from your hand under the deck, and move up exactly one level. Reveal one Reward card, resolve it, and remove it from play. If no Reward cards remain, gain 1 Virtue instead. [Rules p. 15]

| Level | Resource cost | Final points | Spaces |
| --- | --- | --- | --- |
| 1 | 1 Gold | 2 | 5 |
| 2 | Any four Wood or Stone | 4 | 4 |
| 3 | 1 Marble | 7 | 3 |
| 4 | Any eight Wood or Stone | 12 | 2 |
| 5 | 2 Gold and 2 Marble | 20 | 1 |

The top reward replaces lower-level points. It does not add them together. Reaching a full next level is illegal even if higher levels have vacancies. [Rules p. 15 and diagram]

## Black Market and resets

Choose a vacant Black Market space. Pay 1, 2, or 3 Silver for the left, center, or right space respectively, then lose 1 Virtue. Left and right grant the resources on their current card faces. Before the first reset, the right offer uses the board-printed two Marble, one Stone, and one Wood. Center either hires any face-up Apprentice or draws five Buildings, keeps one, and puts four under the Building deck. Market resource cards remain in place until reset. Virtue of 10 or more bars Black Market entry. [Rules pp. 12, 16]

A reset is triggered when all three Black Market spaces are occupied or when a worker fills the first Guildhall cell in either of the bottom two rows. Finish the triggering action before resolving the reset. [Rules p. 17]

1. Move all Black Market workers to Prison.
2. Flip the top Small Market card onto the Large Market pile. If the Small pile is empty when a refresh is needed, shuffle the Large pile to make a new Small pile.
3. Resolve applicable reset Apprentice abilities in the chosen order.
4. Each player with at least three workers in Prison loses 1 Virtue.
5. Each player tied for the most workers in Prison takes one unpaid Debt.

The source does not explicitly settle step 5 when every player has zero prisoners. Any engine interpretation must be disclosed and tested. It must not be described as a verified clarification. [Rules p. 17]

## Virtue, tax, and Debt

Track Virtue immediately on a scale from 0 to 14. At 10 or more, you cannot enter the Black Market. At 4 or less, you cannot advance the Cathedral. At 2-3, waive up to one tax from a cost. At 0-1, waive up to two. Tax exemptions affect the tax portion, not ordinary Silver costs. Paid tax enters the Tax Stand. Ordinary payments enter the supply. [Rules p. 16]

For every Virtue gained above 14, you may destroy one unpaid Debt. Destruction grants no payment rewards or Virtue. Return a destroyed Debt to its supply. For every Virtue lost below 0, take one unpaid Debt. A paid Debt remains with its owner and can matter for Building bonuses. [Rules pp. 13, 16]

## End and scoring

The last active Guildhall cell triggers the end. Finish the current turn. Starting with the next player, everyone gets one final turn, including the player who triggered the end. Guildhall actions remain available during these turns. Put their workers beside the filled track. [Rules p. 18]

First resolve endgame Building effects. Apprentice abilities and Virtue rules remain active during this process. Then total the following. [Rules pp. 18-19]

- Printed Building points and Building bonuses.
- Points for your current Cathedral level.
- Points or penalties for final Virtue.
- One point per Gold and one per Marble.
- One point per complete ten Silver.
- Minus two points per unpaid Debt, subject to Building modifiers.
- Minus one point per complete pair of your workers in Prison.

| Virtue | 0 | 1 | 2 | 3 | 4 | 5 | 6-9 | 10 | 11 | 12 | 13 | 14 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Points | -9 | -8 | -7 | -5 | -3 | -1 | 0 | 1 | 2 | 3 | 5 | 7 |

Highest points wins. Break ties by highest Virtue, then most Silver. Share victory if still tied. [Rules p. 19]
