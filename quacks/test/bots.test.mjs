import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultRoomSettings, gameCommand } from '../src/worker/game-commands.ts';
import { botMove, botsToMove } from '../src/worker/bots.ts';
import { resolveRematch } from '../src/worker/controls.ts';
import { addBot, joinRoom, moveSeat, publicLobby, removeSeat } from '../src/worker/lobby.js';
import { seededRandom } from './helpers.js';

const HOST_HASH = 'a'.repeat(64);

function lobbyWithBots(levels) {
  const room = { players: [], chat: [], game: null, settings: defaultRoomSettings() };
  const { player: host } = joinRoom(room, HOST_HASH, 'Host');
  for (const level of levels) addBot(room, host.id, level);
  return { room, host };
}

/** Plays every seat with bots through the real command path until the game ends. */
function playBotsOnly(levels, settings, rng) {
  const room = { players: [], chat: [], game: null, settings: { ...defaultRoomSettings(), ...settings } };
  room.players = levels.map((level, index) => ({ id: `bot-${index}`, name: `Bot ${index}`, color: index, bot: true, level }));
  gameCommand(room, room.players[0].id, { type: 'start' }, rng);
  let steps = 0;
  while (room.game.phase !== 'finished') {
    const movers = botsToMove(room);
    assert.ok(movers.length, `someone must be able to act (round ${room.game.round}, ${room.game.phase}/${room.game.stage})`);
    for (const seat of movers) {
      if (!botsToMove(room).some(entry => entry.id === seat.id)) continue;
      const command = botMove(room, seat.id, rng);
      assert.ok(command, `${seat.id} found a legal move in ${room.game.phase}`);
      gameCommand(room, seat.id, command, rng);
      steps++;
    }
    assert.ok(steps < 20000, 'game finishes');
  }
  return room.game;
}

const VARIANTS = [
  { bookSet: 1 },
  { bookSet: 2, locoChoice: 'A', overflow: true },
  { bookSet: 3, witches: true, cauldronSide: 'tubes' },
  { bookSet: 4, alchemists: true, locoChoice: 'D' },
  { bookSet: 5, witches: true, alchemists: true, overflow: true, locoChoice: 'E' },
  { bookSet: 6, witches: true, overflow: true, locoChoice: 'F' },
];

for (const level of ['normal', 'hard']) {
  test(`${level} bots play legal full games across settings`, () => {
    VARIANTS.forEach((variant, index) => {
      for (let seed = 1; seed <= 3; seed++) {
        const players = 2 + ((seed + index) % 4);
        const game = playBotsOnly(Array(players).fill(level), variant, seededRandom(seed * 131 + index));
        assert.equal(game.phase, 'finished');
        assert.equal(game.round, 9);
        assert.ok(game.winners.length >= 1);
        for (const p of game.players) assert.equal(p.queue.length, 0);
      }
    });
  });
}

test('hard bots outscore normal bots over many games', () => {
  let hard = 0, normal = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const levels = seed % 2 ? ['hard', 'normal'] : ['normal', 'hard'];
    const game = playBotsOnly(levels, { bookSet: 1 + (seed % 6) }, seededRandom(seed * 977));
    game.players.forEach((p, i) => { if (levels[i] === 'hard') hard += p.vp; else normal += p.vp; });
  }
  assert.ok(hard > normal, `hard ${hard} vs normal ${normal}`);
});

test('only the host adds bots, in the lobby, up to a full table', () => {
  const { room, host } = lobbyWithBots(['normal', 'hard']);
  const [, first, second] = room.players;
  assert.match(first.id, /^bot-/);
  assert.deepEqual([first.bot, first.level, second.level], [true, 'normal', 'hard']);
  assert.notEqual(first.color, second.color);
  assert.throws(() => addBot(room, first.id, 'hard'), /host/);
  assert.throws(() => addBot(room, host.id, 'expert'), /Normal or Hard/);
  while (room.players.length < 8) addBot(room, host.id, 'normal');
  assert.throws(() => addBot(room, host.id, 'normal'), /full/);
  room.game = {};
  assert.throws(() => addBot(room, host.id, 'normal'), /before the game/);
});

test('bots show as online, can be removed and never take the host seat', () => {
  const { room, host } = lobbyWithBots(['hard']);
  const bot = room.players[1];
  const lobby = publicLobby(room, new Set([host.id]));
  assert.deepEqual(lobby.players[1], { id: bot.id, name: bot.name, color: bot.color, online: true, bot: true, level: 'hard' });
  assert.throws(() => moveSeat(room, host.id, bot.id, 'up'), /host/);
  removeSeat(room, host.id, bot.id);
  assert.equal(room.players.length, 1);
  assert.equal(room.removedTokens?.length ?? 0, 0);
});

test('a host can start against bots alone and bots stay for the rematch', () => {
  const { room, host } = lobbyWithBots(['normal']);
  const botId = room.players[1].id;
  gameCommand(room, host.id, { type: 'start' }, seededRandom(3), new Set([host.id, botId]));
  assert.equal(room.game.players.length, 2);
  room.game.phase = 'finished';
  room.controls = { revision: 0, replayReady: [host.id] };
  assert.equal(resolveRematch(room, new Set([host.id])), true);
  assert.deepEqual(room.players.map(seat => seat.id), [host.id, botId]);
  assert.equal(room.game, null);
});
