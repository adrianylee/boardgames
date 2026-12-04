import test from 'node:test';
import assert from 'node:assert/strict';
import {act, view} from '../src/engine.js';
import {autoStart} from '../../shared/party/server.js';
import party from '../party.json' with {type: 'json'};
import {Room} from '../src/worker.js';

const person = i => ({p: `p${i}`, n: `Crew ${i}`, c: {}});
const roster = n => Array.from({length: n}, (_, i) => person(i));
const ticket = (o, n = 4, you = 'p0', r = roster(n)) => ({m: 'm1', g: 'the-gang', c: 'ABCD', r, b: 0, o, a: false, you});

function newRoom() {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const room = new Room({
    storage: {async get() {}, async put() {}, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {}},
    getWebSockets: () => [], setWebSocketAutoResponse() {}, blockConcurrencyWhile(f) { this.ready = f(); },
  }, {});
  return room;
}
async function open(room, t) {
  await room.ctx.ready;
  return room.fetch(new Request('https://x/api/ABCD/party', {method: 'POST', body: JSON.stringify(t)}));
}
async function seat(o, n) {
  const room = newRoom();
  await open(room, ticket(o, n));
  return room;
}

test('party.json defaults match the engine defaults', async () => {
  const cfg = view((await seat({})).record.state, 'p0').config;
  for (const o of party.options) assert.equal(String(cfg[o.key]), String(o.default), o.key);
});

test('every hub option reaches a table that waits for the host\'s own Start, and guests see them all', async () => {
  const room = await seat({mode: 'advanced', poker: 'omaha', dealer: '2', exitVariant: 'mastermind', stackOrder: 'shuffled', morePlayers: false, jokers: true, tools: true, vaults: true});
  const s = room.record.state;
  assert.deepEqual({...s.config, toolDeck: undefined, toolInventorySource: undefined}, {morePlayers: false, jokers: true, tools: true, vaults: true, mode: 'advanced', stackOrder: 'shuffled', exitVariant: 'mastermind', dealer: 2, poker: 'omaha', toolDeck: undefined, toolInventorySource: undefined});
  autoStart(room.record, ['p0', 'p1', 'p2', 'p3'], act);
  assert.equal(s.phase, 'lobby', 'a setup table does not auto-start');
  assert.deepEqual(view(s, 'p1').config, view(s, 'p0').config);
  assert.throws(() => act(s, 'p1', {type: 'configure', config: {jokers: false}}), /host/);
  act(s, 'p0', {type: 'start'});
  assert.equal(s.players.every(p => p.tool), true, 'tools were dealt');
  assert.equal(s.vaultDeck.length, 5, 'vault deck built');
  assert.equal(s.mode.specialistStack.length > 0, true, 'advanced mode set up its specialist stack');
  assert.equal(Math.max(...s.players.map(p => p.pocket.length)), 4, 'omaha deals four pocket cards (an advanced-mode card can take one away)');
});

test('configure works at a table smaller than the three crew a shift needs, and Start still insists on them', async () => {
  const room = await seat({mode: 'professional'}, 1);
  assert.equal(room.record.state.config.mode, 'professional');
  assert.throws(() => act(room.record.state, 'p0', {type: 'start'}), /three players/);
});

test('latecomers are seated during setup, and crossing six switches More Players on', async () => {
  const room = await seat({}, 6);
  assert.equal(room.record.state.config.morePlayers, false);
  const r = roster(7);
  assert.equal((await open(room, ticket({}, 7, 'p6', r))).status, 200);
  assert.equal(room.record.state.players.length, 7);
  assert.equal(room.record.state.config.morePlayers, true);
  act(room.record.state, 'p0', {type: 'start'});
  assert.notEqual(room.record.state.phase, 'lobby');
});

test('a table of seven or more opens with More Players on', async () => {
  assert.equal((await seat({}, 7)).record.state.config.morePlayers, true);
});

test('the table holds ten, refuses the eleventh, and reports open, full and begun once each', async () => {
  const room = await seat({}, 9);
  assert.equal((await open(room, ticket({}, 10, 'p9'))).status, 200);
  assert.equal((await open(room, ticket({}, 11, 'p10'))).status, 403);
  const start = room.record.state;
  act(start, 'p0', {type: 'start'});
  assert.equal((await open(room, ticket({}, 12, 'p11'))).status, 403);
  await room.persist();
  await room.persist();
  assert.deepEqual(room.record.party.outbox.map(x => x.table), ['open', 'full', 'begun']);
});
