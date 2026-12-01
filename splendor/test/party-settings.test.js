import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, configure, botMoves } from '../src/room.js';
import { seatRoom, seatLate, autoStart, trackResult } from '../../shared/party/server.js';
import { addBot, nextBotMove } from '../../shared/party/bots.js';

const ticket = { m: 'm1', g: 'splendor', c: 'ABCD', r: [{ p: 'h', n: 'Host', c: { spirit: 'blue' } }, { p: 'g', n: 'Guest', c: { spirit: 'gold' } }], b: 2, bl: 'hard', o: {}, a: false };

test("the hub's spirit picks and bots reach the setup screen, and the host's Start begins the game", () => {
  const record = { state: seatRoom(ticket, { createRoom, join, addBot: (s) => addBot(s, join, ticket.bl), configure }), party: { auto: false } };
  const s = record.state;
  assert.deepEqual(s.players.slice(0, 2).map((p) => p.spirit), ['blue', 'gold'], 'a chosen spirit wins over the seat order');
  assert.equal(new Set(s.players.map((p) => p.spirit)).size, 4, 'bots take the spirits nobody picked');
  assert.equal(s.players.filter((p) => p.bot === 'hard').length, 2, 'lobby bots are seated at the lobby level');
  autoStart(record, ['h', 'g'], act);
  assert.equal(record.state.phase, 'lobby', 'the table waits on its setup screen');
  act(record.state, 'h', { type: 'start' });
  assert.equal(record.state.phase, 'play');
  assert.equal(record.state.game.order.length, 4);
});

const roster = (n) => Array.from({ length: n }, (_, i) => ({ p: 'p' + i, n: 'P' + i, c: {} }));
const table = (n, b = 0) => ({ state: seatRoom({ ...ticket, r: roster(n), b, o: {} }, { createRoom, join, addBot: (s) => addBot(s, join, 'hard'), configure }), party: { m: 'm1', g: 'splendor', auto: false, seq: 0, outbox: [] } });
const late = (n) => ({ r: roster(n), you: 'p' + (n - 1) });
const track = (record) => trackResult(record, () => null, { join });

test('a latecomer is seated while the table is in setup, taking a free spirit', () => {
  const record = table(2);
  assert.equal(seatLate(record, late(3), { join }), null);
  assert.deepEqual(record.state.players.map((p) => p.id), ['p0', 'p1', 'p2']);
  assert.equal(new Set(record.state.players.map((p) => p.spirit)).size, 3);
});

test('a full bar and a started game refuse latecomers, and the table reports open, full, begun', () => {
  const record = table(3);
  track(record);
  assert.equal(seatLate(record, late(4), { join }), null);
  track(record);
  assert.match(seatLate(record, late(5), { join }), /full/);
  act(record.state, 'p0', { type: 'start' });
  track(record);
  track(record);
  assert.deepEqual(record.party.outbox.map((o) => o.table), ['open', 'full', 'begun']);
  assert.match(seatLate(record, late(5), { join }), /already started/);
});

test('a hub bot seated at a small setup table plays once the host starts', () => {
  const record = table(1, 1);
  assert.equal(seatLate(record, late(2), { join }), null);
  act(record.state, 'p0', { type: 'start' });
  assert.equal(record.state.players.length, 3);
  const bot = record.state.players.find((p) => p.bot);
  record.state.game.current = record.state.players.indexOf(bot);
  assert.ok(nextBotMove(record.state, act, botMoves), 'the bot has a move');
});
