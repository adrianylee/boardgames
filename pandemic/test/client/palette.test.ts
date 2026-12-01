import assert from 'node:assert/strict';
import test from 'node:test';
import { ROLE_COLOUR } from '../../src/client/cards/palette.ts';
import { SEAT_COLOURS } from '../../src/client/shell/model.ts';
import { avoidSet, checkPalette, deltaE } from '../../scripts/palette-check.mjs';

test('role colours stay clear of disease and flight-line colours and of each other', () => {
  const r = checkPalette();
  assert.deepEqual(r.problems, []);
  assert.ok(r.avoidCount >= 30, 'the avoid set includes the globe disease and route colours');
});

test('every role has a distinct colour', () => {
  assert.equal(new Set(Object.values(ROLE_COLOUR)).size, Object.keys(ROLE_COLOUR).length);
});

test('seat colours are role colours and pairwise distinct', () => {
  const roles = new Set(Object.values(ROLE_COLOUR));
  for (const c of SEAT_COLOURS) assert.ok(roles.has(c), c);
  for (let i = 0; i < SEAT_COLOURS.length; i++) for (let j = i + 1; j < SEAT_COLOURS.length; j++) assert.ok(deltaE(SEAT_COLOURS[i]!, SEAT_COLOURS[j]!) >= 25);
});

test('the checker flags a colour that matches a disease', () => {
  const bad = checkPalette({ ...ROLE_COLOUR, medic: '#ff3b3b' } as typeof ROLE_COLOUR);
  assert.ok(bad.problems.some((p) => p.startsWith('medic')));
  assert.ok([...avoidSet().keys()].some((k) => k.startsWith('route')));
});
