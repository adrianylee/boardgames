import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const deck = JSON.parse(await readFile(new URL('../data/questions.json', import.meta.url), 'utf8'));
const normalized = (s) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

test('the hand-written bank has 500+ distinct, rated and sourced cards', () => {
  assert.ok(deck.length >= 500);
  for (const level of ['easy', 'medium', 'hard']) assert.ok(deck.some((q) => q.difficulty === level), level);
  assert.ok(deck.filter((q) => q.casual).length >= 300);
  assert.ok(deck.filter((q) => q.unit === 'year').length / deck.length < 0.25, 'too many date questions');
  assert.equal(new Set(deck.map((q) => q.id)).size, deck.length);
  assert.equal(new Set(deck.map((q) => normalized(q.prompt))).size, deck.length);
  assert.ok(new Set(deck.map((q) => q.category)).size >= 10);
  assert.ok(new Set(deck.map((q) => q.source.publisher)).size >= 12);
  for (const q of deck) {
    assert.match(q.id, /^[0-9a-f]{16}$/);
    assert.equal(typeof q.prompt, 'string', q.id);
    assert.match(q.prompt, /\?/u);
    assert.ok(Number.isFinite(q.answer), q.id);
    assert.ok(q.unit && q.category && q.family && q.subject, q.id);
    assert.ok(q.source.publisher, q.id);
    assert.match(q.difficulty, /^(easy|medium|hard)$/);
    if (q.topics) assert.ok(q.topics.length && q.source.verification, q.id);
    for (const url of [q.source.url, q.source.evidence]) assert.equal(new URL(url).protocol, 'https:', q.id);
    if (q.source.roundingPlaces !== undefined) {
      const raw = Number(q.source.sourceValue);
      const scale = 10 ** q.source.roundingPlaces;
      const rounded = Math.sign(raw) * Math.round((Math.abs(raw) + Number.EPSILON) * scale) / scale;
      assert.ok(Math.abs(rounded - q.answer) < 1e-8, q.id + ' ' + q.prompt);
    }
  }
});
