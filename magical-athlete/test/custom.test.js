// The 28 custom racers: one behaviour test each, the Scammer line swap in depth, and the lobby switch that leaves them out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, view, meta } from '../src/engine.js';
import { game, reply, rig, invariants, playOut } from './helpers.js';
import { RACERS, RACER_IDS } from '../src/racers.js';

const B = 'rerunner'; // has no in-race power, so it is the neutral racer in these tests
const CUSTOM = RACER_IDS.filter((id) => RACERS[id].set === 'custom');
const r = (s, i) => s.race.racers['r' + i];
const pos = (s) => s.race.order.map((k) => s.race.racers[k].pos);
const set = (s, ...p) => p.forEach((v, i) => { if (v != null) s.race.racers['r' + i].pos = v; });
function go(s, ...dice) { rig(s, ...dice); assert.equal(s.race.prompt?.ui, 'main', 'expected a main-move prompt, got ' + JSON.stringify(s.race.prompt)); reply(s, { o: 'roll' }); invariants(s); }
const say = (s, v) => { reply(s, v); invariants(s); };
const asked = (s, p, k) => { assert.equal(s.race.prompt?.p, p, `expected a ${p} prompt, got ${JSON.stringify(s.race.prompt)}`); if (k) assert.equal(s.race.prompt.k, k); return s.race.prompt; };
const saw = (s, t) => s.race.fx.filter((f) => f.t === t);
const seen = (s, i) => view(s, 'p1').race.racers[i];
const points = (s) => s.players.map((p) => p.points);
const tested = new Set();
function racerTest(id, name, fn) { tested.add(id); test(`${RACERS[id].name}: ${name}`, fn); }

test('the custom set holds 28 racers, each with a name, a power and card text', () => {
  assert.equal(CUSTOM.length, 28);
  assert.equal(CUSTOM[0], 'scammer', 'Scammer leads the set');
  for (const id of CUSTOM) assert.ok(RACERS[id].name && RACERS[id].power && RACERS[id].text, id);
  assert.equal(Object.values(meta().racers).filter((c) => c.set === 'custom').length, 28, 'the client is told which racers are custom');
});
test('round 2 names: Scammer carries a struck-out Adrian, Paramedic is Jonathan, M.D., and Sandbagger made way for Jason', () => {
  const m = meta().racers;
  assert.deepEqual([m.scammer.name, m.scammer.strike], ['Scammer', 'Adrian']);
  assert.deepEqual(Object.keys(m).filter((id) => m[id].strike), ['scammer'], 'no other racer has a struck-out word');
  assert.equal(m.paramedic.name, 'Jonathan, M.D.');
  assert.equal(m.sandbagger, undefined);
  assert.deepEqual(['engineer', 'pharmacist', 'traveler', 'taunter', 'prosecutor'].map((id) => m[id].name),
    ['Jason, Structural Engineer', 'Katrina, Pharmacist', 'Derrick, the Traveler', 'Sofia, the Taunter', 'Richard, the Prosecutor']);
});

// ---------- Scammer ----------
racerTest('scammer', 'swaps Start and Finish when the leader ends a turn within 5 of the line, and everyone runs the other way', () => {
  const s = game([B, 'scammer', B]); set(s, 26, 0, 3);
  go(s, 1);
  assert.equal(r(s, 0).pos, 27, 'the leader stays where it stopped');
  assert.equal(view(s, 'p0').race.goal, 0, 'every seat sees the new goal');
  assert.equal(view(s, 'p0').race.scammed, true);
  assert.deepEqual(saw(s, 'scam').map((f) => [f.r, f.x, f.goal]), [['r1', 'r0', 0]]);
  assert.ok(s.log.some((l) => l.includes("Wait, those aren't the rules!")));
  assert.equal(r(s, 1).pos, 1, 'a racer still on the old Start steps off the new finish line');
  go(s, 1);
  assert.deepEqual([r(s, 1).status, r(s, 1).place, r(s, 1).pos], ['finished', 1, 0], 'Scammer runs to square 0 and wins');
  go(s, 2);
  assert.equal(r(s, 2).pos, 1, 'forward now means toward square 0');
  go(s, 4);
  assert.equal(r(s, 0).pos, 23, 'the old leader has the whole track to run back');
});
test('Scammer: a leader 6 away that rolls a 6 finishes and nothing happens; the rule waits for the next leader', () => {
  const s = game([B, 'scammer', B]); set(s, 24, 5, 22);
  go(s, 6);
  assert.deepEqual([r(s, 0).status, r(s, 0).place], ['finished', 1]);
  assert.equal(s.race.goal, 30); assert.equal(saw(s, 'scam').length, 0);
  go(s, 1);
  assert.equal(s.race.goal, 30, 'Scammer itself is nowhere near the line');
  go(s, 4);
  assert.equal(r(s, 2).pos, 26);
  assert.equal(s.race.goal, 0, 'the next leader to end a turn within 5 triggers it');
  assert.equal(r(s, 0).place, 1, 'a racer that already finished keeps its place');
});
test('Scammer: only the leader triggers it, exactly 6 away does not, and it happens once per race', () => {
  let s = game([B, B, 'scammer']); set(s, 20, 28, 0);
  go(s, 6);
  assert.equal(r(s, 0).pos, 26); assert.equal(s.race.goal, 30, 'r0 is within 5 but r1 leads');
  s = game([B, 'scammer']); set(s, 20, 0);
  go(s, 4);
  assert.equal(s.race.goal, 30, '6 away is outside the zone');
  s = game([B, 'scammer', B]); set(s, 26, 10, 20);
  go(s, 1); assert.equal(s.race.goal, 0);
  set(s, null, 4, null); go(s, 1);
  assert.equal(r(s, 1).pos, 3, 'Scammer leads, 3 from the new finish');
  assert.equal(s.race.goal, 0, 'no second swap');
  assert.equal(saw(s, 'scam').length, 1);
});
test('Scammer: with no Scammer in the race the lines never move', () => {
  const s = game([B, B]); set(s, 26, 0); go(s, 1);
  assert.equal(s.race.goal, 30);
});
test('Scammer: after the swap, lead, passing, backward moves and board squares all follow the new direction', () => {
  // Centaur kicks a passed racer "backward 2": away from square 0.
  let s = game(['centaur', B]); s.race.goal = 0; set(s, 10, 8); go(s, 4);
  assert.deepEqual(pos(s), [6, 10]);
  // Hare naps only when alone in the lead, and the lead is now the lowest square.
  s = game([B, 'hare']); s.race.goal = 0; set(s, 20, 9); go(s, 1);
  assert.equal(s.race.turn.r, 'r0', 'Hare, alone in front at square 9, skipped its move');
  assert.equal(r(s, 1).pos, 9);
  // A +2 board square pushes toward the new goal.
  s = game([B, B], { board: 'wildWilds' }); s.race.goal = 0; s.race.specials = [{ i: 5, kind: 'move', n: 2 }]; s.race.stars = []; set(s, 8, 20); go(s, 3);
  assert.equal(r(s, 0).pos, 3);
  // Big Baby's "space behind me" is one square further from the goal.
  s = game([B, 'bigbaby']); s.race.goal = 0; set(s, 12, 9); go(s, 3);
  assert.deepEqual(pos(s), [10, 9]);
  // Sisyphus warps to the Start, which is now square 30.
  s = game(['sisyphus', B]); s.race.goal = 0; set(s, 12, 9); go(s, 6);
  assert.equal(r(s, 0).pos, 30);
  // Blimp's corner is measured in distance run: 20 squares in is past the second corner.
  s = game([B, 'blimp']); s.race.goal = 0; set(s, 29, 10); go(s, 1); go(s, 3);
  assert.equal(r(s, 1).pos, 8, '3 - 1');
});
test('Scammer: whole races with the swap still finish cleanly on every kind of board', () => {
  let flips = 0, home = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = game(['scammer', 'centaur', 'bigbaby', 'tail'], { seed, board: ['mildMile', 'wildWilds', 'whirlyWorld', 'bouncyBoulevard', 'crumblingCanyon', 'magneticMeadows'][seed % 6] });
    playOut(s, seed);
    if (s.race.scammed) flips++;
    if (s.race.placed.some((k) => s.race.racers[k].pos === 0)) home++;
  }
  assert.ok(flips > 15, `only ${flips} swaps in 60 races`);
  assert.ok(home > 10, `only ${home} races were won at the old Start`);
});

// ---------- the others ----------
racerTest('procrastinator', 'skips its first 3 main moves, then every main move gets +5', () => {
  const s = game(['procrastinator', B]);
  for (let n = 1; n <= 3; n++) { assert.equal(s.race.turn.r, 'r1', `main move ${n} is skipped`); go(s, 1); }
  assert.deepEqual(pos(s), [0, 3]); assert.equal(seen(s, 0).mem.late, 3);
  go(s, 2); assert.equal(r(s, 0).pos, 7);
  go(s, 1); go(s, 1); assert.equal(r(s, 0).pos, 13);
});
racerTest('ghost', 'gets -1, and no other racer and no map effect touches it', () => {
  let s = game(['ghost', B]); go(s, 3); assert.equal(r(s, 0).pos, 2, 'its own -1');
  s = game(['ghost', 'gunk']); go(s, 3); assert.equal(r(s, 0).pos, 2, 'Gunk cannot slow it');
  s = game(['centaur', 'ghost']); set(s, null, 3); go(s, 5);
  assert.deepEqual(pos(s), [5, 3], 'Centaur cannot kick it'); assert.deepEqual(saw(s, 'immune').map((f) => [f.r, f.by]), [['r1', 'r0']]);
  s = game([B, 'ghost', 'babayaga']); set(s, null, 3, 5); go(s, 1); go(s, 3);
  assert.deepEqual([r(s, 1).pos, r(s, 1).tripped], [5, false], 'Baba Yaga cannot trip it');
  s = game(['kraken', 'ghost', B]); set(s, 9, 2, 3); say(s, true);
  assert.deepEqual(pos(s).slice(0, 3), [9, 2, 9], 'Kraken grabs everyone else');
  s = game(['ghost', B], { board: 'wildWilds' }); s.race.specials = [{ i: 2, kind: 'trip' }, { i: 5, kind: 'move', n: 2 }]; s.race.stars = [{ i: 8, by: null }];
  go(s, 3); assert.equal(r(s, 0).tripped, false, 'roots do not trip it');
  go(s, 1); go(s, 4); assert.equal(r(s, 0).pos, 5, 'sunbeams do not push it');
  go(s, 1); go(s, 4); assert.equal(r(s, 0).pos, 8); assert.deepEqual(points(s), [0, 0], 'and it takes no star');
  s = game(['ghost', 'bigbaby']); set(s, null, 2); go(s, 3);
  assert.equal(r(s, 0).pos, 1, 'Big Baby still takes up the whole space');
});
racerTest('paramedic', 'can stand a tripped racer back up and then moves 3', () => {
  let s = game([B, 'banana', 'paramedic']); set(s, null, 2, 10); go(s, 4);
  asked(s, 'paramedic'); say(s, true);
  assert.equal(r(s, 0).tripped, false); assert.equal(r(s, 2).pos, 13);
  s = game([B, 'banana', 'paramedic']); set(s, null, 2, 10); go(s, 4); say(s, false);
  assert.equal(r(s, 0).tripped, true); assert.equal(r(s, 2).pos, 10);
});
racerTest('shadow', 'can warp to the space a warping racer just left', () => {
  let s = game([B, 'hypnotist', 'shadow']); set(s, 20, 5, 1); go(s, 1);
  say(s, 'r0'); asked(s, 'shadow'); say(s, true);
  assert.deepEqual(pos(s), [5, 5, 21], 'Hypnotist pulled r0 from 21, and Shadow took its place');
  s = game([B, 'hypnotist', 'shadow']); set(s, 20, 5, 1); go(s, 1); say(s, 'r0'); say(s, false);
  assert.equal(r(s, 2).pos, 1);
  s = game([B, 'shadow']); set(s, 3, 1); go(s, 2);
  assert.equal(s.race.turn.r, 'r1', 'an ordinary move is not a warp');
});
racerTest('closer', 'moves forward 5 the moment the first racer finishes', () => {
  const s = game([B, 'closer', B]); set(s, 28, 10, 0); go(s, 3);
  assert.equal(r(s, 0).place, 1); assert.equal(r(s, 1).pos, 15);
  set(s, null, null, 28); go(s, 1); assert.equal(r(s, 1).pos, 16, 'only for the first finisher');
});
racerTest('auctioneer', 'lets each other player move their racer 1, and moves 1 for each player who does', () => {
  let s = game(['auctioneer', B, B]);
  assert.deepEqual([asked(s, 'auctioneer').who, s.race.prompt.ui], [1, 'yn'], "the other racer's player decides");
  say(s, true); assert.equal(asked(s, 'auctioneer').who, 2); say(s, false);
  assert.deepEqual(pos(s), [1, 1, 0]); assert.equal(s.race.prompt.ui, 'main');
  s = game(['auctioneer', B, B, B, B]);
  for (let n = 0; n < 4; n++) say(s, true);
  assert.deepEqual(pos(s), [4, 1, 1, 1, 1], '1 per player, with no cap');
  s = game(['auctioneer', B, B, B], { owners: [0, 1, 1, 2] });
  assert.equal(asked(s, 'auctioneer').who, 1); say(s, true);
  assert.equal(asked(s, 'auctioneer').who, 2, 'a player with two racers is asked once'); say(s, false);
  assert.deepEqual(pos(s), [1, 1, 0, 0], "the yes moves that player's first racer in turn order");
  assert.equal(s.race.prompt.ui, 'main');
  s = game(['auctioneer', B, B]); say(s, false); say(s, false);
  assert.deepEqual(pos(s), [0, 0, 0]);
});
racerTest('rubberbandit', 'moves forward 2 whenever another racer goes backward, warps included', () => {
  let s = game(['centaur', B, 'rubberbandit']); set(s, 0, 3, 10); go(s, 5);
  assert.deepEqual(pos(s), [5, 1, 12]);
  s = game(['sisyphus', 'rubberbandit']); set(s, 8, 10); go(s, 6);
  assert.deepEqual(pos(s), [0, 12], 'Sisyphus warping back to the Start counts');
  s = game([B, 'rubberbandit']); go(s, 3); assert.equal(r(s, 1).pos, 0, 'forward moves do not');
});
racerTest('conductor', "after its main move, every racer on a square of its square's colour moves forward 1", () => {
  const s = game(['conductor', B, B]); set(s, 0, 7, 9);
  s.race.tint[3] = 1; s.race.tint[7] = 1; s.race.tint[9] = 2; s.race.tint[4] = 0; s.race.tint[8] = 0;
  go(s, 3);
  assert.deepEqual(pos(s), [4, 8, 9]);
});
racerTest('professor', 'moves 3 whenever two rolled main moves in a row show the same die, and its card knows the die to match', () => {
  const s = game([B, B, 'professor']);
  assert.equal(seen(s, 2).mem.prof, null, 'nothing to match before the first roll');
  go(s, 4); assert.equal(r(s, 2).pos, 0); assert.equal(seen(s, 2).mem.prof, 4);
  go(s, 4); assert.equal(r(s, 2).pos, 3, 'two 4s in a row');
  go(s, 4); assert.equal(r(s, 2).pos, 10, 'its own roll counts too: 3 more, then the 4');
  go(s, 2); assert.equal(r(s, 2).pos, 10); assert.equal(seen(s, 2).mem.prof, 2);
  assert.equal(seen(s, 0).mem.prof, undefined, 'only the Professor carries it');
});
test('Professor: fixed moves and skipped moves are passed over without breaking the pair', () => {
  const s = game([B, 'longlegs', 'professor']);
  go(s, 4); say(s, { o: 'longlegs' });
  assert.equal(seen(s, 2).mem.prof, 4, 'Long Legs moving 5 without a roll changes nothing');
  go(s, 4); assert.equal(r(s, 2).pos, 7, 'the 4 before the fixed move and this 4 are a pair');
  r(s, 1).tripped = true; go(s, 1);
  assert.equal(s.race.turn.r, 'r2', 'the tripped racer stood up without a main move');
  go(s, 1); assert.equal(r(s, 2).pos, 11, '1 and 1 around the skipped move: 3 more, then the 1');
});
racerTest('trapper', 'can leave one trap on its space; the next other racer to stop there trips', () => {
  const s = game(['trapper', B, B]); go(s, 3);
  asked(s, 'trapper'); say(s, true);
  assert.deepEqual(view(s, 'p1').race.traps, [{ i: 3, by: 'r0' }]);
  go(s, 4); assert.equal(r(s, 1).tripped, false, 'passing over it is safe');
  go(s, 3);
  assert.equal(r(s, 2).tripped, true); assert.deepEqual(saw(s, 'snap').map((f) => [f.r, f.at, f.by]), [['r2', 3, 'r0']]);
  assert.deepEqual(s.race.traps, [], 'the trap is used up');
  go(s, 2); say(s, true); assert.deepEqual(s.race.traps, [{ i: 5, by: 'r0' }]);
  go(s, 1); go(s, 2); say(s, true);
  assert.deepEqual(s.race.traps, [{ i: 7, by: 'r0' }], 'a new trap removes the old one');
});
racerTest('snowball', 'starts at -6 and gains 2 after each main move, up to +6', () => {
  const s = game(['snowball', B]);
  assert.equal(seen(s, 0).mem.snow, -6);
  const stops = [];
  for (let n = 0; n < 5; n++) { go(s, 6); stops.push(r(s, 0).pos); go(s, 1); }
  assert.deepEqual(stops, [0, 2, 6, 12, 20], '6-6, 6-4, 6-2, 6+0, 6+2');
  const t = game(['snowball', B]);
  for (let n = 0; n < 7; n++) { go(t, 1); go(t, 1); }
  assert.equal(seen(t, 0).mem.snow, 6, 'never more than +6'); assert.equal(r(t, 0).pos, 0 + 0 + 0 + 1 + 3 + 5 + 7);
});
racerTest('mirrorball', 'can flip its die to the opposite face, and then every other racer moves 1', () => {
  let s = game(['mirrorball', B, B]); go(s, 1);
  asked(s, 'mirrorball'); say(s, true);
  assert.deepEqual(pos(s), [6, 1, 1]);
  s = game(['mirrorball', B, B]); go(s, 3); say(s, false);
  assert.deepEqual(pos(s), [3, 0, 0]);
});
racerTest('anchor', "can drag along a racer whose power moved it, the same distance and direction", () => {
  let s = game(['centaur', 'anchor']); set(s, 0, 3); go(s, 5);
  asked(s, 'anchor'); say(s, true);
  assert.deepEqual(pos(s), [3, 1], 'Centaur kicked it back 2 and goes back 2 itself');
  s = game(['centaur', 'anchor']); set(s, 0, 3); go(s, 5); say(s, false);
  assert.deepEqual(pos(s), [5, 1]);
  s = game(['anchor', B]); go(s, 3); assert.equal(s.race.turn.r, 'r1', 'its own moves are nobody else\'s power');
});
racerTest('bingocaller', 'names a number before the race and moves 1 whenever anyone rolls it', () => {
  const s = game(['bingocaller', B]);
  assert.deepEqual([asked(s, 'bingocaller').ui, s.race.prompt.opts], ['num', [1, 2, 3, 4, 5, 6]]); say(s, 4);
  assert.equal(seen(s, 0).mem.bingo, 4); assert.deepEqual(saw(s, 'bingo').map((f) => f.n), [4]);
  go(s, 4); assert.equal(r(s, 0).pos, 5, 'its own 4: 1 more, then the 4');
  go(s, 4); assert.equal(r(s, 0).pos, 6);
  go(s, 2); go(s, 3); assert.equal(r(s, 0).pos, 8, 'other numbers do nothing');
});
const canBuild = (s) => s.race.prompt.opts.some((o) => o.o === 'engineer');
racerTest('engineer', 'builds up to two rocket stages instead of moving, then launches with +3 or +7 and trips every racer it passes', () => {
  let s = game(['engineer', B, B]); set(s, 0, 2, 20);
  assert.ok(canBuild(s));
  say(s, { o: 'engineer' });
  assert.equal(r(s, 0).pos, 0, 'building replaces the main move'); assert.equal(seen(s, 0).mem.builds, 1);
  assert.deepEqual(saw(s, 'build').map((f) => [f.r, f.n, f.d]), [['r0', 1, 3]]);
  assert.equal(saw(s, 'nomove').at(-1).why, 'build');
  go(s, 1); go(s, 1); say(s, { o: 'engineer' }); assert.equal(seen(s, 0).mem.builds, 2);
  go(s, 1); go(s, 1);
  assert.ok(!canBuild(s), 'two stages is the most it can bank');
  go(s, 2);
  assert.equal(r(s, 0).pos, 9, '2 + 3 + 4');
  assert.deepEqual(saw(s, 'trip').map((f) => [f.r, f.src]), [['r1', 'launch']], 'the racer it flew past trips, the one far ahead does not');
  assert.deepEqual(saw(s, 'launch').map((f) => [f.r, f.n, f.d]), [['r0', 2, 7]]);
  assert.equal(seen(s, 0).mem.builds, undefined, 'the rocket is spent');
  go(s, 1);
  assert.ok(canBuild(s), 'and it can build again');
  go(s, 2); assert.equal(r(s, 0).pos, 11, 'no bonus left');
  s = game(['engineer', B]); set(s, 0, 2); say(s, { o: 'engineer' }); go(s, 1); go(s, 3);
  assert.deepEqual([r(s, 0).pos, saw(s, 'trip').map((f) => f.r)], [6, ['r1']], 'it may launch after a single build: 3 + 3');
});
test('Jason: a move that is cancelled keeps the rocket for the next main move that happens', () => {
  const s = game(['engineer', 'inchworm']); say(s, { o: 'engineer' }); go(s, 2);
  go(s, 1);
  assert.deepEqual(pos(s), [0, 3], 'Inchworm cancelled the 1'); assert.equal(seen(s, 0).mem.builds, 1); assert.equal(saw(s, 'launch').length, 0);
  go(s, 2); go(s, 2);
  assert.equal(r(s, 0).pos, 5); assert.equal(seen(s, 0).mem.builds, undefined);
});
test("Jason: Crash-Test Dummy can shrug off a launch trip and Jonathan can patch one up", () => {
  const s = game(['engineer', 'crashtestdummy', 'paramedic', B]); set(s, 0, 2, 10, 3);
  say(s, { o: 'engineer' }); go(s, 1); go(s, 1); go(s, 1); go(s, 3);
  asked(s, 'crashtestdummy'); say(s, true);
  asked(s, 'paramedic'); say(s, true);
  assert.deepEqual(pos(s), [6, 7, 14, 4]);
  assert.deepEqual([r(s, 1).tripped, r(s, 3).tripped], [false, false]);
});
racerTest('gambler', 'can roll again after its main move: evens forward, odds backward', () => {
  const s = game(['gambler', B]); go(s, 3);
  asked(s, 'gambler'); rig(s, 4); say(s, true);
  assert.equal(r(s, 0).pos, 7);
  go(s, 1); go(s, 2); rig(s, 5); say(s, true);
  assert.equal(r(s, 0).pos, 4, '9 back 5');
  go(s, 1); go(s, 2); say(s, false);
  assert.equal(r(s, 0).pos, 6);
});
racerTest('clockworkclown', 'alternates +4 and -2 on its main moves, starting with +4 and never below 0', () => {
  const s = game(['clockworkclown', B]);
  go(s, 1); assert.equal(r(s, 0).pos, 5, '1 + 4');
  go(s, 1); go(s, 1); assert.equal(r(s, 0).pos, 5, '1 - 2 is no move');
  go(s, 1); go(s, 1); assert.equal(r(s, 0).pos, 10, '1 + 4 again');
  go(s, 1); go(s, 5); assert.equal(r(s, 0).pos, 13, '5 - 2');
});
racerTest('jackpot', 'once per game can roll 3 dice instead: all different moves the sum, otherwise back 3', () => {
  let s = game(['jackpot', B]); rig(s, 1, 2, 4); say(s, { o: 'jackpot' });
  assert.equal(r(s, 0).pos, 7); assert.deepEqual(saw(s, 'jackpot').map((f) => [f.dice, f.hit]), [[[1, 2, 4], true]]);
  assert.deepEqual(seen(s, 0).mem.used, ['jackpot']);
  go(s, 1);
  assert.ok(!s.race.prompt.opts.some((o) => o.o === 'jackpot'), 'once per game');
  s = game(['jackpot', B]); set(s, 10); rig(s, 2, 2, 5); say(s, { o: 'jackpot' });
  assert.equal(r(s, 0).pos, 7);
});
racerTest('chauffeur', 'once per game, after its main move, takes a racer up to 3 behind along for 5', () => {
  const s = game(['chauffeur', B, B]); set(s, 5, 7, 0); go(s, 4);
  assert.deepEqual(asked(s, 'chauffeur').opts, ['r1'], 'only the racer 2 behind is in reach');
  say(s, 'r1');
  assert.deepEqual(pos(s), [14, 12, 0]);
  go(s, 1); go(s, 1); go(s, 1);
  assert.equal(s.race.turn.r, 'r1', 'no second offer');
  const t = game(['chauffeur', B]); set(t, 5, 7); go(t, 4); say(t, null);
  assert.deepEqual(pos(t), [9, 7]);
});
racerTest('crashtestdummy', 'once per game can ignore a trip and move 4 instead', () => {
  let s = game(['crashtestdummy', 'banana']); set(s, 0, 2); go(s, 4);
  asked(s, 'crashtestdummy'); say(s, true);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [8, false]);
  go(s, 1); set(s, 0, 2); go(s, 4);
  assert.equal(r(s, 0).tripped, true, 'the second trip lands');
  s = game(['crashtestdummy', 'banana']); set(s, 0, 2); go(s, 4); say(s, false);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [4, true]);
});
racerTest('tolltroll', 'a racer that passes it chooses: go back 2, or let the troll move 2', () => {
  let s = game([B, 'tolltroll']); set(s, 0, 2); go(s, 4);
  assert.equal(asked(s, 'tolltroll').who, 0, 'the passing racer\'s player chooses'); say(s, true);
  assert.deepEqual(pos(s), [4, 4]);
  s = game([B, 'tolltroll']); set(s, 0, 2); go(s, 4); say(s, false);
  assert.deepEqual(pos(s), [2, 2]);
});
racerTest('taxcollector', "a lone leader starting its turn either lets the collector's player score 1 or moves back 2", () => {
  let s = game(['taxcollector', B]); set(s, 0, 5); go(s, 1);
  assert.equal(asked(s, 'taxcollector').who, 1, 'the leader\'s player chooses'); say(s, true);
  assert.deepEqual(points(s), [1, 0], 'a free point: nothing is taken from the leader'); assert.equal(r(s, 1).pos, 5);
  s = game(['taxcollector', B]); set(s, 0, 5); go(s, 1); say(s, false);
  assert.deepEqual(points(s), [0, 0]); assert.equal(r(s, 1).pos, 3);
  s = game(['taxcollector', B, B]); set(s, 0, 5, 5); go(s, 1);
  assert.equal(s.race.prompt.ui, 'main', 'a tied lead owes nothing');
  s = game(['taxcollector', B], { points: [0, 0] }); set(s, 0, 5); go(s, 1);
  asked(s, 'taxcollector');
  assert.deepEqual(s.race.prompt.opts, [true, false], 'the point is offered even when the leader has none');
});
racerTest('swapmeet', 'once per game, at the start of its turn, can swap two other racers', () => {
  const s = game([B, 'swapmeet', B, B]); set(s, 0, 0, 4, 9); go(s, 1);
  asked(s, 'swapmeet', 'first'); say(s, 'r2');
  assert.deepEqual(asked(s, 'swapmeet', 'second').opts.sort(), ['r0', 'r3']); say(s, 'r3');
  assert.deepEqual(pos(s), [1, 0, 9, 4]);
  go(s, 1); go(s, 1); go(s, 1); go(s, 1);
  assert.deepEqual([s.race.turn.r, s.race.prompt.ui], ['r1', 'main'], 'no second swap');
  const t = game([B, 'swapmeet', B, B]); set(t, 0, 0, 4, 9); go(t, 1); say(t, null);
  assert.deepEqual(pos(t), [1, 0, 4, 9]);
});

// ---------- Katrina ----------
racerTest('pharmacist', 'moves on her first main move, skips every second one, and each skip sends every other racer back 3', () => {
  const s = game(['pharmacist', B, B]); set(s, 0, 10, 2);
  go(s, 4); assert.equal(r(s, 0).pos, 4); assert.equal(seen(s, 0).mem.shifts, 1);
  go(s, 1); go(s, 1);
  assert.equal(s.race.turn.r, 'r1', 'her second main move was skipped without a prompt');
  assert.deepEqual(pos(s), [4, 8, 0], 'everyone else went back 3, stopping at the Start');
  assert.deepEqual(saw(s, 'shortstaff').map((f) => [f.r, f.n]), [['r0', 2]]);
  assert.ok(saw(s, 'nomove').some((f) => f.r === 'r0' && f.why === 'shortstaff'));
  go(s, 1); go(s, 1); go(s, 2);
  assert.deepEqual(pos(s), [6, 9, 1], 'her third main move is a normal one');
  go(s, 1); go(s, 1);
  assert.deepEqual(pos(s), [6, 7, 0], 'and the fourth is skipped again');
});
test('Katrina: a turn lost to a trip is not one of her main moves', () => {
  const s = game(['pharmacist', B]); go(s, 1);
  r(s, 0).tripped = true; go(s, 1);
  assert.deepEqual([s.race.turn.r, pos(s), seen(s, 0).mem.shifts], ['r1', [1, 1], 1], 'she stood up, nobody was sent back');
  go(s, 1);
  assert.deepEqual(pos(s), [1, 0], 'her next real main move is the skipped one');
});
test('Katrina: the pack shifts back together, so nobody owes Toll Troll, and Rubber Bandit snaps once per other racer', () => {
  let s = game(['pharmacist', B, 'tolltroll']); set(s, 0, 12, 10);
  go(s, 1); go(s, 1); go(s, 1);
  assert.deepEqual(pos(s), [1, 10, 8]);
  assert.equal(s.race.prompt.ui, 'main', 'the racer ahead of the troll never passed it on the way back');
  s = game(['pharmacist', 'rubberbandit', B]); set(s, 0, 10, 20);
  go(s, 1); go(s, 1); go(s, 1);
  assert.deepEqual(pos(s), [1, 10, 18], 'Rubber Bandit went back 3 too, then forward 2 for the one other racer that moved back');
});
test('Katrina: Ghost stays put, Derrick does not, and Anchor can drag her back with it', () => {
  let s = game(['pharmacist', 'ghost', 'traveler']); set(s, 0, 10, 10);
  go(s, 1); go(s, 3); go(s, 2);
  assert.deepEqual(pos(s), [1, 12, 9], 'a racer power is not a board effect');
  s = game(['pharmacist', 'anchor']); set(s, 5, 10);
  go(s, 1); go(s, 1);
  asked(s, 'anchor'); say(s, true);
  assert.deepEqual(pos(s), [3, 8]);
});

// ---------- Derrick ----------
racerTest('traveler', 'ignores roots and backward squares, keeps boosts and stars, and racer powers still reach him', () => {
  let s = game(['traveler', B], { board: 'wildWilds' });
  s.race.specials = [{ i: 2, kind: 'trip' }, { i: 5, kind: 'move', n: -2 }, { i: 9, kind: 'move', n: 2 }]; s.race.stars = [{ i: 11, by: null }];
  go(s, 2);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [2, false]);
  assert.deepEqual(saw(s, 'scenic').map((f) => [f.r, f.at, f.kind]), [['r0', 2, 'root']]);
  go(s, 1); go(s, 3); assert.equal(r(s, 0).pos, 5, 'the tree does not shove him back');
  go(s, 1); go(s, 4); assert.equal(r(s, 0).pos, 11, 'the sunbeam still pushes him on');
  assert.deepEqual(points(s), [1, 0], 'and he takes the star it carried him to');
  s = game(['traveler', 'banana']); set(s, 0, 2); go(s, 4);
  assert.equal(r(s, 0).tripped, true, 'Banana is a racer, not an obstacle');
});

// ---------- Sofia ----------
racerTest('taunter', 'moves forward 1 when another racer ends its turn alone in last place, and back 1 when she ends her own turn there', () => {
  let s = game(['taunter', B, B]); set(s, 5, 3, 8);
  go(s, 1);
  assert.equal(r(s, 0).pos, 6, 'r1 is alone in last, but it is not r1 whose turn just ended');
  go(s, 1);
  assert.equal(r(s, 0).pos, 7, 'r1 ends its own turn alone in last');
  assert.deepEqual(saw(s, 'taunt').map((f) => [f.r, f.x, f.d]), [['r0', 'r1', 1]]);
  go(s, 1);
  assert.equal(r(s, 0).pos, 7, 'r2 is not last');
  set(s, 1, 5, 9); go(s, 1);
  assert.equal(r(s, 0).pos, 1, 'she rolls 1 to square 2, is still alone in last, and steps back');
  assert.deepEqual(saw(s, 'taunt').at(-1).x, 'r0');
  s = game([B, 'taunter', B]); set(s, 1, 5, 2); go(s, 1);
  assert.equal(r(s, 1).pos, 5, 'a tie for last is nobody alone');
  s = game([B, 'taunter']); r(s, 1).tripped = true; go(s, 3);
  assert.deepEqual([s.race.turn.r, r(s, 1).pos, saw(s, 'taunt').length], ['r0', 0, 0], 'she cannot go back past the Start');
});
test('Sofia: after the Scammer swap last place and backward follow the new direction', () => {
  const s = game(['taunter', B, B]); s.race.goal = 0; set(s, 20, 25, 10);
  go(s, 1); go(s, 1);
  assert.equal(r(s, 0).pos, 18, 'r1 on 24 is last now, so she moves 1 more toward square 0');
  set(s, 29); r(s, 0).tripped = true; go(s, 1);
  assert.equal(r(s, 0).pos, 30, 'alone in last after her own turn, she steps back onto the new Start');
});

// ---------- Richard ----------
racerTest('prosecutor', 'can make a racer whose main move passed him roll again; a lower roll trips them after the move', () => {
  let s = game([B, 'prosecutor']); set(s, 0, 2); go(s, 5);
  assert.equal(asked(s, 'prosecutor', 'object').who, 1, "Richard's player decides");
  rig(s, 3); say(s, true);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [5, true], 'the move stands and the racer trips');
  assert.deepEqual(saw(s, 'objection').map((f) => [f.r, f.x, f.was, f.now, f.trip]), [['r1', 'r0', 5, 3, true]], 'the client gets both rolls');
  assert.deepEqual([saw(s, 'dice').at(-1).r, saw(s, 'dice').at(-1).dice, saw(s, 'dice').at(-1).why], ['r0', [3], 'objection']);
  assert.equal(saw(s, 'trip').at(-1).src, 'objection');
  s = game([B, 'prosecutor']); set(s, 0, 2); go(s, 5); rig(s, 5); say(s, true);
  assert.equal(r(s, 0).tripped, false, 'a tie is not lower'); assert.equal(saw(s, 'objection')[0].trip, false);
  s = game([B, 'prosecutor']); set(s, 0, 2); go(s, 5); say(s, false);
  assert.equal(r(s, 0).tripped, false); assert.equal(saw(s, 'objection').length, 0);
});
test('Richard: only a rolled main move that passes him can be objected to', () => {
  let s = game(['longlegs', 'prosecutor']); set(s, 0, 2); say(s, { o: 'longlegs' });
  assert.deepEqual([s.race.turn.r, s.race.prompt.ui], ['r1', 'main'], 'a fixed move has no die to reroll');
  s = game([B, 'prosecutor'], { board: 'wildWilds' }); s.race.specials = [{ i: 1, kind: 'move', n: 2 }]; s.race.stars = []; set(s, 0, 2); go(s, 1);
  assert.deepEqual([r(s, 0).pos, s.race.prompt.ui], [3, 'main'], 'a sunbeam carried it past him, not its main move');
  s = game(['hare', 'prosecutor']); set(s, 0, 2); go(s, 1);
  assert.deepEqual([r(s, 0).pos, s.race.prompt.ui], [3, 'main'], 'a 1 cannot be beaten downward, so nobody is asked');
  s = game(['ghost', 'prosecutor']); set(s, 0, 2); go(s, 5);
  assert.deepEqual([r(s, 0).pos, s.race.prompt.ui], [4, 'main'], 'Ghost is out of his reach');
  s = game([B, 'prosecutor', B]); set(s, 27, 28, 0); go(s, 5);
  assert.deepEqual([r(s, 0).place, s.race.prompt.ui], [1, 'main'], 'a racer that crossed the line is gone');
});
test('Richard: the objection die is not a main-move roll, so Bingo Caller and Professor ignore it', () => {
  const s = game([B, 'prosecutor', 'bingocaller', 'professor']); say(s, 3); set(s, 0, 2, 0, 0);
  go(s, 5); rig(s, 3); say(s, true);
  assert.equal(r(s, 2).pos, 0, 'the objection 3 is not a bingo');
  go(s, 5);
  assert.equal(r(s, 3).pos, 3, 'Professor pairs the two main-move 5s; the objection 3 between them does not count');
});
test('Richard: he judges the flipped face of Mirrorball and the die of a launch, not the distance moved', () => {
  let s = game(['mirrorball', 'prosecutor']); set(s, 0, 2); go(s, 1); say(s, true);
  assert.match(asked(s, 'prosecutor').text, /rolled a 6/); rig(s, 5); say(s, true);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [6, true]);
  s = game(['engineer', 'prosecutor']); set(s, 0, 4); say(s, { o: 'engineer' }); go(s, 1); go(s, 4);
  assert.equal(r(s, 1).tripped, true, 'the launch trips Richard as it passes');
  asked(s, 'prosecutor'); rig(s, 4); say(s, true);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [7, false], 'a 4 against the 4 on the die: overruled, whatever the rocket added');
});

test('every custom racer has its own behaviour test', () => {
  assert.deepEqual(CUSTOM.filter((id) => !tested.has(id)), []);
});

// ---------- the lobby switch ----------
function draftAll(s) { while (s.phase === 'draft') { const d = s.draft; act(s, s.players[d.order[d.at]].id, { type: 'draft', card: d.line[0] }); } }
test('custom racers are on by default and the host can switch them off in the lobby only', () => {
  const s = createRoom('CUST', 'P0', 'p0', 9); join(s, 'P1', 'p1');
  assert.equal(view(s, 'p1').opts.custom, true);
  assert.throws(() => act(s, 'p1', { type: 'opts', custom: false }), /host/);
  act(s, 'p0', { type: 'opts', custom: false });
  assert.equal(view(s, 'p1').opts.custom, false);
  act(s, 'p0', { type: 'start' });
  assert.throws(() => act(s, 'p0', { type: 'opts', custom: true }), /before the game starts/);
});
test('with custom racers off none is ever offered in the draft; with them on they are', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const off = createRoom('CUST', 'P0', 'p0', seed); for (let i = 1; i < 2 + (seed % 7); i++) join(off, 'P' + i, 'p' + i);
    act(off, 'p0', { type: 'opts', custom: false }); act(off, 'p0', { type: 'start' });
    const offered = [...off.draft.line, ...off.deck];
    assert.equal(offered.length, RACER_IDS.length - 28);
    assert.ok(offered.every((id) => RACERS[id].set !== 'custom'), `seed ${seed}`);
    draftAll(off);
    assert.ok(off.players.flatMap((p) => p.hand).every((id) => RACERS[id].set !== 'custom'));
  }
  const on = createRoom('CUST', 'P0', 'p0', 3); join(on, 'P1', 'p1'); act(on, 'p0', { type: 'start' });
  assert.equal([...on.draft.line, ...on.deck].filter((id) => RACERS[id].set === 'custom').length, 28);
});

test('The Closer cannot take a third place when Mastermind ends the race on the first finish', () => {
  const s = game(['mastermind', B, 'closer']);
  say(s, 'r1'); go(s, 1); set(s, null, 28, 26); go(s, 3);
  assert.equal(s.race.over, true);
  assert.deepEqual(s.race.placed, ['r1', 'r0']);
  assert.equal(r(s, 2).status, 'racing');
});
