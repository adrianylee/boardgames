import test from 'node:test';
import assert from 'node:assert/strict';
import { botMove, botToMove } from '../src/game/bot.ts';
import { result } from '../src/game/match.ts';
import { gameCommand } from '../src/worker/game-commands.ts';
import { partyStep, seatTicket } from '../src/party.js';

const ticket = (extra = {}) => ({ m: 'match-1', g: 'machi-koro-2', c: 'ABCD', you: 'host', r: [{ p: 'host', n: 'Ada' }], b: 2, bl: 'hard', ...extra });
const online = new Set(['host']);

test('lobby bots are seated from the ticket at the lobby level and never need to connect', () => {
  const room = seatTicket(undefined, ticket(), 'h');
  assert.deepEqual(room.players.map(player => player.bot ?? null), [null, 'hard', 'hard']);
  assert.ok(room.players.slice(1).every(player => player.id.startsWith('bot-')));
  assert.throws(() => seatTicket(undefined, ticket({ b: 5 }), 'h'), /up to 5/);
  assert.equal(partyStep(room, new Set(), 0), false, 'the table waits for its person');
  assert.equal(partyStep(room, online, 0), true, 'the lobby Start begins the game with the bots seated');
  assert.deepEqual(room.game.bots, Object.fromEntries(room.players.slice(1).map(player => [player.id, 'hard'])));
});

test('lobby bots take their turns after the start and the game reaches one reported result', () => {
  const room = seatTicket(undefined, ticket(), 'h');
  partyStep(room, online, 0);
  const moved = new Set();
  for (let moves = 0; room.game.phase !== 'finished'; moves++) {
    assert.ok(moves < 5000, 'game did not end');
    const game = room.game, seat = botToMove(game);
    if (seat !== null) {
      // What the room alarm does for a bot seat (worker/index.js botTurn).
      gameCommand(room, game.players[seat].id, { ...botMove(game, seat), version: game.version }, Math.random, 0, online);
      moved.add(game.players[seat].id);
    } else {
      assert.equal(game.players[game.activeSeat].id, 'host', 'only the person is waited on');
      game.bots.host = 'normal';
      const action = botMove(game, game.activeSeat);
      delete game.bots.host;
      gameCommand(room, 'host', { ...action, version: game.version }, Math.random, 0, online);
    }
    partyStep(room, online, 0);
  }
  assert.equal(moved.size, 2, 'both lobby bots played');
  assert.ok(result(room.game));
  assert.equal(room.party.outbox.filter(report => report.result).length, 1);
});
