import { RoomStore } from "../../shared/party/room-store.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../src/worker.js';
import {createRoom,join} from '../src/engine.js';

function worker(){
 const sent=[];const socket={readyState:1,deserializeAttachment:()=>({id:'p0'}),send:message=>sent.push(JSON.parse(message))};
 const room=Object.create(Room.prototype);let persisted;
 room.ctx={getWebSockets:()=>[socket],storage:{put:async(_,value)=>{persisted=structuredClone(value);},setAlarm:async()=>{},getAlarm:async()=>null,deleteAlarm:async()=>{}}};
 room.rooms = new RoomStore(room.ctx.storage, room.env ?? {});
  room.record={state:createRoom('TEST','Host','p0'),sessions:{},chat:[]};room.rate=new Map();
 return {room,socket,sent,stored:()=>persisted};
}
test('Worker persists lobby settings and legal commands, preserving private projections after reload',async()=>{
 const {room,socket,sent,stored}=worker();for(let i=1;i<7;i++)join(room.s,`Player ${i}`,`p${i}`);
 await room.webSocketMessage(socket,JSON.stringify({type:'configure',roles:['sorcerers'],modules:['excalibur']}));
 assert.deepEqual(stored().state.config.roles,['sorcerers']);
 await room.webSocketMessage(socket,JSON.stringify({type:'start'}));assert.equal(room.s.phase,'team');
 const id=room.s.players[room.s.leader].id;await room.webSocketMessage({...socket,deserializeAttachment:()=>({id})},JSON.stringify({type:'propose',team:['p0','p1'],excalibur:id==='p0'?'p1':'p0'}));
 assert.equal(stored().state.phase,'vote');assert.equal(sent.some(message=>message.type==='error'),false);
 const second=worker();second.room.record=JSON.parse(JSON.stringify(stored()));assert.deepEqual(JSON.parse(second.room.frame('p0')),JSON.parse(room.frame('p0')));
 const projected=sent.at(-1).state;assert.equal(projected.cards,undefined);assert.equal(projected.plotDeck,undefined);assert(projected.players.every(p=>p.role===null&&p.team===null));
});
test('Worker refuses illegal commands without changing or persisting game state',async()=>{
 const {room,socket,sent,stored}=worker();const before=structuredClone(room.record);
 await room.webSocketMessage(socket,JSON.stringify({type:'quest',card:'fail'}));
 assert.equal(sent.at(-1).type,'error');assert.deepEqual(room.record,before);assert.equal(stored(),undefined);
});
test('Worker authenticates reloaded seat tokens and denies unknown resume tokens',async()=>{
 const {room}=worker();const digest=token=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)).then(buffer=>Array.from(new Uint8Array(buffer),v=>v.toString(16).padStart(2,'0')).join(''));
 room.record.sessions[await digest('known-token')]='p0';
 const allowed=await room.fetch(new Request('http://table.test/api/TEST/resume',{method:'POST',body:JSON.stringify({token:'known-token'})}));assert.equal(allowed.status,200);assert.equal((await allowed.json()).id,'p0');
 const denied=await room.fetch(new Request('http://table.test/api/TEST/resume',{method:'POST',body:JSON.stringify({token:'unknown-token'})}));assert.equal(denied.status,403);
});
