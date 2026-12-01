import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, getPlayerView, getLegalActions, bonuses, score, paymentFor, assertInvariants } from '../src/engine.js';
import { COLORS, TOKEN_TYPES, DEVELOPMENT_CARDS, SOURCE_NOBLES } from '../src/content.js';

const start = (n = 2, seed = 1) => createGame({ players: ['a','b','c','d'].slice(0,n), mode: 'scenario', seed });
const player = (s, id = 'a') => s.players.find(p => p.id === id);
function giveTokens(s, id, counts) {
  const p = player(s,id);
  for (const [c,n] of Object.entries(counts)) { p.tokens[c] += n; s.bank[c] -= n; }
}
function giveCard(s, id, cardId) {
  for (const t of [1,2,3]) {
    const d = s.decks[t].indexOf(cardId), m = s.market[t].indexOf(cardId);
    if (d >= 0) s.decks[t].splice(d,1);
    if (m >= 0) s.market[t][m] = s.decks[t].shift() ?? null;
  }
  player(s,id).purchased.push(cardId);
}
function expose(s, id) {
  const c = s.cardDefinitions[id], t = c.tier;
  const current = s.market[t].indexOf(id);
  if (current >= 0) return;
  const index = s.decks[t].indexOf(id); assert.ok(index >= 0);
  s.decks[t].splice(index,1); const old = s.market[t][0]; if (old) s.decks[t].push(old); s.market[t][0] = id;
}
function ownsBonuses(s, id, requirements) {
  for (const [color,count] of Object.entries(requirements)) {
    for (const card of DEVELOPMENT_CARDS.filter(c => c.bonus === color && c.points === 0).slice(0,count)) giveCard(s,id,card.id);
  }
}
function rejectedUnchanged(s, id, action, code) {
  const old = structuredClone(s);
  assert.throws(() => applyAction(s,id,action), e => e.code === code);
  assert.deepEqual(s,old);
}

test('source deck contains 90 unique cards, 40/30/20 levels and 18 of each bonus', () => {
  assert.equal(DEVELOPMENT_CARDS.length,90);
  assert.equal(new Set(DEVELOPMENT_CARDS.map(c=>c.id)).size,90);
  for (const t of [1,2,3]) assert.equal(DEVELOPMENT_CARDS.filter(c=>c.tier===t).length,[0,40,30,20][t]);
  for (const c of COLORS) assert.deepEqual([1,2,3].map(t=>DEVELOPMENT_CARDS.filter(k=>k.bonus===c&&k.tier===t).length),[8,6,4]);
  const sample = DEVELOPMENT_CARDS.find(c=>c.id==='dev-blue-17');
  assert.equal(sample.points,4); assert.deepEqual(sample.cost,{black:3,white:6,red:0,blue:3,green:0});
});
test('standard setup uses the full ten-noble pack and rejects short packs', () => {
  assert.equal(SOURCE_NOBLES.length,10);
  const s=createGame({players:['a','b']}); assert.equal(s.nobles.length,3); assertInvariants(s);
  assert.throws(()=>createGame({players:['a','b'],nobles:SOURCE_NOBLES.slice(0,4)}),e=>e.code==='MISSING_NOBLES');
});
test('two and three player supply and seeded setup are exact', () => {
  for (const n of [2,3]) {
    const s=start(n,112); assert.deepEqual(s,start(n,112));
    assert.equal(s.nobles.length,n+1); assert.equal(s.bank.gold,5);
    for (const c of COLORS) assert.equal(s.bank[c],n===2?4:5);
    for (const t of [1,2,3]) assert.equal(s.market[t].length,4);
    assertInvariants(s);
  }
  assert.notDeepEqual(start(2,1).market,start(2,2).market);
});
test('four players supported when explicit scenario nobles contain five tiles', () => {
  const nobles=SOURCE_NOBLES.slice(0,5);
  const s=createGame({players:['a','b','c','d'],mode:'scenario',nobles});
  assert.equal(s.nobles.length,5); assert.equal(s.bank.black,7); assertInvariants(s);
});
test('reject setup variants, duplicate player IDs and duplicate noble conditions', () => {
  assert.throws(()=>createGame({players:['a','a'],mode:'scenario'}),e=>e.code==='INVALID_PLAYERS');
  assert.throws(()=>createGame({players:['a','b'],mode:'scenario',expansion:true}),e=>e.code==='UNSUPPORTED_OPTION');
  const n=structuredClone(SOURCE_NOBLES); n[1].requirement=n[0].requirement;
  assert.throws(()=>createGame({players:['a','b'],mode:'scenario',nobles:n}),e=>e.code==='INVALID_CONTENT');
});
test('take three distinct gems and turn order without mutating original', () => {
  const s=start(); const n=applyAction(s,'a',{type:'take',colors:['white','blue','green']});
  assert.equal(s.currentPlayer,'a'); assert.equal(s.bank.white,4);
  assert.equal(n.currentPlayer,'b'); assert.equal(player(n).tokens.white,1); assertInvariants(n);
});
test('double requires four before the action; gold and duplicate colors rejected', () => {
  let s=start(); s=applyAction(s,'a',{type:'takeDouble',color:'black'});
  assert.equal(s.bank.black,2); assert.equal(player(s).tokens.black,2);
  rejectedUnchanged(s,'b',{type:'takeDouble',color:'black'},'INVALID_TAKE');
  rejectedUnchanged(s,'b',{type:'take',colors:['gold','white','red']},'INVALID_TAKE');
  rejectedUnchanged(s,'b',{type:'take',colors:['white','white','red']},'INVALID_TAKE');
});
test('fewer distinct gems only when fewer than three colors remain', () => {
  const s=start(); rejectedUnchanged(s,'a',{type:'take',colors:['white']},'INVALID_TAKE');
  for(const c of ['black','red','green']) giveTokens(s,'b',{[c]:s.bank[c]});
  const n=applyAction(s,'a',{type:'take',colors:['white','blue']});
  assert.equal(player(n).tokens.white,1); assert.equal(player(n).tokens.blue,1);
});
test('reserve refills visible row, grants gold and hides identities from opponents', () => {
  const s=start(), id=s.market[1][0], replacement=s.decks[1][0];
  const n=applyAction(s,'a',{type:'reserve',cardId:id});
  assert.deepEqual(player(n).reserved,[id]); assert.equal(player(n).tokens.gold,1); assert.equal(n.market[1][0],replacement);
  const opponent=getPlayerView(n,'b'), owner=getPlayerView(n,'a');
  assert.deepEqual(opponent.players[0].reserved,[{tier:1}]); assert.deepEqual(owner.players[0].reserved,[id]);
  assert.equal(opponent.decks[1],35); assert.equal(opponent.unusedNobles,undefined); assertInvariants(n);
});
test('blind reserve takes deck top without moving market and works with no gold', () => {
  const s=start(), id=s.decks[3][0]; giveTokens(s,'b',{gold:5});
  const n=applyAction(s,'a',{type:'reserve',tier:3});
  assert.deepEqual(n.market,s.market); assert.deepEqual(player(n).reserved,[id]); assert.equal(player(n).tokens.gold,0); assertInvariants(n);
});
test('reserve cannot exceed three, discard, choose both sources or use empty deck', () => {
  let s=start();
  for(let i=0;i<3;i++) { s=applyAction(s,'a',{type:'reserve',tier:1}); s=applyAction(s,'b',{type:'take',colors:['black','white','red']}); }
  rejectedUnchanged(s,'a',{type:'reserve',tier:1},'RESERVE_LIMIT');
  rejectedUnchanged(start(),'a',{type:'reserve',tier:1,cardId:'dev-black-01'},'INVALID_RESERVE');
  const empty=start(); empty.decks[1]=[]; rejectedUnchanged(empty,'a',{type:'reserve',tier:1},'EMPTY_DECK');
});
test('purchase returns exact payment, adds bonus and refills row', () => {
  const s=start(); expose(s,'dev-black-01'); giveTokens(s,'a',{white:1,red:1,blue:1,green:1});
  const n=applyAction(s,'a',{type:'buy',cardId:'dev-black-01'});
  assert.deepEqual(player(n).purchased,['dev-black-01']); assert.equal(bonuses(n,'a').black,1);
  assert.equal(n.bank.white,4); assert.equal(player(n).tokens.white,0); assertInvariants(n);
});
test('gold may replace an owned matching gem; overpayment and unowned payments fail', () => {
  const s=start(); expose(s,'dev-black-05'); giveTokens(s,'a',{green:3,gold:3});
  const n=applyAction(s,'a',{type:'buy',cardId:'dev-black-05',payment:{gold:3}});
  assert.equal(player(n).tokens.green,3); assert.equal(player(n).tokens.gold,0); assertInvariants(n);
  rejectedUnchanged(s,'a',{type:'buy',cardId:'dev-black-05',payment:{green:3,gold:1}},'INVALID_PAYMENT');
  rejectedUnchanged(s,'a',{type:'buy',cardId:'dev-black-05',payment:{green:-1,gold:4}},'INVALID_TOKENS');
});
test('bonuses discount costs without consuming cards and can make a purchase free', () => {
  const s=start(); ownsBonuses(s,'a',{green:3}); expose(s,'dev-black-05');
  assert.deepEqual(paymentFor(s,'a','dev-black-05'),{black:0,white:0,red:0,blue:0,green:0,gold:0});
  const n=applyAction(s,'a',{type:'buy',cardId:'dev-black-05'});
  assert.equal(player(n).purchased.length,4); assert.equal(bonuses(n,'a').green,3); assertInvariants(n);
});
test('only owner may buy a reserved card and buying clears a reserve slot', () => {
  let s=start(); expose(s,'dev-black-05'); s=applyAction(s,'a',{type:'reserve',cardId:'dev-black-05'});
  rejectedUnchanged(s,'b',{type:'buy',cardId:'dev-black-05'},'UNAVAILABLE_CARD');
  s=applyAction(s,'b',{type:'take',colors:['black','white','red']}); giveTokens(s,'a',{green:3});
  s=applyAction(s,'a',{type:'buy',cardId:'dev-black-05'}); assert.equal(player(s).reserved.length,0); assertInvariants(s);
});
test('token cap pauses turn and requires exact owned excess, newly drawn tokens may return', () => {
  const s=start(3); giveTokens(s,'a',{black:2,white:2,red:2,blue:2,green:2});
  let n=applyAction(s,'a',{type:'reserve',tier:1}); assert.equal(n.phase,'returnTokens'); assert.equal(n.currentPlayer,'a');
  rejectedUnchanged(n,'a',{type:'takeDouble',color:'white'},'WRONG_PHASE');
  rejectedUnchanged(n,'a',{type:'returnTokens',tokens:{gold:0}},'INVALID_RETURN');
  rejectedUnchanged(n,'a',{type:'returnTokens',tokens:{gold:2}},'INVALID_RETURN');
  n=applyAction(n,'a',{type:'returnTokens',tokens:{gold:1}}); assert.equal(n.currentPlayer,'b'); assert.equal(n.bank.gold,5); assertInvariants(n);
});
test('a single noble is mandatory and requires bonuses, never token holdings', () => {
  const s=start(); s.nobles=['noble-black-white']; s.unusedNobles=Object.keys(s.nobleDefinitions).filter(id=>!s.nobles.includes(id));
  ownsBonuses(s,'a',{black:4,white:4});
  const n=applyAction(s,'a',{type:'reserve',tier:1});
  assert.deepEqual(player(n).nobles,['noble-black-white']); assert.equal(score(n,'a'),3); assertInvariants(n);
  const t=start(); giveTokens(t,'a',{black:4,white:4}); const u=applyAction(t,'a',{type:'reserve',tier:1}); assert.equal(player(u).nobles.length,0);
});
test('multiple eligible nobles require choosing exactly one and next player cannot choose', () => {
  const s=start(3); ownsBonuses(s,'a',{black:4,white:4,red:3});
  let n=applyAction(s,'a',{type:'reserve',tier:1}); assert.equal(n.phase,'chooseNoble');
  rejectedUnchanged(n,'b',{type:'chooseNoble',nobleId:'noble-black-white'},'WRONG_PLAYER');
  rejectedUnchanged(n,'a',{type:'chooseNoble',nobleId:'noble-white-blue-green'},'INELIGIBLE_NOBLE');
  n=applyAction(n,'a',{type:'chooseNoble',nobleId:'noble-black-white'}); assert.equal(player(n).nobles.length,1); assert.equal(n.currentPlayer,'b'); assertInvariants(n);
});
test('reaching fifteen completes the round and applies development-count tiebreak', () => {
  const s=start();
  for(const c of DEVELOPMENT_CARDS.filter(c=>c.points===5).slice(0,3)) giveCard(s,'a',c.id);
  let n=applyAction(s,'a',{type:'reserve',tier:1}); assert.equal(n.finalRound,true); assert.equal(n.phase,'turn'); assert.equal(n.currentPlayer,'b');
  for(const c of DEVELOPMENT_CARDS.filter(c=>c.points===4).slice(0,4)) giveCard(n,'b',c.id);
  n=applyAction(n,'b',{type:'reserve',tier:1}); assert.equal(n.phase,'finished'); assert.deepEqual(n.result.winners,['b']);
  rejectedUnchanged(n,'a',{type:'reserve',tier:1},'GAME_OVER'); assertInvariants(n);
});
test('fewest purchased cards breaks point ties, remaining ties share victory', () => {
  let s=start();
  for(const c of DEVELOPMENT_CARDS.filter(c=>c.points===5).slice(0,3)) giveCard(s,'a',c.id);
  const five=DEVELOPMENT_CARDS.filter(c=>c.points===5).slice(3,5); for(const c of five)giveCard(s,'b',c.id);
  const four=DEVELOPMENT_CARDS.find(c=>c.points===4);giveCard(s,'b',four.id);
  const one=DEVELOPMENT_CARDS.find(c=>c.points===1);giveCard(s,'b',one.id);
  s=applyAction(s,'a',{type:'reserve',tier:1});s=applyAction(s,'b',{type:'reserve',tier:1});assert.deepEqual(s.result.winners,['a']);
  const t=start(); for(const c of DEVELOPMENT_CARDS.filter(c=>c.points===5).slice(0,3))giveCard(t,'a',c.id);
  for(const c of DEVELOPMENT_CARDS.filter(c=>c.points===4).slice(0,3))giveCard(t,'b',c.id);
  // Three points from a noble leave both players at fifteen with three purchases each.
  const noble=t.nobles.shift();player(t,'b').nobles.push(noble);
  let u=applyAction(t,'a',{type:'reserve',tier:1});u=applyAction(u,'b',{type:'reserve',tier:1});assert.deepEqual(u.result.winners,['a','b']);
});
test('malformed and unauthorized commands reject atomically',()=>{
  const s=start();rejectedUnchanged(s,'b',{type:'reserve',tier:1},'WRONG_PLAYER');
  rejectedUnchanged(s,'a',{type:'buy',cardId:s.market[3][0]},'CANNOT_AFFORD');
  rejectedUnchanged(s,'a',{type:'takeDouble',color:'black',tokens:99},'INVALID_ACTION');
  rejectedUnchanged(s,'a',{type:'pass'},'CANNOT_PASS');
});
test('an entire seeded game reaches final scoring through legal commands with conserved inventory',()=>{
  let s=start(2,1234);
  for(let step=0;step<1800 && s.phase!=='finished';step++) {
    const id=s.currentPlayer,p=player(s,id),legal=getLegalActions(s,id);assert.ok(legal.length);
    let action;
    if(s.phase!=='turn')action=legal[0];
    else {
      const buys=legal.filter(a=>a.type==='buy').sort((a,b)=>s.cardDefinitions[b.cardId].points-s.cardDefinitions[a.cardId].points || s.cardDefinitions[a.cardId].tier-s.cardDefinitions[b.cardId].tier);
      if(buys.length)action=buys[0];
      else {
        const b=bonuses(s,id);
        const targets=[...Object.values(s.market).flat().filter(Boolean),...p.reserved].map(cardId=>s.cardDefinitions[cardId]);
        targets.sort((a,c)=>COLORS.reduce((n,k)=>n+Math.max(0,a.cost[k]-b[k]-p.tokens[k]),0)-COLORS.reduce((n,k)=>n+Math.max(0,c.cost[k]-b[k]-p.tokens[k]),0));
        const target=targets[0];
        const rate=a=>a.type==='take'?a.colors.reduce((n,c)=>n+(target.cost[c]>b[c]+p.tokens[c]?3:0.1),0):a.type==='takeDouble'?(target.cost[a.color]>b[a.color]+p.tokens[a.color]?4:0):a.type==='reserve'?(s.bank.gold>0?0.4:0):-1;
        action=legal.toSorted((a,c)=>rate(c)-rate(a))[0];
      }
    }
    s=applyAction(s,id,action);assertInvariants(s);
  }
  assert.equal(s.phase,'finished');assert.ok(s.result.winners.length);assert.ok(Math.max(...s.result.standings.map(p=>p.points))>=15);
});

test('depleted-color legal action enumeration includes every permitted smaller take',()=>{
  const s=start();for(const c of ['black','red','green'])giveTokens(s,'b',{[c]:s.bank[c]});
  const actions=getLegalActions(s,'a').filter(a=>a.type==='take');
  assert.ok(actions.some(a=>a.colors.length===1&&a.colors[0]==='white'));
  assert.ok(actions.some(a=>a.colors.length===1&&a.colors[0]==='blue'));
  assert.ok(actions.some(a=>a.colors.length===2));
  for(const a of actions)assert.doesNotThrow(()=>applyAction(s,'a',a));
});
test('depleted visible row remains empty after the last card instead of drawing another tier',()=>{
  const s=start();const tier=1;
  // Move all remaining level-one draw cards into a player's tableau to exhaust the physical deck.
  for(const id of [...s.decks[tier]])giveCard(s,'b',id);
  const id=s.market[tier][0],before=s.market[2].slice();
  const n=applyAction(s,'a',{type:'reserve',cardId:id});
  assert.equal(n.market[tier][0],null);assert.deepEqual(n.market[2],before);assertInvariants(n);
});
test('noble awarded after token return can trigger the final round',()=>{
  const s=start();s.nobles=['noble-black-white'];s.unusedNobles=Object.keys(s.nobleDefinitions).filter(id=>!s.nobles.includes(id));
  ownsBonuses(s,'a',{black:4,white:4});
  for(const c of DEVELOPMENT_CARDS.filter(c=>c.points===4).slice(0,3))giveCard(s,'a',c.id);
  giveTokens(s,'a',{black:2,white:2,red:2,blue:2,green:2});
  let n=applyAction(s,'a',{type:'reserve',tier:1});assert.equal(n.phase,'returnTokens');assert.equal(n.finalRound,false);
  n=applyAction(n,'a',{type:'returnTokens',tokens:{gold:1}});assert.equal(score(n,'a'),15);assert.equal(n.finalRound,true);assert.equal(n.currentPlayer,'b');assertInvariants(n);
});


test('an exhausted market slot cannot be reserved as a card', () => {
  const s = start();
  player(s, 'b').purchased.push(...s.market[1], ...s.decks[1]);
  s.market[1] = [null, null, null, null];
  s.decks[1] = [];
  assertInvariants(s);
  rejectedUnchanged(s, 'a', { type: 'reserve', cardId: null }, 'UNKNOWN_CARD');
  assertInvariants(s);
});

test('a player who can do nothing passes, and a full round of passes ends the game', () => {
  const s = createGame({ players: ['a', 'b'], seed: 7 });
  for (const c of COLORS) s.bank[c] = 0;
  s.bank.gold = 0;
  for (const p of s.players) p.reserved = [...s.market[1].splice(0, 2), s.market[2].shift()];
  assert.deepEqual(getLegalActions(s, 'a'), [{ type: 'pass' }]);
  const after = applyAction(applyAction(s, 'a', { type: 'pass' }), 'b', { type: 'pass' });
  assert.equal(after.phase, 'finished');
});
