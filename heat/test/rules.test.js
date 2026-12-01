import test from 'node:test';
import assert from 'node:assert/strict';
import {TRACKS, getTrack, clearance} from '../public/tracks.js';
import {createRace, act, legal, botAction, projection, nextCorner, cornersCrossed, playable, sectorOf, cornerLimit, upgradeOf} from '../public/rules.js';
import {WEATHER, UPGRADES} from '../public/modules.js';

const cars = n => [...Array(n)].map((_, i) => ({name: 'Car ' + i}));

function runRace(state, onEvent = () => {}) {
  for (let guard = 0; guard < 20000 && state.phase !== 'over'; guard++) {
    const next = legal(state)[0];
    const res = act(state, botAction(state, next.seat, next.seat % 2 ? 'hard' : 'normal'));
    assert.ok(!res.error, res.error);
    res.events.forEach(onEvent);
  }
  return state;
}

test('every track closes, keeps its asphalt apart and fits its lap rule', () => {
  for (const def of TRACKS) {
    const t = getTrack(def.id);
    assert.ok(clearance(t).min >= 1.7, `${def.id} overlaps itself`);
    assert.deepEqual(def.laps, t.long ? [1, 2] : [2, 3], `${def.id} lap choices follow its length`);
    assert.ok(t.corners.length >= 4, `${def.id} has corners`);
    t.corners.forEach((c, i) => assert.equal(c.n, i + 1));
    assert.ok(def.layout.at(-1).s >= 4, `${def.id} has room for the grid`);
  }
});

test('bot races finish on every track with every car placed', () => {
  for (const def of TRACKS) for (const [n, laps] of [[2, def.laps[0]], [6, def.laps[1]]]) {
    const s = runRace(createRace({trackId: def.id, laps, seed: n * 7 + laps, cars: cars(n)}));
    assert.equal(s.phase, 'over', `${def.id} ${n} cars`);
    assert.deepEqual([...s.finishOrder].sort(), [...Array(n).keys()]);
    s.cars.forEach(c => assert.ok(c.pos >= s.finishLine));
  }
});

test('stress and boost flips only ever keep a 1-4 Speed card', () => {
  const kept = new Set();
  runRace(createRace({trackId: 'mesa', laps: 2, seed: 3, cars: cars(4)}), e => {
    if (e.type === 'flip' && e.kept) kept.add(e.card.kind + e.card.value);
  });
  assert.ok([...kept].every(k => /^speed[1-4]$/.test(k)), [...kept].join());
});

test('a race survives a JSON round trip mid-race and continues identically', () => {
  const a = createRace({trackId: 'borgo', laps: 2, seed: 11, cars: cars(4)});
  for (let i = 0; i < 40; i++) act(a, botAction(a, legal(a)[0].seat));
  const b = JSON.parse(JSON.stringify(a));
  runRace(a);
  runRace(b);
  assert.deepEqual(a.finishOrder, b.finishOrder);
  assert.equal(a.round, b.round);
});

test('bad actions are refused without changing the race', () => {
  const s = createRace({trackId: 'polder', laps: 2, seed: 1, cars: cars(2)});
  const before = JSON.stringify(s);
  assert.ok(act(s, {type: 'plan', seat: 0, gear: 4, cards: []}).error);
  assert.ok(act(s, {type: 'react', seat: 0}).error);
  const heat = s.cars[0].hand.find(c => !playable(c));
  if (heat) assert.ok(act(s, {type: 'plan', seat: 0, gear: 1, cards: [heat.id]}).error);
  assert.equal(JSON.stringify(s), before);
});

test('grid cars only meet corners past the start line', () => {
  const s = createRace({trackId: 'mesa', laps: 2, seed: 1, cars: cars(6)});
  const t = getTrack('mesa');
  assert.equal(nextCorner(s, -3).n, 1);
  assert.equal(cornersCrossed(s, -3, t.corners[0].line - 1).length, 0);
});

test('projection counts known cards exactly and stress as 1 to 4', () => {
  const s = createRace({trackId: 'fjord', laps: 1, seed: 5, cars: cars(2)});
  const car = s.cars[0];
  car.hand = [{id: 'a', kind: 'speed', value: 3}, {id: 'b', kind: 'stress', value: 0}, {id: 'c', kind: 'upgrade', value: 5}];
  const p = projection(s, 0, ['a', 'b', 'c']);
  assert.deepEqual([p.min, p.max, p.toMin - p.from], [9, 12, 9]);
});

const ALL = {garage: 'advanced', weather: true, road: true};

test('races with every module combination finish on every track', () => {
  const combos = [{garage: 'basic'}, {weather: true}, {road: true}, ALL];
  for (const def of TRACKS) combos.forEach((options, i) => {
    const s = runRace(createRace({trackId: def.id, laps: def.laps[0], seed: 100 + i, cars: cars(2 + i), options}));
    assert.equal(s.phase, 'over', `${def.id} ${JSON.stringify(options)}`);
  });
});

test('garage draft: three snaking rounds of players + 3, back of the grid first, upgrades replace the starters', () => {
  const s = createRace({trackId: 'mesa', laps: 2, seed: 4, cars: cars(3), options: {garage: 'basic'}});
  assert.equal(s.phase, 'draft');
  const back = [...s.cars].sort((a, b) => b.slot - a.slot).map(c => c.seat);
  const order = [];
  for (let round = 1; round <= 3; round++) {
    assert.equal(s.draft.offer.length, 6);
    assert.ok(s.draft.offer.every(c => upgradeOf(c).level === 'basic'));
    for (let k = 0; k < 3; k++) { const seat = legal(s)[0].seat; order.push(seat); act(s, {type: 'draft', seat, card: s.draft.offer[0].id}); }
  }
  assert.deepEqual(order, [...back, ...[...back].reverse(), ...back]);
  assert.equal(s.phase, 'plan');
  for (const car of s.cars) {
    const all = [...car.deck, ...car.hand];
    assert.equal(all.filter(c => c.kind === 'upgrade').length, 3);
    assert.ok(all.filter(c => c.kind === 'upgrade').every(c => upgradeOf(c)));
    assert.equal(all.length, 12 + 3 + 3);
  }
});

test('each weather token sets up decks and engines as printed', () => {
  const expect = {freezing: [2, 6, 0, 0], heavyRain: [4, 6, 0, 0], rain: [3, 3, 3, 0], fog: [3, 7, 0, 0], cloudy: [2, 6, 0, 0], sunny: [3, 3, 0, 3]};
  for (let seed = 0; seed < 200 && Object.keys(expect).length; seed++) {
    const s = createRace({trackId: 'polder', laps: 2, seed, cars: cars(2), options: {weather: true}});
    if (!expect[s.weather]) continue;
    const car = s.cars[0], all = [...car.deck, ...car.hand];
    const got = [all.filter(c => c.kind === 'stress').length, car.engine.length, all.filter(c => c.kind === 'heat' && !c.upgrade).length, car.discard.length];
    assert.deepEqual(got, expect[s.weather], s.weather);
    delete expect[s.weather];
  }
  assert.deepEqual(Object.keys(expect), [], 'every weather token was drawn at least once');
  assert.equal(WEATHER.length, 6);
});

test('road conditions: one token per corner, corner tokens change that corner, sectors follow corners', () => {
  const s = createRace({trackId: 'schwarzwald', laps: 1, seed: 9, cars: cars(2), options: {road: true}});
  const t = getTrack('schwarzwald');
  assert.equal(Object.keys(s.road).length, t.corners.length);
  for (const c of t.corners) {
    const delta = {limitUp: 1, limitDown: -1}[s.road[c.n]] ?? 0;
    assert.equal(cornerLimit(s, c), c.limit + delta);
    assert.equal(sectorOf(s, c.line), c.n);
  }
  assert.equal(sectorOf(s, 0), t.corners.at(-1).n, 'the start straight belongs to the last corner\'s sector');
});

test('the garage deck has a design per category at both levels', () => {
  const cats = new Set(UPGRADES.map(u => u.cat));
  assert.equal(cats.size, 11);
  for (const cat of cats) for (const level of ['basic', 'advanced']) assert.ok(UPGRADES.some(u => u.cat === cat && u.level === level), cat + level);
});

test('adrenaline: the extra space can be declined, the extra cooldown stays', () => {
  const runTo = decline => {
    const s = createRace({trackId: 'mesa', laps: 2, seed: 21, cars: cars(2)});
    for (let guard = 0; guard < 500; guard++) {
      const next = legal(s)[0];
      if (s.phase === 'react' && s.turnInfo.adrenaline) {
        const before = s.cars[next.seat].pos;
        const cap = s.turnInfo.cooldownBase;
        act(s, {type: 'react', seat: next.seat, adrenaline: !decline});
        return {moved: s.cars[next.seat].pos - before, cap};
      }
      act(s, botAction(s, next.seat));
    }
    throw new Error('no adrenaline turn');
  };
  const took = runTo(false), declined = runTo(true);
  assert.ok(took.moved >= 1);
  assert.equal(declined.moved, 0);
  assert.equal(declined.cap, took.cap);
});
