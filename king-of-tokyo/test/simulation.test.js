import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,view,waitingOn} from '../src/engine.js';
import {CARD} from '../src/cards.js';

function seeded(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};}
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];

// A random legal answer for whatever the room is waiting on.
function move(s,rng){
  const id=waitingOn(s),me=s.players.find(p=>p.id===id),pr=s.prompt,v=view(s,id);
  if(pr){
    if(pr.kind==='tile')return rng()<.8?{type:'tile',id:pick(rng,pr.options)}:{type:'skipTile'};
    if(pr.kind==='yield')return {type:'yield',leave:rng()<.5};
    if(pr.kind==='react')return {type:'react',use:pick(rng,[...pr.options,null])};
    if(pr.kind==='hearts'){const k=Math.min(pr.hearts,pr.poison);const t=pr.healTargets[0];return t&&rng()<.5?{type:'hearts',heal:{[t]:1}}:{type:'hearts',poison:k};}
    if(pr.kind==='mimic'||pr.kind==='fluxling'){const o=pick(rng,pr.options);return {type:pr.kind,owner:o.owner,card:o.card};}
    if(pr.kind==='batteries')return {type:'batteries',amount:Math.floor(rng()*(pr.max+1))};
    if(pr.kind==='metamorph')return {type:'metamorph',ids:rng()<.3?[pr.options[0]]:[]};
    if(pr.kind==='opportunist')return {type:'opportunist',buy:rng()<.5};
    if(pr.kind==='unstableDna')return {type:'unstableDna',card:rng()<.5?pr.options[0]:null};
    if(pr.kind==='freezeTime')return {type:'freezeTime',take:rng()<.5};
    throw Error('Unknown prompt '+pr.kind);
  }
  if(s.phase==='roll')return s.rolls<2?{type:'roll'}:{type:'resolve'};
  if(s.phase==='buy'){const can=s.market.filter(c=>v.prices[c]<=me.energy);return can.length&&rng()<.7?{type:'buy',id:pick(rng,can)}:{type:'end'};}
  throw Error('Nothing to do in phase '+s.phase);
}
function check(s){
  const {catalog,...shown}=view(s,s.players[0].id);JSON.parse(JSON.stringify(shown));
  for(const [i,p] of s.players.entries()){
    const v=shown.players[i];
    assert.ok(p.hp>=0&&p.hp<=v.maxHp,`${p.name} health ${p.hp} within 0..${v.maxHp}`);
    assert.ok(p.energy>=0&&p.stars>=0&&p.poison>=0&&p.shrink>=0,'counters never negative');
    if(p.hp===0)assert.equal(p.location,null,'eliminated monsters leave Tokyo');
  }
  assert.ok(s.players.filter(p=>p.location==='city').length<=1&&s.players.filter(p=>p.location==='bay').length<=1,'one monster per Tokyo slot');
  if(s.prompt)assert.ok(s.players.find(p=>p.id===s.prompt.player).hp>0,'prompts go to living monsters');
}

test('30 seeded random games finish with every invariant intact',()=>{
  const seen=new Set();
  for(let g=0;g<30;g++){
    const rng=seeded(g+1),n=2+g%5;let s=createRoom('SIM','P0','p0',rng);for(let i=1;i<n;i++)join(s,'P'+i,'p'+i,rng);
    act(s,'p0',{type:'settings',wickedSide:['orange','green','mix'][g%3]});act(s,'p0',{type:'start'},rng);
    // Seed every game with a few random keep cards so rare effects come up often.
    for(const p of s.players)for(let k=0;k<3;k++){const c=pick(rng,s.deck);if(CARD[c].kind==='keep'&&c!=='mimic')p.cards.push(c);}
    let steps=0;
    while(s.phase!=='over'&&steps++<4000){
      const w=s.window,id=w?w.ids[0]:waitingOn(s),a=w?(rng()<.5?{type:'probe',index:Math.floor(rng()*s.dice.length)}:{type:'pass'}):move(s,rng);if(s.prompt)seen.add(s.prompt.kind);if(w)seen.add('window');
      s=structuredClone(s);act(s,id,a,rng);check(s);
    }
    assert.equal(s.phase,'over',`game ${g} ended within 4000 actions`);
  }
  for(const kind of ['tile','yield','react','hearts','opportunist','metamorph','freezeTime','window'])assert.ok(seen.has(kind),`simulation reached a ${kind} prompt`);
});
