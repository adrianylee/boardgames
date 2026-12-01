import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act} from '../src/engine.js';
import {seatRoom,autoStart} from '../../shared/party/server.js';
import {addBot} from '../../shared/party/bots.js';
import {configure} from '../src/party-settings.js';

const roster=['h','g','i','j'].map((p,i)=>({p,n:`P${i}`,c:{}}));
const ticket=(o,b=1)=>({m:'m1',g:'avalon',c:'ABCD',r:roster,b,bl:'hard',o,a:true});
const seat=o=>seatRoom(ticket(o),{createRoom,join,addBot:s=>addBot(s,join,'hard'),configure});

test('the hub lobby choices become the table config, then the game starts by itself',()=>{
 const o={lady:true,plots:true,percival:true,morgana:true,rogues:true,assassinRole:'morgana'};
 const record={state:seat(o),party:{auto:true}};
 const {config,players}=record.state;
 assert.equal(players.length,5);assert.ok(players.some(p=>p.bot==='hard'),'lobby bot is seated');
 assert.deepEqual(config.modules.sort(),['lady','plots']);
 assert.deepEqual(config.roles.sort(),['morgana','percival','rogues']);
 assert.equal(config.assassinRole,'morgana');assert.equal(config.plotDeck.length,7);
 autoStart(record,['h','g','i','j'],act);
 const s=record.state;
 assert.notEqual(s.phase,'lobby');
 const roles=s.players.map(p=>p.role);
 for(const r of ['percival','morgana','goodRogue','evilRogue'])assert.ok(roles.includes(r),r);
 assert.equal(s.players.find(p=>p.role==='morgana').assassin,true);
 assert.ok(s.lady);assert.equal(s.plotDeck.length+s.pendingPlots.length,7);
});
test('with no choices the base game is configured',()=>{
 const s=seat({},0);assert.deepEqual(s.config,{roles:[],modules:[],assassinRole:'assassin',plotDeck:[]});
});
