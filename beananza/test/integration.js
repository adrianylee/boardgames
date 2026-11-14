// Run against `npm run dev` in another terminal; TEST_URL overrides localhost.
import assert from 'node:assert/strict';
const base=process.env.TEST_URL||'http://localhost:8787';
let checks=0;
// Allow the optional dev --verify runner to start the server in the same process environment.
for(let i=0;i<100;i++){try{await fetch(base);break;}catch(e){if(i===99)throw e;await new Promise(r=>setTimeout(r,200));}}
function check(value,message){assert(value,message);checks++;}
async function req(path,data,token){const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,...await r.json()};}
async function room(n,mode){
  const r=await req('/api/create',{name:'Host',password:'test-table-password',settings:{mode,seats:n}});assert.equal(r.status,200,JSON.stringify(r));
  const players=[{id:r.state.you,token:r.token}];
  check((await req(`/api/rooms/${r.code}/state`)).status===400,'State requires authentication');
  check((await req(`/api/rooms/${r.code}/join`,{name:'Wrong',password:'wrong-password'})).status===400,'Wrong password rejected');
  for(let i=1;i<n;i++){const j=await req(`/api/rooms/${r.code}/join`,{name:`Guest ${i}`,password:'test-table-password'});assert.equal(j.status,200,JSON.stringify(j));players.push({id:j.state.you,token:j.token});}
  return {code:r.code,players};
}
function client(r){
  const get=async pid=>{const p=r.players.find(p=>p.id===pid);const x=await req(`/api/rooms/${r.code}/state`,undefined,p.token);assert.equal(x.status,200);return x.state;};
  const send=async(pid,action,revision,id=crypto.randomUUID())=>{const p=r.players.find(p=>p.id===pid);if(revision===undefined)revision=(await get(pid)).revision;return req(`/api/rooms/${r.code}/action`,{id,revision,action},p.token);};
  const move=async(pid,action)=>{const x=await send(pid,action);assert.equal(x.status,200,JSON.stringify(x));return x.state;};
  return {get,send,move};
}
async function socket(r,p){
  const ws=new WebSocket(base.replace(/^http/,'ws')+`/api/rooms/${r.code}/socket`,['bean-table',p.token]);const frames=[];
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('WebSocket state timeout')),10000);ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.type==='state'){frames.push(m.state);clearTimeout(t);resolve();}});ws.addEventListener('error',()=>{clearTimeout(t);reject(Error('WebSocket failed'));},{once:true});});
  return {ws,frames};
}
const r=await room(3,'base'),{get,send,move}=client(r),host=r.players[0].id;
const sockets=[];
try {
  sockets.push(await socket(r,r.players[0]),await socket(r,r.players[1]));
  check(sockets[0].frames[0].you===host,'Socket authenticated to correct seat');
  let s=await get(host);
  check((await send(r.players[1].id,{type:'start'},s.revision)).status===400,'Guests cannot start');
  const oldRev=s.revision;s=await move(host,{type:'start'});
  check(s.game.players[0].hand.length===5,'Own hand delivered');
  check(s.game.players[1].hand===undefined&&s.game.players[1].gold===undefined,'Opponent hand and gold hidden');
  check(!('deck' in s.game),'Deck identities hidden');
  const active=s.game.players[s.game.active].id;
  check((await send(active,{type:'plantHand',field:0},oldRev)).status===400,'Stale revision rejected');
  const revision=s.revision,id=crypto.randomUUID();
  const dup=await Promise.all([send(active,{type:'plantHand',field:0},revision,id),send(active,{type:'plantHand',field:0},revision,id)]);
  check(dup.every(x=>x.status===200),'Duplicate command acknowledged idempotently');s=await get(active);check(s.game.planted===1&&s.game.players[s.game.active].hand.length===4,'Duplicate plant applied once');
  const concurrent=await Promise.all([send(active,{type:'beginTrade'},s.revision),send(active,{type:'beginTrade'},s.revision)]);
  check(concurrent.filter(x=>x.status===200).length===1,'Concurrent distinct commands cannot both use same revision');
  s=await move(active,{type:'drawOne'});s=await move(active,{type:'drawOne'});
  const recipient=r.players.find(p=>p.id!==active).id,offered=s.game.reveal[0].id;
  s=await move(active,{type:'offer',to:recipient,give:[offered],want:[]});s=await move(recipient,{type:'accept',offer:s.game.offers.at(-1).id,give:[]});
  check(s.game.players.find(p=>p.id===recipient).pending.length===1,'Gift persisted to recipient pending area');
  s=await move(active,{type:'endTrade'});
  check((await req(`/api/rooms/${r.code}/join`,{name:'Late',password:'test-table-password'})).status===400,'Cannot join a started game');
  let actions=0;
  while(s.game.phase!=='finished'&&actions<10000){
    const g=s.game,active=g.players[g.active];let pid=active.id,a;
    if(g.awaitingShuffle){const p=g.players.find(p=>p.fields.some(f=>f.canHarvest&&f.count>f.value));assert(p);pid=p.id;a={type:'harvest',field:p.fields.findIndex(f=>f.canHarvest&&f.count>f.value)};}
    else if(g.phase==='hand'){
      s=await get(pid);const me=s.game.players[s.game.active];
      if(s.game.planted||!me.hand.length)a={type:'beginTrade'};
      else {const c=me.hand[0];let i=me.fields.findIndex(f=>f.type===c.type);if(i<0)i=me.fields.findIndex(f=>!f.count);a=i>=0?{type:'plantHand',field:i}:{type:'harvest',field:me.fields.findIndex(f=>f.canHarvest)};}
    }else if(['reveal','draw'].includes(g.phase))a={type:'drawOne'};
    else if(g.phase==='trade')a={type:'endTrade'};
    else if(g.phase==='plant'){
      const p=g.players.find(p=>p.pending.length);pid=p.id;const c=p.pending[0];let i=p.fields.findIndex(f=>f.type===c.type);if(i<0)i=p.fields.findIndex(f=>!f.count);
      a=i>=0?{type:'plantReceived',card:c.id,field:i}:{type:'harvest',field:p.fields.findIndex(f=>f.canHarvest)};
    }
    s=await move(pid,a);actions++;
  }
  check(s.game.phase==='finished','Full three-player network game finishes');check(s.game.exhaustions===3,'Ends on third exhaustion');
  check(s.game.players.every(p=>p.fields.every(f=>!f.value&&!f.canHarvest)),'Final scoring harvests paying fields and closes field actions');
  check(s.game.ranking.length===3,'Final ranked scores returned');
  const reconnect=await socket(r,r.players[0]);sockets.push(reconnect);check(reconnect.frames[0].game.winner===s.game.winner,'Reconnecting retrieves completed state');
  for(const p of r.players)await move(p.id,{type:'returnLobby'});
  s=await get(host);check(s.game===null&&s.players.every(p=>!p.ready),'Table returns to the lobby after all players leave results');
  await move(host,{type:'kick',player:r.players[1].id});check((await req(`/api/rooms/${r.code}/state`,undefined,r.players[1].token)).status===400,'Kicked token revoked');
  console.log(`Three-player network game completed in ${actions} actions.`);
} finally {for(const {ws} of sockets)ws.close();}
const seven=await room(7,'expanded'),clients=client(seven),h=seven.players[0].id;
const s=await clients.move(h,{type:'start'});
check(s.game.deckCount===109,'Seven-player expanded deck has 144 cards minus 35 dealt');
check(s.game.players.every(p=>p.fields.length===2),'Seven players have two fields');
check(s.game.active===s.game.starting&&s.game.starting>=0&&s.game.starting<7,'Starting player occupies a valid seat');
check(s.game.players.filter(p=>p.id!==h).every(p=>p.hand===undefined),'Seven-player hands remain private');
console.log(`PASS: ${checks} integration checks; HTTP persistence, WebSocket authentication/reconnection, concurrency, idempotency, gifts, full game, rematch, and seven-player lobby.`);
