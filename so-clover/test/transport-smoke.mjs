import assert from 'node:assert/strict';
const base=process.env.BASE||'http://127.0.0.1:8947';
async function post(route,b){const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(b)});return {status:r.status,...await r.json()};}
class Client{constructor(seat){this.seat=seat;this.s=null;this.waiters=[];this.frames=0;this.errors=[];}
async open(){this.ws=new WebSocket(base.replace('http','ws')+'/api/'+this.seat.code+'/socket?token='+this.seat.token);this.ws.onmessage=e=>{if(e.data==='pong')return;const m=JSON.parse(e.data);if(m.type==='error')this.errors.push(m.message);if(m.type==='state'){this.s=m.state;this.frames++;for(const w of [...this.waiters])if(w.check(this.s)){clearTimeout(w.timer);this.waiters.splice(this.waiters.indexOf(w),1);w.resolve(this.s);}}};await this.wait(s=>!!s);return this;}
wait(check){if(this.s&&check(this.s))return Promise.resolve(this.s);return new Promise((resolve,reject)=>{const w={check,resolve,timer:setTimeout(()=>{this.waiters=this.waiters.filter(x=>x!==w);reject(Error('Room wait timed out: '+this.s?.phase));},6000)};this.waiters.push(w);});}
send(a){this.ws.send(JSON.stringify(a));}close(){this.ws.close();}}
const clients=[];try{
const seats=[await post('/api/create',{name:'Clover A'})];for(const name of ['Clover B','Clover C'])seats.push(await post('/api/'+seats[0].code+'/join',{name}));assert.ok(seats.every(s=>s.status===200));
for(const seat of seats)clients.push(await new Client(seat).open());const host=clients[0];host.send({type:'start'});await Promise.all(clients.map(c=>c.wait(s=>s.phase==='clues')));
const originals=clients.map(c=>structuredClone(c.s.privateBoard));for(const c of clients){assert.equal(c.s.privateBoard.length,4);assert.equal(c.s.boards,undefined);assert.equal(c.s.candidates,undefined);c.send({type:'clues',clues:['Northern','Eastern','Southern','Western']});}
await Promise.all(clients.map(c=>c.wait(s=>s.phase==='resolve')));assert.equal(clients[1].s.solution,undefined);assert.equal(clients[1].s.candidates.length,5);
for(let round=0;round<3;round++){
const captain=clients[(round+1)%3];for(let slot=0;slot<4;slot++){const c=originals[round][slot];captain.send({type:'place',slot,uid:c.uid,rot:c.rot});await captain.wait(s=>s.placements[slot]?.uid===c.uid&&s.placements[slot].rot===c.rot);}
captain.send({type:'submit'});await host.wait(s=>s.phase==='result'&&s.result.player===round);assert.equal(host.s.result.score,6);assert.equal(host.s.total,(round+1)*6);host.send({type:'next'});await host.wait(s=>round===2?s.phase==='over':s.phase==='resolve'&&s.spectator===round+1);
}
assert.equal(host.s.total,18);assert.equal(host.s.history.length,3);assert.equal((await post('/api/'+seats[0].code+'/resume',{token:seats[1].token})).id,seats[1].id);assert.equal((await post('/api/'+seats[0].code+'/resume',{token:'bad'})).status,403);
console.log(JSON.stringify({result:'PASS',game:'so-clover',clients:3,clovers:3,total:18,privateBoards:true,hiddenSolutions:true,synchronizedPlacement:true,scoring:true,resume:true,frames:clients.map(c=>c.frames)}));
}finally{clients.forEach(c=>c.close());}
