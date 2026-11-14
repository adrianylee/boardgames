// Rio Grande Games Bohnanza Version 5.0 (2017), pages 2, 5–7.
// Shared by room setup, the authoritative engine, and the rules reminders.
import { BEANS, beanTypes } from './beans.js';
export const RULESET = 'rio-grande-2017';
export const NUDGE_COOLDOWN_MS = 15000;
export function planReceivedPlanting(fieldTypes,pending) {
  if(!pending.length)return null;
  const types=[...fieldTypes];
  const moves=[];
  for(const card of pending) {
    let field=types.indexOf(card.type);
    if(field<0)field=types.indexOf(null);
    if(field<0)return null;
    types[field]=card.type;
    moves.push({type:'plantReceived',card:card.id,field});
  }
  return moves;
}
export function nudgeTargets(game, sender) {
  if (!game || game.phase === 'finished') return [];
  const waiting = game.phase === 'plant' ? game.players.filter(p => p.pending.length) : [game.players[game.active]];
  return waiting.filter(p => p.id !== sender);
}
export function rulesFor(mode, seats) {
  if(!['base','expanded'].includes(mode))throw Error('Choose a Rio Grande game type.');
  if(!Number.isInteger(seats)||seats<3||seats>(mode==='base'?5:7))throw Error('Rio Grande base rooms need 3–5 seats; expansion rooms need 3–7.');
  return {
    id:RULESET, label:mode==='base'?'Rio Grande · Base game':'Rio Grande · Expansion',
    fields:seats===3?3:2, startingHand:5, drawEach:mode==='expanded',
    drawCount:mode==='base'?3:seats, deckPasses:mode==='expanded'&&seats===3?2:3,
    types:beanTypes(mode,seats),
    totalCards:beanTypes(mode,seats).reduce((sum,t)=>sum+BEANS[t].count,0)
  };
}
export function ruleSummaryParts(mode,seats) {
  const r=rulesFor(mode,seats);
  return {
    setup:`${r.label} · ${seats} players · ${r.fields} fields each · ${r.totalCards} beans`,
    turn:`${r.drawEach?'Everyone draws 1 clockwise, active player first.':'Active player draws 3 at turn end.'} End on deck exhaustion ${r.deckPasses} (${r.deckPasses-1} reshuffle${r.deckPasses===2?'':'s'}).`
  };
}
export function rulesSummary(mode,seats) {
  const {setup,turn}=ruleSummaryParts(mode,seats);
  return `${setup}. ${turn}`;
}
