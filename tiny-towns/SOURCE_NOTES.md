# Source notes

## Supplied files

- `TinyTowns_BaseGame_Rulebook_Optimized.pdf`, 8 pages. Setup (p2), monuments and card anatomy (p3), round overview and construction (p4), feeding, completion, game end, additional rules and the scoring example (p5), Town Hall and Solo (p6), building clarifications (p7), monument clarifications (p8).
- `tiny towns fortune rules.pdf`, 4 pages. Contents and setup (p1-p2), coins and the round overview (p2), special note, building clarifications and Fortune game end, Town Hall and Solo (p3), monument clarifications (p4).

SHA-256 values are in `data/sources.json`. Each page of the base rulebook is a single raster image with no text layer. The pattern squares on the building thumbnails (p7, p8, fortune p3, p4) were read from enlarged crops. Card faces with readable patterns (Cottage, Chapel, Farm, Tavern, Well, Theater, Factory, Architect's Guild on p2 and p3) were checked at full size. Every pattern carries its provenance in `data/buildings.json` and `data/monuments.json`.

## Pending user confirmation

Every value below is in play in a live game but is not printed legibly in the PDFs. Each one needs the user to check it against a physical card. The data marks them `recalled, unverified` (older entries) or `recalled, pending user confirmation` (monuments and the Bank).

### Card values

- Abbey scores 3 VP when isolated.
- Temple scores 4 VP when adjacent to at least 2 Cottages.
- Inn scores 3 VP when no other Inn shares its row or column.
- Fountain scores 1 VP per adjacent civic-type building, capped at 2. Only the cap is on p7.
- Millstone scores 1 VP per adjacent feeder-type building or Bakery, capped at 2. Only the cap is on p7.
- Shed scores 1 VP.
- Orchard feeds the Cottages in its row and column. P7 says only that it feeds at most 6.
- Almshouse count table is 1:-1, 2:5, 3:-3, 4:15, 5:-5, 6 or more:26. Only the 26 is on p7.
- Trading Post and Factory score 0 VP. No score line is shown for either.
- Root Cellar costs 1 coin per row or column. Tithe Barn costs 1 coin per 2 Cottages, rounded up. Fortune p3 gives only the examples of 1 Cottage for 1 coin and 3 Cottages for 2 coins.
- Bank scores 4 VP. When constructed it holds 1 of the 5 resources, and while its owner is Master Builder they may not name that resource. P7 confirms the cap of 5 Banks "since there would be no resource for them to hold", so the engine also requires each of a player's Banks to hold a different resource.
- Cathedral of Caterina scores 2 VP, and empty squares on its owner's board score 0 instead of -1.
- Archive of the Second Age scores 1 VP per unique building type in its owner's town.
- Barrett Castle scores 5 VP if fed and needs 1 feeding. P7 and p8 confirm it counts as 2 Cottages, and not as a monument, for all building scoring.
- Fort Ironweed scores 7 VP. P8 confirms the Master Builder rule.
- Grove University scores 3 VP and places 1 free charter building when constructed.
- Mandras Palace scores 2 VP per unique adjacent building type. P8 confirms orthogonal adjacency.
- Shrine of the Elder Tree scores the number of buildings already in town when constructed: 1 to 5 score the same, 6 or more score 8. P8 confirms only the 8 cap from the 7th building.
- Silva Forum scores 1 VP plus 1 VP per building in the largest contiguous group of one building type.
- The Starloom scores 6, 3 or 2 VP for completing 1st, 2nd or 3rd. P8 confirms that towns completed in the same round tie for the full points.

### Engine choices the card text does not settle

- Archive of the Second Age does not count itself as a type.
- Silva Forum does not count itself or join groups. Barrett Castle joins a Cottage group and counts as 2 buildings in it.
- Mandras Palace, Archive and Silva Forum compare building IDs as types, the same as Theater. In a real game the charter holds one building per type, so IDs and types match. Barrett Castle counts as the Cottage type.
- Shrine of the Elder Tree with no other building in town scores 0.
- The "most Cottages" tie-break counts real Cottages only, not Barrett Castle.
- Fort Ironweed: p8 lets the owner be Master Builder when they are the last player in the game. The engine extends that to "every remaining player owns Fort Ironweed", so someone can always name.
- Bank: if a player's Banks hold all 5 resources, the engine lifts the naming restriction for that player. Otherwise they could not name anything.
- Grove University's placement is mandatory and has no skip. The free building is not a construction for Fortune coins, because coins come from removing resources (fortune p2). It still gets its benefits, per the fortune p3 special note, so a Factory or Bank chooses its resource.
- Monument dealing with too few implemented monuments: every player gets the same number. With 10 implemented base monuments, 1 to 5 players get 2 and choose 1, and 6 players get 1 each, kept at once. `state.monumentDeal` records `{ perPlayer, pool }`. Fortune monuments are unimplemented, so Fortune does not grow the pool.

### Cards waiting on the user

- Opaleye's Watch and Statue of the Bondmaker. Their card text is unclear, so they stay `unimplemented` and are never dealt.

## What the PDFs do not state

Tiny Towns is a card-driven game and the rulebooks show cards only as thumbnails. The scoring line on each card is unreadable at that size, so the PDFs state a card's value only through the clarification text. These gaps are recorded instead of invented. Each entry says what the engine does.

### Cards and effects left unimplemented

- Mine, a Fortune building, appears in no clarification and no thumbnail. The Fortune contents list 12 building cards and 10 monuments. Only 11 buildings and 8 monuments are documented.
- Fortune buildings Statue, Cathedral, Parsonage, Gamblers' Den, Schoolhouse, Jeweler, Teahouse, Museum and Oddity Shop have thumbnails and clarification text, but the VP values and costs are unreadable or truncated. They carry `status: unimplemented` and their patterns are stored. Museum and Oddity Shop patterns are low confidence.
- All 8 documented Fortune monuments are unimplemented: Caterina's Grotto, Eraflage Vineyard, Estival Festival, Hollow Hill, Masons' Guild, The Petal Promenade, The Prism Forge and Southern Semaphore. The base contents list 15 monument cards but only 12 are documented, so 3 are absent from the PDF. Fortune lists 10 and 8 are documented.
- Unimplemented cards are excluded from setup. `allowUnimplemented: true` lets them be dealt or drawn. They can then be constructed, score 0 VP, and have no effect. This exists for tests and for UI previews. It is not a rules-complete mode.
- A Fortune game keeps the base charter: the Cottage plus one building of each of the 6 types. Root Cellar and Tithe Barn join the feeder pile, so a Fortune charter can draw one of them. Every other Fortune building is unimplemented and never drawn.

### Interpretations

- Each player acts in any order within a round. The rulebook calls placement and construction simultaneous. The engine accepts the actions in any interleaving and ends the round when every active player has taken `done`.
- Full board at the start of a round: the player skips placement and goes straight to construction. The Warehouse and Cavern could in principle still take the named resource.
- A player whose town is full and who cannot construct anything is completed automatically. A full town that can still construct stays open until the player chooses `finishTown`.
- The game ends when every town is complete, which can leave 1 player naming resources alone (p5).
- Resources are unlimited. Cubes and buildings are never tracked in a supply.
- Feeding assignment. Granaries and Orchards cover fixed Cottages. Each Greenhouse takes the largest still-unfed contiguous group. Farms feed the rest in reading order. The engine picks the assignment that feeds the most Cottages, which is what the player would choose because every fed Cottage counts the same. Barrett Castle is fed like one Cottage by every feeder.
- Fortune feeding (Root Cellar, Tithe Barn) is resolved automatically at game end, spending coins greedily while unfed Cottages remain. Fortune p3 says the player must spend coins to feed whenever possible, so there is no choice to model except which lines, which the greedy pick maximises. Coins left over score 1 VP each.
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
- Fortune coin chest: 4 spaces. Monuments that add spaces are unimplemented.
- Completion order: a player whose town is complete is out of the game for naming but still scores. Rounds with a completed Master Builder pass the hammer to the next eligible seat.
- Solo skill levels are on p6 and are stored in `data/solo.json`.

## Not in the PDFs and not modelled

Rules for 5 and 6 players are the standard rules with more seats. The rulebook shows 6 player boards and says 1-6 players.
