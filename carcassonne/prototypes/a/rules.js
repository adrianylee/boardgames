// Rules book content. `key` matches the game's exp switches (null = always in play).
// `fig` names a piece to draw beside the rule.
export const RULES = [
  {
    key: null, title: 'The Base Game', items: [
      { h: 'Your turn', t: 'Draw a tile and lay it so every edge matches its neighbours: city to city, road to road, field to field. If it fits nowhere, it goes back in the box and you draw again.' },
      { h: 'Place a follower', fig: 'meeple', t: 'You may then stand one meeple on a feature of the tile you just laid, but only if no one already has a figure anywhere on that connected feature.' },
      { h: 'Roads', t: 'Complete when both ends stop at a village, city, monastery or loop. 1 point per tile.' },
      { h: 'Cities', t: 'Complete when walls close it with no gaps. 2 points per tile and 2 per shield.' },
      { h: 'Monasteries', t: 'Complete when all 8 surrounding spaces are filled. 9 points.' },
      { h: 'Majority', t: 'Whoever has the most strength on a completed feature scores it; tied players all score. Scored figures go back to their owners.' },
      { h: 'Farmers', t: 'Meeples laid in a field stay to the end. Each field scores 3 points per completed city it touches, for the player with the most farmers there.' },
      { h: 'Game end', t: 'When the last tile is laid, unfinished roads and cities score 1 per tile (and per shield), monasteries 1 plus 1 per neighbour, then fields.' },
    ],
  },
  {
    key: 'river', title: 'The River', items: [
      { h: 'Source first', t: 'The game starts from the river source, and river tiles are drawn before any land tiles.' },
      { h: 'Keep it flowing', t: 'Each river tile must continue the river. Two bends in a row may not turn the same way, so the river never curls back on itself. The lake closes it.' },
    ],
  },
  {
    key: 'abbot', title: 'The Abbot', items: [
      { h: 'Your abbot', fig: 'abbot', t: 'Instead of a meeple you may place your abbot on a monastery or a garden. Gardens score just like monasteries.' },
      { h: 'Call him home', t: 'On a turn you place no follower, you may take your abbot back and score 1 point plus 1 per tile around him.' },
    ],
  },
  {
    key: 'inns', seal: 1, title: 'Inns & Cathedrals', items: [
      { h: 'Inns', t: 'A completed road with an inn by a pond scores 2 points per tile. Left unfinished at the end, it scores the usual 1 per tile.' },
      { h: 'Cathedrals', t: 'A completed city with a cathedral scores 3 points per tile and per shield. Unfinished at the end, 1 per tile and shield as usual.' },
      { h: 'Large meeple', fig: 'large', t: 'Each player has one large meeple with a gold rim and crown. It counts as two followers when working out who has the majority.' },
      { h: 'Sixth player', t: 'Pink joins the colours, so up to six can play.' },
    ],
  },
  {
    key: 'traders', seal: 2, title: 'Traders & Builders', items: [
      { h: 'Goods', t: 'Whoever lays the tile that completes a city takes one token for each goods symbol in it (chicken, grain, cloth), whoever owns the city. At the end, the most of each kind scores 10; ties all score.' },
      { h: 'Builder', fig: 'builder', t: 'Place your builder with a meeple on a road or city. When a later tile of yours extends that road or city, you take an extra turn right away. The extra turn never chains.' },
      { h: 'Pig', fig: 'pig', t: 'Place your pig with a farmer. Whenever a city with a shield is completed, every pig scores 3 points per completed city touching its field, then goes home.' },
      { h: 'Bridges', t: 'Two roads crossing on a bridge stay separate roads, and the bridge splits the fields.' },
    ],
  },
  {
    key: 'dragon', seal: 3, title: 'Dragon & Fairy', items: [
      { h: 'Dragon hoard', t: 'Laying a tile with a cave of gold moves the dragon there. It faces a neighbouring tile, toward a figure in a straight line if there is one. No one may stand a figure on a hoard.' },
      { h: 'Dragon symbol', t: 'When you draw a tile with the gold dragon crest and the dragon is on the map, it first flies straight ahead to the last tile in that direction, eating every figure on the tiles it enters, then turns and flies once more.' },
      { h: 'Fairy', t: 'If you completed a road or city this turn and it scored you nothing, you may put the fairy beside one of your followers. That follower earns 3 points when its feature scores, and 3 at the end of the game.' },
      { h: 'Fairy protection', t: 'If the dragon flies onto the fairy, it stops and leaves the map, and that tile\'s other figures are eaten. The fairy\'s owner sets the dragon back on any hoard at the start of their next turn.' },
      { h: 'Magic portal', t: 'After laying a tile with a glowing stone ring, you may place your follower on any open, unfinished feature anywhere on the map instead.' },
      { h: 'Five fewer tiles', t: 'Five random land tiles are removed at the start, so you never know exactly what is left.' },
    ],
  },
];
