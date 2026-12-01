import { RULESET, rulesFor, planReceivedPlanting } from '../public/rules.js';
import { BEANS, payout, beanTypes } from '../public/beans.js';
export { BEANS, payout, beanTypes };
export function requireThat(ok,message) { if(!ok) throw new Error(message); }
export function shuffle(cards, random = Math.random) {
  for(let i=cards.length-1;i>0;i--) { const j=Math.floor(random()*(i+1)); [cards[i],cards[j]]=[cards[j],cards[i]]; }
  return cards;
}
export function settingsValid(s) {
  requireThat(s,'Choose room settings.');
  requireThat(s.ruleset===undefined||s.ruleset===RULESET,'Unsupported ruleset. Choose Rio Grande Version 5.0 (2017).');
  rulesFor(s.mode,s.seats);
}
export function newGame(players,settings,starting=0,random=Math.random) {
  settingsValid(settings);
  requireThat(players.length===settings.seats,'Fill all seats before starting.');
  requireThat(Number.isInteger(starting)&&starting>=0&&starting<players.length,'Invalid starting player.');
  const deck=shuffle(beanTypes(settings.mode,players.length).flatMap(type=>Array.from({length:BEANS[type].count},(_,i)=>({id:`${type}-${i}`,type}))),random);
  const g={ruleset:RULESET,mode:settings.mode,players:players.map(p=>({id:p.id,name:p.name,hand:[],fields:Array.from({length:rulesFor(settings.mode,players.length).fields},()=>[]),pending:[],coins:[],stats:{trades:0,given:0,received:0,wasted:0}})),statsVersion:1,deck,discard:[],exhaustions:0,awaitingShuffle:false,finalTurn:false,active:starting,starting,phase:'hand',planted:0,reveal:[],offers:[],offerSerial:0,drawIndex:0,turn:1,log:[],winner:null};
  for(let k=0;k<5;k++) for(let j=0;j<players.length;j++) g.players[(starting+j)%players.length].hand.push(g.deck.shift());
  record(g,`${g.players[starting].name} starts. Seat order runs clockwise.`,g.players[starting].id);
  return g;
}
export function record(g,text,actor=null,gold=null,sound=null) {
  g.logEntries??=g.log.map(text=>({text,actor:null,gold:null}));
  g.logSequence=(g.logSequence??0)+1;
  g.log.push(text);g.logEntries.push({text,actor,gold,sequence:g.logSequence,sound});
  if(g.log.length>100)g.log.shift();if(g.logEntries.length>100)g.logEntries.shift();
}
export function canHarvest(p,index) {
  const f=p.fields[index];
  return !!f?.length && !(f.length===1 && p.fields.some(other=>other.length>1));
}
function harvest(g,p,index,final=false) {
  requireThat(Number.isInteger(index)&&p.fields[index]?.length,'Choose a nonempty field.');
  requireThat(final||canHarvest(p,index),'Bean protection: harvest a field with two or more beans first.');
  const cards=p.fields[index], type=cards[0].type, value=payout(type,cards.length);
  p.stats??={trades:0,given:0,received:0,wasted:0};
  const threshold=value?BEANS[type].thresholds.find(([,v])=>v===value)[0]:0;
  p.stats.wasted+=cards.length-threshold;
  p.coins.push(...cards.slice(0,value)); g.discard.push(...cards.slice(value)); p.fields[index]=[];
  record(g,`${p.name} ${value||final?'harvests':'digs up'} ${cards.length} ${BEANS[type].name}${cards.length===1?'':'s'} for ${value} gold.`,p.id,value,final||value?'cash':'dig');
}
function plant(p,card,index) {
  requireThat(Number.isInteger(index)&&Array.isArray(p.fields[index]),'Choose a field.');
  const field=p.fields[index];
  requireThat(!field.length||field[0].type===card.type,'Harvest that field before planting a different bean.');
  field.push(card);
}
function finish(g) {
  g.finalFields=g.players.map(p=>({id:p.id,fields:p.fields.map(f=>({type:f[0]?.type??null,count:f.length,value:f.length?payout(f[0].type,f.length):0,canHarvest:false}))}));
  for(const [playerIndex,p] of g.players.entries()) {
    for(const [fieldIndex,field] of g.finalFields[playerIndex].fields.entries()) {
      if(field.value>0)harvest(g,p,fieldIndex,true);
    }
  }
  const n=g.players.length;
  const ranking=g.players.map((p,i)=>({id:p.id,score:p.coins.length,distance:(i-g.starting+n)%n})).sort((a,b)=>b.score-a.score||b.distance-a.distance);
  g.winner=ranking[0].id; g.ranking=ranking; g.phase='finished';g.offers=[];
  record(g,`${g.players.find(p=>p.id===g.winner).name} wins. Ties use clockwise distance from the starting player.`);
}
function reshuffle(g,random) {
  if(g.awaitingShuffle && g.discard.length) {
    g.deck=shuffle(g.discard.splice(0),random);g.awaitingShuffle=false;
    record(g,`The discard pile is shuffled. Draw pile ${g.exhaustions+1} of ${rulesFor(g.mode,g.players.length).deckPasses}.`);
  }
}
function draw(g,random) {
  reshuffle(g,random);
  requireThat(g.deck.length>0,'The deck and discard pile are empty. A player must harvest beans into the discard pile before drawing can continue.');
  const card=g.deck.shift();
  if(!g.deck.length) {
    g.exhaustions++;
    if(g.exhaustions===rulesFor(g.mode,g.players.length).deckPasses) g.finalTurn=true;
    else { g.awaitingShuffle=true; reshuffle(g,random); }
  }
  return card;
}
export function available(g,pid) {
  const p=g.players.find(p=>p.id===pid);
  return p?[...p.hand,...(g.players[g.active].id===pid?g.reveal:[])]:[];
}
function take(g,pid,ids) {
  const p=g.players.find(p=>p.id===pid), picked=available(g,pid).filter(c=>ids.includes(c.id));
  requireThat(picked.length===ids.length,'An offered card is no longer available.');
  p.hand=p.hand.filter(c=>!ids.includes(c.id));
  if(g.players[g.active].id===pid)g.reveal=g.reveal.filter(c=>!ids.includes(c.id));
  return picked;
}
function uniqueIds(ids) { return Array.isArray(ids)&&ids.length<=160&&ids.every(x=>typeof x==='string')&&new Set(ids).size===ids.length; }
function sameTypes(cards,want) { return cards.map(c=>c.type).sort().join(',')===[...want].sort().join(','); }
function invalidateOffers(g) { g.offers=g.offers.filter(o=>o.give.every(id=>available(g,o.from).some(c=>c.id===id))); }
function beginDrawOrFinish(g) {
  if(g.players.some(p=>p.pending.length))return;
  if(g.finalTurn) finish(g); else {g.phase='draw';g.drawIndex=0;}
}
// Pure transaction: callers receive a fresh state, so rejected commands cannot partially mutate a game.
function applyAction(state,pid,a,random=Math.random) {
  const g=structuredClone(state);
  requireThat(a&&typeof a.type==='string','Invalid action.');
  requireThat(g.phase!=='finished','This game has finished.');
  const p=g.players.find(p=>p.id===pid); requireThat(p,'You are not a player.');
  const active=g.players[g.active].id===pid;
  if(a.type==='harvest') {harvest(g,p,a.field);reshuffle(g,random);return g;}
  if(a.type==='plantHand') {
    requireThat(active&&g.phase==='hand','It is not your hand-planting phase.');
    requireThat(g.planted<2&&p.hand.length,'You may plant only the first two hand cards.');
    const card=p.hand[0];
    requireThat(a.expectedCard===undefined||a.expectedCard===card.id,'That bean is no longer at the front of your hand.');
    plant(p,card,a.field);p.hand.shift();g.planted++;
    record(g,`${p.name} plants ${BEANS[card.type].name} from hand.`,p.id,null,'plant');
  } else if(a.type==='beginTrade') {
    requireThat(active&&g.phase==='hand','It is not your hand-planting phase.');
    requireThat(g.planted>=1||!p.hand.length,'Plant your first card before trading.');
    g.phase='reveal';g.drawIndex=0;
  } else if(a.type==='drawOne') {
    requireThat(active&&['reveal','draw'].includes(g.phase),'Only the active player can advance this draw.');
    const card=draw(g,random);
    if(g.phase==='reveal') {
      g.reveal.push(card);g.drawIndex++;
      const revealed=g.drawIndex===2||g.finalTurn;
      record(g,`${p.name} reveals ${BEANS[card.type].name}.`,p.id,null,'dealMarket');
      if(revealed)g.phase='trade';
    } else {
      const receiver=g.mode==='base'?p:g.players[(g.active+g.drawIndex)%g.players.length];
      receiver.hand.push(card);g.drawIndex++;
      const drawn=g.drawIndex===rulesFor(g.mode,g.players.length).drawCount;
      record(g,`${receiver.name} draws one bean.`,receiver.id,null,'dealTurn');
      if(g.finalTurn) finish(g);
      else if(drawn) {
        g.active=(g.active+1)%g.players.length;g.turn++;g.phase='hand';g.planted=0;g.drawIndex=0;
        record(g,`${g.players[g.active].name}'s turn.`,g.players[g.active].id);
      }
    }
  } else if(a.type==='offer') {
    requireThat(g.phase==='trade','Trading is only available in phase 2.');
    const target=g.players.find(q=>q.id===a.to);
    requireThat(target&&target.id!==pid,'Choose another player.');
    requireThat(active||g.players[g.active].id===a.to,'Every trade must involve the active player.');
    requireThat(uniqueIds(a.give)&&Array.isArray(a.want)&&a.want.length<=160&&a.want.every(t=>beanTypes(g.mode,g.players.length).includes(t)),'Invalid offer.');
    requireThat(a.give.length+a.want.length>0,'An offer needs at least one bean.');
    requireThat(a.give.every(id=>available(g,pid).some(c=>c.id===id)),'You can only offer hand cards or your revealed cards, not fields or received beans.');
    requireThat(g.offers.filter(o=>o.from===pid).length<12,'Cancel an older offer first (12 open offers maximum).');
    g.offers.push({id:++g.offerSerial,from:pid,to:a.to,give:[...a.give],want:[...a.want]});
  } else if(a.type==='accept') {
    requireThat(g.phase==='trade','Trading has ended.');
    const o=g.offers.find(o=>o.id===a.offer);
    requireThat(o&&o.to===pid,'This offer is not addressed to you.');
    requireThat(uniqueIds(a.give),'Select distinct cards.');
    const cards=available(g,pid).filter(c=>a.give.includes(c.id));
    requireThat(cards.length===a.give.length&&sameTypes(cards,o.want),'Select exactly the requested beans from your hand or your revealed cards.');
    const received=take(g,o.from,o.give),sent=take(g,pid,a.give);
    const from=g.players.find(q=>q.id===o.from);
    for(const q of [from,p])q.stats??={trades:0,given:0,received:0,wasted:0};
    if(received.length&&sent.length){from.stats.trades++;p.stats.trades++;}
    else if(received.length){from.stats.given+=received.length;p.stats.received+=received.length;}
    else if(sent.length){p.stats.given+=sent.length;from.stats.received+=sent.length;}
    p.pending.push(...received);from.pending.push(...sent);
    g.offers=g.offers.filter(x=>x.id!==o.id);invalidateOffers(g);
    record(g,`${from.name} and ${p.name} agree a trade/gift (${received.length} for ${sent.length}).`,p.id,null,received.length&&sent.length?'cash':'gift');
  } else if(a.type==='cancel') {
    const o=g.offers.find(o=>o.id===a.offer);
    requireThat(g.phase==='trade'&&o&&(o.from===pid||o.to===pid),'You cannot cancel this offer.');
    g.offers=g.offers.filter(x=>x.id!==o.id);
  } else if(a.type==='endTrade') {
    requireThat(active&&g.phase==='trade','Only the active player can end trading.');
    p.pending.push(...g.reveal);g.reveal=[];g.offers=[];g.phase='plant';
    record(g,'Trading ends. Plant all received and remaining revealed beans.');
    beginDrawOrFinish(g);
  } else if(a.type==='plantReceived') {
    requireThat(g.phase==='plant','Received beans must wait until phase 3.');
    const idx=p.pending.findIndex(c=>c.id===a.card);requireThat(idx>=0,'Select one of your received beans.');
    const card=p.pending[idx];plant(p,card,a.field);p.pending.splice(idx,1);
    record(g,`${p.name} plants received ${BEANS[card.type].name}.`,p.id,null,'plant');
    beginDrawOrFinish(g);
  } else throw new Error('Unknown game action.');
  return g;
}
function undoMatches(g,last){
  return g.phase!=='finished'&&last.turn===g.turn&&
    (last.phase===g.phase||last.kind==='plantReceived'&&last.phase==='plant'&&g.phase==='draw'&&g.drawIndex===0);
}
// Private LIFO undo deltas store changed cards and log entries, never entire game snapshots.
export function act(state,pid,a,random=Math.random){
  if(a?.type==='autoPlant'){
    const player=state.players.find(p=>p.id===pid);
    requireThat(state.phase==='plant'&&player,'Auto-plant is only available during post-trade planting.');
    const moves=planReceivedPlanting(player.fields.map(f=>f[0]?.type??null),player.pending);
    requireThat(moves,'All received beans must fit without harvesting or digging up.');
    return moves.reduce((game,move)=>act(game,pid,move,random),state);
  }
  if(a?.type==='beginTradeAndReveal'){
    let next=act(state,pid,{type:'beginTrade'},random);
    while(next.phase==='reveal'&&(next.deck.length||next.discard.length))next=act(next,pid,{type:'drawOne'},random);
    return next;
  }
  if(a?.type==='drawRemaining'){
    requireThat(state.phase==='draw'&&state.players[state.active].id===pid,'Only the active player can finish the draw phase.');
    requireThat(state.deck.length||state.discard.length,'Harvest beans into the discard pile before drawing can continue.');
    let next=state;const turn=state.turn;
    while(next.phase==='draw'&&next.turn===turn&&(next.deck.length||next.discard.length))next=act(next,pid,{type:'drawOne'},random);
    return next;
  }

  const history=state.undo??[];
  if(a?.type==='undo'){
    const last=history.at(-1);
    requireThat(state.phase!=='finished'&&last?.pid===pid,'No recent planting or harvest is available to undo.');
    requireThat(undoMatches(state,last),'The phase has changed.');
    const restored=structuredClone(state),p=restored.players.find(q=>q.id===pid);
    if(last.kind==='harvest'){
      p.fields[last.field]=structuredClone(last.cards);p.coins.length=last.coinCount;
      if(last.shuffle){
        restored.deck=structuredClone(last.shuffle.deck);
        restored.discard=structuredClone(last.shuffle.discard);
        restored.awaitingShuffle=last.shuffle.awaitingShuffle;
      }else restored.discard.length=last.discardCount;
      if(last.stats)p.stats=structuredClone(last.stats);else delete p.stats;
    }else{
      const card=p.fields[last.field].pop();
      if(last.kind==='plantHand')p.hand.unshift(card);
      else p.pending.splice(last.pendingIndex,0,card);
    }
    restored.planted=last.planted;
    restored.phase=last.phase;
    restored.drawIndex=last.drawIndex??restored.drawIndex;
    const logCount=last.logCount??1;
    restored.log.splice(-logCount);
    restored.logEntries?.splice(-logCount);
    if(last.droppedLog){
      restored.log.unshift(...last.droppedLog);
      restored.logEntries.unshift(...last.droppedLogEntries);
    }else{
      if(last.logFirst!==undefined)restored.log.unshift(last.logFirst);
      if(last.logEntryFirst!==undefined)restored.logEntries.unshift(last.logEntryFirst);
    }
    if(Object.hasOwn(last,'logSequence')){
      if(last.logSequence===null)delete restored.logSequence;
      else restored.logSequence=last.logSequence;
    }
    restored.undo=history.slice(0,-1);return restored;
  }
  const {undo,...before}=state;
  const after=applyAction(before,pid,a,random);
  const completedPlanting=a.type==='plantReceived'&&after.phase==='draw';
  const shuffled=a.type==='harvest'&&before.awaitingShuffle&&!after.awaitingShuffle;
  const beforeFinalDraw=before.phase==='plant'||before.phase==='draw'&&before.drawIndex===0;
  const reversible=['plantHand','plantReceived','harvest'].includes(a.type)&&
    (after.phase===before.phase||completedPlanting)&&after.turn===before.turn&&after.phase!=='finished'&&
    (!shuffled||beforeFinalDraw);
  after.undo=[];
  if(reversible){
    const p=before.players.find(q=>q.id===pid);
    const logCount=after.logSequence-(before.logSequence??0);
    const entry={pid,kind:a.type,phase:before.phase,turn:before.turn,field:a.field,planted:before.planted,drawIndex:before.drawIndex,logSequence:before.logSequence??null,logCount};
    const dropped=Math.max(0,before.log.length+logCount-100);
    if(dropped){
      entry.droppedLog=before.log.slice(0,dropped);
      entry.droppedLogEntries=before.logEntries?.slice(0,dropped)??entry.droppedLog.map(text=>({text,actor:null,gold:null}));
    }
    if(a.type==='harvest')Object.assign(entry,{cards:structuredClone(p.fields[a.field]),coinCount:p.coins.length,discardCount:before.discard.length,stats:p.stats?structuredClone(p.stats):null});
    if(shuffled)entry.shuffle={deck:before.deck,discard:before.discard,awaitingShuffle:before.awaitingShuffle};
    if(a.type==='plantReceived')entry.pendingIndex=p.pending.findIndex(c=>c.id===a.card);
    after.undo=[...history,entry].slice(-20);
  }
  return after;
}
export function viewGame(g,pid) {
  if(!g)return null;
  const last=g.undo?.at(-1);
  return {id:g.id??null,canUndo:!!last&&last.pid===pid&&undoMatches(g,last),statsComplete:g.statsVersion===1,finalFields:g.finalFields??null,ruleset:RULESET,deckPasses:rulesFor(g.mode,g.players.length).deckPasses,mode:g.mode,phase:g.phase,active:g.active,starting:g.starting,turn:g.turn,planted:g.planted,drawIndex:g.drawIndex,
    deckCount:g.deck.length,discardCount:g.discard.length,discardTop:g.discard.at(-1)?.type??null,exhaustions:g.exhaustions,awaitingShuffle:g.awaitingShuffle,finalTurn:g.finalTurn,
    startedAt:g.startedAt??null,finishedAt:g.finishedAt??null,
    outcome:g.outcome??null,reveal:g.reveal,log:g.log,logSequence:g.logSequence??0,logEntries:g.logEntries??g.log.map(text=>({text,actor:null,gold:null})),winner:g.winner,ranking:g.ranking??null,
    players:g.players.map(p=>({id:p.id,name:p.name,stats:p.id===pid||g.phase==='finished'?(p.stats??{trades:0,given:0,received:0,wasted:0}):undefined,handCount:p.hand.length,hand:p.id===pid?p.hand:undefined,
      gold:p.id===pid||g.phase==='finished'?p.coins.length:undefined,pending:p.pending,
      fields:p.fields.map((f,i)=>({type:f[0]?.type??null,count:f.length,value:f.length?payout(f[0].type,f.length):0,canHarvest:g.phase!=='finished'&&canHarvest(p,i)}))})),
    offers:g.offers.map(o=>({...o,give:available(g,o.from).filter(c=>o.give.includes(c.id))}))};
}
// Party stats: the engine's final ranking (coins, then clockwise distance from the starter) is the finishing order.
// An agreed draw ends the game with no ranking, so it reports nothing.
export function result(g) {
  if(g?.phase!=='finished'||!g.ranking)return null;
  return {kind:'versus',mode:g.mode==='base'?null:g.mode,sides:g.ranking.map((r,i)=>({players:[r.id],place:i+1})),scores:Object.fromEntries(g.ranking.map(r=>[r.id,r.score]))};
}
