# Core rules

Source labels: base = `TinyTowns_BaseGame_Rulebook_Optimized.pdf`, fortune = `tiny towns fortune rules.pdf`. Page numbers are PDF pages.

## Goal (base p1)

Each player builds a town on a 4x4 grid by placing resource cubes in the shapes printed on building cards. Each building scores in its own way. When no player can place more or build, the game ends. Each square without a building is worth -1 VP. The most VP wins.

## Setup (base p2)

1. Each player gets a 4x4 board.
2. The Cottage is always in play. Draw 1 building card from each of the 6 type piles, for 7 buildings in all.
3. Optional monuments: deal 2 monuments face-down to each player, who keeps 1 secretly.
4. The Master Builder hammer goes to the first player.
5. Fortune adds coins, a 4-space chest for each player, and extra building and monument cards shuffled into the type piles. Play with at most 4 Fortune buildings (fortune p2).

Five resources: wood, wheat, brick, glass, stone.

## Round (base p4, fortune p2)

1. The Master Builder names a resource.
2. Every player must place a cube of that resource on an empty square, and may not move it later. With Fortune, a player other than the Master Builder may spend 1 coin to place a different resource.
3. Each player may construct any buildings whose pattern their cubes form. A pattern may be rotated or mirrored. Remove the cubes, take the building, and put it on one of the squares the cubes occupied. A cube can serve only 1 building. Buildings never move. Any player may build any ordinary building in the supply. A monument can be built only by its holder, once.
4. Players act at the same time. The engine accepts any order. A player cannot construct right after a resource is named, before placing it.
5. When everyone is done, the hammer passes left. With Fortune, a player who constructed 2 or more buildings this round by removing resources gains 1 coin, up to a chest of 4 (fortune p2).

Cavern rule (optional, base p4): up to 2 resources named by other players may be put off to the side. They score nothing and cost nothing.

## Completing a town (base p5)

When your town is full and you cannot or choose not to construct, it is complete. You stop naming resources. A single remaining player keeps naming until their town is complete. When all towns are complete the game ends at once. Remaining cubes are removed (Warehouse contents stay). Each square without a building is -1 VP.

## Cottages and feeding (base p5, p7)

A Cottage scores 3 VP only when fed by a feeder-type building. Unfed Cottages stay on the board and score 0 on their own. Feeding:

| Building | Feeds |
| --- | --- |
| Farm | 4 Cottages anywhere |
| Granary | Cottages in the 8 surrounding squares |
| Greenhouse | One contiguous group of Cottages anywhere |
| Orchard | Cottages in its row and column, at most 6 |

Adjacent means up, down, left or right, never diagonal.

## Scoring (base p7, p8, fortune p3)

Per-building scoring is in `data/buildings.json` and `data/monuments.json`, with page citations. `SOURCE_NOTES.md` lists the values the PDFs do not print.

## Tie-breaks (base p5)

1. Fewest turns as Master Builder.
2. Fewest empty squares.
3. Most Cottages.
4. Shared victory.

## Fortune (fortune p2, p3)

- Gaining: 1 coin for constructing 2 or more buildings in a round by removing resources. Constructing more than 2 gains no more.
- Storing: up to 4 in the chest.
- Using: spend 1 coin to place a different resource than the one named. Any number of players may do so each round, except the Master Builder.
- Each coin left at game end is worth 1 VP.
- Buildings placed by a monument still cost coins and give their benefits (special note).
- Fortune buildings that feed Cottages (Root Cellar, Tithe Barn) spend coins at game end. Players cannot hold coins if they could still feed with them.

## Town Hall (base p6)

A Mayor draws from a deck of 15 Resource cards (after setting aside the top 5 face-down). In rounds 1 and 2 of each cycle the Mayor reveals a card and everyone places that resource. In round 3 each player picks any resource. The deck is rebuilt from the discards when it is empty. Fortune p3 says not to use Oddity Shop in Town Hall, and a player may spend 1 coin to place a different resource than the one drawn.

## Solo (base p6)

No Master Builder. Remove Inn, Bank, Fort Ironweed and Opaleye's Watch. Shuffle the 15 Resource cards and reveal 3. Choose one of them to place, put its card on the bottom of the pile, and reveal a replacement. The game ends when the town is complete. Skill chart:

| VP | Level |
| --- | --- |
| 38 or more | Master Architect |
| 32-37 | Town Planner |
| 25-31 | Engineer |
| 18-24 | Carpenter |
| 10-17 | Builder's Apprentice |
| 9 or less | Aspiring Architect |

With Fortune, Solo does not use Oddity Shop, Schoolhouse or Southern Semaphore, and a player may spend 1 coin to place a different resource than the chosen card shows. Jeweler can be constructed only when the player can spend 1 coin (fortune p3). All four of these cards are unimplemented, so the engine never deals them.
