import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, configure, botMoves } from '../worker/room.js';
import { seatRoom, seatLate, autoStart, trackResult } from '../../shared/party/server.js';
import { addBot, nextBotMove } from '../../shared/party/bots.js';

const ids = ['h', 'g'];
const ticket = (o, b = 0) => ({ m: 'm1', g: 'tiny-towns', c: 'ABCD', r: ids.map(p => ({ p, n: p.toUpperCase(), c: {} })), b, bl: 'hard', o, a: false });
const seat = t => seatRoom(t, { createRoom, join, addBot: s => addBot(s, join, t.bl), configure });

test('the hub settings (Fortune, monuments, a custom charter) and bots reach the setup screen, and the host starts the game', () => {
  const o = { fortune: true, monuments: true, charter: 'custom', charter_feeder: 'granary', charter_civic: 'statue', charter_chapel: 'cathedral', charter_tavern: 'inn', charter_shop: 'jeweler', charter_bank: 'museum' };
  const record = { state: seat(ticket(o, 1)), party: { auto: false } };
  assert.equal(record.state.players.length, 3, 'two people and one lobby bot are seated before configure');
  autoStart(record, ids, act);
  assert.equal(record.state.phase, 'lobby', 'the table waits on its setup screen');
  act(record.state, 'h', { type: 'start' });
  const { state: s } = record;
  assert.equal(s.phase, 'game');
  assert.equal(s.players.find(p => p.bot).bot, 'hard');
  assert.equal(s.game.config.fortune, true);
  assert.equal(s.game.config.monuments, true);
  assert.deepEqual([...s.game.config.buildings].sort(), ['cottage', 'granary', 'statue', 'cathedral', 'inn', 'jeweler', 'museum'].sort());
});

test('defaults give the rulebook base set', () => {
  const s = seat(ticket({ fortune: false, monuments: false, charter: 'base' }));
  assert.equal(s.opts.charter, 'base');
  assert.deepEqual(s.opts.buildings, ['cottage', 'farm', 'well', 'chapel', 'tavern', 'theater', 'factory']);
});

test('a Fortune building picked without Fortune is ignored, and random deals a charter', () => {
  const s = seat(ticket({ fortune: false, monuments: false, charter: 'custom', charter_feeder: 'tithe_barn', charter_civic: 'shed' }));
  assert.ok(s.opts.buildings.includes('shed') && !s.opts.buildings.includes('tithe_barn'));
  assert.equal(seat(ticket({ fortune: true, monuments: false, charter: 'random' })).opts.charter, 'random');
});

const lateTicket = (n) => ({ m: 'm1', g: 'tiny-towns', c: 'ABCD', a: false, you: 'p' + (n - 1), r: Array.from({ length: n }, (_, i) => ({ p: 'p' + i, n: 'P' + i, c: {} })) });
const table = (n = 2) => ({ state: seat({ ...lateTicket(n), o: {}, b: 0 }), party: { m: 'm1', g: 'tiny-towns', auto: false, seq: 0, outbox: [] } });
const track = record => trackResult(record, () => null, { join });

test('a latecomer is seated while the table is in setup, keeping the chosen settings', () => {
  const record = table();
  act(record.state, 'p0', { type: 'opts', opts: { fortune: true } });
  assert.equal(seatLate(record, lateTicket(3), { join }), null);
  assert.deepEqual(record.state.players.map(p => p.id), ['p0', 'p1', 'p2']);
  assert.equal(record.state.opts.fortune, true);
});

test('latecomers are refused after Start and by a full table', () => {
  const record = table(5);
  assert.equal(seatLate(record, lateTicket(6), { join }), null);
  assert.match(seatLate(record, { ...lateTicket(6), you: 'p6', r: [...lateTicket(6).r, { p: 'p6', n: 'P6', c: {} }] }, { join }), /full/);
  act(record.state, 'p0', { type: 'start' });
  assert.match(seatLate(record, lateTicket(6), { join }), /already started/);
});

test('the table tells the hub when it is open, full and begun', () => {
  const record = table(5);
  track(record);
  seatLate(record, lateTicket(6), { join });
  track(record);
  act(record.state, 'p0', { type: 'start' });
  track(record);
  track(record);
  assert.deepEqual(record.party.outbox.map(o => o.table), ['open', 'full', 'begun']);
});

test('a hub bot seated at a small setup table still plays once the host starts', () => {
  const record = { state: seat({ ...lateTicket(1), o: {}, b: 1 }), party: { auto: false } };
  assert.equal(seatLate(record, lateTicket(2), { join }), null);
  act(record.state, 'p0', { type: 'start' });
  assert.equal(record.state.players.length, 3);
  act(record.state, 'p0', botMoves(record.state, 'p0', 'normal')[0]);
  assert.ok(nextBotMove(record.state, act, botMoves), 'once the master builder has named a building the bot has a move');
});
