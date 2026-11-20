import assert from 'node:assert/strict';import {lookupWord} from '../src/dictionary.js';
const base=process.env.BASE||'http://127.0.0.1:8945';
async function post(route,b){const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});assert.equal(r.status,200);return r.json();}
class Client {
 constructor(seat){this.seat=seat;this.state=null;this.frames=0;this.waiters=[];this.errors=[];}
 async open(){this.ws=new WebSocket(base.replace('http','ws')+'/api/'+this.seat.code+'/socket?token='+this.seat.token);this.ws.onmessage=e=>{if(e.data==='pong')return;const m=JSON.parse(e.data);if(m.type==='error')this.errors.push(m.message);if(m.type==='state'){this.state=m.state;this.frames++;for(const w of [...this.waiters])if(w.check(this.state)){clearTimeout(w.timer);this.waiters.splice(this.waiters.indexOf(w),1);w.resolve(this.state);}}};await this.wait(s=>!!s);return this;}
 wait(check){if(this.state&&check(this.state))return Promise.resolve(this.state);return new Promise((resolve,reject)=>{const w={check,resolve,timer:setTimeout(()=>{this.waiters=this.waiters.filter(x=>x!==w);reject(Error('No matching room update; last phase '+this.state?.phase));},5000)};this.waiters.push(w);});}
 send(a){this.ws.send(JSON.stringify(a));}
 close(){this.ws.close();}
}
const first=await post('/api/create',{name:'OSPD A'}),second=await post('/api/'+first.code+'/join',{name:'OSPD B'});const clients=await Promise.all([first,second].map(s=>new Client(s).open()));
function placements(word,rack){const left=[...rack],out=[];for(const [i,letter]of [...word].entries()){let idx=left.findIndex(t=>t.letter===letter);if(idx<0)idx=left.findIndex(t=>t.blank);if(idx<0)return null;const [tile]=left.splice(idx,1);out.push({row:7,col:7+i,tileId:tile.id,letter});}return out;}
try{
 clients[0].send({type:'start'});await Promise.all(clients.map(c=>c.wait(s=>s.phase==='playing')));assert.equal(clients[0].state.dictionaryMode,'ospd');
 let actor,word,tiles;for(let attempt=0;attempt<2;attempt++){const turn=clients[0].state.turn;actor=clients[turn];const rack=actor.state.players[turn].rack;for(const candidate of ['AT','AN','AS','IN','IT','IS','ON','NO','TO','DO','BE','HE','ME','WE','US','UP','OF','OR','SO','GO']){const p=placements(candidate,rack);if(p){word=candidate;tiles=p;break;}}if(word)break;actor.send({type:'pass'});await Promise.all(clients.map(c=>c.wait(s=>s.turn!==turn)));}
 assert.ok(word,'No small-word fixture found in either random rack; rerun with a new room.');
 const rack=actor.state.players.find(p=>p.id===actor.seat.id).rack,letters=rack.filter(t=>!t.blank).map(t=>t.letter);let rejected=null;let tried=0;
 outer:for(let i=0;i<letters.length;i++)for(let j=0;j<letters.length;j++){if(i===j)continue;const candidate=letters[i]+letters[j];if(candidate===word)continue;if(++tried>5)break outer;if(!await lookupWord(candidate)){rejected=candidate;break outer;}}
 if(rejected){const oldTurn=actor.state.turn,oldRack=actor.state.players[oldTurn].rack.length;actor.send({type:'play',placements:placements(rejected,rack)});const deadline=Date.now()+12000;while(!actor.errors.length&&Date.now()<deadline)await new Promise(r=>setTimeout(r,30));assert.match(actor.errors.at(-1)||'',/OSPD does not accept/);actor.send({type:'sync'});await new Promise(r=>setTimeout(r,80));assert.equal(actor.state.turn,oldTurn);assert.equal(actor.state.players[oldTurn].rack.length,oldRack);assert.equal(actor.state.history.length,0);assert.equal(actor.state.board[112],null);}
 actor.send({type:'play',placements:tiles});await Promise.all(clients.map(c=>c.wait(s=>s.history.length===1)));assert.equal(clients[0].state.history[0].words[0].text,word);assert.equal(clients[0].state.phase,'playing');
 console.log(JSON.stringify({result:'PASS',source:'Merriam-Webster official OSPD lookup',defaultMode:true,word,score:clients[0].state.history[0].score,rejectedWord:rejected,invalidMoveRolledBack:!!rejected,synchronizedClients:2}));
}finally{clients.forEach(c=>c.close());}
