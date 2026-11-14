import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, newToken, randomCode, ROOM_CODE, tokenHash } from '../src/worker/identity.mjs';

test('room codes are four uppercase letters with out-of-range samples discarded', () => {
  const random = { getRandomValues: (bytes) => bytes.set([255, 234, 26, 25, 1, 2, 3, 4]) };
  assert.equal(randomCode(random), 'AZBC');
  assert.ok(ROOM_CODE.test(randomCode()));
  assert.ok(!ROOM_CODE.test('A1BC'));
});

test('rejoin tokens are unique and only valid tokens are hashed', async () => {
  const first = newToken();
  assert.notEqual(first, newToken());
  assert.equal((await tokenHash(first)).length, 64);
  assert.notEqual(await tokenHash(first), first);
  assert.equal(await tokenHash(first.slice(1)), null);
});

test('names keep Unicode while rejecting invisible direction overrides and excessive length', () => {
  assert.equal(cleanName('  Aude   Lê  '), 'Aude Lê');
  assert.equal(cleanName('👋'), '👋');
  assert.equal(cleanName('A\u202eB'), null);
  assert.equal(cleanName('x'.repeat(25)), null);
});
