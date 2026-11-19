// One behaviour test per racer: all 72 from the base game and Second Wind. The custom set is in custom.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, reply, rig, invariants } from './helpers.js';
import { RACERS, RACER_IDS } from '../src/racers.js';

const B = 'rerunner'; // has no in-race power, so it is the neutral racer in these tests
const r = (s, i) => s.race.racers['r' + i];
const pos = (s) => s.race.order.map((k) => s.race.racers[k].pos);
const set = (s, ...p) => p.forEach((v, i) => { if (v != null) s.race.racers['r' + i].pos = v; });
const ROLL = { o: 'roll' };
// Roll the given faces for whoever has the main-move prompt.
function go(s, ...dice) { rig(s, ...dice); assert.equal(s.race.prompt?.ui, 'main', 'expected a main-move prompt, got ' + JSON.stringify(s.race.prompt)); reply(s, ROLL); invariants(s); }
const say = (s, v) => { reply(s, v); invariants(s); };
const cur = (s) => s.race.turn.r;
// A trip is often already slept off by the time the next prompt opens, so read it from the event trail.
const tripped = (s, i) => s.race.fx.some((f) => f.t === 'trip' && f.r === 'r' + i);
const tested = new Set();
function racerTest(id, name, fn) { tested.add(id); test(`${RACERS[id].name}: ${name}`, fn); }

test('the registry holds 36 base racers, 36 Second Wind racers and 31 custom racers', () => {
  assert.equal(RACER_IDS.length, 103);
  assert.equal(RACER_IDS.filter((id) => RACERS[id].set === 'custom').length, 31);
  assert.equal(RACER_IDS.filter((id) => RACERS[id].set === 'base').length, 36);
  assert.equal(RACER_IDS.filter((id) => RACERS[id].set === 'second-wind').length, 36);
  for (const id of RACER_IDS) assert.ok(RACERS[id].name && RACERS[id].power && RACERS[id].text, id);
});

// ---------- base game ----------
racerTest('alchemist', 'can turn a 1 or 2 into a move of 4', () => {
  let s = game(['alchemist', B]); go(s, 2); assert.equal(s.race.prompt.p, 'alchemist'); say(s, true); assert.deepEqual(pos(s), [4, 0]);
  s = game(['alchemist', B]); go(s, 1); say(s, false); assert.deepEqual(pos(s), [1, 0]);
  s = game(['alchemist', B]); go(s, 3); assert.equal(s.race.prompt.ui, 'main'); assert.deepEqual(pos(s), [3, 0]);
});
racerTest('babayaga', 'trips racers that stop on her space, and racers she stops on', () => {
  let s = game([B, 'babayaga']); set(s, null, 3); go(s, 3); assert.equal(r(s, 0).tripped, true);
  s = game(['babayaga', B]); set(s, null, 2); go(s, 2); assert.equal(tripped(s, 1), true); assert.equal(tripped(s, 0), false);
});
racerTest('banana', 'trips a racer that passes it, after the full move', () => {
  const s = game([B, 'banana']); set(s, null, 2); go(s, 4); assert.deepEqual(pos(s), [4, 2]); assert.equal(r(s, 0).tripped, true);
});
racerTest('bigbaby', 'nobody shares its space: arrivals land one behind, and Baby pushes others back', () => {
  let s = game([B, 'bigbaby']); set(s, null, 4); go(s, 4); assert.deepEqual(pos(s), [3, 4]);
  s = game(['bigbaby', B]); set(s, null, 3); go(s, 3); assert.deepEqual(pos(s), [3, 2]);
  s = game(['bigbaby', B]); go(s, 2); go(s, 1); go(s, 1); assert.deepEqual(pos(s), [3, 1], 'Start can be shared');
});
racerTest('blimp', 'gets +3 before the second corner and -1 from it on', () => {
  let s = game(['blimp', B]); go(s, 2); assert.equal(r(s, 0).pos, 5);
  s = game(['blimp', B]); set(s, 15); s.race.turn.start = 15; go(s, 3); assert.equal(r(s, 0).pos, 17);
});
racerTest('centaur', 'kicks a passed racer back 2, never past Start', () => {
  let s = game(['centaur', B]); set(s, null, 3); go(s, 5); assert.deepEqual(pos(s), [5, 1]);
  s = game(['centaur', B]); set(s, null, 1); go(s, 5); assert.deepEqual(pos(s), [5, 0]);
});
racerTest('cheerleader', 'can move last place 2 and then herself 1', () => {
  let s = game(['cheerleader', B, B]); set(s, 6, 1, 1); say(s, true); assert.deepEqual(pos(s), [7, 3, 3]);
  s = game(['cheerleader', B, B]); set(s, 0, 4, 4); say(s, true); assert.deepEqual(pos(s), [3, 4, 4], 'cheering for herself is move 2 then move 1');
  s = game(['cheerleader', B, B]); set(s, 6, 1, 1); say(s, false); assert.deepEqual(pos(s), [6, 1, 1]);
});
racerTest('coach', 'gives +1 to everyone on his space, himself included', () => {
  const s = game(['coach', B, B]); set(s, 0, 0, 5); go(s, 3); assert.equal(r(s, 0).pos, 4);
  go(s, 3); assert.equal(r(s, 1).pos, 3, 'no longer on the coach space');
});
racerTest('copycat', 'has the power of the lead racer', () => {
  const s = game([B, 'copycat', 'gunk']); set(s, null, null, 10); go(s, 3);
  assert.equal(r(s, 1).copy, 'r2'); assert.equal(r(s, 0).pos, 1, 'gooped by Gunk and by the copy');
});
racerTest('dicemonger', 'sells one reroll per turn and moves 1 when another racer buys it', () => {
  const s = game([B, 'dicemonger']); rig(s, 2, 5); reply(s, ROLL);
  assert.deepEqual(s.race.prompt.opts, ['keep', 'dicemonger:r1']); say(s, 'dicemonger:r1');
  assert.deepEqual(pos(s), [5, 1]); assert.equal(cur(s), 'r1');
});
racerTest('duelist', 'duels a racer on his space; the higher roll moves 2 and he wins ties', () => {
  let s = game([B, 'duelist']); set(s, null, 3); go(s, 3); assert.equal(s.race.prompt.p, 'duelist'); rig(s, 2, 5); say(s, true); assert.deepEqual(pos(s), [5, 3]);
  s = game([B, 'duelist']); set(s, null, 3); go(s, 3); rig(s, 4, 4); say(s, true); assert.deepEqual(pos(s), [3, 5]);
});
racerTest('egg', 'draws 3 racers before the race and races as one of them', () => {
  const s = game(['egg', B], { deck: ['banana', 'coach', 'gunk', 'hare'] });
  assert.deepEqual(s.race.prompt.opts, ['banana', 'coach', 'gunk']); say(s, 'coach');
  assert.deepEqual(r(s, 0).powers, ['coach']); assert.deepEqual(s.deck, ['hare']); go(s, 3); assert.equal(r(s, 0).pos, 4);
});
racerTest('flipflop', 'can swap spaces with another racer instead of rolling', () => {
  const s = game(['flipflop', B]); go(s, 1); go(s, 6);
  assert.deepEqual(s.race.prompt.opts.find((o) => o.o === 'flipflop').targets, ['r1']); say(s, { o: 'flipflop', target: 'r1' });
  assert.deepEqual(pos(s), [6, 1]); assert.equal(cur(s), 'r1');
});
racerTest('genius', 'takes an extra turn after predicting the roll', () => {
  let s = game(['genius', B]); say(s, 4); go(s, 4); assert.equal(r(s, 0).pos, 4); assert.equal(cur(s), 'r0'); assert.equal(s.race.turnNo, 2);
  s = game(['genius', B]); say(s, 4); go(s, 3); assert.equal(cur(s), 'r1');
});
racerTest('gunk', 'gives other racers -1 to their main move', () => {
  const s = game([B, 'gunk']); go(s, 3); assert.equal(r(s, 0).pos, 2); go(s, 3); assert.equal(r(s, 1).pos, 3);
});
racerTest('hare', 'gets +2 but skips the main move when alone in the lead', () => {
  const s = game(['hare', B]); go(s, 1); assert.equal(r(s, 0).pos, 3);
  go(s, 1); assert.equal(cur(s), 'r1', 'the Hare napped and the turn came straight back'); assert.equal(s.race.turnNo, 4); assert.equal(r(s, 0).pos, 3);
});
racerTest('heckler', 'moves 2 when a racer ends its turn within 1 space of where it started', () => {
  const s = game([B, 'heckler']); go(s, 1); assert.deepEqual(pos(s), [1, 2]);
  go(s, 3); assert.deepEqual(pos(s), [1, 5]); go(s, 2); assert.deepEqual(pos(s), [3, 5]);
});
racerTest('hypnotist', 'can warp a racer to its space at the start of its turn', () => {
  const s = game([B, 'hypnotist']); set(s, null, 5); go(s, 2);
  assert.deepEqual(s.race.prompt.opts, ['r0']); say(s, 'r0'); assert.deepEqual(pos(s), [5, 5]);
});
racerTest('inchworm', 'makes a racer that rolls a 1 skip the move, and moves 1', () => {
  const s = game([B, 'inchworm']); go(s, 1); assert.deepEqual(pos(s), [0, 1]);
});
racerTest('lackey', 'moves 2 when another racer rolls a 6', () => {
  const s = game([B, 'lackey']); go(s, 6); assert.deepEqual(pos(s), [6, 2]);
});
racerTest('leaptoad', 'does not count spaces that hold other racers', () => {
  const s = game(['leaptoad', B, B]); set(s, null, 2, 3); go(s, 2); assert.equal(r(s, 0).pos, 4);
  // Regression (sweep seed 2899): the leap onto the line sets off Scoocher, whose move offers Suckerfish a ride.
  // Leaptoad must have finished before that prompt, not wait on the line still racing.
  const t = game(['leaptoad', 'scoocher', 'suckerfish']); set(t, 27, 28, 28); go(t, 2);
  assert.deepEqual([r(t, 0).status, r(t, 0).place], ['finished', 1]);
});
racerTest('longlegs', 'can move 5 instead of rolling, and it is still a main move', () => {
  const s = game(['longlegs', 'gunk']); say(s, { o: 'longlegs' }); assert.equal(r(s, 0).pos, 4);
});
racerTest('loveableloser', 'takes a point chip when alone in last place at the start of the turn', () => {
  const s = game([B, 'loveableloser']); go(s, 3); assert.equal(s.players[1].points, 1);
});
racerTest('magician', 'can reroll the main move twice and must keep the last roll', () => {
  const s = game(['magician', B]); rig(s, 1, 2, 6); reply(s, ROLL); say(s, 'magician:r0'); say(s, 'magician:r0');
  assert.equal(r(s, 0).pos, 6); assert.equal(cur(s), 'r1');
});
racerTest('mastermind', 'ends the race and takes 2nd when the predicted racer wins', () => {
  const s = game([B, 'mastermind', B]); go(s, 3); assert.equal(s.race.prompt.p, 'mastermind'); say(s, 'r0');
  set(s, 29); go(s, 1); go(s, 1); go(s, 2);
  assert.equal(s.race.over, true); assert.deepEqual(s.race.placed, ['r0', 'r1']); assert.deepEqual(s.players.map((p) => p.points), [3, 1, 0]);
});
racerTest('mouth', 'eliminates the one racer on the space it stops on', () => {
  let s = game(['mouth', B, B]); set(s, null, 4, 9); go(s, 4); assert.equal(r(s, 1).status, 'out'); assert.equal(s.race.over, false);
  s = game(['mouth', B, B]); set(s, null, 4, 4); go(s, 4); assert.equal(r(s, 1).status, 'racing', 'two racers there: no chomp');
});
racerTest('partyanimal', 'pulls everyone 1 space closer and gets +1 per racer on its space', () => {
  const s = game([B, 'partyanimal', B]); go(s, 4); assert.deepEqual(pos(s), [3, 0, 0]); go(s, 2); assert.equal(r(s, 1).pos, 3);
});
racerTest('rocketscientist', 'can double the roll, then trips', () => {
  const s = game(['rocketscientist', B]); go(s, 4); say(s, true); assert.equal(r(s, 0).pos, 8); assert.equal(r(s, 0).tripped, true);
});
racerTest('romantic', 'moves 2 when anyone stops on a space with exactly one other racer', () => {
  const s = game([B, 'romantic', B]); set(s, null, null, 3); go(s, 3); assert.deepEqual(pos(s), [3, 2, 3]);
});
racerTest('scoocher', "moves 1 whenever another racer's power happens", () => {
  const s = game([B, 'scoocher', 'gunk']); go(s, 3); assert.deepEqual(pos(s), [2, 1, 0]);
});
racerTest('sisyphus', 'starts with 4 chips; a 6 sends it to Start and costs a chip', () => {
  const s = game(['sisyphus', B]); assert.equal(s.players[0].points, 4); set(s, 10); go(s, 6);
  assert.equal(r(s, 0).pos, 0); assert.equal(s.players[0].points, 3);
});
racerTest('skipper', 'goes next when anyone rolls a 1, and play continues to its left', () => {
  const s = game([B, B, 'skipper']); go(s, 1); assert.equal(cur(s), 'r2'); go(s, 3); assert.equal(cur(s), 'r0');
});
racerTest('stickler', 'lets other racers finish only with the exact amount', () => {
  const s = game([B, 'stickler']); set(s, 28); go(s, 5); assert.equal(r(s, 0).pos, 28); go(s, 3); go(s, 2);
  assert.equal(r(s, 0).status, 'finished');
});
racerTest('suckerfish', 'can move along with a racer that starts a move on its space', () => {
  const s = game([B, 'suckerfish']); go(s, 4); assert.equal(s.race.prompt.who, 1); say(s, true); assert.deepEqual(pos(s), [4, 4]);
});
racerTest('thirdwheel', 'can warp to a space with exactly 2 racers and still gets its main move', () => {
  const s = game([B, B, 'thirdwheel']); go(s, 3); go(s, 3); assert.deepEqual(s.race.prompt.opts, [3]); say(s, 3);
  assert.equal(r(s, 2).pos, 3); go(s, 2); assert.equal(r(s, 2).pos, 5);
});
racerTest('twin', 'can race with the powers of a racer that won an earlier race', () => {
  const s = game(['twin', B], { winners: ['coach'] }); assert.deepEqual(s.race.prompt.opts, ['coach']); say(s, 'coach');
  assert.deepEqual(r(s, 0).powers, ['coach']); go(s, 3); assert.equal(r(s, 0).pos, 4);
});

// ---------- Second Wind ----------
racerTest('bitemark', 'transforms on a 1 or 2 and then eliminates racers it passes', () => {
  const s = game(['bitemark', B, B]); set(s, null, 1, 9); go(s, 2);
  assert.equal(r(s, 0).were, true); assert.equal(r(s, 1).status, 'out'); assert.equal(r(s, 2).status, 'racing');
});
racerTest('blunderdog', 'triples the roll in last place and otherwise moves backwards', () => {
  const s = game(['blunderdog', B]); go(s, 2); assert.equal(r(s, 0).pos, 6); go(s, 1); go(s, 4); assert.equal(r(s, 0).pos, 2);
});
racerTest('cheatah', 'sets its die in secret and does not move if the player to the right guesses it', () => {
  let s = game(['cheatah', B]); assert.deepEqual(s.race.prompt.opts.map((o) => o.o), ['cheatah']);
  say(s, { o: 'cheatah', n: 5 }); assert.equal(s.race.prompt.who, 1); assert.equal(JSON.stringify(s.race.prompt).includes('"data":5'), false); say(s, 3); assert.equal(r(s, 0).pos, 5);
  s = game(['cheatah', B]); say(s, { o: 'cheatah', n: 5 }); say(s, 5); assert.equal(r(s, 0).pos, 0);
});
racerTest('critic', 'can force a racer ahead of it to reroll, once per turn', () => {
  const s = game([B, 'critic']); set(s, 5); rig(s, 6, 2); reply(s, ROLL); assert.equal(s.race.prompt.p, 'critic'); assert.equal(s.race.prompt.who, 1);
  say(s, true); assert.equal(r(s, 0).pos, 7); assert.equal(cur(s), 'r1');
});
racerTest('diva', 'swaps with the leader when last, otherwise with last place', () => {
  const s = game([B, 'diva', B]); go(s, 4); assert.deepEqual(pos(s), [0, 4, 0], 'last place takes the lead'); go(s, 1);
  go(s, 2); go(s, 2); assert.equal(s.race.prompt.p, 'diva', 'two racers tie for last, so the Diva picks'); say(s, 'r0');
  assert.deepEqual(pos(s), [5, 2, 2]);
});
racerTest('doppelgangster', 'eliminates the first racer across the line and takes its power', () => {
  const s = game(['gunk', 'doppelgangster', B]); set(s, 28); go(s, 5);
  assert.equal(r(s, 0).status, 'out'); assert.deepEqual(s.race.placed, []); assert.deepEqual(r(s, 1).extra, ['gunk']);
});
racerTest('gloth', 'gets -1 to its main move and 3 points for ending no further than the second corner', () => {
  const s = game(['gloth', B, B]); go(s, 3); assert.equal(r(s, 0).pos, 2); set(s, 15, 29, 29); go(s, 1); go(s, 1);
  assert.equal(s.race.over, true); assert.deepEqual(s.players.map((p) => p.points), [3, 3, 1]);
});
racerTest('hogknight', 'rides a hog worth +2; a racer that stops on the hog takes it', () => {
  const s = game(['hogknight', B]); go(s, 2); assert.equal(r(s, 0).pos, 4); go(s, 4);
  assert.equal(s.race.hogs[0].rider, 'r1'); go(s, 2); assert.equal(r(s, 0).pos, 6); go(s, 1); assert.equal(r(s, 1).pos, 7);
});
racerTest('hopfrog', 'takes an extra turn when it ends 1 space behind a racer', () => {
  const s = game(['hopfrog', B]); set(s, null, 3); go(s, 2); assert.equal(cur(s), 'r0'); assert.equal(s.race.turnNo, 2);
});
racerTest('hotel', 'charges a point to racers that stop on its space, or trips them if broke', () => {
  let s = game([B, 'hotel'], { points: [2, 0] }); set(s, null, 3); go(s, 3); assert.deepEqual(s.players.map((p) => p.points), [1, 1]); assert.equal(r(s, 0).tripped, false);
  s = game([B, 'hotel']); set(s, null, 3); go(s, 3); assert.equal(r(s, 0).tripped, true);
});
racerTest('icarus', 'gets +3 and is eliminated on a 6', () => {
  let s = game(['icarus', B, B]); go(s, 2); assert.equal(r(s, 0).pos, 5);
  s = game(['icarus', B, B]); go(s, 6); assert.equal(r(s, 0).status, 'out');
});
racerTest('kingtripper', 'can trip the lead racer at the start of its turn', () => {
  const s = game([B, 'kingtripper']); go(s, 3); assert.deepEqual(s.race.prompt.opts, ['r0']); say(s, 'r0'); assert.equal(r(s, 0).tripped, true);
});
racerTest('kraken', 'once per race warps everyone to its space and trips them', () => {
  const s = game([B, B, 'kraken']); go(s, 5); go(s, 3); assert.equal(s.race.prompt.p, 'kraken'); say(s, true);
  assert.deepEqual(pos(s), [0, 0, 0]); assert.deepEqual([r(s, 0).tripped, r(s, 1).tripped, r(s, 2).tripped], [true, true, false]);
  go(s, 2); assert.equal(cur(s), 'r2', 'both others skip, and the Kraken is not asked again'); assert.equal(s.race.prompt.ui, 'main');
});
racerTest('lesaboteur', 'makes other racers that roll a 3 move backwards', () => {
  const s = game([B, 'lesaboteur']); set(s, 10); go(s, 3); assert.equal(r(s, 0).pos, 7); go(s, 3); assert.equal(r(s, 1).pos, 3);
});
racerTest('magicalathlete', 'does something different on every face of the die', () => {
  const mk = () => { const s = game(['magicalathlete', B, B]); set(s, 5, 1, 8); return s; };
  let s = mk(); go(s, 1); assert.equal(r(s, 0).pos, 12);
  s = mk(); go(s, 2); assert.deepEqual(pos(s), [5, 5, 8]);
  s = mk(); go(s, 3); say(s, 'r2'); assert.deepEqual(pos(s), [8, 1, 8]); assert.equal(r(s, 2).tripped, true);
  s = mk(); go(s, 4); assert.equal(r(s, 0).pos, 9); assert.equal(cur(s), 'r0');
  s = mk(); go(s, 5); assert.deepEqual(pos(s), [5, 1, 3]);
  s = mk(); go(s, 6); assert.equal(r(s, 0).pos, 11); assert.equal(r(s, 2).tripped, true);
});
racerTest('mole', 'can move 6 instead of rolling when nobody is within 1 space', () => {
  const s = game([B, 'mole']); assert.equal(s.race.prompt.opts.length, 1); go(s, 5);
  assert.ok(s.race.prompt.opts.some((o) => o.o === 'mole')); say(s, { o: 'mole' }); assert.equal(r(s, 1).pos, 6);
  go(s, 2); assert.equal(s.race.prompt.opts.some((o) => o.o === 'mole'), false, 'a racer is now 1 space away');
});
racerTest('mrdiceguy', 'rolls six dice and picks a number that came up more than once', () => {
  let s = game(['mrdiceguy', B]); rig(s, 2, 2, 3, 4, 5, 5); reply(s, ROLL); assert.deepEqual(s.race.prompt.opts, [2, 5]); say(s, 5); assert.equal(r(s, 0).pos, 5);
  s = game(['mrdiceguy', B]); go(s, 1, 2, 3, 4, 5, 6); assert.equal(r(s, 0).pos, 0); assert.equal(cur(s), 'r1');
});
racerTest('mush', 'draws a racer card on a 1 or 2 and keeps its power', () => {
  const s = game(['mush', B], { deck: ['hare', 'gunk'] }); go(s, 2); assert.deepEqual(r(s, 0).extra, ['hare']); assert.equal(r(s, 0).pos, 4);
});
racerTest('nemesis', 'rolls along and moves the same amount on a match, after the roller', () => {
  let s = game([B, 'nemesis']); go(s, 4, 4); assert.deepEqual(pos(s), [4, 4]);
  s = game([B, 'nemesis']); go(s, 4, 2); assert.deepEqual(pos(s), [4, 0]);
});
racerTest('nepobaby', 'starts on the first corner', () => {
  const s = game(['nepobaby', B]); assert.deepEqual(pos(s), [12, 0]);
});
racerTest('null', 'gives racers ahead of it -1 and blanks their powers', () => {
  let s = game([B, 'null']); set(s, 5); go(s, 3); assert.equal(r(s, 0).pos, 7);
  s = game(['hare', 'null']); set(s, 5); go(s, 3); assert.equal(r(s, 0).pos, 7, 'no Hare bonus while ahead of <NULL>');
  s = game(['hare', 'null']); set(s, 0, 5); go(s, 3); assert.equal(r(s, 0).pos, 5, 'behind <NULL> the Hare keeps +2');
});
racerTest('overtaker', 'gets +1 for each racer ahead of it', () => {
  const s = game(['overtaker', B, B]); set(s, null, 5, 7); go(s, 2); assert.equal(r(s, 0).pos, 4);
});
racerTest('partypooper', 'forces every 6 to be rerolled and moves 1 each time', () => {
  const s = game([B, 'partypooper']); go(s, 6, 6, 3); assert.deepEqual(pos(s), [3, 2]);
});
racerTest('penguin', 'trips when passed, then doubles its next roll instead of skipping', () => {
  const s = game([B, 'penguin']); set(s, null, 2); go(s, 4); assert.equal(r(s, 1).tripped, true);
  go(s, 3); assert.equal(r(s, 1).pos, 8); assert.equal(r(s, 1).tripped, false);
});
racerTest('showoff', 'keeps rolling to add up, and loses the move on the same or lower', () => {
  let s = game(['showoff', B]); go(s, 2); rig(s, 4); say(s, true); rig(s, 3); say(s, true); assert.equal(r(s, 0).pos, 0);
  s = game(['showoff', B]); go(s, 2); rig(s, 4); say(s, true); say(s, false); assert.equal(r(s, 0).pos, 6);
});
racerTest('soulmate', 'warps to its chosen racer when it starts a turn within 5 spaces', () => {
  const s = game([B, 'soulmate']); assert.deepEqual(s.race.prompt.opts, ['r0']); say(s, 'r0'); go(s, 4);
  assert.deepEqual(pos(s), [4, 4]); go(s, 1); set(s, 5); go(s, 6); assert.equal(r(s, 1).pos, 5, 'six away is too far');
});
racerTest('speeddemon', "gets +1 per point its player has, and is eliminated when 4 or more ahead", () => {
  let s = game(['speeddemon', B], { points: [3, 0] }); go(s, 2); assert.equal(r(s, 0).pos, 5);
  s = game([B, 'speeddemon', B]); set(s, null, 10); go(s, 1); assert.equal(r(s, 1).status, 'out');
});
racerTest('spoilsport', 'cancels the race for 3 points when everyone else is 5 or more ahead', () => {
  const s = game([B, 'spoilsport', B]); set(s, 4, 0, 7); go(s, 2);
  assert.equal(s.race.over, true); assert.equal(s.race.why, 'foul'); assert.deepEqual(s.players.map((p) => p.points), [0, 3, 0]);
});
racerTest('stepdad', 'gives the racer to its left +2 and scores 3 if that racer wins', () => {
  const s = game(['stepdad', B, B]); go(s, 2); assert.equal(r(s, 0).pos, 2); go(s, 2); assert.equal(r(s, 1).pos, 4);
  go(s, 2); assert.equal(r(s, 2).pos, 2); set(s, null, 28); go(s, 1); go(s, 1);
  assert.equal(r(s, 1).place, 1); assert.equal(s.players[0].points, 3);
});
racerTest('streaker', 'scores a point for passing racers during its main move', () => {
  const s = game(['streaker', B, B]); set(s, null, 2, 3); go(s, 4); assert.equal(s.players[0].points, 1);
});
racerTest('stunner', 'makes other racers within 1 space roll a 1', () => {
  const s = game([B, 'stunner']); set(s, null, 1); go(s, 5); assert.equal(r(s, 0).pos, 1);
  set(s, 6, 1); go(s, 2); go(s, 5); assert.equal(r(s, 0).pos, 11, 'out of range, so the roll stands');
});
racerTest('switcharoo', 'can trade racers with a neighbour at the end of its turn', () => {
  const s = game(['switcharoo', B]); set(s, null, 3); go(s, 2); assert.deepEqual(s.race.prompt.opts, ['r1']); say(s, 'r1');
  assert.deepEqual([r(s, 0).owner, r(s, 1).owner], [1, 0]); assert.deepEqual(s.race.order, ['r1', 'r0']); assert.deepEqual([r(s, 0).pos, r(s, 1).pos], [2, 3]);
});
racerTest('tail', 'can warp to the space behind the next racer ahead and still moves', () => {
  const s = game([B, 'tail']); go(s, 6); assert.equal(s.race.prompt.p, 'tail'); say(s, true); assert.equal(r(s, 1).pos, 5); go(s, 3); assert.equal(r(s, 1).pos, 8);
});
racerTest('thehose', 'rolls at the end of its turn and trips racers that many spaces ahead', () => {
  const s = game(['thehose', B, B]); set(s, null, 5, 9); go(s, 3, 3);
  assert.deepEqual([tripped(s, 1), tripped(s, 2)], [true, false]);
});
racerTest('understudy', "copies another racer's power before the race", () => {
  const s = game(['understudy', 'gunk', B]); assert.deepEqual(s.race.prompt.opts, ['r1', 'r2']); say(s, 'r1');
  assert.deepEqual(r(s, 0).powers, ['gunk']); go(s, 3); assert.equal(r(s, 0).pos, 2); go(s, 3); assert.equal(r(s, 1).pos, 2, 'two Gunks goop each other');
});

test('every racer has its own behaviour test (Re-Runner is covered in flow.test.js)', () => {
  assert.deepEqual(RACER_IDS.filter((id) => RACERS[id].set !== 'custom' && !tested.has(id)), ['rerunner']);
});
