import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,act,viewGame} from '../src/engine.js';
import {tableAction,continueAutoTurn,tidyControls,majority} from '../src/table-controls.js';
const make=(n=3,mode='base')=>({turnClock:{key:'1:p0',startedAt:Date.now()-120000},game:newGame(Array.from({length:n},(_,i)=>({id:`p${i}`,name:`P${i}`})),{mode,seats:n},0,()=>0.5)});
const cards=g=>[...g.deck,...g.discard,...g.reveal,...g.players.flatMap(p=>[...p.hand,...p.pending,...p.coins,...p.fields.flat()])].map(c=>c.id).sort();
const vote=(r,pid,kind,yes=true)=>tableAction(r,pid,{type:'vote',kind,yes},()=>0.5);
test('market keep markers are active-only, reversible reminders and do not change card locations or trade legality',()=>{
  const r=make();r.game.phase='reveal';r.game=act(r.game,'p0',{type:'drawOne'},()=>0.5);const c=r.game.reveal[0],before=JSON.stringify(r.game);
  assert.throws(()=>tableAction(r,'p1',{type:'keepMarket',card:c.id,keep:true}));
  tableAction(r,'p0',{type:'keepMarket',card:c.id,keep:true});assert.deepEqual(r.marketKept,[c.id]);assert.equal(JSON.stringify(r.game),before);
  tableAction(r,'p0',{type:'keepMarket',card:c.id,keep:false});assert.deepEqual(r.marketKept,[]);
  r.game=act(r.game,'p0',{type:'drawOne'});tableAction(r,'p0',{type:'keepMarket',card:c.id,keep:true});
  r.game=act(r.game,'p0',{type:'offer',to:'p1',give:[c.id],want:[]});r.game=act(r.game,'p1',{type:'accept',offer:1,give:[]});tidyControls(r);assert.deepEqual(r.marketKept,[]);
});
test('draw vote needs a strict majority of all seats, allows withdrawal, and never final-harvests or awards a winner',()=>{
  for(const n of [3,4,5,6,7]){
    const r=make(n,n>5?'expanded':'base'),before=cards(r.game);
    vote(r,'p0','draw');vote(r,'p0','draw');assert.equal(r.votes.draw.length,1);
    vote(r,'p0','draw',false);assert.equal(r.votes.draw.length,0);
    for(let i=0;i<majority(n)-1;i++)vote(r,`p${i}`,'draw');assert.notEqual(r.game.phase,'finished');
    vote(r,`p${majority(n)-1}`,'draw');assert.equal(r.game.outcome,'agreed-draw');assert.equal(r.game.winner,null);assert.equal(r.game.ranking,null);assert.deepEqual(cards(r.game),before);
    assert.equal(viewGame(r.game,'p0').outcome,'agreed-draw');assert.throws(()=>vote(r,'p0','skip'));
  }
});
test('skip completes exactly one legal turn for all supported setups without trading or changing inventory',()=>{
  for(const [mode,n] of [['base',3],['base',4],['base',5],['expanded',3],['expanded',4],['expanded',5],['expanded',6],['expanded',7]]){
    const r=make(n,mode),before=cards(r.game),first=r.game.players[0].hand[0];
    for(let i=0;i<majority(n);i++)vote(r,`p${i}`,'skip');
    assert.equal(r.game.turn,2);assert.equal(r.game.active,1);assert.equal(r.game.phase,'hand');assert.equal(r.autoTurn,null);assert.deepEqual(cards(r.game),before);
    assert(r.game.log.some(x=>x.includes('plants')&&x.includes('from hand')));assert(!r.game.players[0].hand.some(c=>c.id===first.id));
    assert.equal(r.game.offers.length,0);assert.equal(r.game.players[0].hand.length,mode==='base'?7:5);
  }
});
test('skip waits for other players to plant their received beans then resumes required drawing',()=>{
  const r=make();r.game.phase='trade';const gift=r.game.players[0].hand[2];
  r.game=act(r.game,'p0',{type:'offer',to:'p1',give:[gift.id],want:[]});r.game=act(r.game,'p1',{type:'accept',offer:1,give:[]});
  vote(r,'p0','skip');vote(r,'p2','skip');assert.equal(r.game.phase,'plant');assert(r.autoTurn);assert.equal(r.game.players[1].pending[0].id,gift.id);
  r.game=act(r.game,'p1',{type:'plantReceived',card:gift.id,field:0});continueAutoTurn(r,()=>0.5);
  assert.equal(r.game.active,1);assert.equal(r.game.turn,2);assert.equal(r.autoTurn,null);
});
test('planting ballots are target-specific and autoplay respects field protection without ending the turn',()=>{
  const r=make(),g=r.game;
  const take=type=>g.deck.splice(g.deck.findIndex(c=>c.type===type),1)[0];
  const [active,recipient,other]=g.players;
  vote(r,'p2','skip');
  g.phase='plant';
  active.pending=[take('blue')];
  recipient.pending=[take('red'),take('red')];
  recipient.fields=[[take('blue')],[take('chili'),take('chili'),take('chili')],[take('soy')]];
  other.pending=[take('garden')];
  const before=cards(g),activeBefore=structuredClone(active);
  const cast=(pid,to)=>tableAction(r,pid,{type:'vote',kind:'skip',yes:true,scope:'plant',to},()=>0.5);
  assert.throws(()=>cast('p1','p1'),/still needs to act/);
  cast('p0','p1');cast('p1','p2');
  assert.deepEqual(r.votes.skip,[]);
  assert.deepEqual(r.votes.plantSkip,{p1:['p0'],p2:['p1']});
  cast('p2','p1');
  assert.equal(r.game.phase,'plant');
  assert.equal(r.game.turn,1);
  assert(!r.autoTurn);
  assert.deepEqual(r.game.players[0],activeBefore);
  assert.deepEqual(r.game.players[2].pending,other.pending);
  assert.deepEqual(r.game.players[1].fields.map(f=>f.map(c=>c.type)),[['blue'],['red','red'],['soy']]);
  assert.equal(r.game.players[1].coins.length,1);
  assert.deepEqual(r.votes.plantSkip,{p2:['p1']});
  assert.deepEqual(cards(r.game),before);
  r.game=act(r.game,'p2',{type:'plantReceived',card:other.pending[0].id,field:0});
  cast('p1','p0');cast('p2','p0');
  assert.equal(r.game.phase,'draw');
  assert.equal(r.game.turn,1);
  assert.equal(r.game.drawIndex,0);
  assert.equal(r.votes.plantSkip,undefined);
  assert.throws(()=>cast('p1','p0'),/phase changed/);
});
test('skip votes reset when the active turn changes; draw votes remain until withdrawn',()=>{
  const r=make();vote(r,'p0','skip');vote(r,'p1','draw');r.game.turn++;r.game.active=1;tidyControls(r);
  assert.deepEqual(r.votes.skip,[]);assert.deepEqual(r.votes.draw,['p1']);
});
test('turn nudge is targeted, has a 15-second cooldown, and cannot target the sender',()=>{
  const r=make();assert.throws(()=>tableAction(r,'p0',{type:'remindTurn'},Math.random,100000));
  tableAction(r,'p1',{type:'remindTurn'},Math.random,100000);assert.equal(r.reminder.to,'p0');assert.equal(r.reminder.from,'P1');
  assert.throws(()=>tableAction(r,'p1',{type:'remindTurn'},Math.random,114999),/15 seconds/);
  tableAction(r,'p2',{type:'remindTurn'},Math.random,100001);assert.equal(r.reminder.from,'P2');
  tableAction(r,'p1',{type:'remindTurn',to:'p0'},Math.random,115000);assert.equal(r.reminder.from,'P1');
});
test('planting nudges target any other player who still has received beans',()=>{
  const r=make();r.game.phase='plant';
  r.game.players[1].pending=[r.game.players[1].hand.pop()];
  r.game.players[2].pending=[r.game.players[2].hand.pop()];
  assert.throws(()=>tableAction(r,'p1',{type:'remindTurn',to:'p0'},Math.random,100000),/still needs to act/);
  assert.throws(()=>tableAction(r,'p1',{type:'remindTurn',to:'p1'},Math.random,100000),/still needs to act/);
  tableAction(r,'p0',{type:'remindTurn',to:'p2'},Math.random,100000);
  assert.equal(r.reminder.to,'p2');assert.equal(r.reminder.phase,'plant');
  r.game=act(r.game,'p2',{type:'plantReceived',card:r.game.players[2].pending[0].id,field:0});
  assert.throws(()=>tableAction(r,'p0',{type:'remindTurn',to:'p2'},Math.random,120000),/still needs to act/);
  tableAction(r,'p0',{type:'remindTurn',to:'p1'},Math.random,120000);
  assert.equal(r.reminder.to,'p1');
});
test('auto turn safely waits when only another player can refill an empty deck',()=>{
  const r=make();r.game.phase='draw';r.game.deck=[];r.game.discard=[];r.game.awaitingShuffle=true;
  vote(r,'p1','skip');vote(r,'p2','skip');assert(r.autoTurn);assert.equal(r.game.phase,'draw');
});

test('skip voting is gated at exactly two minutes and phase changes do not reset the clock',()=>{
  const r=make();r.turnClock={key:'1:p0',startedAt:100000};
  assert.throws(()=>tableAction(r,'p1',{type:'vote',kind:'skip',yes:true},Math.random,219999),/two minutes/);
  tableAction(r,'p1',{type:'vote',kind:'skip',yes:true},Math.random,220000);
  assert.deepEqual(r.votes.skip,['p1']);assert.equal(r.turnClock.startedAt,100000);
  r.game.phase='trade';tidyControls(r,250000);assert.equal(r.turnClock.startedAt,100000);
  r.game.active=1;r.game.turn++;tidyControls(r,260000);assert.equal(r.turnClock.startedAt,260000);
  assert.throws(()=>tableAction(r,'p0',{type:'vote',kind:'skip',yes:true},Math.random,260001),/two minutes/);
});
test('vote changes log grey system events, deduplicate repeats, and permit withdrawals',()=>{
 const r=make();vote(r,'p1','draw');const length=r.game.log.length;vote(r,'p1','draw');assert.equal(r.game.log.length,length);
 assert.equal(r.game.logEntries.at(-1).actor,null);assert.match(r.game.log.at(-1),/P1 votes/);
 vote(r,'p1','draw',false);assert.match(r.game.log.at(-1),/withdraws/);assert.equal(r.game.logEntries.at(-1).actor,null);
});
