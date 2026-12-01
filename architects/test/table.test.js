import test from 'node:test';
import assert from 'node:assert/strict';
import { startTable, act, autoStep, autoDue, seatFrame, waitingOn, pidOf, result } from '../src/table.js';
import { botMove } from '../src/legal.js';
import { GUILD_TOTAL } from '../public/scenario.js';

const humans = (n) => Array.from({ length: n }, (_, i) => ({ id: 'user-' + i, name: 'Player ' + i }));
const drain = (g, limit = 5000) => { let n = 0; while (autoDue(g) !== null && n++ < limit) autoStep(g); return n; };
const pickFirst = (g, pid) => { const f = seatFrame(g, pid); act(g, pid, f.discard ? { type: 'discard', cardIds: f.view.players.find((p) => p.id === pid).hand.slice(0, f.discard) } : f.legal[0].cmd); };

test('empty seats are filled with bots and humans keep join order', () => {
  const g = startTable(humans(1), 3, 99);
  assert.deepEqual(g.seats.map((s) => [s.pid, s.bot]), [['p1', false], ['p2', true], ['p3', true]]);
  assert.equal(pidOf(g, 'user-0'), 'p1');
  assert.equal(new Set(g.seats.map((s) => s.name)).size, 3);
});

test('a seat view hides rival hands, draft hands, decks and the private market reveal', () => {
  const g = startTable(humans(3), 3, 7);
  const f = seatFrame(g, 'p1');
  const me = f.view.players.find((p) => p.id === 'p1'), rival = f.view.players.find((p) => p.id === 'p2');
  assert.ok(Array.isArray(me.hand));
  assert.deepEqual(rival.hand, { count: 0 });
  assert.deepEqual(Object.keys(f.view.draftHands), ['p1']);
  assert.equal(typeof f.view.buildingDeck.count, 'number');
  assert.equal(f.view.pack, undefined);
  assert.equal(f.view.rng, undefined);
  assert.ok(f.legal.every((v) => v.cmd.type === 'draft' && g.state.draftHands.p1.includes(v.cmd.cardId)));
  assert.deepEqual(seatFrame(g, 'p2').legal.map((v) => v.cmd.cardId).sort(), [...g.state.draftHands.p2].sort());
  const text = JSON.stringify(seatFrame(g, 'p2'));
  for (const id of g.state.draftHands.p1) assert.ok(!text.includes(`"${id}"`) || g.state.draftHands.p2.includes(id), `p2 must not see p1's draft card ${id}`);
});

test('draft picks stay out of the shared log and last move', () => {
  const g = startTable(humans(2), 2, 11);
  act(g, 'p1', seatFrame(g, 'p1').legal[0].cmd);
  assert.equal(g.log.length, 0);
  assert.equal(JSON.stringify(seatFrame(g, 'p2').last).includes('bld'), false);
  assert.deepEqual(waitingOn(g), ['p2']);
  assert.throws(() => act(g, 'p1', seatFrame(g, 'p2').legal[0].cmd), /Wait for your turn/);
});

test('a person can only play a listed legal move on their own turn', () => {
  const g = startTable(humans(2), 2, 5);
  while (g.state.phase === 'draft') for (const pid of ['p1', 'p2']) if (seatFrame(g, pid).mine) pickFirst(g, pid);
  const actor = waitingOn(g)[0], other = actor === 'p1' ? 'p2' : 'p1';
  assert.throws(() => act(g, other, { type: 'place', location: 'forest' }), /Wait for your turn/);
  assert.throws(() => act(g, actor, { type: 'place', location: 'mines', resource: 'gold' }), /not available/);
  const before = g.state;
  assert.throws(() => act(g, actor, { type: 'place', location: 'nowhere' }), /not available/);
  assert.equal(g.state, before);
  act(g, actor, { type: 'place', location: 'forest' });
  assert.match(g.log[0].text, /^Gather 1 Wood$/);
  assert.equal(g.state.board.forest[actor], 1);
});

test('a bot takes its turn and logs it', () => {
  const g = startTable(humans(1), 2, 3);
  act(g, 'p1', seatFrame(g, 'p1').legal[0].cmd);
  drain(g, 1);
  while (g.state.phase === 'draft') { if (seatFrame(g, 'p1').mine) pickFirst(g, 'p1'); drain(g, 1); }
  if (waitingOn(g)[0] === 'p1') pickFirst(g, 'p1');
  assert.equal(waitingOn(g)[0], 'p2');
  assert.equal(autoDue(g), 1100);
  const seq = g.seq;
  assert.equal(autoStep(g), true);
  assert.equal(g.seq, seq + 1);
  assert.equal(g.log[0].pid, 'p2');
  assert.ok(g.log[0].text.length > 0);
  assert.equal(autoDue(g), null, 'the table waits for the person');
});

for (const n of [2, 3, 4, 5]) {
  test(`a full ${n}-seat bot game reaches final scoring`, () => {
    const g = startTable([], n, 1000 + n);
    drain(g);
    const s = g.state;
    assert.equal(s.phase, 'finished');
    assert.ok(s.guildhall.length >= GUILD_TOTAL[n], 'the Guildhall filled, which starts the final round');
    assert.ok(s.winners.length >= 1);
    const f = seatFrame(g, null);
    assert.deepEqual(f.winners, s.winners);
    assert.ok(Object.values(f.scores).every((x) => Number.isInteger(x.total)));
  });
}

test('a full three-seat game with people and a bot reaches scoring through act()', () => {
  const g = startTable(humans(2), 3, 4242), names = { p1: 'Player 0', p2: 'Player 1', p3: 'Berta' };
  let r = 99;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < 3000 && g.state.phase !== 'finished'; i++) {
    const people = waitingOn(g).filter((pid) => !g.seats.find((s) => s.pid === pid).bot);
    if (!people.length) { autoStep(g); continue; }
    const pid = people[0], f = seatFrame(g, pid);
    act(g, pid, f.discard ? botMove(g.state, pid, names, rnd).cmd : (botMove(g.state, pid, names, rnd) ?? f.legal[0]).cmd);
  }
  assert.equal(g.state.phase, 'finished');
  assert.ok(g.log.length > 0);
  assert.ok(g.log.every((e) => !/\{b:/.test(e.text) || !/^Keep/.test(e.text)), 'kept plans are never named in the log');
});

test('the party result is null mid-game, then places every seat (bots by seat id) with the engine winners first', () => {
  const g = startTable(humans(1), 3, 77);
  assert.equal(result(g), null);
  for (let i = 0; i < 40; i++) autoStep(g);
  assert.equal(result(g), null, 'mid-game');
  g.seats[0].auto = true;
  drain(g);
  assert.equal(g.state.phase, 'finished');
  const r = result(g);
  assert.equal(r.kind, 'versus');
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]), ['user-0', 'bot-p2', 'bot-p3']);
  const byPid = Object.fromEntries(g.state.players.map((p, i) => [p.id, r.sides[i].place]));
  assert.deepEqual(Object.keys(byPid).filter((pid) => byPid[pid] === 1).sort(), [...g.state.winners].sort());
});

test('tied seats share a place and the next seat skips past them', () => {
  const g = startTable([], 3, 5);
  drain(g);
  const s = g.state;
  for (const p of s.players) { s.scores[p.id].total = 10; p.virtue = 0; p.resources.silver = 0; }
  s.scores.p3.total = 4;
  assert.deepEqual(result(g).sides.map((x) => x.place), [1, 1, 3]);
});
