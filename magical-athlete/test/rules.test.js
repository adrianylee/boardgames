// Rule and interaction tests: the rulebooks' worked examples, "fiddly details" and racer notes,
// the four boards and the loop rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, reply, rig, invariants, drive } from './helpers.js';
import { placeWildWilds, placeWhirly, chase, mulberry32, MARKERS, FIN, dot } from '../src/boards.js';

const B = 'rerunner';
const r = (s, i) => s.race.racers['r' + i];
const pos = (s) => [0, 1, 2, 3, 4, 5].filter((i) => r(s, i)).map((i) => r(s, i).pos);
const set = (s, ...p) => p.forEach((v, i) => { if (v != null) s.race.racers['r' + i].pos = v; });
const ROLL = { o: 'roll' };
function go(s, ...dice) { rig(s, ...dice); assert.equal(s.race.prompt?.ui, 'main', 'expected a main-move prompt, got ' + JSON.stringify(s.race.prompt)); reply(s, ROLL); invariants(s); }
const say = (s, v) => { reply(s, v); invariants(s); };
const cur = (s) => s.race.turn.r;
const tripped = (s, i) => s.race.fx.some((f) => f.t === 'trip' && f.r === 'r' + i);
const powers = (s) => s.race.fx.filter((f) => f.t === 'power').map((f) => f.p);
const special = (s, list) => { s.race.specials = list; };

// ---------- worked examples ----------
test('MA p.16 example: Romantic passes Scoocher and Banana', () => {
  const s = game(['romantic', 'scoocher', 'banana']); set(s, 0, 2, 3); go(s, 5);
  assert.deepEqual(pos(s), [7, 4, 3]); assert.equal(tripped(s, 0), true);
  assert.deepEqual(powers(s), ['banana', 'scoocher', 'romantic', 'scoocher']);
});
test('SW p.16 example: Party Pooper saves Icarus, then cannot pay the Hotel', () => {
  const s = game(['icarus', 'partypooper', 'hotel']); set(s, 0, 0, 1); go(s, 6, 4);
  assert.equal(r(s, 0).status, 'racing'); assert.equal(r(s, 0).pos, 7); assert.equal(r(s, 1).pos, 1); assert.equal(tripped(s, 1), true);
});

// ---------- terms (MA p.23) ----------
test('a tripped racer skips its next main move without rolling, then recovers', () => {
  const s = game([B, 'banana', B]); set(s, 0, 2, 0); go(s, 4); go(s, 1); go(s, 1);
  assert.equal(cur(s), 'r1', 'r0 was skipped'); assert.equal(r(s, 0).pos, 4); assert.equal(r(s, 0).tripped, false);
});
test('a move of 0 is not a move: no stop, no triggers', () => {
  const s = game([B, 'gunk', 'babayaga']); go(s, 1);
  assert.equal(r(s, 0).pos, 0); assert.equal(tripped(s, 0), false);
});
test('a warp is not a move: Flip Flop does not pass the Banana', () => {
  const s = game([B, 'flipflop', 'banana']); set(s, 0, 0, 3); go(s, 6); say(s, { o: 'flipflop', target: 'r0' });
  assert.deepEqual(pos(s), [0, 6, 3]); assert.equal(tripped(s, 1), false);
});
test('racers that arrive together do not trigger stopping-together powers (Kraken and Romantic)', () => {
  const s = game([B, 'romantic', 'kraken']); go(s, 5); go(s, 2); say(s, true);
  assert.deepEqual(pos(s), [0, 0, 0]); assert.equal(powers(s).includes('romantic'), false);
});
test('powers resolve track first, then the current racer, then the others clockwise', () => {
  let s = game(['mouth', 'romantic', B, B]); set(s, 0, 0, 4, 9); go(s, 4);
  assert.deepEqual(powers(s), ['mouth', 'romantic']);
  s = game([B, 'babayaga'], { board: 'wildWilds' }); special(s, [{ i: 3, kind: 'trip' }]); set(s, 0, 3); go(s, 3);
  const order = s.race.fx.filter((f) => f.t === 'special' || f.t === 'power').map((f) => f.kind ?? f.p);
  assert.deepEqual(order, ['root', 'babayaga']);
});
test('if there is only one racer left it takes the next place and the race ends', () => {
  const s = game(['icarus', B]); go(s, 6);
  assert.equal(s.race.over, true); assert.deepEqual(s.race.placed, ['r1']); assert.deepEqual(s.players.map((p) => p.points), [0, 3]);
});
test('the race ends the moment a second racer finishes: gold 3 and silver 1 in race 1', () => {
  const s = game([B, B, B]); set(s, 29, 29, 5); go(s, 1); go(s, 2);
  assert.equal(s.race.over, true); assert.deepEqual(s.race.placed, ['r0', 'r1']); assert.deepEqual(s.players.map((p) => p.points), [3, 1, 0]);
});

// ---------- racer notes ----------
test('Big Baby stopping on Banana counts as passing it, so Baby trips', () => {
  const s = game(['bigbaby', 'banana']); set(s, 0, 3); go(s, 3);
  assert.deepEqual(pos(s), [3, 2]); assert.equal(tripped(s, 0), true);
});
test('Hypnotist can warp Baba Yaga in, but still trips', () => {
  const s = game([B, 'hypnotist', 'babayaga']); set(s, 0, 0, 4); go(s, 2); say(s, 'r2');
  assert.equal(r(s, 2).pos, 0); assert.equal(tripped(s, 1), true);
});
test('Genius predicting a 1 loses the extra turn to Skipper', () => {
  const s = game(['genius', B, 'skipper']); say(s, 1); go(s, 1); assert.equal(cur(s), 'r2');
});
test('Inchworm wriggles, then Skipper takes the turn', () => {
  const s = game([B, 'inchworm', B, 'skipper']); go(s, 1);
  assert.deepEqual(pos(s), [0, 1, 0, 0]); assert.equal(cur(s), 'r3');
});
test('Scoocher moves once per space Leaptoad skips and once per Magician reroll', () => {
  let s = game(['leaptoad', 'scoocher', B, B]); set(s, 0, 0, 1, 2); go(s, 1); assert.deepEqual(pos(s), [3, 2, 1, 2]);
  s = game(['magician', 'scoocher']); rig(s, 1, 2, 3); reply(s, ROLL); say(s, 'magician:r0'); say(s, 'magician:r0'); assert.equal(r(s, 1).pos, 2);
});
test('Lackey and Dicemonger move before the roller does', () => {
  const s = game([B, 'lackey']); go(s, 6);
  assert.deepEqual(s.race.fx.filter((f) => f.t === 'move').map((f) => f.r), ['r1', 'r0']);
});
test('Stickler stops a Duelist duel win from crossing the line', () => {
  const s = game([B, 'duelist', 'stickler']); set(s, 27, 29, 0); go(s, 2); rig(s, 1, 5); say(s, true);
  assert.equal(r(s, 0).pos, 29); assert.equal(r(s, 0).status, 'racing');
});
test('Suckerfish can cross the finish with its ride, and the ride resolves first', () => {
  const s = game([B, 'suckerfish', B]); set(s, 28, 28, 0); go(s, 3); say(s, true);
  assert.deepEqual(s.race.placed, ['r0', 'r1']);
});
test('Mastermind predicting itself wins both 1st and 2nd', () => {
  const s = game(['mastermind', B, B]); say(s, 'r0'); set(s, 29); go(s, 2);
  assert.equal(s.race.over, true); assert.deepEqual(s.players.map((p) => p.points), [4, 0, 0]);
});
test('Long Legs is a main move: Gunk goops it and Coach hustles it', () => {
  const s = game(['longlegs', 'gunk', 'coach']); say(s, { o: 'longlegs' }); assert.equal(r(s, 0).pos, 5);
});
test('Le Saboteur: a double reverse is forward, any 3 on the table counts, and specials on a 3 are exempt', () => {
  let s = game(['blunderdog', 'lesaboteur', B]); set(s, 5, 0, 0); go(s, 3); assert.equal(r(s, 0).pos, 8);
  s = game(['mrdiceguy', 'lesaboteur']); set(s, 10); go(s, 2, 2, 3, 4, 5, 6); assert.equal(r(s, 0).pos, 8);
  s = game(['magicalathlete', 'lesaboteur', B]); set(s, 5, 0, 9); go(s, 3); say(s, 'r2'); assert.equal(r(s, 0).pos, 9); assert.equal(powers(s).includes('lesaboteur'), false);
  s = game(['showoff', 'lesaboteur']); set(s, 10); go(s, 2); rig(s, 3); say(s, true); say(s, false); assert.equal(r(s, 0).pos, 5);
});
test('<NULL>: a racer that passes it does not take the -1, and loses its powers at once', () => {
  let s = game([B, 'null']); set(s, 2, 4); go(s, 5); assert.equal(r(s, 0).pos, 7);
  s = game(['bitemark', 'null', B]); set(s, 0, 1, 9); go(s, 2); assert.equal(r(s, 0).were, true); assert.equal(r(s, 1).status, 'racing');
});
test('Doppelgängster: the diver does not trigger Mastermind, and it dives itself if it finishes first', () => {
  let s = game(['gunk', 'doppelgangster', 'mastermind']); go(s, 1); go(s, 1); say(s, 'r0'); go(s, 1); set(s, 28); go(s, 3);
  assert.equal(r(s, 0).status, 'out'); assert.equal(s.race.over, false); assert.deepEqual(s.race.placed, []);
  s = game(['doppelgangster', B, B]); set(s, 29); go(s, 2); assert.equal(r(s, 0).status, 'out');
});
test('a hog changes rider when its rider is chomped, and Stepdad adopts the next racer', () => {
  let s = game(['hogknight', 'mouth', B]); set(s, 0, 0, 9); go(s, 2); go(s, 4);
  assert.equal(r(s, 0).status, 'out'); assert.equal(s.race.hogs[0].rider, 'r1');
  s = game(['stepdad', 'icarus', B]); go(s, 2); go(s, 6); go(s, 2); assert.equal(r(s, 2).pos, 4);
});
test('Copy Cat does not copy "before my race" powers and tracks the lead as it changes', () => {
  const s = game(['copycat', 'nepobaby', 'gunk']);
  assert.equal(r(s, 0).pos, 0); assert.equal(r(s, 0).copy, 'r1'); go(s, 3); assert.equal(r(s, 0).pos, 2);
  set(s, null, null, 20); go(s, 1); go(s, 3); assert.equal(r(s, 0).copy, 'r2');
});

// ---------- boards ----------
test('Wild Wilds: roots trip, sunbeams and living trees chain as separate moves', () => {
  const s = game([B, B], { board: 'wildWilds' }); special(s, [{ i: 3, kind: 'trip' }, { i: 5, kind: 'move', n: 2 }, { i: 7, kind: 'move', n: -3 }]);
  go(s, 3); assert.equal(tripped(s, 0), true); go(s, 5); assert.equal(r(s, 1).pos, 4);
});
test('each special square fires once per racer per turn, so Big Baby cannot make a loop', () => {
  const s = game([B, 'bigbaby'], { board: 'wildWilds' }); special(s, [{ i: 3, kind: 'move', n: 1 }]); set(s, 0, 4); go(s, 3);
  assert.deepEqual(pos(s), [3, 4]); assert.equal(s.race.stuck, false);
});
test('Whirly World: a portal moves you at once, ends your turn, and the exit does not fire', () => {
  const pair = [{ i: 2, kind: 'portal', pair: 0, to: 12 }, { i: 12, kind: 'portal', pair: 0, to: 2 }];
  let s = game([B, B], { board: 'whirlyWorld' }); special(s, pair); go(s, 2); assert.deepEqual(pos(s), [12, 0]); assert.equal(cur(s), 'r1');
  s = game(['cheerleader', B], { board: 'whirlyWorld' }); special(s, pair); set(s, 0, 6); say(s, true);
  assert.equal(r(s, 0).pos, 12, 'the follow-up move 1 and the main move are gone'); assert.equal(cur(s), 'r1');
  s = game(['centaur', B], { board: 'whirlyWorld' }); special(s, pair); set(s, 0, 4); go(s, 6);
  assert.deepEqual(pos(s), [6, 12], 'kicked back onto a portal on someone else\'s turn');
});
test('Twisty Twirl: the first racer through 15 flips the twist card, once per race', () => {
  const s = game([B, B], { board: 'twistyTwirl' }); s.rigTwist = 'redStop'; set(s, 13, 14); go(s, 5);
  assert.equal(s.race.twist, 'redStop'); s.rigTwist = 'blueBounce'; go(s, 5); assert.equal(s.race.twist, 'redStop');
});
test('Red Means Stop: stopping on a red dot trips', () => {
  const s = game([B, B, B], { board: 'twistyTwirl' }); s.rigTwist = 'redStop'; set(s, 13, 2, 20); go(s, 3);
  assert.equal(dot(16), 'red'); assert.equal(tripped(s, 0), true); go(s, 1); assert.equal(tripped(s, 1), false);
});
test('Blue Bounce: a blue dot hops you to the next blue dot, once', () => {
  const s = game([B, B, B], { board: 'twistyTwirl' }); s.rigTwist = 'blueBounce'; set(s, 13, 2, 20); go(s, 4);
  assert.equal(dot(17), 'blue'); assert.equal(r(s, 0).pos, 21);
});
test('All Tangled Up: the leader and last place swap at once', () => {
  const s = game([B, B, B], { board: 'twistyTwirl' }); s.rigTwist = 'tangled'; set(s, 13, 2, 20); go(s, 3);
  assert.deepEqual(pos(s), [16, 20, 2]);
});
test('Spinner Says: a spin before every main move, +2 when it matches your dot', () => {
  const s = game([B, B], { board: 'twistyTwirl' }); s.rigTwist = 'spinner'; set(s, 14, 16); go(s, 1);
  let hits = 0, misses = 0;
  for (let k = 0; k < 40 && !s.race.over; k++) {
    const me = s.race.racers[cur(s)], from = me.pos, n = s.race.fx.length;
    set(s, 16, 17); const start = me.pos; go(s, 2);
    const spin = s.race.fx.slice(n).find((f) => f.t === 'spin');
    assert.ok(spin, 'no spin before the main move');
    assert.equal(me.pos - start, spin.hit ? 4 : 2, `from ${from}`);
    spin.hit ? hits++ : misses++;
  }
  assert.ok(hits > 0 && misses > 0, `hits ${hits} misses ${misses}`);
});
test('placement: 2000 layouts keep specials off Start, the finish and the markers, with no loops', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const w = placeWildWilds(mulberry32(seed)), p = placeWhirly(mulberry32(seed));
    assert.equal(w.filter((x) => x.kind === 'trip').length, 3);
    assert.deepEqual(w.filter((x) => x.kind === 'move').map((x) => x.n).sort((a, b) => a - b), [-3, -2, 1, 1, 2, 2]);
    assert.equal(p.length, 6);
    for (const x of [...w, ...p]) assert.ok(x.i > 0 && x.i < FIN && !MARKERS.includes(x.i), `seed ${seed} square ${x.i}`);
    for (const x of w) if (x.kind === 'move') { const c = chase(w, x.i); assert.ok(!c.loop && c.jumps <= 2, `seed ${seed}`); }
    for (const x of p) assert.ok(Math.abs(x.i - x.to) >= 6);
  }
});

// ---------- loops (MA p.23 #5) ----------
test('an infinite loop is completed once and then stops (Scoocher into Big Baby)', () => {
  const s = game(['scoocher', 'bigbaby']); set(s, 3, 5); go(s, 2);
  assert.equal(s.race.stuck, false); assert.deepEqual(pos(s), [4, 5]); assert.ok(s.race.loops > 0); assert.equal(s.race.prompt.ui, 'main');
});
test('an extra turn that would repeat forever passes play on (Hopfrog stuck behind Stunner)', () => {
  const s = game(['hopfrog', 'stunner', 'inchworm', B]); set(s, 4, 5, 29, 0);
  drive(s, undefined, (x) => x.race.turn.r !== 'r0', 300);
  assert.equal(s.race.stuck, false); assert.notEqual(cur(s), 'r0');
});
test('Penguin recovers after its doubled main move, even from a trip picked up on the way (SW p.26)', () => {
  const s = game([B, 'penguin'], { board: 'wildWilds' }); special(s, [{ i: 8, kind: 'trip' }]); set(s, 0, 2); go(s, 4); go(s, 3);
  assert.equal(r(s, 1).pos, 8); assert.equal(s.race.fx.filter((f) => f.t === 'special' && f.kind === 'root').length, 1); assert.equal(r(s, 1).tripped, false);
});
test('pushing <NULL> off Big Baby names the power before <NULL> blanks it', () => {
  const s = game(['null', 'bigbaby', B]); set(s, 0, 3); go(s, 3);
  assert.deepEqual(pos(s), [2, 3, 0]); assert.deepEqual(powers(s), ['bigbaby']);
});
test('a repeated extra turn is still taken a few times before it counts as a loop', () => {
  const s = game(['hopfrog', 'gunk', B]); set(s, 4, 5, 20);
  go(s, 1); assert.equal(cur(s), 'r0', 'a gooped 1 leaves Hopfrog behind Gunk: extra turn');
  go(s, 1); assert.equal(cur(s), 'r0', 'the same again is bad luck, not a loop');
  go(s, 3); assert.equal(r(s, 0).pos, 6);
});
test('Duelist challenges the same racer on the same space once a turn, so a pair that keeps landing back together cannot duel forever', () => {
  // Big Baby sits in a mud hole on 5. Every duel winner steps into the mud, is pushed back to 4 and meets the loser again.
  const s = game([B, 'duelist', B, 'bigbaby'], { board: 'muddyMadness' }); s.race.specials = [{ i: 5, kind: 'mud' }]; s.race.stars = []; set(s, 20, 1, 4, 5);
  go(s, 1); go(s, 3);
  let duels = 0;
  while (s.race.prompt?.p === 'duelist') { rig(s, 6, 1); say(s, true); duels++; }
  assert.equal(duels, 1);
  assert.deepEqual(pos(s), [21, 4, 4, 5]); assert.equal(cur(s), 'r2');
});
