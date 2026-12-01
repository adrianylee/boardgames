import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, configure } from '../worker/room.js';
import { seatRoom, autoStart } from '../../shared/party/server.js';
import { addBot } from '../../shared/party/bots.js';

const ids = ['h', 'g'];
const ticket = (o, b = 0) => ({ m: 'm1', g: 'tiny-towns', c: 'ABCD', r: ids.map(p => ({ p, n: p.toUpperCase(), c: {} })), b, bl: 'hard', o, a: true });
const seat = t => seatRoom(t, { createRoom, join, addBot: s => addBot(s, join, t.bl), configure });

test('the hub settings (Fortune, monuments, a custom charter) and bots reach the table, which then starts by itself', () => {
  const o = { fortune: true, monuments: true, charter: 'custom', charter_feeder: 'granary', charter_civic: 'statue', charter_chapel: 'cathedral', charter_tavern: 'inn', charter_shop: 'jeweler', charter_bank: 'museum' };
  const record = { state: seat(ticket(o, 1)), party: { auto: true } };
  assert.equal(record.state.players.length, 3, 'two people and one lobby bot are seated before configure');
  autoStart(record, ids, act);
  const { state: s } = record;
  assert.equal(s.phase, 'game', 'no second setup page: the game started');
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
