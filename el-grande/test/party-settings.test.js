import { RoomStore } from "../../shared/party/room-store.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/worker.js';
import { COLORS, partyRoom, frame, handle } from '../src/room.js';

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

const makeRoom = () => {
  const online = [], sent = [];
  const r = Object.create(Room.prototype);
   r.rate = new Map(); r.cheer = { n: 0, at: 0, by: new Map() };
  r.ctx = { getWebSockets: () => online.map((id) => ({ readyState: 1, deserializeAttachment: () => ({ id }), send() {} })), storage: { put: async () => {}, setAlarm: async () => {}, getAlarm: async () => null, deleteAlarm: async () => {} } };
  r.env = {};
  r.rooms = new RoomStore(r.ctx.storage, r.env ?? {});
  return { r, online, outbox: () => r.record.party.outbox.map((o) => o.table) };
};
const open = (r, ticket) => r.fetch(new Request('https://x/api/ABCD/party', { method: 'POST', body: JSON.stringify(ticket) }));
const base = { m: 'm1', g: 'el-grande', c: 'ABCD', a: false, r: roster, b: 1, o: { shortGame: true, mergeStacks: true } };
const everyone = [...roster, { p: 'u3', n: 'Cy', c: {} }];

test('the table opens on its setup screen with the hub settings and the lobby bot, and the host starts it', async () => {
  const { r, online } = makeRoom();
  await open(r, { ...base, you: 'u1' });
  online.push('u1', 'u2');
  await r.persist();
  assert.equal(r.room.phase, 'lobby', 'waits for the host even with everyone online');
  assert.equal(r.room.seats.filter((s) => s.bot).length, 1);
  handle(r.room, 'u1', { type: 'start' });
  assert.equal(r.room.phase, 'play');
  const g = r.room.game;
  assert.equal(g.players.length, 3);
  assert.deepEqual(g.roundSchedule, [2, 3, 5, 6, 8, 9], 'short game plays six rounds');
  assert.equal(g.decks.length, 4, 'two card stacks were merged');
  assert.ok(g.players.some((p) => p.id === r.room.seats.find((s) => s.bot).id), 'the bot plays');
});

test('a latecomer is seated while the table is in setup, a full table refuses, and Start closes the door', async () => {
  const { r, online, outbox } = makeRoom();
  await open(r, { ...base, b: 0, you: 'u1' });
  assert.equal((await open(r, { ...base, b: 0, r: everyone, you: 'u3' })).status, 200);
  assert.deepEqual(r.room.seats.map((s) => s.id), ['u1', 'u2', 'u3']);
  assert.equal(new Set(r.room.seats.map((s) => s.color)).size, 3);
  assert.equal((await open(r, { ...base, b: 0, r: [...everyone, { p: 'u4', n: 'Di', c: {} }], you: 'u4' })).status, 403, 'the table was sized to three');
  handle(r.room, 'u1', { type: 'settings', seats: 4 });
  assert.equal((await open(r, { ...base, b: 0, r: [...everyone, { p: 'u4', n: 'Di', c: {} }], you: 'u4' })).status, 200);
  assert.equal(r.room.seats.length, 4);
  online.push('u1');
  handle(r.room, 'u1', { type: 'start' });
  await r.persist();
  await r.persist();
  assert.equal((await open(r, { ...base, b: 0, r: [...everyone, { p: 'u5', n: 'Eve', c: {} }], you: 'u5' })).status, 403);
  assert.deepEqual(outbox(), ['open', 'full', 'begun']);
});

test("a lobby table starts with the hub's player ids, which can begin with a digit", async () => {
  const { partyRoom, handle } = await import("../src/room.js");
  const room = partyRoom("ABCD", [{ p: "0eb5362a-1111", n: "A" }, { p: "9d686211-2222", n: "B" }, { p: "c3216a00-3333", n: "C" }], 0, {});
  handle(room, room.host, { type: "start" });
  assert.equal(room.phase, "play");
});
