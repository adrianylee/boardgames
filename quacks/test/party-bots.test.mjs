import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { result } from '../src/game/engine.ts';
import { botMove, botsToMove } from '../src/worker/bots.ts';
import { gameCommand } from '../src/worker/game-commands.ts';
import { partyStep, seatTicket } from '../src/party.js';

const party = JSON.parse(readFileSync(new URL('../party.json', import.meta.url), 'utf8'));
const defaults = Object.fromEntries(party.options.map(option => [option.key, option.default]));
const ticket = (extra = {}) => ({ m: 'match-1', g: 'quacks', c: 'ABCD', you: 'host', r: [{ p: 'host', n: 'Ada', c: {} }], b: 2, bl: 'hard', o: defaults, a: false, ...extra });
const online = new Set(['host']);

test('lobby bots sit on the setup screen at the lobby level, each on its own colour, and wait for the host', () => {
  const room = seatTicket(undefined, ticket(), 'h');
  assert.deepEqual(room.players.map(player => player.bot ?? null), [null, 'hard', 'hard']);
  assert.equal(new Set(room.players.map(player => player.color)).size, 3);
  assert.equal(partyStep(room, online), false, 'the table stays on its setup screen');
  assert.equal(room.game, null);
  assert.deepEqual(botsToMove(room), []);
  assert.equal(room.party.outbox.at(-1).table, 'open');
  assert.throws(() => seatTicket(undefined, ticket({ b: 8 }), 'h'), /up to 8/);
});

test('a person who picked a bot\'s colour keeps it', () => {
  const room = seatTicket(undefined, ticket({ r: [{ p: 'host', n: 'Ada', c: { color: 1 } }] }), 'h');
  assert.equal(room.players[0].color, 1);
  assert.equal(new Set(room.players.map(player => player.color)).size, 3);
});

test('after the host\'s Start the lobby bots take their turns and the game reaches one reported result', () => {
  const room = seatTicket(undefined, ticket(), 'h');
  const seated = new Set(room.players.map(player => player.id));
  gameCommand(room, 'host', { type: 'start' }, Math.random, seated);
  partyStep(room, online);
  assert.equal(room.game.players.length, 3);
  const moved = new Set(), host = room.players[0];
  for (let steps = 0; room.game.phase !== 'finished'; steps++) {
    assert.ok(steps < 20000, 'game did not end');
    // What the room alarm does for every bot the table waits on (worker/index.js alarm).
    let acted = false;
    for (const seat of botsToMove(room)) {
      if (!botsToMove(room).some(entry => entry.id === seat.id)) continue;
      const command = botMove(room, seat.id);
      if (!command) continue;
      gameCommand(room, seat.id, command, Math.random);
      moved.add(seat.id);
      acted = true;
    }
    if (!acted) {
      host.bot = 'normal';
      const command = botMove(room, 'host');
      delete host.bot;
      assert.ok(command, `the person has a move when no bot does (${room.game.phase})`);
      gameCommand(room, 'host', command, Math.random);
    }
    partyStep(room, online);
  }
  assert.equal(moved.size, 2, 'both lobby bots played');
  assert.ok(result(room.game));
  assert.equal(room.party.outbox.filter(report => report.result).length, 1);
});
