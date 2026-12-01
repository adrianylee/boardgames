import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign } from '../../src/legacy/api.ts';
import { must, mustFail } from './helpers.ts';
import { LEGACY_DECK_RULE_CARDS, P6_5_RULE_CARD } from '../../src/legacy/legacyDeck.ts';

test('the rule card table is the printed one', () => {
  assert.deepEqual(LEGACY_DECK_RULE_CARDS.map((r) => [r.card, ...r.unlocks]), [
    [7, 'quarantine'], [16, 'militaryShuttle'], [25, 'buildRoadblocks', 'acceleratedIncubation'],
    [29, 'equip'], [32, 'search'], [37, 'selfSacrifice'],
  ]);
  assert.deepEqual(P6_5_RULE_CARD.unlocks, ['sabotage', 'theirNetworkIsExpanding']);
});

test('revealing advances the cursor and unlocks crossed rules', () => {
  let c = newCampaign();
  assert.equal(c.legacyDeckPos, 0);
  c = must(c, { t: 'revealLegacyCard', n: 6 });
  assert.equal(c.legacyDeckPos, 6);
  assert.ok(!c.unlockedRules.includes('quarantine'));
  c = must(c, { t: 'revealLegacyCard', n: 7 });
  assert.ok(c.unlockedRules.includes('quarantine'));
  c = must(c, { t: 'revealLegacyCard', n: 30 });
  for (const r of ['militaryShuttle', 'buildRoadblocks', 'acceleratedIncubation', 'equip'] as const) assert.ok(c.unlockedRules.includes(r), r);
  assert.ok(!c.unlockedRules.includes('search'));
  c = must(c, { t: 'revealLegacyCard', n: 62 });
  assert.equal(c.legacyDeckPos, 62);
  assert.ok(c.unlockedRules.includes('search') && c.unlockedRules.includes('selfSacrifice'));
  assert.equal(c.unlockedRules.filter((r) => r === 'search').length, 1);
});

test('the deck is a one-way trip', () => {
  const c = must(newCampaign(), { t: 'revealLegacyCard', n: 10 });
  mustFail(c, { t: 'revealLegacyCard', n: 9 }, /one-way/);
  mustFail(c, { t: 'revealLegacyCard', n: 10 }, /one-way/);
  mustFail(c, { t: 'revealLegacyCard', n: 0 }, /between 1 and 62/);
  mustFail(c, { t: 'revealLegacyCard', n: 63 }, /between 1 and 62/);
  mustFail(c, { t: 'revealLegacyCard', n: 11.5 }, /between 1 and 62/);
});

test('crossing a card exactly once unlocks it exactly once', () => {
  let c = must(newCampaign(), { t: 'revealLegacyCard', n: 7 });
  const before = [...c.unlockedRules];
  c = must(c, { t: 'revealLegacyCard', n: 8 });
  assert.deepEqual(c.unlockedRules, before);
});
