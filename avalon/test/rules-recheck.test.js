import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,roleList,QUEST_SIZES,GOOD_COUNTS} from '../src/engine.js';

const config=roles=>({roles,modules:[],assassinRole:'assassin',plotDeck:[]});
test('printed team and Quest counts match every five-through-ten-player tableau',()=>{
 assert.deepEqual(GOOD_COUNTS,{5:3,6:4,7:4,8:5,9:6,10:6});
 assert.deepEqual(QUEST_SIZES,{5:[2,3,2,3,3],6:[2,3,4,3,4],7:[2,3,3,4,4],8:[3,4,4,5,5],9:[3,4,4,5,5],10:[3,4,4,5,5]});
});
test('the printed five-player Percival rule requires Mordred or Morgana',()=>{
 assert.throws(()=>roleList(config(['percival']),5),/Percival.*Mordred.*Morgana/);
 assert(roleList(config(['percival','mordred']),5).includes('mordred'));
 assert(roleList(config(['percival','morgana']),5).includes('morgana'));
 assert(roleList(config(['percival']),6).includes('percival'));
});
test('a host may plan Percival before five players join but cannot start an illegal five-player setup',()=>{
 const state=createRoom('TEST','Host','p0');
 act(state,'p0',{type:'configure',roles:['percival']});
 for(let i=1;i<5;i++)join(state,`P${i}`,`p${i}`);
 const before=structuredClone(state);
 assert.throws(()=>act(state,'p0',{type:'start'}),/Percival.*Mordred.*Morgana/);
 assert.deepEqual(state,before);
 join(state,'P5','p5');
 act(state,'p0',{type:'start'});
 assert.equal(state.players.length,6);
 assert.equal(state.players.filter(p=>p.role==='percival').length,1);
});

function started(count){
 const state=createRoom('TEST','Host','p0');
 for(let i=1;i<count;i++)join(state,`P${i}`,`p${i}`);
 act(state,'p0',{type:'start'});
 return state;
}
const leader=state=>state.players[state.leader].id;
function approve(state){for(const player of state.players)act(state,player.id,{type:'vote',approve:true});}

test('every count and possible vote split follows strict majority, including even-count ties',()=>{
 for(let count=5;count<=10;count++)for(let approvals=0;approvals<=count;approvals++){
  const state=started(count);
  act(state,leader(state),{type:'propose',team:state.players.slice(0,QUEST_SIZES[count][0]).map(p=>p.id)});
  state.players.forEach((player,index)=>act(state,player.id,{type:'vote',approve:index<approvals}));
  assert.equal(state.phase,approvals>count/2?'quest':'team',`${count} players, ${approvals} approvals`);
  assert.equal(state.rejects,approvals>count/2?0:1);
 }
});

test('the fourth Quest applies the printed Fail threshold at all six player counts',()=>{
 for(let count=5;count<=10;count++)for(let fails=0;fails<=2;fails++){
  const state=started(count);state.quest=3;
  const saboteurs=state.players.filter(p=>p.team==='evil').slice(0,fails);
  const team=[...saboteurs,...state.players.filter(p=>p.team==='good').slice(0,QUEST_SIZES[count][3]-fails)];
  act(state,leader(state),{type:'propose',team:team.map(p=>p.id)});approve(state);
  for(const player of team)act(state,player.id,{type:'quest',card:player.team==='evil'?'fail':'success'});
  assert.equal(state.history[0].success,fails<(count>=7?2:1),`${count} players, ${fails} Fails`);
 }
});

test('an approved Team resets four prior rejections and the next Quest begins a fresh vote track',()=>{
 const state=started(5);
 for(let rejection=0;rejection<4;rejection++){
  act(state,leader(state),{type:'propose',team:['p0','p1']});
  for(const player of state.players)act(state,player.id,{type:'vote',approve:false});
 }
 const team=state.players.filter(p=>p.team==='good').slice(0,2).map(p=>p.id);
 act(state,leader(state),{type:'propose',team});approve(state);
 assert.equal(state.rejects,0);
 for(const id of team)act(state,id,{type:'quest',card:'success'});
 act(state,leader(state),{type:'propose',team:state.players.slice(0,3).map(p=>p.id)});
 for(const player of state.players)act(state,player.id,{type:'vote',approve:false});
 assert.equal(state.rejects,1);
 assert.notEqual(state.phase,'over');
});
