// Rules book content. `key` matches the game's exp switches (null = always in play).
// `fig` names a piece to draw beside the rule.
export const RULES = [
  {
    key: null, title: 'The Base Game', items: [
      { h: 'Your turn', t: 'You are handed one tile. Lay it beside the map so that each edge meets its like: wall to wall, road to road, grass to grass. A tile that fits nowhere is set aside and you are handed another.' },
      { h: 'Claim a feature', fig: 'meeple', t: 'After laying the tile you may stand one of your seven meeples on a road, city, monastery or field of that tile. A feature that already holds a follower anywhere along its length cannot be claimed.' },
      { h: 'Roads', t: 'A road is finished when each end reaches a crossing, a city gate, a monastery, or the road closes into a ring. It pays 1 point per tile.' },
      { h: 'Cities', t: 'A city is finished when its wall has no opening left. It pays 2 points per tile, and 2 more for each shield inside.' },
      { h: 'Monasteries', t: 'A monastery is finished when the eight spaces around it are all filled. It pays 9 points.' },
      { h: 'Who scores', t: 'The player with the most followers on a finished feature takes its points. Players level for the most all take them in full. The followers then go back to their owners.' },
      { h: 'Farmers', t: 'A meeple laid in a field is a farmer and stays until the end. Each field then pays 3 points per finished city on its border to whoever has the most farmers in it.' },
      { h: 'The end', t: 'The game ends when the tiles run out. Unfinished roads and cities pay 1 point per tile (cities 1 more per shield), unfinished monasteries pay 1 plus 1 per neighbouring tile, and then the fields are counted.' },
    ],
  },
  {
    key: 'river', title: 'The River', items: [
      { h: 'Water first', t: 'The map starts at the spring, and every river tile is laid before the first land tile is handed out.' },
      { h: 'Downstream', t: 'Each river tile must carry the water on. Two bends in a row may not turn the same way, so the river cannot double back. The lake ends it.' },
    ],
  },
  {
    key: 'hermit', title: 'The Hermit', items: [
      { h: 'Your hermit', fig: 'hermit', t: 'You own one hermit. In place of a meeple you may settle him at a monastery or in a garden. A garden pays exactly as a monastery does, and only a hermit may live in one.' },
      { h: 'Coming home', t: 'When you place no follower on your turn you may call the hermit home early. He pays 1 point plus 1 for each tile around him, and is free to go out again.' },
    ],
  },
  {
    key: 'taverns', seal: 1, title: 'Taverns & Spires', items: [
      { h: 'Taverns', t: 'A finished road with a tavern beside it pays 2 points per tile. Left unfinished at the end it pays the plain 1 per tile.' },
      { h: 'Spires', t: 'A finished city with a spire pays 3 points per tile and per shield. Left unfinished at the end it pays the plain 1 per tile and shield.' },
      { h: 'Large meeple', fig: 'large', t: 'Everyone has one crowned, gold-rimmed large meeple. When followers on a feature are counted it weighs as two.' },
    ],
  },
  {
    key: 'merchants', seal: 2, title: 'Merchants & Masons', items: [
      { h: 'Goods', t: 'Some city tiles show a crate of chicken, grain or cloth. Whoever lays the tile that finishes a city collects one token per crate in it, no matter who holds the city. At the end, the largest stock of each good pays 10 points, and level stocks all pay.' },
      { h: 'Mason', fig: 'mason', t: 'When you claim a road or city you may send your mason along with the meeple. The next time a tile of yours lengthens that road or city you take a second turn at once, and the mason comes back to you. A second turn never earns a third.' },
      { h: 'Pig', fig: 'pig', t: 'When you place a farmer you may give him your pig. Each time a city with a shield is finished, every pig on the map pays 3 points per finished city bordering its field, and then goes home.' },
      { h: 'Bridges', t: 'Where one road crosses another on a bridge they remain two roads, and the fields are split four ways.' },
    ],
  },
  {
    key: 'wyrm', seal: 3, title: 'Wyrm & Sprite', items: [
      { h: 'The hoard', t: 'A tile showing a cave of gold brings the wyrm to it. The wyrm then faces a neighbouring tile, and must look toward a follower in a straight line if it can see one; the player whose turn it is picks among the ways open. Nobody may stand on a hoard.' },
      { h: 'The wyrm wakes', t: 'A tile marked with the gold wyrm crest, drawn while the wyrm is on the map, sends it flying before the tile is laid. It flies straight ahead to the last tile in its line, eating every figure on the tiles it crosses, then turns and flies once more.' },
      { h: 'The sprite', t: 'If your tile finished a road or city that paid you nothing, you may seat the sprite beside one of your followers. That follower earns 3 extra points when its feature is scored, and 3 if the sprite is still with it at the end.' },
      { h: 'Under her wing', t: 'A wyrm that flies onto the sprite\'s tile stops there and is driven off the map. The follower she guards is spared; any other figure on that tile is eaten. Her owner chooses a hoard for the wyrm at the start of their next turn.' },
      { h: 'Portals', t: 'After laying a tile with a ring of glowing stones, your follower may go to any unclaimed, unfinished feature anywhere on the map.' },
      { h: 'A thinner stack', t: 'Five land tiles are taken out unseen before the game, so the last tiles are never certain.' },
    ],
  },
];
