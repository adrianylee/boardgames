import assert from 'node:assert/strict';
import { DEVELOPMENT_CARDS, SOURCE_NOBLES, COLORS } from '../src/content.js';
import { createGame, assertInvariants, validateNobles } from '../src/engine.js';
assert.equal(DEVELOPMENT_CARDS.length, 90);
assert.equal(new Set(DEVELOPMENT_CARDS.map(c => c.id)).size, 90);
for (const tier of [1, 2, 3]) {
  assert.equal(DEVELOPMENT_CARDS.filter(c => c.tier === tier).length, [0, 40, 30, 20][tier]);
  for (const color of COLORS) assert.equal(DEVELOPMENT_CARDS.filter(c => c.tier === tier && c.bonus === color).length, [0, 8, 6, 4][tier]);
}
for (const card of DEVELOPMENT_CARDS) {
  assert.ok(Number.isInteger(card.points) && card.points >= 0 && card.points <= 5);
  assert.deepEqual(Object.keys(card.cost).sort(), [...COLORS].sort());
  assert.ok(Object.values(card.cost).every(n => Number.isInteger(n) && n >= 0 && n <= 7));
  assert.equal(card.source.row >= 1 && card.source.row <= 18, true);
}
assert.equal(SOURCE_NOBLES.length, 4);
validateNobles(SOURCE_NOBLES, 'scenario', 3);
for (const n of [2, 3]) assertInvariants(createGame({ players: ['a', 'b', 'c'].slice(0, n), mode: 'scenario', seed: 7 }));
assert.throws(() => createGame({ players: ['a', 'b'] }), e => e.code === 'MISSING_NOBLES');
console.log('Verified 90 development records, tier and bonus counts, four source-visible nobles, scenario setup invariants, and rejection of incomplete standard setup.');
