// Optional online controls use the same validated game actions.
import { act, canHarvest, payout, record, requireThat } from './engine.js';
import { NUDGE_COOLDOWN_MS, nudgeTargets } from '../public/rules.js';
export const majority = n => Math.floor(n/2)+1;
export const SKIP_DELAY_MS = 120000;
const key = g => `${g.turn}:${g.players[g.active].id}`;
export function tidyControls(room,now=Date.now()) {
  const g=room.game;
  room.marketKept=(room.marketKept??[]).filter(id=>g?.reveal.some(c=>c.id===id));
  if(!g||g.phase==='finished'){room.votes={skip:[],draw:[],turn:null};room.autoTurn=null;room.turnClock=null;return;}
  if(room.turnClock?.key!==key(g))room.turnClock={key:key(g),startedAt:now};
  room.votes??={skip:[],draw:[],turn:key(g)};
  if(room.votes.turn!==key(g)){room.votes.skip=[];room.votes.plantSkip={};room.votes.turn=key(g);}
  if(g.phase==='plant') {
    room.votes.skip=[];
    const ballots=room.votes.plantSkip??{};
    room.votes.plantSkip=Object.fromEntries(g.players.filter(p=>p.pending.length&&ballots[p.id]?.length).map(p=>[p.id,ballots[p.id]]));
  } else delete room.votes.plantSkip;
  if(room.autoTurn&&room.autoTurn!==key(g))room.autoTurn=null;
}
function plantMove(p,card,type) {
  let field=p.fields.findIndex(f=>f[0]?.type===card.type);
  if(field<0)field=p.fields.findIndex(f=>!f.length);
  if(field>=0)return {type,field,card:card.id};
  const harvest=p.fields.map((f,i)=>({i,n:f.length,gold:payout(f[0].type,f.length)}))
    .filter(x=>canHarvest(p,x.i)).sort((a,b)=>a.gold-b.gold||a.n-b.n||a.i-b.i)[0];
  return {type:'harvest',field:harvest.i};
}
function completePlanting(room,pid,random) {
  let p=room.game.players.find(p=>p.id===pid);
  while(room.game.phase==='plant'&&p.pending.length) {
    room.game=act(room.game,pid,plantMove(p,p.pending[0],'plantReceived'),random);
    p=room.game.players.find(p=>p.id===pid);
  }
  room.game.undo=[];
}
// One move at a time, exclusively through act(): no bypass of planting/protection/draw rules.
export function continueAutoTurn(room, random=Math.random) {
  tidyControls(room);if(room.autoTurn)room.game.undo=[];
  for(let steps=0;room.autoTurn&&steps<500;steps++) {
    const g=room.game,p=g.players[g.active];let move;
    if(g.awaitingShuffle&&!g.discard.length) {
      const i=p.fields.findIndex((f,i)=>canHarvest(p,i)&&f.length>payout(f[0]?.type,f.length));
      if(i<0)return; // Only another player's voluntary harvest can refill the deck.
      move={type:'harvest',field:i};
    } else if(g.phase==='hand')move=!g.planted&&p.hand.length?plantMove(p,p.hand[0],'plantHand'):{type:'beginTrade'};
    else if(g.phase==='reveal'||g.phase==='draw')move={type:'drawOne'};
    else if(g.phase==='trade')move={type:'endTrade'};
    else if(g.phase==='plant') {
      if(!p.pending.length)return; // Never choose another player's required planting.
      move=plantMove(p,p.pending[0],'plantReceived');
    } else return;
    room.game=act(g,p.id,move,random);room.game.undo=[];tidyControls(room);
  }
  requireThat(!room.autoTurn,'Automatic turn exceeded its move limit.');
}
function skipEligible(room,target,onlinePlayers,now) {
  return onlinePlayers?.has(target.id)===false||now>=room.turnClock.startedAt+SKIP_DELAY_MS;
}
function hasMajority(voters,onlinePlayers,seats) {
  return voters.filter(id=>onlinePlayers?.has(id)??true).length>=majority(onlinePlayers?.size??seats);
}
export function settleVotes(room,onlinePlayers,random,now) {
  const g=room.game;
  if(!g||g.phase==='finished')return false;
  if(hasMajority(room.votes.draw,onlinePlayers,g.players.length)) {
    g.undo=[];g.phase='finished';g.outcome='agreed-draw';g.winner=null;g.ranking=null;g.offers=[];
    record(g,'A majority agreed to end this game as a draw. No winner or final harvest was declared.');
    return true;
  }
  const planting=g.phase==='plant';
  if(!planting&&room.autoTurn)return false;
  const targets=planting?g.players.filter(p=>p.pending.length):[g.players[g.active]];
  let approved=false;
  for(const target of targets) {
    const voters=(planting?room.votes.plantSkip?.[target.id]:room.votes.skip)??[];
    if(!hasMajority(voters,onlinePlayers,g.players.length)||!skipEligible(room,target,onlinePlayers,now))continue;
    room.game.undo=[];
    if(planting) {
      record(room.game,`A majority asked to complete ${target.name}'s required planting.`);
      completePlanting(room,target.id,random);
    } else {
      room.autoTurn=key(g);room.votes.skip=[];
      record(g,`A majority asked to complete ${target.name}'s turn legally, without trades.`);
    }
    approved=true;
  }
  return approved;
}
export function tableAction(room,pid,a,random=Math.random,now=Date.now(),onlinePlayers=null) {
  const g=room.game;requireThat(g&&g.phase!=='finished','The game is not in progress.');
  const p=g.players.find(p=>p.id===pid);requireThat(p,'You are not seated.');tidyControls(room,now);
  if(a.type==='keepMarket') {
    requireThat(g.players[g.active].id===pid&&['reveal','trade'].includes(g.phase),'Only the active player can mark market beans.');
    requireThat(g.reveal.some(c=>c.id===a.card)&&typeof a.keep==='boolean','Choose a revealed bean.');
    room.marketKept=room.marketKept.filter(id=>id!==a.card);if(a.keep)room.marketKept.push(a.card);
  } else if(a.type==='remindTurn') {
    const targets=nudgeTargets(g,pid);
    const target=a.to===undefined?targets[0]:targets.find(p=>p.id===a.to);
    requireThat(target,'Choose another player who still needs to act.');
    room.reminderTimes??={};
    requireThat(now-(room.reminderTimes[pid]??-Infinity)>=NUDGE_COOLDOWN_MS,`Please wait ${NUDGE_COOLDOWN_MS/1000} seconds before sending another nudge.`);
    room.reminderTimes[pid]=now;
    room.reminder={id:crypto.randomUUID(),to:target.id,from:p.name,turn:g.turn,phase:g.phase,at:now};
  } else if(a.type==='vote') {
    requireThat(['skip','draw'].includes(a.kind)&&typeof a.yes==='boolean','Choose a valid vote.');
    const skipping=a.kind==='skip',planting=skipping&&g.phase==='plant';
    let target,ballots=room.votes,ballotKey=a.kind,description='end the game as a draw';
    if(skipping) {
      requireThat(a.turn===undefined||a.turn===g.turn,'The turn changed. Review the skip vote and try again.');
      requireThat(a.scope===undefined||a.scope===(planting?'plant':'turn'),'The phase changed. Review the skip vote and try again.');
      target=planting?nudgeTargets(g,pid).find(p=>p.id===a.to):g.players[g.active];
      requireThat(target&&(a.to===undefined||target.id===a.to),'Choose a player who still needs to act.');
      requireThat(planting||!room.autoTurn,'This turn is already being completed automatically.');
      requireThat(!a.yes||skipEligible(room,target,onlinePlayers,now),'Wait two minutes from the start of this turn before voting to skip.');
      if(planting){ballots=room.votes.plantSkip;ballotKey=target.id;}
      description=`skip ${target.name}'s ${planting?'planting':'turn'}`;
    }
    requireThat(!a.yes||onlinePlayers?.has(pid)!==false,'Reconnect to the table before voting.');
    const previous=ballots[ballotKey]??[];
    if(previous.includes(pid)!==a.yes){
      room.voteSequence=(room.voteSequence??0)+1;
      // Votes are external events, so close undo before appending their log entries.
      g.undo=[];record(g,`${p.name} ${a.yes?'votes':'withdraws their vote'} to ${description}.`);
    }
    const list=previous.filter(id=>id!==pid);if(a.yes)list.push(pid);ballots[ballotKey]=list;
    settleVotes(room,onlinePlayers,random,now);
  } else throw Error('Unknown table control.');
  continueAutoTurn(room,random);tidyControls(room);
}
