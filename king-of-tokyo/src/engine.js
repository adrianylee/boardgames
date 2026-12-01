import { CARDS, CARD, DECK, TILES, TILE, TILE_PAIRS, MONSTERS, FX, TFX } from './cards.js';

// One authoritative room owns the turn, dice and market. Only view() crosses the server boundary.
// A turn is a serializable step queue (s.queue). run() drains it until a step needs a player's answer, which it
// parks in s.prompt; the answering action clears the prompt and run() resumes. Steps emitted while one step runs
// go to the front of the queue, in emit order.
export { MONSTERS };
export const FACES = ['1','2','3','energy','claw','heart'];
export const SIDES = ['orange','green','mix'];
const fail = m => { throw Error(m); };
const alive = s => s.players.filter(p=>p.hp>0);
const current = s => s.players[s.turn];
const byId = (s,id) => s.players.find(p=>p.id===id);
const shuffle = (a,rng) => { for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
const int = (v,lo,hi) => Number.isInteger(v)&&v>=lo&&v<=hi;
function event(s,text) { s.events.push({id:++s.seq,text});s.events=s.events.slice(-80); }

let RNG = Math.random, BUF = null, NOW = 0;
// A resolve waits this long while a rival could still Psychic Probe the active monster's dice.
export const PROBE_WINDOW_MS = 3500;
const face = () => FACES[Math.floor(RNG()*6)];
const emit = step => BUF.push(step);
function exec(s,fn) { const outer=BUF;BUF=[];try{fn();s.queue.unshift(...BUF);}finally{BUF=outer;} }

// ---- Powers: own keep cards, own tiles, and the Mimic / Fluxling copy while its target is still in play.
function powers(s,p) {
  const out=[...p.cards.map(id=>({kind:'card',id,via:'own',key:'own:'+id})),...p.tiles.map(id=>({kind:'tile',id,via:'own',key:'tile:'+id}))];
  const copy=(via,ref)=>{const o=ref&&byId(s,ref.owner);if(o&&o.hp>0&&o.cards.includes(ref.card))out.push({kind:'card',id:ref.card,via,key:via+':'+ref.card});};
  if(p.cards.includes('mimic'))copy('mimic',p.mimic);
  if(p.tiles.includes('fluxling'))copy('flux',p.flux);
  return out;
}
const fx = src => src.kind==='card'?FX[src.id]:TFX[src.id];
const sum = (s,p,k) => powers(s,p).reduce((n,src)=>n+(fx(src)[k]??0),0);
const sources = (s,p,id) => powers(s,p).filter(x=>x.kind==='card'&&x.id===id);
const has = (s,p,id) => sources(s,p,id).length;
const hasTile = (p,id) => p.tiles.includes(id);
function fire(s,p,hook,...args) { const g=api(s);for(const src of powers(s,p))fx(src)[hook]?.(g,p,src,...args); }
const maxHp = (s,p) => 10+sum(s,p,'maxHp');
const price = (s,p,id) => Math.max(0,CARD[id].cost+sum(s,p,'cost'));
const rollsMax = (s,p) => 3+sum(s,p,'rerolls')+(s.ts?.bonusRolls??0);
const diceCount = (s,p) => Math.max(1,6+sum(s,p,'dice')-p.shrink-(s.stomp&&s.stomp!==p.id?1:0)-(s.ts?.minus??0));
const clampHp = (s,p) => { if(p.hp>0)p.hp=Math.min(p.hp,maxHp(s,p)); };

function gainStars(s,p,n) { if(n<=0||p.hp<=0)return;p.stars+=n;if(p===current(s)&&s.ts)s.ts.starsGained+=n; }
function gainEnergy(s,p,n) { if(n<=0||p.hp<=0)return;p.energy+=n+sum(s,p,'energy'); }
function heal(s,p,n) { const max=maxHp(s,p);if(n<=0||p.hp<=0||p.hp>=max)return 0;const before=p.hp;p.hp=Math.min(max,p.hp+n+sum(s,p,'heal'));return p.hp-before; }
function hitBonus(s,from,to,ctx) { const g=api(s);return powers(s,from).reduce((n,src)=>n+(fx(src).hitBonus?.(g,from,to,ctx)??0),0); }

// The API card hooks see.
function api(s) {
  return {
    s,
    stars:(p,n)=>gainStars(s,p,n),
    loseStars:(p,n)=>{p.stars=Math.max(0,p.stars-n);},
    energy:(p,n)=>gainEnergy(s,p,n),
    loseEnergy:(p,n)=>{p.energy=Math.max(0,p.energy-n);},
    heal:(p,n)=>heal(s,p,n),
    healFull:p=>{if(p.hp>0)p.hp=maxHp(s,p);},
    others:p=>alive(s).filter(q=>q!==p),
    damage:(from,to,n,o={})=>{if(from&&from!==to&&!o.reflected)n+=hitBonus(s,from,to,{smash:false,claws:0});emit({t:'hit',from:from?.id??null,to:to.id,n,smash:false,reflected:Boolean(o.reflected)});},
    ask:prompt=>emit({t:'ask',prompt}),
    askCopy:(p,via)=>emit({t:'ask',prompt:{kind:via==='mimic'?'mimic':'fluxling',player:p.id}}),
    extraTurn:(p,minus=0)=>{s.extra.push({id:p.id,minus});event(s,`${p.name} will take another turn.`);},
    discardSource:(p,src)=>discardSource(s,p,src),
    takeTokyo:p=>takeTokyo(s,p),
    defend:p=>defend(s,p),
    stomp:p=>{s.stomp=p.id;event(s,`${p.name}'s Thunder Stomp: everyone else rolls one less die.`);}
  };
}

// ---- Cards leaving and moving between players.
function removeCard(s,p,id) {
  const i=p.cards.indexOf(id);if(i<0)return false;p.cards.splice(i,1);
  if(!p.cards.includes(id))delete p.tokens['own:'+id];
  if(id==='mimic'&&!p.cards.includes('mimic')){if(p.mimic)delete p.tokens['mimic:'+p.mimic.card];p.mimic=null;}
  clampHp(s,p);return true;
}
function discardCard(s,p,id) { if(removeCard(s,p,id)){s.discard.push(id);event(s,`${p.name} discards ${CARD[id].name}.`);} }
// A copy that would discard itself (Plot Twist, empty Smoke Cloud...) only ends the copy; Mimic or Fluxling stays.
function discardSource(s,p,src) {
  if(src.via==='mimic'||src.via==='flux'){delete p.tokens[src.key];p[src.via]=null;clampHp(s,p);event(s,`${p.name}'s copy of ${CARD[src.id].name} ends.`);return;}
  if(src.kind==='card')return discardCard(s,p,src.id);
  p.tiles=p.tiles.filter(x=>x!==src.id);delete p.tokens[src.key];if(src.id==='fluxling')p.flux=null;clampHp(s,p);event(s,`${p.name} discards the ${TILE[src.id].name} tile.`);
}
// Moved cards keep their tokens and do not re-fire their gain effect.
function transferCard(s,from,to,id) {
  const tokens=from.tokens['own:'+id],ref=id==='mimic'?from.mimic:null;removeCard(s,from,id);to.cards.push(id);
  if(tokens!==undefined)to.tokens['own:'+id]=tokens;if(ref)to.mimic=ref;
}
function setCopy(s,p,via,owner,card) {
  const o=byId(s,owner);if(!o||o.hp<=0||!o.cards.includes(card)||card==='mimic')fail('Choose a Keep card a living monster has in play.');
  if(p[via])delete p.tokens[via+':'+p[via].card];p[via]={owner,card};clampHp(s,p);
  event(s,`${p.name}'s ${via==='mimic'?'Mimic':'Fluxling'} copies ${o.name}'s ${CARD[card].name}.`);
  FX[card].gain?.(api(s),p,{kind:'card',id:card,via,key:via+':'+card});
}
const copyOptions = s => alive(s).flatMap(o=>[...new Set(o.cards)].filter(c=>c!=='mimic').map(card=>({owner:o.id,card})));

// ---- Tokyo.
function normalizeTokyo(s) { if(alive(s).length<=4){const bay=s.players.find(p=>p.location==='bay');if(bay)bay.location=null;} }
function defend(s,p) { for(const q of alive(s))if(q!==p)q.stars=Math.max(0,q.stars-1);event(s,`${p.name} defends Tokyo: every other monster loses 1 star.`); }
function enterTokyo(s,p,slot) { p.location=slot;gainStars(s,p,1);event(s,`${p.name} enters Tokyo ${slot==='city'?'City':'Bay'}.`);if(hasTile(p,'defender-of-tokyo'))defend(s,p); }
function takeTokyo(s,p) { if(p.location||p.hp<=0)return;const held=s.players.find(q=>q.location==='city');if(held){held.location=null;event(s,`${held.name} is pushed out of Tokyo City.`);}enterTokyo(s,p,'city'); }

// ---- Elimination.
function gameOver(s,ids,text) { s.phase='over';s.winners=ids;s.prompt=null;s.queue=[];event(s,text); }
function bury(s,p) {
  p.hp=0;p.location=null;s.discard.push(...p.cards);p.cards=[];p.tiles=[];p.energy=0;p.mimic=p.flux=null;p.tokens={};p.poison=p.shrink=0;
  event(s,`${p.name} is eliminated.`);
  for(const q of alive(s))if(q.bond===p.id){event(s,`${q.name} falls with ${p.name}.`);bury(s,q);}
  normalizeTokyo(s);
}
function eliminate(s,p,killer) {
  for(const q of alive(s))if(q!==p){const n=has(s,q,'eater-of-the-dead');if(n)gainStars(s,q,3*n);}
  if(hasTile(p,'final-roar')&&p.stars>=16){p.location=null;return gameOver(s,[p.id],`${p.name} lets out a Final Roar and wins!`);}
  if(has(s,p,'it-has-a-child')){s.discard.push(...p.cards);p.cards=[];p.tiles=[];p.mimic=p.flux=null;p.tokens={};p.poison=p.shrink=0;p.stars=0;p.location=null;p.hp=10;normalizeTokyo(s);event(s,`${p.name} has a child and starts again at 10 health.`);return;}
  if(has(s,p,'monster-sidekick')&&!p.sidekickUsed&&killer&&killer!==p&&killer.hp>0){p.sidekickUsed=true;p.bond=killer.id;p.stars=0;p.location=null;p.hp=10;normalizeTokyo(s);event(s,`${p.name} becomes ${killer.name}'s sidekick.`);return;}
  bury(s,p);
}

// ---- Steps.
const STEPS = {
  ask(s,st) {
    const pr={...st.prompt},p=byId(s,pr.player);if(!p||p.hp<=0)return;
    if(pr.kind==='mimic'||pr.kind==='fluxling'){pr.options=copyOptions(s);if(!pr.options.length)return;}
    if(pr.kind==='batteries')pr.max=p.energy;
    s.prompt=pr;
  },
  resolve(s) {
    s.phase='resolve';const p=current(s),d=s.dice,count=f=>d.filter(x=>x===f).length;
    fire(s,p,'roll',d);
    for(const f of ['1','2','3']){const n=count(f);if(n<3)continue;const value=Number(f);gainStars(s,p,value+n-3);event(s,`${p.name} scores ${value+n-3} points with ${n} ${f}s.`);fire(s,p,'score',f,n);
      if(f==='1')s.ts.ones=true;if(s.wickedness&&f==='1')p.wicked+=Math.floor(n/3)*2;if(s.wickedness&&f==='2')p.wicked+=Math.floor(n/3);}
    emit({t:'tiles'});
    const energy=count('energy');if(energy){gainEnergy(s,p,energy*(hasTile(p,'skybeam')?2:1));event(s,`${p.name} gains energy.`);}
    const hearts=count('heart')*(hasTile(p,'skybeam')?2:1);if(hearts)emit({t:'hearts',n:hearts});
    emit({t:'claws'});emit({t:'enter'});
  },
  tiles(s) {
    if(!s.wickedness)return;const p=current(s);
    const level=[3,6,10].find(n=>p.wicked>=n&&!p.claimed.includes(n)&&s.available.some(id=>TILE[id].level===n));
    if(level)s.prompt={kind:'tile',player:p.id,level,options:s.available.filter(id=>TILE[id].level===level)};
  },
  hearts(s,st) {
    const p=current(s),inTokyo=Boolean(p.location),counters=inTokyo?0:p.poison+p.shrink;
    const targets=has(s,p,'healing-ray')?alive(s).filter(q=>q!==p&&q.hp<maxHp(s,q)).map(q=>q.id):[];
    if(!counters&&!targets.length){if(inTokyo)event(s,'Hearts cannot heal in Tokyo.');else{heal(s,p,st.n);event(s,`${p.name} recovers health.`);}return;}
    s.prompt={kind:'hearts',player:p.id,hearts:st.n,poison:inTokyo?0:p.poison,shrink:inTokyo?0:p.shrink,healTargets:targets,selfHeal:!inTokyo};
  },
  claws(s) {
    const p=current(s),rolled=s.dice.filter(f=>f==='claw').length;
    let claws=rolled;for(const src of powers(s,p))if(fx(src).claws)claws=fx(src).claws(claws);
    const base=claws+sum(s,p,'smash')+s.ts.quills;if(base<=0)return;
    s.ts.attacked=true;fire(s,p,'attack');
    const targets=has(s,p,'nova-breath')?alive(s).filter(q=>q!==p):alive(s).filter(q=>q!==p&&Boolean(q.location)!==Boolean(p.location));
    const ctx={smash:true,claws:rolled},after=[];
    for(const q of targets){
      const n=base+hitBonus(s,p,q,ctx);
      if(q.location&&has(s,q,'jets'))emit({t:'yield',id:q.id,pre:n});
      else{emit({t:'hit',from:p.id,to:q.id,n,smash:true,reflected:false});if(q.location)after.push(q.id);}
    }
    for(const id of after)emit({t:'yield',id});
  },
  hit(s,st) {
    const to=byId(s,st.to),from=st.from?byId(s,st.from):null;let n=st.n;
    if(!to||to.hp<=0||n<=0)return;
    if(s.ts.wings[to.id])return event(s,`${to.name}'s Wings negate the damage.`);
    if(!st.reacted){
      const options=[];if(has(s,to,'wings')&&to.energy>=2)options.push('wings');if(has(s,to,'super-jump')&&to.energy>=1&&!s.ts.jumped[to.id])options.push('super-jump');
      if(options.length){s.queue.unshift({...st,reacted:true});s.prompt={kind:'react',player:to.id,damage:n,from:st.from,options};return;}
    }
    if(n===1&&has(s,to,'armor-plating'))return event(s,`${to.name}'s Armor Plating ignores 1 damage.`);
    if(has(s,to,'camouflage')){const rolls=Array.from({length:n},face),saved=rolls.filter(f=>f==='heart').length;n-=saved;event(s,`${to.name}'s Camouflage rolls ${rolls.join(' ')} and avoids ${saved}.`);if(n<=0)return;}
    to.hp=Math.max(0,to.hp-n);event(s,`${to.name} loses ${n} health.`);
    if(from&&from!==to){
      if(from===current(s))s.ts.dealt+=n;
      if(st.smash)s.ts.smashed[to.id]=true;
      if(!st.reflected)fire(s,from,'dealt',to,{smash:st.smash});
    }
    fire(s,to,'hurt',n,from,st.reflected);
    if(to.hp<=0)eliminate(s,to,from);
  },
  yield(s,st) {
    const q=byId(s,st.id),p=current(s);
    if(!q||q.hp<=0||!q.location||p.hp<=0)return;
    if(st.pre===undefined&&!s.ts.smashed[q.id])return;
    if(has(s,p,'intimidating-roar'))return doYield(s,q,true);
    s.prompt={kind:'yield',player:q.id,damage:st.pre??null,jets:st.pre!==undefined};
  },
  enter(s) {
    normalizeTokyo(s);const p=current(s);
    if(p.hp>0&&!p.location&&(s.ts.attacked||s.dice.includes('claw'))){const city=s.players.some(q=>q.location==='city'),bay=s.players.some(q=>q.location==='bay');
      const slot=!city?'city':alive(s).length>=5&&!bay?'bay':null;if(slot)enterTokyo(s,p,slot);}
    s.phase='buy';
  },
  opportunist(s,st) {
    if(!s.market.includes(st.card))return;
    const n=s.players.length,order=Array.from({length:n-1},(_,k)=>s.players[(s.turn+1+k)%n]);
    const q=order.find(q=>q.hp>0&&has(s,q,'opportunist')&&!st.asked.includes(q.id)&&q.energy>=price(s,q,st.card));
    if(!q)return;s.queue.unshift({...st,asked:[...st.asked,q.id]});s.prompt={kind:'opportunist',player:q.id,card:st.card,price:price(s,q,st.card)};
  },
  metamorph(s) { const p=current(s);if(has(s,p,'metamorph')&&p.cards.length)s.prompt={kind:'metamorph',player:p.id,options:[...p.cards]}; },
  endEffects(s) { fire(s,current(s),'end'); },
  poison(s) { const p=current(s);if(p.poison>0){event(s,`${p.name} suffers ${p.poison} poison.`);emit({t:'hit',from:null,to:p.id,n:p.poison,smash:false,reflected:false});} },
  freeze(s) { const p=current(s);if(s.ts.ones&&has(s,p,'freeze-time'))s.prompt={kind:'freezeTime',player:p.id,dice:diceCount(s,p)-1}; },
  next(s) { nextTurn(s); }
};
function doYield(s,q,forced) {
  const p=current(s);q.location=null;event(s,`${q.name} ${forced?'is forced out of':'yields'} Tokyo.`);
  if(has(s,q,'burrowing')&&p.hp>0)api(s).damage(q,p,1);
  if(q.cards.includes('unstable-dna')&&p.cards.length)emit({t:'ask',prompt:{kind:'unstableDna',player:q.id,from:p.id,options:[...p.cards]}});
}
function run(s) {
  for(;;){
    checkCurrent(s);
    if(s.prompt||!s.queue.length||s.phase==='over')return;
    const st=s.queue.shift();exec(s,()=>STEPS[st.t](s,st));
  }
}
// A monster eliminated during its own turn ends that turn at once.
function checkCurrent(s) {
  if(!['roll','resolve','buy','end'].includes(s.phase)||current(s).hp>0||s.ts.ended)return;
  s.ts.ended=true;s.prompt=null;s.queue=[{t:'next'}];
}

// ---- Turn order.
const player = (name,id,monster) => ({id,name,monster,hp:10,stars:0,energy:0,wicked:0,cards:[],tiles:[],claimed:[],location:null,poison:0,shrink:0,tokens:{},mimic:null,flux:null,bond:null,sidekickUsed:false});
function freeMonster(s,rng) { const taken=new Set(s.players.map(p=>p.monster)),free=MONSTERS.filter(m=>!taken.has(m.id));return free[Math.floor(rng()*free.length)].id; }
export function createRoom(code,name,id,rng=Math.random) { const s={code,host:id,phase:'lobby',players:[],turn:0,seq:0,events:[],wickedness:true,wickedSide:'orange',queue:[],prompt:null};s.players.push(player(name,id,freeMonster(s,rng)));return s; }
export function join(s,name,id,rng=Math.random) { if(s.phase!=='lobby')fail('This game has started.');if(s.players.length>=6)fail('This room has six monsters.');s.players.push(player(name,id,freeMonster(s,rng)));event(s,`${name} joined the city.`); }
function draw(s) { if(!s.deck.length&&s.discard.length)s.deck=shuffle(s.discard.splice(0),RNG);return s.deck.pop()??null; }
function refill(s,reveal) { while(s.market.length<3){const c=draw(s);if(!c)break;s.market.push(c);if(reveal)emit({t:'opportunist',card:c,asked:[]});} }
function begin(s,minus) {
  const p=current(s);if(s.stomp===p.id)s.stomp=null;
  s.ts={minus,bonusRolls:0,dealt:0,starsGained:0,quills:0,ones:false,attacked:false,herd:false,jumped:{},wings:{},probed:[],tampered:{},smashed:{},ended:false};s.window=null;
  s.phase='roll';s.rolls=0;s.prompt=null;const n=diceCount(s,p);s.dice=Array(n).fill(null);s.locked=Array(n).fill(false);
  event(s,`${p.name}'s turn.`);
  if(p.location){gainStars(s,p,2);event(s,`${p.name} begins the turn in Tokyo.`);}
  fire(s,p,'start');
}
function start(s,rng) {
  if(s.players.length<2)fail('At least two monsters are required.');
  s.players=s.players.map(p=>({...player(p.name,p.id,p.monster),...(p.bot?{bot:p.bot}:{})}));s.deck=shuffle([...DECK],rng);s.discard=[];s.market=[];refill(s,false);
  s.available=TILE_PAIRS.map(pair=>s.wickedSide==='mix'?(rng()<.5?pair.orange:pair.green):pair[s.wickedSide]);
  s.round=1;s.extra=[];s.stomp=null;s.queue=[];s.prompt=null;delete s.winners;
  let candidates=s.players.map((_,i)=>i),rounds=0;
  while(candidates.length>1&&rounds++<50){const rolls=candidates.map(i=>({i,n:Array.from({length:6},()=>FACES[Math.floor(rng()*6)]).filter(f=>f==='claw').length}));const max=Math.max(...rolls.map(x=>x.n));event(s,`Opening claw roll: ${rolls.map(x=>`${s.players[x.i].name} ${x.n}`).join(', ')}.`);candidates=rolls.filter(x=>x.n===max).map(x=>x.i);}
  s.seat=s.turn=candidates[0];begin(s,0);
}
function winnersNow(s) {
  const living=alive(s),partner=p=>living.find(q=>q.bond===p.id||p.bond===q.id);
  let ids=living.filter(p=>p.stars>=20).map(p=>p.id);
  if(!ids.length&&living.length===2&&partner(living[0])===living[1])ids=living.map(p=>p.id);
  if(!ids.length&&living.length===1)ids=[living[0].id];
  if(!ids.length&&living.length)return null;
  for(const id of [...ids]){const q=partner(byId(s,id));if(q&&!ids.includes(q.id))ids.push(q.id);}
  return ids;
}
function nextTurn(s) {
  normalizeTokyo(s);const ids=winnersNow(s);
  if(ids)return gameOver(s,ids,ids.length?`${s.players.filter(p=>ids.includes(p.id)).map(p=>p.name).join(' & ')} rules the city!`:'All monsters fell. Nobody wins.');
  while(s.extra.length){const ex=s.extra.shift(),i=s.players.findIndex(p=>p.id===ex.id);if(i>=0&&s.players[i].hp>0){s.turn=i;return begin(s,ex.minus);}}
  do{s.seat=(s.seat+1)%s.players.length;if(s.seat===0)s.round++;}while(s.players[s.seat].hp<=0);
  s.turn=s.seat;begin(s,0);
}

// ---- Buying.
function buy(s,p,id,from) {
  const c=CARD[id];if(!c)fail('Unknown card.');
  let owner=null;
  if(from===undefined||from==='market'){if(!s.market.includes(id))fail('That power is no longer in the market.');}
  else if(from==='deck'){if(!has(s,p,'made-in-a-lab')||s.deck.at(-1)!==id)fail('That card is not on top of the deck.');}
  else{owner=byId(s,from);if(!has(s,p,'parasitic-tentacles')||!owner||owner===p||owner.hp<=0||!owner.cards.includes(id))fail('You cannot buy that card from that monster.');}
  const cost=price(s,p,id);if(p.energy<cost)fail('Not enough energy.');
  p.energy-=cost;fire(s,p,'buy',id);
  if(owner){transferCard(s,owner,p,id);gainEnergy(s,owner,cost);event(s,`${p.name} buys ${c.name} from ${owner.name}.`);return;}
  if(from==='deck')s.deck.pop();else{s.market.splice(s.market.indexOf(id),1);refill(s,true);}
  event(s,`${p.name} buys ${c.name}.`);
  if(c.kind==='keep')p.cards.push(id);else s.discard.push(id);
  FX[id].gain?.(api(s),p,{kind:'card',id,via:'own',key:'own:'+id});
}

// ---- Prompt answers. Each validates before it changes anything.
const ANSWERS = {
  tile(s,p,a,pr) {
    if(a.type==='skipTile'){p.claimed.push(pr.level);event(s,`${p.name} declines the level ${pr.level} tile.`);emit({t:'tiles'});return;}
    if(!pr.options.includes(a.id))fail('Choose an available tile at this level.');
    const tile=TILE[a.id];p.tiles.push(a.id);p.claimed.push(tile.level);s.available=s.available.filter(x=>x!==a.id);event(s,`${p.name} claims ${tile.name}.`);
    TFX[a.id].gain?.(api(s),p,{kind:'tile',id:a.id,via:'own',key:'tile:'+a.id});emit({t:'tiles'});
  },
  yield(s,p,a,pr) {
    if(typeof a.leave!=='boolean')fail('Choose stay or yield.');
    if(a.leave)doYield(s,p,false);else{event(s,`${p.name} stays in Tokyo.`);if(pr.jets)emit({t:'hit',from:current(s).id,to:p.id,n:pr.damage,smash:true,reflected:false});}
  },
  react(s,p,a,pr) {
    if(a.use!==null&&!pr.options.includes(a.use))fail('Choose Wings, Super Jump or nothing.');
    if(a.use==='wings'){p.energy-=2;s.ts.wings[p.id]=true;event(s,`${p.name} spreads Wings for the rest of the turn.`);}
    if(a.use==='super-jump'){p.energy-=1;s.ts.jumped[p.id]=true;s.queue[0].n-=1;event(s,`${p.name} Super Jumps away from 1 damage.`);}
  },
  hearts(s,p,a,pr) {
    const poison=a.poison??0,shrink=a.shrink??0,give=a.heal??{};
    if(!int(poison,0,pr.poison)||!int(shrink,0,pr.shrink)||!give||typeof give!=='object')fail('Choose how to spend your hearts.');
    const gifts=Object.entries(give);if(gifts.some(([id,n])=>!pr.healTargets.includes(id)||!int(n,0,pr.hearts)))fail('Healing Ray can only heal damaged monsters.');
    const left=pr.hearts-poison-shrink-gifts.reduce((t,[,n])=>t+n,0);if(left<0)fail('You do not have that many hearts.');
    p.poison-=poison;p.shrink-=shrink;if(poison||shrink)event(s,`${p.name} sheds ${poison+shrink} counter${poison+shrink===1?'':'s'}.`);
    for(const [id,n] of gifts){const q=byId(s,id),healed=Math.min(n,maxHp(s,q)-q.hp);if(healed<=0)continue;heal(s,q,healed);const pay=Math.min(q.energy,2*healed);q.energy-=pay;gainEnergy(s,p,pay);event(s,`${p.name}'s Healing Ray heals ${q.name} for ${pay} energy.`);}
    if(left&&pr.selfHeal){heal(s,p,left);event(s,`${p.name} recovers health.`);}
  },
  mimic(s,p,a) { setCopy(s,p,'mimic',a.owner,a.card); },
  fluxling(s,p,a) { setCopy(s,p,'flux',a.owner,a.card); },
  batteries(s,p,a,pr) {
    if(!int(a.amount,0,Math.min(pr.max,p.energy)))fail('Choose how much energy to store.');
    p.energy-=a.amount;p.tokens[pr.key]=a.amount*2;event(s,`${p.name} charges Monster Batteries with ${a.amount*2} energy.`);
    if(!a.amount){const src=powers(s,p).find(x=>x.key===pr.key);if(src)discardSource(s,p,src);}
  },
  metamorph(s,p,a) {
    if(!Array.isArray(a.ids))fail('Choose cards to sell.');const left=[...p.cards];
    for(const id of a.ids){const i=left.indexOf(id);if(i<0)fail('You do not have that card.');left.splice(i,1);}
    for(const id of a.ids){discardCard(s,p,id);gainEnergy(s,p,CARD[id].cost);}
  },
  opportunist(s,p,a,pr) { if(typeof a.buy!=='boolean')fail('Choose buy or pass.');if(a.buy)buy(s,p,pr.card,'market'); },
  unstableDna(s,p,a,pr) {
    if(a.card===null)return;const q=byId(s,pr.from);if(!q.cards.includes(a.card))fail('Choose a card that monster has.');
    transferCard(s,q,p,a.card);transferCard(s,p,q,'unstable-dna');event(s,`${p.name} swaps Unstable DNA for ${q.name}'s ${CARD[a.card].name}.`);
  },
  freezeTime(s,p,a) { if(typeof a.take!=='boolean')fail('Choose whether to freeze time.');if(a.take)api(s).extraTurn(p,s.ts.minus+1); }
};
const ANSWER_TYPES = {tile:['tile','skipTile']};

function rollAction(s,p) {
  const max=rollsMax(s,p);
  if(s.rolls<max){if(s.rolls&&s.locked.every(Boolean))fail('Unlock a die before rolling again.');s.dice=s.dice.map((f,i)=>{if(s.rolls&&s.locked[i])return f;delete s.ts.tampered[i];return face();});s.rolls++;event(s,`${p.name} rolls ${s.rolls} of ${max}.`);return;}
  const threes=s.dice.map((f,i)=>f==='3'&&!s.locked[i]?i:-1).filter(i=>i>=0);
  if(!has(s,p,'background-dweller')||!threes.length)fail(`You have used all ${max} rolls.`);
  for(const i of threes){s.dice[i]=face();delete s.ts.tampered[i];}event(s,`${p.name} rerolls their 3s.`);
}
function changeDie(s,p,a) {
  if(!s.rolls)fail('Roll the dice first.');if(!int(a.index,0,s.dice.length-1)||!FACES.includes(a.face))fail('Choose a die and a face.');
  if(a.card==='herd-culler'){if(!has(s,p,'herd-culler')||s.ts.herd||a.face!=='1')fail('Herd Culler changes one die to a 1 once per turn.');s.ts.herd=true;}
  else if(a.card==='stretchy'){if(!has(s,p,'stretchy')||p.energy<2)fail('Stretchy costs 2 energy.');p.energy-=2;}
  else if(a.card==='plot-twist'){const src=sources(s,p,'plot-twist')[0];if(!src)fail('You have no Plot Twist.');discardSource(s,p,src);}
  else fail('Choose Herd Culler, Stretchy or Plot Twist.');
  s.dice[a.index]=a.face;delete s.ts.tampered[a.index];event(s,`${p.name} turns a die into ${a.face}.`);
}
function extraRoll(s,p,a) {
  if(a.card==='smoke-cloud'){const src=sources(s,p,'smoke-cloud').find(x=>(p.tokens[x.key]??0)>0);if(!src)fail('No Smoke Cloud charges left.');p.tokens[src.key]--;if(!p.tokens[src.key])discardSource(s,p,src);}
  else if(a.card==='telepath'){if(!has(s,p,'telepath')||p.energy<1)fail('Telepath costs 1 energy.');p.energy--;}
  else fail('Choose Smoke Cloud or Telepath.');
  s.ts.bonusRolls++;event(s,`${p.name} earns an extra reroll.`);
}
const inPlay = s => ['roll','resolve','buy','end'].includes(s.phase);
const probers = s => alive(s).filter(q=>q!==current(s)&&sources(s,q,'psychic-probe').length&&!s.ts.probed.includes(q.id)).map(q=>q.id);
function leaveWindow(s,id) { if(!s.window)return;s.window.ids=s.window.ids.filter(x=>x!==id);if(!s.window.ids.length){s.window=null;emit({t:'resolve'});} }

export function waitingOn(s) { if(s.phase==='lobby'||s.phase==='over')return s.host;return s.prompt?s.prompt.player:current(s)?.id; }
export function act(s,id,a,rng=Math.random,now=Date.now()) {
  if(!a||typeof a!=='object'||typeof a.type!=='string')fail('Invalid action.');const p=byId(s,id);if(!p)fail('Seat not found.');
  RNG=rng;NOW=now;s.queue??=[];
  exec(s,()=>dispatch(s,p,a,rng));
  run(s);
}
function dispatch(s,p,a,rng) {
  const id=p.id;
  if(a.type==='start'){if(id!==s.host||s.phase!=='lobby')fail('Only the host can start the lobby.');return start(s,rng);}
  if(a.type==='settings'){
    if(id!==s.host||s.phase!=='lobby')fail('Only the host can change the lobby.');
    if('wickedSide' in a&&!SIDES.includes(a.wickedSide))fail('Choose orange, green or mix.');
    if('wickedness' in a)s.wickedness=Boolean(a.wickedness);if('wickedSide' in a)s.wickedSide=a.wickedSide;return;
  }
  if(a.type==='monster'){
    if(s.phase!=='lobby')fail('Monsters are chosen in the lobby.');if(!MONSTERS.some(m=>m.id===a.id))fail('Unknown monster.');
    if(s.players.some(q=>q!==p&&q.monster===a.id))fail('That monster is taken.');p.monster=a.id;return;
  }
  if(a.type==='restart'){if(id!==s.host||s.phase!=='over')fail('The host may restart after the game.');s.phase='lobby';s.players=s.players.map(q=>({...player(q.name,q.id,q.monster),...(q.bot?{bot:q.bot}:{})}));s.queue=[];s.prompt=null;event(s,'A new night begins.');return;}
  // Abilities usable at any time, by any living monster.
  if(a.type==='rapidHeal'){if(!inPlay(s)||p.hp<=0||!has(s,p,'rapid-healing')||p.energy<2||p.hp>=maxHp(s,p))fail('Rapid Healing needs 2 energy and missing health.');p.energy-=2;heal(s,p,1);event(s,`${p.name} spends 2 energy on Rapid Healing.`);return;}
  if(a.type==='sleepWalker'){if(!inPlay(s)||p.hp<=0||!has(s,p,'sleep-walker')||p.energy<3)fail('Sleep Walker needs 3 energy.');p.energy-=3;gainStars(s,p,1);event(s,`${p.name} sleepwalks to 1 star.`);return;}
  if(a.type==='probe'){
    const src=sources(s,p,'psychic-probe')[0];
    if(s.phase!=='roll'||s.prompt||!s.rolls||p===current(s)||p.hp<=0||!src||s.ts.probed.includes(id))fail('Psychic Probe rerolls one die of the active monster once per turn.');
    if(!int(a.index,0,s.dice.length-1))fail('Choose a die.');
    s.ts.probed.push(id);s.ts.tampered[a.index]=id;s.dice[a.index]=face();event(s,`${p.name}'s Psychic Probe rerolls a die into ${s.dice[a.index]}.`);
    if(s.dice[a.index]==='heart')discardSource(s,p,src);return leaveWindow(s,id);
  }
  if(a.type==='pass'){
    if(!s.window?.ids.includes(id))fail('Nothing to pass on right now.');event(s,`${p.name} lets the roll stand.`);return leaveWindow(s,id);
  }
  if(s.prompt){
    const pr=s.prompt;if(id!==pr.player)fail('Wait for the highlighted monster.');
    if(!(ANSWER_TYPES[pr.kind]??[pr.kind]).includes(a.type))fail('Answer the current prompt first.');
    s.prompt=null;try{ANSWERS[pr.kind](s,p,a,pr);}catch(e){s.prompt=pr;throw e;}return;
  }
  if(id!==waitingOn(s))fail('Wait for the highlighted monster.');
  if(s.phase==='roll'){
    if(s.window&&a.type!=='resolve')fail('Your dice are locked in while rivals decide on Psychic Probe.');
    if(a.type==='roll')return rollAction(s,p);
    if(a.type==='lock'){if(!s.rolls)fail('Dice cannot be held now.');if(!int(a.index,0,s.dice.length-1))fail('Choose a die.');s.locked[a.index]=!s.locked[a.index];return;}
    if(a.type==='change')return changeDie(s,p,a);
    if(a.type==='extraRoll')return extraRoll(s,p,a);
    if(a.type==='mimic'){if(s.rolls||!p.cards.includes('mimic')||p.energy<1)fail('Change Mimic for 1 energy before your first roll.');p.energy--;return setCopy(s,p,'mimic',a.owner,a.card);}
    if(a.type==='fluxling'){if(s.rolls||!hasTile(p,'fluxling'))fail('Change Fluxling before your first roll.');return setCopy(s,p,'flux',a.owner,a.card);}
    if(a.type==='resolve'){
      if(!s.rolls)fail('Roll the dice first.');
      if(s.window){if(NOW<s.window.until)fail('Rivals can still Psychic Probe your dice.');s.window=null;return emit({t:'resolve'});}
      const ids=probers(s);if(!ids.length)return emit({t:'resolve'});
      s.window={until:NOW+PROBE_WINDOW_MS,ids};event(s,`${p.name} locks in the dice. Psychic Probe holders may react.`);return;
    }
  }
  if(s.phase==='buy'){
    if(a.type==='buy')return buy(s,p,a.id,a.from);
    if(a.type==='sweep'){if(p.energy<2)fail('Sweeping costs 2 energy.');p.energy-=2;s.discard.push(...s.market.splice(0));refill(s,true);event(s,`${p.name} sweeps the market.`);return;}
    if(a.type==='end'){s.phase='end';for(const t of ['metamorph','endEffects','poison','freeze','next'])emit({t});return;}
  }
  fail('That action is not available now.');
}

export function view(s,id,online=[]) {
  const {deck,discard,queue,...out}=structuredClone(s),me=byId(s,id);
  out.deckCount=deck?.length??0;out.discardCount=discard?.length??0;out.me=id;out.online=online;out.waiting=waitingOn(s);
  out.catalog={cards:CARDS,tiles:TILES};out.monsters=MONSTERS;
  out.players=out.players.map((p,i)=>{const live=s.players[i];return {...p,maxHp:maxHp(s,live),
    mimicActive:Boolean(p.mimic&&sources(s,live,p.mimic.card).some(x=>x.via==='mimic')),fluxActive:Boolean(p.flux&&sources(s,live,p.flux.card).some(x=>x.via==='flux'))};});
  if(s.ts&&s.phase!=='lobby'){out.rollsMax=rollsMax(s,current(s));out.bonusDice=sum(s,current(s),'dice');}
  if(me&&s.phase!=='lobby'){out.prices=Object.fromEntries(CARDS.map(c=>[c.id,price(s,me,c.id)]));
    if(s.phase==='buy'&&!s.prompt&&me===current(s)&&has(s,me,'made-in-a-lab'))out.labTop=deck?.at(-1)??null;}
  return out;
}

// Party stats: each winner is a side in 1st (a sidekick pair wins together). The engine ranks nobody else, so every
// other monster shares 2nd, and a game with no survivors is a shared 2nd for all.
export function result(s) {
  if (s.phase!=='over') return null;
  return {kind:'versus',mode:null,sides:s.players.map(p=>({players:[p.id],place:s.winners.includes(p.id)?1:2}))};
}

// Bots. Each move is one step of a turn: roll, then hold the dice it wants (one die per step), reroll the rest, resolve,
// then buy what it can afford. It answers every prompt with a safe choice. Hard heals and leaves Tokyo earlier and
// saves energy for the stronger cards (cost 4 or more); Normal heals and leaves later and buys on a whim.
export function botMoves(s, id, level, rng = Math.random) {
  const p = byId(s, id), hard = level === 'hard';
  if (!p || s.phase === 'lobby' || s.phase === 'over' || p.hp <= 0) return [];
  if (s.window?.ids.includes(id) && current(s) !== p) return [{ type: 'pass' }];
  const pr = s.prompt;
  if (pr) {
    if (pr.player !== id) return [];
    switch (pr.kind) {
      case 'tile': return [...pr.options.map((tid) => ({ type: 'tile', id: tid })), { type: 'skipTile' }];
      case 'yield': return [{ type: 'yield', leave: p.hp <= (hard ? 6 : 4) }, { type: 'yield', leave: true }];
      case 'react': return [{ type: 'react', use: null }];
      case 'hearts': { const poison = Math.min(pr.poison, pr.hearts), shrink = Math.min(pr.shrink, pr.hearts - poison); return [{ type: 'hearts', poison, shrink, heal: {} }]; }
      case 'mimic': case 'fluxling': return (pr.options ?? copyOptions(s)).map((o) => ({ type: pr.kind, ...o }));
      case 'batteries': return [{ type: 'batteries', amount: Math.min(pr.max ?? 0, p.energy) }, { type: 'batteries', amount: 0 }];
      case 'metamorph': return [{ type: 'metamorph', ids: [] }];
      case 'opportunist': return [{ type: 'opportunist', buy: hard && p.energy >= pr.price }, { type: 'opportunist', buy: false }];
      case 'unstableDna': return [{ type: 'unstableDna', card: null }];
      case 'freezeTime': return [{ type: 'freezeTime', take: true }];
      default: return [{ type: pr.kind }];
    }
  }
  if (current(s) !== p) return [];
  if (s.phase === 'roll') {
    if (s.window) return [{ type: 'resolve' }];
    if (!s.rolls) return [{ type: 'roll' }];
    const inTokyo = !!p.location, tokyoHeld = s.players.some((q) => q.location && q !== p);
    const count = (f) => s.dice.filter((d) => d === f).length;
    const want = (f) => {
      if (f === 'claw') return inTokyo || tokyoHeld;
      if (f === 'heart') return !inTokyo && p.hp <= (hard ? 6 : 4);
      if (f === 'energy') return true;
      return count(f) >= 3;
    };
    const toggle = s.dice.findIndex((f, i) => want(f) !== !!s.locked[i]);
    if (toggle >= 0 && !(want(s.dice[toggle]) && s.locked.filter((l, i) => !l && i !== toggle).length === 0 && s.rolls < rollsMax(s, p))) return [{ type: 'lock', index: toggle }, { type: 'resolve' }];
    return s.rolls < rollsMax(s, p) && s.locked.some((l) => !l) ? [{ type: 'roll' }, { type: 'resolve' }] : [{ type: 'resolve' }];
  }
  if (s.phase === 'buy') {
    const affordable = s.market.filter((cid) => p.energy >= price(s, p, cid));
    const pick = hard ? affordable.filter((c) => price(s, p, c) >= 4) : affordable.filter(() => rng() < 0.5);
    return [...pick.map((cid) => ({ type: 'buy', id: cid, from: 'market' })), { type: 'end' }];
  }
  return [];
}

// Lobby settings from the hub (shared/party/README.md): the host's options go through the lobby's own settings action,
// each seat's monster pick wins over the random one it was dealt, and a bot sitting on a monster someone picked moves
// to a free one. Monsters are set directly because the hub already guarantees the picks are unique.
export function configure(s, o, roster = []) {
  act(s, s.host, { type: 'settings', wickedness: o.wickedness !== false, wickedSide: o.wickedSide ?? 'orange' });
  const picked = new Map(roster.map(r => [r.p, r.c?.monster]).filter(([, m]) => MONSTERS.some(x => x.id === m)));
  for (const p of s.players) if (picked.has(p.id)) p.monster = picked.get(p.id);
  const taken = new Set(picked.values());
  for (const p of s.players) {
    if (picked.has(p.id)) continue;
    if (taken.has(p.monster)) p.monster = MONSTERS.find(m => !s.players.some(q => q.monster === m.id) && !taken.has(m.id)).id;
    taken.add(p.monster);
  }
}
