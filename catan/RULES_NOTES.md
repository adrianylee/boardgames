# Rules notes

The rulebook PDFs were not on disk, so the engine follows the published rules from memory: CATAN (2020), Seafarers in the style of "Heading for New Shores", Cities & Knights, and the 5-6 Player Extension. This file lists each place where the engine picks an interpretation, simplifies, or leaves a rule out. The last section lists the gaps to check against a rulebook.

## All modes

- A table of 2 players may start. The printed game needs 3.
- Turn order is seat order (join order). The engine picks the first player at random and the setup snake starts there.
- Random boards shuffle terrain and number tokens freely and re-deal until no 6 or 8 touches another and none sits on gold. The printed spiral of lettered tokens is not used. Harbors are evenly spaced around the main island from a random starting point, and their types are shuffled.
- The fixed board for 3-4 players without Seafarers is the printed beginner layout, with harbor types in a fixed order. The fixed 5-6 player board uses the built-in map as drawn, with number tokens dealt in reading order. Those fixed boards can have a 6 next to an 8.
- The bank holds 19 of each resource, or 24 at a 5-6 player table. When a roll owes more of a card than the bank has, nobody gets that card, unless one player alone is owed it, who takes what is left.
- Victory point development cards are never played. The engine counts them for their owner and ends the game when the player on turn reaches the target. It checks at the start of the turn and after each of that player's actions.
- A player may play one development card per turn, before or after the roll, and not one bought that turn.
- Every player who must discard on a 7 discards at the same time. The robber must move to a different hex, and may go back to the desert.
- Every random steal (robber, Knight, pirate, Bishop) uses the Sea Salt & Paper steal fan: the victim's cards lie face down in a row, the victim may shuffle the row as often as they like, and the thief picks a slot. Only a player with at least one card can be chosen. With one such player the steal aims itself.
- Only the player on turn makes a domestic offer. Any other player may accept, decline, or counter. The offerer confirms one of them. Both sides must give at least one card, and one card type cannot be on both sides. An offer goes to the whole table, not to chosen players.
- Longest Road needs 5 pieces. A tie never takes the card from its holder. If the holder's route is cut and no single player has the longest route of 5 or more, nobody holds the card.
- Piece limits are 15 roads, 15 ships, 5 settlements, 4 cities.
- There are no bots.

## Seafarers

- The board is random every game, in the style of "Heading for New Shores", and the fixed-board option does not apply. The main island has the base terrain mix (19 hexes with 1 desert, or the 30-hex 5-6 island with 2). Small islands are grown at random in the open sea east of it: two of 3 hexes at 3-4 players, three of 4, 3 and 3 at 5-6. Sea always separates two islands. The two gold fields sit on two different small islands. The rest of the small-island terrain is fixed per size (mountains, hills, fields, pasture at 3-4; one mountains, two fields, two pasture, two hills and one forest at 5-6), with number tokens 3, 4, 5, 8, 9, 10 or 3, 4, 5, 5, 6, 8, 9, 9, 10, 11. No 6 or 8 touches another, and gold never has a 6 or 8. There is no fog.
- Harbors: one 2:1 harbor per resource plus 3:1 harbors, 4 at 3-4 players. At 5-6 players the engine uses 6 generic harbors (11 in all, as in the 5-6 base game), since the user's decision gave no number. All harbors are on the main island coast.
- The robber starts on a desert and the pirate on a random sea hex inside the sea frame.
- The target is 14 points, and 16 with Cities & Knights. The host may set another target.
- Starting settlements go on the main island only. A starting settlement on the coast may take a ship in place of its road.
- The first settlement each player builds on each island other than the main island earns that player 2 special victory points, whether or not a rival settled there first.
- A ship continues another of the player's ships or starts at the player's settlement or city. A road and a ship link only through the player's own settlement or city, for building and for the Longest Trade Route.
- A ship can move when one of its ends has none of the owner's pieces (building, road, ship, or knight). Such a ship can never be part of a closed route between two of the owner's buildings. One ship moves per turn, in the main phase, never one built that turn, and it must land where a new ship could be built.
- On a 7 (after discards) or a Knight the player moves the robber or the pirate. No ship can be built on, moved to, or moved from an edge of the pirate's hex, also in setup. The pirate steals one card, through the steal fan, from a player with a ship on an edge of its hex. It does not block production.
- The robber may go to any land hex on any island.
- A gold field gives a settlement 1 resource of the owner's choice and a city 2. With Cities & Knights the choice is still resources only.
- Road Building lays roads or ships. Harbors exist on the main island only.

## Cities & Knights

- The target is 13 points, also at 5-6 players, and 16 with Seafarers (the Seafarers target plus 2, the user's rule).
- The second starting placement is a city. It pays one resource per adjacent hex and no commodities.
- A roll resolves in this order: the barbarian ship (and an attack, if it lands), then production or the 7, then progress card draws for a city gate.
- On a city gate, a player draws when the red die is at most their level on that track plus 1. Players draw in turn order from the roller. An empty deck gives nothing.
- A hand holds 4 progress cards. A fifth card forces an immediate discard of the player's choice, also on that player's own turn. Played and discarded cards go to the bottom of their deck. Printer and Constitution are revealed when drawn and do not count toward the 4.
- Until the first barbarian attack the robber and the pirate stay put. A 7 still forces discards. The Bishop and chasing with a knight are not available.
- Barbarian strength is the number of cities on the board, metropolises included. Defence is the sum of active knight ranks. Defence equal to strength wins.
- On a win the single strongest defender, with at least 1 strength, gets a Defender of Catan point. Tied strongest defenders each draw one progress card from a deck of their choice.
- On a loss, only players with a city that has no metropolis can lose one. The players among them with the lowest active knight strength each lose one city of their choice. The city becomes a settlement and loses its wall. If the player has no settlement piece left, the city leaves the board.
- After any attack every knight is inactive.
- A knight is built on an empty intersection that touches the owner's road or ship. A knight cannot act on the turn it was activated, also when the Warlord activated it. Moving, displacing, and chasing spend the knight. A knight placed by the Deserter keeps the removed knight's status and may act that turn.
- A knight moves along its owner's roads and ships, through the owner's own pieces, and not through an opponent's settlement, city, or knight. It displaces a knight of lower rank. The displaced knight's owner moves it along their own network with its status unchanged, and it leaves the board if it has nowhere to go.
- A knight is promoted at most once per turn. A mighty knight needs the Fortress, also with the Smith. Each player has two knights of each rank.
- An opponent's knight cuts a route and blocks building a road past it. Nobody can build a settlement on an intersection that holds a knight.
- An improvement needs at least one city. Level 4 gives the metropolis to the first player to reach it. Level 5 takes it from a holder still at level 4. A level that wins a metropolis needs a city without one.
- The Trading House trades commodities 2:1. A 3:1 harbor also applies to commodities. The Aqueduct gives one resource of choice when a non-7 roll gave the player nothing, counting a gold pick as something.
- City walls cost 2 brick, add 2 to the hand limit each, and a player has three.
- The bank holds 12 of each commodity, or 18 at a 5-6 player table. The 18 is this project's choice.
- There are no development cards and no Largest Army.

Progress cards:

- Alchemist sets the yellow and red dice. The event die still rolls.
- Bishop steals one card, through the steal fan, from each player with a building and a card on the robber's new hex, in seat order after the player.
- Commercial Harbor lets the player offer each opponent one resource, once each. The opponent returns a commodity of their choice. An opponent with no commodity gives nothing and keeps nothing, and that opponent is used up for this card.
- Deserter: the target chooses the knight to remove. The player places a knight of the same rank, or of the highest lower rank they still have, on any intersection where they could build a knight. The player may decline.
- Diplomat removes a road or ship that has an end with nothing of its owner attached (no road, ship, building, or knight). Removing your own lets you place one piece of the same kind for free this turn.
- Intrigue displaces an opponent's knight on an intersection that touches the player's road or ship.
- Inventor swaps two number tokens other than 2, 6, 8, and 12.
- Irrigation and Mining pay 2 cards per fields or mountains hex that touches at least one of the player's buildings.
- Master Merchant, Saboteur, and Wedding compare the victory points everyone can see.
- Merchant goes on a resource hex next to the player's building, gives 2:1 for that resource, and is worth 1 point while the player controls it.
- Merchant Fleet gives 2:1 for one resource or commodity until the end of the turn.
- Resource Monopoly takes up to 2 cards from each opponent. Trade Monopoly takes 1.
- Saboteur hits every opponent with at least as many points as the player. Wedding and Master Merchant need strictly more.
- Spy shows the target's progress cards to the player, who takes one.

## 5-6 players

- The table needs 5 or 6 players. The board has 30 hexes (6 forest, 6 pasture, 6 fields, 5 hills, 5 mountains, 2 desert), 28 number tokens, and 11 harbors. The development deck has 34 cards.
- After each turn, the Special Building Phase gives every other player one building turn in seat order. A player with no cards is skipped. Each player ends with `pass`.
- In the Special Building Phase a player may build roads, ships, settlements, and cities and buy development cards. With Cities & Knights the player may also build walls and city improvements and build, activate, and promote knights (the user's default). Trading, playing cards, moving ships, and knight moves or chases are not allowed.
- Piece colours for seats 5 and 6 are purple and brown.
- Nobody wins during the Special Building Phase. A player who reaches the target there wins at the start of their own turn.

## Server

- The server holds the result of a roll until the dice animation ends (3 to 5 seconds plus 100 ms) and refuses game actions in that time.
- A game cannot be joined after it starts. An empty room is deleted after 30 minutes.

## Gaps to check against the rulebooks

- The Seafarers boards are generated, not the printed "Heading for New Shores" sheets. The small-island terrain and tokens and the 6 generic harbors at 5-6 players are this project's choice.
- The order of barbarians, production, and progress draws within one roll is from memory.
- On their own turn, a player who draws a fifth progress card must discard at once. The printed rule may let them play a card first.
- The Deserter's fallback to a lower rank and the Commercial Harbor's handling of an opponent with no commodity were not confirmed.
- Offers cannot be aimed at one player, and there is no "friendly robber" house rule.
