// The final-die rule: a power that reacts to a main-move die reacts once, to the die that is finally taken.
// A die that was rerolled, dropped from a doubled pool or turned over never triggers anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, reply, rig, invariants } from './helpers.js';

const B = 'rerunner';
const r = (s, i) => s.race.racers['r' + i];
const pos = (s) => s.race.order.map((k) => s.race.racers[k].pos);
const set = (s, ...p) => p.forEach((v, i) => { if (v != null) s.race.racers['r' + i].pos = v; });
function go(s, ...dice) { rig(s, ...dice); assert.equal(s.race.prompt?.ui, 'main', 'expected a main-move prompt, got ' + JSON.stringify(s.race.prompt)); reply(s, { o: 'roll' }); invariants(s); }
const say = (s, v) => { reply(s, v); invariants(s); };
const asked = (s, p) => { assert.equal(s.race.prompt?.p, p, `expected a ${p} prompt, got ${JSON.stringify(s.race.prompt)}`); return s.race.prompt; };

test('a die the roller rerolls triggers nothing; only the die that is kept does', () => {
  let s = game(['magician', 'professor', 'bingocaller', 'lackey']); say(s, 6);
  go(s, 6); rig(s, 2); say(s, 'magician:r0'); say(s, 'keep');
  assert.deepEqual(pos(s), [2, 0, 0, 0], 'the rerolled 6 was no bingo and no Lackey 6');
  go(s, 2);
  assert.equal(r(s, 1).pos, 3, 'Professor pairs its own 2 with the kept 2: 1, then the 2');
  s = game(['magician', 'bingocaller', 'lackey']); say(s, 6);
  go(s, 3); rig(s, 6); say(s, 'magician:r0'); say(s, 'keep');
  assert.deepEqual(pos(s), [6, 1, 2], 'rerolling into a 6 does trigger them, once');
});
test('a die Critic forces away, or Party Pooper voids, triggers nothing', () => {
  let s = game(['critic', B, 'bingocaller', 'inchworm']); say(s, 1); set(s, 0, 5, 0, 0);
  go(s, 3); go(s, 1);
  asked(s, 'critic'); rig(s, 4); say(s, true);
  assert.deepEqual(pos(s), [3, 9, 0, 0], 'the forced-away 1 was no bingo and did not feed Inchworm');
  s = game([B, 'partypooper', 'lackey']); go(s, 6, 3);
  assert.deepEqual(pos(s), [3, 1, 0], 'Party Pooper moves for the void 6; Lackey never saw a 6');
});
test('on Dicey Dunes the die that is dropped triggers nothing', () => {
  const s = game([B, 'lackey', 'bingocaller'], { board: 'diceyDunes' }); s.race.specials = [{ i: 4, kind: 'dune' }]; s.race.stars = [];
  set(s, 4); say(s, 6); go(s, 6, 2);
  assert.deepEqual(pos(s), [6, 0, 0]);
});
test("Mirrorball's flipped face is the die: reactions wait for the flip and see only the new face", () => {
  let s = game(['mirrorball', 'bingocaller', 'lackey', 'inchworm']); say(s, 6);
  go(s, 1);
  asked(s, 'mirrorball'); assert.deepEqual(pos(s), [0, 0, 0, 0], 'Inchworm has not pounced on the 1 while the flip is undecided');
  say(s, true);
  assert.deepEqual(pos(s), [6, 2, 3, 1], 'a 6: 1 each for the flip, then bingo and Lackey; no Inchworm');
  s = game(['mirrorball', 'inchworm']); go(s, 1); say(s, false);
  assert.deepEqual(pos(s), [0, 1], 'kept as a 1, it is a 1');
  s = game(['mirrorball', 'professor']); go(s, 3); say(s, true); go(s, 4);
  assert.equal(r(s, 1).pos, 6, 'Professor pairs its own 4 with the flipped 4: 1 from the flip, 1, then the 4');
});
test("the flip also comes before the roller's own other powers", () => {
  const s = game(['mush', B], { deck: ['mirrorball', 'stickler', 'gunk'] });
  go(s, 1);
  assert.deepEqual(r(s, 0).extra, ['mirrorball'], 'Mush rolls a 1 and absorbs Mirrorball');
  go(s, 1); go(s, 6);
  asked(s, 'mirrorball'); say(s, true);
  assert.deepEqual(r(s, 0).extra, ['mirrorball', 'stickler'], 'flipped to a 1, the roll feeds Mush again');
  assert.equal(r(s, 0).pos, 2);
  go(s, 1); go(s, 1);
  asked(s, 'mirrorball'); say(s, true);
  assert.deepEqual(r(s, 0).extra, ['mirrorball', 'stickler'], 'flipped away from a 1, it does not');
  assert.equal(r(s, 0).pos, 8);
});
test('printed rulings that stand: all six of Mr. Dice Guy\'s dice are on the table, and each die Show-Off keeps counts', () => {
  let s = game(['mrdiceguy', 'lackey', 'bingocaller']); say(s, 2);
  go(s, 2, 2, 3, 4, 5, 6);
  assert.deepEqual(pos(s), [2, 2, 1], 'Lackey moves for the 6 on the table; Bingo Caller for the 2 that was taken');
  s = game(['showoff', 'lackey', 'bingocaller']); say(s, 6);
  go(s, 2); rig(s, 6); say(s, true);
  assert.deepEqual(pos(s), [8, 2, 0], "Lackey reacts to the kept 6; Bingo Caller only ever reads the main move's first die");
});
