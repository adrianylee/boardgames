import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, RULES, SPEED, arenaFrame, arenaLayout, arenaStage, arenaView, createArena, parseInput, pointerAction, queueInput, readFrame,
  settleArena, tick } from '../src/game/arena.mjs';

const STEP = 50;
const board = [{ id: 'all-too-high' }, { id: 'guess-0' }, { id: 'guess-1' }];
const sequence = (...values) => { let i = 0; return () => values[i++ % values.length]; };

function arena({ players = 3, banks = [], ground = [], random = () => .5, liveAt } = {}) {
  const bettors = Array.from({ length: players }, (_, i) => ({ id: 'p' + i, bank: banks[i] ?? 0, bay: i }));
  const made = createArena({ round: 1, bettors, ground, liveAt }, arenaLayout(board, players), random);
  made.boosts = [];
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

test('a straight unboosted walk from the start row reaches the mats in exactly 10 seconds', () => {
  assert.equal(SPEED * 10, ARENA.spawnY - ARENA.matBottom);
  const made = arena();
  const walkers = Object.values(made.workers);
  const up = Object.fromEntries(walkers.map((worker) => [worker.id, { dir: { x: 0, y: -1 } }]));
  assert.ok(walkers.every((worker) => worker.y === ARENA.spawnY && worker.y >= ARENA.startTop));
  run(made, 9_950, up);
  assert.deepEqual(walkers.map((worker) => worker.mat), Array(6).fill(null));
  tick(made, {}, STEP, 10_000);
  assert.ok(walkers.every((worker) => worker.mat !== null), 'every bay walks straight onto a mat');
});

test('each player keeps one bay with workers 1 and 2 side by side on the bottom row', () => {
  const first = arena();
  const again = arena({ random: () => .9 });
  assert.deepEqual(Object.values(first.workers).map((w) => [w.id, w.x, w.y]), Object.values(again.workers).map((w) => [w.id, w.x, w.y]));
  assert.deepEqual(Object.keys(first.workers), ['p0:1', 'p0:2', 'p1:1', 'p1:2', 'p2:1', 'p2:2']);
  assert.ok(first.workers['p0:1'].x < first.workers['p0:2'].x && first.workers['p0:2'].x < first.workers['p1:1'].x);
});

test('each round spawns round(1.5 to 3 times the players) boosts between the start row and the mats', () => {
  const count = (players, roll) => createArena({ round: 1, bettors: Array.from({ length: players }, (_, i) => ({ id: 'p' + i, bank: 0, bay: i })) },
    arenaLayout(board, players), sequence(roll, .5)).boosts;
  assert.equal(count(4, 0).length, 6);
  assert.equal(count(4, .999999).length, 12);
  assert.equal(count(3, 0).length, 5);
  assert.equal(count(3, .5).length, 7);
  for (let i = 0; i < 200; i += 1) {
    const boosts = createArena({ round: 1, bettors: Array.from({ length: 5 }, (_, n) => ({ id: 'p' + n, bank: 0, bay: n })) },
      arenaLayout(board, 5), Math.random).boosts;
    assert.ok(boosts.length >= 8 && boosts.length <= 15, 'between round(7.5) and 15 for five players');
    assert.ok(boosts.every((boost) => boost.y > ARENA.matBottom && boost.y < ARENA.startTop));
  }
});

test('crossing a boost gives a 3 second sprint at +50% speed', () => {
  const made = arena();
  const runner = made.workers['p0:1'];
  place(runner, 400, 600);
  made.boosts = [{ id: 99, x: 400, y: 600 }];
  tick(made, { [runner.id]: { dir: { x: 1, y: 0 } } }, 0, 1_000);
  assert.deepEqual(made.boosts, []);
  assert.equal(runner.boostUntil, 1_000 + 3_000);
  run(made, 1_000, {}, 1_000);
  assert.ok(Math.abs(runner.x - (400 + SPEED * 1.5)) < 1e-6);
  run(made, 2_000, {}, 2_000);
  const sprinted = runner.x;
  run(made, 1_000, {}, 4_000);
  assert.ok(Math.abs(runner.x - sprinted - SPEED) < 1e-6, 'normal speed once the sprint ends');
});

test('a punch has a one second cooldown and a short reach', () => {
  const made = arena();
  const [attacker, , rival] = Object.values(made.workers);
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

test('a punch never lands on the same player\'s other worker', () => {
  const made = arena();
  const [one, two] = Object.values(made.workers);
  place(one, 500, 500);
  place(two, 520, 500);
  tick(made, punchBy(one), 0, 1_000);
  assert.deepEqual(outcomes(made), ['whiff']);
});

test('one hit briefly stuns; a second hit inside a second fully stuns, drops one chip and grants 0.5 s immunity', () => {
  const made = arena({ banks: [0, 0, 5_000] });
  const [a1, , b1, , victim] = Object.values(made.workers);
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
  const [a1, , b1, , victim] = Object.values(made.workers);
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
    const [a1, , b1, , victim] = Object.values(made.workers);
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
  const [a1, a2, , , defender] = Object.values(made.workers);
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
  const [a1, , b1, , defender] = Object.values(made.workers);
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
  const [one, two] = Object.values(made.workers);
  tick(made, { [one.id]: { load: 600 } }, 0, 0);
  tick(made, { [one.id]: { load: 200 } }, 0, 50);
  assert.equal(one.chips, 600, 'a load is never lowered');
  tick(made, { [two.id]: { load: 900 } }, 0, 100);
  assert.equal(two.chips, 400, 'capped at what the bank has left');
  assert.equal(made.players.p0.loaded, 1_000);
  place(one, one.x, ARENA.startTop - 1);
  made.players.p0.bank = 5_000;
  tick(made, { [one.id]: { load: 2_000 } }, 0, 150);
  assert.equal(one.chips, 600, 'the server rejects a load from a worker outside the start row');
  place(two, two.x, ARENA.spawnY);
  tick(made, { [two.id]: { load: 800 } }, 0, 200);
  assert.equal(two.chips, 800, 'the same worker can load again once it is back in the row');
  place(two, two.x, 300);
  tick(made, { [two.id]: { load: 900 } }, 0, 250);
  assert.equal(two.chips, 800);
});

test('the loading stage freezes workers, drops movement and punches, keeps boosts inert and still takes loads', () => {
  const liveAt = RULES.loadMs;
  const made = arena({ banks: [1_000], liveAt });
  const [one, two] = Object.values(made.workers);
  const rival = made.workers['p1:1'];
  place(rival, one.x + 20, one.y);
  made.boosts = [{ id: 99, x: one.x, y: one.y }];
  const home = { x: one.x, y: one.y };
  assert.equal(arenaStage(made, 0), 'loading');
  assert.equal(arenaStage(made, liveAt - 1), 'loading');
  assert.equal(arenaStage(made, liveAt), 'live');
  const loadingInputs = { [one.id]: { dir: { x: 0, y: -1 }, punch: true, load: 600 }, [two.id]: { target: { x: 900, y: 100 }, load: 300 } };
  tick(made, loadingInputs, STEP, STEP);
  run(made, 2_000, {}, STEP);
  assert.deepEqual([one.x, one.y], [home.x, home.y]);
  assert.equal(two.target, null);
  assert.equal(one.dir, null);
  assert.equal(made.boosts.length, 1, 'a boost under a frozen worker is not collected');
  assert.equal(one.boostUntil, 0);
  assert.equal(made.events.length, 0);
  assert.equal(one.punchReadyAt, 0, 'the punch was dropped, not queued');
  assert.deepEqual([one.chips, two.chips], [600, 300], 'loads are taken during the stage');
  assert.equal(made.players.p0.loaded, 900);
  tick(made, { [one.id]: { dir: { x: 0, y: -1 } } }, STEP, liveAt);
  assert.equal(one.y, home.y, 'a tick that lands exactly on liveAt has had no live time to move');
  tick(made, {}, STEP, liveAt + STEP);
  assert.equal(made.boosts.length, 0, 'boosts work after the stage');
  assert.ok(Math.abs(home.y - one.y - SPEED * RULES.boostFactor * STEP / 1_000) < 1e-6, 'movement starts once the stage ends, here at sprint speed');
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

test('a left click punches and a right click moves worker 2, a tap moves, other buttons do nothing', () => {
  assert.equal(pointerAction({ button: 0, pointerType: 'mouse' }), 'punch');
  assert.equal(pointerAction({ button: 2, pointerType: 'mouse' }), 'move');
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
  const made = arena({ banks: [2_000, 900] });
  const [onMat, late, , idle] = Object.values(made.workers);
  tick(made, { [onMat.id]: { load: 1_500 }, [late.id]: { load: 500 }, [idle.id]: { load: 900 } }, 0, 0);
  place(onMat, 800, 150);
  place(late, 400, 400);
  tick(made, {}, 0, 1_000);
  const closed = settleArena(made);
  assert.deepEqual(closed.wagers.p0, [{ slotId: 'guess-0', extra: 1_500 }, null]);
  assert.deepEqual(closed.wagers.p1, [null, null]);
  assert.deepEqual(closed.net, { p0: -500, p1: -900, p2: 0 });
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
  next.boosts = [];
  assert.deepEqual(next.ground.map(({ x, y, chips }) => [x, y, chips]), [[900, 450, 500]]);
  const rival = next.workers['p1:2'];
  place(rival, 900, 500);
  run(next, 1_500, { [rival.id]: { target: { x: 900, y: 450 } } });
  assert.equal(rival.chips, 500);
  assert.deepEqual(next.ground, []);
  place(rival, 900, 150);
  tick(next, {}, 0, 5_000);
  assert.deepEqual(settleArena(next).wagers.p1, [null, { slotId: 'guess-0', extra: 500 }]);
});

test('chips dropped on the same spot merge into one stack', () => {
  const made = arena({ banks: [400, 100] });
  const [a, , b] = Object.values(made.workers);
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

test('a frame round-trips positions, timers, mats, loads, boosts and ground chips', () => {
  const made = arena({ banks: [700], ground: [{ id: 3, x: 100, y: 300, chips: 2_500 }] });
  made.boosts = [{ id: 9, x: 640, y: 480 }];
  const [one] = Object.values(made.workers);
  tick(made, { [one.id]: { load: 700 } }, 0, 0);
  place(one, 800, 100);
  one.boostUntil = 4_000;
  tick(made, {}, 0, 1_000);
  const view = arenaView(made, 1_000);
  const decoded = readFrame(view, JSON.parse(JSON.stringify(view.frame)));
  assert.deepEqual(decoded.workers[0], { id: 'p0:1', owner: 'p0', slot: 1, home: one.home, x: 800, y: 100, chips: 700,
    stunUntil: 1_000, immuneUntil: 1_000, boostUntil: 4_000, punchReadyAt: 1_000, mat: 'guess-0' });
  assert.deepEqual(decoded.loaded, { p0: 700, p1: 0, p2: 0 });
  assert.deepEqual(decoded.boosts, [{ id: 9, x: 640, y: 480 }]);
  assert.deepEqual(decoded.ground, [{ id: 3, x: 100, y: 300, chips: 2_500 }]);
});

test('client input is validated at the boundary, and punch bits bind to the worker of the same number', () => {
  for (const bad of [null, 'x', { d: [2, 0] }, { d: [0] }, { t: [1, NaN] }, { t: 'here' }, { p: 4 }, { p: 0 }, { l: [50, null] },
    { l: [-100, null] }, { l: [100] }, { l: ['1e3', null] }]) {
    assert.equal(parseInput(bad), null, JSON.stringify(bad));
  }
  const pending = {};
  queueInput(pending, 'p0', parseInput({ d: [1, -1], t: [300, 200], p: 3, l: [null, 400] }));
  assert.deepEqual(pending, {
    'p0:1': { dir: { x: 1, y: -1 }, punch: true },
    'p0:2': { target: { x: 300, y: 200 }, punch: true, load: 400 },
  });
  queueInput(pending, 'p0', parseInput({ d: [0, 0], t: null }));
  assert.deepEqual(pending['p0:1'].dir, { x: 0, y: 0 });
  assert.equal(pending['p0:2'].target, null);
  assert.equal(pending['p0:1'].punch, true, 'a queued punch survives a later movement message');
});
