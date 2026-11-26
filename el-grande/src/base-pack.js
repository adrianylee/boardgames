import { validatePack } from './content.js';

// Second and third scoreboard values for Aragon, Cataluna, both Castillas and Valencia are read from a
// low-resolution board image; SOURCE_NOTES.md lists which values are certain.
const REGIONS = [
  { id: 'galicia', name: 'Galicia', scores: [4, 2, 0], neighbors: ['pais-vasco', 'castilla-vieja'] },
  { id: 'pais-vasco', name: 'Pais Vasco', boardLabel: 'Navarra', scores: [5, 3, 1], neighbors: ['galicia', 'aragon', 'castilla-vieja'] },
  { id: 'aragon', name: 'Aragon', scores: [5, 4, 1], neighbors: ['pais-vasco', 'cataluna', 'castilla-vieja', 'castilla-nueva', 'valencia'] },
  { id: 'cataluna', name: 'Cataluna', scores: [4, 2, 1], neighbors: ['aragon', 'valencia'] },
  { id: 'castilla-vieja', name: 'Castilla la Vieja', boardLabel: 'Castilla', scores: [6, 4, 2], neighbors: ['galicia', 'pais-vasco', 'aragon', 'castilla-nueva'] },
  { id: 'castilla-nueva', name: 'Castilla la Nueva', boardLabel: 'Toledo', scores: [7, 4, 2], neighbors: ['castilla-vieja', 'aragon', 'valencia', 'sevilla', 'granada'] },
  { id: 'valencia', name: 'Valencia', scores: [5, 3, 1], neighbors: ['aragon', 'cataluna', 'castilla-nueva', 'granada'] },
  { id: 'sevilla', name: 'Sevilla', scores: [4, 3, 1], neighbors: ['castilla-nueva', 'granada'] },
  { id: 'granada', name: 'Granada', scores: [6, 3, 1], neighbors: ['castilla-nueva', 'valencia', 'sevilla'] },
];

const RECRUITMENT = { 1: 5, 2: 5, 3: 4, 4: 4, 5: 3, 6: 3, 7: 2, 8: 2, 9: 2, 10: 1, 11: 1, 12: 0, 13: 0 };

const ownFromOneRegion = { kind: 'move', owner: 'own', source: 'one' };
const placeTwoAnywhere = { kind: 'place-own', max: 2 };

const copies = (ids, card) => ids.map(id => ({ id, ...card }));

const STACKS = [
  [
    { id: 'intrigue-move-3', name: 'Intrigue', text: 'Move 3 Caballeros of any owner.', effect: { kind: 'move', owner: 'any', max: 3 } },
    { id: 'intrigue-move-4', name: 'Intrigue', text: 'Move 4 Caballeros of any owner.', effect: { kind: 'move', owner: 'any', max: 4 } },
    { id: 'intrigue-own-4', name: 'Intrigue', text: 'Move 4 of your own Caballeros.', effect: { kind: 'move', owner: 'own', max: 4 } },
    { id: 'intrigue-foreign-3', name: 'Intrigue', text: 'Move 3 opposing Caballeros.', effect: { kind: 'move', owner: 'opposing', max: 3 } },
    ...copies(['intrigue-2-2-a', 'intrigue-2-2-b'], { name: 'Intrigue', text: 'Move up to 2 of your own and up to 2 opposing Caballeros.', effect: { kind: 'move', owner: 'any', max: 4, maxOwn: 2, maxOpposing: 2 } }),
    ...copies(['intrigue-one-region-a', 'intrigue-one-region-b'], { name: 'Intrigue', text: 'Choose a region and move up to 5 Caballeros of any owner out of it.', effect: { kind: 'move', owner: 'any', max: 5, source: 'one' } }),
    { id: 'intrigue-own-region', name: 'Intrigue', text: 'Move your own Caballeros away from one region, as many as you like.', effect: ownFromOneRegion },
    { id: 'intrigue-reinforce', name: 'Intrigue', text: 'Place up to 2 additional Caballeros from your Court into regions of your choice.', effect: placeTwoAnywhere },
    { id: 'intrigue-either', name: 'Intrigue', text: 'Either move your Caballeros away from one region, or place up to 2 Caballeros from your Court into regions of your choice.', effect: { kind: 'either', options: [ownFromOneRegion, placeTwoAnywhere] } },
  ].map(c => ({ placements: 1, ...c })),
  [
    ...copies(['veto-a', 'veto-b'], { name: 'Veto', text: 'Keep this card face up. Once, this round or next, prevent another player\'s announced special action entirely or partly.', effect: { kind: 'veto' } }),
    { id: 'decay-all', name: 'Decay of Authority', text: 'Each opponent returns all Caballeros in their Court to the Province.', effect: { kind: 'decay', count: 'all' } },
    { id: 'decay-3', name: 'Decay of Authority', text: 'Each opponent returns 3 Caballeros from their Court to the Province.', effect: { kind: 'decay', count: 3 } },
    { id: 'return-one-each', name: 'Return One Each', text: 'Return 1 Caballero of each opponent from a region of your choice to the Province.', effect: { kind: 'return-each' } },
    { id: 'angry-king', name: 'Angry King!', text: 'Clockwise, each opponent returns 3 of their Caballeros from their Court and/or regions to the Province.', effect: { kind: 'withdrawal', max: 3 } },
    { id: 'secret-withdrawal-all', name: 'Civil War', text: 'Each opponent secretly picks a region where they have a Caballero and returns all their Caballeros there to the Province.', effect: { kind: 'secret-withdrawal', min: 1, count: 'all' } },
    { id: 'secret-withdrawal-2', name: 'Secret Withdrawal', text: 'Each opponent secretly picks a region where they have at least 2 Caballeros and returns 2 of them to the Province.', effect: { kind: 'secret-withdrawal', min: 2, count: 2 } },
    ...copies(['special-scoring-a', 'special-scoring-b', 'special-scoring-c'], { name: 'Special Scoring', text: 'Score a region of your choice (the King\'s region allowed, not the Castillo).', effect: { kind: 'score-region' } }),
  ].map(c => ({ placements: 2, ...c })),
  [
    ...copies(['score-4-a', 'score-4-b'], { name: 'Outposts', text: 'Score all 4-point regions.', effect: { kind: 'score-tier', values: [4] } }),
    ...copies(['score-5-a', 'score-5-b'], { name: 'Fiesta', text: 'Score all 5-point regions.', effect: { kind: 'score-tier', values: [5] } }),
    { id: 'score-6-7', name: 'Special Scoring', text: 'Score all 6- and 7-point regions.', effect: { kind: 'score-tier', values: [6, 7] } },
    ...copies(['score-castillo-a', 'score-castillo-b'], { name: 'Revelation', text: 'Score the Castillo. Its Caballeros go back inside, hidden.', effect: { kind: 'score-castillo' } }),
    { id: 'score-first-only', name: 'Special Scoring', text: 'Score every region for first place only. A tie for first scores nobody.', effect: { kind: 'score-first-only' } },
    { id: 'score-most', name: 'Special Scoring', text: 'Score every region tied for the most Caballeros.', effect: { kind: 'score-extreme', which: 'most' } },
    { id: 'score-least', name: 'Special Scoring', text: 'Score every occupied region tied for the fewest Caballeros.', effect: { kind: 'score-extreme', which: 'least' } },
    { id: 'score-chosen', name: 'Fair', text: 'Score a region of your choice.', effect: { kind: 'score-region' } },
  ].map(c => ({ placements: 3, ...c })),
  [
    ...copies(['mobile-scoreboard-a', 'mobile-scoreboard-b', 'mobile-scoreboard-c'], { name: 'Mobile Scoreboard', text: 'Place a mobile scoreboard on a region or the Castillo, or move one already placed.', effect: { kind: 'scoring-tile' } }),
    ...copies(['power-of-the-cards-a', 'power-of-the-cards-b'], { name: 'Power of the Cards', text: 'Return one of your used Power cards to your hand.', effect: { kind: 'recover-power' } }),
    { id: 'the-court', name: 'The Court', text: 'Take 2 Caballeros from the Province into your Court.', effect: { kind: 'court-gain', count: 2 } },
    ...copies(['grande-a', 'grande-b'], { name: 'Grande', text: 'Move your Grande to another region.', effect: { kind: 'move-grande' } }),
    { id: 'secret-scoring', name: 'Special Scoring', text: 'Everyone secretly picks a region. Each region picked exactly once is scored.', effect: { kind: 'secret-scoring' } },
    { id: 'eviction', name: 'Eviction', text: 'Choose a region. Each opponent secretly picks a destination and moves all their Caballeros there. The King\'s region sends them to Court instead.', effect: { kind: 'eviction' } },
    { id: 'royal-advisor', name: 'Royal Advisor', text: 'Move the King to an adjacent region.', effect: { kind: 'king', adjacent: true } },
  ].map(c => ({ placements: 4, ...c })),
  [{ id: 'kings-card', name: "King's Card", text: 'Move the King to any region.', placements: 5, reusable: true, effect: { kind: 'king' } }],
];

export function createBasePack() {
  return validatePack(structuredClone({
    mode: 'base',
    provenance: 'Action deck: the user-supplied 45-card list in data/deck-spec.md. Board, setup, scoring and rules: Hans im Gluck 2023 English rulebook (ElGrande_2023_rule_EN_20-07-23).',
    regions: REGIONS,
    castilloScores: [5, 3, 1],
    scoringTiles: [[8, 4, 0], [4, 0, 0]],
    recruitment: RECRUITMENT,
    stacks: STACKS,
  }));
}
