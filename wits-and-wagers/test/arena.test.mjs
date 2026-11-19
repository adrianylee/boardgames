import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, POWERUPS, RULES, SPEED, arenaFrame, arenaLayout, arenaStage, arenaView, createArena, parseInput, pointerAction, queueInput, readFrame,
  settleArena, tick } from '../src/game/arena.mjs';

const STEP = 50;
const board = [{ id: 'all-too-high' }, { id: 'guess-0' }, { id: 'guess-1' }];
const sequence = (...values) => { let i = 0; return () => values[i++ % values.length]; };

function arena({ players = 3, banks = [], ground = [], random = () => .5, liveAt } = {}) {
  const bettors = Array.from({ length: players }, (_, i) => ({ id: 'p' + i, bank: banks[i] ?? 0, bay: i }));
  const made = createArena({ round: 1, bettors, ground, liveAt }, arenaLayout(board, players), random);
  made.powerups = [];
  return made;
}

function run(made, ms, inputs = {}, from = 0, random) {
  let now = from;
  for (let elapsed = 0; elapsed < ms; elapsed += STEP) {
    now += STEP;
    tick(made, elapsed ? {} : inputs, STEP, now, random);
  }
  return now;
}

const place = (worker, x, y) => Object.assign(worker, { x, y });
const punchBy = (...workers) => Object.fromEntries(workers.map((worker) => [worker.id, { punch: true }]));
const outcomes = (made) => made.events.filter((event) => event.type === 'punch').map((event) => event.outcome);

test('a straight unboosted walk from the start row through the three bands reaches the mats in exactly 10 seconds', () => {
  const made = arena();
  const walkers = Object.values(made.workers);
  const up = Object.fromEntries(walkers.map((worker) => [worker.id, { dir: { x: 0, y: -1 } }]));
  assert.ok(walkers.every((worker) => worker.y === ARENA.spawnY && worker.y >= ARENA.startTop));
  run(made, 9_950, up);
  assert.deepEqual(walkers.map((worker) => worker.mat), Array(3).fill(null));
  tick(made, {}, STEP, 10_000);
  assert.ok(walkers.every((worker) => worker.mat !== null), 'every bay walks straight onto a mat');
});

/** Units per second a worker covers walking sideways for one second at height y, with or without a sprint. */
function sideways(y, boosted = false) {
  const made = arena();
  const runner = place(made.workers['p0:1'], 100, y);
  runner.boostUntil = boosted ? 1e9 : 0;
  tick(made, { [runner.id]: { dir: { x: 1, y: 0 } } }, 0, 1_000);
  run(made, 1_000, {}, 1_000);
  return runner.x - 100;
}

test('the field between the start line and the mats walks at 150%, 100% then 90%, and a sprint adds 200% of base on top', () => {
  const base = sideways(740);
  const band = (ARENA.startTop - ARENA.matBottom) / 3;
  const middle = (i) => ARENA.startTop - (i + .5) * band;
  const ratio = (y, boosted) => Math.round(sideways(y, boosted) / base * 1_000) / 1_000;
  assert.ok(Math.abs(base - SPEED) < 1e-9, 'the start row walks at base speed');
  assert.deepEqual([0, 1, 2].map((i) => ratio(middle(i))), [1.5, 1, .9]);
  assert.deepEqual([0, 1, 2].map((i) => ratio(middle(i), true)), [3.5, 3, 2.9]);
  assert.deepEqual([ratio(140), ratio(140, true), ratio(30), ratio(740, true)], [1, 3, 1, 3], 'mats, the top strip and the start row are base');
});

test('a walk that crosses a band edge takes the same time at any tick rate', () => {
  const walk = (step) => {
    const made = arena();
    const runner = made.workers['p0:1'];
    tick(made, { [runner.id]: { dir: { x: 0, y: -1 } } }, 0, 1_000);
    for (let now = 1_000; now < 7_000;) tick(made, {}, step, now += step);
    return runner.y;
  };
  assert.ok(Math.abs(walk(50) - walk(8)) < 1e-6);
  assert.ok(Math.abs(walk(50) - walk(1_000)) < 1e-6);
});

test('each player sends exactly one worker, standing in the middle of its own bay on the bottom row', () => {
  const first = arena();
  const again = arena({ random: () => .9 });
  assert.deepEqual(Object.values(first.workers).map((w) => [w.id, w.x, w.y]), Object.values(again.workers).map((w) => [w.id, w.x, w.y]));
  assert.deepEqual(Object.values(first.workers).map((w) => [w.id, w.owner, w.slot]), [['p0:1', 'p0', 1], ['p1:1', 'p1', 1], ['p2:1', 'p2', 1]]);
  const bay = (ARENA.width - 2 * ARENA.workerRadius) / 3;
  assert.deepEqual(Object.values(first.workers).map((w) => w.x), [0, 1, 2].map((i) => ARENA.workerRadius + (i + .5) * bay));
});

test('each round spawns exactly 5 power-ups per player of every kind, only between the mats and the start row, apart', () => {
  const kinds = new Map();
  for (const players of [1, 3, 8]) {
    for (let i = 0; i < 100; i += 1) {
      const made = createArena({ round: 1, bettors: Array.from({ length: players }, (_, n) => ({ id: 'p' + n, bank: 0, bay: n })) },
        arenaLayout(board, players), Math.random);
      assert.equal(made.powerups.length, 5 * players);
      for (const item of made.powerups) {
        assert.ok(item.y >= ARENA.matBottom + RULES.powerupRadius && item.y <= ARENA.startTop - RULES.powerupRadius, 'between the mats and the start row');
        assert.ok(item.x >= ARENA.workerRadius && item.x <= ARENA.width - ARENA.workerRadius);
        assert.ok(made.powerups.every((other) => other === item || Math.hypot(other.x - item.x, other.y - item.y) >= 2 * RULES.powerupRadius), 'no overlaps');
        kinds.set(item.kind, (kinds.get(item.kind) ?? 0) + 1);
      }
      if (players === 8) {
        const ys = made.powerups.map((item) => item.y);
        if (i === 0) assert.ok(Math.min(...ys) < 400 && Math.max(...ys) > ARENA.startTop - 100, 'spread over the whole field');
      }
    }
  }
  assert.equal(createArena({ round: 1, bettors: [{ id: 'p0', bank: 0, bay: 0 }, { id: 'p1', bank: 0, bay: 1 }] }, arenaLayout(board, 2), () => .5)
    .powerups.length, 10, 'the count holds even when no clear spot turns up');
  assert.deepEqual([...kinds.keys()].sort(), ['boost', 'freeze', 'stun']);
  const total = [...kinds.values()].reduce((sum, n) => sum + n, 0);
  for (const [kind, n] of kinds) assert.ok(Math.abs(n / total - POWERUPS[kind].weight / 4) < .03, kind + ' spawns by its weight');
});

test('crossing a boost gives a 3 second sprint that adds 200% of base speed to the band', () => {
  const made = arena();
  const runner = made.workers['p0:1'];
  place(runner, 400, 600);
  made.powerups = [{ id: 99, x: 400, y: 600, kind: 'boost' }];
  tick(made, { [runner.id]: { dir: { x: 1, y: 0 } } }, 0, 1_000);
  assert.deepEqual(made.powerups, []);
  assert.equal(runner.boostUntil, 1_000 + 3_000);
  run(made, 1_000, {}, 1_000);
  assert.ok(Math.abs(runner.x - (400 + SPEED * 3.5)) < 1e-6, '150% band plus 200%');
  run(made, 2_000, {}, 2_000);
  const sprinted = runner.x;
  run(made, 1_000, {}, 4_000);
  assert.ok(Math.abs(runner.x - sprinted - SPEED * 1.5) < 1e-6, 'band speed once the sprint ends');
});

test('a punch has a one second cooldown and a short reach', () => {
  const made = arena();
  const [attacker, rival] = Object.values(made.workers);
  place(attacker, 500, 500);
  place(rival, 500 + RULES.punchRadius + 1, 500);
  tick(made, punchBy(attacker), 0, 1_000);
  assert.deepEqual(outcomes(made), ['whiff']);
  place(rival, 500 + RULES.punchRadius, 500);
  tick(made, punchBy(attacker), 0, 1_999);
  assert.deepEqual(outcomes(made), [], 'still cooling down');
  tick(made, punchBy(attacker), 0, 2_000);
  assert.deepEqual(outcomes(made), ['hit']);
});


test('one hit briefly stuns; a second hit inside a second fully stuns, drops one chip and grants 0.5 s immunity', () => {
  const made = arena({ banks: [0, 0, 5_000] });
  const [a1, b1, victim] = Object.values(made.workers);
  tick(made, { [victim.id]: { load: 1_300 } }, 0, 0);
  assert.equal(victim.chips, 1_300);
  place(victim, 800, 500);
  place(a1, 770, 500);
  place(b1, 830, 500);

  tick(made, { ...punchBy(a1), [victim.id]: { dir: { x: 0, y: 1 } } }, 0, 1_000);
  assert.deepEqual(outcomes(made), ['hit']);
  assert.equal(victim.stunUntil, 1_000 + RULES.hitStunMs);
  tick(made, {}, 200, 1_200);
  assert.equal(victim.y, 500, 'a stunned worker cannot move');
  assert.equal(victim.chips, 1_300, 'a single hit drops nothing');

  tick(made, punchBy(b1), 0, 1_900, sequence(.5, .25, .5));
  assert.deepEqual(outcomes(made), ['stun']);
  assert.equal(victim.stunUntil, 1_900 + RULES.fullStunMs);
  assert.equal(victim.immuneUntil, 1_900 + 500);
  const [pile] = made.ground;
  assert.equal(made.ground.length, 1);
  assert.ok([100, 500].includes(pile.chips), 'exactly one chip from the stack');
  assert.equal(victim.chips + pile.chips, 1_300);

  tick(made, punchBy(a1), 0, 2_399);
  assert.deepEqual(outcomes(made), ['immune']);
  assert.equal(made.ground.length, 1);
  tick(made, punchBy(b1), 0, 2_900);
  assert.deepEqual(outcomes(made), ['hit'], 'immunity has ended and the combo starts over');
});

test('two hits a full second apart never combine into a stun', () => {
  const made = arena({ banks: [0, 0, 500] });
  const [a1, b1, victim] = Object.values(made.workers);
  tick(made, { [victim.id]: { load: 500 } }, 0, 0);
  place(victim, 800, 500);
  place(a1, 770, 500);
  place(b1, 830, 500);
  tick(made, punchBy(a1), 0, 1_000);
  tick(made, punchBy(b1), 0, 2_000);
  assert.deepEqual(outcomes(made), ['hit']);
  assert.equal(victim.chips, 500);
  assert.deepEqual(made.ground, []);
});

test('the dropped chip is drawn at random from the chips in the stack', () => {
  const dropped = (roll) => {
    const made = arena({ banks: [0, 0, 5_600] });
    const [a1, b1, victim] = Object.values(made.workers);
    tick(made, { [victim.id]: { load: 5_600 } }, 0, 0);
    place(victim, 800, 500);
    place(a1, 770, 500);
    place(b1, 830, 500);
    tick(made, punchBy(a1, b1), 0, 1_000, sequence(roll, .25, .5));
    return made.ground[0].chips;
  };
  assert.equal(dropped(0), 5_000);
  assert.equal(dropped(.4), 500);
  assert.equal(dropped(.99), 100);
});

test('a worker on a mat cannot be stunned, but every punch knocks it back and can push it off', () => {
  const made = arena({ banks: [0, 0, 500] });
  const [a1, a2, defender] = Object.values(made.workers);
  tick(made, { [defender.id]: { load: 500 } }, 0, 0);
  place(defender, 800, ARENA.matBottom - 40);
  place(a1, 800, ARENA.matBottom - 80);
  place(a2, 800, ARENA.matBottom - 20);
  tick(made, {}, 0, 500);
  assert.equal(defender.mat, 'guess-0');

  tick(made, punchBy(a1), 0, 1_000);
  assert.deepEqual(outcomes(made), ['shove']);
  assert.equal(defender.stunUntil, 0);
  assert.equal(defender.y, ARENA.matBottom - 40 + RULES.knockback);
  assert.equal(defender.mat, null, 'knocked below the mat edge');
  assert.equal(defender.chips, 500);

  tick(made, punchBy(a2), 0, 1_100);
  assert.deepEqual(outcomes(made), ['hit'], 'off the mat it can be stunned again');
});

test('two attackers on a mat shove the defender twice without a stun or a dropped chip', () => {
  const made = arena({ banks: [0, 0, 500] });
  const [a1, b1, defender] = Object.values(made.workers);
  tick(made, { [defender.id]: { load: 500 } }, 0, 0);
  place(defender, 800, 100);
  place(a1, 760, 100);
  place(b1, 840, 130);
  tick(made, {}, 0, 500);
  tick(made, punchBy(a1, b1), 0, 1_000);
  assert.deepEqual(outcomes(made), ['shove', 'shove']);
  assert.equal(defender.chips, 500);
  assert.deepEqual(made.ground, []);
  assert.equal(defender.stunUntil, 0);
});

test('chips load only in the start row, only upward, and never beyond the bank', () => {
  const made = arena({ banks: [1_000] });
  const [one] = Object.values(made.workers);
  tick(made, { [one.id]: { load: 600 } }, 0, 0);
  tick(made, { [one.id]: { load: 200 } }, 0, 50);
  assert.equal(one.chips, 600, 'a load is never lowered');
  tick(made, { [one.id]: { load: 1_500 } }, 0, 100);
  assert.equal(one.chips, 1_000, 'capped at what the bank has');
  assert.equal(made.players.p0.loaded, 1_000);
  made.players.p0.bank = 5_000;
  place(one, one.x, ARENA.startTop - 1);
  tick(made, { [one.id]: { load: 2_000 } }, 0, 150);
  assert.equal(one.chips, 1_000, 'the server rejects a load from a worker outside the start row');
  place(one, one.x, ARENA.spawnY);
  tick(made, { [one.id]: { load: 2_000 } }, 0, 200);
  assert.equal(one.chips, 2_000, 'the worker can load again once it is back in the row');
});

test('the loading stage freezes workers, drops movement and punches, keeps boosts inert and still takes loads', () => {
  const liveAt = RULES.loadMs;
  const made = arena({ banks: [1_000], liveAt });
  const [one, rival] = Object.values(made.workers);
  place(rival, one.x + 20, one.y);
  made.powerups = [{ id: 99, x: one.x, y: one.y, kind: 'boost' }];
  const home = { x: one.x, y: one.y };
  assert.equal(arenaStage(made, 0), 'loading');
  assert.equal(arenaStage(made, liveAt - 1), 'loading');
  assert.equal(arenaStage(made, liveAt), 'live');
  const loadingInputs = { [one.id]: { dir: { x: 0, y: -1 }, punch: true, load: 600 }, [rival.id]: { target: { x: 900, y: 100 } } };
  tick(made, loadingInputs, STEP, STEP);
  run(made, 2_000, {}, STEP);
  assert.deepEqual([one.x, one.y], [home.x, home.y]);
  assert.equal(rival.target, null);
  assert.equal(one.dir, null);
  assert.equal(made.powerups.length, 1, 'a boost under a frozen worker is not collected');
  assert.equal(one.boostUntil, 0);
  assert.equal(made.events.length, 0);
  assert.equal(one.punchReadyAt, 0, 'the punch was dropped, not queued');
  assert.equal(one.chips, 600, 'loads are taken during the stage');
  assert.equal(made.players.p0.loaded, 600);
  tick(made, { [one.id]: { dir: { x: 0, y: -1 } } }, STEP, liveAt);
  assert.equal(one.y, home.y, 'a tick that lands exactly on liveAt has had no live time to move');
  tick(made, {}, STEP, liveAt + STEP);
  assert.equal(made.powerups.length, 0, 'boosts work after the stage');
  assert.ok(Math.abs(home.y - one.y - SPEED * 3 * STEP / 1_000) < 1e-6, 'movement starts once the stage ends, here at sprint speed');
});

test('a tick that straddles liveAt only moves workers for the live part', () => {
  const made = arena({ liveAt: 1_000 });
  const one = made.workers['p0:1'];
  const startY = one.y;
  tick(made, {}, STEP, 980);
  tick(made, { [one.id]: { dir: { x: 0, y: -1 } } }, STEP, 1_020);
  assert.ok(Math.abs(startY - one.y - SPEED * .02) < 1e-6);
});

test('the loading stage is stored with the arena, so a restored arena resumes it', () => {
  const made = arena({ banks: [500], liveAt: 3_000 });
  const restored = structuredClone(JSON.parse(JSON.stringify(made)));
  assert.equal(restored.liveAt, 3_000);
  assert.equal(arenaStage(restored, 1_000), 'loading');
  tick(restored, { 'p0:1': { dir: { x: 0, y: -1 }, load: 500 } }, STEP, 1_000);
  assert.deepEqual([restored.workers['p0:1'].y, restored.workers['p0:1'].chips], [ARENA.spawnY, 500]);
  assert.equal(arenaStage(restored, 4_000), 'live', 'a restart after liveAt finds the arena already live');
  const view = arenaView(restored, 1_000);
  assert.equal(view.frame.c, 2_000);
  assert.equal(readFrame(view, JSON.parse(JSON.stringify(view.frame))).liveAt, 3_000);
  assert.equal(arenaFrame(restored, 3_500).c, -500, 'c keeps counting past liveAt so a late reader can still place it');
});

test('a left click punches and a right click pings, a tap moves, other buttons do nothing', () => {
  assert.equal(pointerAction({ button: 0, pointerType: 'mouse' }), 'punch');
  assert.equal(pointerAction({ button: 2, pointerType: 'mouse' }), 'ping');
  assert.equal(pointerAction({ button: 0, pointerType: 'pen' }), 'punch');
  assert.equal(pointerAction({ button: 0, pointerType: 'touch' }), 'move');
  assert.equal(pointerAction({ button: 2, pointerType: 'touch' }), 'move');
  for (const button of [1, 3, 4]) assert.equal(pointerAction({ button, pointerType: 'mouse' }), null);
});

test('a worker walks over dropped chips to add them to its stack, and the stack is always its largest chips', () => {
  const made = arena({ banks: [400], ground: [{ id: 7, x: 300, y: 500, chips: 100 }] });
  const [walker] = Object.values(made.workers);
  tick(made, { [walker.id]: { load: 400 } }, 0, 0);
  place(walker, 300, 560);
  run(made, 1_000, { [walker.id]: { target: { x: 300, y: 500 } } });
  assert.equal(walker.chips, 500);
  assert.deepEqual(made.ground, []);
  const frame = readFrame(arenaView(made, 2_000), arenaFrame(made, 2_000));
  assert.equal(frame.workers[0].chips, 500);
});

test('at the bell a worker on a mat is a bet and any other worker spills everything it carries', () => {
  const made = arena({ banks: [2_000, 500, 900] });
  const [onMat, late, idle] = Object.values(made.workers);
  tick(made, { [onMat.id]: { load: 1_500 }, [late.id]: { load: 500 }, [idle.id]: { load: 900 } }, 0, 0);
  place(onMat, 800, 150);
  place(late, 400, 400);
  tick(made, {}, 0, 1_000);
  const closed = settleArena(made);
  assert.deepEqual(closed.wagers.p0, [{ slotId: 'guess-0', extra: 1_500 }, null], 'the one worker fills the first bet');
  assert.deepEqual(closed.wagers.p1, [null, null]);
  assert.deepEqual(closed.net, { p0: 0, p1: -500, p2: -900 });
  assert.deepEqual(closed.ground.map(({ x, y, chips }) => [x, y, chips]), [[400, 400, 500], [idle.x, idle.y, 900]]);
  assert.equal(late.chips, 0);
});

test('spilled chips stay for the next round and any worker can pick them up', () => {
  const made = arena({ banks: [500] });
  const [late] = Object.values(made.workers);
  tick(made, { [late.id]: { load: 500 } }, 0, 0);
  place(late, 900, 450);
  const { ground } = settleArena(made);

  const next = createArena({ round: 2, bettors: [{ id: 'p0', bank: 0, bay: 0 }, { id: 'p1', bank: 0, bay: 1 }], ground },
    arenaLayout(board, 2), () => .5);
  next.powerups = [];
  assert.deepEqual(next.ground.map(({ x, y, chips }) => [x, y, chips]), [[900, 450, 500]]);
  const rival = next.workers['p1:1'];
  place(rival, 900, 500);
  run(next, 1_500, { [rival.id]: { target: { x: 900, y: 450 } } });
  assert.equal(rival.chips, 500);
  assert.deepEqual(next.ground, []);
  place(rival, 900, 150);
  tick(next, {}, 0, 5_000);
  assert.deepEqual(settleArena(next).wagers.p1, [{ slotId: 'guess-0', extra: 500 }, null]);
});

test('chips dropped on the same spot merge into one stack', () => {
  const made = arena({ banks: [400, 100] });
  const [a, b] = Object.values(made.workers);
  tick(made, { [a.id]: { load: 400 }, [b.id]: { load: 100 } }, 0, 0);
  place(a, 700, 400);
  place(b, 705, 400);
  const { ground } = settleArena(made);
  assert.equal(ground.length, 1);
  assert.equal(ground[0].chips, 500);
});

test('workers stay inside the arena and a click target is walked to and then cleared', () => {
  const made = arena();
  const [one, two] = Object.values(made.workers);
  run(made, 20_000, { [one.id]: { dir: { x: -1, y: 1 } }, [two.id]: { target: { x: 5_000, y: -40 } } });
  assert.deepEqual([one.x, one.y], [ARENA.workerRadius, ARENA.height - ARENA.workerRadius]);
  assert.equal(two.target.x, ARENA.width - ARENA.workerRadius);
  run(made, 30_000, {}, 20_000);
  assert.deepEqual([two.x, two.y, two.target], [ARENA.width - ARENA.workerRadius, ARENA.workerRadius, null]);
});

test('a frame round-trips positions, timers, mats, loads, power-ups, shots, charges and ground chips', () => {
  const made = arena({ banks: [700], ground: [{ id: 3, x: 100, y: 300, chips: 2_500 }] });
  made.powerups = [{ id: 9, x: 640, y: 480, kind: 'boost' }, { id: 10, x: 700, y: 500, kind: 'stun' }, { id: 11, x: 760, y: 520, kind: 'freeze' }];
  const [one] = Object.values(made.workers);
  tick(made, { [one.id]: { load: 700 } }, 0, 0);
  place(one, 800, 100);
  Object.assign(one, { boostUntil: 4_000, frozenUntil: 2_500, stunCharges: 2, freezeShots: 1 });
  made.shots = [{ id: 12, by: 'p1:1', x: 300.04, y: 400, dx: .6, dy: -.8, left: 500 }];
  tick(made, {}, 0, 1_000);
  const view = arenaView(made, 1_000);
  const decoded = readFrame(view, JSON.parse(JSON.stringify(view.frame)));
  assert.deepEqual(decoded.workers[0], { id: 'p0:1', owner: 'p0', slot: 1, home: one.home, x: 800, y: 100, chips: 700,
    stunUntil: 1_000, immuneUntil: 1_000, boostUntil: 4_000, punchReadyAt: 1_000, mat: 'guess-0',
    stunCharges: 2, freezeShots: 1, frozenUntil: 2_500 });
  assert.deepEqual(decoded.loaded, { p0: 700, p1: 0, p2: 0 });
  assert.deepEqual(decoded.powerups, made.powerups);
  assert.deepEqual(decoded.shots, [{ id: 12, x: 300, y: 400, dx: .6, dy: -.8 }]);
  assert.deepEqual(decoded.ground, [{ id: 3, x: 100, y: 300, chips: 2_500 }]);
});

test('client input is validated at the boundary and every field drives the player\'s one worker', () => {
  for (const bad of [null, 'x', { d: [2, 0] }, { d: [0] }, { t: [1, NaN] }, { t: 'here' }, { p: 2 }, { p: 3 }, { p: 0 }, { l: 50 },
    { l: -100 }, { l: [100, null] }, { l: '1e3' }, { p: 1, a: [1] }, { p: 1, a: null }, { a: [Infinity, 0] }, { g: [1] }, { g: null }, { g: [0, NaN] }]) {
    assert.equal(parseInput(bad), null, JSON.stringify(bad));
  }
  const pending = {};
  queueInput(pending, 'p0', parseInput({ d: [1, -1], t: [300, 200], p: 1, a: [640, 90], l: 400, g: [120, 80] }));
  assert.deepEqual(pending, {
    'p0:1': { dir: { x: 1, y: -1 }, target: { x: 300, y: 200 }, punch: true, aim: { x: 640, y: 90 }, load: 400, ping: { x: 120, y: 80 } },
  });
  queueInput(pending, 'p0', parseInput({ d: [0, 0], t: null }));
  assert.deepEqual(pending['p0:1'].dir, { x: 0, y: 0 });
  assert.equal(pending['p0:1'].target, null);
  assert.equal(pending['p0:1'].punch, true, 'a queued punch survives a later movement message');
});

const pingsOf = (made) => made.events.filter((event) => event.type === 'ping');

test('a ping is relayed to every player, targets the rival worker it lands on, and works while loading', () => {
  const made = arena({ liveAt: RULES.loadMs });
  const [caller, , leader] = Object.values(made.workers);
  tick(made, queueInput({}, 'p0', parseInput({ g: [leader.x + RULES.pingSnap - 1, leader.y] })), STEP, 1_000);
  assert.equal(arenaStage(made, 1_000), 'loading');
  assert.deepEqual(pingsOf(made), [{ type: 'ping', by: caller.id, on: leader.id, x: leader.x + RULES.pingSnap - 1, y: leader.y }]);
  const frame = readFrame(arenaView(made, 1_000), JSON.parse(JSON.stringify(arenaFrame(made, 1_000, made.events))));
  assert.deepEqual(frame.events, [{ type: 'ping', by: 0, on: 2, x: leader.x + RULES.pingSnap - 1, y: leader.y }], 'the frame names both workers by index');

  tick(made, queueInput({}, 'p0', parseInput({ g: [800, 450] })), STEP, 1_000 + RULES.pingCooldownMs);
  assert.deepEqual(pingsOf(made).map(({ on, x, y }) => [on, x, y]), [[null, 800, 450]], 'a ping on open floor marks the spot');
  tick(made, queueInput({}, 'p0', parseInput({ g: [caller.x, caller.y] })), STEP, 1_000 + 2 * RULES.pingCooldownMs);
  assert.deepEqual(pingsOf(made).map(({ on }) => on), [null], 'a ping on your own worker is a plain ping, never a target');
  tick(made, queueInput({}, 'p0', parseInput({ g: [9_000, -50] })), STEP, 1_000 + 3 * RULES.pingCooldownMs);
  assert.deepEqual(pingsOf(made).map(({ x, y }) => [x, y]), [[ARENA.width - ARENA.workerRadius, ARENA.workerRadius]], 'kept inside the arena');
});

test('pings are rate limited per worker and never move, attack or load', () => {
  const made = arena({ banks: [500] });
  const [caller, other] = Object.values(made.workers);
  const home = { x: caller.x, y: caller.y };
  tick(made, { [caller.id]: { ping: { x: 500, y: 500 } }, [other.id]: { ping: { x: 600, y: 500 } } }, 0, 1_000);
  assert.equal(pingsOf(made).length, 2, 'each player pings on their own cooldown');
  tick(made, { [caller.id]: { ping: { x: 510, y: 500 } } }, 0, 1_000 + RULES.pingCooldownMs - 1);
  assert.deepEqual(pingsOf(made), [], 'too soon after the last one');
  tick(made, { [caller.id]: { ping: { x: 510, y: 500 } } }, 0, 1_000 + RULES.pingCooldownMs);
  assert.equal(pingsOf(made).length, 1);
  assert.deepEqual([caller.x, caller.y, caller.chips, caller.punchReadyAt], [home.x, home.y, 0, 0]);
});

const pickUp = (made, worker, kind, now) => {
  made.powerups = [{ id: 90, x: worker.x, y: worker.y, kind }];
  tick(made, {}, 0, now);
  assert.deepEqual(made.powerups, [], 'walking over it picks it up');
};
const drops = (made) => made.events.filter((event) => event.type === 'drop');
const shotsLanded = (made) => made.events.filter((event) => event.type === 'shot').map(({ on, outcome }) => [on, outcome]);

test('the red power-up makes the next three punches that connect full stuns that each drop a chip, then punches are normal again', () => {
  const made = arena({ banks: [0, 0, 5_000] });
  const [attacker, , victim] = Object.values(made.workers);
  tick(made, { [victim.id]: { load: 2_000 } }, 0, 0);
  place(attacker, 770, 500);
  place(victim, 800, 500);
  pickUp(made, attacker, 'stun', 500);
  assert.equal(attacker.stunCharges, 3);

  place(victim, 770 + RULES.punchRadius + 5, 500);
  tick(made, punchBy(attacker), 0, 1_000);
  assert.deepEqual(outcomes(made), ['whiff']);
  assert.equal(attacker.stunCharges, 3, 'a punch that hits nobody keeps the charge');
  place(victim, 800, 500);
  let carried = victim.chips;
  for (const [i, at] of [2_000, 3_000, 4_000].entries()) {
    tick(made, punchBy(attacker), 0, at, sequence(.99, .25, .5));
    assert.deepEqual(outcomes(made), ['stun'], 'a single charged punch is a full stun');
    assert.equal(victim.stunUntil, at + RULES.fullStunMs);
    assert.equal(drops(made).length, 1);
    assert.equal(BigInt(victim.chips), BigInt(carried) - BigInt(drops(made)[0].chips));
    carried = victim.chips;
    assert.equal(attacker.stunCharges, 2 - i);
  }
  tick(made, punchBy(attacker), 0, 5_000);
  assert.deepEqual(outcomes(made), ['hit'], 'charges spent, the normal two-hit rule is back');
  assert.equal(drops(made).length, 0);
});

test('a charged punch on an immune target is spent without a stun', () => {
  const made = arena({ banks: [0, 0, 500] });
  const [attacker, , victim] = Object.values(made.workers);
  place(attacker, 770, 500);
  place(victim, 800, 500);
  attacker.stunCharges = 3;
  victim.immuneUntil = 1_500;
  tick(made, punchBy(attacker), 0, 1_000);
  assert.deepEqual(outcomes(made), ['immune']);
  assert.equal(attacker.stunCharges, 2);
  assert.equal(victim.stunUntil, 0);
});

test('on a mat a charged punch cannot stun but knocks the defender back twice as far', () => {
  const shoved = (charges) => {
    const made = arena({ banks: [0, 0, 500] });
    const [attacker, , defender] = Object.values(made.workers);
    tick(made, { [defender.id]: { load: 500 } }, 0, 0);
    place(defender, 800, 100);
    place(attacker, 800, 60);
    attacker.stunCharges = charges;
    tick(made, {}, 0, 500);
    assert.equal(defender.mat, 'guess-0');
    tick(made, punchBy(attacker), 0, 1_000);
    assert.deepEqual(outcomes(made), ['shove']);
    assert.deepEqual([defender.stunUntil, defender.chips, made.ground.length], [0, 500, 0], 'no stun and no dropped chip');
    return { distance: defender.y - 100, charges: attacker.stunCharges };
  };
  assert.deepEqual(shoved(0), { distance: RULES.knockback, charges: 0 });
  assert.deepEqual(shoved(3), { distance: 2 * RULES.knockback, charges: 2 });
});

test('the blue gun turns the next attack into a freeze shot that flies straight and freezes the first rival it touches', () => {
  const made = arena({ banks: [0, 0, 0] });
  const [gunner, near, far] = Object.values(made.workers);
  const reach = ARENA.workerRadius + RULES.shotRadius;
  place(gunner, 300, 400);
  place(near, 700, 400 + reach - 1);
  place(far, 900, 400);
  pickUp(made, gunner, 'freeze', 500);
  assert.equal(gunner.freezeShots, 1);
  tick(made, { [gunner.id]: { dir: { x: 1, y: 0 } } }, 0, 900);
  tick(made, { [gunner.id]: { dir: { x: 0, y: 0 }, punch: true } }, 0, 1_000);
  assert.deepEqual(outcomes(made), [], 'it fires instead of punching');
  assert.equal(made.events[0].type, 'shoot');
  assert.equal(gunner.freezeShots, 0);
  assert.deepEqual(made.shots.map(({ x, y, dx, dy }) => [x, y, dx, dy]), [[300, 400, 1, 0]], 'with no aim it fires the way it last faced');

  let now = 1_000;
  while (!shotsLanded(made).length && now < 3_000) tick(made, {}, STEP, now += STEP);
  assert.deepEqual(shotsLanded(made), [[near.id, 'freeze']]);
  const flight = (700 - 300 - Math.sqrt(reach ** 2 - (reach - 1) ** 2)) / RULES.shotSpeed * 1_000;
  assert.ok(now - 1_000 >= flight && now - 1_000 < flight + STEP, 'the shot travels at its speed');
  assert.deepEqual(made.shots, []);
  assert.equal(near.frozenUntil, now + RULES.freezeMs);
  assert.equal(far.frozenUntil, 0, 'the shot stops at the first worker');

  tick(made, { [gunner.id]: { punch: true } }, 0, now + 1_000);
  assert.equal(made.events[0].type, 'punch', 'the gun held one shot, so the next attack is a punch');
});

test('a freeze shot flies at the clicked point, and a shot off the line flies past and fizzles at its range', () => {
  const made = arena();
  const [gunner, rival] = Object.values(made.workers);
  place(gunner, 200, 600);
  place(rival, 600, 600 - ARENA.workerRadius - RULES.shotRadius - 2);
  gunner.freezeShots = 1;
  tick(made, queueInput({}, 'p0', parseInput({ p: 1, a: [600, 300] })), 0, 1_000);
  const [{ dx, dy }] = made.shots;
  assert.ok(Math.abs(dx - .8) < 1e-9 && Math.abs(dy + .6) < 1e-9, 'aimed from the worker at the click');
  let now = 1_000;
  for (let i = 0; i < 60 && made.shots.length; i += 1) tick(made, {}, STEP, now += STEP);
  assert.equal(rival.frozenUntil, 0);
  const fizzle = made.events.at(-1);
  assert.equal(fizzle.type, 'fizzle');
  assert.ok(Math.abs(Math.hypot(fizzle.x - 200, fizzle.y - 600) - RULES.shotRange) < 1e-6, 'it flies its full range');
});

test('a frozen worker cannot move or act for 3 s, and every hit on it drops a chip without granting immunity', () => {
  const made = arena({ banks: [0, 0, 5_000] });
  const [gunner, a, victim] = Object.values(made.workers);
  tick(made, { [victim.id]: { load: 1_500 } }, 0, 0);
  place(gunner, 700, 400);
  place(victim, 760, 400);
  place(a, 790, 400);
  Object.assign(gunner, { freezeShots: 1, face: { x: 1, y: 0 } });
  tick(made, { [gunner.id]: { punch: true } }, STEP, 1_000);
  assert.deepEqual(shotsLanded(made), [[victim.id, 'freeze']]);
  const thawAt = 1_000 + RULES.freezeMs;
  assert.equal(victim.frozenUntil, thawAt);

  tick(made, { [victim.id]: { dir: { x: 0, y: -1 }, punch: true } }, 500, 1_500);
  assert.equal(victim.y, 400, 'frozen in place');
  assert.equal(victim.punchReadyAt, 0, 'and cannot punch');
  const before = victim.chips;
  tick(made, punchBy(gunner, a), 0, 2_000, sequence(.99, .25, .5));
  assert.deepEqual(outcomes(made), ['smash', 'smash'], 'two hits in one tick both count');
  assert.equal(drops(made).length, 2, 'each hit drops a chip');
  assert.equal(victim.immuneUntil, 0);
  assert.equal(BigInt(before) - BigInt(victim.chips), drops(made).reduce((sum, drop) => sum + BigInt(drop.chips), 0n));
  assert.equal(victim.stunUntil, thawAt, 'hits do not extend the freeze');

  tick(made, {}, STEP, thawAt - 1);
  assert.equal(victim.y, 400);
  tick(made, {}, STEP, thawAt + STEP);
  assert.ok(victim.y < 400, 'thawed after 3 s, it walks on');
  tick(made, punchBy(a), 0, thawAt + 1_000);
  assert.deepEqual(outcomes(made), ['hit'], 'thawed, the normal rules apply');
});

test('a mat blocks the freeze: the shot only knocks the defender back along its flight', () => {
  const made = arena({ banks: [0, 0, 500] });
  const [gunner, , defender] = Object.values(made.workers);
  tick(made, { [defender.id]: { load: 500 } }, 0, 0);
  place(defender, 800, 140);
  place(gunner, 800, 400);
  Object.assign(gunner, { freezeShots: 1, face: { x: 0, y: -1 } });
  tick(made, {}, 0, 500);
  assert.equal(defender.mat, 'guess-0');
  let now = 1_000;
  tick(made, { [gunner.id]: { punch: true } }, STEP, now);
  while (!shotsLanded(made).length) tick(made, {}, STEP, now += STEP);
  assert.deepEqual(shotsLanded(made), [[defender.id, 'shove']]);
  assert.deepEqual([defender.frozenUntil, defender.stunUntil, defender.chips], [0, 0, 500]);
  assert.equal(defender.y, 140 - RULES.knockback, 'pushed the way the shot flew');
});

