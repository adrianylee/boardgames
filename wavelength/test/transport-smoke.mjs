import assert from 'node:assert/strict';
const base=process.env.BASE||'http://127.0.0.1:8943';
async function post(route,b){const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(b)});return {status:r.status,...await r.json()};}
class Client {
 constructor(seat){this.seat=seat;this.state=null;this.frames=0;this.waiters=[];this.errors=[];}
 async open(){this.ws=new WebSocket(base.replace('http','ws')+'/api/'+this.seat.code+'/socket?token='+this.seat.token);this.ws.onmessage=e=>{if(e.data==='pong')return;const m=JSON.parse(e.data);if(m.type==='error')this.errors.push(m.message);if(m.type==='state'){this.state=m.state;this.frames++;for(const w of [...this.waiters])if(w.check(this.state)){clearTimeout(w.timer);this.waiters.splice(this.waiters.indexOf(w),1);w.resolve(this.state);}}};await this.wait(s=>!!s);return this;}
 wait(check){if(this.state&&check(this.state))return Promise.resolve(this.state);return new Promise((resolve,reject)=>{const w={check,resolve,timer:setTimeout(()=>{this.waiters=this.waiters.filter(x=>x!==w);reject(Error('No matching room update; last phase '+this.state?.phase));},5000)};this.waiters.push(w);});}
 send(a){this.ws.send(JSON.stringify(a));}
 close(){this.ws.close();}
}
const seats=[await post('/api/create',{name:'Radio A'})];assert.equal(seats[0].status,200);seats.push(await post('/api/'+seats[0].code+'/join',{name:'Radio B'}));assert.equal(seats[1].status,200);
const clients=await Promise.all(seats.map(s=>new Client(s).open())),[host,guest]=clients;
try {
 host.send({type:'configure',mode:'coop'});await guest.wait(s=>s.mode==='coop');host.send({type:'start'});await Promise.all(clients.map(c=>c.wait(s=>s.phase==='spectrum')));assert.equal(host.state.target,null);host.send({type:'spectrum',index:0});await Promise.all(clients.map(c=>c.wait(s=>s.phase==='clue')));
 assert.equal(guest.state.target,null);assert.equal(guest.state.options,null);const target=host.state.target;assert.equal(typeof target,'number');
 host.send({type:'clue',text:'Warm toast'});await guest.wait(s=>s.phase==='guess');guest.send({type:'dial',value:target});await host.wait(s=>s.needle===target);
 guest.send({type:'lock'});await host.wait(s=>s.phase==='ready');assert.equal(guest.state.target,null);host.send({type:'reveal'});await Promise.all(clients.map(c=>c.wait(s=>s.phase==='reveal')));
 assert.equal(host.state.scores[0],3);assert.equal(guest.state.target,target);assert.equal(host.state.remaining,7);
 host.send({type:'next'});await Promise.all(clients.map(c=>c.wait(s=>s.round===2)));assert.equal(guest.state.psychic,seats[1].id);assert.equal(host.state.target,null);
 const resume=await post('/api/'+seats[0].code+'/resume',{token:seats[1].token});assert.equal(resume.id,seats[1].id);assert.equal((await post('/api/'+seats[0].code+'/resume',{token:'bad'})).status,403);
 const evil=await fetch(base+'/api/create',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:'{"name":"bad"}'});assert.equal(evil.status,403);
 console.log(JSON.stringify({result:'PASS',game:'wavelength',room:seats[0].code,clients:2,hiddenTarget:true,clue:true,synchronizedDial:true,scoring:true,rotation:true,resume:true,invalidTokenRejected:true,crossOriginRejected:true,frames:clients.map(c=>c.frames)}));
}finally{clients.forEach(c=>c.close());}
