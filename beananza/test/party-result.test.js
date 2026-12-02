import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,act,result} from '../src/engine.js';
import {settleVotes} from '../src/table-controls.js';
import worker,{BeanRoom} from '../src/worker.js';
import {sign,verify} from '../../shared/party/server.js';
const members=n=>Array.from({length:n},(_,i)=>({id:`p${i}`,name:`Player ${i}`}));
const field=(type,n)=>Array.from({length:n},(_,i)=>({type,id:`${type}-x${i}`}));

test('result is null mid-game and follows the final ranking once the last deck pass ends',()=>{
  let g=newGame(members(4),{mode:'base',seats:4},1,()=>0.5);
  assert.equal(result(null),null);assert.equal(result(g),null);
  g.phase='draw';g.active=1;g.exhaustions=2;g.deck=[{type:'red',id:'last'}];
  g.players.forEach(p=>{p.fields=p.fields.map(()=>[]);});
  g.players[3].fields[0]=field('blue',10);g.players[0].fields[0]=field('blue',6);
  g=act(g,'p1',{type:'drawOne'});
  assert.equal(g.phase,'finished');
  const r=result(g);
  assert.deepEqual(r,{kind:'versus',mode:null,sides:g.ranking.map((x,i)=>({players:[x.id],place:i+1})),scores:Object.fromEntries(g.players.map(p=>[p.id,p.coins.length]))});
  assert.deepEqual(r.sides.slice(0,2),[{players:['p3'],place:1},{players:['p0'],place:2}]);
  assert.equal(r.sides[0].players[0],g.winner);
});

test('expansion games rank separately; an agreed draw reports nothing',()=>{
  const g=newGame(members(6),{mode:'expanded',seats:6},0,()=>0.5);
  g.phase='finished';g.ranking=g.players.map(p=>({id:p.id,score:0,distance:0}));
  assert.equal(result(g).mode,'expanded');
  const room={players:members(3),game:newGame(members(3),{mode:'base',seats:3},0,()=>0.5),votes:{skip:[],draw:['p0','p1'],plantSkip:{}}};
  assert(settleVotes(room,new Set(['p0','p1','p2']),()=>0.5,Date.now()));
  assert.equal(room.game.outcome,'agreed-draw');
  assert.equal(result(room.game),null);
});

test('a lobby ticket seats the roster, refuses ordinary joins and reports the finished game once',async()=>{
  const reports=[],rooms=new Map();
  const env={PARTY_SECRET:'test-key',PLATFORM:{fetch:async(url,init)=>{reports.push(JSON.parse(init.body).token);return new Response('{}');}},
    ROOMS:{idFromName:s=>s,get:code=>({fetch:async req=>{
      if(!rooms.has(code)){
        const values=new Map(),storage={async get(k){return structuredClone(values.get(k));},async put(k,v){values.set(k,structuredClone(v));},async setAlarm(){},async deleteAll(){values.clear();}};
        const ctx={storage,getWebSockets:()=>[],blockConcurrencyWhile(fn){this.ready=fn();}};
        rooms.set(code,{room:new BeanRoom(ctx,env),ctx});
      }
      const e=rooms.get(code);await e.ctx.ready;return e.room.fetch(req);
    }})}};
  const req=async(path,b,token)=>{const r=await worker.fetch(new Request('http://localhost:8787'+path,{method:b===undefined?'GET':'POST',headers:token?{Authorization:`Bearer ${token}`}:{},body:b===undefined?undefined:JSON.stringify(b)}),env);return {status:r.status,...await r.json()};};
  const roster=[{p:'u1',n:'Ann'},{p:'u2',n:'Bo'},{p:'u3',n:'Cy'}];
  const seat=async you=>req('/api/party/seat',{token:await sign('test-key',{c:'BEAN',m:'match-1',g:'beananza',a:false,r:roster,you,exp:Date.now()+60000})});
  const seats=[];for(const p of roster)seats.push(await seat(p.p));
  assert.deepEqual(seats.map(s=>s.status),[200,200,200]);
  assert.equal(seats[0].state.host,'u1');assert.deepEqual(seats[0].state.players.map(p=>p.name),['Ann','Bo','Cy']);
  assert.equal((await req('/api/rooms/BEAN/join',{name:'Dee'})).status,403);
  assert.equal((await req('/api/party/seat',{token:'forged.ticket'})).status,400);
  const rev=(await req('/api/rooms/BEAN/state',undefined,seats[0].token)).state.revision;
  const started=await req('/api/rooms/BEAN/action',{revision:rev,id:'s',action:{type:'start'}},seats[0].token);
  assert.equal(started.status,200);
  const finals=async()=>(await Promise.all(reports.map(t=>verify('test-key',t)))).filter(r=>r.result);
  assert.equal((await finals()).length,0);
  const live=rooms.get('BEAN').room.room,g=live.game;
  g.phase='draw';g.exhaustions=2;g.deck=[{type:'red',id:'last'}];g.players.forEach(p=>{p.fields=p.fields.map(()=>[]);});
  const active=seats.find(s=>s.state.you===g.players[g.active].id);
  const done=await req('/api/rooms/BEAN/action',{revision:live.revision,id:'d',action:{type:'drawOne'}},active.token);
  assert.equal(done.status,200);assert.equal(done.state.game.phase,'finished');
  assert.equal((await finals()).length,1);
  const report=(await finals())[0];
  assert.equal(report.match,'match-1');assert.equal(report.seq,0);
  assert.deepEqual(report.result.sides.map(s=>s.players[0]).sort(),['u1','u2','u3']);
  assert.equal(report.result.sides.find(s=>s.place===1).players[0],done.state.game.winner);
});
