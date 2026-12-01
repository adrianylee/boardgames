export const QUEST_SIZES={5:[2,3,2,3,3],6:[2,3,4,3,4],7:[2,3,3,4,4],8:[3,4,4,5,5],9:[3,4,4,5,5],10:[3,4,4,5,5]};
export const GOOD_COUNTS={5:3,6:4,7:4,8:5,9:6,10:6};
export const ROLES={
 servant:{name:'Loyal Servant',team:'good'},minion:{name:'Minion of Mordred',team:'evil'},
 merlin:{name:'Merlin',team:'good'},assassin:{name:'Assassin',team:'evil'},percival:{name:'Percival',team:'good'},
 mordred:{name:'Mordred',team:'evil'},oberon:{name:'Oberon',team:'evil'},morgana:{name:'Morgana',team:'evil'},
 goodLancelot:{name:'Good Lancelot',team:'good'},evilLancelot:{name:'Evil Lancelot',team:'evil'},
 lunatic:{name:'Lunatic',team:'evil'},brute:{name:'Brute',team:'evil'},revealer:{name:'Revealer',team:'evil'},
 cleric:{name:'Cleric',team:'good'},trickster:{name:'Trickster',team:'evil'},troublemaker:{name:'Troublemaker',team:'good'},
 goodRogue:{name:'Good Rogue',team:'good'},evilRogue:{name:'Evil Rogue',team:'evil'},
 goodSorcerer:{name:'Good Sorcerer',team:'good'},evilSorcerer:{name:'Evil Sorcerer',team:'evil'},
 seniorMessenger:{name:'Senior Messenger',team:'good'},juniorMessenger:{name:'Junior Messenger',team:'good'},evilMessenger:{name:'Evil Messenger',team:'evil'},
 untrustworthy:{name:'Untrustworthy Servant',team:'good'},
};
export const ROLE_OPTIONS=[
 ...['percival','mordred','oberon','morgana'].map(id=>({id,name:ROLES[id].name,roles:[id]})),
 {id:'lancelots',name:'Lancelots',roles:['goodLancelot','evilLancelot']},
 ...['lunatic','brute','revealer','cleric','trickster','troublemaker','untrustworthy'].map(id=>({id,name:ROLES[id].name,roles:[id]})),
 {id:'rogues',name:'Both Rogues',roles:['goodRogue','evilRogue']},{id:'goodRogue',name:'Good Rogue only',roles:['goodRogue']},{id:'evilRogue',name:'Evil Rogue only',roles:['evilRogue']},{id:'sorcerers',name:'Sorcerers',roles:['goodSorcerer','evilSorcerer']},
 {id:'messengers',name:'Messengers',roles:['seniorMessenger','juniorMessenger','evilMessenger']},
];
export const MODULES=[{id:'lady',name:'Lady of the Lake'},{id:'excalibur',name:'Excalibur'},{id:'trapper',name:'Trapper'},{id:'plots',name:'Plot cards'}];
export const PLOTS={
 areYou:{name:'Are You the One?',timing:'immediate'},charge:{name:'Charge!',timing:'permanent'},strength:{name:'Show Your Strength',timing:'immediate'},nature:{name:'Show Your True Nature',timing:'immediate'},
 king:{name:'The King Returns',timing:'approved'},ambush:{name:'Ambush',timing:'afterCards'},lead:{name:'Lead to Victory',timing:'beforeLeader'},found:{name:'We Found You!',timing:'approved'},honor:{name:'Restore Your Honor',timing:'immediate'},
};
export const PLOT_DECK_SMALL=['lead','lead','ambush','ambush','king','honor','charge'];
export const PLOT_DECK_LARGE=[...PLOT_DECK_SMALL,'king','king','charge','nature','areYou','areYou','found','strength'];
const check=(ok,message)=>{if(!ok)throw Error(message);};
const copy=v=>structuredClone(v);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const player=(s,id)=>s.players.find(p=>p.id===id);
const has=(s,id)=>s.config.modules.includes(id);
const hasRogues=s=>s.config.roles.some(id=>['rogues','goodRogue','evilRogue'].includes(id));
const order=(s,first=s.leader)=>s.players.map((_,i)=>s.players[(first+i)%s.players.length].id);
const leader=s=>s.players[s.leader].id;
const log=(s,text)=>{s.log.push(text);if(s.log.length>100)s.log.shift();};
const inform=(s,id,text)=>{player(s,id).information.push(text);};
const loyalty=p=>p.role==='troublemaker'?'evil':p.team;
const inspect=(s,viewer,target,source)=>{check(player(s,target)&&viewer!==target,'Choose another player.');(s.loyaltyChecks??=[]).push({viewer,target,source});};
function activateLoyaltyCheck(s){if(s.loyaltyChecks?.length&&s.phase!=='loyalty-check'){s.loyaltyResume=s.phase;s.phase='loyalty-check';}}
const resultCount=(s,success)=>s.history.filter(h=>h.success===success).length;

export function createRoom(code,name,id){return {code,host:id,players:[{id,name}],phase:'lobby',config:{roles:[],modules:[],assassinRole:'assassin',plotDeck:[]},log:[]};}
export function join(s,name,id){
 check(s.phase==='lobby','This game has started.');check(s.players.length<10,'Avalon supports at most ten players.');
 check(typeof id==='string'&&!player(s,id),'Seat already exists.');check(typeof name==='string'&&name.trim().length>0&&name.length<=20,'Use a name of 1 to 20 characters.');
 s.players.push({id,name:name.trim()});
}
export function roleList(config,n,allowIncomplete=false){
 check(QUEST_SIZES[n],'Avalon needs five to ten players.');
 check(Array.isArray(config.roles)&&new Set(config.roles).size===config.roles.length,'Choose each role group once.');check(config.roles.every(id=>ROLE_OPTIONS.some(o=>o.id===id)),'Unknown role group.');
 check(Array.isArray(config.modules)&&new Set(config.modules).size===config.modules.length&&config.modules.every(id=>MODULES.some(m=>m.id===id)),'Unknown or duplicate module.');
 const selected=config.roles.flatMap(id=>ROLE_OPTIONS.find(o=>o.id===id).roles);
 check(new Set(selected).size===selected.length,'A character cannot be included twice. Choose both Rogues or individual Rogues, not both options.');
 if(selected.includes('morgana'))check(selected.includes('percival'),'Morgana requires Percival.');
 const assassinRole=config.assassinRole??'assassin';
 check(assassinRole==='assassin'||selected.includes(assassinRole)&&ROLES[assassinRole].team==='evil','Designate an included Evil character as Assassin.');
 const roles=['merlin',...(assassinRole==='assassin'?['assassin']:[]),...selected];
 const good=roles.filter(r=>ROLES[r].team==='good').length,evil=roles.length-good;
 check(good<=GOOD_COUNTS[n],`Too many Good characters: ${n} players allow ${GOOD_COUNTS[n]}.`);
 check(evil<=n-GOOD_COUNTS[n],`Too many Evil characters: ${n} players allow ${n-GOOD_COUNTS[n]}. Designate an optional Evil role as Assassin or remove roles.`);
 if(!allowIncomplete&&n===5&&selected.includes('percival'))check(selected.includes('mordred')||selected.includes('morgana'),'At five players, Percival requires Mordred or Morgana.');
 return [...roles,...Array(GOOD_COUNTS[n]-good).fill('servant'),...Array(n-GOOD_COUNTS[n]-evil).fill('minion')];
}
function start(s){
 const roles=shuffle(roleList(s.config,s.players.length));
 if(has(s,'plots')){const size=s.players.length<=6?7:15;check(s.config.plotDeck.length===size&&s.config.plotDeck.every(k=>PLOTS[k]),`Plot cards require a ${size}-card deck composition in lobby settings.`);}
 s.players.forEach((p,i)=>Object.assign(p,{role:roles[i],team:ROLES[roles[i]].team,assassin:roles[i]===s.config.assassinRole,information:[],plots:[],messages:0,roguePlayed:0,publicRole:null}));
 s.leader=Math.floor(Math.random()*s.players.length);s.initialLeader=s.leader;s.quest=0;s.rejects=0;s.history=[];s.team=[];s.votes={};s.cards={};s.window=null;s.log=[];s.goodMessages=0;s.evilMessages=0;s.leadLocked=false;s.loyaltyChecks=[];s.record=[];
 s.plotDeck=has(s,'plots')?shuffle(s.config.plotDeck.map((kind,i)=>({kind,id:`plot-${i}`}))):[];
 s.lady=has(s,'lady')?s.players[(s.leader+s.players.length-1)%s.players.length].id:null;s.ladyHolders=s.lady?[s.lady]:[];
 for(const p of s.players){
  if(p.role==='merlin')inform(s,p.id,'Merlin sees Evil: '+s.players.filter(q=>q.id!==p.id&&q.role!=='mordred'&&q.role!=='evilRogue'&&(q.team==='evil'||q.role==='untrustworthy')).map(q=>q.name).join(', ')+'.');
  if(p.team==='evil'&&!['oberon','evilRogue'].includes(p.role))inform(s,p.id,'Known Evil: '+s.players.filter(q=>q.id!==p.id&&q.team==='evil'&&!['oberon','evilRogue'].includes(q.role)).map(q=>q.name).join(', ')+'.');
  if(p.role==='percival')inform(s,p.id,'Merlin or Morgana: '+s.players.filter(q=>['merlin','morgana'].includes(q.role)).map(q=>q.name).join(', ')+'.');
  if(p.role==='cleric'&&p.id!==leader(s))inspect(s,p.id,leader(s),'Cleric');
  if(p.role==='untrustworthy'){const a=s.players.find(q=>q.assassin);inform(s,p.id,`Assassin: ${a.name}.`);}
  if(['goodLancelot','evilLancelot'].includes(p.role))inform(s,p.id,'Other Lancelot: '+s.players.find(q=>q.id!==p.id&&['goodLancelot','evilLancelot'].includes(q.role)).name+'.');
 }
 log(s,'The roles are dealt. Read your private information.');beginQuest(s);
}
function beginQuest(s){s.team=[];s.cards={};s.submittedCards={};s.votes={};s.faceup=[];s.ambushed=[];s.excalibur=null;s.trapped=null;s.pendingPlots=[];s.freshQuest=true;beginWindow(s,'beforeLeader');}
function afterLeaderWindow(s){
 if(s.freshQuest){s.freshQuest=false;const n=s.players.length<=6?1:s.players.length<=8?2:3;s.pendingPlots=has(s,'plots')?s.plotDeck.splice(0,n):[];}
 s.phase=s.pendingPlots.length?'plot-distribute':'team';
}
function beginWindow(s,timing){s.window={timing,order:order(s),at:0};s.phase='plot-window';advanceWindow(s);}
function applicablePlots(s,id){return player(s,id).plots.filter(c=>PLOTS[c.kind].timing===s.window.timing&&!(c.kind==='lead'&&s.leadLocked)&&!(c.kind==='ambush'&&s.team.every(t=>t===s.trapped||s.ambushed.includes(t)))&&!(c.kind==='found'&&s.team.every(t=>s.faceup.includes(t))));}
function advanceWindow(s){
 while(s.window.at<s.window.order.length&&!applicablePlots(s,s.window.order[s.window.at]).length)s.window.at++;
 if(s.window.at<s.window.order.length)return;
 const timing=s.window.timing;s.window=null;
 if(timing==='beforeLeader')afterLeaderWindow(s);else if(timing==='approved'){s.rejects=0;s.phase=hasRogues(s)&&!(s.players.length<=6&&s.quest<2)?'watch':'quest';}else resolveQuest(s);
}
function reject(s){
 s.rejects++;s.team=[];s.votes={};s.cards={};s.window=null;s.excalibur=null;s.faceup=[];
 log(s,`Team rejected (${s.rejects}/5).`);
 if(s.rejects>=5){finish(s,'evil','Five consecutive teams were rejected.');return;}
 s.leader=(s.leader+1)%s.players.length;beginWindow(s,'beforeLeader');
}
function finish(s,team,reason,rogue=null){s.phase='over';s.winner=team;s.reason=reason;s.window=null;s.winners=s.players.filter(p=>p.team===team&&(!['goodRogue','evilRogue'].includes(p.role)||p.id===rogue)).map(p=>p.id);s.partialWinners=s.players.filter(p=>s.history.some(h=>h.quest===5)&&p.team===team&&['goodRogue','evilRogue'].includes(p.role)&&p.id!==rogue).map(p=>p.id);log(s,reason);}
function victory(s){
 const successes=resultCount(s,true),fails=resultCount(s,false),last=s.history.at(-1);
 for(const p of s.players){if(['goodRogue','evilRogue'].includes(p.role)&&last.success===(p.team==='good')&&(p.team==='good'?successes:fails)>=3&&last.rogues.includes(p.id)&&p.roguePlayed>=2){finish(s,p.team,`${p.name} wins as the ${ROLES[p.role].name}.`,p.id);return true;}}
 if(fails>=3){finish(s,'evil','Three quests failed.');return true;}
 if(successes>=3){s.phase=s.players.some(p=>p.role==='untrustworthy'&&p.team==='good')?'recruitment':'assassination';return true;}
 return false;
}
export function questOptions(s,id){
 const p=player(s,id);if(!p||!s.team.includes(id))return [];
 let result=p.team==='good'?['success']:['success','fail'];
 if(p.role==='lunatic')result=['fail'];if(p.role==='brute'&&s.quest>=3)result=['success'];
 if(['goodSorcerer','evilSorcerer'].includes(p.role))result=['success','magic'];if(p.role==='untrustworthy')result=['success'];
 if(p.role==='goodRogue'&&s.watch!==id)result.push('rogueSuccess');if(p.role==='evilRogue'&&s.watch!==id)result.push('rogueFail');
 if(['seniorMessenger','juniorMessenger'].includes(p.role)&&p.messages<2)result.push('goodMessage');if(p.role==='evilMessenger')result.push('evilMessage');return result;
}
function afterCards(s){if(has(s,'trapper'))s.phase='trap';else afterTrap(s);}
function afterTrap(s){if(has(s,'excalibur'))s.phase='excalibur';else beginWindow(s,'afterCards');}
function resolveQuest(s){
 const active=s.team.filter(id=>id!==s.trapped),cards=active.map(id=>s.cards[id]);
 s.goodMessages+=cards.filter(c=>c==='goodMessage').length;s.evilMessages=Math.min(2,s.evilMessages+cards.filter(c=>c==='evilMessage').length);
 let fails=cards.filter(c=>['fail','rogueFail','evilMessage'].includes(c)).length;
 if(s.quest===4){const goodBackup=s.goodMessages>=3,evilBackup=s.evilMessages>=2;if(goodBackup&&!evilBackup)fails=Math.max(0,fails-1);if(evilBackup&&!goodBackup)fails++;}
 const threshold=s.players.length>=7&&s.quest===3?2:1,magic=cards.filter(c=>c==='magic').length;
 const success=(fails<threshold)!==(magic%2===1),rogues=active.filter(id=>['rogueSuccess','rogueFail'].includes(s.cards[id]));rogues.forEach(id=>player(s,id).roguePlayed++);
 s.history.push({quest:s.quest+1,team:[...s.team],success,cards:shuffle([...cards]),fails,threshold,magic,rogues});
 log(s,`Quest ${s.quest+1} ${success?'succeeded':'failed'}: ${fails} Fail, ${magic} Magic.`);
 if(resultCount(s,false)>=2)for(const p of s.players)if(p.role==='revealer')p.publicRole='revealer';
 if(victory(s))return;if(has(s,'lady')&&s.quest>=1&&s.quest<=3)s.phase='lady';else nextQuest(s);
}
function nextQuest(s){s.quest++;s.leader=(s.leader+1)%s.players.length;beginQuest(s);}
function immediate(s,receiver,card){s.immediate={receiver,card};s.phase='plot-immediate';if(card.kind==='honor'&&!s.players.some(p=>p.id!==receiver&&p.plots.length)){s.immediate=null;s.phase=s.pendingPlots.length?'plot-distribute':'team';}}
function apply(s,id,a){
 const p=player(s,id);check(p,'Seat not found.');check(a&&typeof a.type==='string','Choose an action.');
 if(a.type==='loyalty-report'){check(s.phase==='loyalty-check'&&s.loyaltyChecks[0].target===id,'Only the checked player shows loyalty.');check(['good','evil'].includes(a.report),'Choose Good or Evil.');check(p.role==='trickster'||a.report===loyalty(p),'Your role must show its required loyalty.');const request=s.loyaltyChecks.shift();inform(s,request.viewer,`${request.source}: ${p.name} appears ${a.report}.`);if(!s.loyaltyChecks.length){s.phase=s.loyaltyResume;delete s.loyaltyResume;}return;}
 if(a.type==='configure'){
  check(s.phase==='lobby'&&id===s.host,'Only the host can configure a waiting game.');
  const cfg={roles:a.roles??s.config.roles,modules:a.modules??s.config.modules,assassinRole:a.assassinRole??s.config.assassinRole,plotDeck:a.plotDeck??s.config.plotDeck};
  check(Array.isArray(cfg.plotDeck)&&cfg.plotDeck.every(k=>PLOTS[k]),'Unknown Plot card.');roleList(cfg,Math.max(5,s.players.length),s.players.length<5);s.config=copy(cfg);return;
 }
 if(a.type==='start'){check(s.phase==='lobby'&&id===s.host,'Only the host can start.');start(s);return;}
 if(a.type==='restart'){check(s.phase==='over'&&id===s.host,'Only the host can reopen a finished game.');const n=createRoom(s.code,p.name,id);n.players=s.players.map(({id,name,bot})=>bot?{id,name,bot}:{id,name});n.config=copy(s.config);Object.keys(s).forEach(k=>delete s[k]);Object.assign(s,n);return;}
 if(a.type==='distribute'){
  check(s.phase==='plot-distribute'&&id===leader(s),'The Leader distributes Plot cards.');const i=s.pendingPlots.findIndex(c=>c.id===a.card);check(i>=0,'Choose a drawn Plot card.');check(player(s,a.target)&&a.target!==id,'Give the card to another player.');
  const [card]=s.pendingPlots.splice(i,1);log(s,`${p.name} gives ${PLOTS[card.kind].name} to ${player(s,a.target).name}.`);
  if(PLOTS[card.kind].timing==='immediate')immediate(s,a.target,card);else {player(s,a.target).plots.push(card);s.phase=s.pendingPlots.length?'plot-distribute':'team';}return;
 }
 if(a.type==='immediate'){
  check(s.phase==='plot-immediate'&&s.immediate.receiver===id,'The recipient resolves this Plot card.');const kind=s.immediate.card.kind;
  if(kind==='areYou'){const i=s.players.findIndex(p=>p.id===id),adj=[s.players[(i+1)%s.players.length].id,s.players[(i+s.players.length-1)%s.players.length].id];check(a.target===null||adj.includes(a.target),'Check an adjacent player or skip.');if(a.target)inspect(s,id,a.target,PLOTS[kind].name);}
  else if(kind==='strength')inspect(s,id,leader(s),PLOTS[kind].name);
  else if(kind==='nature'){check(player(s,a.target)&&a.target!==id,'Choose who examines your loyalty.');inspect(s,a.target,id,PLOTS[kind].name);}
  else if(kind==='honor'){const owner=s.players.find(p=>p.id!==id&&p.plots.some(c=>c.id===a.card));check(owner,'Choose a held Plot card from another player.');const i=owner.plots.findIndex(c=>c.id===a.card);p.plots.push(owner.plots.splice(i,1)[0]);}
  s.immediate=null;s.phase=s.pendingPlots.length?'plot-distribute':'team';return;
 }
 if(a.type==='plot-pass'){check(s.phase==='plot-window'&&s.window.order[s.window.at]===id,'Wait for your Plot card opportunity.');s.window.at++;advanceWindow(s);return;}
 if(a.type==='plot'){
  check(s.phase==='plot-window'&&s.window.order[s.window.at]===id,'Wait for your Plot card opportunity.');const card=applicablePlots(s,id).find(c=>c.id===a.card);check(card,'This Plot card cannot be used now.');
  if(card.kind==='lead'){s.leader=s.players.findIndex(p=>p.id===id);s.leadLocked=true;}
  if(card.kind==='king'){p.plots=p.plots.filter(c=>c.id!==card.id);log(s,`${p.name} uses The King Returns.`);reject(s);return;}
  if(card.kind==='found'){check(s.team.includes(a.target)&&!s.faceup.includes(a.target),'Choose a Team member not already faceup.');s.faceup.push(a.target);}
  if(card.kind==='ambush'){check(s.team.includes(a.target)&&a.target!==s.trapped&&!s.ambushed.includes(a.target),'Choose an unexamined Quest card still on the Quest.');inform(s,id,`Ambush: ${player(s,a.target).name} played ${s.cards[a.target]}.`);s.ambushed.push(a.target);}
  p.plots=p.plots.filter(c=>c.id!==card.id);log(s,`${p.name} uses ${PLOTS[card.kind].name}.`);advanceWindow(s);return;
 }
 if(a.type==='propose'){
  check(s.phase==='team'&&id===leader(s),'Only the Leader proposes a Team.');const size=QUEST_SIZES[s.players.length][s.quest]+(has(s,'trapper')?1:0);
  check(Array.isArray(a.team)&&a.team.length===size&&new Set(a.team).size===size&&a.team.every(t=>player(s,t)),`Choose ${size} different Team members.`);
  if(has(s,'excalibur'))check(a.team.includes(a.excalibur)&&a.excalibur!==id,'Give Excalibur to a Team member other than the Leader.');s.team=[...a.team];s.excalibur=has(s,'excalibur')?a.excalibur:null;s.votes={};s.faceup=[];s.ambushed=[];s.chargeVotes={};
  s.chargeOwners=order(s).filter(id=>player(s,id).plots.some(c=>c.kind==='charge'));s.phase=s.chargeOwners.length?'charge-vote':'vote';log(s,`${p.name} proposes ${s.team.map(t=>player(s,t).name).join(', ')}.`);return;
 }
 if(a.type==='vote'){
  check(['charge-vote','vote'].includes(s.phase),'No Team vote is pending.');check(!(id in s.votes),'You have already voted.');check(typeof a.approve==='boolean','Choose approve or reject.');
  if(s.phase==='charge-vote')check(s.chargeOwners.includes(id),'Charge holders must vote first.');s.votes[id]=a.approve;
  if(s.phase==='charge-vote'&&s.chargeOwners.every(t=>t in s.votes)){s.chargeVotes=Object.fromEntries(s.chargeOwners.map(t=>[t,s.votes[t]]));s.phase='vote';}
  if(s.players.every(p=>p.id in s.votes)){s.lastVote=copy(s.votes);s.chargeVotes={};s.leadLocked=false;const approved=Object.values(s.votes).filter(Boolean).length>s.players.length/2;(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});(s.record??=[]).push({quest:s.quest,leader:leader(s),team:[...s.team],votes:copy(s.votes),approved,rejects:s.rejects});
   if(approved){log(s,'The Team is approved.');s.cards={};s.trapped=null;s.watch=null;beginWindow(s,'approved');}else reject(s);
  }return;
 }
 if(a.type==='watch'){check(s.phase==='watch'&&id===leader(s),'Only the Leader assigns the Watch.');check(s.team.includes(a.target),'Give the Watch to a Team member.');s.watch=a.target;s.phase='quest';log(s,`${p.name} gives the Watch to ${player(s,a.target).name}.`);return;}
 if(a.type==='quest'){
  check(s.phase==='quest'&&s.team.includes(id),'Only the approved Team submits Quest cards.');check(!(id in s.cards),'Your Quest card is already locked.');check(questOptions(s,id).includes(a.card),'That Quest card is not legal for your role.');s.cards[id]=a.card;s.submittedCards??={};s.submittedCards[id]=a.card;
  if(a.card==='goodMessage'||a.card==='evilMessage')p.messages++;if(s.team.every(t=>t in s.cards))afterCards(s);return;
 }
 if(a.type==='trap'){check(s.phase==='trap'&&id===leader(s),'Only the Leader sets a Quest card aside.');check(s.team.includes(a.target),'Choose a Team member.');s.trapped=a.target;inform(s,id,`Trapper: ${player(s,a.target).name}'s ${s.cards[a.target]} card was set aside.`);afterTrap(s);return;}
 if(a.type==='excalibur'){
  check(s.phase==='excalibur'&&s.excalibur===id,'Only the Excalibur holder can decide.');
  if(a.target!==null){check(s.team.includes(a.target)&&a.target!==id&&a.target!==s.trapped&&!s.faceup.includes(a.target),'Choose another unexposed Quest card still on the Quest.');const card=s.cards[a.target];inform(s,id,`Excalibur: ${player(s,a.target).name} originally played ${card}.`);if(card==='success'||card==='fail')s.cards[a.target]=card==='success'?'fail':'success';log(s,`${p.name} uses Excalibur on ${player(s,a.target).name}.`);}
  beginWindow(s,'afterCards');return;
 }
 if(a.type==='lady'){check(s.phase==='lady'&&s.lady===id,'Only the Lady holder checks loyalty.');check(player(s,a.target)&&!s.ladyHolders.includes(a.target),'Choose someone who has not held the Lady.');inspect(s,id,a.target,'Lady of the Lake');s.lady=a.target;s.ladyHolders.push(a.target);log(s,`${p.name} checks ${player(s,a.target).name} with the Lady.`);nextQuest(s);return;}
 if(a.type==='recruit'){
  check(s.phase==='recruitment'&&p.assassin,'Only the Assassin attempts recruitment.');check(player(s,a.target)&&a.target!==id,'Choose another player.');const t=player(s,a.target);
   if(t.role==='untrustworthy'){t.team='evil';p.assassin=false;t.assassin=true;inform(s,t.id,'The Assassin recruited you. You are now Evil and perform the assassination.');inform(s,id,`${t.name} was recruited and now performs the assassination.`);}else inform(s,id,'Recruitment did not find the Untrustworthy Servant.');s.phase='assassination';return;
 }
 if(a.type==='assassinate'){
  check(s.phase==='assassination'&&p.assassin,'Only the Assassin makes the final accusation.');
  if(a.merlin){check(player(s,a.merlin)&&a.merlin!==id,'Choose a target.');const hit=player(s,a.merlin).role==='merlin';finish(s,hit?'evil':'good',hit?'The Assassin identified Merlin.':'Merlin escaped the Assassin.');}
   else {check(s.config.roles.includes('messengers'),'Messenger assassination is not active.');check(player(s,a.senior)&&player(s,a.junior)&&a.senior!==a.junior,'Name two distinct Good Messengers.');const hit=[player(s,a.senior).role,player(s,a.junior).role].sort().join()===['seniorMessenger','juniorMessenger'].sort().join();finish(s,hit?'evil':'good',hit?'Both Good Messengers were identified.':'The Messengers escaped the Assassin.');}return;
 }
 throw Error('That action is not available.');
}
export function act(s,id,a){const next=copy(s);apply(next,id,a);activateLoyaltyCheck(next);Object.keys(s).forEach(k=>delete s[k]);Object.assign(s,next);}
const field=(name,label,options,multiple=false)=>({name,label,options,multiple});
function forms(s,id){
 const p=player(s,id);if(!p)return [];
 const people=(ids=s.players.map(p=>p.id))=>ids.map(id=>({value:id,label:player(s,id).name}));
 const form=(type,label,fields=[],extra={})=>({type,label,fields,...extra});
 if(s.phase==='loyalty-check')return s.loyaltyChecks[0].target===id?(p.role==='trickster'?[form('loyalty-report','Appear Good',[],{report:'good'}),form('loyalty-report','Appear Evil',[],{report:'evil'})]:[form('loyalty-report','Show your loyalty',[],{report:loyalty(p)})]):[];
 if(s.phase==='lobby')return id===s.host?[form('start','Deal roles and begin')]:[];if(s.phase==='over')return id===s.host?[form('restart','Return to lobby')]:[];
 if(s.phase==='plot-distribute'&&id===leader(s))return [form('distribute','Give Plot card',[field('card','Card',s.pendingPlots.map(c=>({value:c.id,label:PLOTS[c.kind].name}))),field('target','Recipient',people(s.players.filter(p=>p.id!==id).map(p=>p.id)))])];
 if(s.phase==='plot-immediate'&&s.immediate.receiver===id){
  const kind=s.immediate.card.kind;if(kind==='strength')return [form('immediate','Examine the Leader')];
  if(kind==='honor')return [form('immediate','Take a Plot card',[field('card','Card',s.players.filter(p=>p.id!==id).flatMap(p=>p.plots.map(c=>({value:c.id,label:`${p.name}: ${PLOTS[c.kind].name}`}))))])];
  let ids=s.players.filter(p=>p.id!==id).map(p=>p.id);if(kind==='areYou'){const i=s.players.findIndex(p=>p.id===id);ids=[s.players[(i+1)%s.players.length].id,s.players[(i+s.players.length-1)%s.players.length].id];}
  const options=people(ids);if(kind==='areYou')options.push({value:null,label:'Skip check'});return [form('immediate',kind==='nature'?'Show your loyalty':'Check adjacent loyalty',[field('target','Player',options)])];
 }
 if(s.phase==='plot-window'&&s.window.order[s.window.at]===id){return [...applicablePlots(s,id).map(c=>{const targets=c.kind==='found'?s.team.filter(t=>!s.faceup.includes(t)):c.kind==='ambush'?s.team.filter(t=>t!==s.trapped&&!s.ambushed.includes(t)):[];return form('plot',PLOTS[c.kind].name,targets.length?[field('target','Target',people(targets))]:[],{card:c.id});}),form('plot-pass','Pass this opportunity')];}
 if(s.phase==='team'&&id===leader(s))return [form('propose',`Propose ${QUEST_SIZES[s.players.length][s.quest]+(has(s,'trapper')?1:0)} Team members`,[field('team','Team',people(),true),...(has(s,'excalibur')?[field('excalibur','Excalibur holder',people(s.players.filter(p=>p.id!==id).map(p=>p.id)))]:[])])];
 if(['charge-vote','vote'].includes(s.phase)&&!(id in s.votes)&&(s.phase!=='charge-vote'||s.chargeOwners.includes(id)))return [form('vote','Approve Team',[],{approve:true}),form('vote','Reject Team',[],{approve:false})];
 if(s.phase==='watch'&&id===leader(s))return [form('watch','Assign the Watch',[field('target','Team member',people(s.team))])];
 if(s.phase==='quest'&&s.team.includes(id)&&!(id in s.cards))return questOptions(s,id).map(card=>form('quest',card.replace(/([A-Z])/g,' $1'),[],{card}));
 if(s.phase==='trap'&&id===leader(s))return [form('trap','Set one Quest card aside',[field('target','Quest card',people(s.team))])];
 if(s.phase==='excalibur'&&s.excalibur===id)return [form('excalibur','Decide Excalibur',[field('target','Switch whose card?',[{value:null,label:'Do not use Excalibur'},...people(s.team.filter(t=>t!==id&&t!==s.trapped&&!s.faceup.includes(t)))])])];
 if(s.phase==='lady'&&s.lady===id)return [form('lady','Inspect loyalty',[field('target','Player',people(s.players.filter(p=>!s.ladyHolders.includes(p.id)).map(p=>p.id)))])];
 if(s.phase==='recruitment'&&p.assassin)return [form('recruit','Attempt recruitment',[field('target','Player',people(s.players.filter(p=>p.id!==id).map(p=>p.id)))])];
 if(s.phase==='assassination'&&p.assassin)return [form('assassinate','Name Merlin',[field('merlin','Merlin',people(s.players.filter(p=>p.id!==id).map(p=>p.id)))]),...(s.config.roles.includes('messengers')?[form('assassinate','Name both Good Messengers',[field('senior','Senior Messenger',people()),field('junior','Junior Messenger',people())])]:[])];return [];
}
export function waitingOn(s){return s.players.find(p=>forms(s,p.id).length)?.id??null;}
export function view(s,id,online=[]){
 const p=player(s,id);check(p,'Seat not found.');const started=s.phase!=='lobby';
 return {code:s.code,host:s.host,me:id,phase:s.phase,config:copy(s.config),roleOptions:copy(ROLE_OPTIONS),modules:copy(MODULES),roleNames:Object.fromEntries(Object.entries(ROLES).map(([k,r])=>[k,r.name])),
  players:s.players.map(q=>({id:q.id,name:q.name,online:online.includes(q.id),role:s.phase==='over'?q.role:q.publicRole??null,team:s.phase==='over'?q.team:null,plots:(q.plots??[]).map(c=>({...c,name:PLOTS[c.kind].name}))})),
   private:started?{role:p.role,roleName:ROLES[p.role].name,team:p.team,assassin:p.assassin,information:[...p.information],messagesUsed:p.messages}:null,
  leader:started?leader(s):null,quest:started?s.quest+1:0,questSizes:QUEST_SIZES[s.players.length]??[],rejects:s.rejects??0,
  team:copy(s.team??[]),history:(s.history??[]).map(({rogues,...h})=>copy(h)),submissions:s.phase==='quest'?Object.keys(s.cards):[],ownCard:s.submittedCards?.[id]??null,
  faceup:(s.faceup??[]).filter(t=>s.cards?.[t]).map(t=>({id:t,card:s.cards[t]})),votes:copy(s.phase==='charge-vote'?{}:s.phase==='vote'?s.chargeVotes??{}:s.lastVote??{}),voted:Object.keys(s.votes??{}),
  pendingPlots:(s.phase==='loyalty-check'?[]:s.pendingPlots??[]).map(c=>({...c,name:PLOTS[c.kind].name})),goodMessages:s.goodMessages??0,evilMessages:s.evilMessages??0,lady:s.lady??null,excalibur:s.excalibur??null,watch:s.watch??null,
  forms:forms(s,id),log:[...s.log],winner:s.winner??null,winners:copy(s.winners??[]),partialWinners:copy(s.partialWinners??[]),reason:s.reason??null};
}
// Party stats: the engine's winners (the winning team, minus Rogues who did not meet their own goal) share first place.
export function result(s){if(s.phase!=='over')return null;const losers=s.players.filter(p=>!s.winners.includes(p.id)).map(p=>p.id);return {kind:'versus',mode:null,sides:[{players:[...s.winners],place:1},...(losers.length?[{players:losers,place:2}]:[])]};}







// Bots. A bot's model of the table is one number per seat: the chance that seat is Evil. Every way of dealing the
// Evil seats that fits what the viewer's role legitimately knows is a hypothesis. Each is weighted by how well it
// explains the public record (quest results, who proposed what, who voted how) and by the viewer's loyalty checks.
// Nothing is stored: the beliefs are recomputed from the state on every call.
const BOT={pFail:0.7,voteTemper:0.6,evilApprove:[0.85,0.3],goodApprove:[0.45,0.8],evilLeadsEvil:0.85,merlinUse:[0.6,0.25],assassinNoise:1,slack:[0.25,0],voteNoise:0.4,teamNoise:0.5,evilVote:[0.92,0.3],normalVote:[0.65,0.55],normalExtra:0.6,normalFail:0.6};
const HIDDEN_EVIL=['oberon','evilRogue'];
const popcount=m=>{let c=0;for(;m;m>>=1)c+=m&1;return c;};
const choose=(n,k)=>k<0||k>n?0:k===0?1:choose(n-1,k-1)*n/k;
const seatBit=(s,id)=>1<<s.players.findIndex(p=>p.id===id);
const teamBits=(s,ids)=>ids.reduce((m,id)=>m|seatBit(s,id),0);
const evilTotal=s=>s.players.length-GOOD_COUNTS[s.players.length];

function knowledge(s,id){
 const k={must:0,never:0,one:0};if(!id)return k;
 const p=player(s,id),others=s.players.filter(q=>q.id!==id);
 if(p.team==='evil'){
  k.must|=seatBit(s,id);
  if(!HIDDEN_EVIL.includes(p.role))for(const q of others)if(q.team==='evil'&&!HIDDEN_EVIL.includes(q.role))k.must|=seatBit(s,q.id);
  return k;
 }
 k.never|=seatBit(s,id);
 if(p.role==='merlin')for(const q of others)if(q.team==='evil'&&q.role!=='mordred'&&q.role!=='evilRogue')k.must|=seatBit(s,q.id);
 if(p.role==='percival'){
  const pair=others.filter(q=>['merlin','morgana'].includes(q.role)).reduce((m,q)=>m|seatBit(s,q.id),0);
  if(popcount(pair)===2)k.one=pair;else k.never|=pair;
 }
 return k;
}

function loyaltyReports(s,id){
 const out=[];
 for(const text of id?player(s,id).information:[])for(const q of s.players)for(const report of ['good','evil'])if(text.endsWith(`: ${q.name} appears ${report}.`))out.push({seat:seatBit(s,q.id),evil:report==='evil'});
 return out;
}

function weigh(s,m,id,deep,reports){
 let w=1;
 for(const h of s.history){
  if(h.magic)continue;
  const k=popcount(teamBits(s,h.team)&m);
  w*=h.fails>k?0.02:choose(k,h.fails)*BOT.pFail**h.fails*(1-BOT.pFail)**(k-h.fails);
 }
 for(const r of reports)w*=(r.seat&m?r.evil:!r.evil)?0.95:0.05;
 if(!deep)return w;
 for(const r of s.record??[]){
  const hasEvil=(teamBits(s,r.team)&m)!==0;
  w*=seatBit(s,r.leader)&m?(hasEvil?BOT.evilLeadsEvil:1-BOT.evilLeadsEvil):0.5;
  if(r.rejects>=4)continue;
  let votes=1;
  for(const [v,approve] of Object.entries(r.votes)){
   if(v===id)continue;
   const pa=BOT[seatBit(s,v)&m?'evilApprove':'goodApprove'][hasEvil?0:1];
   votes*=approve?pa:1-pa;
  }
  w*=votes**BOT.voteTemper;
 }
 return w;
}

// P(Evil) per seat as seen from `id`, or as an outsider who knows no role when `id` is null. Shallow beliefs read only
// quest results; deep ones also read proposals and votes.
export function suspicion(s,id,deep=true){
 const n=s.players.length,e=evilTotal(s),k=knowledge(s,id),reports=loyaltyReports(s,id),out=Array(n).fill(0);let total=0;
 for(let m=0;m<1<<n;m++){
  if(popcount(m)!==e||(m&k.must)!==k.must||m&k.never||(k.one&&popcount(m&k.one)!==1))continue;
  const w=weigh(s,m,id,deep,reports);total+=w;
  for(let i=0;i<n;i++)if(m>>i&1)out[i]+=w;
 }
 return out.map(x=>x/total);
}

// Merlin knows the Evil seats but leaks it if he always acts on that. He mostly reasons from the public record like
// everyone else, and uses his knowledge when the table is on the brink.
const merlinHides=(s,me,lv,rng)=>player(s,me).role==='merlin'&&failCount(s)<2&&s.rejects<4&&rng()>(lv==='hard'?BOT.merlinUse[1]:BOT.merlinUse[0]);
const beliefs=(s,me,lv,rng)=>suspicion(s,merlinHides(s,me,lv,rng)?null:me,lv==='hard');
const noisy=(v,lv,rng,spread=BOT.teamNoise)=>lv==='hard'?v+(rng()-0.5)*0.02:v+(rng()-0.5)*2*spread;
const lowest=(ids,score,lv,rng,count)=>[...ids].sort((a,b)=>noisy(score(a),lv,rng)-noisy(score(b),lv,rng)).slice(0,count);
const successCount=s=>resultCount(s,true);
const failCount=s=>resultCount(s,false);

function botTeam(s,me,lv,rng){
 const size=QUEST_SIZES[s.players.length][s.quest]+(has(s,'trapper')?1:0),deep=lv==='hard',p=player(s,me);
 const ids=s.players.map(q=>q.id),others=ids.filter(id=>id!==me);
 let team;
 if(p.team==='evil'){
  const pub=suspicion(s,null,deep),sus=id=>pub[ids.indexOf(id)];
  const k=knowledge(s,me),mates=ids.filter(id=>k.must&seatBit(s,id));
  const th=s.players.length>=7&&s.quest===3?2:1;
  const want=Math.min(mates.length,size,deep?th:1+(rng()<BOT.normalExtra?1:0));
  const evil=lowest(mates,id=>sus(id)-(id===me?0.001:0),lv,rng,want);
  team=[...evil,...lowest(others.filter(id=>!evil.includes(id)&&!mates.includes(id)),sus,lv,rng,size-evil.length)];
  if(team.length<size)team.push(...others.filter(id=>!team.includes(id)&&id!==me).slice(0,size-team.length));
 }else{
  const sus=beliefs(s,me,lv,rng),score=id=>sus[ids.indexOf(id)];
  const withMe=deep||rng()<0.8;
  team=[...(withMe?[me]:[]),...lowest(others,score,lv,rng,size-(withMe?1:0))];
 }
 const move=t=>{const a={type:'propose',team:t};if(has(s,'excalibur')){const rest=t.filter(id=>id!==me),mates=knowledge(s,me).must;a.excalibur=(p.team==='evil'&&rest.find(id=>id!==me&&mates&seatBit(s,id)))||rest[0];}return a;};
 const fallback=[me,...others].slice(0,size);
 return [move(team),move(fallback)];
}

function botVote(s,me,lv,rng){
 const p=player(s,me),approve=a=>[{type:'vote',approve:a},{type:'vote',approve:!a}];
 const last=s.rejects>=4;
 if(p.team==='good'){
  if(last||leader(s)===me)return approve(true);
  const ids=s.players.map(q=>q.id),sus=beliefs(s,me,lv,rng),prior=evilTotal(s)/(s.players.length-1);
  const worst=Math.max(0,...s.team.filter(id=>id!==me).map(id=>sus[ids.indexOf(id)]));
  const slack=(lv==='hard'?BOT.slack[1]:BOT.slack[0])+(s.rejects>=3?0.15:0);
  return approve(noisy(worst,lv,rng,BOT.voteNoise)<=prior+slack);
 }
 if(last)return approve(false);
 const mates=knowledge(s,me).must,hasEvil=s.team.some(id=>mates&seatBit(s,id));
 const p_=lv==='hard'?(hasEvil?BOT.evilVote[0]:BOT.evilVote[1]):(hasEvil?BOT.normalVote[0]:BOT.normalVote[1]);
 return approve(rng()<p_);
}

function botCard(s,me,lv,rng){
 const options=questOptions(s,me),p=player(s,me);
 const good=options.find(o=>o==='success')??options[0];
 if(p.team!=='evil')return [good,...options.filter(o=>o!==good)];
 const fail=['fail','rogueFail','evilMessage','magic'].find(o=>options.includes(o));
 if(!fail)return options;
 const k=knowledge(s,me),mates=s.team.filter(id=>k.must&seatBit(s,id)||id===me).sort((a,b)=>s.players.findIndex(q=>q.id===a)-s.players.findIndex(q=>q.id===b));
 const th=s.players.length>=7&&s.quest===3?2:1,decisive=successCount(s)===2||failCount(s)===2||s.quest===4;
 let doFail;
 if(lv==='hard'){
  const lone=HIDDEN_EVIL.includes(p.role),designated=lone||mates.indexOf(me)<th;
  doFail=designated&&(lone||mates.length>=th);
  if(options.length===1)doFail=true;
 }else doFail=decisive?true:rng()<BOT.normalFail;
 return doFail?[fail,good]:[good,fail];
}

function botAssassin(s,me,lv,rng){
 const ids=s.players.map(q=>q.id),sus=suspicion(s,me,true),mates=knowledge(s,me).must;
 const hasEvil=r=>1-r.team.reduce((x,id)=>x*(1-sus[ids.indexOf(id)]),1);
 const score=id=>{
  let sum=0,count=0;
  for(const r of s.record??[]){
   if(r.rejects>=4)continue;
   const bad=hasEvil(r);
   if(id in r.votes){sum+=r.votes[id]?1-bad:bad;count++;}
   if(r.leader===id){sum+=1-bad;count++;}
  }
  return (count?sum/count:0.5)+(lv==='hard'?(rng()-0.5)*0.02:(rng()-0.5)*BOT.assassinNoise);
 };
 const targets=ids.filter(id=>id!==me&&!(mates&seatBit(s,id))).sort((a,b)=>score(b)-score(a));
 return targets.map(merlin=>({type:'assassinate',merlin}));
}

export function botMoves(s,id,lv,rng=Math.random){
 if(!player(s,id)||['lobby','over'].includes(s.phase)||!forms(s,id).length)return [];
 const p=player(s,id),ids=s.players.map(q=>q.id),others=ids.filter(x=>x!==id),deep=lv==='hard';
 const rank=(list,scoreFn)=>[...list].sort((a,b)=>scoreFn(a)-scoreFn(b));
 const belief=()=>{const sus=suspicion(s,id,deep);return x=>sus[ids.indexOf(x)];};
 switch(s.phase){
  case 'loyalty-check':return [{type:'loyalty-report',report:p.role==='trickster'?'good':loyalty(p)}];
  case 'plot-distribute':{const sus=belief(),card=s.pendingPlots[0].id;return rank(others,p.team==='evil'?()=>rng():sus).map(target=>({type:'distribute',card,target}));}
  case 'plot-immediate':{
   const kind=s.immediate.card.kind,sus=belief();
   if(kind==='strength')return [{type:'immediate'}];
   if(kind==='honor')return s.players.flatMap(q=>q.id===id?[]:q.plots.map(c=>({type:'immediate',card:c.id})));
   if(kind==='nature')return rank(others,sus).map(target=>({type:'immediate',target}));
   const i=ids.indexOf(id),adj=[ids[(i+1)%ids.length],ids[(i+ids.length-1)%ids.length]];
   return [...(p.team==='evil'?[]:rank(adj,x=>-sus(x)).map(target=>({type:'immediate',target}))),{type:'immediate',target:null}];
  }
  case 'plot-window':return [{type:'plot-pass'}];
  case 'team':return botTeam(s,id,lv,rng);
  case 'charge-vote':case 'vote':return botVote(s,id,lv,rng);
  case 'watch':{const sus=belief();return rank(s.team,sus).map(target=>({type:'watch',target}));}
  case 'quest':return botCard(s,id,lv,rng).map(card=>({type:'quest',card}));
  case 'trap':{const sus=belief();return rank(s.team,p.team==='evil'?sus:x=>-sus(x)).map(target=>({type:'trap',target}));}
  case 'excalibur':{
   const mates=knowledge(s,id).must,flip=p.team==='evil'?s.team.filter(t=>t!==id&&t!==s.trapped&&!s.faceup.includes(t)&&!(mates&seatBit(s,t))):[];
   return [...flip.map(target=>({type:'excalibur',target})),{type:'excalibur',target:null}];
  }
  case 'lady':{
   const sus=belief(),open=s.players.filter(q=>!s.ladyHolders.includes(q.id)).map(q=>q.id);
   return rank(open,p.team==='evil'?()=>rng():x=>Math.abs(sus(x)-0.5)+(deep?0:rng()*0.5)).map(target=>({type:'lady',target}));
  }
  case 'recruitment':return rank(others.filter(x=>!(knowledge(s,id).must&seatBit(s,x))),()=>rng()).map(target=>({type:'recruit',target}));
  case 'assassination':return botAssassin(s,id,lv,rng);
 }
 return [];
}
