import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,view,waitingOn,MONSTERS,PROBE_WINDOW_MS,result} from '../src/engine.js';
import {CARDS,DECK,TILES} from '../src/cards.js';

const zero=()=>0;
function room(n=2,settings){const s=createRoom('TEST','Ada','a',zero);for(let i=1;i<n;i++)join(s,'P'+i,String(i),zero);if(settings)act(s,'a',{type:'settings',...settings});act(s,'a',{type:'start'},()=>.1);return s;}
const P=(s,i)=>s.players[i];
const cur=s=>s.players[s.turn].id;
const quiet=['1','2','3','1','2','3'];
function roll(s,dice,rng=zero){s.dice=[...dice];s.locked=dice.map(()=>false);s.rolls=1;act(s,cur(s),{type:'resolve'},rng);}
function end(s,rng=zero){act(s,cur(s),{type:'end'},rng);}
function skip(s){roll(s,quiet);end(s);}
function market(s,...ids){s.market=[...ids];}
function claim(s,level,id){const p=s.players[s.turn];p.wicked=level-1;p.claimed=[3,6,10].filter(l=>l<level);roll(s,['2','2','2','1','3','3']);assert.equal(s.prompt.kind,'tile');act(s,p.id,{type:'tile',id});}

test('catalog holds every official card with copies and token markup',()=>{
  assert.equal(CARDS.length,75);assert.equal(new Set(CARDS.map(c=>c.id)).size,75);assert.equal(DECK.length,77);
  assert.equal(DECK.filter(id=>id==='evacuation-orders').length,2);assert.equal(DECK.filter(id=>id==='extra-head').length,2);
  assert.ok(CARDS.every(c=>!/\[/.test(c.text)&&['keep','discard'].includes(c.kind)));
  assert.equal(CARDS.find(c=>c.id==='complete-destruction').text,'If you roll {1}{2}{3}{heart}{claw}{energy} gain 9 {star} in addition to the regular results.');
  assert.equal(TILES.length,20);assert.deepEqual([3,6,10].map(l=>TILES.filter(t=>t.level===l).length),[8,8,4]);
});

test('twenty-four monsters: random free monster on join, lobby switching, taken ids rejected',()=>{
  assert.equal(MONSTERS.length,24);
  const s=createRoom('TEST','Ada','a');for(let i=1;i<6;i++)join(s,'P'+i,String(i));
  assert.equal(new Set(s.players.map(p=>p.monster)).size,6);
  const free=MONSTERS.find(m=>!s.players.some(p=>p.monster===m.id)).id;
  act(s,'1',{type:'monster',id:free});assert.equal(P(s,1).monster,free);
  assert.throws(()=>act(s,'2',{type:'monster',id:free}),/taken/);assert.throws(()=>act(s,'2',{type:'monster',id:'nope'}),/Unknown/);
  assert.deepEqual(view(s,'a').monsters.map(m=>m.id),MONSTERS.map(m=>m.id));
  act(s,'a',{type:'start'},()=>.1);assert.equal(P(s,1).monster,free);assert.throws(()=>act(s,'1',{type:'monster',id:'hydra'}),/lobby/);
});

test('wickedness side setting: orange, green, mix, host-only',()=>{
  assert.deepEqual(room().available,['devious','eternal','tireless','skulking','full-regeneration','evil-lair','cyberbrain','widespread-panic','skybeam','antimatter-beam']);
  assert.deepEqual(room(2,{wickedSide:'green'}).available,['final-roar','underdog','barbs','poison-spit','have-it-all','sonic-boomer','fluxling','defender-of-tokyo','starburst','final-push']);
  const s=createRoom('TEST','Ada','a');join(s,'Bea','1');act(s,'a',{type:'settings',wickedSide:'mix'});
  let i=0;act(s,'a',{type:'start'},()=>(i++%2?.9:.1));assert.equal(s.available.length,10);
  assert.ok(s.available.every((id,k)=>TILES.find(t=>t.id===id).pair===k));
  const t=createRoom('TEST','Ada','a');join(t,'Bea','1');
  assert.throws(()=>act(t,'1',{type:'settings',wickedSide:'green'}),/host/);assert.throws(()=>act(t,'a',{type:'settings',wickedSide:'blue'}),/orange/);
  act(t,'a',{type:'settings',wickedness:false});assert.equal(t.wickedSide,'orange');assert.equal(t.wickedness,false);
});

test('room limits and unauthorized actions are enforced',()=>{const s=room(6);assert.throws(()=>join(s,'Other','x'),/started/);assert.throws(()=>act(s,'1',{type:'roll'}),/Wait/);});

test('dice hold survives reroll; three rolls by default',()=>{
  const s=room();act(s,'a',{type:'roll'},zero);act(s,'a',{type:'lock',index:0});act(s,'a',{type:'roll'},()=>.4);
  assert.equal(s.dice[0],'1');assert.equal(s.dice[1],'3');act(s,'a',{type:'lock',index:0});act(s,'a',{type:'roll'},()=>.6);assert.equal(s.dice[0],'energy');
  assert.throws(()=>act(s,'a',{type:'roll'}),/all 3 rolls/);
});

test('number sets score and grant wickedness; a tile prompt follows',()=>{
  const s=room();roll(s,['1','1','1','1','1','1']);assert.equal(P(s,0).stars,4);assert.equal(P(s,0).wicked,4);
  assert.equal(s.prompt.kind,'tile');assert.equal(waitingOn(s),'a');assert.deepEqual(s.prompt.options,['devious','eternal','tireless','skulking']);
  act(s,'a',{type:'tile',id:'tireless'});assert.equal(s.phase,'buy');assert.deepEqual(P(s,0).claimed,[3]);
});

test('declining a tile still claims its level; wickedness can be disabled',()=>{
  const s=room();P(s,0).wicked=2;roll(s,['1','1','1','energy','energy','heart']);act(s,'a',{type:'skipTile'});
  assert.deepEqual(P(s,0).tiles,[]);assert.deepEqual(P(s,0).claimed,[3]);assert.equal(s.phase,'buy');
  const t=room(2,{wickedness:false});roll(t,['1','1','1','2','2','2']);assert.equal(P(t,0).wicked,0);assert.equal(t.prompt,null);
});

test('Tokyo: claws enter, hearts do not heal inside, start-of-turn points',()=>{
  const s=room();roll(s,['energy','energy','energy','heart','heart','2']);assert.equal(P(s,0).location,null);end(s);skip(s);
  P(s,0).hp=5;roll(s,['claw','heart','heart','energy','1','2']);assert.equal(P(s,0).location,'city');assert.equal(P(s,0).hp,7);assert.equal(P(s,0).stars,1);
  end(s);skip(s);assert.equal(P(s,0).stars,3);P(s,0).hp=5;roll(s,['heart','heart','energy','1','2','3']);assert.equal(P(s,0).hp,5);
});

test('smash pauses for the victim to yield and the attacker enters',()=>{
  const s=room();P(s,1).location='city';roll(s,['claw','claw','energy','energy','heart','1']);
  assert.equal(s.prompt.kind,'yield');assert.equal(P(s,1).hp,8);assert.equal(waitingOn(s),'1');assert.throws(()=>act(s,'a',{type:'yield',leave:true}),/Wait/);
  act(s,'1',{type:'yield',leave:true});assert.equal(P(s,0).location,'city');assert.equal(P(s,1).location,null);assert.equal(s.phase,'buy');
});

test('5-player Bay vacates when a monster is eliminated',()=>{
  const s=room(5);P(s,0).location='city';P(s,1).location='bay';P(s,2).hp=1;roll(s,['claw','claw','1','2','3','heart']);
  assert.equal(P(s,2).hp,0);assert.equal(P(s,1).location,null);assert.equal(P(s,3).hp,8);
});

test('resolving waits for Psychic Probe holders, who can probe or pass',()=>{
  const ready=()=>{const s=room(3);P(s,1).cards.push('psychic-probe');s.dice=['1','1','1','2','2','claw'];s.locked=s.dice.map(()=>false);s.rolls=1;return s;};
  const s=ready();act(s,'a',{type:'resolve'},zero,1000);
  assert.equal(s.phase,'roll','dice wait while a rival holds Psychic Probe');assert.deepEqual(s.window,{until:1000+PROBE_WINDOW_MS,ids:['1']});
  assert.throws(()=>act(s,'a',{type:'roll'},zero,1500),/locked in/);assert.throws(()=>act(s,'a',{type:'resolve'},zero,1500),/Psychic Probe/);
  act(s,'1',{type:'probe',index:0},()=>.99,1600);assert.deepEqual(s.ts.tampered,{0:'1'});assert.equal(s.phase,'buy','the last probe closes the window and resolves');
  const t=ready();act(t,'a',{type:'resolve'},zero,0);act(t,'1',{type:'pass'},zero,10);assert.equal(t.phase,'buy','passing resolves at once');
  const u=ready();act(u,'a',{type:'resolve'},zero,0);act(u,'a',{type:'resolve'},zero,PROBE_WINDOW_MS);assert.equal(u.phase,'buy','the window expires on its own');
  const v=room(3);v.dice=['1','1','1','2','2','claw'];v.locked=v.dice.map(()=>false);v.rolls=1;act(v,'a',{type:'resolve'},zero,0);assert.equal(v.phase,'buy','no probe holders: no wait');
});

test('Tokyo Bay opens only while five or more monsters are alive',()=>{
  const attack=(n,dead)=>{const s=room(n);for(const i of dead)P(s,i).hp=0;P(s,1).location='city';roll(s,['claw','1','2','3','1','2']);if(s.prompt?.kind==='yield')act(s,'1',{type:'yield',leave:false});return s;};
  assert.equal(attack(5,[]).players[0].location,'bay','5 alive: attacker takes the Bay beside a City holder who stays');
  assert.equal(attack(6,[4]).players[0].location,'bay','6 seats with 5 alive still open the Bay');
  assert.equal(attack(6,[4,5]).players[0].location,null,'6 seats with 4 alive: no Bay');
  assert.equal(attack(4,[]).players[0].location,null,'4 players never use the Bay');
});

test('win is checked at end of turn; eliminated monsters cannot win; market stays private',()=>{
  const s=room();s.phase='buy';P(s,0).stars=20;end(s);assert.equal(s.phase,'over');assert.deepEqual(s.winners,['a']);
  const t=room();t.phase='buy';P(t,0).stars=20;P(t,0).hp=0;end(t);assert.deepEqual(t.winners,['1']);
  const v=view(room(),'a',['a']);assert.equal(v.deck,undefined);assert.equal(v.discard,undefined);assert.equal(v.queue,undefined);assert.equal(v.deckCount,74);assert.equal(v.prices['skyscraper'],6);
});

// ---- Discard cards.
test('discard cards: stars, energy, healing and self damage',()=>{
  const s=room();s.phase='buy';const a=P(s,0);a.energy=60;a.hp=5;
  market(s,'corner-store','commuter-train','apartment-building');for(const id of ['corner-store','commuter-train','apartment-building'])act(s,'a',{type:'buy',id});assert.equal(a.stars,6);
  market(s,'skyscraper','amusement-park','energize');for(const id of ['skyscraper','amusement-park','energize'])act(s,'a',{type:'buy',id});assert.equal(a.stars,14);
  market(s,'heal','nuclear-power-plant','jet-fighters');act(s,'a',{type:'buy',id:'heal'});assert.equal(a.hp,7);act(s,'a',{type:'buy',id:'nuclear-power-plant'});assert.equal(a.hp,10);assert.equal(a.stars,16);
  act(s,'a',{type:'buy',id:'jet-fighters'});assert.equal(a.hp,6);assert.equal(a.stars,21);
  market(s,'national-guard','tanks','army');act(s,'a',{type:'buy',id:'national-guard'});assert.equal(a.hp,4);a.hp=10;act(s,'a',{type:'buy',id:'tanks'});assert.equal(a.hp,7);assert.equal(a.stars,27);
  a.cards=['extra-head','jets'];act(s,'a',{type:'buy',id:'army'});assert.equal(a.hp,5);assert.equal(a.stars,29);
});

test('discard cards: blasts never allow yielding; Evacuation, Vast Storm, Bombing, Drop, Frenzy',()=>{
  const s=room(3);s.phase='buy';const [a,b,c]=s.players;a.energy=80;b.location='city';b.stars=7;c.stars=3;b.energy=7;
  market(s,'fire-blast','gas-refinery','evacuation-orders');act(s,'a',{type:'buy',id:'fire-blast'});assert.equal(b.hp,8);assert.equal(s.prompt,null);assert.equal(b.location,'city');
  act(s,'a',{type:'buy',id:'gas-refinery'});assert.equal(c.hp,5);assert.equal(a.stars,2);act(s,'a',{type:'buy',id:'evacuation-orders'});assert.deepEqual([b.stars,c.stars],[2,0]);
  market(s,'vast-storm','high-altitude-bombing','drop-from-high-altitude');act(s,'a',{type:'buy',id:'vast-storm'});assert.equal(b.energy,4);
  act(s,'a',{type:'buy',id:'high-altitude-bombing'});assert.deepEqual([a.hp,b.hp,c.hp],[7,2,2]);
  act(s,'a',{type:'buy',id:'drop-from-high-altitude'});assert.equal(a.location,'city');assert.equal(b.location,null);assert.equal(a.stars,7);
  market(s,'frenzy','skyscraper','heal');act(s,'a',{type:'buy',id:'frenzy'});end(s);assert.equal(cur(s),'a');skip(s);assert.equal(cur(s),'1');
});

// ---- Static modifiers.
test('Extra Head, Giant Brain, Alien Metabolism, Even Bigger, Friend of Children, Regeneration',()=>{
  const s=room();const a=P(s,0);a.cards=['extra-head','extra-head','giant-brain','alien-metabolism','friend-of-children','regeneration'];skip(s);skip(s);
  assert.equal(s.dice.length,8);assert.equal(view(s,'a').rollsMax,4);assert.equal(view(s,'a').prices['even-bigger'],3);
  a.hp=5;roll(s,['energy','heart','1','2','3','1']);assert.equal(a.energy,2);assert.equal(a.hp,7);
  market(s,'even-bigger','heal','tanks');a.energy=3;act(s,'a',{type:'buy',id:'even-bigger'});assert.equal(view(s,'a').players[0].maxHp,12);assert.equal(a.hp,10);
});

// ---- Dice manipulation.
test('Herd Culler, Stretchy, Plot Twist change dice',()=>{
  const s=room();const a=P(s,0);a.cards=['herd-culler','stretchy','plot-twist'];a.energy=2;act(s,'a',{type:'roll'},()=>.9);
  act(s,'a',{type:'change',card:'herd-culler',index:0,face:'1'});assert.equal(s.dice[0],'1');
  assert.throws(()=>act(s,'a',{type:'change',card:'herd-culler',index:1,face:'1'}),/once/);
  act(s,'a',{type:'change',card:'stretchy',index:1,face:'claw'});assert.equal(s.dice[1],'claw');assert.equal(a.energy,0);
  act(s,'a',{type:'change',card:'plot-twist',index:2,face:'3'});assert.equal(s.dice[2],'3');assert.ok(!a.cards.includes('plot-twist'));
});

test('Smoke Cloud charges, Telepath and Background Dweller extend rerolls',()=>{
  const s=room();const a=P(s,0);market(s,'smoke-cloud','telepath','background-dweller');a.energy=20;s.phase='buy';
  for(const id of ['smoke-cloud','telepath','background-dweller'])act(s,'a',{type:'buy',id});assert.equal(a.tokens['own:smoke-cloud'],3);end(s);skip(s);
  a.energy=1;for(let i=0;i<3;i++)act(s,'a',{type:'roll'},()=>.4);
  for(let i=0;i<3;i++)act(s,'a',{type:'extraRoll',card:'smoke-cloud'});assert.ok(!a.cards.includes('smoke-cloud'));
  act(s,'a',{type:'extraRoll',card:'telepath'});assert.equal(a.energy,0);assert.equal(s.ts.bonusRolls,4);
  for(let i=0;i<4;i++)act(s,'a',{type:'roll'},()=>.4);assert.equal(s.rolls,7);
  act(s,'a',{type:'roll'},()=>.9);assert.ok(s.dice.every(f=>f==='heart'));assert.throws(()=>act(s,'a',{type:'roll'}),/all 7/);
});

test('Psychic Probe rerolls the active monster once per turn and breaks on a heart',()=>{
  const s=room();P(s,1).cards=['psychic-probe'];act(s,'a',{type:'roll'},zero);
  act(s,'1',{type:'probe',index:0},()=>.5);assert.equal(s.dice[0],'energy');assert.throws(()=>act(s,'1',{type:'probe',index:1}),/once/);
  roll(s,quiet);end(s);skip(s);act(s,'a',{type:'roll'},zero);act(s,'1',{type:'probe',index:0},()=>.9);assert.deepEqual(P(s,1).cards,[]);
});

// ---- Scoring cards.
test('Gourmet, Poison Quills, Complete Destruction, Omnivore',()=>{
  const s=room();const [a,b]=s.players;a.cards=['gourmet','poison-quills','omnivore'];b.location='city';roll(s,['1','1','1','2','2','2']);act(s,'a',{type:'skipTile'});
  assert.equal(a.stars,1+2+2);assert.equal(b.hp,8);act(s,'1',{type:'yield',leave:false});end(s);skip(s);
  a.cards=['complete-destruction','omnivore'];a.stars=0;roll(s,['1','2','3','heart','claw','energy']);act(s,'1',{type:'yield',leave:true});assert.equal(a.stars,9+2+1);
});

test('Freeze Time offers another turn with one less die',()=>{
  const s=room();P(s,0).cards=['freeze-time'];roll(s,['1','1','1','2','3','energy']);end(s);
  assert.equal(s.prompt.kind,'freezeTime');act(s,'a',{type:'freezeTime',take:true});assert.equal(cur(s),'a');assert.equal(s.dice.length,5);skip(s);assert.equal(cur(s),'1');assert.equal(s.dice.length,6);
});

// ---- Attack cards.
test('Acid Attack, Alpha Monster, Spiked Tail, Urbavore, Burrowing',()=>{
  const s=room();const [a,b]=s.players;a.cards=['acid-attack','alpha-monster'];b.location='city';roll(s,quiet);
  assert.equal(b.hp,9);assert.equal(a.stars,1);act(s,'1',{type:'yield',leave:false});end(s);skip(s);
  a.cards=['spiked-tail','burrowing'];roll(s,['claw','1','2','3','1','2']);assert.equal(b.hp,6);act(s,'1',{type:'yield',leave:false});end(s);skip(s);
  a.cards=['urbavore'];b.location=null;a.location='city';b.hp=10;a.stars=0;skip(s);skip(s);
  assert.equal(a.stars,3);roll(s,['claw','1','2','3','1','2']);assert.equal(b.hp,8);
});

test('Burrowing deals 1 to the monster taking Tokyo; Jets yields without damage',()=>{
  const s=room();const [a,b]=s.players;b.location='city';b.cards=['burrowing','jets'];roll(s,['claw','claw','claw','1','2','3']);
  assert.equal(s.prompt.kind,'yield');assert.equal(s.prompt.jets,true);assert.equal(s.prompt.damage,3);assert.equal(b.hp,10);
  act(s,'1',{type:'yield',leave:true});assert.equal(b.hp,10);assert.equal(a.hp,9);assert.equal(a.location,'city');
});

test('Fire Breathing, Nova Breath, Cannibalistic, Intimidating Roar',()=>{
  const s=room(4);const [a,b,c,d]=s.players;a.cards=['nova-breath','fire-breathing','cannibalistic','intimidating-roar'];a.hp=5;b.location='city';
  roll(s,['claw','1','2','3','1','2']);assert.deepEqual([b.hp,c.hp,d.hp],[8,9,8]);assert.equal(a.hp,8);assert.equal(b.location,null);assert.equal(a.location,'city');
});

test('Poison Spit counters hurt at end of turn and hearts remove them',()=>{
  const s=room();const [a,b]=s.players;a.cards=['poison-spit'];b.location='city';roll(s,['claw','claw','1','2','3','1']);
  assert.equal(b.poison,1);act(s,'1',{type:'yield',leave:true});end(s);roll(s,quiet);end(s);assert.equal(b.hp,7);
  skip(s);roll(s,['heart','heart','1','2','3','1']);assert.equal(s.prompt.kind,'hearts');assert.equal(s.prompt.poison,1);
  act(s,'1',{type:'hearts',poison:1});assert.equal(b.poison,0);assert.equal(b.hp,8);
});

test('Shrink Ray removes dice; Thunder Stomp removes a die from everyone else',()=>{
  const s=room();const [a,b]=s.players;a.cards=['shrink-ray'];b.location='city';roll(s,['claw','1','2','3','1','2']);act(s,'1',{type:'yield',leave:false});end(s);
  assert.equal(b.shrink,1);assert.equal(s.dice.length,5);skip(s);
  a.cards=['thunder-stomp'];roll(s,['3','3','3','3','1','2']);end(s);assert.equal(s.stomp,'a');assert.equal(s.dice.length,4);skip(s);assert.equal(s.stomp,null);
});

test('Reflective Hide, Armor Plating, Camouflage, We\'re Only Making It Stronger',()=>{
  const s=room();const [a,b]=s.players;b.cards=['reflective-hide','were-only-making-it-stronger'];b.location='city';
  roll(s,['claw','claw','1','2','3','1']);assert.equal(b.hp,8);assert.equal(a.hp,9);assert.equal(b.energy,1);act(s,'1',{type:'yield',leave:false});end(s);skip(s);
  b.cards=['armor-plating'];roll(s,['claw','1','2','3','1','2']);assert.equal(b.hp,8);end(s);skip(s);
  b.cards=['camouflage'];roll(s,['claw','claw','claw','1','2','3'],()=>.9);assert.equal(b.hp,8);
});

test('Wings and Super Jump answer a damage prompt',()=>{
  const s=room();const [a,b]=s.players;b.cards=['wings','super-jump'];b.energy=3;b.location='city';
  roll(s,['claw','claw','1','2','3','1']);assert.equal(s.prompt.kind,'react');assert.deepEqual(s.prompt.options,['wings','super-jump']);
  act(s,'1',{type:'react',use:'super-jump'});assert.equal(b.hp,9);assert.equal(b.energy,2);act(s,'1',{type:'yield',leave:false});end(s);skip(s);
  roll(s,['claw','claw','1','2','3','1']);act(s,'1',{type:'react',use:'wings'});assert.equal(b.hp,9);assert.equal(b.energy,0);
});

test('Throw a Tanker and Herbivore reward the turn\'s damage',()=>{
  const s=room();const [a,b]=s.players;a.cards=['throw-a-tanker','herbivore'];b.location='city';roll(s,['claw','claw','claw','1','2','3']);
  act(s,'1',{type:'yield',leave:true});end(s);assert.equal(a.stars,1+2);skip(s);roll(s,quiet);end(s);assert.equal(a.stars,3+2+1);
});

// ---- Elimination cards.
test('Eater of the Dead, It Has a Child, Final Roar',()=>{
  const s=room(3);const [a,b]=s.players;a.cards=['eater-of-the-dead'];b.location='city';b.hp=1;b.cards=['it-has-a-child','jets'];b.stars=5;
  roll(s,['claw','claw','1','2','3','1']);
  assert.equal(s.prompt?.kind,'yield');act(s,'1',{type:'yield',leave:false});assert.equal(b.hp,10);assert.equal(b.stars,0);assert.deepEqual(b.cards,[]);assert.equal(a.stars,4);
  const t=room(2,{wickedSide:'green'});const y=t.players[1];y.tiles=['final-roar'];y.stars=16;y.hp=1;y.location='city';roll(t,['claw','1','2','3','1','2']);
  assert.equal(t.phase,'over');assert.deepEqual(t.winners,['1']);
});

test('Monster Sidekick returns at 10 health bound to its killer and shares the win',()=>{
  const s=room();const b=P(s,1);b.cards=['monster-sidekick'];b.hp=2;b.stars=6;b.location='city';roll(s,['claw','claw','1','2','3','1']);
  assert.equal(b.hp,10);assert.equal(b.stars,0);assert.equal(b.bond,'a');end(s);assert.equal(s.phase,'over');assert.deepEqual([...s.winners].sort(),['1','a']);
});

// ---- End of turn cards.
test('Energy Hoarder, Solar Powered, Rooting for the Underdog',()=>{
  const s=room();const [a,b]=s.players;a.cards=['energy-hoarder'];a.energy=13;skip(s);assert.equal(a.stars,2);skip(s);
  a.cards=['solar-powered','rooting-for-the-underdog'];a.energy=0;a.stars=0;b.stars=3;skip(s);assert.equal(a.energy,1);assert.equal(a.stars,1);
});

test('Metamorph sells keep cards at the end of the turn',()=>{
  const s=room();const a=P(s,0);a.cards=['metamorph','jets','camouflage'];roll(s,quiet);end(s);
  assert.equal(s.prompt.kind,'metamorph');act(s,'a',{type:'metamorph',ids:['jets','camouflage']});assert.deepEqual(a.cards,['metamorph']);assert.equal(a.energy,8);assert.equal(cur(s),'1');
});

test('Monster Batteries stores doubled energy and pays out 2 per turn',()=>{
  const s=room();const a=P(s,0);s.phase='buy';a.energy=5;market(s,'monster-batteries','heal','tanks');act(s,'a',{type:'buy',id:'monster-batteries'});
  assert.equal(s.prompt.kind,'batteries');assert.equal(s.prompt.max,3);act(s,'a',{type:'batteries',amount:1});assert.equal(a.energy,2);assert.equal(a.tokens['own:monster-batteries'],2);
  end(s);skip(s);assert.equal(a.energy,4);assert.ok(!a.cards.includes('monster-batteries'));
});

// ---- Market cards.
test('Made in a Lab peeks at the deck top; Parasitic Tentacles buys from monsters; News Team scores',()=>{
  const s=room();const [a,b]=s.players;a.cards=['made-in-a-lab','parasitic-tentacles','dedicated-news-team'];a.energy=20;b.cards=['jets'];
  roll(s,quiet);s.deck.push('corner-store');assert.equal(view(s,'a').labTop,'corner-store');assert.equal(view(s,'1').labTop,undefined);
  act(s,'a',{type:'buy',id:'corner-store',from:'deck'});assert.equal(a.stars,2);
  act(s,'a',{type:'buy',id:'jets',from:'1'});assert.ok(a.cards.includes('jets'));assert.deepEqual(b.cards,[]);assert.equal(b.energy,5);assert.equal(a.stars,3);
});

test('Opportunist buys a card the moment it is revealed',()=>{
  const s=room();const [a,b]=s.players;b.cards=['opportunist'];b.energy=10;s.phase='buy';a.energy=10;market(s,'heal','tanks','jets');s.deck.push('skyscraper');
  act(s,'a',{type:'buy',id:'heal'});assert.equal(s.prompt.kind,'opportunist');assert.equal(s.prompt.card,'skyscraper');assert.equal(waitingOn(s),'1');
  act(s,'1',{type:'opportunist',buy:true});assert.equal(b.stars,4);assert.equal(b.energy,4);
  assert.equal(s.prompt.kind,'opportunist');assert.notEqual(s.prompt.card,'skyscraper');act(s,'1',{type:'opportunist',buy:false});assert.equal(s.prompt,null);assert.equal(waitingOn(s),'a');
});

test('Mimic copies a card as if just bought and can change for 1 energy',()=>{
  const s=room();const [a,b]=s.players;b.cards=['even-bigger','extra-head'];s.phase='buy';a.energy=12;market(s,'mimic','heal','tanks');
  act(s,'a',{type:'buy',id:'mimic'});assert.equal(s.prompt.kind,'mimic');act(s,'a',{type:'mimic',owner:'1',card:'even-bigger'});
  assert.equal(view(s,'a').players[0].maxHp,12);assert.equal(a.hp,12);end(s);skip(s);
  act(s,'a',{type:'mimic',owner:'1',card:'extra-head'});assert.equal(a.energy,3);assert.equal(a.hp,10);assert.equal(view(s,'a').players[0].mimicActive,true);
});

test('Healing Ray heals another monster for energy',()=>{
  const s=room();const [a,b]=s.players;a.cards=['healing-ray'];b.hp=6;b.energy=3;roll(s,['heart','heart','1','2','3','1']);
  assert.equal(s.prompt.kind,'hearts');assert.deepEqual(s.prompt.healTargets,['1']);act(s,'a',{type:'hearts',heal:{'1':2}});assert.equal(b.hp,8);assert.equal(b.energy,0);assert.equal(a.energy,3);
});

test('Unstable DNA swaps with the monster taking Tokyo',()=>{
  const s=room();const [a,b]=s.players;a.cards=['spiked-tail'];b.cards=['unstable-dna'];b.location='city';roll(s,['claw','1','2','3','1','2']);
  act(s,'1',{type:'yield',leave:true});assert.equal(s.prompt.kind,'unstableDna');act(s,'1',{type:'unstableDna',card:'spiked-tail'});
  assert.deepEqual(a.cards,['unstable-dna']);assert.deepEqual(b.cards,['spiked-tail']);
});

test('Rapid Healing and Sleep Walker work outside your turn',()=>{
  const s=room();const b=P(s,1);b.cards=['rapid-healing','sleep-walker'];b.energy=5;b.hp=7;
  act(s,'1',{type:'rapidHeal'});assert.equal(b.hp,8);act(s,'1',{type:'sleepWalker'});assert.equal(b.stars,1);assert.equal(b.energy,0);
});

// ---- Wickedness tiles, orange side.
test('orange level 3 tiles: Devious, Eternal, Tireless, Skulking',()=>{
  const s=room();const a=P(s,0);a.tiles=['devious','eternal','tireless'];a.hp=8;skip(s);skip(s);
  assert.equal(view(s,'a').rollsMax,4);assert.equal(a.hp,9);assert.equal(a.energy,1);
  a.tiles=['skulking'];roll(s,['1','1','1','2','3','2']);assert.equal(a.stars,2);
});

test('orange level 6 tiles: Full Regeneration, Evil Lair, Cyberbrain, Widespread Panic',()=>{
  const s=room();P(s,0).hp=4;claim(s,6,'full-regeneration');assert.equal(P(s,0).hp,12);assert.equal(view(s,'a').players[0].maxHp,12);
  const t=room();t.players[1].stars=6;claim(t,6,'widespread-panic');assert.equal(t.players[1].stars,2);assert.deepEqual(t.players[0].tiles,[]);assert.ok(t.players[0].claimed.includes(6));
  const u=room();u.players[0].tiles=['evil-lair','cyberbrain'];assert.equal(view(u,'a').prices['jets'],4);skip(u);skip(u);assert.equal(u.dice.length,7);
});

test('orange level 10 tiles: Skybeam, Antimatter Beam',()=>{
  const s=room();const [a,b]=s.players;a.tiles=['skybeam','antimatter-beam'];a.hp=4;b.location='city';roll(s,['energy','energy','heart','heart','claw','claw']);
  assert.equal(a.energy,4);assert.equal(a.hp,8);assert.equal(b.hp,6);
});

// ---- Wickedness tiles, green side.
test('green level 3 tiles: Underdog, Barbs, Poison Spit (Final Roar is covered above)',()=>{
  const s=room(2,{wickedSide:'green'});const [a,b]=s.players;a.tiles=['underdog','barbs','poison-spit'];b.stars=5;b.location='city';
  roll(s,['claw','claw','1','2','3','1']);assert.equal(b.hp,7);assert.equal(b.stars,4);assert.equal(a.stars,1);assert.equal(b.poison,1);
  act(s,'1',{type:'yield',leave:false});s.phase='buy';a.energy=3;market(s,'fire-blast','heal','tanks');act(s,'a',{type:'buy',id:'fire-blast'});assert.equal(b.poison,1);
});

test('green level 6 tiles: Have It All!, Sonic Boomer, Fluxling, Defender of Tokyo',()=>{
  const s=room(2,{wickedSide:'green'});const a=P(s,0);a.cards=['jets','wings'];claim(s,6,'have-it-all');assert.equal(a.stars,2+2);
  a.energy=3;market(s,'heal','tanks','jets');act(s,'a',{type:'buy',id:'heal'});assert.equal(a.stars,5);
  const t=room(2,{wickedSide:'green'});t.players[1].cards=['extra-head'];claim(t,6,'fluxling');assert.equal(t.prompt.kind,'fluxling');
  act(t,'a',{type:'fluxling',owner:'1',card:'extra-head'});end(t);skip(t);assert.equal(t.dice.length,7);
  const u=room(2,{wickedSide:'green'});u.players[0].tiles=['sonic-boomer','defender-of-tokyo'];u.players[1].stars=3;roll(u,['claw','1','2','3','1','2']);
  assert.equal(u.players[1].stars,2);end(u);skip(u);assert.equal(u.players[0].stars,1+2+1);assert.equal(u.players[1].stars,1);
});

test('green level 10 tiles: Starburst, Final Push',()=>{
  const s=room(2,{wickedSide:'green'});claim(s,10,'starburst');assert.equal(P(s,0).energy,12);assert.deepEqual(P(s,0).tiles,[]);
  const t=room(2,{wickedSide:'green'});P(t,0).hp=5;claim(t,10,'final-push');assert.equal(P(t,0).hp,7);assert.equal(P(t,0).energy,2);end(t);assert.equal(cur(t),'a');
});

test('result is null until the game ends, then puts the winner first and everyone else second',()=>{
  const s=room(3);
  assert.equal(result(s),null);
  skip(s);
  assert.equal(result(s),null);
  P(s,s.turn).stars=20;
  const winner=cur(s);
  skip(s);
  assert.equal(s.phase,'over');
  const r=result(s);
  assert.equal(r.kind,'versus');assert.equal(r.mode,null);
  assert.deepEqual(r.sides.map(x=>x.players[0]).sort(),s.players.map(p=>p.id).sort());
  assert.deepEqual(r.sides.filter(x=>x.place===1).map(x=>x.players[0]),[winner]);
  assert.ok(r.sides.filter(x=>x.players[0]!==winner).every(x=>x.place===2));
});

test('result: a sidekick pair that wins together both take first',()=>{
  const s=room(3);
  const [a,b]=[P(s,s.turn),P(s,(s.turn+1)%3)];
  a.bond=b.id;P(s,(s.turn+2)%3).hp=0;a.stars=20;
  skip(s);
  assert.equal(s.phase,'over');
  assert.deepEqual(result(s).sides.filter(x=>x.place===1).map(x=>x.players[0]).sort(),[a.id,b.id].sort());
});
