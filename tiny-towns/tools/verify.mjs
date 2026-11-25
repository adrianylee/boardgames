import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { BUILDINGS, MONUMENTS, CARDS } from '../src/content.js';
import { orientations } from '../src/patterns.js';
import sources from '../data/sources.json' with { type: 'json' };

assert.equal(BUILDINGS.filter(b => b.pack === 'base').length, 25);
assert.equal(MONUMENTS.filter(m => m.pack === 'base').length, 14);
assert.equal(BUILDINGS.filter(b => b.pack === 'fortune').length, 12);
assert.equal(MONUMENTS.filter(m => m.pack === 'fortune').length, 10);
assert.equal(new Set([...BUILDINGS, ...MONUMENTS].map(c => c.id)).size, BUILDINGS.length + MONUMENTS.length);
for (const card of Object.values(CARDS)) {
  assert.ok(card.cells.length >= 1 && card.cells.length <= 8, `${card.id} cell count`);
  assert.ok(orientations(card).length >= 1);
}

// Pass the directory that holds the two PDFs to also check their hashes.
const dir = process.argv[2];
if (dir) {
  for (const source of sources) {
    const file = `${dir}/${source.filename}`;
    assert.ok(existsSync(file), `${file} missing`);
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), source.sha256, source.filename);
  }
  console.log('Source PDF hashes match data/sources.json.');
}
console.log('Verified card counts, unique IDs, and pattern shapes.');
