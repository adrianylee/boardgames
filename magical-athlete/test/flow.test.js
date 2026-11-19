// Whole-game flow: lobby, draft (with the 2- and 3-player variants), racer picks, four races, scoring, rematch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRoom, join, act, view, waitingOn, perRace, meta, RACES } from '../src/engine.js';
import { autoAnswer, createRace } from '../src/race.js';
import { SCHEDULE, mulberry32 } from '../src/boards.js';
import { invariants } from './helpers.js';

function table(n, opts, seed = 5) {
  const s = createRoom('ABCD', 'P0', 'p0', seed);
  for (let i = 1; i < n; i++) join(s, 'P' + i, 'p' + i);
  if (opts) act(s, 'p0', { type: 'opts', ...opts });
  act(s, 'p0', { type: 'start' });
  return s;
}
function draftAll(s) { const seen = []; while (s.phase === 'draft') { const d = s.draft, who = d.order[d.at]; seen.push(who); act(s, s.players[who].id, { type: 'draft', card: d.line[0] }); } return seen; }
const unused = (p) => p.hand.filter((c) => !p.used.includes(c));
function pickAll(s) { s.players.forEach((p, i) => { if (!s.picks[i]) act(s, p.id, { type: 'pick', ids: unused(p).slice(0, perRace(s)) }); }); }
function raceAll(s, rng) { for (let n = 0; s.phase === 'race'; n++) { assert.ok(n < 6000, 'race did not end'); const pr = s.race.prompt; act(s, s.players[pr.who].id, { type: 'answer', v: autoAnswer(s, rng) }); invariants(s); } }

test('lobby: 2 to 8 players, unique names, only the host sets up and starts', () => {
  const s = createRoom('ABCD', 'Ann', 'a', 1);
  assert.throws(() => act(s, 'a', { type: 'start' }), /at least 2/);
  join(s, 'Bob', 'b');
  assert.throws(() => join(s, 'ann', 'c'), /already has that name/);
  assert.throws(() => act(s, 'b', { type: 'start' }), /host/);
  assert.throws(() => act(s, 'a', { type: 'opts', boards: ['mildMile'] }), /four races/);
  act(s, 'a', { type: 'opts', boards: ['whirlyWorld', 'whirlyWorld', 'mildMile', 'wildWilds'] });
  assert.deepEqual(s.opts.boards, ['whirlyWorld', 'whirlyWorld', 'mildMile', 'wildWilds']);
  for (const n of ['C', 'D', 'E', 'F', 'G', 'H']) join(s, n, n);
  assert.throws(() => join(s, 'I', 'i'), /full/);
  assert.deepEqual(SCHEDULE, ['mildMile', 'wildWilds', 'twistyTwirl', 'whirlyWorld'], 'combined-box order (MA p.20)');
});

test('draft, 4 players: flip 10, snake draft, then again starting one seat to the left', () => {
  const s = table(4), first = s.draft.start;
  assert.equal(s.draft.line.length, 10);
  const seen = draftAll(s), a = [0, 1, 2, 3].map((k) => (first + k) % 4), b = a.map((x) => (x + 1) % 4);
  assert.deepEqual(seen, [...a, ...a.slice().reverse(), ...b, ...b.slice().reverse()]);
  assert.deepEqual(s.players.map((p) => p.hand.length), [4, 4, 4, 4]);
  assert.equal(s.deck.length, 106 - 20); assert.equal(s.phase, 'pick');
});
test('draft, 2 players: lines of 10, ABBAABBA then the reverse, 8 racers each and 2 per race', () => {
  const s = table(2), a = s.draft.start, b = 1 - a;
  assert.deepEqual(draftAll(s), [a, b, b, a, a, b, b, a, b, a, a, b, b, a, a, b]);
  assert.deepEqual(s.players.map((p) => p.hand.length), [8, 8]); assert.equal(perRace(s), 2);
});
test('draft, 3 players: 4 racers each, or 8 each with the double-racer variant', () => {
  let s = table(3); draftAll(s); assert.deepEqual(s.players.map((p) => p.hand.length), [4, 4, 4]); assert.equal(perRace(s), 1);
  s = table(3, { double: true }); const first = s.draft.start, seen = draftAll(s);
  assert.deepEqual(s.players.map((p) => p.hand.length), [8, 8, 8]); assert.equal(perRace(s), 2);
  assert.deepEqual([0, 6, 12, 18].map((k) => seen[k]), [0, 1, 2, 3].map((k) => (first + k) % 3), 'the first drafter rotates each round');
});
// Each round offers two racers more than it has picks: players*2+2 with one racer per race.
for (const [n, opts, line, rounds] of [[2, null, 10, 2], [3, null, 8, 2], [3, { double: true }, 8, 4], [4, null, 10, 2], [6, null, 14, 2], [8, null, 18, 2]]) {
  test(`draft, ${n} players${opts ? ' (double)' : ''}: every round offers ${line}, and racers left over never come back`, () => {
    const s = table(n, opts, 70 + n), gone = new Set();
    for (let round = 0; round < rounds; round++) {
      assert.equal(s.draft.round, round);
      assert.equal(s.draft.line.length, line);
      assert.ok(s.draft.line.every((c) => !gone.has(c)), 'a racer left over from an earlier round is offered again');
      const offered = [...s.draft.line];
      while (s.phase === 'draft' && s.draft.round === round) { const d = s.draft; act(s, s.players[d.order[d.at]].id, { type: 'draft', card: d.line[0] }); }
      const kept = new Set(s.players.flatMap((p) => p.hand));
      for (const c of offered) if (!kept.has(c)) gone.add(c);
      assert.equal(gone.size, 2 * (round + 1));
    }
    assert.equal(s.phase, 'pick');
    assert.ok([...gone].every((c) => !s.deck.includes(c)), 'left-over racers leave the deck');
  });
}
test('see map: the board shown before the picks is the board the race is laid out on', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const s = createRoom('ABCD', 'P0', 'p0', seed);
    for (let i = 1; i < 2 + (seed % 7); i++) join(s, 'P' + i, 'p' + i);
    act(s, 'p0', { type: 'opts', boards: [SCHEDULE[seed % 4], 'wildWilds', 'whirlyWorld', SCHEDULE[(seed + 1) % 4]] });
    act(s, 'p0', { type: 'start' });
    const rng = mulberry32(seed), early = view(s, 'p0').upcoming;
    assert.equal(early.no, 0);
    draftAll(s);
    for (let race = 0; race < RACES; race++) {
      const seen = view(s, 'p0').upcoming;
      assert.deepEqual(seen.board, s.opts.boards[race]);
      if (race === 0) assert.deepEqual(seen, early, 'the draft already shows race 1 as it will be');
      pickAll(s);
      if (s.phase === 'race' || s.phase === 'results') assert.deepEqual(s.race.specials, seen.specials, `seed ${seed} race ${race + 1}`);
      if (s.phase === 'race') raceAll(s, rng);
      assert.equal(view(s, 'p0').upcoming, null);
      act(s, 'p0', { type: 'next' });
    }
  }
});

test('draft: only the player on the clock can pick, and only from the line', () => {
  const s = table(4), who = s.draft.order[0], other = (who + 1) % 4;
  assert.equal(waitingOn(s), s.players[who].id);
  assert.throws(() => act(s, s.players[other].id, { type: 'draft', card: s.draft.line[0] }), /not your pick/);
  assert.throws(() => act(s, s.players[who].id, { type: 'draft', card: 'nope' }), /not in the line-up/);
});

for (const n of [2, 3, 4, 5, 6, 7, 8]) test(`a full ${n}-player game runs four races on four boards to final scores`, () => {
  const s = table(n, null, 40 + n), rng = mulberry32(n);
  draftAll(s);
  for (let race = 0; race < RACES; race++) {
    assert.equal(s.phase, 'pick');
    pickAll(s);
    if (s.phase === 'race') { assert.equal(s.race.board, SCHEDULE[race]); raceAll(s, rng); }
    assert.equal(s.phase, 'results'); assert.equal(s.results.length, race + 1);
    act(s, 'p0', { type: 'next' });
  }
  assert.equal(s.phase, 'final');
  assert.deepEqual(s.players.map((p) => p.used.length), s.players.map(() => RACES * perRace(s)));
  assert.deepEqual(s.players.map((p) => p.points), s.results.reduce((t, r) => t.map((x, i) => x + r.earned[i]), s.players.map(() => 0)));
  act(s, 'p0', { type: 'rematch' });
  assert.equal(s.phase, 'lobby'); assert.deepEqual(s.players.map((p) => [p.points, p.hand.length]), s.players.map(() => [0, 0]));
});

test('picks are secret until everyone has chosen, and a racer races only once', () => {
  const s = table(4); draftAll(s);
  const mine = s.players[0].hand[0];
  act(s, 'p0', { type: 'pick', ids: [mine] });
  assert.deepEqual(view(s, 'p0').myPick, [mine]); assert.equal(view(s, 'p1').myPick, null);
  assert.equal(JSON.stringify(view(s, 'p1')).includes('"picks"'), false);
  assert.throws(() => act(s, 'p1', { type: 'pick', ids: [mine] }), /drafted/);
  assert.equal(waitingOn(s), 'p1');
  pickAll(s); raceAll(s, mulberry32(3)); act(s, 'p0', { type: 'next' });
  assert.throws(() => act(s, 'p0', { type: 'pick', ids: [mine] }), /not raced yet/);
});
test('the view never leaks the deck, the dice seed or a secret Cheatah number', () => {
  const s = table(4); draftAll(s);
  s.players[0].hand[0] = 'cheatah'; s.start = 0;
  act(s, 'p0', { type: 'pick', ids: ['cheatah'] }); pickAll(s);
  while (s.race.prompt.ui !== 'main' || s.race.prompt.r !== 'r0') act(s, s.players[s.race.prompt.who].id, { type: 'answer', v: autoAnswer(s, mulberry32(1)) });
  act(s, 'p0', { type: 'answer', v: { o: 'cheatah', n: 5 } });
  const seen = view(s, s.players[s.race.prompt.who].id), text = JSON.stringify(seen);
  assert.equal(seen.race.prompt.p, 'cheatah'); assert.equal('secret' in seen.race, false); assert.equal(text.includes('"deck"'), false); assert.equal(text.includes('"rs"'), false); assert.equal(text.includes('"secret"'), false);
});
test('Re-Runner comes back as an extra racer for its player in every later race', () => {
  const s = table(4); draftAll(s);
  for (const p of s.players) p.hand = p.hand.map((c) => (c === 'rerunner' ? 'banana' : c));
  s.players[0].hand[0] = 'rerunner';
  act(s, 'p0', { type: 'pick', ids: ['rerunner'] }); pickAll(s); raceAll(s, mulberry32(9));
  assert.equal(s.players[0].rerun, true); act(s, 'p0', { type: 'next' });
  pickAll(s);
  const mine = s.race.order.map((k) => s.race.racers[k]).filter((x) => x.owner === 0).map((x) => x.id);
  assert.equal(s.race.order.length, 5); assert.equal(mine.length, 2); assert.equal(mine[1], 'rerunner');
});
test('after a race: the winner is remembered for Twin and the farthest-behind player starts the next race', () => {
  const s = table(4); draftAll(s); pickAll(s);
  createRace(s, [0, 1, 2, 3].map((owner) => ({ id: 'rerunner', owner })), 'mildMile', 0);
  const R = s.race.racers; R.r0.pos = 29; R.r1.pos = 29; R.r2.pos = 9; R.r3.pos = 4; R.r1.id = 'coach'; R.r0.id = 'gunk';
  act(s, 'p0', { type: 'answer', v: { o: 'roll' } }); act(s, 'p1', { type: 'answer', v: { o: 'roll' } });
  assert.equal(s.phase, 'results'); assert.deepEqual(s.winners, ['gunk']); assert.equal(s.start, 3);
  assert.deepEqual(s.results[0].placed, [{ id: 'gunk', owner: 0 }, { id: 'coach', owner: 1 }]); assert.deepEqual(s.results[0].earned, [3, 1, 0, 0]);
  assert.throws(() => act(s, 'p1', { type: 'next' }), /host/);
});
test('meta lists all 106 racers, 10 boards and 4 twist cards for the client', () => {
  const m = meta();
  assert.equal(Object.keys(m.racers).length, 106); assert.equal(Object.keys(m.boards).length, 10); assert.equal(Object.keys(m.twists).length, 4);
  assert.deepEqual([m.gold, m.silver], [[3, 4, 5, 6], [1, 2, 3, 4]]);
});
test('interaction sweep (quick): every racer pair and every chaining triple races to an end', () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./sweep.mjs', import.meta.url)), '--quick'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /failures: 0/);
});
test('the host can call a race off once it has dragged past turn 150', () => {
  const s = table(3); draftAll(s); pickAll(s);
  assert.throws(() => act(s, 'p0', { type: 'callit' }), /after turn 150/);
  s.race.turnNo = 150;
  assert.equal(view(s, 'p0').race.canCall, true);
  assert.throws(() => act(s, 'p1', { type: 'callit' }), /host/);
  act(s, 'p0', { type: 'callit' });
  assert.equal(s.phase, 'results'); assert.equal(s.results[0].why, 'stuck'); assert.deepEqual(s.results[0].placed, []);
  assert.deepEqual(s.players.map((p) => p.points), s.results[0].totals);
});
// The client colours each player by their seat index (SEAT[i] in public/app.js), so a colour holds only while the seat order does.
test('every player keeps the same seat, and so the same colour, through all four races', () => {
  const s = table(4), rng = mulberry32(7), seats = () => s.players.map((p) => [p.name, view(s, p.id).you]);
  const before = seats();
  draftAll(s);
  for (let race = 0; race < RACES; race++) {
    pickAll(s);
    for (const r of Object.values(s.race.racers)) assert.equal(s.players[r.owner].used.includes(r.id) || r.id === 'rerunner', true, `race ${race + 1}: ${r.id} is owned by the seat that sent it`);
    raceAll(s, rng);
    assert.deepEqual(seats(), before, `seats unchanged after race ${race + 1}`);
    act(s, 'p0', { type: 'next' });
  }
  assert.equal(s.phase, 'final'); assert.deepEqual(seats(), before);
});

// ---------- draft refresh ----------
const vote = (s, i) => act(s, s.players[i].id, { type: 'refresh' });
test('draft refresh: only a unanimous, silent vote deals a new line-up, and it shares no racer with the old one', () => {
  const s = table(3), old = [...s.draft.line], deck = s.deck.length, logged = s.log.length;
  vote(s, 0); vote(s, 1);
  assert.deepEqual(s.draft.line, old, 'two of three votes change nothing');
  assert.equal(s.log.length, logged, 'a vote is never announced to the table');
  assert.deepEqual(view(s, 'p2').draft.refresh, [0, 1]);
  vote(s, 1);
  assert.deepEqual(s.draft.refresh, [0], 'pressing again takes the vote back');
  vote(s, 1); vote(s, 2);
  assert.equal(s.draft.line.length, old.length);
  assert.ok(s.draft.line.every((c) => !old.includes(c)), 'the new line repeats a racer from the old one');
  assert.equal(s.deck.length, deck, 'the old line went back into the deck');
  assert.ok(old.every((c) => s.deck.includes(c)));
  assert.deepEqual(s.draft.refresh, [], 'votes reset after a refresh');
  assert.equal(s.draft.refreshes, 1);
  assert.equal(s.draft.at, 0, 'the same player still picks first');
});
test('draft refresh: works as many times as the table wants, and racers can come back in a later refresh', () => {
  const s = table(2), seen = new Set(s.draft.line);
  let repeat = false;
  for (let k = 0; k < 20; k++) { vote(s, 0); vote(s, 1); if (s.draft.line.some((c) => seen.has(c))) repeat = true; s.draft.line.forEach((c) => seen.add(c)); }
  assert.equal(s.draft.refreshes, 20);
  assert.ok(repeat, 'a racer shuffled back in should turn up again eventually');
  assert.equal(new Set([...s.deck, ...s.draft.line]).size, s.deck.length + s.draft.line.length, 'no racer is duplicated');
});
test('draft refresh: closed once anyone has drafted, and outside the draft', () => {
  const s = table(2), d = s.draft;
  act(s, s.players[d.order[0]].id, { type: 'draft', card: d.line[0] });
  assert.equal(view(s, 'p0').draft.canRefresh, false);
  assert.throws(() => vote(s, 0), /before anyone drafts/);
  draftAll(s);
  assert.throws(() => vote(s, 0), /draft is not running/);
});
test('draft refresh: the whole game still plays out after a refresh', () => {
  const s = table(4); for (let i = 0; i < 4; i++) vote(s, i);
  draftAll(s);
  assert.deepEqual(s.players.map((p) => p.hand.length), [4, 4, 4, 4]);
  assert.equal(new Set(s.players.flatMap((p) => p.hand)).size, 16);
});
