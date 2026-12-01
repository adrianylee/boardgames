import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partyStep, seatTicket } from '../src/party.js';
import { defaultRoomSettings } from '../src/worker/game-commands.ts';

const party = JSON.parse(readFileSync(new URL('../party.json', import.meta.url), 'utf8'));
const ticket = (o, colors = [5, 2, 7]) => ({
  m: 'm1', g: 'quacks', c: 'ABCD', you: 'host', a: true, o,
  r: ['host', 'guest', 'third'].map((p, i) => ({ p, n: p, c: { color: colors[i] } })),
});
const everyone = new Set(['host', 'guest', 'third']);
const defaults = Object.fromEntries(party.options.map(o => [o.key, o.default]));

test('party.json defaults are the in-game lobby defaults, and nothing is left to set up at the table', () => {
  const room = seatTicket(undefined, ticket(defaults, [0, 1, 2]), 'h');
  assert.deepEqual(room.settings, defaultRoomSettings());
  assert.equal(party.setup, false);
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
