import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../src/game/catalog.ts';
import { applyMatchAction, drawMatch, result } from '../src/game/match.ts';
import { postgameCommand } from '../src/worker/controls.ts';
import { joinRoom } from '../src/worker/lobby.js';
import { partyStep, seatTicket } from '../src/party.js';

const ticket = (you, extra = {}) => ({
  m: 'match-1', g: 'machi-koro-2', c: 'ABCD', you,
  r: [{ p: 'host', n: 'Ada' }, { p: 'guest', n: 'Grace' }, { p: 'third', n: 'Edsger' }], ...extra,
});
const everyone = new Set(['host', 'guest', 'third']);

function winByThirdLandmark(game) {
  const winner = game.players[game.activeSeat];
  winner.landmarks.push('park', 'airport');
  winner.coins = 22;
  game.phase = 'build';
  game.supply.landmarks.stacks = [{ id: 'french-restaurant', count: 1 }];
  applyMatchAction(game, winner.id, { type: 'build', cardId: 'french-restaurant' });
  assert.equal(CARDS['french-restaurant'].row, 'landmarks');
  return winner.id;
}

test('a ticket seats the whole roster with the party host as table host, and each holder gets only their own seat', () => {
  const room = seatTicket(undefined, ticket('guest'), 'guest-hash');
  assert.deepEqual(room.players.map(player => [player.id, player.name]), [['host', 'Ada'], ['guest', 'Grace'], ['third', 'Edsger']]);
  assert.equal(room.players[1].tokenHash, 'guest-hash');
  assert.equal(seatTicket(room, ticket('host'), 'host-hash'), room);
  assert.deepEqual(joinRoom(room, 'host-hash'), { player: room.players[0], joined: false });
  assert.throws(() => seatTicket(room, ticket('stranger'), 'x'), /not seated/);
  assert.throws(() => seatTicket(room, ticket('host', { m: 'match-2' }), 'x'), /busy/);
  assert.throws(() => seatTicket({ players: [], chat: [], game: null }, ticket('host'), 'x'), /busy/);
  assert.throws(() => seatTicket(undefined, ticket('host', { r: Array.from({ length: 6 }, (_, i) => ({ p: `p${i}`, n: 'P' })) }), 'x'), /up to 5/);
});

test('the lobby Start begins the game once everyone is at the table, and one report follows the win', () => {
  const room = seatTicket(undefined, ticket('host'), 'h');
  assert.equal(partyStep(room, new Set(['host', 'guest']), 0), false);
  assert.equal(room.game, null);
  assert.equal(partyStep(room, everyone, 0), true);
  assert.equal(result(room.game), null);
  assert.deepEqual(room.party.outbox, []);

  const winner = winByThirdLandmark(room.game);
  partyStep(room, everyone, 0);
  partyStep(room, everyone, 0);
  assert.equal(room.party.outbox.length, 1);
  const [report] = room.party.outbox;
  assert.deepEqual({ match: report.match, game: report.game, seq: report.seq }, { match: 'match-1', game: 'machi-koro-2', seq: 0 });
  assert.deepEqual(report.result.sides, room.game.players.map(player => ({ players: [player.id], place: player.id === winner ? 1 : 2 })));
  for (const player of room.game.players) {
    const stats = report.result.stats[player.id];
    for (const key of ['stolen', 'earned', 'built']) assert.ok(Number.isInteger(stats[key]), `${key} is reported for every player`);
    assert.equal('fastestWin' in stats, player.id === winner, 'only the winner gets a game time');
  }
  assert.ok(report.result.stats[winner].built >= 1, 'the winning build is counted');
  assert.ok(report.result.stats[winner].fastestWin >= 0);

  for (const id of everyone) postgameCommand(room, id, { type: 'rematch', version: room.game.version }, everyone);
  assert.equal(room.game, null);
  assert.equal(partyStep(room, everyone, 0), true);
  winByThirdLandmark(room.game);
  partyStep(room, everyone, 0);
  assert.deepEqual(room.party.outbox.map(report => report.seq), [0, 1]);
});

test('a table that needs setup keeps its own Start, and a voted draw reports nothing', () => {
  const room = seatTicket(undefined, ticket('host', { a: false }), 'h');
  assert.equal(partyStep(room, everyone, 0), false);
  assert.equal(room.game, null);

  const auto = seatTicket(undefined, ticket('host'), 'h');
  partyStep(auto, everyone, 0);
  drawMatch(auto.game);
  partyStep(auto, everyone, 0);
  assert.equal(result(auto.game), null);
  assert.deepEqual(auto.party.outbox, []);
});

test('a standalone room is untouched by the party step', () => {
  const room = { players: [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo' }], chat: [], game: null };
  assert.equal(partyStep(room, new Set(['a', 'b']), 0), false);
  assert.equal(room.game, null);
});
