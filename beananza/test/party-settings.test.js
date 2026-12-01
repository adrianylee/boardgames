import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{BeanRoom} from '../src/worker.js';
import {sign} from '../../shared/party/server.js';

function table(online) {
  const rooms=new Map(),env={PARTY_SECRET:'test-key',ROOMS:{idFromName:s=>s,get:code=>({fetch:async req=>{
    if(!rooms.has(code)){
      const values=new Map(),storage={async get(k){return structuredClone(values.get(k));},async put(k,v){values.set(k,structuredClone(v));},async setAlarm(){},async deleteAll(){values.clear();}};
      const ctx={storage,getWebSockets:()=>[...online].map(pid=>({readyState:1,deserializeAttachment:()=>({pid,seen:Date.now()}),send(){}})),blockConcurrencyWhile(fn){this.ready=fn();}};
      rooms.set(code,{room:new BeanRoom(ctx,env),ctx});
    }
    const e=rooms.get(code);await e.ctx.ready;return e.room.fetch(req);
  }})}};
  const seat=async(roster,you,extra)=>{
    const token=await sign('test-key',{c:'BEAN',m:'m1',g:'beananza',a:true,r:roster,you,exp:Date.now()+60000,...extra});
    return worker.fetch(new Request('https://bean.example/api/party/seat',{method:'POST',body:JSON.stringify({token})}),env);
  };
  return {rooms,seat};
}
const roster=[{p:'u1',n:'Ann',c:{color:'#d15da7'}},{p:'u2',n:'Bo',c:{color:'#db596b'}},{p:'u3',n:'Cy',c:{color:'#249b80'}},{p:'u4',n:'Di',c:{}}];

test('the hub lobby mode and bean colours reach the table, which then starts by itself',async()=>{
  const online=new Set(),{rooms,seat}=table(online);
  for(const p of roster)assert.equal((await seat(roster,p.p,{o:{mode:'expanded'}})).status,200);
  const room=rooms.get('BEAN').room;
  assert.equal(room.room.settings.mode,'expanded','the hub choice wins over the base default');
  assert.equal(room.room.settings.seats,4);
  const colors=room.room.players.map(p=>p.color);
  assert.deepEqual(colors.slice(0,3),['#d15da7','#db596b','#249b80'],'picked colours win over random seating');
  assert.equal(new Set(colors).size,4);
  assert.equal(room.room.game,null,'waits until everyone has the table open');
  online.add('u1');online.add('u2');online.add('u3');await room.updatePresence();
  assert.equal(room.room.game,null);
  online.add('u4');await room.updatePresence();
  assert.equal(room.room.game.mode,'expanded','the game opened with the chosen mode');
  assert.equal(room.room.game.players.length,4);
  assert.equal(room.room.game.players[0].hand.length>0||room.room.game.players.some(p=>p.hand.length===5),true);
});

test('without options a small table plays the base game and a big one the expansion',async()=>{
  const {rooms,seat}=table(new Set());
  await seat(roster.slice(0,3),'u1',{o:{}});
  assert.equal(rooms.get('BEAN').room.room.settings.mode,'base');
  const six=Array.from({length:6},(_,i)=>({p:'x'+i,n:'P'+i,c:{}})),other=table(new Set());
  await other.seat(six,'x0',{c:'BEAN',o:{mode:'base'}});
  assert.equal(other.rooms.get('BEAN').room.room.settings.mode,'expanded');
});
