import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../src/worker.js';
import {createRoom, join} from '../src/engine.js';
import {PROVISIONAL_DECK} from '../src/deck.js';

function worker() {
  const sent = [];
  const socket = {readyState:1,deserializeAttachment:() => ({id:'host'}),send:message => sent.push(JSON.parse(message))};
  const room = Object.create(Room.prototype);
  let persisted;
  room.ctx = {
    getWebSockets:() => [socket],
    storage:{put:async (_,value) => { persisted = structuredClone(value); },setAlarm:async () => {}},
  };
  room.record = {state:createRoom('TEST','Host','host'),sessions:{},chat:[]};
  room.rate = new Map();
  return {room,socket,sent,stored:() => persisted};
}

test('the Worker accepts and persists a full 40-card inventory, not just short local commands',async () => {
  const {room,socket,sent,stored} = worker();
  const message = JSON.stringify({type:'configure',deck:PROVISIONAL_DECK});
  assert(message.length > 2000 && message.length < 8192);
  await room.webSocketMessage(socket,message);
  assert.equal(sent.some(m => m.type === 'error'),false);
  assert.deepEqual(stored().state.deckManifest,PROVISIONAL_DECK);
  assert.equal(stored().state.provisional,false);
  assert.equal(sent.at(-1).state.provisional,false);
  assert.equal(sent.at(-1).state.deckManifest,undefined);
});
test('Worker rejects an oversized import without persisting or changing the table',async () => {
  const {room,socket,sent,stored} = worker();
  const before = structuredClone(room.record);
  await room.webSocketMessage(socket,' '.repeat(8193));
  assert.match(sent.at(-1).message,/too large/i);
  assert.deepEqual(room.record,before);
  assert.equal(stored(),undefined);
});
test('Worker persists legal moves and a stored game resumes with the same private view',async () => {
  const {room,socket,sent,stored} = worker();
  join(room.s,'Other','other');
  await room.webSocketMessage(socket,JSON.stringify({type:'start'}));
  const current = room.s.players[room.s.turn.seat].id;
  const actingSocket = {...socket,deserializeAttachment:() => ({id:current})};
  await room.webSocketMessage(actingSocket,JSON.stringify({type:'rotate'}));
  const saved = stored();
  const second = worker();
  second.room.record = JSON.parse(JSON.stringify(saved));
  assert.deepEqual(JSON.parse(second.room.frame('host')),JSON.parse(room.frame('host')));
  assert.equal(sent.at(-1).state.players.find(p => p.id === 'other').hand,undefined);
});
