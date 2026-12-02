import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{BeanRoom,roomCode,EMPTY_GRACE_MS,PRESENCE_TIMEOUT_MS,chooseStartingPlayer} from '../src/worker.js';
// In-process Durable Object storage adapter. No network or Cloudflare credentials.
function harness(){
  const entries=new Map();
  const env={ASSETS:{fetch:async()=>new Response('static asset')},ROOMS:{idFromName:s=>s,get:code=>({fetch:async req=>{
    if(!entries.has(code)){
      const values=new Map(),storage={async get(k){return structuredClone(values.get(k));},async put(k,v){values.set(k,structuredClone(v));},async setAlarm(at){this.alarm=at;},async deleteAll(){values.clear();}};
      const ctx={storage,getWebSockets:()=>[],blockConcurrencyWhile(fn){this.ready=fn();}};
      const room=new BeanRoom(ctx,env);entries.set(code,{room,ctx,values});
    }
    const e=entries.get(code);await e.ctx.ready;return e.room.fetch(req);
  }})}};
  const req=async(path,b,token,origin)=>{
    const r=await worker.fetch(new Request('http://localhost:8787'+path,{method:b===undefined?'GET':'POST',headers:{...(token?{Authorization:`Bearer ${token}`} :{}),...(origin?{Origin:origin}:{})},body:b===undefined?undefined:JSON.stringify(b)}),env);
    let data;try{data=await r.json();}catch{data={};}return {status:r.status,...data};
  };
  const create=(n=3,mode='base')=>req('/api/create',{name:'Host',password:'long-test-password',settings:{mode,seats:n}});
  const join=(code,name,password='long-test-password')=>req(`/api/rooms/${code}/join`,{name,password});
  const get=(code,token)=>req(`/api/rooms/${code}/state`,undefined,token);
  const send=(code,token,revision,action,id=crypto.randomUUID())=>req(`/api/rooms/${code}/action`,{revision,action,id},token);
  const setup=async(n=3,mode='base')=>{
    const first=await create(n,mode);assert.equal(first.status,200);const players=[first];
    for(let i=1;i<n;i++)players.push(await join(first.code,`Player ${i}`));
    for(const p of players){const s=await get(first.code,p.token);assert.equal((await send(first.code,p.token,s.state.revision,{type:'ready',ready:true})).status,200);}
    const s=await get(first.code,first.token);const started=await send(first.code,first.token,s.state.revision,{type:'start',starting:0});assert.equal(started.status,200);
    return {code:first.code,players,state:started.state};
  };
  return {req,create,join,get,send,setup,entries,env};
}
test('room creation validates settings, names and password; unauthenticated state is denied',async()=>{
  const h=harness();assert.equal((await h.req('/api/create',{name:'X',password:123,settings:{mode:'base',seats:3}})).status,400);
  assert.equal((await h.req('/api/create',{name:'',password:'long-password',settings:{mode:'base',seats:3}})).status,400);
  const c=await h.create();assert.equal(c.status,200);assert.match(c.code,/^[A-Z]{4}$/);assert.match(c.token,/^[a-f0-9]{64}$/);
  assert.equal((await h.get(c.code)).status,400);assert.equal((await h.get(c.code,'0'.repeat(64))).status,400);
  assert(!JSON.stringify(c.state).includes('passwordHash'));assert(!JSON.stringify(c.state).includes('tokenHash'));
  const saved=h.entries.get(c.code).values.get('room');assert.notEqual(saved.players[0].tokenHash,c.token);assert.notEqual(saved.passwordHash,'long-test-password');
});
test('cross-origin requests rejected before room creation',async()=>{
  const h=harness();const r=await h.req('/api/create',{name:'Host',password:'long-password',settings:{mode:'base',seats:3}},null,'https://evil.example');assert.equal(r.status,400);assert.equal(h.entries.size,0);
});
test('password, duplicate names, full lobby and late joins enforced',async()=>{
  const h=harness(),r=await h.create();assert.equal((await h.join(r.code,'Guest','wrong-password')).status,400);
  assert.equal((await h.join(r.code,'host')).status,400);assert.equal((await h.join(r.code,'Guest 1')).status,200);assert.equal((await h.join(r.code,'Guest 2')).status,200);assert.equal((await h.join(r.code,'Guest 3')).status,400);
  const started=await h.setup();assert.equal((await h.join(started.code,'Late')).status,400);
});
test('join throttle persists across object reconstruction',async()=>{
  const h=harness(),r=await h.create();for(let i=0;i<8;i++)assert.equal((await h.join(r.code,'Bad','wrong-password')).status,400);
  const e=h.entries.get(r.code);e.room=new BeanRoom(e.ctx,h.env);await e.ctx.ready;
  const next=await h.join(r.code,'Good');assert.equal(next.status,400);assert.match(next.error,/Too many/);
});
test('host, all-ready and exact-seat-count gates enforced',async()=>{
  const h=harness(),r=await h.create(),guest=await h.join(r.code,'Guest');let s=await h.get(r.code,r.token);
  assert.equal((await h.send(r.code,guest.token,s.state.revision,{type:'start',starting:0})).status,400);
  assert.equal((await h.send(r.code,r.token,s.state.revision,{type:'start',starting:0})).status,400);
  for(const p of [r,guest]){s=await h.get(r.code,p.token);await h.send(r.code,p.token,s.state.revision,{type:'ready',ready:true});}
  s=await h.get(r.code,r.token);const bad=await h.send(r.code,r.token,s.state.revision,{type:'start',starting:0});assert.equal(bad.status,400);assert.match(bad.error,/Fill all seats/);
});
test('duplicate actions execute once; concurrent different actions reject stale revision',async()=>{
  const h=harness(),{code,players,state}=await h.setup(),t=players.find(p=>p.state.you===state.game.players[state.game.active].id).token,id=crypto.randomUUID();
  const result=await Promise.all([h.send(code,t,state.revision,{type:'plantHand',field:0},id),h.send(code,t,state.revision,{type:'plantHand',field:0},id)]);
  assert(result.every(r=>r.status===200));let s=(await h.get(code,t)).state;assert.equal(s.game.planted,1);assert.equal(s.game.players[s.game.active].hand.length,4);
  const concurrent=await Promise.all([h.send(code,t,s.revision,{type:'beginTrade'}),h.send(code,t,s.revision,{type:'beginTrade'})]);assert.equal(concurrent.filter(r=>r.status===200).length,1);assert.equal(concurrent.filter(r=>r.status===400).length,1);
});
test('reconstructing Durable Object restores state and authenticates same recovery key',async()=>{
  const h=harness(),{code,players,state}=await h.setup();const t=players.find(p=>p.state.you===state.game.players[state.game.active].id).token;
  await h.send(code,t,state.revision,{type:'plantHand',field:0});const before=await h.get(code,t);
  const e=h.entries.get(code);e.room=new BeanRoom(e.ctx,h.env);await e.ctx.ready;
  const after=(await h.get(code,t)).state;assert(after.serverNow>=before.state.serverNow);delete after.serverNow;delete before.state.serverNow;assert.deepEqual(after,before.state);
});
test('lobby kick revokes token; guests cannot kick or remove themselves as host',async()=>{
  const h=harness(),r=await h.create(),g=await h.join(r.code,'Guest');let s=(await h.get(r.code,r.token)).state;
  assert.equal((await h.send(r.code,g.token,s.revision,{type:'kick',player:r.state.you})).status,400);
  assert.equal((await h.send(r.code,r.token,s.revision,{type:'kick',player:r.state.you})).status,400);
  assert.equal((await h.send(r.code,r.token,s.revision,{type:'kick',player:g.state.you})).status,200);
  assert.equal((await h.get(r.code,g.token)).status,400);
});
test('chat bounded, preserves revision, and carries text without server-side HTML execution',async()=>{
  const h=harness(),r=await h.create();const text='<img src=x onerror=alert(1)>';
  const c=await h.send(r.code,r.token,r.state.revision,{type:'chat',text});assert.equal(c.status,200);assert.equal(c.state.revision,r.state.revision);assert.equal(c.state.chat[0].text,text);
  assert.equal((await h.send(r.code,r.token,c.state.revision,{type:'chat',text:'x'.repeat(401)})).status,400);
});
test('seven-player room setup uses expanded composition and keeps opponent cards private',async()=>{
  const h=harness(),{code,players,state}=await h.setup(7,'expanded');assert.equal(state.game.deckCount,109);
  for(const p of players){const s=(await h.get(code,p.token)).state;assert(s.game.players.every(q=>q.fields.length===2));assert.equal(s.game.players.filter(q=>q.hand).length,1);assert.equal(s.game.players.find(q=>q.id===s.you).hand.length,5);}
});
test('full game through authenticated room API, final scores and host rematch',async()=>{
  const h=harness(),r=await h.setup();let s=r.state,steps=0;
  const tokenFor=pid=>r.players.find(p=>p.state.you===pid).token;
  while(s.game.phase!=='finished'&&steps<10000){
    const g=s.game;let p=g.players[g.active],a;
    if(g.awaitingShuffle){p=g.players.find(p=>p.fields.some(f=>f.canHarvest&&f.count>f.value));assert(p);a={type:'harvest',field:p.fields.findIndex(f=>f.canHarvest&&f.count>f.value)};}
    else if(g.phase==='hand'){
      s=(await h.get(r.code,tokenFor(p.id))).state;p=s.game.players[s.game.active];
      if(g.planted||!p.hand.length)a={type:'beginTrade'};
      else {const card=p.hand[0];let i=p.fields.findIndex(f=>f.type===card.type);if(i<0)i=p.fields.findIndex(f=>!f.count);a=i<0?{type:'harvest',field:p.fields.findIndex(f=>f.canHarvest)}:{type:'plantHand',field:i};}
    }else if(['reveal','draw'].includes(g.phase))a={type:'drawOne'};
    else if(g.phase==='trade')a={type:'endTrade'};
    else if(g.phase==='plant'){
      p=g.players.find(p=>p.pending.length);const card=p.pending[0];let i=p.fields.findIndex(f=>f.type===card.type);if(i<0)i=p.fields.findIndex(f=>!f.count);
      a=i<0?{type:'harvest',field:p.fields.findIndex(f=>f.canHarvest)}:{type:'plantReceived',card:card.id,field:i};
    }
    const result=await h.send(r.code,tokenFor(p.id),s.revision,a);assert.equal(result.status,200,JSON.stringify(result));s=result.state;steps++;
  }
  assert.equal(s.game.phase,'finished');assert.equal(s.game.exhaustions,3);assert(s.game.players.every(p=>p.fields.every(f=>!f.value)));assert.equal(s.game.ranking.length,3);
  const cheer=await h.send(r.code,r.players[2].token,0,{type:'congratulate'});assert.equal(cheer.status,200,'congratulations ignore stale revisions');assert.equal(cheer.state.celebration.count,1);
  const again=await h.send(r.code,r.players[0].token,0,{type:'congratulate'});assert.equal(again.state.celebration.count,2,'presses within two seconds build a streak');
  assert.equal((await h.send(r.code,r.players[0].token,0,{type:'congratulate'})).status,400,'one cheer per player every 150 ms');
  s=(await h.get(r.code,r.players[1].token)).state;assert.equal(s.celebration.id,again.state.celebration.id,'every seat sees the latest celebration');
  const guestReturn=await h.send(r.code,r.players[1].token,s.revision,{type:'returnLobby'});assert.equal(guestReturn.status,200);assert.equal(guestReturn.state.game,null);
  assert.equal((await h.get(r.code,r.players[0].token)).state.game.phase,'finished');
  let latest=guestReturn.state;
  for(const p of [r.players[0],r.players[2]]){latest=(await h.send(r.code,p.token,latest.revision,{type:'returnLobby'})).state;}
  assert.equal(latest.game,null);assert(latest.players.every(p=>!p.ready));

});
test('room expiry removes persistent state and future access fails',async()=>{
  const h=harness(),r=await h.create(),e=h.entries.get(r.code);e.room.room.emptySince=Date.now()-EMPTY_GRACE_MS-1;await e.room.alarm();assert.equal(e.values.size,0);assert.equal((await h.get(r.code,r.token)).status,400);
});

test('passwordless rooms accept blank or omitted passwords and disclose no authentication secrets',async()=>{
  for(const password of ['',undefined]){
    const h=harness(),r=await h.req('/api/create',{name:'Host',password,settings:{mode:'base',seats:3}});
    assert.equal(r.status,200);assert.equal(r.state.passwordProtected,false);
    assert.equal(h.entries.get(r.code).values.get('room').passwordHash,null);
    assert.equal((await h.req(`/api/rooms/${r.code}/join`,{name:'Guest'})).status,200);
    assert.equal((await h.join(r.code,'Other','')).status,200);
    assert.equal((await h.get(r.code)).status,400);
  }
});
test('passwords allow one character, whitespace, Unicode and lengths beyond the former limit',async()=>{
  for(const password of ['x',' ','  🫘 café  ','beans'.repeat(500)]){
    const h=harness(),r=await h.req('/api/create',{name:'Host',password,settings:{mode:'expanded',seats:5}});
    assert.equal(r.status,200);assert.equal(r.state.passwordProtected,true);
    assert.equal((await h.join(r.code,'Wrong',password+'x')).status,400);
    assert.equal((await h.join(r.code,'Blank','')).status,400);
    assert.equal((await h.join(r.code,'Correct',password)).status,200);
    assert(!JSON.stringify(r.state).includes('passwordHash'));
  }
});
test('room creation preserves both five-player mode choices and their different physical decks',async()=>{
  for(const [mode,total] of [['base',104],['expanded',130]]){
    const h=harness(),r=await h.setup(5,mode);
    assert.equal(r.state.settings.mode,mode);assert.equal(r.state.settings.seats,5);
    assert.equal(r.state.game.mode,mode);assert.equal(r.state.game.deckCount,total-25);
    assert(r.state.game.players.every(p=>p.fields.length===2));
  }
});

test('new three/four-player Rio Grande expansion rooms start with the correct setup and end limit',async()=>{
  for(const [n,total,passes,fields] of [[3,150,2,3],[4,130,3,2]]){
    const h=harness(),r=await h.setup(n,'expanded');
    assert.equal(r.state.settings.ruleset,'rio-grande-2017');assert.equal(r.state.game.ruleset,'rio-grande-2017');
    assert.equal(r.state.game.deckCount,total-n*5);assert.equal(r.state.game.deckPasses,passes);
    assert(r.state.game.players.every(p=>p.fields.length===fields));
    const stored=h.entries.get(r.code).values.get('room').game;
    const types=new Set([...stored.deck,...stored.players.flatMap(p=>p.hand)].map(c=>c.type));
    assert.equal(types.has('cocoa'),n===4);assert.equal(types.has('coffee'),n===3);assert(types.has('garden'));assert(types.has('wax'));
  }
});
test('invalid Rio Grande ruleset and mode/player combinations are rejected at room creation',async()=>{
  const h=harness();
  for(const settings of [{mode:'base',seats:6},{mode:'expanded',seats:2},{mode:'expanded',seats:8},{mode:'base',seats:3,ruleset:'other'}]){
    const r=await h.req('/api/create',{name:'Host',password:'',settings});assert.equal(r.status,400);
  }
  assert.equal(h.entries.size,0);
});

test('new room codes contain exactly four uppercase letters',()=>{
  for(let i=0;i<1000;i++)assert.match(roomCode(),/^[A-Z]{4}$/);
});
test('room-code collision is retried without changing the existing room',async()=>{
  const h=harness(),existing=await h.create(),entry=h.entries.get(existing.code),before=structuredClone(entry.room.room);
  const collision=await entry.room.fetch(new Request('https://bean.example/init',{method:'POST',body:JSON.stringify({name:'Replacement',settings:{mode:'base',seats:3},code:existing.code,password:''})}));
  assert.equal(collision.status,409);assert.deepEqual(entry.room.room,before);
  const realGet=h.env.ROOMS.get;let calls=0;
  h.env.ROOMS.get=code=>++calls===1?{fetch:async()=>collision}:realGet(code);
  const created=await h.create();assert.equal(created.status,200);assert.equal(calls,2);
  assert.deepEqual(entry.room.room,before);
});
test('repeated code collisions return a bounded retry error',async()=>{
  const h=harness();let calls=0;
  h.env.ROOMS.get=()=>({fetch:async()=>{calls++;return new Response('{}',{status:409});}});
  const result=await h.create();assert.equal(result.status,503);assert.equal(calls,12);
});
test('previous 20-character invitation codes and recovery tokens keep working',async()=>{
  const h=harness(),legacy='ABCDEF0123456789ABCD';
  const init=await h.env.ROOMS.get(legacy).fetch(new Request('https://bean.example/init',{method:'POST',body:JSON.stringify({code:legacy,name:'Existing Host',settings:{mode:'base',seats:3},password:''})}));
  const created=await init.json();assert.equal(init.status,200);
  const loaded=await h.get(legacy,created.token);assert.equal(loaded.status,200);assert.equal(loaded.state.code,legacy);
  const joined=await h.join(legacy,'Friend','');assert.equal(joined.status,200);
});

function fakeSocket(pid,seen=Date.now()){
  let attachment={pid,seen,created:seen,count:0,window:Date.now()};
  return {readyState:1,messages:[],deserializeAttachment:()=>attachment,serializeAttachment:v=>attachment=v,send(v){this.messages.push(JSON.parse(v));},close(){this.readyState=3;}};
}
test('empty room closes after grace, not on first disconnect; one remaining tab keeps it open',async()=>{
  const h=harness(),r=await h.create(),e=h.entries.get(r.code),a=fakeSocket(r.state.you),b=fakeSocket(r.state.you);
  e.ctx.getWebSockets=()=>[a,b];await e.room.syncPresence();assert.equal(e.room.room.emptySince,undefined);
  await e.room.webSocketClose(a,1000,'Left');assert.equal(e.room.room.emptySince,undefined);
  await e.room.webSocketClose(b,1000,'Left');assert(e.room.room.emptySince);await e.room.alarm();assert(e.room.room);
  e.room.room.emptySince=Date.now()-EMPTY_GRACE_MS-1;await e.room.alarm();assert.equal(e.room.room,null);assert.equal(e.values.size,0);
});
test('reconnection within grace retains seat and cancels empty-room deletion across reconstruction',async()=>{
  const h=harness(),r=await h.create(),e=h.entries.get(r.code);assert(e.room.room.emptySince);
  const ws=fakeSocket(r.state.you);e.ctx.getWebSockets=()=>[ws];await e.room.syncPresence();
  e.room=new BeanRoom(e.ctx,h.env);await e.ctx.ready;await e.room.alarm();
  assert.equal(e.room.room.emptySince,undefined);assert.equal((await h.get(r.code,r.token)).status,200);
});
test('stale silent connection is detected and heartbeat refresh keeps a connection alive',async()=>{
  const h=harness(),r=await h.create(),e=h.entries.get(r.code),ws=fakeSocket(r.state.you);
  e.ctx.getWebSockets=()=>[ws];await e.room.syncPresence();
  ws.serializeAttachment({...ws.deserializeAttachment(),seen:Date.now()-PRESENCE_TIMEOUT_MS-1});await e.room.alarm();assert(e.room.room.emptySince);
  await e.room.webSocketMessage(ws,JSON.stringify({type:'ping'}));assert.equal(e.room.room.emptySince,undefined);
  assert.equal(e.room.liveSockets().length,1);assert(ws.messages.some(m=>m.type==='pong'));
});
test('expired empty room cannot be revived by a state request or recovery key',async()=>{
  const h=harness(),r=await h.create(),e=h.entries.get(r.code);e.room.room.emptySince=Date.now()-EMPTY_GRACE_MS-1;
  assert.equal((await h.get(r.code,r.token)).status,400);assert.equal(e.room.room,null);
});
test('votes are authenticated, idempotent and preserve private hands; reminder reaches only active player',async()=>{
  const h=harness(),r=await h.setup(),host=r.players.find(p=>p.state.you===r.state.game.players[r.state.game.active].id),guest=r.players.find(p=>p!==host);let s=r.state;
  const e=h.entries.get(r.code),sockets=r.players.map(p=>fakeSocket(p.state.you));e.ctx.getWebSockets=()=>sockets;
  const reminder=await h.send(r.code,guest.token,s.revision,{type:'remindTurn'});assert.equal(reminder.status,200);assert.equal(reminder.state.reminder,null);
  s=(await h.get(r.code,host.token)).state;assert.equal(s.reminder.to,host.state.you);
  assert.equal(reminder.state.reminderEligibleAt-s.reminder.at,15000);
  const id='one-vote';const first=await h.send(r.code,host.token,s.revision,{type:'vote',kind:'draw',yes:true},id);assert.equal(first.status,200);
  const duplicate=await h.send(r.code,host.token,s.revision,{type:'vote',kind:'draw',yes:true},id);assert.equal(duplicate.state.votes.draw.length,1);
  const done=await h.send(r.code,guest.token,first.state.revision,{type:'vote',kind:'draw',yes:true});assert.equal(done.status,200);assert.equal(done.state.game.outcome,'agreed-draw');
  assert.equal(done.state.game.players.filter(p=>p.hand).length,1);
});
test('draw votes exclude away voters and settle when the remaining voters form a connected majority',async()=>{
  const h=harness(),{code,players,state}=await h.setup(4);
  const e=h.entries.get(code),sockets=players.map(p=>fakeSocket(p.state.you));e.ctx.getWebSockets=()=>sockets;
  const draw={type:'vote',kind:'draw',yes:true};
  const first=await h.send(code,players[0].token,state.revision,draw);
  assert.equal(first.status,200);
  await e.room.webSocketClose(sockets[0],1000,'Left');
  const offline=await h.send(code,players[0].token,first.state.revision,draw);
  assert.match(offline.error,/Reconnect/);
  const second=await h.send(code,players[1].token,first.state.revision,draw);
  assert.equal(second.status,200);
  assert.notEqual(second.state.game.phase,'finished');
  await e.room.webSocketClose(sockets[2],1000,'Left');
  assert.notEqual(sockets[1].messages.at(-1).state.game.phase,'finished');
  await e.room.webSocketClose(sockets[3],1000,'Left');
  const done=sockets[1].messages.at(-1).state;
  assert.equal(done.game.outcome,'agreed-draw');
  assert.equal(done.game.finalFields,null);
  assert.equal(done.majority,1);
});

test('late heartbeat cannot resurrect a room whose empty grace has expired',async()=>{
  const h=harness(),r=await h.create(),e=h.entries.get(r.code),ws=fakeSocket(r.state.you,Date.now()-PRESENCE_TIMEOUT_MS-100);
  e.ctx.getWebSockets=()=>[ws];e.room.room.emptySince=Date.now()-EMPTY_GRACE_MS-1;
  await e.room.webSocketMessage(ws,JSON.stringify({type:'ping'}));assert.equal(e.room.room,null);assert.equal(ws.readyState,3);
});
test('slogans update only the authenticated seat, enforce 50 characters, and persist without changing gameplay',async()=>{
  const h=harness(),{code,players}=await h.setup();
  let before=(await h.get(code,players[0].token)).state;
  const snapshot=JSON.stringify(before.game);
  let result=await h.send(code,players[0].token,before.revision,{type:'slogan',text:'x'.repeat(50)});
  assert.equal(result.status,200);assert.equal(result.state.players[0].slogan,'x'.repeat(50));assert.equal(JSON.stringify(result.state.game),snapshot);
  assert.equal((await h.get(code,players[1].token)).state.players[0].slogan,'x'.repeat(50));
  for(const text of ['x'.repeat(51),'line\nbreak',7]){
    const bad=await h.send(code,players[0].token,result.state.revision,{type:'slogan',text});assert.equal(bad.status,400);
  }
  result=await h.send(code,players[1].token,result.state.revision,{type:'slogan',text:'Other player'});
  assert.equal(result.state.players[0].slogan,'x'.repeat(50));assert.equal(result.state.players[1].slogan,'Other player');
  const e=h.entries.get(code);e.room=new BeanRoom(e.ctx,h.env);await e.ctx.ready;
  assert.equal((await h.get(code,players[1].token)).state.players[1].slogan,'Other player');
  result=await h.send(code,players[0].token,result.state.revision,{type:'slogan',text:''});assert.equal(result.state.players[0].slogan,'');
});

test('random starting selection covers every seat without reordering seats',()=>{
  for(const n of [3,4,5,6,7])for(let i=0;i<n;i++)assert.equal(chooseStartingPlayer(n,()=>(i+.5)/n),i);
});
test('room start ignores client starting-player requests and retains clockwise join order',async()=>{
  const h=harness(),r=await h.create(),guests=[await h.join(r.code,'B'),await h.join(r.code,'C')],people=[r,...guests];
  for(const p of people){const s=await h.get(r.code,p.token);await h.send(r.code,p.token,s.state.revision,{type:'ready',ready:true});}
  const before=await h.get(r.code,r.token),started=await h.send(r.code,r.token,before.state.revision,{type:'start',starting:999});
  assert.equal(started.status,200);assert.deepEqual(started.state.game.players.map(p=>p.id),people.map(p=>p.state.you));
  assert(started.state.game.starting>=0&&started.state.game.starting<3);assert.equal(started.state.game.active,started.state.game.starting);
});
test('undo stays private, authenticates the owner, and survives object reconstruction',async()=>{
  const h=harness(),r=await h.setup(),active=r.players.find(p=>p.state.you===r.state.game.players[r.state.game.active].id),other=r.players.find(p=>p!==active);
  let s=(await h.send(r.code,active.token,r.state.revision,{type:'plantHand',field:0})).state;
  assert(s.game.canUndo);assert(!JSON.stringify(s).includes('"before"'));
  assert.equal((await h.send(r.code,other.token,s.revision,{type:'undo'})).status,400);
  const e=h.entries.get(r.code);e.room=new BeanRoom(e.ctx,h.env);await e.ctx.ready;
  const result=await h.send(r.code,active.token,s.revision,{type:'undo'});assert.equal(result.status,200);assert.equal(result.state.game.planted,0);
});
test('simple room creation defaults to base four; only host can change valid lobby settings',async()=>{
  const h=harness(),r=await h.req('/api/create',{name:'Host',password:''});assert.equal(r.status,200);assert.equal(r.state.settings.mode,'base');assert.equal(r.state.settings.seats,4);
  const guest=await h.join(r.code,'Guest','');let s=(await h.get(r.code,r.token)).state;
  assert.equal((await h.send(r.code,guest.token,s.revision,{type:'settings',settings:{mode:'expanded',seats:7}})).status,400);
  let changed=await h.send(r.code,r.token,s.revision,{type:'settings',settings:{mode:'expanded',seats:7}});assert.equal(changed.status,200);
  assert.deepEqual((await h.get(r.code,guest.token)).state.settings,changed.state.settings);
  const ids=changed.state.players.map(p=>p.id);
  changed=await h.send(r.code,r.token,changed.state.revision,{type:'settings',settings:{mode:'base',seats:3}});assert.equal(changed.status,200);assert.deepEqual(changed.state.players.map(p=>p.id),ids);
  assert.equal((await h.send(r.code,r.token,changed.state.revision,{type:'settings',settings:{mode:'base',seats:7}})).status,400);
  const third=await h.join(r.code,'Third','');s=(await h.get(r.code,r.token)).state;
  const started=await h.send(r.code,r.token,s.revision,{type:'start'});assert.equal(started.status,200,'A full room can start without ready clicks');
  assert.equal((await h.send(r.code,r.token,started.state.revision,{type:'settings',settings:{mode:'base',seats:4}})).status,400);
});
test('host cannot shrink below occupied seats; kick revokes seat and permits shrinking',async()=>{
  const h=harness(),r=await h.create(4),others=[];for(const name of ['B','C','D'])others.push(await h.join(r.code,name));
  let s=(await h.get(r.code,r.token)).state;
  assert.equal((await h.send(r.code,r.token,s.revision,{type:'settings',settings:{mode:'base',seats:3}})).status,400);
  s=(await h.send(r.code,r.token,s.revision,{type:'kick',player:others[2].state.you})).state;
  assert.equal((await h.get(r.code,others[2].token)).status,400);
  const changed=await h.send(r.code,r.token,s.revision,{type:'settings',settings:{mode:'base',seats:3}});assert.equal(changed.status,200);assert.equal(changed.state.players.length,3);
});

test('player colors are distinct, persist after reconstruction, and accompany chat; fresh skip votes are rejected',async()=>{
 const h=harness(),{code,players,state}=await h.setup();
 const e=h.entries.get(code),sockets=state.players.map(p=>fakeSocket(p.id));e.ctx.getWebSockets=()=>sockets;
 const colors=state.players.map(p=>p.color);assert.equal(new Set(colors).size,3);assert(colors.every(c=>/^#[0-9a-f]{6}$/.test(c)&&c!=='#888888'));
 const t=players[0].token;
 let res=await h.send(code,t,state.revision,{type:'vote',kind:'skip',yes:true});assert.equal(res.status,400);assert.match(res.error,/two minutes/);
 res=await h.send(code,t,state.revision,{type:'chat',text:'Hello'});assert.equal(res.state.chat.at(-1).player,state.players[0].id);assert.equal(res.state.chat.at(-1).color,colors[0]);
 const before=res.state;e.room=new BeanRoom(e.ctx,h.env);await e.ctx.ready;
 const after=(await h.get(code,t)).state;assert.deepEqual(after.players.map(p=>p.color),colors);assert.equal(after.skipEligibleAt,before.skipEligibleAt);
});
test('a disconnected recipient can be skipped immediately by a majority of the connected seats',async()=>{
  const h=harness(),{code,players,state}=await h.setup(5);
  const e=h.entries.get(code),sockets=state.players.map(p=>fakeSocket(p.id));
  e.ctx.getWebSockets=()=>sockets;
  const active=state.game.active,[recipient,voter,departing,observer]=players.map((_,i)=>i).filter(i=>i!==active);
  let revision=state.revision;
  const send=async(i,action)=>{
    const r=await h.send(code,players[i].token,revision,action);
    if(r.state)revision=r.state.revision;
    return r;
  };
  const to=players[recipient].state.you;
  assert.equal((await send(active,{type:'plantHand',field:0})).status,200);
  const revealed=await send(active,{type:'beginTradeAndReveal'});
  const gift=revealed.state.game.reveal[0];
  const offer=await send(active,{type:'offer',to,give:[gift.id],want:[]});
  assert.equal((await send(recipient,{type:'accept',offer:offer.state.game.offers[0].id,give:[]})).status,200);
  assert.equal((await send(active,{type:'endTrade'})).state.game.phase,'plant');
  const vote={type:'vote',kind:'skip',yes:true,scope:'plant',to};
  assert.match((await send(active,vote)).error,/two minutes/);
  await e.room.webSocketClose(sockets[recipient],1000,'Left');
  assert.equal((await send(active,vote)).status,200);
  const twoVotes=await send(voter,vote);
  assert.equal(twoVotes.state.game.players[recipient].pending.length,1);
  await e.room.webSocketClose(sockets[departing],1000,'Left');
  const after=sockets[observer].messages.at(-1).state;
  assert.equal(after.game.turn,state.game.turn);
  assert.equal(after.game.active,active);
  assert.equal(after.game.phase,'plant');
  assert.equal(after.game.players[active].pending.length,1);
  assert.equal(after.game.players[recipient].pending.length,0);
  assert(after.game.players[recipient].fields.some(f=>f.type===gift.type&&f.count===1));
  assert.equal(after.votes.plantSkip[to],undefined);
});

test('congratulations are only for finished games and clear when a new game starts',async()=>{
  const h=harness(),r=await h.setup(3);
  const early=await h.send(r.code,r.players[0].token,r.state.revision,{type:'congratulate'});
  assert.equal(early.status,400);assert.match(early.error,/once the game ends/);
  assert.equal((await h.get(r.code,r.players[1].token)).state.celebration,null);
});
