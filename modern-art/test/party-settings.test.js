import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom,join,act} from '../src/engine.js';
import {addBot} from '../../shared/party/bots.js';
import {seatRoom,autoStart} from '../../shared/party/server.js';

test('the lobby has no game options; its bots are seated and the table starts by itself with the first collector opening',()=>{
 const t={m:'m1',g:'modern-art',c:'ABCD',r:[{p:'h',n:'Host',c:{}},{p:'g',n:'Guest',c:{}}],b:2,bl:'hard',o:{},a:true};
 const record={state:seatRoom(t,{createRoom,join,addBot:s=>addBot(s,join,t.bl)}),party:{auto:true}};
 autoStart(record,['h','g'],act);
 const s=record.state;
 assert.equal(s.phase,'offer','no second setup page');
 assert.equal(s.players.length,4);
 assert.deepEqual(s.players.filter(p=>p.bot).map(p=>p.bot),['hard','hard']);
 assert.equal(s.turn,0,'the host opens the sale, as at the table');
 assert.deepEqual(s.players.map(p=>p.hand.length),[9,9,9,9],'four players are dealt nine works');
});
