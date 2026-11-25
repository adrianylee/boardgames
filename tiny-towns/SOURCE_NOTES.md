# Source notes

## Supplied files

- `TinyTowns_BaseGame_Rulebook_Optimized.pdf`, 8 pages. Setup (p2), monuments and card anatomy (p3), round overview and construction (p4), feeding, completion, game end, additional rules and the scoring example (p5), Town Hall and Solo (p6), building clarifications (p7), monument clarifications (p8).
- `tiny towns fortune rules.pdf`, 4 pages. Contents and setup (p1-p2), coins and the round overview (p2), special note, building clarifications and Fortune game end, Town Hall and Solo (p3), monument clarifications (p4).

SHA-256 values are in `data/sources.json`. Each page of the base rulebook is a single raster image with no text layer. The pattern squares on the building thumbnails (p7, p8, fortune p3, p4) were read from enlarged crops. Card faces with readable patterns (Cottage, Chapel, Farm, Tavern, Well, Theater, Factory, Architect's Guild on p2 and p3) were checked at full size. Every pattern carries its provenance in `data/buildings.json` and `data/monuments.json`.

## Card photos

The user photographed every card they own: 24 base buildings, 11 base monuments, 12 Fortune buildings and 10 Fortune monuments. A checked transcription of all 57 was compared with the data by script. `data/buildings.json` and `data/monuments.json` now carry the photographed patterns and text, marked `values: "card face"`.

- Six patterns were wrong and are corrected: Opaleye's Watch, Southern Semaphore, Jeweler, Museum, Tithe Barn and Root Cellar.
- Five cards were missing and are added: The Sky Baths and Obelisk of the Crescent (base monuments), The Treasury at Okaver and Shrine of the Windseed (Fortune monuments), and Mine (Fortune civic).
- Every Fortune building and monument now follows its card text and its rulebook clarification. The Mine has no clarification. The Cathedral clarification names it as a civic building worth 1 coin.
- Caterina's Grotto, Estival Festival, The Petal Promenade and Shrine of the Windseed show a coin graphic beside the pattern. Fortune p2 calls this the Coin Slot: one more chest space once the monument is built. The data marks them `coinSlot: true`, so the chest holds 5.

### Values not read from a card

- Fort Ironweed, Grove University and Silva Forum have no photo. Their text is the earlier recalled text, marked `recalled, no card photo`.
- The Abbey has no photo either (the orange photo shows Chapel, Cloister and Temple). Its 3 VP is recalled. Its 0 VP rule is base p7.
- A finger hides the Chapel's VP digit in the photo. The Chapel card on base p2 reads 1 VP per fed Cottage, which matches the p7 example, so it stays 1.
- The base contents list 15 monument cards. 14 are known: the 11 photographed plus Fort Ironweed, Grove University and Silva Forum. The 15th is unknown and is not in the game.

### Effects that run without a choice

Caterina's Grotto pays its coins as buildings arrive on the center squares, and the Jeweler's coins are paid at round end. Neither asks the player anything, so neither is a pending decision. The engine also takes the better line for the Teahouse, and feeds with Root Cellar and Tithe Barn in the way that feeds the most.

## Rule questions for the user

Each of these is the most literal reading of the card text and its clarification. Each is in play now.

1. Cathedral. The brief described the fallback as a Cottage. The card says the Cathedral becomes a civic-type building, and the clarification's examples (Mine, Statue, Shed) are civic. The engine builds the charter's civic building there.
2. Masons' Guild constructs its buildings free, on empty squares, without resources. Spending coins would be pointless if they still needed layouts. The spend is capped at the coins held, the empty squares and the 7 charter buildings, so no coin is wasted.
3. The Petal Promenade. While one of its coin squares is empty, a resource named by another player must go on one. The Warehouse, Cavern, Oddity Shop, Museum and Statue of the Bondmaker cannot take it instead. Coins and the Factory still change it, onto a coin square. A Shed or other building placed on a coin square returns that coin without gaining it.
4. The Petal Promenade and resources that are not the named one. The Southern Semaphore's second resource, a Warehouse swap and a resource taken from an Oddity Shop may go on any empty square. On a coin square they gain its coin.
5. Opaleye's Watch is triggered by any construction of a listed building by the player on the owner's left or right, free placements included (Grove University, Masons' Guild, The Treasury at Okaver, a Cathedral turning civic, a Guild replacement). With 2 players both neighbours are the same player. If the owner has no empty square, the building stays on the card.
6. Southern Semaphore is offered after every placement of a resource named by another player except a coin change, including Warehouse, Cavern, Oddity Shop, Museum and Statue of the Bondmaker placements.
7. Museum with a full chest. The return is still allowed and the coin is lost, as with any coin past the chest.
8. The Treasury at Okaver offers its Cottage each time the chest goes from under 4 to 4.
9. Statue, Shrine of the Windseed and Parsonage count Barrett Castle as 2 Cottages, as its card says. Statue of the Bondmaker lets only real Cottages hold a resource.
10. The Sky Baths counts the 7 charter types: Cottage, feeder, civic, chapel, tavern, shop and bank. A monument is never missing.
11. Eraflage Vineyard loses 2 VP per type in its row and column even when unfed, so it can score below 0.
12. The Prism Forge works once a round. It is offered right after the first construction. The second building goes on one of its own layout squares that does not hold the first building.
13. Schoolhouse compares the coins each player keeps after game-end feeding.
14. Hollow Hill counts only coins spent to place a different resource. Coins spent on Masons' Guild, a Cathedral, Estival Festival or a Jeweler do not count.
15. A Jeweler's round-end coins go to completed towns too (fortune p3), but not to players who left.

## Engine choices the card text does not settle

- Archive of the Second Age does not count itself as a type.
- Silva Forum does not count itself or join groups. Barrett Castle joins a Cottage group and counts as 2 buildings in it.
- Mandras Palace, Archive, Silva Forum, Theater, Statue, Teahouse and Shrine of the Windseed compare building IDs as types. In a real game the charter holds one building per type, so IDs and types match. Barrett Castle counts as the Cottage type.
- Shrine of the Elder Tree with no other building in town scores 0.
- The "most Cottages" tie-break counts real Cottages only, not Barrett Castle.
- Fort Ironweed: p8 lets the owner be Master Builder when they are the last player in the game. The engine extends that to "every remaining player owns Fort Ironweed", so someone can always name.
- Bank: if a player's Banks hold all 5 resources, every resource is blocked for them, so they are skipped as Master Builder and the hammer goes to the next active player that round (the user's rule). If every active player is in that position, the hammer still moves on and the block is lifted so the game can continue.
- Grove University's placement is mandatory and has no skip. Free buildings (Grove University, Masons' Guild, Opaleye's Watch, The Treasury at Okaver, a Cathedral turning civic) are not constructions for the round coin, because that coin comes from removing resources (fortune p2). They still pay their costs and get their benefits (fortune p3 special note).
- Monuments: every player is dealt 2 and keeps 1. The base pool of 14 covers 6 players, so the old 1-each fallback is gone. Fortune adds its 10.
- A random charter keeps to at most 4 Fortune buildings, which fortune p2 recommends. The host can still pick more in the charter editor.
- Needs-food buildings (Cottage, Barrett Castle, Eraflage Vineyard) are fed by value: Eraflage Vineyard first, then Barrett Castle, then Cottages.

## What the PDFs do not state

Tiny Towns is a card-driven game and the rulebooks show cards only as thumbnails. The scoring line on each card is unreadable at that size, so the PDFs state a card's value only through the clarification text. These gaps are recorded instead of invented. Each entry says what the engine does.

### Interpretations

- Each player acts in any order within a round. The rulebook calls placement and construction simultaneous. The engine accepts the actions in any interleaving and ends the round when every active player has taken `done`.
- Full board at the start of a round: the player skips placement and goes straight to construction. The Warehouse and Cavern could in principle still take the named resource.
- A player whose town is full and who cannot construct anything is completed automatically. A full town that can still construct stays open until the player chooses `finishTown`.
- The game ends when every town is complete, which can leave 1 player naming resources alone (p5).
- Resources are unlimited. Cubes and buildings are never tracked in a supply.
- Feeding assignment. Granaries and Orchards cover fixed Cottages. Each Greenhouse takes the largest still-unfed contiguous group. Farms feed the rest in reading order. The engine picks the assignment that feeds the most Cottages, which is what the player would choose because every fed Cottage counts the same. Barrett Castle is fed like one Cottage by every feeder.
- Fortune feeding (Root Cellar, Tithe Barn) is resolved at game end, spending coins greedily while unfed needs-food buildings remain. Tithe Barn feeds its orthogonal neighbours free. Fortune p3 says the player must spend coins to feed whenever possible, so there is no choice to model except which lines, which the greedy pick maximises. Coins left over score 1 VP each, or 2 with Estival Festival.
- Feast Hall: the PDF says only that a tie with the player on the right makes each hall worth 2, and the 2-player split. The engine scores 3 when the owner has strictly more halls than the player to their right, otherwise 2. "Right" is the previous seat in player order, because the hammer passes left. Solo has no right neighbour, so halls score 2.
- Tailor: 1 VP plus 1 VP for each other Tailor in the 4 center squares, per p7. A Tailor in the center does not count itself.
- Market: 1 VP for itself plus the larger of the other Markets in its row or in its column.
- Theater counts building IDs as types. Monuments are their own type, except Barrett Castle, which counts as a Cottage (p7).
- Shed: placed on any empty square when constructed, including the squares its cubes came from (p7). A Shed placed by Grove University also goes on any empty square (fortune p3 special note). Architect's Guild replaces in place.
- Town Hall deck: 15 Resource cards are split 3 per resource. The PDF says 15 cards and 5 resources, not the split.
- Town Hall: when the draw pile is empty the Mayor shuffles the discards into a draw pile and sets the top 5 aside face-down as a new discard pile (p6). The engine does exactly that.
- Town Hall and Solo: Factory, coins and Warehouse apply to cards drawn from the deck, per p6 notes. Nobody names a resource in these variants, so the Bank and Fort Ironweed have no effect there.
- Fort Ironweed: once built, its owner is skipped when the hammer passes, and a round never starts with them as Master Builder. Building it while Master Builder does not undo that round's naming.
- The Master Builder token starts with the player named `firstPlayer`, default the first seat. Setup step 9 says the most recent builder in real life.
- Cavern: the engine lets players off-load named resources only when they are not the Master Builder, because the rule is about resources named by other players. In Town Hall choice rounds nothing is named, so the Cavern is unavailable. The p4 text says "placing up to 2 resources named by other players off to the side", and the engine reads that literally.
- Fortune coin chest: 4 spaces, 5 once a Coin Slot monument is built.
- Completion order: a player whose town is complete is out of the game for naming but still scores. Rounds with a completed Master Builder pass the hammer to the next eligible seat.
- Solo skill levels are on p6 and are stored in `data/solo.json`.

## Not in the PDFs and not modelled

Rules for 5 and 6 players are the standard rules with more seats. The rulebook shows 6 player boards and says 1-6 players.
