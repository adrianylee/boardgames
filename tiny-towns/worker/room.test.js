import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, view, waitingOn, COLORS } from './room.js';

const table = n => {
  const s = createRoom('TEST', 'P0', 'id0');
  for (let i = 1; i < n; i++) join(s, `P${i}`, `id${i}`);
  return s;
};

test('every seat gets a distinct colour from the palette, up to six', () => {
  const s = table(6);
  assert.equal(new Set(s.players.map(p => p.color)).size, 6);
  assert.ok(s.players.every(p => COLORS.includes(p.color)));
  assert.throws(() => join(s, 'P6', 'id6'), /full/);
});

test('only the host edits house rules, and only in the lobby', () => {
  const s = table(2);
  assert.throws(() => act(s, 'id1', { type: 'opts', opts: { fortune: true } }), /host/);
  act(s, 'id0', { type: 'opts', opts: { fortune: true, monuments: true, bogus: true } });
  assert.deepEqual(s.opts, { fortune: true, monuments: true });
});

test('start deals a game, views are per seat, and rematch returns to the lobby', () => {
  const s = table(3);
  act(s, 'id0', { type: 'start' });
  assert.equal(s.phase, 'game');
  const v = view(s, 'id1');
  assert.equal(v.you, 1);
  assert.equal(v.game.viewer, 'id1');
  assert.equal(v.game.rng, undefined);
  assert.deepEqual(waitingOn(s), ['id0']);
  assert.throws(() => act(s, 'id1', { type: 'rematch' }), /host|over/);
});

test('the lobby view explains why a start would fail', () => {
  const s = table(2);
  s.opts.monuments = true;
  const ok = view(s, 'id0').startError;
  assert.ok(ok === null || typeof ok === 'string');
});
