import { RoomStore } from "../../shared/party/room-store.js";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../src/worker.js';
import {createRoom, join} from '../src/engine.js';

function worker() {
  const sent = [];
  const socket = {readyState:1,deserializeAttachment:() => ({id:'host'}),send:message => sent.push(JSON.parse(message))};
  const room = Object.create(Room.prototype);
  let persisted;
  room.ctx = {
    getWebSockets:() => [socket],
    storage:{put:async (_,value) => { persisted = structuredClone(value); },setAlarm:async()=>{},getAlarm:async()=>null,deleteAlarm:async()=>{}},
  };
  room.rooms = new RoomStore(room.ctx.storage, room.env ?? {});
  room.record = {state:createRoom('TEST','Host','host'),sessions:{},chat:[]};
  room.rate = new Map();
  return {room,socket,sent,stored:() => persisted};
}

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
