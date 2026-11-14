import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { broadCategory, createDeck } from '../src/game/deck.mjs';

const bank = JSON.parse(await readFile(new URL('../data/questions.json', import.meta.url), 'utf8'));
function random(seed) {
  return (max) => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) % max;
  };
}

test('1,200 seven-round games maintain variety, even when players prefer demographics', () => {
  const sample = (preferDemographics, seed) => {
    const roll = random(seed);
    const deck = createDeck(bank, roll);
    const counts = {};
    let rematch = [];
    let diverse = 0;
    for (let game = 0; game < 600; game += 1) {
      const excluded = new Set(rematch.slice(-14));
      const seen = new Set();
      const played = [];
      const categories = new Set();
      let last;
      for (let round = 0; round < 7; round += 1) {
        const options = deck.drawQuestions(2, rematch, played);
        const kinds = options.map((id) => broadCategory(deck.getQuestion(id)));
        assert.notEqual(kinds[0], kinds[1]);
        for (const id of options) {
          assert.ok(!seen.has(id), 'repeated in game');
          assert.ok(!excluded.has(id), 'repeated in recent games');
          seen.add(id);
        }
        rematch = [...rematch, ...options].slice(-120);
        const pick = preferDemographics && kinds.includes('Demographics') ? kinds.indexOf('Demographics') : roll(2);
        const category = kinds[pick];
        assert.notEqual(category, last, 'repeated broad category');
        if (category === 'Demographics') assert.ok(!categories.has(category));
        counts[category] = (counts[category] ?? 0) + 1;
        categories.add(category);
        last = category;
        played.push(options[pick]);
      }
      if (categories.size >= 5) diverse += 1;
    }
    assert.ok((counts.Demographics ?? 0) <= 420);
    assert.ok(diverse > 530);
    for (const category of ['Music', 'Culture', 'Sports', 'Business', 'Science', 'Technology', 'Everyday']) {
      assert.ok(counts[category] >= 210, category);
      assert.ok(counts[category] < 900, category);
    }
    return { counts, fiveOrMoreCategories: diverse };
  };
  console.log('Simulated selected rounds:', JSON.stringify({ random: sample(false, 94217), demographicsPreferred: sample(true, 288671) }));
});

test('weights can suppress a category and recently played people stay out of the options', () => {
  const questions = [
    { id: 'a', category: 'Sports', topics: ['taylor'] },
    { id: 'b', category: 'Music', topics: ['taylor'] },
    { id: 'c', category: 'Music', topics: ['rihanna'] },
    { id: 'd', category: 'Science' },
    { id: 'e', category: 'Everyday Life' },
  ];
  const deck = createDeck(questions, () => 0, [], { Science: 0 });
  assert.deepEqual(deck.drawQuestions(2, ['a'], ['a']), ['c', 'e']);
});
