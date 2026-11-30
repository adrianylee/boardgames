import test from 'node:test';
import assert from 'node:assert/strict';
import { botMove, botToMove } from '../src/game/bot.ts';
import { startMatch } from '../src/game/match.ts';
import { gameCommand } from '../src/worker/game-commands.ts';
import { addBot, joinRoom, publicLobby, removeSeat } from '../src/worker/lobby.js';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tableWithBots(levels) {
  const room = { players: [], chat: [], game: null };
  const { player: host } = joinRoom(room, 'host-hash', 'Host');
  for (const level of levels) addBot(room, host.id, level);
  return { room, host };
}

function playOut(levels, seed) {
  const { room, host } = tableWithBots(levels);
  const random = seeded(seed);
  gameCommand(room, host.id, { type: 'start' }, random, 0, new Set([host.id]));
  room.game.bots[host.id] = levels[0];
  let moves = 0;
  while (room.game.phase !== 'finished') {
    assert.ok(++moves < 5000, 'game did not end');
    const seat = botToMove(room.game);
    assert.notEqual(seat, null);
    const action = botMove(room.game, seat, random);
    gameCommand(room, room.game.players[seat].id, { ...action, version: room.game.version }, random, 0);
  }
  return room.game;
}

for (const level of ['normal', 'hard']) {
  test(`${level} bots finish full games with 2 to 5 seats without an illegal action`, () => {
    for (let seed = 1; seed <= 6; seed++) {
      const game = playOut(Array(1 + (seed % 4)).fill(level), seed);
      assert.ok(game.winner, `seed ${seed} has a winner`);
    }
  });
}

test('mixed-level tables finish', () => {
  playOut(['hard', 'normal', 'hard'], 11);
  playOut(['normal', 'hard'], 12);
});

test('hard bots mistake far less often than normal bots', () => {
  const rate = level => {
    const { room, host } = tableWithBots([level]);
    const game = startMatch([host.id, room.players[1].id], seeded(3));
    game.bots = { [host.id]: level, [room.players[1].id]: level };
    game.phase = 'build';
    game.players[game.activeSeat].coins = 12;
    const random = seeded(9);
    const best = JSON.stringify(botMove(game, game.activeSeat, () => 0.99));
    let off = 0;
    for (let i = 0; i < 2000; i++) if (JSON.stringify(botMove(game, game.activeSeat, random)) !== best) off++;
    return off / 2000;
  };
  assert.ok(rate('hard') < 0.06);
  assert.ok(rate('normal') > 0.12 && rate('normal') < 0.35);
});

test('only the host can add bots, before a game, up to the table limit', () => {
  const { room, host } = tableWithBots(['normal']);
  const { player: guest } = joinRoom(room, 'guest-hash', 'Guest');
  assert.throws(() => addBot(room, guest.id, 'hard'), /host/);
  assert.throws(() => addBot(room, host.id, 'impossible'), /level/);
  addBot(room, host.id, 'hard');
  addBot(room, host.id, 'hard');
  assert.throws(() => addBot(room, host.id, 'hard'), /full/);
  const lobby = publicLobby(room, new Set([host.id]));
  const bots = lobby.players.filter(player => player.bot);
  assert.equal(bots.length, 3);
  assert.ok(bots.every(bot => bot.online && bot.id.startsWith('bot-') && ['normal', 'hard'].includes(bot.level)));
  removeSeat(room, host.id, bots[0].id);
  assert.equal(room.players.length, 4);
  assert.equal(room.removedTokens, undefined);
  room.game = {};
  assert.throws(() => addBot(room, host.id, 'normal'), /before the game/);
});

test('a host with one bot can start and the bot is never required to connect', () => {
  const { room, host } = tableWithBots(['hard']);
  gameCommand(room, host.id, { type: 'start' }, Math.random, 0, new Set([host.id]));
  assert.equal(room.game.players.length, 2);
  assert.deepEqual(Object.values(room.game.bots), ['hard']);
});
