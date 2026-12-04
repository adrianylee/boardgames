import { RoomStore } from "../../shared/party/room-store.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,result} from '../src/engine.js';
import {Room} from '../src/worker.js';
import {verify} from '../../shared/party/server.js';

function room(n=5){const s=createRoom('TEST','Player 1','p0');for(let i=1;i<n;i++)join(s,`Player ${i+1}`,`p${i}`);return s;}
const lead=s=>s.players[s.leader].id;
const ids=(s,team)=>s.players.filter(p=>p.team===team).map(p=>p.id);
test('party result puts the winning team first and the other team second',()=>{
 const s=room();assert.equal(result(s),null);act(s,'p0',{type:'start'});assert.equal(result(s),null);
 for(let r=0;r<5;r++){act(s,lead(s),{type:'propose',team:['p0','p1']});for(const p of s.players)act(s,p.id,{type:'vote',approve:false});if(s.phase!=='over')assert.equal(result(s),null);}
 assert.equal(s.winner,'evil');
 assert.deepEqual(result(s),{kind:'versus',mode:null,sides:[{players:ids(s,'evil'),place:1},{players:ids(s,'good'),place:2}]});
 act(s,'p0',{type:'restart'});assert.equal(result(s),null);
});
test('Merlin escaping the Assassin ranks Good first',()=>{
 const s=room();act(s,'p0',{type:'start'});s.phase='assassination';const a=s.players.find(p=>p.assassin),wrong=s.players.find(p=>p.role!=='merlin'&&p.id!==a.id);
 act(s,a.id,{type:'assassinate',merlin:wrong.id});assert.equal(s.winner,'good');
 assert.deepEqual(result(s).sides,[{players:ids(s,'good'),place:1},{players:ids(s,'evil'),place:2}]);
});
test('party seat builds the council from the roster and reports the finished game once',async()=>{
 const reports=[],online=[];const r=Object.create(Room.prototype);r.rate=new Map();
 r.ctx={getWebSockets:()=>online.map(id=>({readyState:1,deserializeAttachment:()=>({id}),send(){}})),storage:{put:async()=>{},setAlarm:async()=>{},getAlarm:async()=>null,deleteAlarm:async()=>{}}};
 r.env={PARTY_SECRET:'k',PLATFORM:{fetch:async(_,init)=>{reports.push(JSON.parse(init.body).token);return new Response('{}');}}};
 r.rooms = new RoomStore(r.ctx.storage, r.env ?? {});
  const roster=['u1','u2','u3','u4','u5'].map((p,i)=>({n:`P${i}`,p}));
 const seat=await(await r.fetch(new Request('https://x/api/ABCD/party',{method:'POST',body:JSON.stringify({m:'m1',g:'avalon',c:'ABCD',a:false,you:'u3',r:roster})}))).json();
 assert.deepEqual([seat.code,seat.id,r.s.host,r.s.players.length],['ABCD','u3','u1',5]);
 assert.equal((await r.fetch(new Request('https://x/api/ABCD/join',{method:'POST',body:JSON.stringify({name:'Zed'})}))).status,403);
 online.push('u1','u2','u3','u4','u5');await r.persist();assert.equal(r.s.phase,'lobby','a setup ticket leaves Start to the host');
 act(r.s,'u1',{type:'start'});
 for(let i=0;i<5;i++){act(r.s,lead(r.s),{type:'propose',team:['u1','u2']});for(const p of r.s.players)act(r.s,p.id,{type:'vote',approve:false});}
 await r.persist();await r.persist();const results=[];for(const t of reports){const p=await verify('k',t);if(p.result)results.push(p);}assert.equal(results.length,1,'the table also reported open and begun');
 assert.deepEqual(results[0].result,result(r.s));
});
