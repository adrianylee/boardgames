import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, configure } from '../src/room.js';
import { seatRoom, autoStart } from '../../shared/party/server.js';
import { addBot } from '../../shared/party/bots.js';

const ticket = { m: 'm1', g: 'splendor', c: 'ABCD', r: [{ p: 'h', n: 'Host', c: { spirit: 'blue' } }, { p: 'g', n: 'Guest', c: { spirit: 'gold' } }], b: 2, bl: 'hard', o: {}, a: true };

test("the hub's spirit picks reach the table with bots, which then starts by itself", () => {
  const record = { state: seatRoom(ticket, { createRoom, join, addBot: (s) => addBot(s, join, ticket.bl), configure }), party: { auto: true } };
  const s = record.state;
  assert.deepEqual(s.players.slice(0, 2).map((p) => p.spirit), ['blue', 'gold'], 'a chosen spirit wins over the seat order');
  assert.equal(new Set(s.players.map((p) => p.spirit)).size, 4, 'bots take the spirits nobody picked');
  assert.equal(s.players.filter((p) => p.bot === 'hard').length, 2, 'lobby bots are seated at the lobby level');
  autoStart(record, ['h', 'g'], act);
  assert.equal(record.state.phase, 'play', 'no second setup page: the game started');
  assert.equal(record.state.game.order.length, 4);
});
