import buildings from '../data/buildings.json' with { type: 'json' };
import monuments from '../data/monuments.json' with { type: 'json' };
import solo from '../data/solo.json' with { type: 'json' };

export const RESOURCES = Object.freeze(['wood', 'wheat', 'brick', 'glass', 'stone']);
export const LETTERS = Object.freeze({ W: 'wood', H: 'wheat', B: 'brick', G: 'glass', S: 'stone' });
export const SOURCE_LABELS = Object.freeze({ wood: 'Wood', wheat: 'Wheat', brick: 'Brick', glass: 'Glass', stone: 'Stone' });
export const SIZE = 4;

function parse(pattern) {
  const cells = [];
  pattern.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') cells.push({ r, c, res: LETTERS[ch] }); }));
  return cells;
}

const all = [
  ...buildings.map(b => ({ ...b, monument: false })),
  ...monuments.map(m => ({ ...m, type: 'monument', monument: true })),
];
for (const card of all) { card.cells = parse(card.pattern); Object.freeze(card); }

export const CARDS = Object.freeze(Object.fromEntries(all.map(c => [c.id, c])));
export const BUILDINGS = Object.freeze(all.filter(c => !c.monument));
export const MONUMENTS = Object.freeze(all.filter(c => c.monument));
export const SOLO = Object.freeze(solo);
export const BUILDING_TYPES = Object.freeze(['feeder', 'civic', 'chapel', 'tavern', 'shop', 'bank']);
// The recommended first-game charter, base p2 and p3: Cottage, Chapel, Farm, Tavern, Well, Theater and Factory.
export const BASE_CHARTER = Object.freeze(['cottage', 'farm', 'well', 'chapel', 'tavern', 'theater', 'factory']);
export const CONTENT_STATUS = Object.freeze({
  baseBuildings: '25 of 25 complete. 23 values from card faces, Chapel from base p2, Abbey recalled with no photo',
  baseMonuments: '14 of 15 known and complete. Fort Ironweed, Grove University and Silva Forum are recalled with no photo',
  fortuneBuildings: '12 of 12 complete from card faces',
  fortuneMonuments: '10 of 10 complete from card faces',
});
