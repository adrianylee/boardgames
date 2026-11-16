import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS } from '../src/game/catalog.ts';
import { FOOTPRINT, layoutCity, MAX_ISLAND, paradeSpot } from '../src/client/city3d/layout.ts';

const cards = Object.values(CARDS);
const city = (id, establishments, landmarks = []) => ({
  id, name: id, coins: 0,
  establishments: Object.entries(establishments).map(([card, count]) => ({ id: card, count })),
  landmarks: landmarks.map(card => ({ id: card, count: 1 })),
});
const fullCity = id => city(id,
  Object.fromEntries(cards.filter(card => card.row !== 'landmarks').map(card => [card.id, card.copies])),
  ['airport', 'temple', 'launch-pad']);
const key = lot => `${lot.cardId}#${lot.copy}`;
const footprint = lot => lot.landmark ? FOOTPRINT.landmark : FOOTPRINT.establishment;
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function assertNoOverlap({ lots, island }) {
  for (const [index, a] of lots.entries()) {
    assert.ok(Math.hypot(a.x, a.z) + footprint(a) <= island.r, `${key(a)} stays on the island`);
    for (const b of lots.slice(index + 1)) {
      assert.ok(apart(a, b) >= footprint(a) + footprint(b) - 1e-9, `${key(a)} overlaps ${key(b)}`);
    }
  }
}

test('city layout: one lot per owned copy, with the first landmark as the centrepiece', () => {
  const { lots } = layoutCity(city('a', { 'wheat-field': 3, bakery: 1 }, ['museum']), 0, 2);
  assert.deepEqual(lots.map(key).sort(), ['bakery#0', 'museum#0', 'wheat-field#0', 'wheat-field#1', 'wheat-field#2']);
  const museum = lots.find(lot => lot.landmark);
  assert.deepEqual([museum.cardId, museum.x, museum.z], ['museum', 0, 0]);
});

test('city layout: copies of one building stand side by side', () => {
  const { lots } = layoutCity(city('a', { 'wheat-field': 4, cafe: 1, mine: 2 }), 0, 2);
  const fields = lots.filter(lot => lot.cardId === 'wheat-field');
  for (const field of fields) {
    assert.ok(fields.some(other => other !== field && apart(field, other) < 1.6), `${key(field)} has a neighbouring copy`);
  }
});

test('city layout: no two buildings overlap, even when a city owns every copy in the box', () => {
  const layout = layoutCity(fullCity('a'), 0, 2);
  assert.equal(layout.lots.length, 86 + 3);
  assertNoOverlap(layout);
  assert.ok(layout.island.r <= MAX_ISLAND);
});

test('city layout: buying a copy or a new building never moves an existing lot', () => {
  const before = layoutCity(city('a', { 'wheat-field': 2, cafe: 1 }, ['park']), 1, 3);
  const after = layoutCity(city('a', { 'sushi-bar': 1, 'wheat-field': 3, cafe: 1, mine: 2 }, ['park', 'forge']), 1, 3, before);
  const placed = new Map(after.lots.map(lot => [key(lot), lot]));
  for (const lot of before.lots) assert.deepEqual(placed.get(key(lot)), lot);
  assert.equal(after.lots.length, 9);
  assertNoOverlap(after);
  assert.deepEqual([after.island.x, after.island.z], [before.island.x, before.island.z], 'the island stays put as it grows');
});

test('city layout: land freed by a building that left is built on again without disturbing the rest', () => {
  const before = layoutCity(city('a', { 'wheat-field': 3, cafe: 2, forest: 1 }), 0, 2);
  const swapped = layoutCity(city('a', { 'wheat-field': 3, cafe: 1, forest: 1, stadium: 1 }), 0, 2, before);
  const placed = new Map(swapped.lots.map(lot => [key(lot), lot]));
  for (const lot of before.lots.filter(lot => key(lot) !== 'cafe#1')) assert.deepEqual(placed.get(key(lot)), lot);
  assert.ok(!placed.has('cafe#1'));
  assertNoOverlap(swapped);
});

test('city layout: the same city is laid out the same way every time', () => {
  const owned = { vineyard: 2, bakery: 3, forest: 1 };
  assert.deepEqual(layoutCity(city('a', owned, ['temple']), 2, 4), layoutCity(city('a', owned, ['temple']), 2, 4));
});

test('city layout: however one box of cards is split, neighbouring islands keep open water between them', () => {
  const copies = cards.filter(card => card.row !== 'landmarks').flatMap(card => Array(card.copies).fill(card.id));
  const share = owned => Object.fromEntries(Object.entries(Object.groupBy(owned, id => id)).map(([id, list]) => [id, list.length]));
  for (let total = 2; total <= 5; total++) {
    for (const first of [0, 20, 43, 66, 86]) {
      const a = layoutCity(city('a', share(copies.slice(0, first)), ['airport', 'temple', 'launch-pad']), 0, total).island;
      const b = layoutCity(city('b', share(copies.slice(first)), ['museum', 'park', 'forge']), 1, total).island;
      assert.ok(apart(a, b) > a.r + b.r + 1, `${total} players, ${first}/${86 - first} split: islands touch`);
    }
  }
});

test('city layout: the finale lines the islands up a full cell apart, centred on the middle', () => {
  for (let total = 2; total <= 5; total++) {
    const spots = Array.from({ length: total }, (_, index) => paradeSpot(index, total, 10));
    for (const [index, a] of spots.entries()) {
      for (const b of spots.slice(index + 1)) assert.ok(apart(a, b) >= 10 - 1e-9, `${total} players: spots ${index} crowd`);
    }
    assert.ok(Math.abs(spots.reduce((sum, spot) => sum + spot.z, 0)) < 10, 'rows straddle the middle');
    assert.equal(Math.max(...spots.map(spot => spot.x)), -Math.min(...spots.map(spot => spot.x)));
  }
});
