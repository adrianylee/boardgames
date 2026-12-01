import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,result,botMoves,suspicion} from '../src/engine.js';
import {addBot,nextBotMove} from '../../shared/party/bots.js';

function table(n,level='hard'){
 const s=createRoom('TEST','Host','host');s.players[0].bot=level;
 for(let i=1;i<n;i++)addBot(s,join,i%2?'normal':'hard');
 act(s,'host',{type:'start'});return s;
}
function finish(s){
 let state=s;
 for(let k=0;k<5000&&!result(state);k++){const move=nextBotMove(state,act,botMoves);assert.ok(move,`stalled in ${state.phase}`);state=move.next;}
 assert.ok(result(state),'game finished');return state;
}

test('bots finish whole games at every table size',()=>{for(let n=5;n<=10;n++)for(let g=0;g<5;g++)finish(table(n));});

test('a rematch keeps the bots',()=>{
 const s=finish(table(6));act(s,'host',{type:'restart'});
 assert.equal(s.phase,'lobby');assert.equal(s.players.filter(p=>p.bot).length,6);
});

test('a Loyal Servant bot reads the same table whichever way the other roles were dealt',()=>{
 const s=table(7),me=s.players.find(p=>p.role==='servant'),a=s.players.find(p=>p!==me&&p.team==='good'),b=s.players.find(p=>p.team==='evil');
 const before=suspicion(s,me.id),swapped=structuredClone(s);
 const [pa,pb]=[a.id,b.id].map(id=>swapped.players.find(p=>p.id===id));
 for(const k of ['role','team','assassin','information'])[pa[k],pb[k]]=[pb[k],pa[k]];
 assert.deepEqual(suspicion(swapped,me.id),before);
 assert.ok(before.every(x=>x>=0&&x<=1));assert.ok(Math.abs(before.reduce((x,y)=>x+y,0)-3)<1e-9);
});

test('Merlin knows exactly the Evil seats it is told about',()=>{
 const s=table(5),merlin=s.players.find(p=>p.role==='merlin');
 suspicion(s,merlin.id).forEach((x,i)=>assert.equal(Math.round(x),s.players[i].team==='evil'?1:0));
});
