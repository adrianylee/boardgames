import test from 'node:test';
import assert from 'node:assert/strict';
import { gameCommand } from '../src/worker/game-commands.ts';
import { postgameCommand } from '../src/worker/controls.ts';
import { matchView } from '../src/game/view.ts';

const roomWithGuests = () => ({
  players: [{ id: 'a', name: 'Aki' }, { id: 'b', name: 'Ren' }],
  game: null,
});

test('start includes only connected players and requires at least two', () => {
  const room = roomWithGuests();
  assert.throws(() => gameCommand(room, 'b', { type: 'start' }), /Only the host/);
  room.players.push({ id: 'c', name: 'Away' });
  assert.throws(() => gameCommand(room, 'a', { type: 'start' }, () => 0, 0, new Set(['a'])), /connected player/);
  gameCommand(room, 'a', { type: 'start' }, () => 0, 0, new Set(['a', 'b']));
  assert.deepEqual(room.game.players.map(player => player.id), ['a', 'b']);
  assert.deepEqual(room.players.map(player => player.id), ['a', 'b']);
  assert.throws(() => gameCommand(room, 'a', { type: 'start' }), /already/);
});

test('commands enforce the active seat and reject retries before mutating the game', () => {
  const room = roomWithGuests();
  gameCommand(room, 'a', { type: 'start' }, () => 0);
  const command = { type: 'build', cardId: null, version: 0 };
  assert.throws(() => gameCommand(room, 'b', command), /Wait/);
  gameCommand(room, 'a', command);
  const state = structuredClone(room.game);
  assert.throws(() => gameCommand(room, 'a', command), /table changed/);
  assert.throws(() => gameCommand(room, 'outsider', { ...command, version: 1 }), /no longer/);
  assert.deepEqual(room.game, state);
  const visible = matchView(room.game, room.players);
  assert.equal(Object.values(visible.supply).some(row => 'deck' in row), false);
  assert.equal(visible.version, 1);
});

test('only the host can replay, and the next game starts immediately', () => {
  const room = roomWithGuests();
  gameCommand(room, 'a', { type: 'start' }, () => 0);
  const connected = new Set(['a', 'b']);
  assert.throws(() => postgameCommand(room, 'a', { type: 'rematch', version: 0 }, connected), /finished/);
  room.game.phase = 'finished';
  room.game.version = 51;
  assert.throws(() => postgameCommand(room, 'a', { type: 'rematch', version: 50 }, connected), /finished/);
  assert.throws(() => postgameCommand(room, 'b', { type: 'rematch', version: 51 }, connected), /Only the host/);
  assert.equal(room.game.phase, 'finished');
  postgameCommand(room, 'a', { type: 'rematch', version: 51 }, connected);
  assert.equal(room.game.phase, 'opening');
  assert.equal(room.game.version, 52);
  assert.throws(() => gameCommand(room, 'a', { type: 'build', cardId: null, version: 51 }), /table changed/);
});

test('replay keeps bots and a connected human as host', () => {
  const room = { players: [{ id: 'a' }, { id: 'bot', bot: 'normal' }, { id: 'b' }], game: null };
  gameCommand(room, 'a', { type: 'start' }, () => 0, 0, new Set(['a', 'b']));
  room.game.phase = 'finished';
  const version = room.game.version;
  postgameCommand(room, 'b', { type: 'rematch', version }, new Set(['b']));
  assert.equal(room.players[0].id, 'b');
  assert.deepEqual(room.game.players.map(player => player.id), ['b', 'bot']);
  assert.equal(room.game.bots.bot, 'normal');
  assert.equal(room.game.version, version + 1);
});

test('replay opens the lobby if only one seat remains', () => {
  const room = roomWithGuests();
  gameCommand(room, 'a', { type: 'start' }, () => 0);
  room.game.phase = 'finished';
  const version = room.game.version;
  postgameCommand(room, 'a', { type: 'rematch', version }, new Set(['a']));
  assert.equal(room.game, null);
  assert.deepEqual(room.players.map(player => player.id), ['a']);
  assert.equal(room.nextGameVersion, version + 1);
});
