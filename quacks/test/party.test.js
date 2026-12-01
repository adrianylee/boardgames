import test from 'node:test';
import assert from 'node:assert/strict';
import { result } from '../src/game/engine.ts';
import { controlsCommand } from '../src/worker/controls.ts';
import { joinRoom } from '../src/worker/lobby.js';
import { partyStep, seatTicket } from '../src/party.js';
import { newGame, playOut, seededRandom } from './helpers.js';

const ticket = (you, extra = {}) => ({
  m: 'match-1', g: 'quacks', c: 'ABCD', you,
  r: [{ p: 'host', n: 'Ada' }, { p: 'guest', n: 'Grace' }, { p: 'third', n: 'Edsger' }], ...extra,
});
const everyone = new Set(['host', 'guest', 'third']);

test('result is null until round 9 is scored, then places brewers by the game\'s own winners and victory points', () => {
  for (const seed of [3, 11, 29]) {
    const rng = seededRandom(seed);
    const game = newGame(4, {}, rng);
    assert.equal(result(game), null);
    playOut(game, rng);
    const { kind, mode, sides } = result(game);
    assert.deepEqual([kind, mode], ['versus', null]);
    assert.deepEqual(sides.map(side => side.players), game.players.map(p => [p.id]));
    assert.deepEqual(sides.filter(side => side.place === 1).map(side => side.players[0]), game.winners);
    for (const [i, p] of game.players.entries()) for (const [j, q] of game.players.entries()) {
      if (p.vp > q.vp) assert.ok(sides[i].place < sides[j].place, `${p.id} outranks ${q.id}`);
    }
  }
});

test('a tie the tie-break cannot split shares first place, and a beaten tie-break loser takes second', () => {
  const rng = seededRandom(5);
  const game = newGame(3, {}, rng);
  playOut(game, rng);
  const [a, b, c] = game.players;
  [a.vp, b.vp, c.vp] = [40, 40, 12];
  game.winners = [a.id, b.id];
  assert.deepEqual(result(game).sides.map(side => side.place), [1, 1, 3]);
  game.winners = [a.id];
  assert.deepEqual(result(game).sides.map(side => side.place), [1, 2, 3]);
});

test('a ticket seats the roster with the party host first, and only ticket holders can take a seat', () => {
  const room = seatTicket(undefined, ticket('guest'), 'guest-hash');
  assert.deepEqual(room.players.map(p => [p.id, p.name, p.color]), [['host', 'Ada', 0], ['guest', 'Grace', 1], ['third', 'Edsger', 2]]);
  assert.deepEqual(joinRoom(room, 'guest-hash'), { player: room.players[1], joined: false });
  assert.throws(() => seatTicket(room, ticket('stranger'), 'x'), /already started/);
  assert.throws(() => seatTicket(room, ticket('host', { m: 'match-2' }), 'x'), /busy/);
});

test('the lobby Start begins the game when everyone is present and one report follows the final round', () => {
  const room = seatTicket(undefined, ticket('host'), 'h');
  assert.equal(partyStep(room, new Set(['host'])), false);
  assert.equal(partyStep(room, everyone), true);
  assert.deepEqual(room.game.players.map(p => p.id), ['host', 'guest', 'third']);
  assert.deepEqual(room.party.outbox, []);
  playOut(room.game, seededRandom(9));
  partyStep(room, everyone);
  partyStep(room, everyone);
  assert.deepEqual(room.party.outbox, [{ match: 'match-1', game: 'quacks', seq: 0, result: result(room.game) }]);
});

test('a table that needs setup keeps its own Start, and a game voted to stop early reports nothing', () => {
  const room = seatTicket(undefined, ticket('host', { a: false }), 'h');
  assert.equal(partyStep(room, everyone), false);
  assert.equal(room.game, null);

  const auto = seatTicket(undefined, ticket('host'), 'h');
  partyStep(auto, everyone);
  controlsCommand(auto, 'host', { type: 'vote-start', kind: 'end' }, everyone);
  for (const id of ['guest', 'third']) if (auto.controls.vote) controlsCommand(auto, id, { type: 'vote-cast', voteId: auto.controls.vote.id, yes: true }, everyone);
  assert.equal(auto.game.phase, 'finished');
  partyStep(auto, everyone);
  assert.equal(result(auto.game), null);
  assert.deepEqual(auto.party.outbox, []);
});
