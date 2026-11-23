// The six rule-bearing maps, and the square colours every map now has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, view, meta, perRace } from '../src/engine.js';
import { layout, mulberry32, BOARDS, BOARD_IDS, FIN } from '../src/boards.js';
import { game, reply, rig, invariants, playOut } from './helpers.js';

const B = 'rerunner';
const NEW = ['bouncyBoulevard', 'muddyMadness', 'crumblingCanyon', 'diceyDunes', 'griefingGauntlet', 'magneticMeadows'];
const r = (s, i) => s.race.racers['r' + i];
const pos = (s) => s.race.order.map((k) => s.race.racers[k].pos);
const set = (s, ...p) => p.forEach((v, i) => { if (v != null) s.race.racers['r' + i].pos = v; });
function go(s, ...dice) { rig(s, ...dice); assert.equal(s.race.prompt?.ui, 'main', 'expected a main-move prompt, got ' + JSON.stringify(s.race.prompt)); reply(s, { o: 'roll' }); invariants(s); }
const say = (s, v) => { reply(s, v); invariants(s); };
const saw = (s, t) => s.race.fx.filter((f) => f.t === t);
// A race on `board` with exactly these special squares and no stars.
function on(board, ids, specials = []) { const s = game(ids, { board }); s.race.specials = specials; s.race.stars = []; return s; }
const mapOf = (s) => view(s, 'p1').race.map;

test('there are ten maps: the six new ones can be picked for any race, and each has a one-sentence blurb', () => {
  assert.deepEqual(BOARD_IDS.slice(4), NEW);
  const m = meta();
  for (const id of BOARD_IDS) {
    const b = m.boards[id];
    assert.ok(b.name, id);
    assert.match(b.blurb, /^[^.!?]+\.$/, `${id}: one sentence`);
    assert.ok(b.blurb.length <= 100, `${id}: short blurb`);

  }
  const s = createRoom('MAPS', 'P0', 'p0', 4); join(s, 'P1', 'p1');
  act(s, 'p0', { type: 'opts', boards: NEW.slice(0, 4) });
  assert.deepEqual(view(s, 'p1').opts.boards, NEW.slice(0, 4));
});
test("Twisty Twirl: a square's colour is its dot, so there are four colours and Conductor matches dots", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { tint } = layout('twistyTwirl', mulberry32(seed));
    assert.equal(tint.length, FIN + 1);
    for (let i = 0; i <= FIN; i++) assert.equal(tint[i], i === 0 || i === 15 || i === FIN ? -1 : i % 4, `seed ${seed} square ${i}`);
  }
  const s = game(['conductor', B, B], { board: 'twistyTwirl' }); set(s, 0, 8, 9);
  assert.deepEqual([4, 8, 9].map((i) => view(s, 'p1').race.tint[i]), [0, 0, 1], 'squares 4 and 8 share the red dot');
  go(s, 4);
  assert.deepEqual(pos(s), [5, 9, 9], 'Conductor and the racer on the other red dot move on; the one on blue stays');
});
test('every other race colours squares 1 to 29 from five colours, neighbours never matching, and the preview shows the same layout', () => {
  for (const board of BOARD_IDS.filter((id) => id !== 'twistyTwirl')) for (let seed = 1; seed <= 100; seed++) {
    const { tint } = layout(board, mulberry32(seed));
    assert.equal(tint.length, FIN + 1);
    assert.deepEqual([tint[0], tint[FIN]], [-1, -1], 'Start and Finish carry no colour');
    for (let i = 1; i < FIN; i++) { assert.ok(tint[i] >= 0 && tint[i] <= 4, `${board} ${seed} square ${i}`); if (i > 1) assert.notEqual(tint[i], tint[i - 1]); }
  }
  const s = createRoom('TINT', 'P0', 'p0', 21); join(s, 'P1', 'p1');
  act(s, 'p0', { type: 'opts', boards: ['crumblingCanyon', 'diceyDunes', 'griefingGauntlet', 'muddyMadness'] }); act(s, 'p0', { type: 'start' });
  while (s.phase === 'draft') act(s, s.players[s.draft.order[s.draft.at]].id, { type: 'draft', card: s.draft.line[0] });
  const preview = view(s, 'p1').upcoming;
  s.players.forEach((p) => act(s, p.id, { type: 'pick', ids: p.hand.slice(0, perRace(s)) }));
  const race = view(s, 'p1').race;
  assert.deepEqual([race.tint, race.specials, race.stars.map((x) => x.i)], [preview.tint, preview.specials, preview.stars.map((x) => x.i)]);
  assert.equal(race.goal, 30);
});
test('each new map lays out the squares its rules call for, with its own number of stars', () => {
  const want = { bouncyBoulevard: { mystery: 1 }, muddyMadness: { mud: 2 }, crumblingCanyon: { crumble: 5 }, diceyDunes: { oasis: 4, dune: 4 }, griefingGauntlet: { gulch: 10 }, magneticMeadows: {} };
  const stars = { bouncyBoulevard: [0], muddyMadness: [2], crumblingCanyon: [2], diceyDunes: [2], griefingGauntlet: [1], magneticMeadows: [2, 3] };
  for (const board of NEW) {
    const counts = new Set(), layouts = new Set();
    for (let seed = 1; seed <= 200; seed++) {
      const { specials, stars: st } = layout(board, mulberry32(seed)), kinds = {};
      for (const sp of specials) { kinds[sp.kind] = (kinds[sp.kind] ?? 0) + 1; assert.ok(sp.i > 0 && sp.i < FIN, `${board}: ${sp.kind} between Start and Finish`); }
      assert.deepEqual(kinds, want[board], `${board} seed ${seed}`);
      assert.equal(new Set(specials.map((sp) => sp.i)).size, specials.length, 'one special per square');
      assert.ok(st.every((x) => !specials.some((sp) => sp.i === x.i)), 'stars sit on plain squares');
      counts.add(st.length); layouts.add(JSON.stringify(specials));
    }
    assert.deepEqual([...counts].sort(), stars[board], board);
    if (specials_move(board)) assert.ok(layouts.size > 50, `${board} is reshuffled each race`);
  }
  assert.deepEqual(layout('bouncyBoulevard', mulberry32(1)).specials, [{ i: 15, kind: 'mystery' }], 'the mystery trampoline is in the middle');
});
function specials_move(board) { return !['bouncyBoulevard', 'magneticMeadows'].includes(board); }

// ---------- Bouncy Boulevard ----------
test('Bouncy Boulevard: ending a turn on a square leaves a trampoline; ending a turn on one bounces 1 forward and leaves another', () => {
  const s = on('bouncyBoulevard', [B, B]);
  go(s, 3);
  assert.deepEqual(mapOf(s).tramps, [3]); assert.equal(r(s, 0).pos, 3, 'the first racer there does not bounce');
  go(s, 3);
  assert.equal(r(s, 1).pos, 4, 'the next one bounces 1 forward');
  assert.deepEqual(mapOf(s).tramps, [3, 4]);
  assert.deepEqual(saw(s, 'bounce').map((f) => [f.r, f.at, f.kind, f.to]), [['r1', 3, 'tramp', 4]]);
  go(s, 6);
  assert.equal(r(s, 0).pos, 9, 'moving over a trampoline does nothing');
  assert.deepEqual(mapOf(s).tramps, [3, 4, 9]);
  go(s, 5);
  assert.equal(r(s, 1).pos, 10, 'one bounce onto a bare square, which gets the new trampoline');
  assert.deepEqual(mapOf(s).tramps.sort((a, b) => a - b), [3, 4, 9, 10], 'one trampoline per square');
});
test('Bouncy Boulevard: the mystery trampoline sends you to the Start on 1-3 and to square 25 on 4-6, and never holds a normal trampoline', () => {
  let s = on('bouncyBoulevard', [B, B], [{ i: 15, kind: 'mystery' }]); set(s, 12);
  go(s, 3, 2);
  assert.equal(r(s, 0).pos, 0);
  assert.deepEqual(saw(s, 'bounce').map((f) => [f.kind, f.d, f.to]), [['mystery', 2, 0]]);
  assert.deepEqual(mapOf(s).tramps, [], 'none on the mystery square, none on the Start');
  s = on('bouncyBoulevard', [B, B], [{ i: 15, kind: 'mystery' }]); set(s, 12);
  go(s, 3, 4);
  assert.equal(r(s, 0).pos, 25);
  assert.deepEqual(mapOf(s).tramps, [25]);
  s = on('bouncyBoulevard', [B, B], [{ i: 15, kind: 'mystery' }]); set(s, 12);
  go(s, 5);
  assert.equal(r(s, 0).pos, 17, 'running over it is safe');
  for (let seed = 1; seed <= 40; seed++) {
    const g = game([B, 'centaur', 'hare'], { board: 'bouncyBoulevard', seed });
    assert.deepEqual(g.race.stars, [], 'no stars on this map');
    playOut(g, seed);
    assert.ok(!g.race.map.tramps.includes(15) && !g.race.map.tramps.includes(0));
  }
});

test('Bouncy Boulevard: trampolines chain, 1 more each, until a bare square (which gets one) or the mystery trampoline', () => {
  let s = on('bouncyBoulevard', [B, B]); s.race.map.tramps = [3, 4, 5];
  go(s, 3);
  assert.equal(r(s, 0).pos, 6);
  assert.deepEqual(saw(s, 'bounce').map((f) => [f.at, f.to, f.chain]), [[3, 4, 1], [4, 5, 2], [5, 6, 3]]);
  assert.deepEqual(mapOf(s).tramps, [3, 4, 5, 6], 'the chain ends on a bare square and leaves a trampoline there');
  s = on('bouncyBoulevard', [B, B], [{ i: 15, kind: 'mystery' }]); s.race.map.tramps = [13, 14]; set(s, 10);
  go(s, 3, 5);
  assert.equal(r(s, 0).pos, 25, 'a chain that reaches the mystery trampoline resolves it');
  assert.deepEqual(saw(s, 'bounce').map((f) => f.kind), ['tramp', 'tramp', 'mystery']);
  s = on('bouncyBoulevard', [B, B], [{ i: 15, kind: 'mystery' }]); s.race.map.tramps = [25]; set(s, 12);
  go(s, 3, 6);
  assert.equal(r(s, 0).pos, 26, 'landing on a trampoline at square 25 bounces on from there');
  s = on('bouncyBoulevard', [B, B]); s.race.map.tramps = [28, 29]; set(s, 26);
  go(s, 2);
  assert.deepEqual([r(s, 0).status, r(s, 0).place], ['finished', 1], 'a chain can carry a racer over the line');
});
test('Bouncy Boulevard: a bounce that Big Baby pushes back ends the chain instead of bouncing forever', () => {
  const s = on('bouncyBoulevard', [B, 'bigbaby']); s.race.map.tramps = [5]; set(s, 2, 6);
  go(s, 3);
  assert.deepEqual(pos(s), [5, 6]);
  assert.equal(saw(s, 'bounce').length, 1);
  assert.deepEqual([s.race.turn.r, s.race.prompt.ui, s.race.over], ['r1', 'main', false]);
});
test('Bouncy Boulevard: after the Start and Finish swap, a chain runs toward square 0', () => {
  const s = on('bouncyBoulevard', [B, B]); s.race.goal = 0; s.race.map.tramps = [20, 19]; set(s, 22, 29);
  go(s, 2);
  assert.equal(r(s, 0).pos, 18, 'after the swap a chain runs toward square 0');
});

// ---------- Muddy Madness ----------
test('Muddy Madness: a mud hole stops any move through it, forward or backward, and leaving it is a normal move', () => {
  let s = on('muddyMadness', [B, B], [{ i: 3, kind: 'mud' }]);
  go(s, 5);
  assert.equal(r(s, 0).pos, 3); assert.deepEqual(saw(s, 'mud').map((f) => [f.r, f.at]), [['r0', 3]]);
  go(s, 1); go(s, 2);
  assert.equal(r(s, 0).pos, 5, 'it rolls and leaves normally');
  s = on('muddyMadness', ['centaur', B], [{ i: 6, kind: 'mud' }]); set(s, 6, 7);
  go(s, 3);
  assert.deepEqual(pos(s), [9, 6], 'Centaur leaves the mud freely; the racer it kicks back 2 sticks after 1 step');
});
test('Muddy Madness: warps skip the mud', () => {
  const s = on('muddyMadness', [B, 'hypnotist'], [{ i: 5, kind: 'mud' }]); set(s, 2, 9);
  go(s, 1); say(s, 'r0');
  assert.equal(r(s, 0).pos, 9);
});

// ---------- Crumbling Canyon ----------
test('Crumbling Canyon: a ledge crumbles once a racer has crossed or left it, and stopping in the hole trips you back to the Start', () => {
  let s = on('crumblingCanyon', [B, B], [{ i: 3, kind: 'crumble' }]);
  go(s, 5);
  assert.deepEqual(mapOf(s).crumbled, [3], 'crossing it is enough'); assert.deepEqual(saw(s, 'crumble').map((f) => f.at), [3]);
  go(s, 3);
  assert.deepEqual([r(s, 1).pos, r(s, 1).tripped], [0, true]);
  assert.deepEqual(saw(s, 'fall').map((f) => [f.r, f.at]), [['r1', 3]]);
  s = on('crumblingCanyon', [B, B], [{ i: 3, kind: 'crumble' }]);
  go(s, 3);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped, mapOf(s).crumbled], [3, false, []], 'the first racer may stand on it');
  go(s, 1); go(s, 2);
  assert.deepEqual(mapOf(s).crumbled, [3], 'it goes when that racer leaves');

});
test('Crumbling Canyon: no ledge is ever within three squares of the Start, from either end of the track', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const at = layout('crumblingCanyon', mulberry32(seed)).specials.filter((sp) => sp.kind === 'crumble').map((sp) => sp.i);
    assert.equal(at.length, 5);
    assert.ok(at.every((i) => i > 3 && i < FIN - 3), `seed ${seed}: ${at}`);
  }
});
test('Crumbling Canyon: crossing a hole is safe, and a racer warped into one falls too', () => {
  let s = on('crumblingCanyon', [B, B], [{ i: 3, kind: 'crumble' }]); s.race.map.crumbled = [3];
  go(s, 5);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [5, false]);
  s = on('crumblingCanyon', [B, 'hypnotist'], [{ i: 3, kind: 'crumble' }]); s.race.map.crumbled = [3]; set(s, 8, 3);
  go(s, 1); say(s, 'r0');
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [0, true]);
});

// ---------- Dicey Dunes ----------
test('Dicey Dunes: starting a turn on an oasis rolls two dice and keeps the higher; on a dune, the lower', () => {
  let s = on('diceyDunes', [B, B], [{ i: 4, kind: 'oasis' }, { i: 8, kind: 'dune' }]); set(s, null, 4);
  go(s, 1); go(s, 2, 5);
  assert.equal(r(s, 1).pos, 9);
  const d = saw(s, 'dice').at(-1);
  assert.deepEqual([d.dice, d.pool, d.keep], [[5], [2, 5], 'high'], 'the client is shown both dice and which was kept');
  assert.deepEqual(saw(s, 'terrain').map((f) => [f.r, f.at, f.kind]), [['r1', 4, 'oasis']]);
  s = on('diceyDunes', [B, B], [{ i: 4, kind: 'oasis' }, { i: 8, kind: 'dune' }]); set(s, null, 8);
  go(s, 1); go(s, 2, 5);
  assert.equal(r(s, 1).pos, 10);
  s = on('diceyDunes', [B, B], [{ i: 4, kind: 'oasis' }]); set(s, null, 6);
  go(s, 1); go(s, 2, 5);
  assert.equal(r(s, 1).pos, 8, 'a plain square rolls one die');
  assert.equal(s.rig.length, 1);
});
test('Dicey Dunes: a bigger pool doubles too, a reroll rolls the doubled pool again, and moves that are not a main roll are untouched', () => {
  let s = on('diceyDunes', [B, 'mrdiceguy'], [{ i: 4, kind: 'oasis' }]); set(s, null, 4);
  go(s, 1); go(s, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6);
  assert.deepEqual(saw(s, 'dice').at(-1).dice.sort(), [4, 4, 5, 5, 6, 6], 'twelve dice, the best six kept');
  s = on('diceyDunes', [B, 'magician'], [{ i: 4, kind: 'dune' }]); set(s, null, 4);
  go(s, 1); go(s, 6, 5); rig(s, 3, 4); say(s, 'magician:r1'); say(s, 'keep');
  assert.equal(r(s, 1).pos, 7, 'rerolled 3 and 4 on a dune: the 3');
  s = on('diceyDunes', [B, 'jackpot'], [{ i: 4, kind: 'oasis' }]); set(s, null, 4);
  go(s, 1); rig(s, 1, 2, 3, 4); say(s, { o: 'jackpot' });
  assert.equal(r(s, 1).pos, 14); assert.equal(saw(s, 'dice').at(-1).dice.length, 4);
  s = on('diceyDunes', [B, 'longlegs'], [{ i: 4, kind: 'oasis' }]); set(s, null, 4);
  go(s, 1); say(s, { o: 'longlegs' });
  assert.equal(r(s, 1).pos, 9);
});

// ---------- Griefing Gauntlet ----------
test('Griefing Gauntlet: from a gulch you roll, then either move normally or shove any racer back by the roll and stay put', () => {
  let s = on('griefingGauntlet', [B, B, B], [{ i: 4, kind: 'gulch' }]); set(s, 9, 4, 20);
  go(s, 1); go(s, 3);
  const pr = s.race.prompt;
  assert.deepEqual([pr.p, pr.k, pr.ui, pr.who, [...pr.opts].sort()], ['@', 'gulch', 'racer', 1, ['r0', 'r1', 'r2']]);
  say(s, 'r2');
  assert.deepEqual(pos(s), [10, 4, 17]);
  assert.deepEqual(saw(s, 'gulch').map((f) => [f.r, f.x, f.n]), [['r1', 'r2', 3]]);
  assert.equal(s.race.turn.r, 'r2', 'the roll is spent');
  s = on('griefingGauntlet', [B, B, B], [{ i: 4, kind: 'gulch' }]); set(s, 9, 4, 20);
  go(s, 1); go(s, 3); say(s, 'r1');
  assert.deepEqual(pos(s), [10, 7, 20], 'picking yourself is a normal move');
  s = on('griefingGauntlet', [B, B], [{ i: 4, kind: 'gulch' }]); set(s, 9, 6);
  go(s, 1); go(s, 3);
  assert.equal(s.race.turn.r, 'r0', 'no gulch, no choice'); assert.equal(r(s, 1).pos, 9);
});
test("Griefing Gauntlet: the shoved racer's own powers stay silent for that move, everyone else's still work", () => {
  let s = on('griefingGauntlet', [B, B, 'centaur'], [{ i: 4, kind: 'gulch' }]); set(s, 8, 4, 10);
  go(s, 1); go(s, 3); say(s, 'r2');
  assert.deepEqual(pos(s), [9, 4, 7], 'Centaur went back past r0 and did not kick it');
  s = on('griefingGauntlet', ['banana', B, B], [{ i: 4, kind: 'gulch' }]); set(s, 8, 4, 10);
  go(s, 1); go(s, 3); say(s, 'r2');
  assert.deepEqual([r(s, 2).pos, saw(s, 'trip').map((f) => f.r)], [7, ['r2']], 'Banana still trips the racer shoved past it');
});

// ---------- Magnetic Meadows ----------
test('Magnetic Meadows: after every round each racer slides 1 toward its nearest racer, in turn order', () => {
  const s = on('magneticMeadows', [B, B, B]); set(s, 0, 10, 20);
  go(s, 2); go(s, 1);
  assert.deepEqual(pos(s), [2, 11, 20], 'nothing until the round is complete');
  go(s, 1);
  assert.deepEqual(pos(s), [3, 10, 20], 'r0 to r1, r1 back to r0 (8 away, r2 is 10 away), r2 to r1');
  assert.deepEqual(saw(s, 'magnet').map((f) => [f.r, f.x, f.dir]), [['r0', 'r1', 1], ['r1', 'r0', -1], ['r2', 'r1', -1]]);
  assert.equal(view(s, 'p0').race.round, 1);
});
test('Magnetic Meadows: a racer exactly between two others, or already sharing a square, stays put', () => {
  let s = on('magneticMeadows', [B, B, B]); set(s, 3, 9, 14);
  go(s, 1); go(s, 1); go(s, 1);
  assert.deepEqual(pos(s), [5, 10, 14], 'r0 4 to 5; r1 is then 5 from each side and stays; r2 15 to 14');
  s = on('magneticMeadows', [B, B]); set(s, 4, 1);
  go(s, 1); go(s, 4);
  assert.deepEqual(pos(s), [5, 5]);
});
test('Magnetic Meadows: a tripped racer that skips its turn still counts toward the round', () => {
  const s = on('magneticMeadows', [B, B]); set(s, 0, 10); r(s, 1).tripped = true;
  go(s, 2);
  assert.deepEqual(pos(s), [3, 9]);
});

// ---------- Ghost and the maps ----------
test('Ghost ignores mud, holes, trampolines, dunes, gulches and the magnet', () => {
  let s = on('muddyMadness', ['ghost', B], [{ i: 3, kind: 'mud' }]); go(s, 5);
  assert.equal(r(s, 0).pos, 5);
  s = on('crumblingCanyon', ['ghost', B], [{ i: 3, kind: 'crumble' }, { i: 5, kind: 'crumble' }]); s.race.map.crumbled = [5]; go(s, 5);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped, s.race.map.crumbled], [5, false, [5]], 'it stands in the hole and crumbles nothing');
  s = on('bouncyBoulevard', ['ghost', B], []); s.race.map.tramps = [5]; go(s, 5);
  assert.deepEqual([r(s, 0).pos, s.race.map.tramps], [5, [5]]);
  s = on('diceyDunes', [B, 'ghost'], [{ i: 4, kind: 'dune' }]); set(s, null, 4); go(s, 1); go(s, 5, 1);
  assert.equal(r(s, 1).pos, 9, 'one die, the 5');
  s = on('griefingGauntlet', [B, 'ghost'], [{ i: 4, kind: 'gulch' }]); set(s, null, 4); go(s, 1); go(s, 2);
  assert.equal(r(s, 1).pos, 6, 'no gulch choice');
  s = on('griefingGauntlet', ['ghost', B], [{ i: 4, kind: 'gulch' }]); set(s, 9, 4); go(s, 1); go(s, 3);
  assert.deepEqual(s.race.prompt.opts, ['r1'], 'and nobody can shove it');
  s = on('magneticMeadows', ['ghost', B]); set(s, 0, 10); go(s, 2); go(s, 1);
  assert.deepEqual(pos(s), [2, 10], 'r1 slid toward Ghost; Ghost did not slide');
});

// ---------- Derrick and the maps ----------
test('Derrick ignores mud, holes, dunes, gulch shoves, a bad mystery bounce and backward magnet pulls', () => {
  let s = on('muddyMadness', ['traveler', B], [{ i: 3, kind: 'mud' }]); go(s, 6);
  assert.equal(r(s, 0).pos, 6); assert.deepEqual(saw(s, 'scenic').map((f) => [f.r, f.at, f.kind]), [['r0', 3, 'mud']]);
  s = on('crumblingCanyon', ['traveler', B], [{ i: 3, kind: 'crumble' }]); s.race.map.crumbled = [3]; go(s, 3);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [3, false], 'he stands in the hole');
  s = on('diceyDunes', [B, 'traveler'], [{ i: 4, kind: 'dune' }]); set(s, null, 4); go(s, 1); go(s, 6, 1);
  assert.deepEqual([r(s, 1).pos, s.rig.length], [10, 1], 'one die on a dune');
  s = on('griefingGauntlet', ['traveler', B], [{ i: 4, kind: 'gulch' }]); set(s, 9, 4); go(s, 1); go(s, 3);
  assert.deepEqual(s.race.prompt.opts, ['r1'], 'nobody can shove him');
  s = on('bouncyBoulevard', ['traveler', B], [{ i: 15, kind: 'mystery' }]); set(s, 12); go(s, 3, 2);
  assert.equal(r(s, 0).pos, 15, 'a 1-3 on the mystery trampoline leaves him where he is');
  assert.deepEqual([saw(s, 'scenic').map((f) => f.kind), saw(s, 'bounce').length, mapOf(s).tramps], [['mystery'], 0, []]);
  s = on('magneticMeadows', ['traveler', B]); set(s, 10, 0); go(s, 1); go(s, 1);
  assert.deepEqual(pos(s), [11, 2], 'the racer behind slides toward him; he is not dragged back');
});
test('Derrick still crumbles ledges, shoves from a gulch, and takes oases, trampolines, good mystery bounces and forward pulls', () => {
  let s = on('crumblingCanyon', ['traveler', B], [{ i: 3, kind: 'crumble' }]); go(s, 5);
  assert.deepEqual(mapOf(s).crumbled, [3]);
  s = on('griefingGauntlet', [B, 'traveler'], [{ i: 4, kind: 'gulch' }]); set(s, 9, 4); go(s, 1); go(s, 3);
  assert.deepEqual([...s.race.prompt.opts].sort(), ['r0', 'r1']); say(s, 'r0');
  assert.deepEqual(pos(s), [7, 4]);
  s = on('diceyDunes', [B, 'traveler'], [{ i: 8, kind: 'oasis' }]); set(s, null, 8); go(s, 1); go(s, 2, 5);
  assert.equal(r(s, 1).pos, 13);
  s = on('bouncyBoulevard', ['traveler', B]); s.race.map.tramps = [5]; go(s, 5);
  assert.equal(r(s, 0).pos, 6);
  s = on('bouncyBoulevard', ['traveler', B], [{ i: 15, kind: 'mystery' }]); set(s, 12); go(s, 3, 5);
  assert.equal(r(s, 0).pos, 25);
  s = on('magneticMeadows', ['traveler', B]); set(s, 0, 10); go(s, 1); go(s, 1);
  assert.deepEqual(pos(s), [2, 10]);
});
test('Derrick and the twist cards: no red-dot trip, and All Tangled Up only ever moves him forward', () => {
  let s = game(['traveler', B], { board: 'twistyTwirl' }); s.race.stars = []; s.race.twist = 'redStop'; go(s, 4);
  assert.deepEqual([r(s, 0).pos, r(s, 0).tripped], [4, false]);
  go(s, 4); assert.equal(r(s, 1).tripped, true, 'everyone else still trips on red');
  s = game(['traveler', B], { board: 'twistyTwirl' }); s.race.stars = []; s.rigTwist = 'tangled'; set(s, 13, 2); go(s, 3);
  assert.deepEqual(pos(s), [16, 2], 'as the leader he keeps his place');
  s = game([B, 'traveler'], { board: 'twistyTwirl' }); s.race.stars = []; s.rigTwist = 'tangled'; set(s, 13, 2); go(s, 3);
  assert.deepEqual(pos(s), [2, 16], 'as the last racer he takes the lead');
});
test('Derrick is an ordinary power: <NULL> behind him switches it off, where Ghost stays untouchable', () => {
  let s = on('muddyMadness', ['traveler', 'null'], [{ i: 6, kind: 'mud' }]); set(s, 4, 1); go(s, 6);
  assert.equal(r(s, 0).pos, 6, 'ahead of <NULL>, Derrick sticks in the mud like anyone');
  s = on('muddyMadness', ['ghost', 'null'], [{ i: 6, kind: 'mud' }]); set(s, 4, 1); go(s, 6);
  assert.equal(r(s, 0).pos, 10, 'Ghost keeps going (<NULL> cannot touch it)');
});

test('after the Scammer swap the mystery trampoline still sends you 25 squares in, and bounces go toward the new finish', () => {
  let s = on('bouncyBoulevard', [B, B], [{ i: 15, kind: 'mystery' }]); s.race.goal = 0; set(s, 18, 29);
  go(s, 3, 6);
  assert.equal(r(s, 0).pos, 5);
  s = on('bouncyBoulevard', [B, B], [{ i: 15, kind: 'mystery' }]); s.race.goal = 0; set(s, 18, 29);
  go(s, 3, 1);
  assert.equal(r(s, 0).pos, 30, 'the Start is square 30 now');
  s = on('bouncyBoulevard', [B, B]); s.race.goal = 0; s.race.map.tramps = [20]; set(s, 22, 29);
  go(s, 2);
  assert.equal(r(s, 0).pos, 19);
});

// ---------- passing on map squares ----------
test('a map-square boost passes the racers sharing the square it leaves: Centaur bouncing off a trampoline', () => {
  const s = on('bouncyBoulevard', ['centaur', B]); s.race.map.tramps = [3]; set(s, 0, 3);
  go(s, 3);
  assert.equal(r(s, 0).pos, 4, 'Centaur lands on the trampoline and bounces 1 forward');
  assert.equal(r(s, 1).pos, 1, 'the racer on the trampoline was passed and is whacked back 2');
});
test('a map-square boost passes the racers sharing the square it leaves: Centaur on a sun square', () => {
  const s = on('wildWilds', ['centaur', B], [{ i: 3, kind: 'move', n: 2 }]); set(s, 0, 3);
  go(s, 3);
  assert.equal(r(s, 0).pos, 5, 'the sun carries Centaur 2 further');
  assert.equal(r(s, 1).pos, 1, 'the racer on the sun square was passed');
});
test('a map-square boost passes the racers sharing the square it leaves: Banana trips a racer bouncing off its trampoline', () => {
  const s = on('bouncyBoulevard', [B, 'banana']); s.race.map.tramps = [3]; set(s, 0, 3);
  go(s, 3);
  assert.equal(r(s, 0).pos, 4);
  assert.ok(r(s, 0).tripped, 'bouncing past Banana trips the bouncer');
});
test('landing on a racer with no boost is not passing them', () => {
  const s = on('wildWilds', ['centaur', B]); set(s, 0, 3);
  go(s, 3);
  assert.deepEqual([r(s, 0).pos, r(s, 1).pos], [3, 3]);
});
