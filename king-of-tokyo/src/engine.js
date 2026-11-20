import { CARDS, CARD, TILES, TILE } from './cards.js';

// One authoritative room owns the turn, pending decisions, dice and market.
// Only view() crosses the server boundary; the undealt market stays private.
export const FACES = ['1','2','3','energy','claw','heart'];
export const MONSTERS = ['Nightjaw','Velvet Moth','Coil King','Moon Ape','Static Ghost','Iron Bloom'];
const fail = m => { throw Error(m); };
const alive = s => s.players.filter(p=>p.hp>0);
const current = s => s.players[s.turn];
const total = (p,e) => [...p.cards.map(id=>CARD[id]),...p.tiles.map(id=>TILE[id])].filter(c=>c.effect===e).reduce((n,c)=>n+c.n,0);
const maxHp = p => 10+total(p,'maxhealth');
const heal = (p,n) => { if(p.hp>0) p.hp=Math.min(maxHp(p),p.hp+n); };
const shuffle = (a,rng) => { for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
function event(s,text) { s.events.push({id:++s.seq,text});s.events=s.events.slice(-80); }
const player = (name,id,i) => ({id,name,monster:MONSTERS[i],hp:10,stars:0,energy:0,wicked:0,cards:[],tiles:[],claimed:[],location:null});
export function createRoom(code,name,id) { return {code,host:id,phase:'lobby',players:[player(name,id,0)],turn:0,seq:0,events:[],wickedness:true}; }
export function join(s,name,id) { if(s.phase!=='lobby')fail('This game has started.');if(s.players.length>=6)fail('This room has six monsters.');s.players.push(player(name,id,s.players.length));event(s,`${name} joined the city.`); }
function draw(s) { if(!s.deck.length&&s.discard.length)s.deck=shuffle(s.discard.splice(0),Math.random);return s.deck.pop()??null; }
function refill(s) { while(s.market.length<3){const c=draw(s);if(!c)break;s.market.push(c);} }
function normalizeTokyo(s) {
  for(const p of s.players)if(p.hp<=0){p.location=null;p.cards=[];p.tiles=[];p.energy=0;}
  if(alive(s).length<=4){const bay=s.players.find(p=>p.location==='bay');if(bay)bay.location=null;}
}
function begin(s) {
  const p=current(s);s.phase='roll';s.dice=Array(6).fill(null);s.locked=Array(6).fill(false);s.rolls=0;s.pending=[];s.yieldQueue=[];
  if(p.location){p.stars+=2;event(s,`${p.name} begins the turn in Tokyo.`);}
  p.energy+=total(p,'income');heal(p,total(p,'regen'));event(s,`${p.name}'s turn.`);
}
function start(s,rng) {
  if(s.players.length<2)fail('At least two monsters are required.');
  s.players=s.players.map((p,i)=>player(p.name,p.id,i));s.deck=shuffle(CARDS.map(c=>c.id),rng);s.discard=[];s.market=[];refill(s);s.available=TILES.map(t=>t.id);s.round=1;
  let candidates=s.players.map((_,i)=>i),rounds=0;
  while(candidates.length>1&&rounds++<50){const rolls=candidates.map(i=>({i,n:Array.from({length:6},()=>FACES[Math.floor(rng()*6)]).filter(f=>f==='claw').length}));const max=Math.max(...rolls.map(x=>x.n));event(s,`Opening claw roll: ${rolls.map(x=>`${s.players[x.i].name} ${x.n}`).join(', ')}.`);candidates=rolls.filter(x=>x.n===max).map(x=>x.i);}
  s.turn=candidates[0];begin(s);
}
function nextWicked(s,returnPhase) {
  if(!s.wickedness)return false;
  const p=current(s),level=[3,6,10].find(n=>p.wicked>=n&&!p.claimed.includes(n)&&s.available.some(id=>TILE[id].level===n));
  if(level){s.wickedLevel=level;s.returnPhase=returnPhase;s.phase='wicked';return true;}
  return false;
}
function enter(s) {
  normalizeTokyo(s);const p=current(s);
  if(p.hp>0&&!p.location&&s.dice.includes('claw')){const city=s.players.some(q=>q.location==='city'),bay=s.players.some(q=>q.location==='bay');let slot=!city?'city':alive(s).length>=5&&!bay?'bay':null;
    if(slot){p.location=slot;p.stars++;event(s,`${p.name} enters Tokyo ${slot==='city'?'City':'Bay'}.`);}}
  s.phase='buy';
}
function continueResolve(s) { if(s.pending.length)s.phase='resolve';else enter(s); }
function damage(s,p,n) { if(n<=0||p.hp<=0)return;p.hp=Math.max(0,p.hp-n);event(s,`${p.name} loses ${n} health${p.hp===0?' and is eliminated':''}.`); }
function resolve(s,face) {
  if(!s.pending.includes(face))fail('That symbol has already been resolved.');
  const p=current(s),n=s.dice.filter(f=>f===face).length;s.pending=s.pending.filter(f=>f!==face);
  if(['1','2','3'].includes(face)&&n>=3){const value=Number(face);p.stars+=value+n-3+(value===3?total(p,'fame'):0);if(s.wickedness&&value===1)p.wicked+=Math.floor(n/3)*2;if(s.wickedness&&value===2)p.wicked+=Math.floor(n/3);event(s,`${p.name} scores ${value+n-3} points with ${n} ${face}s.`);if(nextWicked(s,'resolve'))return;}
  if(face==='energy'){p.energy+=n+(n?total(p,'battery'):0);event(s,`${p.name} gains energy.`);}
  if(face==='heart'){if(!p.location)heal(p,n);event(s,p.location?'Hearts cannot heal in Tokyo.':`${p.name} recovers health.`);}
  if(face==='claw'&&n){const targets=s.players.filter(q=>q.id!==p.id&&q.hp>0&&Boolean(q.location)!==Boolean(p.location));s.yieldQueue=[];
    for(const q of targets){const hit=Math.max(0,n+total(p,'claws')-total(q,'armor'));damage(s,q,hit);if(q.hp>0&&q.location&&hit>0)s.yieldQueue.push(q.id);}
    normalizeTokyo(s);s.yieldQueue=s.yieldQueue.filter(id=>s.players.some(q=>q.id===id&&q.hp>0&&q.location));
    if(s.yieldQueue.length){s.phase='yield';return;}}
  continueResolve(s);
}
function applyEffect(s,p,c) {
  if(c.effect==='stars')p.stars+=c.n;
  if(c.effect==='energy')p.energy+=c.n;
  if(c.effect==='heal'||c.effect==='maxhealth')heal(p,c.n);
  if(c.effect==='wicked')p.wicked+=c.n;
  if(c.effect==='blast'){for(const q of s.players)if(q.id!==p.id)damage(s,q,c.n);if(c.id==='static')p.stars++;normalizeTokyo(s);}
}
function end(s) {
  normalizeTokyo(s);const living=alive(s),winners=living.filter(p=>p.stars>=20);
  if(living.length<=1||winners.length){s.phase='over';s.winners=(winners.length?winners:living).map(p=>p.id);event(s,s.winners.length?`${s.players.filter(p=>s.winners.includes(p.id)).map(p=>p.name).join(' & ')} rules the city!`:'All monsters fell. Nobody wins.');return;}
  do{s.turn=(s.turn+1)%s.players.length;if(s.turn===0)s.round++;}while(current(s).hp<=0);begin(s);
}
export function waitingOn(s) { if(s.phase==='lobby'||s.phase==='over')return s.host;return s.phase==='yield'?s.yieldQueue[0]:current(s)?.id; }
export function act(s,id,a,rng=Math.random) {
  if(!a||typeof a!=='object')fail('Invalid action.');const p=s.players.find(p=>p.id===id);if(!p)fail('Seat not found.');
  if(a.type==='start'){if(id!==s.host||s.phase!=='lobby')fail('Only the host can start the lobby.');start(s,rng);return;}
  if(a.type==='settings'){if(id!==s.host||s.phase!=='lobby')fail('Only the host can change the lobby.');s.wickedness=Boolean(a.wickedness);return;}
  if(a.type==='restart'){if(id!==s.host||s.phase!=='over')fail('The host may restart after the game.');s.phase='lobby';s.players=s.players.map((p,i)=>player(p.name,p.id,i));event(s,'A new night begins.');return;}
  if(id!==waitingOn(s))fail('Wait for the highlighted monster.');
  if(a.type==='roll'&&s.phase==='roll'){
    if(s.rolls>=3)fail('You have rolled three times.');if(s.rolls&&s.locked.every(Boolean))fail('Unlock a die before rolling again.');
    s.dice=s.dice.map((f,i)=>s.rolls&&s.locked[i]?f:FACES[Math.floor(rng()*6)]);s.rolls++;event(s,`${p.name} rolls ${s.rolls} of 3.`);return;
  }
  if(a.type==='lock'&&s.phase==='roll'){if(!s.rolls||s.rolls>=3)fail('Dice cannot be held now.');if(!Number.isInteger(a.index)||a.index<0||a.index>=6)fail('Choose a die.');s.locked[a.index]=!s.locked[a.index];return;}
  if(a.type==='resolve'&&s.phase==='roll'){if(!s.rolls)fail('Roll the dice first.');s.pending=[...new Set(s.dice)];s.phase='resolve';return;}
  if(a.type==='symbol'&&s.phase==='resolve'){resolve(s,a.face);return;}
  if(a.type==='tile'&&s.phase==='wicked'){
    const tile=TILE[a.id];if(!tile||tile.level!==s.wickedLevel||!s.available.includes(a.id))fail('Choose an available tile at this level.');p.tiles.push(a.id);p.claimed.push(tile.level);s.available=s.available.filter(x=>x!==a.id);applyEffect(s,p,tile);event(s,`${p.name} claims ${tile.name}.`);
    const ret=s.returnPhase;if(nextWicked(s,ret))return;if(ret==='resolve')continueResolve(s);else s.phase='buy';return;
  }
  if(a.type==='skipTile'&&s.phase==='wicked'){
    p.claimed.push(s.wickedLevel);event(s,`${p.name} declines the level ${s.wickedLevel} tile.`);const ret=s.returnPhase;
    if(nextWicked(s,ret))return;if(ret==='resolve')continueResolve(s);else s.phase='buy';return;
  }
  if(a.type==='yield'&&s.phase==='yield'){
    if(typeof a.leave!=='boolean')fail('Choose stay or yield.');if(a.leave){p.location=null;event(s,`${p.name} yields Tokyo.`);}else event(s,`${p.name} stays in Tokyo.`);
    s.yieldQueue.shift();if(!s.yieldQueue.length)continueResolve(s);return;
  }
  if(a.type==='buy'&&s.phase==='buy'){
    const index=s.market.indexOf(a.id),c=CARD[a.id];if(index<0||!c)fail('That power is no longer in the market.');const cost=Math.max(0,c.cost-total(p,'discount'));if(p.energy<cost)fail('Not enough energy.');p.energy-=cost;s.market.splice(index,1);
    if(c.kind==='keep')p.cards.push(c.id);else s.discard.push(c.id);applyEffect(s,p,c);refill(s);event(s,`${p.name} buys ${c.name}.`);nextWicked(s,'buy');return;
  }
  if(a.type==='sweep'&&s.phase==='buy'){if(p.energy<2)fail('Sweeping costs 2 energy.');p.energy-=2;s.discard.push(...s.market.splice(0));refill(s);event(s,`${p.name} sweeps the market.`);return;}
  if(a.type==='end'&&s.phase==='buy'){end(s);return;}
  fail('That action is not available now.');
}
export function view(s,id,online=[]) {
  const {deck,discard,...out}=structuredClone(s);out.deckCount=deck?.length??0;out.discardCount=discard?.length??0;out.me=id;out.online=online;out.waiting=waitingOn(s);out.catalog={cards:CARDS,tiles:TILES};out.players=out.players.map(p=>({...p,maxHp:maxHp(p)}));return out;
}
