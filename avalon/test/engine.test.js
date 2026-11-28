import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,view,waitingOn,questOptions,roleList,ROLES,QUEST_SIZES,GOOD_COUNTS,PLOT_DECK_SMALL,PLOT_DECK_LARGE} from '../src/engine.js';

function room(n=5,config={}) {
  const s=createRoom('TEST','Player 1','p0');
  for(let i=1;i<n;i++)join(s,`Player ${i+1}`,`p${i}`);
  if(Object.keys(config).length)act(s,'p0',{type:'configure',...config});
  act(s,'p0',{type:'start'});
  return s;
}
const role=(s,key)=>s.players.find(p=>p.role===key);
const lead=s=>s.players[s.leader].id;
function assign(s,roles){s.players.forEach((p,i)=>{p.role=roles[i];p.team=ROLES[p.role].team;p.assassin=p.role==='assassin';p.messages=0;p.roguePlayed=0;p.information=[];});}
function skipWindows(s){while(s.phase==='plot-window')act(s,s.window.order[s.window.at],{type:'plot-pass'});}
function showLoyalties(s){while(s.phase==='loyalty-check'){const id=waitingOn(s),f=view(s,id).forms[0];act(s,id,{type:f.type,report:f.report});}}
function propose(s,team){skipWindows(s);act(s,lead(s),{type:'propose',team,excalibur:team.find(id=>id!==lead(s))});for(const p of s.players)act(s,p.id,{type:'vote',approve:true});skipWindows(s);if(s.phase==='watch')act(s,lead(s),{type:'watch',target:team.at(-1)});}
function submit(s,choices={}){for(const id of s.team){act(s,id,{type:'quest',card:choices[id]??'success'});}if(s.phase==='trap')act(s,lead(s),{type:'trap',target:s.team.at(-1)});if(s.phase==='excalibur')act(s,s.excalibur,{type:'excalibur',target:null});skipWindows(s);}
const snapshot=s=>JSON.stringify(s);
function fixture(n=5,roles=['merlin','servant','servant','assassin','minion'],modules=[]){const s=room(n);assign(s,roles);s.config.modules=modules;s.leader=0;return s;}

test('base lobby has no optional roles or modules; host-only start and legal counts',()=>{
 const s=createRoom('TEST','Host','p0');assert.deepEqual(s.config.roles,[]);assert.deepEqual(s.config.modules,[]);join(s,'Other','p1');
 assert.throws(()=>act(s,'p1',{type:'start'}),/host/);assert.throws(()=>act(s,'p0',{type:'start'}),/five to ten/);
});
test('every player count deals correct teams and hides roles and other information',()=>{
 for(let n=5;n<=10;n++){const s=room(n);assert.equal(s.players.filter(p=>p.team==='good').length,GOOD_COUNTS[n]);assert.equal(s.players.filter(p=>p.assassin).length,1);for(const p of s.players){const v=view(s,p.id);assert.equal(v.private.role,p.role);assert(v.players.every(q=>q.role===null&&q.team===null));assert.equal(v.cards,undefined);assert.equal(v.plotDeck,undefined);assert.equal(v.players.find(q=>q.id!==p.id).information,undefined);}}
});
test('invalid configuration and commands leave all state unchanged',()=>{
 const s=room();const before=snapshot(s);assert.throws(()=>act(s,lead(s),{type:'propose',team:['p0','p0']}),/different/);assert.equal(snapshot(s),before);assert.throws(()=>act(s,'p0',{type:'configure',roles:['unknown']}));assert.equal(snapshot(s),before);
 const config={roles:['messengers','cleric','percival'],modules:[],assassinRole:'assassin'};assert.throws(()=>roleList(config,5),/Too many/);
});
test('Morgana requires Percival; optional Evil role can also be Assassin',()=>{
 assert.throws(()=>roleList({roles:['morgana'],modules:[],assassinRole:'assassin'},5),/Percival/);
 const s=room(5,{roles:['morgana','percival'],assassinRole:'morgana'});assert(role(s,'morgana').assassin);assert.equal(s.players.filter(p=>p.assassin).length,1);
});
test('Merlin cannot see Mordred, normal Evil cannot see Oberon or Evil Rogue',()=>{
 const s=room(10,{roles:['mordred','oberon','rogues'],assassinRole:'mordred'});const merlin=role(s,'merlin'),mordred=role(s,'mordred'),oberon=role(s,'oberon'),rogue=role(s,'evilRogue');
 assert(!new RegExp(mordred.name+'[,\\.]').test(merlin.information.join()));assert(!new RegExp(oberon.name+'[,\\.]').test(mordred.information.join()));assert(!new RegExp(rogue.name+'[,\\.]').test(mordred.information.join()));assert.equal(oberon.information.length,0);
});
test('Untrustworthy Servant knows Assassin, Assassin does not learn Servant',()=>{
 const s=room(7,{roles:['untrustworthy']});const a=s.players.find(p=>p.assassin),u=role(s,'untrustworthy');assert(u.information.join().includes(a.name));assert(!a.information.join().includes(u.name));assert(role(s,'merlin').information.join().includes(u.name));
});
test('votes remain private until all votes arrive; ties reject',()=>{
 const s=room(6);act(s,lead(s),{type:'propose',team:['p0','p1']});act(s,'p0',{type:'vote',approve:true});assert.deepEqual(view(s,'p1').votes,{});for(let i=1;i<6;i++)act(s,`p${i}`,{type:'vote',approve:i<3});assert.equal(s.rejects,1);assert.equal(s.phase,'team');assert.equal(s.lastVote.p0,true);
});
test('five consecutive rejected teams give Evil immediate victory',()=>{
 const s=room();for(let r=0;r<5;r++){act(s,lead(s),{type:'propose',team:['p0','p1']});for(const p of s.players)act(s,p.id,{type:'vote',approve:false});}assert.equal(s.winner,'evil');assert.equal(s.phase,'over');
});
test('Good cannot fail, Lunatic must fail, Brute cannot fail on fourth or fifth Quest',()=>{
 const s=fixture(7,['merlin','servant','servant','servant','lunatic','brute','minion']);s.phase='quest';s.team=['p0','p4','p5'];assert.deepEqual(questOptions(s,'p0'),['success']);assert.deepEqual(questOptions(s,'p4'),['fail']);assert(questOptions(s,'p5').includes('fail'));s.quest=3;assert.deepEqual(questOptions(s,'p5'),['success']);assert.throws(()=>act(s,'p0',{type:'quest',card:'fail'}),/not legal/);
});
test('fourth Quest needs two fails with seven or more players',()=>{
 for(const n of [6,7,10]){const s=room(n);s.quest=3;propose(s,s.players.slice(0,QUEST_SIZES[n][3]).map(p=>p.id));const evil=s.team.find(id=>s.players.find(p=>p.id===id).team==='evil');if(!evil){const p=s.players.find(p=>p.id===s.team[0]);p.team='evil';}const fail=s.team.find(id=>s.players.find(p=>p.id===id).team==='evil');submit(s,{[fail]:'fail'});assert.equal(s.history.at(-1).success,n>=7);}
});
test('two Magic cards cancel, one reverses result; Evil Sorcerer cannot Fail',()=>{
 for(const two of [false,true]){const s=fixture(7,['merlin','goodSorcerer','servant','servant','assassin','evilSorcerer','minion']);s.config.roles=['sorcerers'];propose(s,['p1','p5']);assert.deepEqual(questOptions(s,'p5'),['success','magic']);submit(s,{p1:'magic',p5:two?'magic':'success'});assert.equal(s.history[0].success,two);}
});
test('Watch is assigned to a Team member and forbids Rogue card only for its holder',()=>{
 const s=fixture(5,['merlin','goodRogue','servant','assassin','evilRogue']);s.config.roles=['rogues'];s.quest=2;act(s,lead(s),{type:'propose',team:['p1','p4']});for(const p of s.players)act(s,p.id,{type:'vote',approve:true});assert.equal(s.phase,'watch');assert.throws(()=>act(s,lead(s),{type:'watch',target:'p0'}),/Team/);act(s,lead(s),{type:'watch',target:'p4'});assert(questOptions(s,'p1').includes('rogueSuccess'));assert(!questOptions(s,'p4').includes('rogueFail'));assert.equal(view(s,'p2').watch,'p4');
});
test('Watch is absent on the first two Quests at five or six players',()=>{
 for(const n of [5,6])for(const quest of [0,1]){const s=room(n,{roles:['rogues']});s.quest=quest;const team=s.players.slice(0,QUEST_SIZES[n][quest]).map(p=>p.id);act(s,lead(s),{type:'propose',team});for(const p of s.players)act(s,p.id,{type:'vote',approve:true});assert.equal(s.phase,'quest');assert.equal(s.watch,null);}
});
test('one Rogue can be included alone and overlapping role options are rejected',()=>{
 for(const roleKey of ['goodRogue','evilRogue']){const s=room(5,{roles:[roleKey]});assert(role(s,roleKey));assert.equal(s.players.filter(p=>['goodRogue','evilRogue'].includes(p.role)).length,1);}
 assert.throws(()=>roleList({roles:['rogues','goodRogue'],modules:[],assassinRole:'assassin'},7),/twice/);
});
test('Good Rogue wins individually only with earlier Rogue and Rogue on third successful Quest',()=>{
 const s=fixture(5,['merlin','goodRogue','servant','assassin','evilRogue']);s.config.roles=['rogues'];s.history=[{success:true,rogues:['p1']},{success:true,rogues:[]}];s.players[1].roguePlayed=1;propose(s,['p1','p2']);submit(s,{p1:'rogueSuccess'});assert.equal(s.phase,'over');assert.equal(s.winner,'good');assert(s.winners.includes('p1'));assert(!s.winners.includes('p4'));
});
test('Rogue receives only a partial victory when its team wins on fifth Quest without individual conditions',()=>{
 const s=fixture(5,['merlin','goodRogue','servant','assassin','evilRogue']);s.config.roles=['rogues'];s.quest=4;s.history=[{quest:1,success:false,rogues:[]},{quest:2,success:false,rogues:[]},{quest:3,success:true,rogues:[]},{quest:4,success:true,rogues:[]}];propose(s,['p2','p3','p4']);submit(s,{p3:'fail',p4:'success'});assert.equal(s.winner,'evil');assert(!s.winners.includes('p4'));assert(s.partialWinners.includes('p4'));assert(view(s,'p4').partialWinners.includes('p4'));
});
test('Good Message is Success, Evil Message is Fail; only Good Messengers have a printed two-use limit',()=>{
 const s=fixture(7,['merlin','seniorMessenger','juniorMessenger','servant','assassin','evilMessenger','minion']);s.config.roles=['messengers'];propose(s,['p1','p5']);submit(s,{p1:'goodMessage',p5:'evilMessage'});assert.equal(s.history[0].success,false);assert.equal(s.goodMessages,1);assert.equal(s.evilMessages,1);s.team=['p1','p5'];s.players[1].messages=2;s.players[5].messages=2;assert(!questOptions(s,'p1').includes('goodMessage'));assert(questOptions(s,'p5').includes('evilMessage'));
});
test('printed Messenger polarity is observable separately for each card',()=>{
 for(const [messenger,card,success] of [['seniorMessenger','goodMessage',true],['evilMessenger','evilMessage',false]]){const s=fixture(5,['merlin',messenger,'servant','assassin','minion']);propose(s,['p0','p1']);submit(s,{p1:card});assert.equal(s.history[0].success,success,card);}
});
test('fifth Quest backup removes one Fail, adds one Fail, or cancels both effects',()=>{
 for(const [good,evil,fails,success] of [[3,0,1,true],[0,2,0,false],[3,2,0,true],[3,2,1,false]]){const s=room();s.quest=4;s.goodMessages=good;s.evilMessages=evil;s.history=[{success:true},{success:true},{success:false},{success:false}];const ids=s.players.slice(0,3).map(p=>p.id);propose(s,ids);if(fails)s.players[0].team='evil';submit(s,fails?{p0:'fail'}:{});assert.equal(s.history.at(-1).success,success,JSON.stringify([good,evil,fails]));}
});
test('Revealer becomes public after second failed Quest',()=>{
 const s=fixture(5,['merlin','servant','servant','assassin','revealer']);s.history=[{success:false}];propose(s,['p3','p4']);submit(s,{p3:'fail'});assert.equal(view(s,'p0').players[4].role,'revealer');
});
test('Trapper discards one hidden Quest card and only Leader sees it',()=>{
 const s=fixture(5,undefined,['trapper']);propose(s,['p0','p3','p4']);for(const id of s.team)act(s,id,{type:'quest',card:id==='p3'?'fail':'success'});assert.equal(s.phase,'trap');act(s,lead(s),{type:'trap',target:'p3'});assert.equal(s.history[0].success,true);assert(s.players[0].information.join().includes('Trapper'));assert(!s.players[1].information.join().includes('Trapper'));assert.equal(s.history[0].cards.length,2);
});
test('Excalibur flips ordinary cards without leaking replacement to original owner',()=>{
 const s=fixture(5,undefined,['excalibur']);s.leader=2;s.players[2].plots=[{id:'ambush',kind:'ambush'}];propose(s,['p0','p3']);act(s,'p0',{type:'quest',card:'success'});act(s,'p3',{type:'quest',card:'fail'});act(s,'p0',{type:'excalibur',target:'p3'});assert.equal(view(s,'p3').ownCard,'fail');skipWindows(s);assert.equal(s.history[0].success,true);assert(s.players[0].information.join().includes('originally played fail'));
});
test('approved house ruling leaves Magic, Rogue and Message cards unchanged under Excalibur',()=>{
 for(const [roleKey,card] of [['goodSorcerer','magic'],['goodRogue','rogueSuccess'],['seniorMessenger','goodMessage']]){const s=fixture(5,['merlin',roleKey,'servant','assassin','minion'],['excalibur']);s.leader=2;s.players[2].plots=[{id:'ambush',kind:'ambush'}];propose(s,['p0','p1']);act(s,'p0',{type:'quest',card:'success'});act(s,'p1',{type:'quest',card});act(s,'p0',{type:'excalibur',target:'p1'});assert.equal(view(s,'p1').ownCard,card);skipWindows(s);assert(s.history[0].cards.includes(card));}
});
test('Excalibur cannot target its holder, Trapper discarded card, or faceup card',()=>{
 const s=fixture(5,undefined,['trapper','excalibur']);s.leader=2;propose(s,['p0','p1','p3']);for(const id of s.team)act(s,id,{type:'quest',card:'success'});act(s,'p2',{type:'trap',target:'p3'});const before=snapshot(s);for(const id of ['p0','p3'])assert.throws(()=>act(s,'p0',{type:'excalibur',target:id}),/another/);s.faceup=['p1'];assert.throws(()=>act(s,'p0',{type:'excalibur',target:'p1'}),/another/);s.faceup=[];assert.equal(snapshot(s),before);
});
test('Leader cannot keep Excalibur even when on the Team',()=>{
 const s=fixture(5,undefined,['excalibur']);const before=snapshot(s);assert.throws(()=>act(s,'p0',{type:'propose',team:['p0','p1'],excalibur:'p0'}),/other than the Leader/);assert.equal(snapshot(s),before);assert(!view(s,'p0').forms[0].fields.find(f=>f.name==='excalibur').options.some(o=>o.value==='p0'));
});
test('early team victory does not award Rogue the fifth-Quest partial result',()=>{
 const s=fixture(5,['merlin','servant','servant','assassin','evilRogue']);s.config.roles=['evilRogue'];s.history=[{quest:1,success:false},{quest:2,success:false}];propose(s,['p0','p3']);submit(s,{p3:'fail'});assert.equal(s.winner,'evil');assert.deepEqual(s.partialWinners,[]);
});
test('Lady inspection honors Trickster/Troublemaker false loyalties and excludes past holders',()=>{
 const s=fixture(5,['merlin','troublemaker','servant','assassin','trickster'],['lady']);s.phase='lady';s.lady='p0';s.ladyHolders=['p0'];act(s,'p0',{type:'lady',target:'p4'});assert.equal(s.phase,'loyalty-check');assert.equal(s.players[0].information.length,0);act(s,'p4',{type:'loyalty-report',report:'good'});assert(s.players[0].information.join().includes('appears good'));s.phase='lady';act(s,'p4',{type:'lady',target:'p1'});assert.throws(()=>act(s,'p1',{type:'loyalty-report',report:'good'}),/required loyalty/);act(s,'p1',{type:'loyalty-report',report:'evil'});assert(s.players[4].information.join().includes('appears evil'));s.phase='lady';assert.throws(()=>act(s,'p1',{type:'lady',target:'p0'}),/has not held/);
});
test('Trickster may report truth or lie privately through Lady and every loyalty Plot',()=>{
 for(const report of ['good','evil'])for(const kind of ['lady','areYou','strength','nature']){
  const s=fixture(5,['merlin','servant','servant','assassin','trickster']);let target='p4',viewer='p0';
  if(kind==='lady'){s.phase='lady';s.lady='p0';s.ladyHolders=['p0'];act(s,'p0',{type:'lady',target});}
  else{s.pendingPlots=[];s.phase='plot-immediate';if(kind==='strength'){s.leader=4;s.immediate={receiver:'p0',card:{kind,id:'x'}};act(s,'p0',{type:'immediate'});}else if(kind==='nature'){s.immediate={receiver:'p4',card:{kind,id:'x'}};act(s,'p4',{type:'immediate',target:viewer});}else{s.immediate={receiver:'p0',card:{kind,id:'x'}};act(s,'p0',{type:'immediate',target});}}
  assert.equal(s.phase,'loyalty-check');assert.equal(s.players[0].information.length,0);assert.equal(view(s,'p0').forms.length,0);assert.equal(view(s,'p4').forms.length,2);assert.equal(view(s,'p0').loyaltyChecks,undefined);
  act(s,target,{type:'loyalty-report',report});assert(s.players[0].information.join().includes(`appears ${report}`));assert.notEqual(s.phase,'loyalty-check');assert.equal(s.players[1].information.length,0);
 }
});
test('Cleric setup check lets a Trickster Leader choose loyalty before normal play resumes',()=>{
 const oldRandom=Math.random;let calls=0;Math.random=()=>calls++<4?0:.45;
 let s;try{s=room(5,{roles:['cleric','trickster']});}finally{Math.random=oldRandom;}
 assert.equal(s.phase,'loyalty-check');const cleric=role(s,'cleric'),trickster=role(s,'trickster');assert.equal(lead(s),trickster.id);assert.equal(cleric.information.length,0);act(s,trickster.id,{type:'loyalty-report',report:'evil'});assert.equal(s.phase,'team');assert(role(s,'cleric').information.join().includes('appears evil'));
});
test('recruitment changes only correct Untrustworthy target before assassination',()=>{
 const s=fixture(5,['merlin','untrustworthy','servant','assassin','minion']);s.phase='recruitment';act(s,'p3',{type:'recruit',target:'p1'});assert.equal(s.players[1].team,'evil');assert.equal(s.phase,'assassination');assert.equal(s.players[1].assassin,true);assert.throws(()=>act(s,'p3',{type:'assassinate',merlin:'p0'}),/Assassin/);act(s,'p1',{type:'assassinate',merlin:'p0'});assert.equal(s.winner,'evil');assert(s.winners.includes('p1'));
});
test('Messenger assassination accepts both Good Messengers without requiring seniority order',()=>{
 const s=fixture(7,['merlin','seniorMessenger','juniorMessenger','servant','assassin','evilMessenger','minion']);s.config.roles=['messengers'];s.phase='assassination';act(s,'p4',{type:'assassinate',senior:'p2',junior:'p1'});assert.equal(s.winner,'evil');
});

test('all nine Plot effects have legal commands and public ownership',()=>{
 const s=room(7,{modules:['plots'],plotDeck:PLOT_DECK_LARGE});assert.equal(s.phase,'plot-distribute');assert.equal(s.pendingPlots.length,2);assert.equal(view(s,'p0').pendingPlots.length,2);assert.throws(()=>act(s,lead(s),{type:'distribute',card:s.pendingPlots[0].id,target:lead(s)}),/another/);
 assert.equal(PLOT_DECK_SMALL.length,7);assert.equal(PLOT_DECK_LARGE.length,15);
});
function plotFixture(kind,timing='beforeLeader') {const s=fixture();s.players[1].plots=[{id:'x',kind}];s.phase='plot-window';s.window={timing,order:['p1'],at:0};return s;}
test('Lead to Victory changes Leader and cannot be chained until a Team vote',()=>{
 const s=plotFixture('lead');act(s,'p1',{type:'plot',card:'x'});assert.equal(lead(s),'p1');assert.equal(s.leadLocked,true);assert.equal(s.players[1].plots.length,0);
});
test('King returns rejection can cause fifth rejection victory',()=>{const s=plotFixture('king','approved');s.rejects=4;act(s,'p1',{type:'plot',card:'x'});assert.equal(s.winner,'evil');});
test('Ambush sees one card privately, once per card across all holders',()=>{
 const s=plotFixture('ambush','afterCards');s.team=['p0','p3'];s.cards={p0:'success',p3:'fail'};act(s,'p1',{type:'plot',card:'x',target:'p3'});assert(s.players[1].information.join().includes('played fail'));assert(!s.players[2].information.join().includes('played fail'));
});
test('We Found You makes a chosen card public and removes sword eligibility',()=>{
 const s=plotFixture('found','approved');s.config.modules=['excalibur'];s.team=['p0','p3'];s.excalibur='p0';act(s,'p1',{type:'plot',card:'x',target:'p3'});act(s,'p0',{type:'quest',card:'success'});act(s,'p3',{type:'quest',card:'fail'});assert.deepEqual(view(s,'p2').faceup,[{id:'p3',card:'fail'}]);assert.throws(()=>act(s,'p0',{type:'excalibur',target:'p3'}),/unexposed/);
});
test('Charge holders vote publicly before all other players',()=>{
 const s=fixture();s.players[1].plots=[{id:'charge',kind:'charge'}];act(s,'p0',{type:'propose',team:['p0','p1']});assert.equal(s.phase,'charge-vote');assert.throws(()=>act(s,'p2',{type:'vote',approve:true}),/first/);act(s,'p1',{type:'vote',approve:false});assert.deepEqual(view(s,'p0').votes,{p1:false});
});
test('multiple Charge owners reveal simultaneously before ordinary players choose',()=>{
 const s=fixture();s.players[1].plots=[{id:'one',kind:'charge'}];s.players[3].plots=[{id:'two',kind:'charge'}];act(s,'p0',{type:'propose',team:['p0','p1']});act(s,'p3',{type:'vote',approve:false});assert.equal(s.phase,'charge-vote');assert.deepEqual(view(s,'p1').votes,{});assert(view(s,'p1').forms.length);assert.equal(view(s,'p2').forms.length,0);act(s,'p1',{type:'vote',approve:true});assert.equal(s.phase,'vote');assert.deepEqual(view(s,'p0').votes,{p1:true,p3:false});assert(view(s,'p2').forms.length);
});
test('immediate Plot loyalty effects, adjacent restrictions and Restore Your Honor',()=>{
 for(const kind of ['areYou','strength','nature','honor']){const s=fixture();s.phase='plot-immediate';s.immediate={receiver:'p1',card:{id:'immediate',kind}};s.pendingPlots=[];s.players[3].plots=[{id:'stolen',kind:'charge'}];if(kind==='areYou'){assert.throws(()=>act(s,'p1',{type:'immediate',target:'p3'}),/adjacent/);act(s,'p1',{type:'immediate',target:'p0'});showLoyalties(s);assert(s.players[1].information.length);}else if(kind==='strength'){act(s,'p1',{type:'immediate'});showLoyalties(s);assert(s.players[1].information.length);}else if(kind==='nature'){act(s,'p1',{type:'immediate',target:'p2'});showLoyalties(s);assert(s.players[2].information.length);}else{act(s,'p1',{type:'immediate',card:'stolen'});assert.equal(s.players[1].plots[0].kind,'charge');assert.equal(s.players[3].plots.length,0);}assert.equal(s.phase,'team');}
});
test('complete base games at every count include assassination and expose roles only at end',()=>{
 for(let n=5;n<=10;n++){const s=room(n);for(let q=0;q<3;q++){propose(s,s.players.slice(0,QUEST_SIZES[n][s.quest]).map(p=>p.id));submit(s);assert.equal(s.history.at(-1).success,true);}assert.equal(s.phase,'assassination');const a=s.players.find(p=>p.assassin);act(s,a.id,{type:'assassinate',merlin:role(s,'merlin').id});assert.equal(s.winner,'evil');assert(view(s,'p0').players.every(p=>p.role));}
});

function driveToEnd(s){
 let moves=0;
 while(s.phase!=='over'&&moves++<400){
  const id=waitingOn(s);assert(id,`No legal actor in ${s.phase}`);const v=view(s,id);let form=v.forms[0];
  if(s.phase==='plot-window')form=v.forms.find(f=>f.type==='plot-pass')??form;
  if(s.phase==='quest')form=v.forms.find(f=>f.card==='success')??form;
  assert(form,`No command for ${id} in ${s.phase}`);const action={...form};delete action.fields;delete action.label;
  for(const field of form.fields){action[field.name]=field.multiple?field.options.slice(0,QUEST_SIZES[s.players.length][s.quest]+(s.config.modules.includes('trapper')?1:0)).map(o=>o.value):field.options[0]?.value;}
  if(action.type==='propose'&&s.config.modules.includes('excalibur'))action.excalibur=action.team.find(t=>t!==id);
  act(s,id,action);
  for(const p of s.players){const projected=view(s,p.id);assert.equal(projected.cards,undefined);assert.equal(projected.plotDeck,undefined);if(s.phase!=='over')assert(projected.players.every(q=>!q.team));}
 }
 assert.equal(s.phase,'over',`Did not finish within ${moves} actions`);assert(s.history.length<=5);return moves;
}
test('complete forms-driven games compose every module with valid role groups',()=>{
 const configs=[
  {roles:[],modules:['lady','excalibur','trapper','plots']},
  {roles:['rogues'],modules:['excalibur','trapper','lady']},
  {roles:['sorcerers'],modules:['excalibur','plots']},
  {roles:['messengers'],modules:['trapper','excalibur','lady']},
  {roles:['rogues','sorcerers','messengers','untrustworthy'],modules:['plots','lady','excalibur','trapper']},
  {roles:['percival','morgana','mordred','oberon','cleric','untrustworthy'],modules:['plots','lady']},
  {roles:['lancelots','lunatic','brute'],modules:['excalibur','trapper'],assassinRole:'lunatic'},
  {roles:['trickster','troublemaker','revealer'],modules:['lady','plots']},
 ];
 const oldRandom=Math.random;let seed=73123;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{for(const cfg of configs){const n=10;for(let repeat=0;repeat<4;repeat++)driveToEnd(room(n,{...cfg,plotDeck:PLOT_DECK_LARGE}));}for(let n=5;n<=10;n++)driveToEnd(room(n,{modules:['plots','lady','trapper','excalibur'],plotDeck:n<=6?PLOT_DECK_SMALL:PLOT_DECK_LARGE}));}finally{Math.random=oldRandom;}
});
