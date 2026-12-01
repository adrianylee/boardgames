export const ROLES=['Duke','Assassin','Captain','Ambassador','Contessa'];
export const ACTIONS={income:{name:'Income',coins:1},aid:{name:'Foreign aid',coins:2,blocks:['Duke']},coup:{name:'Coup',cost:7,target:true},tax:{name:'Tax',role:'Duke',coins:3},assassinate:{name:'Assassinate',role:'Assassin',cost:3,target:true,blocks:['Contessa']},steal:{name:'Steal',role:'Captain',target:true,blocks:['Captain','Ambassador']},exchange:{name:'Exchange',role:'Ambassador'}};
const check=(v,m)=>{if(!v)throw Error(m);};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const alive=p=>p.cards.some(c=>!c.revealed);
const live=s=>s.players.filter(alive);
const player=(s,id)=>s.players.find(p=>p.id===id);
const note=(s,text)=>{s.log.push({n:++s.event,text});if(s.log.length>80)s.log.shift();};
export function createRoom(code,name,id){return {code,host:id,players:[{id,name,coins:0,cards:[]}],phase:'lobby',turn:0,log:[],event:0,pending:null,variant:false,previousWinner:null};}
export function join(s,name,id){check(s.phase==='lobby','The court has already convened.');check(s.players.length<6,'The court seats six players.');s.players.push({id,name,coins:0,cards:[]});}
function winner(s){const ps=live(s);if(ps.length===1){s.phase='over';s.winner=ps[0].id;s.previousWinner=ps[0].id;s.pending=null;s.loss=null;s.exchange=null;note(s,ps[0].name+' holds the last influence.');return true;}return false;}
function next(s){if(winner(s))return;let i=s.turn;do{i=(i+1)%s.players.length;}while(!alive(s.players[i]));s.turn=i;s.phase='turn';s.pending=null;s.loss=null;s.exchange=null;}
function loss(s,id,after){if(!alive(player(s,id))){continueAfter(s,after);return;}s.loss={id,after};s.phase='loss';}
function blockWindow(s){const p=s.pending,def=ACTIONS[p.action];if(!alive(player(s,p.actor))||(p.target&&!alive(player(s,p.target)))){next(s);return;}if(!def.blocks){resolve(s);return;}s.phase='block';p.passed=[];const eligible=blockers(s);if(!eligible.length)resolve(s);}
function blockers(s){const p=s.pending;return live(s).filter(x=>x.id!==p.actor&&(!ACTIONS[p.action].target||x.id===p.target));}
function resolve(s){const p=s.pending,actor=player(s,p.actor);if(!alive(actor)){next(s);return;}
 switch(p.action){case 'income':case 'aid':case 'tax':{const n=Math.min(ACTIONS[p.action].coins,s.treasury);actor.coins+=n;s.treasury-=n;note(s,actor.name+' collects '+n+' coin'+(n===1?'':'s')+'.');next(s);break;}
 case 'steal':{const target=player(s,p.target),n=Math.min(2,target.coins);target.coins-=n;actor.coins+=n;note(s,actor.name+' steals '+n+' coins from '+target.name+'.');next(s);break;}
 case 'coup':case 'assassinate':loss(s,p.target,{kind:'end'});break;
 case 'exchange':{const count=actor.cards.filter(c=>!c.revealed).length,drawn=s.deck.splice(-2);s.exchange={id:actor.id,count,pool:[...actor.cards.filter(c=>!c.revealed).map(c=>c.role),...drawn]};s.phase='exchange';note(s,actor.name+' considers cards from the court.');break;}
 }
}
function continueAfter(s,a){if(winner(s))return;if(a.kind==='end')next(s);else if(a.kind==='action')blockWindow(s);else if(a.kind==='resolve')resolve(s);else throw Error('Invalid continuation.');}
function responders(s){return live(s).filter(p=>p.id!==(s.phase==='block-response'?s.pending.block.id:s.pending.actor));}
function beginChallenge(s,id,kind){const p=s.pending,claimant=kind==='block'?p.block.id:p.actor,role=kind==='block'?p.block.role:ACTIONS[p.action].role;s.pending.challenge={claimant,challenger:id,role,kind};s.phase='prove';note(s,player(s,id).name+' challenges '+player(s,claimant).name+'\'s '+role+'.');}
export function act(s,id,a){const me=player(s,id);check(me,'Seat not found.');
 if(a.type==='configure'){check(s.phase==='lobby'&&id===s.host,'Only the host can configure a waiting court.');s.variant=!!a.variant;return;}
 if(a.type==='restart'){check(id===s.host&&s.phase==='over','Only the host can reopen a finished court.');const n=createRoom(s.code,me.name,id);n.players=s.players.map(p=>({id:p.id,name:p.name,coins:0,cards:[]}));n.previousWinner=s.previousWinner;n.variant=s.variant;Object.keys(s).forEach(k=>delete s[k]);Object.assign(s,n);return;}
 if(a.type==='start'){
 check(id===s.host&&s.phase==='lobby','Only the host can start the court.');check(s.players.length>=2,'Invite at least one rival.');s.log=[];s.event=0;s.treasury=50;s.winner=null;s.pending=null;s.deck=shuffle(ROLES.flatMap(role=>[role,role,role]));
 s.turn=Math.max(0,s.players.findIndex(p=>p.id===s.previousWinner));s.players.forEach(p=>{p.cards=[{role:s.deck.pop(),revealed:false},{role:s.deck.pop(),revealed:false}];p.coins=2;s.treasury-=2;});
 if(s.players.length===2){s.players[s.turn].coins=1;s.treasury++;}
 if(s.variant&&s.players.length===2){s.deck=shuffle([...ROLES]);s.players.forEach(p=>{p.cards=[];});s.selections={};s.phase='select';note(s,'Each rival secretly selects an opening influence.');}
 else {s.phase='turn';note(s,'The court convenes. '+s.players[s.turn].name+' acts first.');}return;
 }
 if(a.type==='select'){
 check(s.phase==='select'&&!s.selections[id],'Choose one opening influence once.');check(ROLES.includes(a.role),'Choose a role.');s.selections[id]=a.role;
 if(s.players.every(p=>s.selections[p.id])){s.players.forEach(p=>{p.cards=[{role:s.selections[p.id],revealed:false},{role:s.deck.pop(),revealed:false}];});delete s.selections;s.phase='turn';note(s,'The two-player court is ready.');}return;
 }
 check(alive(me),'You are exiled. Watch the remaining court.');
 if(a.type==='action'){
 check(s.phase==='turn'&&s.players[s.turn].id===id,'Wait for your turn.');const def=ACTIONS[a.action];check(def,'Choose an action.');check(me.coins<10||a.action==='coup','Ten or more coins require a Coup.');check(me.coins>=(def.cost??0),'Not enough coins.');
 if(def.target)check(a.target!==id&&alive(player(s,a.target)??{cards:[]}),'Choose a living rival.');
 const paid=def.cost??0;me.coins-=paid;s.treasury+=paid;s.pending={actor:id,action:a.action,target:def.target?a.target:null,paid,passed:[],block:null,challenge:null};
 note(s,me.name+' declares '+def.name+(def.role?' as '+def.role:'')+(def.target?' against '+player(s,a.target).name:'')+'.');
 if(a.action==='income'||a.action==='coup')resolve(s);else if(def.role)s.phase='respond';else blockWindow(s);return;
 }
 if(a.type==='pass'){
 check(['respond','block','block-response'].includes(s.phase),'No response is pending.');const eligible=s.phase==='block'?blockers(s):responders(s);check(eligible.some(p=>p.id===id),'You cannot respond to your own claim.');check(!s.pending.passed.includes(id),'You already passed.');s.pending.passed.push(id);
 if(eligible.every(p=>s.pending.passed.includes(p.id))){if(s.phase==='respond')blockWindow(s);else if(s.phase==='block')resolve(s);else{note(s,player(s,s.pending.block.id).name+'\'s block stands.');next(s);}}return;
 }
 if(a.type==='challenge'){
 check(['respond','block-response'].includes(s.phase),'No character claim can be challenged now.');check(responders(s).some(p=>p.id===id)&&!s.pending.passed.includes(id),'You already accepted this claim.');beginChallenge(s,id,s.phase==='block-response'?'block':'action');return;
 }
 if(a.type==='block'){
 check(s.phase==='block','Wait until action challenges finish.');check(blockers(s).some(p=>p.id===id)&&!s.pending.passed.includes(id),'You cannot block this action.');check(ACTIONS[s.pending.action].blocks.includes(a.role),'That role cannot block this action.');s.pending.block={id,role:a.role};s.pending.passed=[];s.phase='block-response';note(s,me.name+' claims '+a.role+' to block.');return;
 }
 if(a.type==='prove'||a.type==='concede'){
 check(s.phase==='prove'&&s.pending.challenge.claimant===id,'Only the challenged player can answer.');const c=s.pending.challenge;
 if(a.type==='prove'){
 const card=me.cards[a.index];check(card&&!card.revealed&&card.role===c.role,'Reveal a hidden '+c.role+' to prove this claim.');
 s.deck.push(card.role);shuffle(s.deck);card.role=s.deck.pop();note(s,me.name+' proves '+c.role+' and replaces that influence.');
 const after=c.kind==='action'?{kind:'action'}:{kind:'end'};s.pending.challenge=null;loss(s,c.challenger,after);
 }else{
 note(s,me.name+' concedes the claim.');const after=c.kind==='action'?{kind:'end'}:{kind:'resolve'};
 if(c.kind==='action'&&s.pending.paid){me.coins+=s.pending.paid;s.treasury-=s.pending.paid;note(s,'The challenged action fails. Its cost is refunded.');}
 s.pending.challenge=null;loss(s,id,after);
 }return;
 }
 if(a.type==='lose'){
 check(s.phase==='loss'&&s.loss.id===id,'Only the player losing influence can choose.');const card=me.cards[a.index];check(card&&!card.revealed,'Choose a face-down influence.');card.revealed=true;note(s,me.name+' loses '+card.role+'.');if(!alive(me)){s.treasury+=me.coins;me.coins=0;note(s,me.name+' is exiled.');}const after=s.loss.after;s.loss=null;continueAfter(s,after);return;
 }
 if(a.type==='exchange'){
 check(s.phase==='exchange'&&s.exchange.id===id,'Only the Ambassador can choose cards.');const ex=s.exchange;check(Array.isArray(a.keep)&&a.keep.length===ex.count&&new Set(a.keep).size===ex.count&&a.keep.every(i=>Number.isInteger(i)&&i>=0&&i<ex.pool.length),'Choose exactly your remaining influence count.');
 me.cards=[...me.cards.filter(c=>c.revealed),...a.keep.map(i=>({role:ex.pool[i],revealed:false}))];ex.pool.forEach((r,i)=>{if(!a.keep.includes(i))s.deck.push(r);});shuffle(s.deck);s.exchange=null;note(s,me.name+' finishes the exchange.');next(s);return;
 }
 throw Error('Unknown action.');
}
export function view(s,id,online=[]){const p=s.pending;return {code:s.code,host:s.host,me:id,phase:s.phase,turn:s.turn,variant:s.variant,players:s.players.map(x=>({id:x.id,name:x.name,coins:x.coins,online:online.includes(x.id),cards:x.cards.map(c=>({role:x.id===id||c.revealed?c.role:null,revealed:c.revealed}))})),treasury:s.treasury,deckCount:s.deck?.length??15,log:s.log,winner:s.winner,pending:p?{actor:p.actor,action:p.action,target:p.target,paid:p.paid,passed:p.passed,block:p.block,challenge:p.challenge}:null,loss:s.loss?{id:s.loss.id}:null,exchange:s.exchange?.id===id?s.exchange:null,selected:!!s.selections?.[id],selectionCount:s.selections?Object.keys(s.selections).length:0};}
export function waitingOn(s){if(s.phase==='turn')return s.players[s.turn].id;if(s.phase==='loss')return s.loss.id;if(s.phase==='prove')return s.pending.challenge.claimant;if(s.phase==='exchange')return s.exchange.id;if(s.phase==='select')return s.players.find(p=>!s.selections[p.id])?.id;if(['respond','block','block-response'].includes(s.phase)){const eligible=s.phase==='block'?blockers(s):responders(s);return eligible.find(p=>!s.pending.passed.includes(p.id))?.id;}return s.host;}
// Party stats: the last player with influence wins; the engine records no elimination order, so everyone else shares 2nd.
export function result(s){if(s.phase!=='over')return null;return {kind:'versus',mode:null,sides:s.players.map(p=>({players:[p.id],place:p.id===s.winner?1:2}))};}

// Bots. Each reads only its own hidden cards and the revealed ones. Hard claims honestly, challenges a claim only when
// every copy of that role is accounted for, blocks with what it holds, and bluffs a Contessa only to survive. Normal
// also bluffs Tax now and then and challenges on a hunch.
const VALUE = { Duke: 5, Captain: 4, Assassin: 3, Contessa: 2, Ambassador: 1 };
export function botMoves(s, id, level, rng = Math.random) {
  const me = player(s, id), hard = level === 'hard';
  if (!me || s.phase === 'lobby' || s.phase === 'over') return [];
  const hidden = me.cards.map((c, i) => ({ ...c, i })).filter((c) => !c.revealed), holds = (role) => hidden.some((c) => c.role === role);
  const seen = (role) => s.players.reduce((n, p) => n + p.cards.filter((c) => c.role === role && (c.revealed || p.id === id)).length, 0);
  const bluffing = (role) => seen(role) >= 3;
  const pass = { type: 'pass' };
  if (s.phase === 'select') return s.selections?.[id] ? [] : [...ROLES].sort((a, b) => VALUE[b] - VALUE[a]).map((role) => ({ type: 'select', role }));
  if (!alive(me)) return [];
  const rivals = live(s).filter((p) => p.id !== id).sort((a, b) => b.cards.filter((c) => !c.revealed).length - a.cards.filter((c) => !c.revealed).length || b.coins - a.coins);
  const target = rivals[0]?.id;
  if (s.phase === 'turn') {
    if (s.players[s.turn].id !== id) return [];
    const go = (action, t) => ({ type: 'action', action, ...(t ? { target: t } : {}) });
    if (me.coins >= 7) return [go('coup', target), go('income')];
    const plan = [];
    if (holds('Assassin') && me.coins >= 3 && rng() < 0.6) plan.push(go('assassinate', target));
    if (holds('Duke')) plan.push(go('tax'));
    const rich = [...rivals].sort((a, b) => b.coins - a.coins)[0];
    // Bots don't remember being blocked, so a blockable move (steal, aid, assassinate) only sometimes wins the turn's
    // choice; otherwise two bots could block each other forever.
    if (holds('Captain') && rich?.coins >= 2 && rng() < 0.5) plan.push(go('steal', rich.id));
    if (!hard && rng() < 0.25) plan.unshift(go('tax'));
    if (holds('Ambassador') && hidden.length && hidden.every((c) => VALUE[c.role] <= 2)) plan.push(go('exchange'));
    if (rng() < 0.5) plan.push(go('aid'));
    plan.push(go('income'));
    return plan;
  }
  const p = s.pending;
  if (s.phase === 'respond' || s.phase === 'block-response') {
    if (p.passed.includes(id)) return [];
    const role = s.phase === 'respond' ? ACTIONS[p.action].role : p.block.role;
    const claimant = s.phase === 'respond' ? p.actor : p.block.id;
    if (claimant === id) return [];
    const doomed = s.phase === 'respond' && p.action === 'assassinate' && p.target === id && hidden.length === 1 && !holds('Contessa');
    const challenge = bluffing(role) || doomed || (!hard && rng() < 0.08);
    return challenge ? [{ type: 'challenge' }, pass] : [pass, { type: 'challenge' }];
  }
  if (s.phase === 'block') {
    if (p.passed.includes(id)) return [];
    const roles = ACTIONS[p.action].blocks ?? [];
    const own = roles.find(holds);
    if (own) return [{ type: 'block', role: own }, pass];
    if (p.action === 'assassinate' && p.target === id && hidden.length === 1) return [{ type: 'block', role: 'Contessa' }, pass];
    if (!hard && p.target === id && rng() < 0.2) return [{ type: 'block', role: roles[0] }, pass];
    return [pass];
  }
  if (s.phase === 'prove') {
    if (p.challenge.claimant !== id) return [];
    const card = hidden.find((c) => c.role === p.challenge.role);
    return card ? [{ type: 'prove', index: card.i }, { type: 'concede' }] : [{ type: 'concede' }];
  }
  if (s.phase === 'loss') {
    if (s.loss.id !== id) return [];
    return [...hidden].sort((a, b) => VALUE[a.role] - VALUE[b.role]).map((c) => ({ type: 'lose', index: c.i }));
  }
  if (s.phase === 'exchange') {
    if (s.exchange.id !== id) return [];
    const order = s.exchange.pool.map((role, i) => ({ role, i })).sort((a, b) => VALUE[b.role] - VALUE[a.role]);
    const keep = [];
    for (const c of order) if (keep.length < s.exchange.count && !keep.some((k) => s.exchange.pool[k] === c.role)) keep.push(c.i);
    for (const c of order) if (keep.length < s.exchange.count && !keep.includes(c.i)) keep.push(c.i);
    return [{ type: 'exchange', keep }];
  }
  return [];
}
