import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const auto=process.argv.includes('--spawn');
const base=process.env.GAME_URL||(auto?'http://127.0.0.1:18944':'http://localhost:8944');
let server;
if(auto){server=spawn(process.execPath,[fileURLToPath(new URL('../local-server.mjs',import.meta.url)),'--port',new URL(base).port],{windowsHide:true,stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Local server failed to start')),6000);server.stdout.on('data',data=>{if(String(data).includes('listening')){clearTimeout(timer);resolve();}});server.once('error',reject);server.once('exit',code=>{clearTimeout(timer);reject(Error('Local server exited '+code));});});}
async function post(path,data){const res=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const out=await res.json();assert.equal(res.status,200,JSON.stringify(out));return out;}
function open(seat){const u=new URL(base);u.protocol=u.protocol==='https:'?'wss:':'ws:';u.pathname=`/api/${seat.code}/socket`;u.searchParams.set('token',seat.token);const ws=new WebSocket(u);const q=[],listeners=[];ws.addEventListener('message',e=>{const v=JSON.parse(e.data);q.push(v);for(const f of [...listeners])f();});return {ws,wait(predicate){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{listeners.splice(listeners.indexOf(check),1);reject(Error('Timed out waiting for room frame'));},5000);function check(){const index=q.findIndex(predicate);if(index>=0){const [v]=q.splice(index,1);clearTimeout(timer);const n=listeners.indexOf(check);if(n>=0)listeners.splice(n,1);resolve(v);}}listeners.push(check);check();});}};}
const a=await post('/api/create',{name:'Smoke host'}),b=await post(`/api/${a.code}/join`,{name:'Smoke guest'});const clients=[open(a),open(b)];
try{
 await Promise.all(clients.map(c=>c.wait(m=>m.type==='state'&&m.state.online.length===2)));
 clients[0].ws.send(JSON.stringify({type:'start'}));
 const frames=await Promise.all(clients.map(c=>c.wait(m=>m.type==='state'&&m.state.phase==='roll')));
 assert.equal(frames[0].state.wickedness,true);assert.equal(frames[0].state.deck,undefined);assert.equal(frames[1].state.deck,undefined);
 const actor=frames[0].state.waiting===a.id?0:1,other=1-actor;
 clients[other].ws.send(JSON.stringify({type:'roll'}));await clients[other].wait(m=>m.type==='error'&&/Wait/.test(m.message));
 clients[actor].ws.send(JSON.stringify({type:'roll'}));
 const rolled=await Promise.all(clients.map(c=>c.wait(m=>m.type==='state'&&m.state.rolls===1)));
 assert.deepEqual(rolled[0].state.dice,rolled[1].state.dice);
 const resumed=await post(`/api/${a.code}/resume`,{token:a.token});assert.equal(resumed.id,a.id);
 console.log('PASS: two authenticated clients, live room synchronization, turn enforcement, dice broadcast, private market and seat resume.');
}finally{for(const c of clients)c.ws.close();server?.kill();}
