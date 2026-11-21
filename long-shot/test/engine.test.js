import test from "node:test";
import assert from "node:assert/strict";
import {
  createRoom, join, act, view, legal, botMove, waitingSeat, waitingOn, botToMove, scoreSeat,
  TRACK, NOBET, GRID, LINES, BONUSES, START_CARDS, CARDS, COSTS, ODDS, PURSE, MAX_PLAYERS,
} from "../src/engine.js";

function seeded(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// An rng that makes the next roll come up horse `h`, movement `m`.
const dice = (h, m) => { const q = [(h - 0.5) / 8, (m - 0.5) / 3]; return () => q.shift() ?? 0.5; };
const id = (i) => "p" + i;
function table(n = 3, { set = "A", seed = 1 } = {}) {
  const s = createRoom("ABCD", "P0", id(0));
  for (let i = 1; i < n; i++) join(s, "P" + i, id(i));
  act(s, id(0), { type: "options", set });
  act(s, id(0), { type: "start" }, seeded(seed));
  // Tests place every seat's turn themselves, so the roller is always seat 0.
  s.active = s.turn = 0;
  return s;
}
const rollTo = (s, h, m = 1) => act(s, id(s.active), { type: "roll" }, dice(h, m));
const go = (s, a) => act(s, id(s.turn), { type: "act", ...a });
const pick = (s, value) => act(s, id(s.turn), { type: "choose", value });
const skip = (s) => act(s, id(s.turn), { type: "choose", skip: true });
const last = (s, t) => s.events.filter((e) => e.t === t).at(-1);
// Plays the rest of the round with harmless helmets (or whatever the bot finds when helmets run out).
function finishRound(s) {
  const round = s.round;
  for (let g = 0; g < 200 && s.phase === "play" && s.round === round && s.step === "act"; g++) act(s, id(s.turn), botMove(s, s.turn, seeded(g)));
}
const blank = (s, seat) => Object.assign(s.players[seat], { grid: Array(16).fill(false), lines: [], bonuses: [], bets: Array(8).fill(0), helmets: Array(8).fill(false), jerseys: Array(8).fill(false), wilds: 0, money: 12 });

test("setup: $12, a starting card's four circles and two bets, horses behind the line", () => {
  const s = table(8);
  assert.equal(s.phase, "play");
  assert.equal(new Set(s.players.map((p) => p.start)).size, 8, "each seat gets a different starting card");
  for (const p of s.players) {
    const card = START_CARDS[p.start];
    assert.equal(p.money, 12);
    assert.deepEqual(p.grid.flatMap((x, i) => (x ? [i] : [])), [...card.cells].sort((a, b) => a - b));
    assert.equal(p.bets.reduce((a, b) => a + b, 0), 6);
    assert.equal(p.bets.filter(Boolean).length, 2);
    assert.equal(p.wilds, 0);
    assert.deepEqual(p.lines, []);
  }
  for (const h of s.horses) assert.deepEqual([h.pos, h.place, h.owner], [0, null, null]);
  assert.deepEqual(s.cards, ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8"]);
});
test("starting cards never complete a row or column, and the grid holds each number twice", () => {
  for (const c of START_CARDS) {
    assert.equal(c.cells.length, 4);
    for (const cells of Object.values(LINES)) assert.equal(cells.filter((i) => c.cells.includes(i)).length, 1);
    assert.equal(c.bets.length, 2);
  }
  for (let n = 1; n <= 8; n++) assert.equal(GRID.filter((v) => v === n).length, 2);
});
test("horse sets: A, B, or a mix with one card per number", () => {
  assert.deepEqual(table(2, { set: "B" }).cards, ["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8"]);
  const mix = table(2, { set: "mix", seed: 5 }).cards;
  mix.forEach((c, i) => { assert.match(c, /^[AB]\d$/); assert.equal(CARDS[c].n, i + 1); });
  assert.ok(new Set(mix.map((c) => c[0])).size === 2, "this seed mixes both sets");
  for (const c of Object.values(CARDS)) assert.ok(["roll", "concession", "helmet", "jersey", "bet", "bought", "scoring"].includes(c.on));
  for (const set of ["A", "B"]) assert.equal(new Set(Object.values(CARDS).filter((c) => c.set === set).map((c) => c.on)).size, 7, `set ${set} uses every trigger`);
});

test("roll: only the active player; the rolled horse moves the movement die, then its bar moves one each in order", () => {
  const s = table(3);
  assert.throws(() => act(s, id(1), { type: "roll" }), /not your roll/);
  assert.throws(() => go(s, { kind: "helmet" }), /not your turn/);
  rollTo(s, 7, 3);
  assert.deepEqual(s.roll, { h: 7, m: 3 });
  assert.equal(s.horses[6].pos, 3);
  // Card 7 is printed with X on 1 and 3.
  assert.deepEqual(s.horses.map((h) => h.pos), [1, 0, 1, 0, 0, 0, 3, 0]);
  const moves = s.events.filter((e) => e.t === "move").map((e) => [e.n, e.why]);
  assert.deepEqual(moves, [[7, "die"], [1, "bar"], [3, "bar"]]);
  assert.equal(s.step, "act");
  assert.equal(s.turn, 0);
  assert.throws(() => act(s, id(0), { type: "roll" }), /have been rolled/);
});
test("actions go once each in seat order from the active player, then the dice pass left", () => {
  const s = table(3);
  s.active = s.turn = 1;
  rollTo(s, 4);
  assert.equal(s.turn, 1);
  assert.throws(() => act(s, id(2), { type: "act", kind: "helmet" }), /not your turn/);
  go(s, { kind: "helmet" });
  assert.equal(s.turn, 2);
  assert.throws(() => act(s, id(1), { type: "act", kind: "jersey" }), /not your turn/);
  go(s, { kind: "helmet" });
  assert.equal(s.turn, 0);
  go(s, { kind: "helmet" });
  assert.deepEqual([s.step, s.active, s.round], ["roll", 2, 2]);
  assert.equal(waitingSeat(s), 2);
  assert.equal(waitingOn(s), id(2));
});

test("the action is tied to the rolled number", () => {
  const s = table(2);
  rollTo(s, 5);
  go(s, { kind: "helmet", n: 2 });
  assert.equal(s.players[0].helmets[4], true, "the helmet goes on the rolled horse whatever number was sent");
  assert.equal(s.players[0].helmets[1], false);
});
test("concession marks one matching circle, and you pick which when both are open", () => {
  const s = table(2);
  blank(s, 0);
  rollTo(s, 3);
  assert.deepEqual(legal(s, 0).main.acts[3].concession, [1, 11]);
  assert.throws(() => go(s, { kind: "concession" }), /Pick which circle/);
  assert.throws(() => go(s, { kind: "concession", cell: 0 }), /Pick which circle/);
  go(s, { kind: "concession", cell: 11 });
  assert.equal(s.players[0].grid[11], true);
  assert.equal(s.players[0].grid[1], false);
  finishRound(s);
  s.active = s.turn = 0;
  rollTo(s, 3);
  go(s, { kind: "concession" });
  assert.equal(s.players[0].grid[1], true, "with one circle left it needs no pick");
  finishRound(s);
  s.active = s.turn = 0;
  rollTo(s, 3);
  assert.throws(() => go(s, { kind: "concession" }), /No open 3 circle/);
});
test("helmet and jersey mark once each; the jersey then marks an X on that card's bar", () => {
  const s = table(2);
  rollTo(s, 4);
  go(s, { kind: "jersey" });
  assert.equal(s.players[0].jerseys[3], true);
  assert.equal(s.turn, 0, "the turn waits for the X");
  assert.deepEqual(legal(s, 0).pending.options, [1, 3, 4, 6, 7, 8], "card 4 is printed with X on 2 and 5");
  assert.throws(() => pick(s, 2), /not one of the choices/);
  assert.throws(() => skip(s), /not optional/);
  assert.throws(() => go(s, { kind: "helmet" }), /Finish your current choice/);
  pick(s, 7);
  assert.equal(s.horses[3].bar[6], true);
  assert.equal(s.turn, 1);
  go(s, { kind: "helmet" });
  assert.equal(s.players[1].helmets[3], true);
  s.active = s.turn = 0;
  rollTo(s, 4);
  assert.throws(() => go(s, { kind: "jersey" }), /already have jersey 4/);
  assert.equal(s.horses[6].pos, 1, "the new X moves horse 7 when card 4 is rolled");
});
test("bet: $1 to $3, paid from money, added to any bet already there", () => {
  const s = table(2);
  blank(s, 0);
  rollTo(s, 6);
  assert.throws(() => go(s, { kind: "bet", amt: 4 }), /\$1, \$2 or \$3/);
  assert.throws(() => go(s, { kind: "bet" }), /\$1, \$2 or \$3/);
  go(s, { kind: "bet", amt: 3 });
  assert.deepEqual([s.players[0].money, s.players[0].bets[5]], [9, 3]);
  finishRound(s);
  s.active = s.turn = 0;
  rollTo(s, 6);
  go(s, { kind: "bet", amt: 2 });
  assert.deepEqual([s.players[0].money, s.players[0].bets[5]], [7, 5]);
  finishRound(s);
  s.active = s.turn = 0; s.players[0].money = 1;
  rollTo(s, 6);
  assert.deepEqual(legal(s, 0).main.acts[6].bet, [1]);
  assert.throws(() => go(s, { kind: "bet", amt: 2 }), /cannot afford/);
});
test("buy: pay the cost, own the horse; not if owned, finished or too dear", () => {
  const s = table(3);
  rollTo(s, 1);
  go(s, { kind: "buy" });
  assert.deepEqual([s.horses[0].owner, s.players[0].money], [0, 12 - COSTS[0]]);
  assert.throws(() => go(s, { kind: "buy" }), /already owned/);
  go(s, { kind: "helmet" }); go(s, { kind: "helmet" });
  s.active = s.turn = 0;
  rollTo(s, 2);
  assert.throws(() => go(s, { kind: "buy" }), /cannot afford/);
  go(s, { kind: "helmet" });
  s.horses[1].place = 1; s.horses[1].pos = TRACK; s.finish = [2];
  assert.throws(() => go(s, { kind: "buy" }), /has finished/);
});

test("wild: mark one of three to act on any other number", () => {
  const s = table(2);
  rollTo(s, 5);
  assert.throws(() => go(s, { kind: "helmet", wild: true, n: 5 }), /other than the one rolled/);
  assert.throws(() => go(s, { kind: "helmet", wild: true, n: 9 }), /Pick a horse number/);
  go(s, { kind: "helmet", wild: true, n: 2 });
  assert.deepEqual([s.players[0].helmets[1], s.players[0].helmets[4], s.players[0].wilds], [true, false, 1]);
  finishRound(s);
  s.players[0].wilds = 3; s.active = s.turn = 0;
  rollTo(s, 5);
  assert.throws(() => go(s, { kind: "helmet", wild: true, n: 3 }), /All three/);
  assert.equal(legal(s, 0).main.wild, false);
  assert.deepEqual(Object.keys(legal(s, 0).main.acts), ["5"]);
});
test("a failed wild action does not spend the wild", () => {
  const s = table(2);
  rollTo(s, 5);
  s.players[0].helmets[1] = true;
  assert.throws(() => go(s, { kind: "helmet", wild: true, n: 2 }), /already have helmet 2/);
  assert.equal(s.players[0].wilds, 0);
});
test("getting stuck: erase a wild mark only when the rolled number gives no action; pass only with nothing at all", () => {
  const s = table(2);
  rollTo(s, 5);
  assert.throws(() => go(s, { kind: "unwild" }), /no marked wild/);
  s.players[0].wilds = 2;
  assert.throws(() => go(s, { kind: "unwild" }), /only erase a wild when/);
  assert.throws(() => go(s, { kind: "pass" }), /still have an action/);
  // Stuck on 5: helmet and jersey taken, both circles marked, no money, horse owned.
  const p = s.players[0];
  p.helmets[4] = p.jerseys[4] = true; p.grid[2] = p.grid[15] = true; p.money = 0; s.horses[4].owner = 1;
  const L = legal(s, 0).main;
  assert.deepEqual([L.unwild, L.pass, L.wild], [true, false, true]);
  go(s, { kind: "unwild" });
  assert.equal(p.wilds, 1);
  assert.equal(s.turn, 1, "erasing a wild is the whole turn");
});
test("pass is only legal when no number gives any action and no wild is marked", () => {
  const s = table(2);
  rollTo(s, 5);
  const p = s.players[0];
  p.helmets.fill(true); p.jerseys.fill(true); p.grid.fill(true); p.money = 0;
  const L = legal(s, 0).main;
  assert.deepEqual([L.unwild, L.pass, L.wild], [false, true, false]);
  go(s, { kind: "pass" });
  assert.equal(s.turn, 1);
});

test("No Bet line: no bets past it without that horse's helmet, never on a finished horse", () => {
  const s = table(2);
  s.horses[2].pos = NOBET - 1;
  rollTo(s, 3, 1);
  assert.equal(s.horses[2].pos, NOBET);
  assert.throws(() => go(s, { kind: "bet", amt: 1 }), /past the No Bet line/);
  s.players[0].helmets[2] = true;
  go(s, { kind: "bet", amt: 1 });
  assert.equal(s.players[0].bets[2] >= 1, true);
  go(s, { kind: "helmet" });
  s.active = s.turn = 0;
  s.horses[2].pos = TRACK - 1;
  rollTo(s, 3, 1);
  assert.equal(s.horses[2].place, 1);
  assert.throws(() => go(s, { kind: "bet", amt: 1 }), /has finished/);
  assert.deepEqual(legal(s, 0).main.acts[3].bet, []);
});

test("completing a row gives one bonus, picked from those not yet used", () => {
  const s = table(2);
  blank(s, 0);
  Object.assign(s.players[0].grid, { 0: true, 1: true, 2: true });
  rollTo(s, 6);
  go(s, { kind: "concession", cell: 3 });
  assert.deepEqual(s.players[0].lines, ["r0"]);
  assert.equal(legal(s, 0).pending.k, "bonus");
  assert.equal(legal(s, 0).pending.options.length, BONUSES.length);
  assert.throws(() => pick(s, "nope"), /not one of the choices/);
  pick(s, "cash1");
  assert.equal(s.players[0].money, 19);
  assert.equal(s.turn, 1);
  assert.deepEqual(s.players[0].bonuses, ["cash1"]);
});
test("a row and a column completed together give two bonuses, and a used bonus is gone", () => {
  const s = table(2);
  blank(s, 0);
  for (const i of [0, 1, 2, 7, 11, 15]) s.players[0].grid[i] = true;
  s.players[0].bonuses = ["cash1"];
  rollTo(s, 6);
  go(s, { kind: "concession", cell: 3 });
  assert.deepEqual(s.players[0].lines.sort(), ["c3", "r0"]);
  assert.equal(s.pending.length, 2);
  assert.ok(!legal(s, 0).pending.options.includes("cash1"));
  pick(s, "cash2");
  assert.equal(s.turn, 0, "the second bonus is still owed");
  assert.throws(() => pick(s, "cash2"), /not one of the choices/);
  pick(s, "cash3");
  assert.equal(s.players[0].money, 26);
  assert.equal(s.turn, 1);
});
test("diagonals are not lines", () => {
  const s = table(2);
  blank(s, 0);
  for (const i of [0, 5, 10]) s.players[0].grid[i] = true;
  rollTo(s, 5);
  go(s, { kind: "concession", cell: 15 });
  assert.deepEqual(s.players[0].lines, []);
  assert.equal(s.turn, 1);
});
function bonusTable(bonus) {
  const s = table(2);
  blank(s, 0);
  Object.assign(s.players[0].grid, { 0: true, 1: true, 2: true });
  s.horses.forEach((h, i) => { h.pos = 5 + i; });
  rollTo(s, 6, 1);
  go(s, { kind: "concession", cell: 3 });
  pick(s, bonus);
  return s;
}
test("bonus: move two different horses back 2", () => {
  const s = bonusTable("back22");
  const before = s.horses.map((h) => h.pos);
  pick(s, 8);
  assert.deepEqual(legal(s, 0).pending.options, [1, 2, 3, 4, 5, 6, 7], "the second horse must be a different one");
  pick(s, 1);
  assert.deepEqual([s.horses[7].pos, s.horses[0].pos], [before[7] - 2, before[0] - 2]);
  assert.equal(s.turn, 1);
});
test("bonus: move one horse back 3, one forward 3, two forward 2", () => {
  let s = bonusTable("back3");
  let was = s.horses[4].pos; pick(s, 5);
  assert.equal(s.horses[4].pos, was - 3);
  s = bonusTable("fwd3");
  was = s.horses[4].pos; pick(s, 5);
  assert.equal(s.horses[4].pos, was + 3);
  s = bonusTable("fwd22");
  was = [s.horses[0].pos, s.horses[1].pos]; pick(s, 1); pick(s, 2);
  assert.deepEqual([s.horses[0].pos, s.horses[1].pos], [was[0] + 2, was[1] + 2]);
  assert.equal(s.turn, 1);
});
test("bonus: free $3 bet costs nothing but obeys the No Bet line", () => {
  const s = table(2);
  blank(s, 0);
  Object.assign(s.players[0].grid, { 0: true, 1: true, 2: true });
  s.horses[0].pos = NOBET; s.horses[1].pos = NOBET; s.players[0].helmets[1] = true;
  s.horses[2].place = 1; s.horses[2].pos = TRACK; s.finish = [3];
  rollTo(s, 6);
  go(s, { kind: "concession", cell: 3 });
  pick(s, "freebet");
  assert.deepEqual(legal(s, 0).pending.options, [2, 4, 5, 6, 7, 8], "not 1 (past the line, no helmet), not 3 (finished)");
  pick(s, 2);
  assert.deepEqual([s.players[0].bets[1], s.players[0].money], [3, 12]);
});
test("bonus: helmet and jersey for any horse, the jersey with its X", () => {
  let s = bonusTable("helmet");
  pick(s, 8);
  assert.equal(s.players[0].helmets[7], true);
  assert.equal(s.turn, 1);
  s = bonusTable("jersey");
  pick(s, 2);
  assert.equal(s.players[0].jerseys[1], true);
  assert.equal(legal(s, 0).pending.k, "bar");
  assert.equal(legal(s, 0).pending.card, 2);
  pick(s, 8);
  assert.equal(s.horses[1].bar[7], true);
  assert.equal(s.turn, 1);
});
test("bonus: take any unowned, unfinished horse for free", () => {
  const s = table(2);
  blank(s, 0);
  Object.assign(s.players[0].grid, { 0: true, 1: true, 2: true });
  s.horses[0].owner = 1; s.horses[1].place = 1; s.horses[1].pos = TRACK; s.finish = [2];
  rollTo(s, 6);
  go(s, { kind: "concession", cell: 3 });
  pick(s, "horse");
  assert.deepEqual(legal(s, 0).pending.options, [3, 4, 5, 6, 7, 8]);
  pick(s, 3);
  assert.deepEqual([s.horses[2].owner, s.players[0].money], [0, 12]);
});
test("a bonus with nothing to choose from is dropped", () => {
  const s = table(2);
  blank(s, 0);
  Object.assign(s.players[0].grid, { 0: true, 1: true, 2: true });
  s.horses.forEach((h) => { h.owner = 1; });
  rollTo(s, 6);
  go(s, { kind: "concession", cell: 3 });
  pick(s, "horse");
  assert.equal(s.turn, 1);
  assert.deepEqual(s.players[0].bonuses, ["horse"]);
});

test("finish: the die carries a horse over the line into the next place", () => {
  const s = table(2);
  s.horses[7].pos = TRACK - 2;
  rollTo(s, 8, 3);
  assert.deepEqual([s.horses[7].pos, s.horses[7].place], [TRACK, 1]);
  assert.deepEqual(s.finish, [8]);
  assert.deepEqual(last(s, "finish"), { seq: last(s, "finish").seq, t: "finish", n: 8, place: 1 });
});
test("finish: secondary movement also crosses the line, lowest bar number first", () => {
  const s = table(2);
  s.horses[0].pos = TRACK - 1; s.horses[2].pos = TRACK - 1;
  rollTo(s, 7, 1);
  assert.deepEqual(s.finish, [1, 3]);
  assert.deepEqual([s.horses[0].place, s.horses[2].place], [1, 2]);
});
test("finish: bonus movement stops on the last space", () => {
  const s = bonusTable("fwd3");
  s.horses[4].pos = TRACK - 2;
  pick(s, 5);
  assert.deepEqual([s.horses[4].pos, s.horses[4].place], [TRACK - 1, null]);
  assert.deepEqual(s.finish, []);
});
test("finish: only three horses finish; a fourth stops on the last space", () => {
  const s = table(2);
  [0, 1, 2].forEach((i, k) => { s.horses[i].pos = TRACK; s.horses[i].place = k + 1; });
  s.finish = [1, 2, 3];
  s.horses[3].pos = TRACK - 2;
  rollTo(s, 4, 3);
  assert.deepEqual([s.horses[3].pos, s.horses[3].place], [TRACK - 1, null]);
  assert.deepEqual(s.finish, [1, 2, 3]);
});
test("finish: the third place taken by the die leaves a bar horse short of the line", () => {
  const s = table(2);
  [3, 4].forEach((i, k) => { s.horses[i].pos = TRACK; s.horses[i].place = k + 1; });
  s.finish = [4, 5];
  s.horses[6].pos = TRACK - 1; s.horses[0].pos = TRACK - 1;
  rollTo(s, 7, 1);
  assert.deepEqual(s.finish, [4, 5, 7]);
  assert.deepEqual([s.horses[0].pos, s.horses[0].place], [TRACK - 1, null]);
});
test("a finished horse does not move when rolled, but its bar still does", () => {
  const s = table(2);
  s.horses[6].pos = TRACK; s.horses[6].place = 1; s.finish = [7];
  rollTo(s, 7, 3);
  assert.equal(s.horses[6].pos, TRACK);
  assert.deepEqual([s.horses[0].pos, s.horses[2].pos], [1, 1]);
});
test("no horse moves back behind the start, and finished horses cannot be chosen", () => {
  const s = bonusTable("back3");
  s.horses[0].pos = 1;
  s.horses[1].pos = TRACK; s.horses[1].place = 1; s.finish = [2];
  assert.ok(!legal(s, 0).pending.options.includes(2));
  pick(s, 1);
  assert.equal(s.horses[0].pos, 0);
});

test("the race ends after the round in which the third horse finishes, then scores", () => {
  const s = table(3);
  [0, 1].forEach((i, k) => { s.horses[i].pos = TRACK; s.horses[i].place = k + 1; });
  s.finish = [1, 2];
  s.horses[7].pos = TRACK - 1;
  rollTo(s, 8, 1);
  assert.deepEqual(s.finish, [1, 2, 8]);
  assert.equal(s.phase, "play", "the round is played out");
  go(s, { kind: "helmet" }); go(s, { kind: "helmet" });
  assert.equal(s.phase, "play");
  go(s, { kind: "helmet" });
  assert.equal(s.phase, "over");
  assert.equal(s.result.rows.length, 3);
  assert.throws(() => act(s, id(0), { type: "roll" }), /No race is running/);
});
test("scoring: purses, bets at the odds for the place, 1x past the No Bet line, jockey sets, money", () => {
  const s = table(2);
  blank(s, 0); blank(s, 1);
  const p = s.players[0];
  [[6, 1], [0, 2], [3, 3]].forEach(([i, place]) => { s.horses[i].pos = TRACK; s.horses[i].place = place; });
  s.finish = [7, 1, 4];
  s.horses[4].pos = NOBET; s.horses[5].pos = NOBET - 1;
  s.horses[6].owner = 0; s.horses[3].owner = 0; s.horses[0].owner = 1;
  Object.assign(p.bets, { 6: 2, 0: 3, 3: 1, 4: 4, 5: 5 });
  p.helmets[1] = p.jerseys[1] = true; p.helmets[2] = p.jerseys[2] = true; p.helmets[7] = true;
  p.money = 4;
  const r = scoreSeat(s, 0);
  assert.equal(r.purse, PURSE[0] + PURSE[2]);
  assert.equal(r.bets, 2 * ODDS[6][0] + 3 * ODDS[0][1] + 1 * ODDS[3][2] + 4 * 1 + 5 * 0);
  assert.equal(r.sets, 10);
  // Horse 7 is Marmalade Express in set A: $1 for each helmet marked.
  assert.equal(r.bonus, 3);
  assert.equal(r.total, 50 + 38 + 10 + 4 + 3);
  assert.equal(scoreSeat(s, 1).purse, PURSE[1]);
});
test("ties share the win", () => {
  const s = table(2);
  blank(s, 0); blank(s, 1);
  [0, 1].forEach((i, k) => { s.horses[i].pos = TRACK; s.horses[i].place = k + 1; });
  s.finish = [1, 2];
  s.horses[7].pos = TRACK - 1;
  rollTo(s, 8, 1);
  s.players[0].helmets[7] = s.players[1].helmets[7] = false;
  go(s, { kind: "helmet" }); go(s, { kind: "helmet" });
  assert.equal(s.phase, "over");
  assert.deepEqual(s.result.winners, [0, 1]);
});

// ---------- horse abilities ----------
function owning(set, n, seat = 0) {
  const s = table(2, { set });
  blank(s, 0); blank(s, 1);
  s.horses[n - 1].owner = seat;
  return s;
}
test("A1 Biscuit Thunder: $2 at the start of the owner's turn when the die shows 1, never from a wild", () => {
  const s = owning("A", 1, 1);
  rollTo(s, 1);
  assert.equal(s.players[1].money, 12);
  go(s, { kind: "helmet" });
  assert.equal(s.players[1].money, 14, "paid when the owner's turn starts");
  go(s, { kind: "helmet" });
  s.active = s.turn = 1;
  rollTo(s, 4);
  go(s, { kind: "jersey", wild: true, n: 1 });
  assert.equal(s.players[1].money, 14, "a wild 1 does not trigger it");
});
test("abilities only apply while the horse is owned, and only for its owner", () => {
  const s = table(2);
  rollTo(s, 1);
  go(s, { kind: "helmet" }); go(s, { kind: "helmet" });
  assert.deepEqual(s.players.map((p) => p.money), [12, 12]);
});
test("A2 Lady Longshot: the owner's $3 bets cost $2", () => {
  const s = owning("A", 2);
  rollTo(s, 5);
  assert.throws(() => go(s, { kind: "bet", amt: 4 }));
  go(s, { kind: "bet", amt: 3 });
  assert.deepEqual([s.players[0].money, s.players[0].bets[4]], [10, 3]);
  go(s, { kind: "bet", amt: 3 });
  assert.equal(s.players[1].money, 9);
});
test("A3 Blue Bayou Betty: after a jersey the owner may move one horse forward 1", () => {
  const s = owning("A", 3);
  rollTo(s, 4);
  go(s, { kind: "jersey" });
  pick(s, 1);
  assert.equal(legal(s, 0).pending.src, "A3");
  assert.equal(legal(s, 0).pending.optional, true);
  pick(s, 8);
  assert.equal(s.horses[7].pos, 1);
  assert.equal(s.turn, 1);
});
test("A3: the move is optional and cannot cross the line", () => {
  let s = owning("A", 3);
  rollTo(s, 4);
  go(s, { kind: "jersey" }); pick(s, 1); skip(s);
  assert.equal(s.turn, 1);
  s = owning("A", 3);
  s.horses[7].pos = TRACK - 1;
  rollTo(s, 4);
  go(s, { kind: "jersey" }); pick(s, 1); pick(s, 8);
  assert.deepEqual([s.horses[7].pos, s.horses[7].place], [TRACK - 1, null]);
});
test("A4 Pink Lemonade: $1 for each concession action", () => {
  const s = owning("A", 4);
  rollTo(s, 3);
  go(s, { kind: "concession", cell: 1 });
  assert.equal(s.players[0].money, 13);
});
test("A5 Clover Comet: a free $3 bet when bought, whether paid for or taken free", () => {
  const s = table(2);
  blank(s, 0);
  rollTo(s, 5);
  go(s, { kind: "buy" });
  assert.equal(legal(s, 0).pending.k, "freebet");
  pick(s, 8);
  assert.deepEqual([s.players[0].bets[7], s.players[0].money], [3, 12 - COSTS[4]]);
});
test("A6 Tidal Tuesday: a helmet also places a free $1 bet on that horse, unless it has finished", () => {
  const s = owning("A", 6);
  s.horses[2].pos = NOBET;
  rollTo(s, 4, 1);
  go(s, { kind: "helmet" });
  assert.equal(s.players[0].bets[3], 1);
  go(s, { kind: "helmet" });
  s.active = s.turn = 0;
  s.horses[2].pos = TRACK; s.horses[2].place = 1; s.finish = [3];
  rollTo(s, 3);
  go(s, { kind: "helmet" });
  assert.equal(s.players[0].bets[2], 0);
});
test("A8 Velvet Rumor: on a rolled 8 the owner may move one horse back 2 before acting", () => {
  const s = owning("A", 8);
  s.horses[0].pos = 6;
  rollTo(s, 8);
  assert.equal(legal(s, 0).pending.src, "A8");
  assert.throws(() => go(s, { kind: "helmet" }), /Finish your current choice/);
  pick(s, 1);
  assert.equal(s.horses[0].pos, 4);
  assert.ok(legal(s, 0).main, "then the normal action");
});
test("B1 Copper Kettle: $5 at scoring with bets on four or more horses", () => {
  const s = owning("B", 1);
  Object.assign(s.players[0].bets, { 0: 1, 1: 1, 2: 1 });
  assert.equal(scoreSeat(s, 0).bonus, 0);
  s.players[0].bets[3] = 1;
  assert.equal(scoreSeat(s, 0).bonus, 5);
  assert.equal(scoreSeat(s, 1).bonus, 0);
});
test("B2 Sunday Driver: on a rolled 2 the owner may mark any concession circle, and a line it completes pays a bonus", () => {
  const s = owning("B", 2);
  Object.assign(s.players[0].grid, { 0: true, 1: true, 2: true });
  rollTo(s, 2);
  assert.equal(legal(s, 0).pending.k, "cell");
  pick(s, 3);
  assert.equal(legal(s, 0).pending.k, "bonus");
  pick(s, "cash1");
  assert.equal(s.players[0].money, 19);
  assert.ok(legal(s, 0).main);
});
test("B3 Paper Tiger: a jersey action for any horse when bought", () => {
  const s = table(2, { set: "B" });
  blank(s, 0);
  rollTo(s, 3);
  go(s, { kind: "buy" });
  assert.equal(legal(s, 0).pending.k, "jersey");
  pick(s, 7);
  assert.equal(s.players[0].jerseys[6], true);
  assert.deepEqual([legal(s, 0).pending.k, legal(s, 0).pending.card], ["bar", 7]);
  pick(s, 2);
  assert.equal(s.horses[6].bar[1], true);
  assert.equal(s.turn, 1);
});
test("B4 Midnight Snack: $3 for each line a concession action completes", () => {
  const s = owning("B", 4);
  for (const i of [0, 1, 2, 7, 11, 15]) s.players[0].grid[i] = true;
  rollTo(s, 6);
  go(s, { kind: "concession", cell: 3 });
  assert.equal(s.players[0].money, 18);
});
test("B5 Gravy Train: after a bet the owner may move that horse forward 1", () => {
  const s = owning("B", 5);
  rollTo(s, 4);
  go(s, { kind: "bet", amt: 1 });
  assert.deepEqual(legal(s, 0).pending.options, [4]);
  pick(s, 4);
  assert.equal(s.horses[3].pos, 2);
});
test("B6 Second Wind: $2 for each helmet action, including a bonus helmet", () => {
  const s = owning("B", 6);
  Object.assign(s.players[0].grid, { 0: true, 1: true, 2: true });
  rollTo(s, 6);
  go(s, { kind: "concession", cell: 3 });
  pick(s, "helmet"); pick(s, 1);
  assert.equal(s.players[0].money, 14);
});
test("B7 Loose Change: a free $2 bet on a rolled 7", () => {
  const s = owning("B", 7);
  rollTo(s, 7);
  pick(s, 2);
  assert.deepEqual([s.players[0].bets[1], s.players[0].money], [2, 12]);
});
test("B8 Dark Horse Dan: a jersey marks a second X on that card", () => {
  const s = owning("B", 8);
  rollTo(s, 4);
  go(s, { kind: "jersey" });
  pick(s, 1);
  assert.equal(legal(s, 0).pending.src, "B8");
  assert.ok(!legal(s, 0).pending.options.includes(1));
  pick(s, 3);
  assert.deepEqual([s.horses[3].bar[0], s.horses[3].bar[2]], [true, true]);
  assert.equal(s.turn, 1);
});

// ---------- table ----------
test("lobby: two to eight players, unique names, bots, removal, host-only controls", () => {
  const s = createRoom("ABCD", "Ann", "a");
  assert.throws(() => act(s, "a", { type: "start" }), /needs 2 to 8/);
  join(s, "Bo", "b");
  assert.throws(() => join(s, "ann", "c"), /taken/);
  assert.throws(() => act(s, "b", { type: "start" }), /Only the host/);
  assert.throws(() => act(s, "b", { type: "addBot" }), /Only the host/);
  for (let i = 0; i < 6; i++) act(s, "a", { type: "addBot" }, seeded(i));
  assert.equal(s.players.length, MAX_PLAYERS);
  assert.equal(new Set(s.players.map((p) => p.name)).size, 8);
  assert.equal(new Set(s.players.map((p) => p.id)).size, 8);
  assert.throws(() => act(s, "a", { type: "addBot" }), /full/);
  assert.throws(() => join(s, "Late", "z"), /full/);
  act(s, "a", { type: "kick", seat: 7 });
  assert.equal(s.players.length, 7);
  assert.throws(() => act(s, "a", { type: "kick", seat: 0 }), /another player/);
  assert.throws(() => act(s, "a", { type: "options", set: "Z" }), /Unknown horse set/);
  act(s, "a", { type: "start" }, seeded(3));
  assert.throws(() => join(s, "Late", "z"), /race is running/);
  assert.throws(() => act(s, "a", { type: "kick", seat: 1 }), /between races/);
  assert.throws(() => act(s, "a", { type: "options", set: "B" }), /fixed during/);
  assert.throws(() => act(s, "nobody", { type: "roll" }), /not at this table/);
  assert.throws(() => act(s, "a", { type: "dance" }), /Unknown action/);
});
test("rematch deals a fresh race and moves the first roll one seat left", () => {
  const s = table(3);
  const first = s.starter;
  s.phase = "over";
  s.players[0].wilds = 2; s.horses[0].owner = 1;
  act(s, id(0), { type: "start" }, seeded(9));
  assert.equal(s.active, (first + 1) % 3);
  assert.deepEqual([s.games, s.round, s.players[0].wilds, s.horses[0].owner, s.players[0].money], [2, 1, 0, null, 12]);
});
test("the host can hand an absent seat to a bot, and bots are flagged as to move", () => {
  const s = table(2);
  assert.equal(botToMove(s), false);
  assert.throws(() => act(s, id(1), { type: "away", seat: 0, on: true }), /Only the host/);
  act(s, id(0), { type: "away", seat: 1, on: true });
  rollTo(s, 4);
  go(s, { kind: "helmet" });
  assert.equal(botToMove(s), true);
  act(s, id(0), { type: "away", seat: 1, on: false });
  assert.equal(botToMove(s), false);
});
test("view: boards are public, ids are not, and only the seat to move is told what it can do", () => {
  const s = table(3);
  const raw = JSON.stringify(view(s, id(1), [id(0)]));
  for (let i = 0; i < 3; i++) assert.ok(!raw.includes(`"${id(i)}"`), "no seat ids in a view");
  assert.ok(view(s, id(0)).legal.roll);
  assert.equal(view(s, id(1)).legal, null);
  rollTo(s, 4);
  const v0 = view(s, id(0)), v1 = view(s, id(1));
  assert.ok(v0.legal.main);
  assert.equal(v1.legal, null);
  assert.equal(v1.players[0].money, 12);
  assert.deepEqual(v1.players[0].grid, s.players[0].grid);
  assert.deepEqual(botMove(v0, v0.you, seeded(4)), botMove(s, 0, seeded(4)), "a bot reads the view as it reads the state");
  assert.equal(view(s, "stranger").you, -1);
});

function check(s) {
  assert.ok(s.finish.length <= 3);
  assert.equal(new Set(s.finish).size, s.finish.length);
  s.horses.forEach((h, i) => {
    assert.ok(Number.isInteger(h.pos) && h.pos >= 0 && h.pos <= TRACK, "position on the track");
    assert.equal(h.pos === TRACK, h.place != null, "on the line exactly when placed");
    if (h.place) assert.equal(s.finish[h.place - 1], i + 1);
  });
  s.players.forEach((p, i) => {
    assert.ok(Number.isInteger(p.money) && p.money >= 0, "money never goes negative");
    assert.ok(p.wilds >= 0 && p.wilds <= 3);
    assert.ok(p.bets.every((b) => Number.isInteger(b) && b >= 0));
    const full = Object.entries(LINES).filter(([, c]) => c.every((k) => p.grid[k])).map(([k]) => k).sort();
    assert.deepEqual([...p.lines].sort(), full, "every completed line is recorded once");
    assert.equal(new Set(p.bonuses).size, p.bonuses.length);
    const owed = s.turn === i && s.phase === "play" ? s.pending.filter((x) => x.k === "bonus").length : 0;
    assert.ok(p.bonuses.length + owed <= p.lines.length, "never more bonuses than lines");
  });
}
test("300 random races play to the end with no illegal state", () => {
  const stats = { rounds: 0, events: new Set(), kinds: new Set(), over: 0 };
  for (let g = 0; g < 300; g++) {
    const rng = seeded(g * 31 + 7), n = 2 + (g % 7), s = createRoom("ABCD", "P0", id(0));
    for (let i = 1; i < n; i++) join(s, "P" + i, id(i));
    act(s, id(0), { type: "options", set: ["A", "B", "mix"][g % 3] });
    act(s, id(0), { type: "start" }, rng);
    let steps = 0, roundActs = 0, lastRound = 1;
    while (s.phase === "play") {
      assert.ok(++steps < 6000, "the race ends");
      const seat = waitingSeat(s), L = legal(s, seat);
      assert.ok(L, "someone can always move");
      // Mostly the bot, sometimes any legal move at random so odd lines get played too.
      let a = botMove(s, seat, rng);
      if (rng() < 0.25) a = randomMove(L, rng) ?? a;
      const before = s.finish.length, wasRound = s.round;
      act(s, s.players[seat].id, a, rng);
      if (a.type === "act") { stats.kinds.add(a.kind); roundActs++; }
      if (s.round !== wasRound || s.phase === "over") { assert.equal(roundActs, n, "everyone acted once this round"); roundActs = 0; lastRound = s.round; }
      assert.ok(before < 3 || s.finish.length === 3);
      check(s);
    }
    for (const e of s.events) stats.events.add(e.t);
    assert.equal(s.finish.length, 3, "three horses finished");
    assert.equal(s.result.rows.length, n);
    const top = Math.max(...s.result.rows.map((r) => r.total));
    assert.deepEqual(s.result.winners, s.result.rows.filter((r) => r.total === top).map((r) => r.seat));
    for (const r of s.result.rows) assert.equal(r.total, r.purse + r.bets + r.sets + r.money + r.bonus);
    stats.rounds += lastRound; stats.over++;
  }
  assert.equal(stats.over, 300);
  for (const k of ["concession", "helmet", "jersey", "bet", "buy", "unwild"]) assert.ok(stats.kinds.has(k), `bots used ${k}`);
});
function randomMove(L, rng) {
  const any = (a) => a[Math.floor(rng() * a.length)];
  if (L.roll) return { type: "roll" };
  if (L.pending) return L.pending.optional && rng() < 0.3 ? { type: "choose", skip: true } : { type: "choose", value: any(L.pending.options) };
  const all = [];
  for (const [key, o] of Object.entries(L.main.acts)) {
    const n = Number(key), wild = n !== L.main.rolled;
    for (const cell of o.concession) all.push({ kind: "concession", cell, n, wild });
    if (o.helmet) all.push({ kind: "helmet", n, wild });
    if (o.jersey) all.push({ kind: "jersey", n, wild });
    for (const amt of o.bet) all.push({ kind: "bet", amt, n, wild });
    if (o.buy) all.push({ kind: "buy", n, wild });
  }
  if (L.main.unwild) all.push({ kind: "unwild" });
  if (L.main.pass) all.push({ kind: "pass" });
  return all.length ? { type: "act", ...any(all) } : null;
}
