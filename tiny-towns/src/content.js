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
export const CONTENT_STATUS = Object.freeze({
  baseBuildings: '25 of 25 with patterns and complete',
  baseMonuments: '12 of 12 with patterns, 10 complete, 2 unimplemented pending the user',
  fortuneBuildings: '11 of 12 documented, 2 with scoring and effects, 9 unimplemented, Mine absent from the PDF',
  fortuneMonuments: '8 of 10 documented, none implemented',
});
