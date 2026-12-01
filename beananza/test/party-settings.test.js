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

const full=[...roster,{p:'u5',n:'Ed',c:{}},{p:'u6',n:'Flo',c:{}},{p:'u7',n:'Gus',c:{}}];
test('the hub lobby mode and bean colours reach a setup table, which waits for its own Start',async()=>{
  const online=new Set(),{rooms,seat}=table(online);
  for(const p of roster)assert.equal((await seat(roster,p.p,{a:false,o:{mode:'expanded'}})).status,200);
  const room=rooms.get('BEAN').room;
  assert.equal(room.room.settings.mode,'expanded','the hub choice wins over the base default');
  assert.equal(room.room.settings.seats,4);
  const colors=room.room.players.map(p=>p.color);
  assert.deepEqual(colors.slice(0,3),['#d15da7','#db596b','#249b80'],'picked colours win over random seating');
  assert.equal(new Set(colors).size,4);
  for(const p of roster)online.add(p.p);await room.updatePresence();
  assert.equal(room.room.game,null,'a setup table does not start by itself');
});

test('a lobby table that starts by itself still does, once everyone has the table open',async()=>{
  const online=new Set(),{rooms,seat}=table(online);
  for(const p of roster)await seat(roster,p.p,{a:true,o:{mode:'expanded'}});
  const room=rooms.get('BEAN').room;
  online.add('u1');online.add('u2');online.add('u3');await room.updatePresence();
  assert.equal(room.room.game,null);
  online.add('u4');await room.updatePresence();
  assert.equal(room.room.game.mode,'expanded');
  assert.equal(room.room.game.players.length,4);
});

test('latecomers take the next seat during setup; six players need the expansion; a full table and a begun game refuse',async()=>{
  const {rooms,seat}=table(new Set());
  const five=roster.concat({p:'u5',n:'Ed',c:{}});
  for(const p of roster.slice(0,3))await seat(roster.slice(0,3),p.p,{a:false,o:{mode:'base'}});
  const room=rooms.get('BEAN').room;
  assert.equal((await seat(roster.slice(0,4),'u4',{a:false})).status,200);
  assert.equal(room.room.players.length,4);assert.equal(room.room.settings.seats,4);assert.equal(room.room.settings.mode,'base');
  assert.equal((await seat(five,'u5',{a:false})).status,200);
  assert.equal(room.room.settings.mode,'base');
  assert.equal((await seat(full.slice(0,6),'u6',{a:false})).status,200);
  assert.equal(room.room.settings.mode,'expanded','a sixth player forces the expansion');
  assert.equal(room.room.settings.seats,6);
  assert.equal(room.room.party.table,'open');
  assert.equal((await seat(full,'u7',{a:false})).status,200);
  assert.equal(room.room.party.table,'full');
  const nine=full.concat({p:'u8',n:'Hal',c:{}});
  const refused=await seat(nine,'u8',{a:false});
  assert.equal(refused.status,403);assert.equal(room.room.players.length,7);
  assert.equal((await seat(full,'u3',{a:false})).status,200,'a seated player can always reclaim a seat');
});

test('after the host starts, a late ticket is refused and the hub is told once that the table began',async()=>{
  const {rooms,seat}=table(new Set());
  for(const p of roster.slice(0,3))await seat(roster.slice(0,3),p.p,{a:false});
  const room=rooms.get('BEAN').room;
  const hostSeat=await (await seat(roster.slice(0,3),'u1',{a:false})).json();
  const start=await room.fetch(new Request('https://bean.example/api/rooms/BEAN/action',{method:'POST',headers:{Authorization:'Bearer '+hostSeat.token},body:JSON.stringify({id:'start-1',revision:room.room.revision,action:{type:'start'}})}));
  assert.equal(start.status,200);
  assert.ok(room.room.game);assert.equal(room.room.game.players.length,3);
  const late=await seat(roster.slice(0,4),'u4',{a:false});
  assert.equal(late.status,403);assert.equal(room.room.players.length,3);
  const begun=room.room.party.outbox.filter(x=>x.table==='begun');
  assert.equal(begun.length,1);
  assert.equal(room.room.party.table,'begun');
});

test('without options a small table plays the base game and a big one the expansion',async()=>{
  const {rooms,seat}=table(new Set());
  await seat(roster.slice(0,3),'u1',{o:{}});
  assert.equal(rooms.get('BEAN').room.room.settings.mode,'base');
  const six=Array.from({length:6},(_,i)=>({p:'x'+i,n:'P'+i,c:{}})),other=table(new Set());
  await other.seat(six,'x0',{c:'BEAN',o:{mode:'base'}});
  assert.equal(other.rooms.get('BEAN').room.room.settings.mode,'expanded');
});
