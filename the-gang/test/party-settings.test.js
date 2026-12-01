import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, join, act, view} from '../src/engine.js';
import {autoStart} from '../../shared/party/server.js';
import party from '../party.json' with {type: 'json'};
import {Room} from '../src/worker.js';

const roster = n => Array.from({length: n}, (_, i) => ({p: `p${i}`, n: `Crew ${i}`, c: {}}));
const ticket = (o, n = 4) => ({m: 'm1', g: 'the-gang', c: 'ABCD', r: roster(n), b: 0, o, a: true});

async function seat(o, n) {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const written = {};
  const room = new Room({
    storage: {async get() {}, async put(k, v) { written[k] = v; }, async setAlarm() {}},
    getWebSockets: () => [], setWebSocketAutoResponse() {}, blockConcurrencyWhile(f) { this.ready = f(); },
  }, {});
  await room.ctx.ready;
  await room.fetch(new Request('https://x/api/ABCD/party', {method: 'POST', body: JSON.stringify({...ticket(o, n), you: 'p0'})}));
  return room.record.state;
}

test('party.json defaults match the engine defaults', async () => {
  const s = await seat({});
  const cfg = view(s, 'p0').config;
  for (const o of party.options) assert.equal(String(cfg[o.key]), String(o.default), o.key);
  assert.equal(party.setup, false);
});

test('every hub option reaches the table and the game starts by itself', async () => {
  const s = await seat({mode: 'advanced', poker: 'omaha', dealer: '2', exitVariant: 'mastermind', stackOrder: 'shuffled', morePlayers: false, jokers: true, tools: true, vaults: true});
  assert.deepEqual({...s.config, toolDeck: undefined, toolInventorySource: undefined}, {morePlayers: false, jokers: true, tools: true, vaults: true, mode: 'advanced', stackOrder: 'shuffled', exitVariant: 'mastermind', dealer: 2, poker: 'omaha', toolDeck: undefined, toolInventorySource: undefined});
  const record = {state: s, party: {auto: true}};
  autoStart(record, ['p0', 'p1', 'p2', 'p3'], act);
  assert.notEqual(record.state.phase, 'lobby');
  assert.equal(record.state.players.every(p => p.tool), true, 'tools were dealt');
  assert.equal(record.state.vaultDeck.length, 5, 'vault deck built');
  assert.equal(record.state.mode.specialistStack.length > 0, true, 'advanced mode set up its specialist stack');
  assert.equal(record.state.players[0].pocket.length >= 4, true, 'omaha deals four or more pocket cards');
  assert.equal(view(record.state, 'p0').config.mode, 'advanced');
});

test('a table of seven or more gets More Players switched on', async () => {
  const s = await seat({}, 7);
  assert.equal(s.config.morePlayers, true);
  const record = {state: s, party: {auto: true}};
  autoStart(record, s.players.map(p => p.id), act);
  assert.notEqual(record.state.phase, 'lobby');
});
