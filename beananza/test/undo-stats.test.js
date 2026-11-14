import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,act,viewGame,BEANS} from '../src/engine.js';
const fresh=()=>newGame([0,1,2].map(i=>({id:`p${i}`,name:`Player ${i}`})),{mode:'base',seats:3},0,()=>.5);
let serial=0;
const cards=(type,n)=>Array.from({length:n},()=>({id:`test-${serial++}`,type}));
const plain=g=>{const {undo,...rest}=g;return rest;};
test('multiple plants and harvests undo in exact reverse order including hand order, gold, discard and stats',()=>{
  let g=fresh();g.players[0].hand=cards('blue',5);g.players[0].fields[1]=cards('red',3);
  const before=structuredClone(g);
  for(const a of [{type:'plantHand',field:0},{type:'harvest',field:1},{type:'plantHand',field:0}])g=act(g,'p0',a);
  assert.equal(g.players[0].coins.length,2);assert.equal(g.planted,2);
  for(let i=0;i<3;i++)g=act(g,'p0',{type:'undo'});
  assert.deepEqual(plain(g),before);assert.throws(()=>act(g,'p0',{type:'undo'}));
});
test('another player cannot undo a move; latest actor must undo first',()=>{
  let g=fresh();g.players[1].fields[0]=cards('red',2);
  g=act(g,'p0',{type:'plantHand',field:0});assert.throws(()=>act(g,'p1',{type:'undo'}));
  g=act(g,'p1',{type:'harvest',field:0});assert.throws(()=>act(g,'p0',{type:'undo'}));
  g=act(g,'p1',{type:'undo'});assert(viewGame(g,'p0').canUndo);g=act(g,'p0',{type:'undo'});assert.equal(g.planted,0);
});
test('phase changes, offers, trades, reveals and draws permanently close earlier undo history',()=>{
  let g=fresh();g=act(g,'p0',{type:'plantHand',field:0});g=act(g,'p0',{type:'beginTrade'});
  assert.throws(()=>act(g,'p0',{type:'undo'}));g=act(g,'p0',{type:'drawOne'});assert.throws(()=>act(g,'p0',{type:'undo'}));
  g=act(g,'p0',{type:'drawOne'});g.players[0].fields[1]=cards('blue',4);g=act(g,'p0',{type:'harvest',field:1});assert(viewGame(g,'p0').canUndo);
  g=act(g,'p0',{type:'offer',to:'p1',give:[g.players[0].hand[0].id],want:[]});assert.throws(()=>act(g,'p0',{type:'undo'}));
  g=act(g,'p1',{type:'accept',offer:1,give:[]});assert.throws(()=>act(g,'p1',{type:'undo'}));
  g.phase='draw';g=act(g,'p0',{type:'drawOne'});assert.throws(()=>act(g,'p0',{type:'undo'}));
});
test('received planting and intervening harvests remain undoable until drawing starts',()=>{
  let g=fresh();g.phase='plant';g.drawIndex=2;g.players[0].pending=cards('red',2);const first=g.players[0].pending[0];
  g=act(g,'p0',{type:'plantReceived',field:0,card:first.id});assert(viewGame(g,'p0').canUndo);
  g=act(g,'p0',{type:'undo'});assert.equal(g.players[0].pending[0].id,first.id);
  g=act(g,'p0',{type:'plantReceived',field:0,card:first.id});
  const beforeLast=structuredClone(g),last=g.players[0].pending[0];
  g=act(g,'p0',{type:'plantReceived',field:0,card:last.id});
  assert.equal(g.phase,'draw');assert(viewGame(g,'p0').canUndo);assert(!viewGame(g,'p1').canUndo);
  g=act(g,'p0',{type:'harvest',field:0});
  g=act(g,'p0',{type:'undo'});
  assert.equal(g.phase,'draw');
  g=act(g,'p0',{type:'undo'});
  assert.deepEqual(g,beforeLast);
  g=act(g,'p0',{type:'plantReceived',field:0,card:last.id});
  g=act(g,'p0',{type:'drawOne'});
  assert.equal(g.phase,'draw');assert.equal(g.drawIndex,1);
  assert.throws(()=>act(g,'p0',{type:'undo'}));
});
test('post-trade harvest undo restores a reshuffled deck and both bounded log entries',()=>{
  let g=fresh();g.phase='draw';g.deck=[];g.discard=[];g.awaitingShuffle=true;g.players[0].fields[0]=cards('blue',4);
  g.log=Array.from({length:100},(_,i)=>`Log ${i}`);g.logEntries=g.log.map(text=>({text,actor:null,gold:null}));
  const before=structuredClone(g);
  g=act(g,'p0',{type:'harvest',field:0},()=>.5);assert(g.deck.length);assert(viewGame(g,'p0').canUndo);
  g=act(g,'p0',{type:'undo'});
  assert.deepEqual(plain(g),before);
  g=act(g,'p0',{type:'harvest',field:0},()=>.5);
  g=act(g,'p0',{type:'drawRemaining'},()=>.5);
  assert.throws(()=>act(g,'p0',{type:'undo'}));
});
test('zero-value dig-up obeys singleton protection and can be undone',()=>{
  let g=fresh();g.players[0].fields=[cards('red',1),cards('blue',2),[]];
  assert.throws(()=>act(g,'p0',{type:'harvest',field:0}),/protection/);
  g=act(g,'p0',{type:'harvest',field:1});assert.equal(g.players[0].stats.wasted,2);assert.equal(g.players[0].coins.length,0);
  g=act(g,'p0',{type:'undo'});assert.equal(g.players[0].stats.wasted,0);assert.equal(g.players[0].fields[1].length,2);
});
test('waste counts exact surplus for every bean type including missing one-coin thresholds',()=>{
  for(const [type,b] of Object.entries(BEANS))for(let count=1;count<=b.count;count++){
    let g=fresh();g.players[0].fields[0]=cards(type,count);g=act(g,'p0',{type:'harvest',field:0});
    const threshold=b.thresholds.filter(([n])=>n<=count).at(-1)?.[0]??0;
    assert.equal(g.players[0].stats.wasted,count-threshold,`${type} ${count}`);
  }
  let g=fresh();g.players[0].fields[0]=cards('blue',9);g=act(g,'p0',{type:'harvest',field:0});assert.equal(g.players[0].stats.wasted,1);
});
test('accepted two-way trades and one-way gifts count exactly once in either direction',()=>{
  let g=fresh();g.phase='trade';g.players[0].hand=cards('blue',6);g.players[1].hand=cards('red',4);
  const deal=(give,want,response)=>{g=act(g,'p0',{type:'offer',to:'p1',give,want});g=act(g,'p1',{type:'accept',offer:g.offerSerial,give:response});};
  deal([g.players[0].hand[0].id],['red'],[g.players[1].hand[0].id]);
  assert.equal(g.players[0].stats.trades,1);assert.equal(g.players[1].stats.trades,1);
  deal(g.players[0].hand.slice(0,2).map(c=>c.id),[],[]);
  assert.equal(g.players[0].stats.given,2);assert.equal(g.players[1].stats.received,2);
  deal([],['red'],[g.players[1].hand[0].id]);
  assert.equal(g.players[1].stats.given,1);assert.equal(g.players[0].stats.received,1);
  assert.equal(g.players[0].stats.trades,1);assert.throws(()=>act(g,'p1',{type:'accept',offer:g.offerSerial,give:[]}));
  assert.equal(viewGame(g,'p0').players[1].stats,undefined);
});
test('final scoring preserves pre-harvest field display, includes waste, ranks everyone and prevents undo',()=>{
  let g=fresh();g.phase='draw';g.exhaustions=2;g.deck=cards('red',1);g.players[0].fields[0]=cards('blue',9);
  g=act(g,'p0',{type:'drawOne'});assert.equal(g.phase,'finished');assert.equal(g.ranking.length,3);
  assert.equal(g.finalFields[0].fields[0].count,9);assert.equal(g.players[0].fields[0].length,0);assert.equal(g.players[0].stats.wasted,1);
  assert.equal(g.players[0].coins.length,3);assert.throws(()=>act(g,'p0',{type:'undo'}));
  assert(viewGame(g,'p1').players.every(p=>p.stats));
});
test('undo restores a full bounded log and stores compact deltas instead of game snapshots',()=>{
  let g=fresh();g.log=Array.from({length:100},(_,i)=>`Log ${i}`);g.logEntries=g.log.map(text=>({text,actor:null,gold:null}));const before=structuredClone(g);
  g=act(g,'p0',{type:'plantHand',field:0});assert.equal(g.log.length,100);
  assert(!JSON.stringify(g.undo).includes('"deck"'));assert(!JSON.stringify(g.undo).includes('"hand":'));
  g=act(g,'p0',{type:'undo'});assert.deepEqual(plain(g),before);
});
