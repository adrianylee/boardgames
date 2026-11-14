import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BEANS,payout,beanTypes,newGame,act,canHarvest,viewGame} from '../src/engine.js';
const members=n=>Array.from({length:n},(_,i)=>({id:`p${i}`,name:`Player ${i}`}));
const fresh=(n=3,mode='base',starting=0)=>newGame(members(n),{mode,seats:n},starting,()=>0.5);
let serial=0;const c=type=>({type,id:`fixture-${serial++}`});
function field(type,n){return Array.from({length:n},()=>c(type));}
function fixture(phase='trade',n=3,mode='base') {
  const g=fresh(n,mode);g.phase=phase;g.reveal=[];g.players.forEach(p=>{p.hand=[];p.pending=[];p.fields=p.fields.map(()=>[]);});return g;
}
function inventory(g){return [...g.deck,...g.discard,...g.reveal,...g.players.flatMap(p=>[...p.hand,...p.pending,...p.coins,...p.fields.flat()])];}
function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
for(const [n,mode,total,fields] of [[3,'base',104,3],[4,'base',104,2],[5,'base',104,2],[3,'expanded',150,3],[4,'expanded',130,2],[5,'expanded',130,2],[6,'expanded',144,2],[7,'expanded',144,2]]) {
  test(`${mode} ${n}: deck composition, five cards per player, ${fields} fields`,()=>{
    const g=fresh(n,mode);assert.equal(inventory(g).length,total);assert.equal(g.deck.length,total-5*n);
    for(const p of g.players){assert.equal(p.hand.length,5);assert.equal(p.fields.length,fields);}
    for(const type of beanTypes(mode,n))assert.equal(inventory(g).filter(c=>c.type===type).length,BEANS[type].count);
  });
}
test('expanded five excludes Coffee; six/seven excludes Cocoa and Garden',()=>{assert(!beanTypes('expanded',5).includes('coffee'));for(const n of [6,7]){assert(!beanTypes('expanded',n).includes('garden'));assert(!beanTypes('expanded',n).includes('cocoa'));assert(beanTypes('expanded',n).includes('coffee'));}});
test('invalid modes, counts, starter and incomplete room are rejected',()=>{
  for(const s of [{mode:'base',seats:2},{mode:'base',seats:6},{mode:'expanded',seats:2},{mode:'expanded',seats:8},{mode:'wat',seats:3}])assert.throws(()=>newGame(members(s.seats),s));
  assert.throws(()=>newGame(members(3),{mode:'base',seats:4}));assert.throws(()=>fresh(3,'base',3));
});
const meters={blue:[[4,1],[6,2],[8,3],[10,4]],chili:[[3,1],[6,2],[8,3],[9,4]],stink:[[3,1],[5,2],[7,3],[8,4]],green:[[3,1],[5,2],[6,3],[7,4]],soy:[[2,1],[4,2],[6,3],[7,4]],blackeyed:[[2,1],[4,2],[5,3],[6,4]],red:[[2,1],[3,2],[4,3],[5,4]],garden:[[2,2],[3,3]],cocoa:[[2,2],[3,3],[4,4]],wax:[[4,1],[8,2],[11,3],[13,4]],coffee:[[4,1],[7,2],[10,3],[12,4]]};
for(const [type,thresholds] of Object.entries(meters))test(`${type}: all payout boundaries, including zero and cap`,()=>{
  for(let n=0;n<=BEANS[type].count+3;n++){const expected=thresholds.filter(([min])=>n>=min).at(-1)?.[1]??0;assert.equal(payout(type,n),expected);}
});
test('first bean mandatory, optional second, never third; cannot bypass hand order',()=>{
  let g=fixture('hand');g.players[0].hand=[c('blue'),c('chili'),c('red')];const ids=g.players[0].hand.map(c=>c.id);
  assert.throws(()=>act(g,'p0',{type:'beginTrade'}),/first/);
  assert.throws(()=>act(g,'p0',{type:'plantHand',field:0,expectedCard:ids[1]}),/front/);
  g=act(g,'p0',{type:'plantHand',field:0,card:ids[2]});assert.equal(g.players[0].fields[0][0].id,ids[0]);
  g=act(g,'p0',{type:'plantHand',field:1});assert.equal(g.players[0].fields[1][0].id,ids[1]);
  assert.throws(()=>act(g,'p0',{type:'plantHand',field:2}));g=act(g,'p0',{type:'beginTrade'});assert.equal(g.phase,'reveal');
});
test('can decline second bean and can skip an empty hand',()=>{
  let g=fixture('hand');g.players[0].hand=[c('red'),c('blue')];g=act(g,'p0',{type:'plantHand',field:0});g=act(g,'p0',{type:'beginTrade'});assert.equal(g.players[0].hand.length,1);
  assert.equal(act(fixture('hand'),'p0',{type:'beginTrade'}).phase,'reveal');
});
test('wrong player/phase, invalid field and mixed field are rejected atomically',()=>{
  const g=fixture('hand');g.players[0].hand=[c('red')];g.players[0].fields[0]=field('blue',4);const before=JSON.stringify(g);
  for(const [pid,a] of [['p1',{type:'plantHand',field:0}],['p0',{type:'plantHand',field:-1}],['p0',{type:'plantHand',field:0}],['intruder',{type:'harvest',field:0}],['p0',{type:'sortHand'}]])assert.throws(()=>act(g,pid,a));
  assert.equal(JSON.stringify(g),before);
});
test('same bean may occupy multiple fields; empty fields do not defeat protection',()=>{
  let g=fixture('hand');g.players[0].hand=[c('blue')];g.players[0].fields[0]=field('blue',1);g=act(g,'p0',{type:'plantHand',field:1});assert.equal(g.players[0].fields[1][0].type,'blue');
  g.players[0].fields[0]=field('red',1);g.players[0].fields[1]=field('blue',2);assert.equal(canHarvest(g.players[0],0),false);assert.equal(canHarvest(g.players[0],2),false);
});
test('harvest at any phase, out of turn; protection and zero-value harvest',()=>{
  for(const phase of ['hand','reveal','trade','plant','draw']){
    let g=fixture(phase);g.players[1].fields[0]=field('red',1);g.players[1].fields[1]=field('blue',4);
    assert.throws(()=>act(g,'p1',{type:'harvest',field:0}),/protection/);
    g=act(g,'p1',{type:'harvest',field:1});assert.equal(g.players[1].coins.length,1);assert.equal(g.discard.length,3);assert.equal(g.players[1].fields[1].length,0);
    assert.equal(g.logEntries.at(-1).sound,'cash');
    g=act(g,'p1',{type:'harvest',field:0});assert.equal(g.players[1].coins.length,1);assert.equal(g.discard.length,4);
    assert.equal(g.logEntries.at(-1).sound,'dig');
  }
});
test('singletons may be harvested when all other fields are singleton or empty',()=>{
  const g=fixture();g.players[1].fields[0]=field('red',1);g.players[1].fields[1]=field('garden',1);assert.equal(canHarvest(g.players[1],0),true);
});
test('non-active players cannot trade each other, fields or received cards',()=>{
  const g=fixture();g.players[1].hand=[c('red')];g.players[0].pending=[c('blue')];g.players[0].fields[0]=field('chili',3);
  assert.throws(()=>act(g,'p1',{type:'offer',to:'p2',give:[g.players[1].hand[0].id],want:[]}));
  for(const card of [g.players[0].pending[0],g.players[0].fields[0][0]])assert.throws(()=>act(g,'p0',{type:'offer',to:'p1',give:[card.id],want:[]}));
});
test('offer is nonbinding until accepted; any hand positions, arbitrary ratios, order preserved',()=>{
  let g=fixture();g.players[0].hand=[c('blue'),c('red'),c('soy'),c('chili')];g.players[1].hand=[c('green'),c('red'),c('green')];
  const original=g.players[0].hand.map(c=>c.id),give=[original[1],original[3]],response=g.players[1].hand[0].id;
  g=act(g,'p0',{type:'offer',to:'p1',give,want:['green']});assert.deepEqual(g.players[0].hand.map(c=>c.id),original);
  g=act(g,'p1',{type:'accept',offer:1,give:[response]});assert.deepEqual(g.players[0].hand.map(c=>c.id),[original[0],original[2]]);
  assert.equal(g.logEntries.at(-1).sound,'cash');
  assert.deepEqual(g.players[0].pending.map(c=>c.type),['green']);assert.deepEqual(g.players[1].pending.map(c=>c.type),['red','chili']);
  assert.equal(g.players[1].hand.length,2);assert.throws(()=>act(g,'p1',{type:'offer',to:'p0',give:[give[0]],want:[]}));
});
test('trade both revealed beans, including using a revealed bean to accept another player offer',()=>{
  let g=fixture();g.reveal=[c('blue'),c('red')];g.players[1].hand=[c('green')];
  g=act(g,'p1',{type:'offer',to:'p0',give:[g.players[1].hand[0].id],want:['blue','red']});
  g=act(g,'p0',{type:'accept',offer:1,give:g.reveal.map(c=>c.id)});assert.equal(g.reveal.length,0);assert.equal(g.players[1].pending.length,2);
});
test('gifts in either direction require acceptance; no blank or duplicate offers',()=>{
  let g=fixture();g.players[0].hand=[c('red')];g.players[1].hand=[c('blue')];
  assert.throws(()=>act(g,'p0',{type:'offer',to:'p1',give:[],want:[]}));
  assert.throws(()=>act(g,'p0',{type:'offer',to:'p1',give:[g.players[0].hand[0].id,g.players[0].hand[0].id],want:[]}));
  g=act(g,'p0',{type:'offer',to:'p1',give:[g.players[0].hand[0].id],want:[]});assert.equal(g.players[1].pending.length,0);
  g=act(g,'p1',{type:'cancel',offer:1});assert.equal(g.players[0].hand.length,1);
  g=act(g,'p0',{type:'offer',to:'p1',give:[],want:['blue']});g=act(g,'p1',{type:'accept',offer:2,give:[g.players[1].hand[0].id]});assert.equal(g.players[0].pending[0].type,'blue');
  assert.equal(g.logEntries.at(-1).sound,'gift');
});
test('invalid trade responses cannot steal cards; reject nonrecipient, wrong types, duplicate IDs',()=>{
  let g=fixture();g.players[0].hand=[c('red')];g.players[1].hand=[c('blue'),c('green')];
  g=act(g,'p0',{type:'offer',to:'p1',give:[g.players[0].hand[0].id],want:['green']});const before=JSON.stringify(g);
  for(const [pid,ids] of [['p2',[]],['p1',[g.players[1].hand[0].id]],['p1',[g.players[1].hand[1].id,g.players[1].hand[1].id]],['p1',['not-real']]])assert.throws(()=>act(g,pid,{type:'accept',offer:1,give:ids}));
  assert.equal(JSON.stringify(g),before);
});
test('accepted trade invalidates overlapping offers and cannot execute twice',()=>{
  let g=fixture();g.players[0].hand=[c('red')];const id=g.players[0].hand[0].id;
  for(const to of ['p1','p2'])g=act(g,'p0',{type:'offer',to,give:[id],want:[]});
  g=act(g,'p1',{type:'accept',offer:1,give:[]});assert.equal(g.offers.length,0);assert.throws(()=>act(g,'p2',{type:'accept',offer:2,give:[]}));
});
test('only active player closes trade; all new beans planted in chosen order before drawing',()=>{
  let g=fixture();g.reveal=[c('blue'),c('red')];g.players[1].pending=[c('soy')];
  assert.throws(()=>act(g,'p1',{type:'endTrade'}));assert.throws(()=>act(g,'p1',{type:'plantReceived',card:g.players[1].pending[0].id,field:0}));
  g=act(g,'p0',{type:'endTrade'});assert.equal(g.players[0].pending.length,2);assert.equal(g.phase,'plant');
  g=act(g,'p0',{type:'plantReceived',card:g.players[0].pending[1].id,field:0});assert.equal(g.players[0].fields[0][0].type,'red');
  g=act(g,'p0',{type:'plantReceived',card:g.players[0].pending[0].id,field:1});assert.equal(g.phase,'plant');assert.throws(()=>act(g,'p0',{type:'drawOne'}));
  g=act(g,'p1',{type:'plantReceived',card:g.players[1].pending[0].id,field:0});assert.equal(g.phase,'draw');
});
test('no hand cards may be planted during phase 3',()=>{const g=fixture('plant');g.players[0].hand=[c('red')];assert.throws(()=>act(g,'p0',{type:'plantReceived',card:g.players[0].hand[0].id,field:0}));assert.throws(()=>act(g,'p0',{type:'plantHand',field:0}));});
test('base draws three in order at back, then next turn',()=>{
  let g=fixture('draw');const head=c('red');g.players[0].hand=[head];const next=g.deck.slice(0,3);
  for(let i=0;i<3;i++)g=act(g,'p0',{type:'drawOne'});
  assert.deepEqual(g.players[0].hand,[head,...next]);assert.equal(g.active,1);assert.equal(g.phase,'hand');
});
test('expanded draws one each clockwise from active player, not three/four to active player',()=>{
  let g=fixture('draw',7,'expanded');g.active=4;const cards=g.deck.slice(0,7);
  for(let i=0;i<7;i++)g=act(g,'p4',{type:'drawOne'});
  for(let i=0;i<7;i++)assert.equal(g.players[(4+i)%7].hand[0].id,cards[i].id);
  assert.equal(g.active,5);assert.equal(g.phase,'hand');
});
test('reshuffle immediately on last card; coins never reshuffled',()=>{
  let g=fixture('reveal');g.deck=[c('red')];g.discard=field('blue',3);g.players[0].coins=field('garden',2);const coins=g.players[0].coins.map(c=>c.id);
  g=act(g,'p0',{type:'drawOne'},()=>0.5);assert.equal(g.exhaustions,1);assert.equal(g.deck.length,3);assert.equal(g.discard.length,0);assert(g.deck.every(c=>!coins.includes(c.id)));assert.equal(g.reveal[0].type,'red');
});
test('empty discard does not invent cards, consume extra exhaustion or end early',()=>{
  let g=fixture('reveal');g.deck=[c('red')];g.discard=[];g.players[1].fields[0]=field('blue',3);
  g=act(g,'p0',{type:'drawOne'});assert.equal(g.exhaustions,1);assert.equal(g.awaitingShuffle,true);
  assert.throws(()=>act(g,'p0',{type:'drawOne'}),/harvest/);
  g=act(g,'p1',{type:'harvest',field:0},()=>0.5);assert.equal(g.deck.length,3);assert.equal(g.exhaustions,1);g=act(g,'p0',{type:'drawOne'});assert.equal(g.phase,'trade');
});
for(const last of [1,2])test(`third exhaustion in phase 2 (${last} revealed) finishes trade and planting, skips draw`,()=>{
  let g=fixture('reveal');g.exhaustions=2;g.deck=field('red',last);g.discard=field('blue',5);
  for(let i=0;i<last;i++)g=act(g,'p0',{type:'drawOne'});assert.equal(g.phase,'trade');assert.equal(g.deck.length,0);assert.equal(g.finalTurn,true);assert.equal(g.discard.length,5);
  g=act(g,'p0',{type:'endTrade'});while(g.phase==='plant')g=act(g,'p0',{type:'plantReceived',card:g.players[0].pending[0].id,field:0});
  assert.equal(g.phase,'finished');assert.equal(g.players[0].coins.length,last===2?1:0);
});
test('the last market bean can be traded and final harvest waits for both players to plant',()=>{
  let g=fixture('reveal');g.exhaustions=2;g.deck=field('red',1);
  g.players[0].fields[0]=field('blue',8);
  g.players[1].fields[0]=field('red',1);g.players[1].hand=field('blue',1);
  g.players[2].fields[0]=field('garden',1);
  g=act(g,'p0',{type:'drawOne'});
  assert.equal(g.phase,'trade');
  g=act(g,'p0',{type:'offer',to:'p1',give:[g.reveal[0].id],want:['blue']});
  g=act(g,'p1',{type:'accept',offer:g.offerSerial,give:[g.players[1].hand[0].id]});
  g=act(g,'p0',{type:'endTrade'});
  const plant=pid=>act(g,pid,{type:'plantReceived',field:0,card:g.players.find(p=>p.id===pid).pending[0].id});
  g=plant('p0');
  assert.equal(g.phase,'plant');assert.equal(g.players[0].coins.length,0);
  g=plant('p1');
  assert.equal(g.phase,'finished');
  assert.deepEqual(g.players.map(p=>p.coins.length),[3,1,0]);
  assert.deepEqual(g.players.map(p=>p.stats.wasted),[1,0,0]);
  assert.equal(g.players[2].fields[0].length,1);
  assert.equal(viewGame(g,'p2').players[2].fields[0].canHarvest,false);
  assert(!g.logEntries.some(e=>e.sound==='dig'));
});
test('post-trade auto-plant fills matching fields before empty fields and rejects a partial fit',()=>{
  const g=fixture('plant'),p=g.players[1];
  p.fields=[[],field('blue',1),field('red',1)];
  p.pending=[c('blue'),c('soy'),c('soy'),c('garden')];
  const before=structuredClone(g);
  assert.throws(()=>act(g,'p1',{type:'autoPlant'}),/All received beans must fit/);
  assert.deepEqual(g,before);
  p.pending.pop();
  assert.throws(()=>act({...g,phase:'trade'},'p1',{type:'autoPlant'}),/only available/);
  const planted=act(g,'p1',{type:'autoPlant'});
  assert.equal(planted.phase,'draw');assert.equal(planted.active,0);
  assert.deepEqual(planted.players[1].fields.map(f=>f.map(c=>c.type)),[['soy','soy'],['blue','blue'],['red']]);
  const undone=act(planted,'p1',{type:'undo'});
  assert.equal(undone.phase,'plant');assert.equal(undone.players[1].pending[0].id,p.pending[2].id);
});
test('third exhaustion in base phase 4 ends immediately even on first of three draws',()=>{
  let g=fixture('draw');g.exhaustions=2;g.deck=[c('red')];g.discard=field('blue',5);g.players[1].fields[0]=field('garden',2);
  g=act(g,'p0',{type:'drawOne'});assert.equal(g.phase,'finished');assert.equal(g.players[0].hand.length,1);assert.equal(g.players[1].coins.length,2);assert.equal(g.winner,'p1');assert.throws(()=>act(g,'p1',{type:'harvest',field:0}));
});
test('expanded final exhaustion stops clockwise draw partway through',()=>{
  let g=fixture('draw',7,'expanded');g.active=5;g.exhaustions=2;g.deck=[c('red'),c('blue')];g=act(g,'p5',{type:'drawOne'});g=act(g,'p5',{type:'drawOne'});assert.equal(g.phase,'finished');assert.equal(g.players[5].hand.length,1);assert.equal(g.players[6].hand.length,1);assert.equal(g.players[0].hand.length,0);
});
test('ties use clockwise distance from chosen starter, not hand count or shared win',()=>{
  let g=fresh(5,'base',3);g.phase='draw';g.exhaustions=2;g.deck=[c('red')];g.players[0].hand=field('garden',20);g=act(g,'p3',{type:'drawOne'});assert.equal(g.winner,'p2');assert.deepEqual(g.ranking.map(r=>r.id),['p2','p1','p0','p4','p3']);
});
test('private projection omits other hands, all deck identities, coin card identities and opponent gold',()=>{
  const g=fresh();g.players[1].coins=field('red',2);const v=viewGame(g,'p0');const wire=JSON.stringify(v);
  assert.equal(v.players[0].hand.length,5);assert.equal(v.players[1].hand,undefined);assert.equal(v.players[1].gold,undefined);assert(!wire.includes(g.deck[0].id));assert(!wire.includes(g.players[1].hand[0].id));assert(!wire.includes(g.players[1].coins[0].id));assert(!('deck' in v));
});
// Complete randomized games exercise phase transitions, inventories, harvests, gifts,
// reshuffles, final scoring, and all requested room sizes. The bot is test-only.
for(const [n,mode] of [[3,'base'],[4,'base'],[5,'base'],[3,'expanded'],[4,'expanded'],[5,'expanded'],[6,'expanded'],[7,'expanded']])test(`20 complete seeded ${mode} ${n}-player games conserve every physical card`,()=>{
  for(let seed=1;seed<=20;seed++){
    const rng=seeded(seed);let g=newGame(members(n),{mode,seats:n},seed%n,rng);const original=inventory(g).map(c=>c.id).sort();let actions=0;
    const run=(pid,a)=>{g=act(g,pid,a,rng);actions++;const cards=inventory(g);assert.deepEqual(cards.map(c=>c.id).sort(),original);assert.equal(new Set(cards.map(c=>c.id)).size,cards.length);};
    const plantInto=(pid,card,type)=>{
      const p=g.players.find(p=>p.id===pid);let i=p.fields.findIndex(f=>f[0]?.type===card.type);if(i<0)i=p.fields.findIndex(f=>!f.length);
      if(i<0){i=p.fields.map((f,index)=>({index,n:f.length,ok:canHarvest(p,index)})).filter(x=>x.ok).sort((a,b)=>a.n-b.n)[0].index;run(pid,{type:'harvest',field:i});}
      run(pid,{type,field:i,card:card.id});
    };
    while(g.phase!=='finished'&&actions<10000){
      const p=g.players[g.active];
      if(g.awaitingShuffle){const q=g.players.find(p=>p.fields.some((f,i)=>canHarvest(p,i)&&f.length>payout(f[0]?.type,f.length)));assert(q,'Simulation cannot refill deck');run(q.id,{type:'harvest',field:q.fields.findIndex((f,i)=>canHarvest(q,i)&&f.length>payout(f[0]?.type,f.length))});continue;}
      if(g.phase==='hand'){if(g.planted===0&&p.hand.length)plantInto(p.id,p.hand[0],'plantHand');else run(p.id,{type:'beginTrade'});}
      else if(['reveal','draw'].includes(g.phase))run(p.id,{type:'drawOne'});
      else if(g.phase==='trade'){
        if(rng()<0.6&&g.reveal.length){const next=g.players[(g.active+1)%n];run(p.id,{type:'offer',to:next.id,give:[g.reveal[0].id],want:[]});run(next.id,{type:'accept',offer:g.offerSerial,give:[]});}
        run(p.id,{type:'endTrade'});
      }else if(g.phase==='plant'){const q=g.players.find(p=>p.pending.length);plantInto(q.id,q.pending[Math.floor(rng()*q.pending.length)],'plantReceived');}
    }
    assert.equal(g.phase,'finished',`seed ${seed} timed out`);assert.equal(g.exhaustions,mode==='expanded'&&n===3?2:3);assert(g.players.every(p=>p.fields.every(f=>payout(f[0]?.type,f.length)===0)));assert(g.winner);
  }
});

test('printed bean quantities are exact, independently of the deck builder',()=>{
  assert.deepEqual(Object.fromEntries(Object.entries(BEANS).map(([t,b])=>[t,b.count])),{blue:20,chili:18,stink:16,green:14,soy:12,blackeyed:10,red:8,garden:6,cocoa:4,wax:22,coffee:24});
});
test('every bean harvest converts physical field cards to coins and only returns the remainder to the deck',()=>{
  for(const [type,thresholds] of Object.entries(meters))for(const [n,value] of thresholds){
    let g=fixture('reveal',5,'expanded');const cards=field(type,n),ids=cards.map(c=>c.id);
    g.players[1].fields[0]=cards;g.deck=[c('blue')];g.discard=[];
    g=act(g,'p1',{type:'harvest',field:0});
    assert.equal(g.players[1].coins.length,value);assert.equal(g.discard.length,n-value);
    assert.deepEqual([...g.players[1].coins,...g.discard].map(c=>c.id).sort(),[...ids].sort());
    g=act(g,'p0',{type:'drawOne'},()=>0.5);
    assert.equal(g.exhaustions,1);assert.equal(g.deck.length,n-value);
    const coinIds=new Set(g.players[1].coins.map(c=>c.id));assert(g.deck.every(c=>!coinIds.has(c.id)));
  }
});
test('withdrawn or declined deals can be reoffered with changed terms and need fresh consent',()=>{
  let g=fixture();g.players[0].hand=[c('red'),c('blue')];g.players[1].hand=[c('green')];
  const original=g.players.map(p=>p.hand.map(c=>c.id));
  g=act(g,'p0',{type:'offer',to:'p1',give:[original[0][0]],want:['green']});
  g=act(g,'p0',{type:'cancel',offer:1});
  g=act(g,'p0',{type:'offer',to:'p1',give:[original[0][0]],want:[]});
  assert.deepEqual(g.players.map(p=>p.hand.map(c=>c.id)),original);
  assert.throws(()=>act(g,'p1',{type:'accept',offer:1,give:[original[1][0]]}));
  g=act(g,'p1',{type:'cancel',offer:2});
  g=act(g,'p0',{type:'offer',to:'p1',give:[original[0][0]],want:[]});
  assert.equal(g.players[1].pending.length,0);
  g=act(g,'p1',{type:'accept',offer:3,give:[]});
  assert.deepEqual(g.players[0].hand.map(c=>c.id),[original[0][1]]);
  assert.equal(g.players[1].pending[0].id,original[0][0]);
});
test('expanded draws append one card without moving any existing hand positions',()=>{
  for(const n of [3,4,5,6,7]){
    let g=fresh(n,'expanded',n-1);g.phase='draw';const old=g.players.map(p=>p.hand.map(c=>c.id)),drawn=g.deck.slice(0,n);
    for(let i=0;i<n;i++)g=act(g,`p${n-1}`,{type:'drawOne'});
    for(let i=0;i<n;i++){const pi=(n-1+i)%n;assert.deepEqual(g.players[pi].hand.map(c=>c.id),[...old[pi],drawn[i].id]);}
  }
});

for(const [mode,n,passes] of [['base',3,3],['base',4,3],['base',5,3],['expanded',3,2],['expanded',4,3],['expanded',5,3],['expanded',6,3],['expanded',7,3]]){
  test(`${mode} ${n}: final deck boundary in reveal and draw follows uploaded Rio Grande rules`,()=>{
    for(const last of [1,2]){
      let g=fixture('reveal',n,mode);g.exhaustions=passes-1;g.deck=field('red',last);g.discard=field('blue',5);
      for(let i=0;i<last;i++)g=act(g,'p0',{type:'drawOne'});
      assert.equal(g.exhaustions,passes);assert.equal(g.phase,'trade');assert.equal(g.finalTurn,true);
      assert.equal(g.deck.length,0);assert.equal(g.discard.length,5);assert.equal(viewGame(g,'p0').deckPasses,passes);
      g=act(g,'p0',{type:'endTrade'});
      while(g.phase==='plant')g=act(g,'p0',{type:'plantReceived',card:g.players[0].pending[0].id,field:0});
      assert.equal(g.phase,'finished');assert.equal(g.players[0].coins.length,last===2?1:0);
    }
    let g=fixture('draw',n,mode);g.exhaustions=passes-1;g.deck=[c('red')];g.players[1].fields[0]=field('garden',2);
    g=act(g,'p0',{type:'drawOne'});assert.equal(g.phase,'finished');assert.equal(g.exhaustions,passes);
    assert.equal(g.players[1].coins.length,2);assert.equal(g.players[0].hand.length,1);
  });
  test(`${mode} ${n}: off-turn harvesting works in every phase and still protects singletons`,()=>{
    for(const phase of ['hand','reveal','trade','plant','draw']){
      let g=fixture(phase,n,mode);g.players[1].fields[0]=field('blue',4);g.players[1].fields[1]=field('red',1);
      assert.throws(()=>act(g,'p1',{type:'harvest',field:1}),/protection/);
      g=act(g,'p1',{type:'harvest',field:0});assert.equal(g.players[1].coins.length,1);
      g=act(g,'p1',{type:'harvest',field:1});assert.equal(g.discard.length,4);
    }
  });
}
test('three-player expansion shuffles after first exhaustion but ends on the second',()=>{
  let g=fixture('reveal',3,'expanded');g.deck=[c('red')];g.discard=[c('blue')];
  g=act(g,'p0',{type:'drawOne'});assert.equal(g.exhaustions,1);assert.equal(g.finalTurn,false);
  assert.equal(g.deck.length,1);assert(g.log.some(x=>x.includes('Draw pile 2 of 2')));
  g=act(g,'p0',{type:'drawOne'});assert.equal(g.exhaustions,2);assert.equal(g.phase,'trade');assert.equal(g.finalTurn,true);
});
test('unsupported rulesets cannot silently select another edition',()=>{
  assert.throws(()=>newGame(members(3),{mode:'base',seats:3,ruleset:'unverified-edition'}),/Unsupported ruleset/);
});
test('end planting plus both reveals matches all three individual actions',()=>{
  let g=fresh();assert.throws(()=>act(g,'p0',{type:'beginTradeAndReveal'}));g=act(g,'p0',{type:'plantHand',field:0});
  const expected=act(act(act(g,'p0',{type:'beginTrade'},()=>.5),'p0',{type:'drawOne'},()=>.5),'p0',{type:'drawOne'},()=>.5);
  assert.deepEqual(act(g,'p0',{type:'beginTradeAndReveal'},()=>.5),expected);
  assert.equal(expected.reveal.length,2);assert.equal(expected.phase,'trade');assert.throws(()=>act(g,'p1',{type:'beginTradeAndReveal'}));
  assert.deepEqual(expected.logEntries.slice(-2).map(entry=>entry.sound),['dealMarket','dealMarket']);
});
test('one-click final draw matches sequential draws for every mode and player count',()=>{
  for(const [mode,n] of [['base',3],['base',4],['base',5],['expanded',3],['expanded',4],['expanded',5],['expanded',6],['expanded',7]]){
    let g=fresh(n,mode);g.phase='draw';const original=g.players.map(p=>p.hand.length);let expected=g;
    while(expected.phase==='draw')expected=act(expected,'p0',{type:'drawOne'},()=>.5);
    const actual=act(g,'p0',{type:'drawRemaining'},()=>.5);assert.deepEqual(actual,expected);assert.equal(actual.turn,2);
    assert.equal(actual.logEntries.filter(entry=>entry.sound==='dealTurn').length,mode==='base'?3:n);
    actual.players.forEach((p,i)=>assert.equal(p.hand.length-original[i],mode==='base'?(i===0?3:0):1));
    assert.throws(()=>act(g,'p1',{type:'drawRemaining'}));assert.throws(()=>act(actual,'p0',{type:'undo'}));
  }
});
test('combined draws stop at final exhaustion, resume partial draws, and pause when no cards exist',()=>{
  let g=fixture('draw');g.exhaustions=2;g.deck=[c('blue')];let done=act(g,'p0',{type:'drawRemaining'});assert.equal(done.phase,'finished');assert.equal(done.players[0].hand.length,1);
  g=fixture('draw');g.drawIndex=1;g=act(g,'p0',{type:'drawRemaining'});assert.equal(g.players[0].hand.length,2);assert.equal(g.turn,2);
  g=fixture('draw');g.deck=[c('blue')];g.discard=[];done=act(g,'p0',{type:'drawRemaining'});assert.equal(done.phase,'draw');assert.equal(done.drawIndex,1);assert(done.awaitingShuffle);assert.throws(()=>act(done,'p0',{type:'drawRemaining'}));
  g=fixture('hand');g.exhaustions=2;g.deck=[c('red')];done=act(g,'p0',{type:'beginTradeAndReveal'});assert.equal(done.phase,'trade');assert(done.finalTurn);assert.equal(done.reveal.length,1);
});
