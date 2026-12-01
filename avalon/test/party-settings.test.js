import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act,result,view,botMoves,PLOT_DECK_SMALL,PLOT_DECK_LARGE} from '../src/engine.js';
import {seatRoom,seatLate,autoStart,trackResult} from '../../shared/party/server.js';
import {addBot,nextBotMove} from '../../shared/party/bots.js';
import {configure,partyJoin} from '../src/party-settings.js';

const person=i=>({p:`u${i}`,n:`P${i}`,c:{}});
const roster=n=>Array.from({length:n},(_,i)=>person(i));
const ticket=(r,you,o={},b=0)=>({m:'m1',g:'avalon',c:'ABCD',r,b,bl:'hard',o,a:false,you});
const table=(r,o,b)=>({state:seatRoom(ticket(r,'u0',o,b),{createRoom,join:partyJoin,addBot:s=>addBot(s,partyJoin,'hard'),configure}),party:{m:'m1',g:'avalon',auto:false,seq:0,outbox:[]}});

test('the hub lobby choices become the table config, and the table waits for the host\'s own Start',()=>{
 const o={lady:true,plots:true,percival:true,morgana:true,rogues:true,assassinRole:'morgana'};
 const record=table(roster(4),o,1);
 const {config,players}=record.state;
 assert.equal(players.length,5);assert.ok(players.some(p=>p.bot==='hard'),'lobby bot is seated');
 assert.deepEqual(config.modules.sort(),['lady','plots']);
 assert.deepEqual(config.roles.sort(),['morgana','percival','rogues']);
 assert.equal(config.assassinRole,'morgana');assert.equal(config.plotDeck.length,7);
 autoStart(record,['u0','u1','u2','u3'],act);
 assert.equal(record.state.phase,'lobby','a setup table does not auto-start');
 assert.deepEqual(view(record.state,'u1').config,config,'a guest sees every setting');
 assert.throws(()=>act(record.state,'u1',{type:'configure',roles:[]}),/host/);
 assert.equal(nextBotMove(record.state,act,botMoves),null,'the bot waits for the host');
 act(record.state,'u0',{type:'start'});
 const s=record.state;
 assert.notEqual(s.phase,'lobby');
 const roles=s.players.map(p=>p.role);
 for(const r of ['percival','morgana','goodRogue','evilRogue'])assert.ok(roles.includes(r),r);
 assert.equal(s.players.find(p=>p.role==='morgana').assassin,true);
 assert.ok(s.lady);assert.equal(s.plotDeck.length+s.pendingPlots.length,7);
 assert.equal(s.players.filter(p=>p.bot).length,1,'the hub bot plays in the game');
});

test('with no choices the base game is configured',()=>{
 assert.deepEqual(table(roster(5),{},0).state.config,{roles:[],modules:[],assassinRole:'assassin',plotDeck:[]});
});

test('configure does not throw at a table too small for the chosen roles; Start still checks',()=>{
 const o={percival:true,morgana:true,mordred:true,oberon:true,lunatic:true,assassinRole:'assassin'};
 const s=table(roster(2),o,0).state;
 assert.ok(s.config.roles.includes('mordred'));
 assert.throws(()=>act(s,'u0',{type:'start'}),/five to ten|Avalon needs/);
});

test('latecomers fill the table to ten, a full table refuses, and the table reports each change once',()=>{
 const r=roster(8),record=table(r,{});
 trackResult(record,result,{join:partyJoin});
 for(let i=8;i<10;i++){r.push(person(i));assert.equal(seatLate(record,ticket(r,`u${i}`),{join:partyJoin}),null);}
 trackResult(record,result,{join:partyJoin});
 r.push(person(10));
 assert.match(seatLate(record,ticket(r,'u10'),{join:partyJoin}),/ten|full/i);
 assert.deepEqual(record.party.outbox.map(x=>x.table),['open','full']);
});

test('a latecomer who crosses six players gets the larger reference Plot deck, while a custom deck is kept',()=>{
 const r=roster(6),record=table(r,{plots:true});
 assert.deepEqual(record.state.config.plotDeck,PLOT_DECK_SMALL);
 r.push(person(6));
 assert.equal(seatLate(record,ticket(r,'u6'),{join:partyJoin}),null);
 assert.deepEqual(record.state.config.plotDeck,PLOT_DECK_LARGE);
 act(record.state,'u0',{type:'start'});
 assert.notEqual(record.state.phase,'lobby');
 const custom=table(roster(6),{plots:true});
 const deck=['lead','lead','ambush','ambush','king','honor','king'];
 act(custom.state,'u0',{type:'configure',plotDeck:deck});
 assert.equal(seatLate(custom,ticket([...roster(6),person(6)],'u6'),{join:partyJoin}),null);
 assert.deepEqual(custom.state.config.plotDeck,deck);
});

test('after the host\'s Start a late ticket is refused and the table reports that it began',()=>{
 const r=roster(5),record=table(r,{});
 trackResult(record,result,{join:partyJoin});
 act(record.state,'u0',{type:'start'});
 r.push(person(5));
 assert.match(seatLate(record,ticket(r,'u5'),{join:partyJoin}),/already started/);
 trackResult(record,result,{join:partyJoin});
 trackResult(record,result,{join:partyJoin});
 assert.deepEqual(record.party.outbox.map(x=>x.table),['open','begun']);
});
