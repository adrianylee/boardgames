import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act } from '../src/engine.js';
import { seatRoom, autoStart } from '../../shared/party/server.js';

test('DNUP has nothing to set up: the lobby roster is seated in order and the table starts by itself', () => {
  const ticket = { m: 'm1', g: 'dnup', c: 'ABCD', r: ['a', 'b', 'c'].map((p) => ({ p, n: p.toUpperCase(), c: {} })), b: 0, o: {}, a: true };
  const record = { state: seatRoom(ticket, { createRoom, join }), party: { auto: true } };
  autoStart(record, ['a', 'b'], act);
  assert.equal(record.state.phase, 'lobby', 'waits until everyone on the roster has the table open');
  autoStart(record, ['a', 'b', 'c'], act);
  assert.equal(record.state.phase, 'turn');
  assert.deepEqual(record.state.players.map((p) => p.id), ['a', 'b', 'c']);
});
