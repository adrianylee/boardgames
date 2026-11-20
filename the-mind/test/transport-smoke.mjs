import assert from 'node:assert/strict';
const base=process.env.BASE||'http://127.0.0.1:8948';
async function post(route,b){const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(b)});return {status:r.status,...await r.json()};}
class Client {
 constructor(seat){this.seat=seat;this.state=null;this.frames=0;this.waiters=[];this.errors=[];}
 async open(){this.ws=new WebSocket(base.replace('http','ws')+'/api/'+this.seat.code+'/socket?token='+this.seat.token);this.ws.onmessage=e=>{if(e.data==='pong')return;const m=JSON.parse(e.data);if(m.type==='error')this.errors.push(m.message);if(m.type==='state'){this.state=m.state;this.frames++;for(const w of [...this.waiters])if(w.check(this.state)){clearTimeout(w.timer);this.waiters.splice(this.waiters.indexOf(w),1);w.resolve(this.state);}}};await this.wait(s=>!!s);return this;}
 wait(check){if(this.state&&check(this.state))return Promise.resolve(this.state);return new Promise((resolve,reject)=>{const w={check,resolve,timer:setTimeout(()=>{this.waiters=this.waiters.filter(x=>x!==w);reject(Error('No matching room update; last phase '+this.state?.phase+'; errors '+this.errors.join(' | ')));},5000)};this.waiters.push(w);});}
 send(a){this.ws.send(JSON.stringify(a));}
 close(){this.ws.close();}
}
const first=await post('/api/create',{name:'Quiet A'});assert.equal(first.status,200);const second=await post('/api/'+first.code+'/join',{name:'Quiet B'});assert.equal(second.status,200);
const clients=await Promise.all([first,second].map(s=>new Client(s).open()));const [host,guest]=clients;
try{
 host.send({type:'start'});await Promise.all(clients.map(c=>c.wait(s=>s.phase==='focus')));assert.equal(host.state.players[1].hand,null);assert.equal(guest.state.players[0].hand,null);
 let steps=0;while(host.state.phase!=='won'&&steps++<400){
 if(host.state.phase==='focus'){for(const c of clients)c.send({type:'ready'});await Promise.all(clients.map(c=>c.wait(s=>s.phase==='play')));}
 else if(host.state.phase==='play'){
 await new Promise(r=>setTimeout(r,180));
 const candidates=clients.map((c,i)=>({i,hand:c.state.players.find(p=>p.id===c.seat.id).hand})).filter(x=>x.hand.length).sort((a,b)=>a.hand[0]-b.hand[0]);const {i,hand}=candidates[0],value=hand[0];clients[i].send({type:'play',value});await Promise.all(clients.map(c=>c.wait(s=>s.top===value)));
 }else if(host.state.phase==='level'){const level=host.state.level;host.send({type:'next'});await Promise.all(clients.map(c=>c.wait(s=>s.level===level+1)));}
 else throw Error('Unexpected phase '+host.state.phase);
 }
 assert.equal(host.state.phase,'won');assert.equal(host.state.level,12);assert.equal(guest.state.phase,'won');const resume=await post('/api/'+first.code+'/resume',{token:second.token});assert.equal(resume.id,second.id);
 console.log(JSON.stringify({result:'PASS',game:'the-mind',clients:2,levels:12,privateHands:true,sharedPlay:true,won:true,resume:true,steps,frames:clients.map(c=>c.frames)}));
}finally{clients.forEach(c=>c.close());}
