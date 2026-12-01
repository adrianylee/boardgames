import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/worker.js';
import { COLORS, partyRoom, frame } from '../src/room.js';

const roster = [{ p: 'u1', n: 'Ana', c: { color: COLORS[3] } }, { p: 'u2', n: 'Ben', c: { color: COLORS[0] } }];

test('house rules and colours picked in the hub reach the room', () => {
  const room = partyRoom('ABCD', roster, 1, { shortGame: true, mergeStacks: true });
  assert.deepEqual(room.settings, { seats: 3, shortGame: true, mergeStacks: true });
  assert.equal(room.seats.length, 3);
  assert.equal(room.seats[2].bot, true, 'the lobby bot is seated');
  const colors = frame(room, 'u1').room.seats.map((s) => s.color);
  assert.deepEqual(colors.slice(0, 2), [COLORS[3], COLORS[0]], 'a chosen colour wins over seat order');
  assert.equal(new Set(colors).size, 3, 'the bot takes a colour nobody chose');
  assert.deepEqual(partyRoom('ABCD', roster, 1).settings, { seats: 3, shortGame: false, mergeStacks: false });
});

test('the table starts by itself with the hub settings once everyone is online', async () => {
  const online = [];
  const r = Object.create(Room.prototype);
  r.record = null; r.rate = new Map(); r.cheer = { n: 0, at: 0, by: new Map() };
  r.ctx = { getWebSockets: () => online.map((id) => ({ readyState: 1, deserializeAttachment: () => ({ id }), send() {} })), storage: { put: async () => {}, setAlarm: async () => {} } };
  r.env = {};
  const ticket = { m: 'm1', g: 'el-grande', c: 'ABCD', a: true, you: 'u1', r: roster, b: 1, o: { shortGame: true, mergeStacks: true } };
  await r.fetch(new Request('https://x/api/ABCD/party', { method: 'POST', body: JSON.stringify(ticket) }));
  assert.equal(r.room.phase, 'lobby', 'waits until every player has the table open');
  online.push('u1', 'u2');
  await r.persist();
  assert.equal(r.room.phase, 'play', 'no second setup page: the game started');
  const g = r.room.game;
  assert.equal(g.players.length, 3);
  assert.deepEqual(g.roundSchedule, [2, 3, 5, 6, 8, 9], 'short game plays six rounds');
  assert.equal(g.decks.length, 4, 'two card stacks were merged');
});

test("a lobby table starts with the hub's player ids, which can begin with a digit", async () => {
  const { partyRoom, handle } = await import("../src/room.js");
  const room = partyRoom("ABCD", [{ p: "0eb5362a-1111", n: "A" }, { p: "9d686211-2222", n: "B" }, { p: "c3216a00-3333", n: "C" }], 0, {});
  handle(room, room.host, { type: "start" });
  assert.equal(room.phase, "play");
});
