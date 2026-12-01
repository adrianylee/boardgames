import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partyStep, seatTicket } from '../src/party.js';
import { gameCommand } from '../src/worker/game-commands.ts';
import { defaultRoomSettings } from '../src/worker/game-commands.ts';

const party = JSON.parse(readFileSync(new URL('../party.json', import.meta.url), 'utf8'));
const ticket = (o, colors = [5, 2, 7]) => ({
  m: 'm1', g: 'quacks', c: 'ABCD', you: 'host', a: true, o,
  r: ['host', 'guest', 'third'].map((p, i) => ({ p, n: p, c: { color: colors[i] } })),
});
const everyone = new Set(['host', 'guest', 'third']);
const defaults = Object.fromEntries(party.options.map(o => [o.key, o.default]));

test('party.json defaults are the in-game lobby defaults', () => {
  const room = seatTicket(undefined, ticket(defaults, [0, 1, 2]), 'h');
  assert.deepEqual(room.settings, defaultRoomSettings());
});

test('hub options and colours reach the started game', () => {
  const o = {
    ...defaults, bookSet: 'custom', book_blue: 3, book_red: 4, book_yellow: 5, book_green: 6, book_purple: 2, book_black: 6,
    locoChoice: 'C', cauldronSide: 'tubes', witches: true, overflow: true, alchemists: true, expansionFortunes: false, stats: true,
  };
  const room = seatTicket(undefined, ticket(o), 'h');
  assert.deepEqual(room.players.map(p => p.color), [5, 2, 7]);
  assert.equal(partyStep(room, everyone), true);
  const s = room.game.settings;
  assert.deepEqual(s.books, { blue: 3, red: 4, yellow: 5, green: 6, purple: 2, black: 6, loco: 'C' });
  assert.deepEqual([s.cauldronSide, s.witches, s.overflow, s.alchemists, s.expansionFortunes, s.stats], ['tubes', true, true, true, false, true]);
  assert.deepEqual(room.players.map(p => p.color), [5, 2, 7], 'chosen colours survive the start');
});

test('a numbered book set applies to every colour', () => {
  const room = seatTicket(undefined, ticket({ ...defaults, bookSet: 5 }), 'h');
  partyStep(room, everyone);
  assert.deepEqual(room.game.settings.books, { blue: 5, red: 5, yellow: 5, green: 5, purple: 5, black: 5, loco: null });
});

const late = (n, you, o = defaults) => ({
  m: 'm1', g: 'quacks', c: 'ABCD', you, a: false, o,
  r: Array.from({ length: n }, (_, i) => ({ p: 'p' + i, n: 'P' + i, c: {} })),
});
const tableReports = room => room.party.outbox.filter(report => report.table);

test('a latecomer is seated while the table is in setup, and the table does not start for them', () => {
  let room = seatTicket(undefined, late(1, 'p0'), 'h0');
  room = seatTicket(room, late(2, 'p1'), 'h1');
  partyStep(room, new Set(['p0', 'p1']));
  assert.deepEqual(room.players.map(p => [p.id, p.color]), [['p0', 0], ['p1', 1]]);
  assert.equal(room.game, null);
  assert.equal(tableReports(room).at(-1).table, 'open');
});

test('a latecomer keeps the board colour picked in the hub when it is free', () => {
  let room = seatTicket(undefined, late(1, 'p0'), 'h0');
  const t = late(2, 'p1');
  t.r[1].c = { color: 6 };
  room = seatTicket(room, t, 'h1');
  assert.equal(room.players[1].color, 6);
});

test('the host own Start begins the game, the hub hears it once, and later tickets are refused', () => {
  let room = seatTicket(undefined, late(1, 'p0'), 'h0');
  for (let n = 2; n <= 3; n++) room = seatTicket(room, late(n, 'p' + (n - 1)), 'h' + n);
  const online = new Set(['p0', 'p1', 'p2']);
  assert.equal(partyStep(room, online), false, 'a setup table does not start by itself');
  assert.equal(room.game, null);
  gameCommand(room, 'p0', { type: 'start' }, Math.random, online);
  assert.ok(room.game);
  partyStep(room, online);
  partyStep(room, online);
  assert.equal(tableReports(room).filter(report => report.table === 'begun').length, 1);
  assert.throws(() => seatTicket(room, late(4, 'p3'), 'h3'), /already started/);
  assert.equal(room.players.length, 3);
});

test('a full table refuses the next ticket and reports full', () => {
  let room = seatTicket(undefined, late(1, 'p0'), 'h0');
  for (let n = 2; n <= 8; n++) room = seatTicket(room, late(n, 'p' + (n - 1)), 'h' + n);
  partyStep(room, new Set());
  assert.equal(tableReports(room).at(-1).table, 'full');
  assert.throws(() => seatTicket(room, late(9, 'p8'), 'h9'), /full/);
  assert.equal(room.players.length, 8);
});
