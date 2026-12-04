import { RoomStore } from "../../shared/party/room-store.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,waitingOn,result} from '../src/engine.js';
import {Room} from '../src/worker.js';
import {verify} from '../../shared/party/server.js';

function play(s){let steps=0;while(s.phase!=='over'&&steps++<1500){const id=waitingOn(s),p=s.players.find(p=>p.id===id);let cmd;if(s.phase==='offer')cmd={type:'offer',card:p.hand[0].id};else if(s.phase==='price')cmd={type:'price',amount:0};else if(s.phase==='hidden')cmd={type:'bid',amount:Math.min(3,p.cash)};else cmd={type:'pass'};act(s,id,cmd);if(s.phase!=='over')assert.equal(result(s),null);}}
test('party result ranks every collector by final money, ties sharing a place',()=>{
 const s=createRoom('TEST','A','p0');join(s,'B','p1');join(s,'C','p2');join(s,'D','p3');assert.equal(result(s),null);
 act(s,'p0',{type:'start'});play(s);assert.equal(s.phase,'over');
 s.players.forEach((p,i)=>p.cash=[90,120,90,120][i]);s.winners=['p1','p3'];
 assert.deepEqual(result(s),{kind:'versus',mode:null,sides:[{players:['p0'],place:3},{players:['p1'],place:1},{players:['p2'],place:3},{players:['p3'],place:1}],scores:{p0:90,p1:120,p2:90,p3:120}});
 act(s,'p0',{type:'restart'});assert.equal(result(s),null);
});
test('party seat builds the table from the roster, auto-starts, and reports the finished game once',async()=>{
 const reports=[],online=[];const r=Object.create(Room.prototype);r.rate=new Map();
 r.ctx={getWebSockets:()=>online.map(id=>({readyState:1,deserializeAttachment:()=>({id}),send(){}})),storage:{put:async()=>{},setAlarm:async()=>{},getAlarm:async()=>null,deleteAlarm:async()=>{}}};
 r.env={PARTY_SECRET:'k',PLATFORM:{fetch:async(_,init)=>{reports.push(JSON.parse(init.body).token);return new Response('{}');}}};
 r.rooms = new RoomStore(r.ctx.storage, r.env ?? {});
  const t={m:'m1',g:'modern-art',c:'ABCD',a:true,you:'u2',r:[{n:'Ann',p:'u1'},{n:'Ben',p:'u2'},{n:'Cy',p:'u3'}]};
 const seat=await(await r.fetch(new Request('https://x/api/ABCD/party',{method:'POST',body:JSON.stringify(t)}))).json();
 assert.deepEqual([seat.code,seat.id,r.s.host,r.s.phase],['ABCD','u2','u1','lobby']);
 assert.equal((await r.fetch(new Request('https://x/api/ABCD/join',{method:'POST',body:JSON.stringify({name:'Zed'})}))).status,403);
 online.push('u1','u2','u3');await r.persist();assert.equal(r.s.phase,'offer');
 play(r.s);await r.persist();await r.persist();assert.equal(reports.length,1);
 const payload=await verify('k',reports[0]);assert.equal(payload.match,'m1');assert.deepEqual(payload.result,result(r.s));
});
