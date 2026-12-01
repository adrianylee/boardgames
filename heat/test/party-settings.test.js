import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, join, act, configure, botToMove} from '../src/engine.js';
import {seatRoom, seatLate, autoStart, trackResult} from '../../shared/party/server.js';

const ticket = (o, b = 0) => ({m: 'm1', g: 'heat', c: 'ABCD', r: [{p: 'h', n: 'Host', c: {}}, {p: 'g', n: 'Guest', c: {}}], b, bl: 'hard', o, a: false});
const seat = (o, b = 0) => seatRoom(ticket(o, b), {createRoom, join, addBot: s => act(s, s.host, {type: 'addBot', level: 'hard'}), configure});

test("the hub's circuit, laps, modules and bots reach the setup screen, and the host's Start begins the race", () => {
  const state = seat({track: 'schwarzwald', laps: 1, garage: 'advanced', weather: true, road: true}, 2);
  assert.deepEqual(state.players.map(p => p.bot), [null, null, 'hard', 'hard']);
  const record = {state, party: {auto: false}};
  autoStart(record, ['h', 'g'], act);
  assert.equal(record.state.phase, 'lobby', 'the table waits on its setup screen');
  act(record.state, 'h', {type: 'start'});
  const s = record.state;
  assert.equal(s.phase, 'race');
  assert.equal(s.race.trackId, 'schwarzwald');
  assert.equal(s.race.laps, 1);
  assert.equal(s.race.cars.length, 4);
  assert.deepEqual(s.options.modules, {garage: 'advanced', weather: true, road: true});
  assert.equal(s.race.options.garage, 'advanced');
  assert.ok(s.race.weather, 'a weather token was drawn');
  assert.equal(s.players.filter(p => p.bot === 'hard').length, 2, 'the lobby bots race');
});

test('defaults apply without choices, and a lap count the circuit cannot run falls back to one it can', () => {
  const d = seat({});
  assert.equal(d.options.track, 'mesa');
  assert.equal(d.options.laps, 2);
  assert.deepEqual(d.options.modules, {garage: 'off', weather: false, road: false});
  assert.equal(seat({track: 'mesa', laps: 1}).options.laps, 2);
  assert.equal(seat({track: 'fjord', laps: 3}).options.laps, 2);
});

const roster = n => Array.from({length: n}, (_, i) => ({p: 'p' + i, n: 'P' + i, c: {}}));
const lateTicket = n => ({m: 'm1', g: 'heat', c: 'ABCD', a: false, you: 'p' + (n - 1), r: roster(n)});
const track = record => trackResult(record, () => null, {join});

test('a latecomer is seated while the table is in setup, keeping the chosen circuit', () => {
  const record = {state: seat({track: 'mesa', laps: 3}), party: {auto: false}};
  assert.equal(seatLate(record, {...lateTicket(3), r: [...ticket({}).r, {p: 'p2', n: 'Late', c: {}}], you: 'p2'}, {join}), null);
  assert.deepEqual(record.state.players.map(p => p.id).slice(0, 3), ['h', 'g', 'p2']);
  assert.equal(record.state.options.laps, 3);
});

test('latecomers are refused by a full grid and after Start, and the table reports open, full, begun', () => {
  const record = {state: seat({}, 3), party: {m: 'm1', g: 'heat', auto: false, seq: 0, outbox: []}};
  track(record);
  assert.equal(seatLate(record, {r: [{p: 'x1', n: 'X1', c: {}}], you: 'x1'}, {join}), null);
  assert.equal(record.state.players.length, 6);
  track(record);
  assert.match(seatLate(record, {r: [{p: 'x2', n: 'X2', c: {}}], you: 'x2'}, {join}), /full/);
  act(record.state, 'h', {type: 'start'});
  track(record);
  track(record);
  assert.deepEqual(record.party.outbox.map(o => o.table), ['open', 'full', 'begun']);
  assert.match(seatLate(record, {r: [{p: 'x3', n: 'X3', c: {}}], you: 'x3'}, {join}), /already started/);
});

test('hub bots seated on the setup screen race once the host starts', () => {
  const record = {state: seat({}, 1), party: {auto: false}};
  act(record.state, 'h', {type: 'start'});
  assert.ok(record.state.players.some(p => p.bot), 'a bot is on the grid');
  assert.equal(botToMove(record.state), true, 'a bot has a move to make');
});
