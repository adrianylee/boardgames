import test from 'node:test';
import assert from 'node:assert/strict';
import {TRACKS, TRACK_BY_ID, getTrack} from '../public/tracks.js';
import {createRoom, join, act, view, upgrade, botToMove, waitingSeat, waitingSeats, botMove, botDelay, MAX_CARS, result} from '../src/engine.js';

const rng = () => 0.42;
function lobby(guests = ['Ben']) {
  const s = createRoom('ABCD', 'Ana', 'a');
  guests.forEach((name, i) => join(s, name, 'g' + i));
  return s;
}
function runBots(s, limit = 30000) {
  for (let i = 0; i < limit && botToMove(s); i++) { const seat = waitingSeat(s); act(s, s.players[seat].id, botMove(s, seat), rng); }
}
const pickPlan = (s, id) => {
  const me = view(s, id).race.me;
  const gear = me.decision.plan.gears[0].gear;
  return {type: 'plan', gear, cards: me.hand.filter(c => c.kind !== 'heat').slice(0, gear).map(c => c.id)};
};

test('joining fills seats in order, keeps names apart and stops at six cars', () => {
  const s = lobby(['Ben', 'ben']);
  assert.deepEqual(s.players.map(p => p.name), ['Ana', 'Ben', 'ben 2']);
  for (let i = 0; i < 3; i++) act(s, 'a', {type: 'addBot', level: i % 2 ? 'hard' : 'normal'});
  assert.equal(s.players.length, MAX_CARS);
  assert.deepEqual(s.players.slice(3).map(p => p.bot), ['normal', 'hard', 'normal']);
  assert.throws(() => join(s, 'Late', 'z'), /full/);
  assert.throws(() => act(s, 'a', {type: 'addBot'}), /full/);
});

test('only the host changes settings, and laps follow the chosen circuit', () => {
  const s = lobby();
  assert.throws(() => act(s, 'g0', {type: 'opts', track: TRACKS[1].id}), /host/);
  assert.throws(() => act(s, 'a', {type: 'opts', track: 'nowhere'}), /circuit/);
  assert.throws(() => act(s, 'a', {type: 'opts', track: '__proto__'}), /circuit/);
  for (const t of TRACKS) {
    act(s, 'a', {type: 'opts', track: t.id});
    assert.ok(t.laps.includes(s.options.laps), `${t.id} starts on one of its own lap counts`);
    for (const laps of [1, 2, 3]) {
      if (t.laps.includes(laps)) { act(s, 'a', {type: 'opts', laps}); assert.equal(s.options.laps, laps); }
      else assert.throws(() => act(s, 'a', {type: 'opts', laps}), /laps/);
    }
  }
  assert.throws(() => act(s, 'a', {type: 'opts', pace: 3}), /pace/);
  act(s, 'a', {type: 'opts', pace: 4});
  assert.equal(s.options.pace, 4);
});

test('the host removes players and bots in the lobby, never themselves', () => {
  const s = lobby();
  act(s, 'a', {type: 'addBot'});
  assert.throws(() => act(s, 'g0', {type: 'kick', seat: 2}), /host/);
  assert.throws(() => act(s, 'a', {type: 'kick', seat: 0}), /yourself/);
  act(s, 'a', {type: 'kick', seat: 1});
  assert.deepEqual(s.players.map(p => p.id), ['a', 'bot-1']);
});

test('a race needs two cars and locks the lobby once it starts', () => {
  const s = createRoom('ABCD', 'Ana', 'a');
  assert.throws(() => act(s, 'a', {type: 'start'}, rng), /at least 2/);
  act(s, 'a', {type: 'addBot'});
  act(s, 'a', {type: 'start'}, rng);
  assert.equal(s.phase, 'race');
  assert.equal(s.events.at(-1).type, 'start');
  assert.throws(() => join(s, 'Late', 'z'), /started/);
  assert.throws(() => act(s, 'a', {type: 'opts', track: TRACKS[1].id}), /lobby/);
  assert.throws(() => act(s, 'a', {type: 'addBot'}), /lobby/);
  act(s, 'a', {type: 'opts', pace: 2});
  assert.equal(s.options.pace, 2);
});

test('a view shows your own hand and only counts for everyone else', () => {
  const s = lobby();
  act(s, 'a', {type: 'start'}, rng);
  const mine = view(s, 'a'), theirs = view(s, 'g0');
  assert.equal(mine.you, 0);
  assert.equal(mine.race.me.hand.length, 7);
  assert.deepEqual(mine.race.me.hand, s.race.cars[0].hand);
  assert.deepEqual(theirs.race.me.hand, s.race.cars[1].hand);
  for (const c of mine.race.cars) for (const k of ['hand', 'deck', 'discard', 'engine', 'play']) assert.equal(typeof c[k], 'number', `${k} is a count`);
  const leak = JSON.stringify(theirs);
  for (const c of [...s.race.cars[0].hand, ...s.race.cars[0].deck]) assert.ok(!leak.includes(`"${c.id}"`), `card ${c.id} leaked`);
  assert.equal(view(s, 'stranger').race.me, null);
});

test('everyone plans at once, face down, and resolution waits for the last plan', () => {
  const s = lobby();
  act(s, 'a', {type: 'start'}, rng);
  assert.deepEqual(view(s, 'a').race.waiting, [0, 1]);
  assert.throws(() => act(s, 'a', {type: 'react'}), /Not your react/);
  const plan = pickPlan(s, 'g0');
  act(s, 'g0', plan);
  assert.throws(() => act(s, 'g0', plan), /Not your plan/);
  const seen = view(s, 'a');
  assert.deepEqual(seen.race.planned, [1]);
  assert.deepEqual(seen.race.waiting, [0]);
  assert.equal(seen.race.cars[1].play, plan.gear);
  assert.equal(seen.race.shown, null);
  assert.ok(!seen.events.some(e => e.type === 'reveal'), 'nothing is revealed before the last plan');
  for (const id of plan.cards) assert.ok(!JSON.stringify(seen).includes(`"${id}"`), 'a planned card stays hidden');
  act(s, 'a', pickPlan(s, 'a'));
  const after = view(s, 'g0');
  assert.ok(after.events.some(e => e.type === 'resolve'));
  const reveal = after.events.find(e => e.type === 'reveal');
  assert.ok(reveal.cards.length > 0, 'the first car to move shows its cards to everyone');
  assert.ok(['react', 'slip', 'discard', 'plan'].includes(after.race.phase));
});

test('discards are private: others only learn how many cards went', () => {
  const s = lobby();
  act(s, 'a', {type: 'start'}, rng);
  s.events.push({seq: ++s.seq, type: 'discard', seat: 0, cards: [{id: 'c1', kind: 'speed', value: 1}]});
  assert.deepEqual(view(s, 'a').events.at(-1).cards, [{id: 'c1', kind: 'speed', value: 1}]);
  const other = view(s, 'g0').events.at(-1);
  assert.equal(other.cards, undefined);
  assert.equal(other.n, 1);
});

test('events carry rising sequence numbers and the log stays bounded', () => {
  const s = createRoom('ABCD', 'Ana', 'a');
  for (let i = 0; i < 3; i++) act(s, 'a', {type: 'addBot', level: 'hard'});
  act(s, 'a', {type: 'start'}, rng);
  let last = 0;
  for (let i = 0; i < 400 && s.phase === 'race'; i++) {
    if (botToMove(s)) { const seat = waitingSeat(s); act(s, s.players[seat].id, botMove(s, seat), rng); }
    else act(s, 'a', (() => { const d = view(s, 'a').race.me.decision; return d.kind === 'plan' ? pickPlan(s, 'a') : {type: d.kind}; })());
    assert.ok(s.seq >= last);
    last = s.seq;
  }
  assert.ok(s.events.length <= 160);
  s.events.forEach((e, i) => { if (i) assert.equal(e.seq, s.events[i - 1].seq + 1); });
  assert.ok(botDelay(s, s.seq) >= 0);
});

test('bots race every circuit to the flag, then a rematch keeps the seats', () => {
  for (const t of TRACKS) {
    const s = createRoom('ABCD', 'Ana', 'a');
    for (let i = 0; i < 5; i++) act(s, 'a', {type: 'addBot', level: i % 2 ? 'hard' : 'normal'});
    act(s, 'a', {type: 'opts', track: t.id});
    act(s, 'a', {type: 'away', seat: 0, on: true});
    act(s, 'a', {type: 'start'}, rng);
    runBots(s);
    assert.equal(s.phase, 'over', `${t.id} finishes`);
    assert.equal(s.events.at(-1).type, 'over');
    assert.deepEqual([...s.race.finishOrder].sort(), [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(view(s, 'a').race.cars.map(c => c.place).sort(), [1, 2, 3, 4, 5, 6]);
  }
  const s = createRoom('ABCD', 'Ana', 'a');
  join(s, 'Ben', 'b');
  act(s, 'a', {type: 'addBot'});
  act(s, 'a', {type: 'away', seat: 0, on: true});
  act(s, 'b', {type: 'away', seat: 1, on: true});
  act(s, 'a', {type: 'start'}, rng);
  assert.throws(() => act(s, 'a', {type: 'rematch'}, rng), /not over/);
  runBots(s);
  assert.throws(() => act(s, 'b', {type: 'rematch'}, rng), /host/);
  const names = s.players.map(p => p.name);
  act(s, 'a', {type: 'rematch'}, rng);
  assert.equal(s.phase, 'race');
  assert.equal(s.raceNo, 2);
  assert.deepEqual(s.players.map(p => p.name), names);
  assert.equal(s.race.round, 1);
  assert.ok(s.race.cars.every(c => !c.finished && c.pos < 0));
  runBots(s);
  act(s, 'a', {type: 'lobby'});
  assert.equal(s.phase, 'lobby');
  assert.equal(view(s, 'a').race, null);
});

test('an away player is driven by a bot until they come back', () => {
  const s = lobby();
  act(s, 'a', {type: 'start'}, rng);
  assert.equal(botToMove(s), false);
  act(s, 'a', {type: 'away', seat: 1, on: true});
  assert.equal(waitingSeat(s), 1);
  const seat = waitingSeat(s);
  act(s, s.players[seat].id, botMove(s, seat), rng);
  assert.deepEqual(view(s, 'a').race.planned, [1]);
  act(s, 'g0', {type: 'away', seat: 1, on: false});
  assert.equal(botToMove(s), false);
});

test('a stored room is upgraded, and one on a removed circuit returns to the lobby', () => {
  const s = lobby();
  act(s, 'a', {type: 'start'}, rng);
  const stored = JSON.parse(JSON.stringify(s));
  delete stored.options.pace;
  delete stored.players[0].away;
  upgrade(stored);
  assert.equal(stored.options.pace, 1);
  assert.equal(stored.players[0].away, false);
  assert.equal(stored.phase, 'race');
  stored.options.track = 'gone';
  stored.race.trackId = 'gone';
  upgrade(stored);
  assert.equal(stored.phase, 'lobby');
  assert.equal(stored.race, null);
  assert.ok(TRACK_BY_ID[stored.options.track]);
  assert.equal(upgrade(undefined), undefined);
});

test('the host turns modules on in the lobby and the server refuses anything else', () => {
  const s = lobby();
  assert.deepEqual(s.options.modules, {garage: 'off', weather: false, road: false});
  assert.throws(() => act(s, 'g0', {type: 'opts', garage: 'basic'}), /host/);
  assert.throws(() => act(s, 'a', {type: 'opts', garage: 'turbo'}), /Garage/);
  assert.throws(() => act(s, 'a', {type: 'opts', weather: 'yes'}), /Weather/);
  assert.throws(() => act(s, 'a', {type: 'opts', road: 1}), /Road/);
  act(s, 'a', {type: 'opts', garage: 'advanced'});
  act(s, 'a', {type: 'opts', weather: true});
  act(s, 'a', {type: 'opts', road: true});
  assert.deepEqual(view(s, 'g0').options.modules, {garage: 'advanced', weather: true, road: true}, 'guests see the chosen modules');
  act(s, 'a', {type: 'start'}, rng);
  assert.deepEqual(s.race.options, {garage: 'advanced', weather: true, road: true});
  assert.equal(s.race.phase, 'draft');
  assert.ok(s.race.weather, 'a weather token is drawn');
  assert.equal(Object.keys(s.race.road).length, getTrack(s.options.track).corners.length, 'every corner has a road token');
  assert.deepEqual(s.events.slice(-2).map(e => e.type), ['start', 'draftRound'], 'the first draft round is logged with the start');
  assert.throws(() => act(s, 'a', {type: 'opts', weather: false}), /lobby/);
  const stored = JSON.parse(JSON.stringify(s));
  stored.options.modules = {garage: 'gold', weather: 'on'};
  upgrade(stored);
  assert.deepEqual(stored.options.modules, {garage: 'off', weather: false, road: false});
});

test('with modules on, a seat sees its own discard pile and nobody else\'s', () => {
  const s = lobby();
  act(s, 'a', {type: 'opts', garage: 'basic'});
  act(s, 'a', {type: 'opts', weather: true});
  act(s, 'a', {type: 'opts', road: true});
  act(s, 'a', {type: 'start'}, rng);
  const draft = view(s, 'g0').race.draft;
  assert.equal(draft.offer.length, 5, 'players + 3 upgrades on offer');
  assert.equal(draft.order[0], draft.back[0], 'the back of the grid picks first');
  for (let i = 0; i < 6; i++) { const seat = s.race.draft.order[0]; act(s, s.players[seat].id, {type: 'draft', card: s.race.draft.offer[0].id}); }
  assert.equal(s.race.phase, 'plan');
  assert.equal(s.events.at(-1).type, 'draftDone');
  assert.deepEqual(view(s, 'g0').race.cars.map(c => c.garage.length), [3, 3], 'garages are public');
  for (let i = 0; i < 300 && s.phase === 'race' && !(s.race.cars[0].discard.length && s.race.cars[1].discard.length); i++) {
    const seat = waitingSeats(s)[0], id = s.players[seat].id;
    act(s, id, botMove(s, seat), rng);
  }
  const mine = view(s, 'a'), theirs = view(s, 'g0');
  assert.ok(s.race.cars[0].discard.length > 0);
  assert.deepEqual(mine.race.me.discard, s.race.cars[0].discard);
  assert.deepEqual(theirs.race.me.discard, s.race.cars[1].discard);
  assert.equal(typeof theirs.race.cars[0].discard, 'number');
  for (const c of [...s.race.cars[0].hand, ...s.race.cars[0].deck].filter(c => !c.key)) assert.ok(!JSON.stringify(theirs).includes(`"${c.id}"`), `card ${c.id} leaked`);
  s.events.push({seq: ++s.seq, type: 'salvage', seat: 0, cards: [{id: 'c1', kind: 'speed', value: 4}]});
  assert.equal(view(s, 'a').events.at(-1).cards.length, 1);
  assert.equal(view(s, 'g0').events.at(-1).cards, undefined, 'salvaged cards stay private');
  assert.equal(view(s, 'g0').events.at(-1).n, 1);
});

test('bots race a full game with the Garage, Weather and Road Conditions on', () => {
  const s = createRoom('ABCD', 'Ana', 'a');
  for (let i = 0; i < 5; i++) act(s, 'a', {type: 'addBot', level: i % 2 ? 'hard' : 'normal'});
  act(s, 'a', {type: 'opts', garage: 'advanced'});
  act(s, 'a', {type: 'opts', weather: true});
  act(s, 'a', {type: 'opts', road: true});
  act(s, 'a', {type: 'away', seat: 0, on: true});
  act(s, 'a', {type: 'start'}, rng);
  const seen = new Set();
  for (let i = 0; i < 30000 && botToMove(s); i++) {
    const seat = waitingSeat(s), before = s.seq;
    act(s, s.players[seat].id, botMove(s, seat), rng);
    for (const e of s.events) if (e.seq > before) seen.add(e.type);
  }
  assert.equal(s.phase, 'over');
  assert.deepEqual([...s.race.finishOrder].sort(), [0, 1, 2, 3, 4, 5]);
  for (const t of ['draftRound', 'drafted', 'draftDone']) assert.ok(seen.has(t), `${t} happened`);
  assert.ok(botDelay(s, 0) > 0);
});

test('result is null until the flag, then places every car by finishing order', () => {
  const s = createRoom('ABCD', 'Ana', 'a');
  join(s, 'Ben', 'b');
  act(s, 'a', {type: 'addBot', level: 'hard'});
  assert.equal(result(s), null);
  act(s, 'a', {type: 'away', seat: 0, on: true});
  act(s, 'b', {type: 'away', seat: 1, on: true});
  act(s, 'a', {type: 'start'}, rng);
  assert.equal(result(s), null);
  runBots(s);
  const r = result(s), ids = ['a', 'b', 'bot-1'];
  assert.equal(r.kind, 'versus');
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.flatMap(x => x.players).sort(), ids);
  assert.deepEqual(r.sides.map(x => x.place).sort(), [1, 2, 3]);
  s.race.finishOrder.forEach((seat, i) => {
    assert.equal(r.sides.find(x => x.players[0] === ids[seat]).place, i + 1);
    assert.equal(r.scores[ids[seat]], i + 1);
  });
  act(s, 'a', {type: 'rematch'}, rng);
  assert.equal(result(s), null, 'a rematch starts a fresh race');
});
