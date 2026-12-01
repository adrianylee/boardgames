import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, join, act, configure} from '../src/engine.js';
import {seatRoom, autoStart} from '../../shared/party/server.js';

const ticket = (o, b = 0) => ({m: 'm1', g: 'heat', c: 'ABCD', r: [{p: 'h', n: 'Host', c: {}}, {p: 'g', n: 'Guest', c: {}}], b, bl: 'hard', o, a: true});
const seat = (o, b = 0) => seatRoom(ticket(o, b), {createRoom, join, addBot: s => act(s, s.host, {type: 'addBot', level: 'hard'}), configure});

test("the hub's circuit, laps, modules and bots reach a race that starts by itself", () => {
  const state = seat({track: 'schwarzwald', laps: 1, garage: 'advanced', weather: true, road: true}, 2);
  assert.deepEqual(state.players.map(p => p.bot), [null, null, 'hard', 'hard']);
  const record = {state, party: {auto: true}};
  autoStart(record, ['h', 'g'], act);
  const s = record.state;
  assert.equal(s.phase, 'race', 'no second setup page: the race started');
  assert.equal(s.race.trackId, 'schwarzwald');
  assert.equal(s.race.laps, 1);
  assert.equal(s.race.cars.length, 4);
  assert.deepEqual(s.options.modules, {garage: 'advanced', weather: true, road: true});
  assert.equal(s.race.options.garage, 'advanced');
  assert.ok(s.race.weather, 'a weather token was drawn');
});

test('defaults apply without choices, and a lap count the circuit cannot run falls back to one it can', () => {
  const d = seat({});
  assert.equal(d.options.track, 'mesa');
  assert.equal(d.options.laps, 2);
  assert.deepEqual(d.options.modules, {garage: 'off', weather: false, road: false});
  assert.equal(seat({track: 'mesa', laps: 1}).options.laps, 2);
  assert.equal(seat({track: 'fjord', laps: 3}).options.laps, 2);
});
