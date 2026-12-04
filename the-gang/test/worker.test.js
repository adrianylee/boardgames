import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, join, act} from '../src/engine.js';
import {Room} from '../src/worker.js';

function context(record) {
  const values = new Map([['room', structuredClone(record)]]);
  const sockets = record.state.players.map(player => ({messages: [], readyState: 1, deserializeAttachment: () => ({id: player.id}), send(message) { this.messages.push(JSON.parse(message)); }}));
  const ctx = {
    storage: {async get(key) { return structuredClone(values.get(key)); }, async put(key, value) { values.set(key, structuredClone(value)); }, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {}},
    getWebSockets: () => sockets,
    setWebSocketAutoResponse() {},
    blockConcurrencyWhile(callback) { this.initialized = callback(); },
    values, sockets,
  };
  return ctx;
}

test('Durable Object persists valid game transitions, resumes spent tools, and projects each seat privately', async () => {
  globalThis.WebSocketRequestResponsePair = class { constructor(request, response) { this.request = request; this.response = response; } };
  const state = createRoom('TEST', 'Host', 'p0'); join(state, 'Second', 'p1'); join(state, 'Third', 'p2');
  act(state, 'p0', {type: 'configure', config: {tools: true, toolDeck: Array(10).fill('goggles')}});
  const ctx = context({state, sessions: {}, chat: [], emptyAt: null});
  const room = new Room(ctx, {}); await ctx.initialized;
  await room.webSocketMessage(ctx.sockets[0], JSON.stringify({type:'start'}));
  assert.equal(ctx.values.get('room').state.phase, 'prepare');
  const card = room.s.players[0].pocket[0].id;
  await room.webSocketMessage(ctx.sockets[0], JSON.stringify({type:'goggles',card}));
  assert.equal(ctx.values.get('room').state.players[0].toolUsed, true);
  const hostFrame = JSON.parse(room.frame('p0'));
  const secondFrame = JSON.parse(room.frame('p1'));
  assert.equal(hostFrame.state.players[0].pocket.length, 2);
  assert.equal(secondFrame.state.players[0].pocket, undefined);
  assert.equal(secondFrame.state.publicCards[0].card.id, card);
  assert.equal(secondFrame.state.deck, undefined);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(ctx.values.get('room'))));

  const resumed = new Room(ctx, {}); await ctx.initialized;
  const before = structuredClone(resumed.s);
  await resumed.webSocketMessage(ctx.sockets[0], JSON.stringify({type:'goggles',card}));
  assert.match(ctx.sockets[0].messages.at(-1).message, /already/);
  assert.deepEqual(resumed.s, before);
  assert.deepEqual(ctx.values.get('room').state, before);
  delete globalThis.WebSocketRequestResponsePair;
});
