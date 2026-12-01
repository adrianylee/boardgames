import test from "node:test";
import assert from "node:assert/strict";
import {
  createRoom, join, act, view, legal, botMove, waitingSeat, waitingOn, botToMove, scoreSeat,
  upgrade, TRACK, NOBET, GRID, LINES, BONUSES, START_CARDS, CARDS, SETS, EVENTS, BARS, COSTS, ODDS, PURSE, MAX_PLAYERS,
  SET_CHOICES, EVENT_CHOICES, IMPLEMENTED, result,
} from "../src/engine.js";

function seeded(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// An rng that makes the next roll come up horse `h`, movement `m`.
const dice = (h, m) => { const q = [(h - 0.5) / 8, (m - 0.5) / 3]; return () => q.shift() ?? 0.5; };
const id = (i) => "p" + i;
// The rule tests run with the At Scoring cards, whose abilities do nothing until the race is counted.
function table(n = 3, { set = "scoring", event = "off", seed = 1 } = {}) {
  const s = createRoom("ABCD", "P0", id(0));
  for (let i = 1; i < n; i++) join(s, "P" + i, id(i));
  act(s, id(0), { type: "options", set, event });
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
  assert.deepEqual(s.cards, ["scoring1", "scoring2", "scoring3", "scoring4", "scoring5", "scoring6", "scoring7", "scoring8"]);
});
test("starting cards never complete a row or column, and the grid holds each number twice", () => {
  for (const c of START_CARDS) {
    assert.equal(c.cells.length, 4);
    for (const cells of Object.values(LINES)) assert.equal(cells.filter((i) => c.cells.includes(i)).length, 1);
    assert.equal(c.bets.length, 2);
  }
  for (let n = 1; n <= 8; n++) assert.equal(GRID.filter((v) => v === n).length, 2);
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
  assert.deepEqual(legal(s, 0).pending.options, [1, 3, 4, 5, 6, 7, 8], "card 4 is printed with X on 2");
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
  assert.equal(r.bonus, 0);
  assert.equal(r.total, 50 + 38 + 10 + 4);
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

// ---------- horse cards ----------
const tested = new Set();
// One focused test per printed card. A few cards are printed in two sets, and each printing is tested.
function card(ids, title, fn) {
  for (const c of [].concat(ids)) { tested.add(c); test(`${c} ${CARDS[c].name}: ${title}`, () => fn(c)); }
}
// A two-seat race in the card's own set with both boards wiped and the card's horse owned by `seat`.
function owning(cid, seat = 0) {
  const s = table(2, { set: CARDS[cid].set });
  blank(s, 0); blank(s, 1);
  s.horses[CARDS[cid].n - 1].owner = seat;
  return s;
}
const selling = (cid) => { const s = owning(cid); s.horses[CARDS[cid].n - 1].owner = null; return s; };
// With these marked, circle 3 (a 6) completes row r0 or column c3.
const rowReady = (s) => Object.assign(s.players[0].grid, { 0: true, 1: true, 2: true });
const colReady = (s) => Object.assign(s.players[0].grid, { 7: true, 11: true, 15: true });
const closeLine = (s) => { rollTo(s, 6); go(s, { kind: "concession", cell: 3 }); };
const pend = (s) => legal(s, s.turn).pending;
const again = (s) => { s.active = s.turn = 0; };
const finished = (s, n, place) => { s.horses[n - 1].pos = TRACK; s.horses[n - 1].place = place; s.finish[place - 1] = n; };
// Abilities are optional: a move the card makes on one horse is offered for that horse alone, with "No thanks".
const offered = (s, n) => assert.deepEqual([pend(s).k, pend(s).only, pend(s).optional], ["move", [n], true]);
const barX = (s) => pick(s, pend(s).options.at(-1));

card("apple1", "a completed column lets the owner mark any coin, a row does not", (c) => {
  let s = owning(c); colReady(s); closeLine(s);
  pick(s, "cash1");
  assert.deepEqual([pend(s).k, pend(s).src], ["cell", c]);
  pick(s, 0);
  assert.equal(s.players[0].grid[0], true);
  assert.equal(s.turn, 1);
  s = owning(c); rowReady(s); closeLine(s); pick(s, "cash1");
  assert.equal(s.turn, 1, "a row gives the bonus alone");
});
card("apple2", "$2 at the start of the owner's turn when 2 is rolled", (c) => {
  const s = owning(c);
  rollTo(s, 2);
  assert.equal(s.players[0].money, 14);
  go(s, { kind: "helmet" }); go(s, { kind: "helmet" });
  assert.equal(s.players[1].money, 12);
  again(s); rollTo(s, 3);
  assert.equal(s.players[0].money, 14, "nothing on another number");
});
card("apple3", "the concession action may mark a coin one number off", (c) => {
  const s = owning(c);
  rollTo(s, 4);
  assert.deepEqual(legal(s, 0).main.acts[4].concession, [1, 2, 4, 11, 14, 15], "the 3s, 4s and 5s");
  go(s, { kind: "concession", cell: 2 });
  assert.equal(s.players[0].grid[2], true);
  assert.deepEqual(legal(s, 1).main.acts[4].concession, [4, 14], "only the owner");
});
card("apple4", "a bet on a horse you have no bet on is free", (c) => {
  const s = owning(c);
  s.players[0].money = 0;
  rollTo(s, 6);
  assert.deepEqual(legal(s, 0).main.acts[6].bet, [1, 2, 3]);
  go(s, { kind: "bet", amt: 3 });
  assert.deepEqual([s.players[0].money, s.players[0].bets[5]], [0, 3]);
  go(s, { kind: "helmet" });
  again(s); rollTo(s, 6);
  assert.deepEqual(legal(s, 0).main.acts[6].bet, [], "the next bet on that horse is paid for");
});
card("apple5", "a completed row moves any horse back 1", (c) => {
  const s = owning(c); rowReady(s);
  s.horses.forEach((h) => { h.pos = 5; });
  closeLine(s); pick(s, "cash1");
  assert.deepEqual([pend(s).k, pend(s).d, !!pend(s).optional], ["move", -1, true]);
  pick(s, 4);
  assert.equal(s.horses[3].pos, 4);
});
card("apple6", "when bought, mark one coin, helmet or jersey", (c) => {
  const s = selling(c);
  rollTo(s, 6); go(s, { kind: "buy" });
  assert.deepEqual(pend(s).options, ["cell", "helmet", "jersey"]);
  assert.equal(pend(s).optional, true);
  const seq = s.seq;
  pick(s, "helmet");
  assert.ok(s.seq > seq, "the answer is an event, so socket clients see the next prompt");
  assert.equal(pend(s).k, "helmet");
  pick(s, 2);
  assert.equal(s.players[0].helmets[1], true);
  assert.equal(s.turn, 1);
});
card("apple7", "$2 at scoring for each horse you have a bet on", (c) => {
  const s = owning(c);
  Object.assign(s.players[0].bets, { 0: 1, 3: 2, 6: 3 });
  assert.equal(scoreSeat(s, 0).bonus, 6);
  assert.equal(scoreSeat(s, 1).bonus, 0);
});
card("apple8", "her helmet moves any horse forward 1", (c) => {
  let s = owning(c);
  s.horses.forEach((h) => { h.pos = 5; });
  rollTo(s, 8); go(s, { kind: "helmet" });
  assert.deepEqual([pend(s).k, pend(s).d], ["move", 1]);
  pick(s, 3);
  assert.equal(s.horses[2].pos, 6);
  s = owning(c); rollTo(s, 3); go(s, { kind: "helmet" });
  assert.equal(s.turn, 1, "another horse's helmet does nothing");
});

card("gate1", "$2 for a completed row", (c) => {
  let s = owning(c); rowReady(s); closeLine(s);
  assert.equal(s.players[0].money, 14);
  s = owning(c); colReady(s); closeLine(s);
  assert.equal(s.players[0].money, 12, "not for a column");
});
card("gate2", "when bought, a free $1 bet on every even or every odd horse that can take one", (c) => {
  const s = selling(c);
  s.horses[3].pos = NOBET;
  rollTo(s, 2); go(s, { kind: "buy" });
  assert.deepEqual(pend(s).options, ["even", "odd"]);
  pick(s, "even");
  assert.deepEqual(s.players[0].bets, [0, 1, 0, 0, 0, 1, 0, 1], "horse 4 is past the No Bet line");
  assert.equal(s.players[0].money, 2);
});
card("gate3", "the Bet action adds a free $1 bet on any horse", (c) => {
  const s = owning(c);
  rollTo(s, 3); go(s, { kind: "bet", amt: 1 });
  assert.deepEqual([pend(s).k, pend(s).amt], ["freebet", 1]);
  pick(s, 5);
  assert.deepEqual([s.players[0].bets[2], s.players[0].bets[4], s.players[0].money], [1, 1, 11]);
});
card("gate4", "a helmet lets the owner bet up to $2 on the rolled horse", (c) => {
  let s = owning(c);
  rollTo(s, 4); go(s, { kind: "helmet" });
  assert.deepEqual([pend(s).k, pend(s).n, pend(s).options], ["paybet", 4, [1, 2]]);
  pick(s, 2);
  assert.deepEqual([s.players[0].bets[3], s.players[0].money], [2, 10]);
  s = owning(c); rollTo(s, 4); go(s, { kind: "helmet" }); skip(s);
  assert.equal(s.turn, 1);
});
card("gate5", "at scoring, bets on horses short of the No Bet line come back", (c) => {
  const s = owning(c);
  Object.assign(s.players[0].bets, { 0: 3, 1: 2, 2: 4 });
  s.horses[1].pos = NOBET; finished(s, 3, 1);
  const r = scoreSeat(s, 0);
  assert.equal(r.bonus, 3);
  assert.equal(r.bets, 2 + 4 * ODDS[2][0]);
});
card("gate6", "the Jersey action may mark the jersey of a horse you have bet on", (c) => {
  const s = owning(c);
  s.players[0].bets[2] = 2;
  rollTo(s, 6);
  assert.deepEqual(legal(s, 0).main.acts[6].jerseyAlt, [3]);
  assert.throws(() => go(s, { kind: "jersey", target: 4 }), /cannot mark that jersey/);
  go(s, { kind: "jersey", target: 3 });
  assert.deepEqual([s.players[0].jerseys[2], s.players[0].jerseys[5]], [true, false]);
  assert.equal(pend(s).card, 3, "the X goes on that horse's card");
});
card("gate7", "$2 for a completed column", (c) => {
  let s = owning(c); colReady(s); closeLine(s);
  assert.equal(s.players[0].money, 14);
  s = owning(c); rowReady(s); closeLine(s);
  assert.equal(s.players[0].money, 12, "not for a row");
});
card("gate8", "betting on a horse you already back adds a free $1", (c) => {
  const s = owning(c);
  s.players[0].bets[4] = 1;
  rollTo(s, 5); go(s, { kind: "bet", amt: 2 });
  assert.deepEqual([s.players[0].bets[4], s.players[0].money], [4, 10]);
  go(s, { kind: "helmet" });
  again(s); rollTo(s, 3); go(s, { kind: "bet", amt: 2 });
  assert.equal(s.players[0].bets[2], 2, "a first bet gets nothing extra");
});

card("set31", "a helmet on the last horse moves it ahead 2", (c) => {
  let s = owning(c);
  s.horses.forEach((h, i) => { h.pos = i === 2 ? 1 : 6; });
  rollTo(s, 3, 1); go(s, { kind: "helmet" }); offered(s, 3); pick(s, 3);
  assert.equal(s.horses[2].pos, 4);
  s = owning(c);
  s.horses.forEach((h) => { h.pos = 6; });
  rollTo(s, 3, 1); go(s, { kind: "helmet" });
  assert.equal(s.horses[2].pos, 7, "not when it is ahead of another horse");
});
card("set32", "a jersey may move the rolled horse 1 if it is short of the No Bet line", (c) => {
  let s = owning(c);
  rollTo(s, 2, 1); go(s, { kind: "jersey" }); pick(s, 8);
  assert.deepEqual([pend(s).k, pend(s).only, pend(s).optional], ["move", [2], true]);
  pick(s, 2);
  assert.equal(s.horses[1].pos, 2);
  s = owning(c); s.horses[1].pos = NOBET;
  rollTo(s, 2, 1); go(s, { kind: "jersey" }); pick(s, 8);
  assert.equal(s.turn, 1, "not past the line");
});
card("set33", "a concession on the last horse moves it ahead 1", (c) => {
  const s = owning(c);
  s.horses.forEach((h, i) => { h.pos = i === 2 ? 0 : 6; });
  rollTo(s, 3, 1); go(s, { kind: "concession", cell: 1 }); offered(s, 3); pick(s, 3);
  assert.equal(s.horses[2].pos, 2);
});
card("set34", "a completed column moves any horse back 2", (c) => {
  const s = owning(c); colReady(s);
  s.horses.forEach((h) => { h.pos = 5; });
  closeLine(s); pick(s, "cash1");
  assert.deepEqual([pend(s).k, pend(s).d], ["move", -2]);
  pick(s, 4);
  assert.equal(s.horses[3].pos, 3);
});
card("set35", "a bet on a horse behind the lead may move it 1", (c) => {
  let s = owning(c);
  s.horses[0].pos = 9;
  rollTo(s, 5, 1); go(s, { kind: "bet", amt: 1 });
  assert.deepEqual([pend(s).only, pend(s).optional], [[5], true]);
  pick(s, 5);
  assert.equal(s.horses[4].pos, 2);
  s = owning(c); s.horses[4].pos = 9;
  rollTo(s, 5, 1); go(s, { kind: "bet", amt: 1 });
  assert.equal(s.turn, 1, "not for the leader");
  s = owning(c); finished(s, 1, 1); s.horses[4].pos = 9;
  rollTo(s, 5, 1); go(s, { kind: "bet", amt: 1 });
  assert.equal(s.turn, 1, "the furthest running horse leads once another has finished");
});
card("set36", "rolled in last place, the owned horse moves 1 more", (c) => {
  let s = owning(c);
  rollTo(s, 6, 2);
  assert.equal(s.horses[5].pos, 3);
  s = selling(c); rollTo(s, 6, 2);
  assert.equal(s.horses[5].pos, 2, "not while nobody owns it");
  s = owning(c); s.horses[5].pos = 4;
  rollTo(s, 6, 2);
  assert.equal(s.horses[5].pos, 6, "not when it is ahead");
});
card("set37", "a bet on the rolled horse in last place moves it ahead 3", (c) => {
  const s = owning(c);
  s.horses.forEach((h, i) => { h.pos = i === 6 ? 0 : 5; });
  rollTo(s, 7, 1); go(s, { kind: "bet", amt: 1 }); offered(s, 7); pick(s, 7);
  assert.equal(s.horses[6].pos, 4);
});
card("set38", "bonus moves go 1 space further", (c) => {
  let s = owning(c); rowReady(s);
  s.horses.forEach((h) => { h.pos = 8; });
  closeLine(s); pick(s, "fwd3");
  assert.equal(pend(s).d, 4);
  pick(s, 5);
  assert.equal(s.horses[4].pos, 12);
  s = owning(c); rowReady(s);
  s.horses.forEach((h) => { h.pos = 8; });
  closeLine(s); pick(s, "back22"); pick(s, 1); pick(s, 4);
  assert.deepEqual([s.horses[0].pos, s.horses[3].pos], [5, 5]);
});

card(["boot1", "jockey1"], "a helmet on a horse short of the No Bet line moves it 1", (c) => {
  let s = owning(c);
  rollTo(s, 1, 1); go(s, { kind: "helmet" }); offered(s, 1); pick(s, 1);
  assert.equal(s.horses[0].pos, 2);
  s = owning(c);
  rollTo(s, 1, 1); go(s, { kind: "helmet" }); skip(s);
  assert.deepEqual([s.horses[0].pos, s.turn], [1, 1], "the owner may decline");
  s = owning(c); s.horses[0].pos = NOBET;
  rollTo(s, 1, 1); go(s, { kind: "helmet" });
  assert.equal(s.horses[0].pos, NOBET + 1, "not past the line");
});
card(["boot2", "mixed2"], "instead of marking, erase a marked coin of the rolled number so its line can pay again", (c) => {
  const s = owning(c), p = s.players[0];
  Object.assign(p.grid, { 0: true, 1: true, 2: true, 3: true }); p.lines = ["r0"]; p.bonuses = ["cash1"];
  rollTo(s, 6);
  assert.deepEqual(legal(s, 0).main.acts[6].erase, [3]);
  go(s, { kind: "erase", cell: 3 });
  assert.deepEqual([p.grid[3], p.lines], [false, []]);
  assert.equal(legal(s, 1).main.acts[6].erase, undefined, "only the owner");
  go(s, { kind: "helmet" });
  again(s); rollTo(s, 6); go(s, { kind: "concession", cell: 3 });
  assert.equal(pend(s).k, "bonus");
  assert.ok(!pend(s).options.includes("cash1"), "a used bonus stays used");
});
test("Lemonade Stan's erase is not the Concession action, so Mud Lark does not fire", () => {
  const s = owning("boot2"), p = s.players[0];
  s.cards[2] = "set33"; s.horses[2].owner = 0;
  s.horses.forEach((h, i) => { h.pos = i === 2 ? 0 : 5; });
  p.grid[1] = true;
  rollTo(s, 3, 1);
  go(s, { kind: "erase", cell: 1 });
  assert.equal(s.turn, 1, "no Mud Lark move is offered");
  assert.ok(!s.events.some((e) => e.t === "ability" && e.card === "set33"));
});
card("boot3", "a jersey on a horse short of the No Bet line moves it 1", (c) => {
  const s = owning(c);
  rollTo(s, 3, 1); go(s, { kind: "jersey" });
  assert.equal(pend(s).k, "bar");
  barX(s); offered(s, 3); pick(s, 3);
  assert.equal(s.horses[2].pos, 2);
});
card("boot4", "on a rolled 4, erase one wild mark", (c) => {
  const s = owning(c);
  s.players[0].wilds = 2;
  rollTo(s, 4);
  assert.equal(s.players[0].wilds, 1);
});
card("boot5", "on a rolled 5, the owner may move any horse back 1", (c) => {
  let s = owning(c);
  s.horses.forEach((h) => { h.pos = 5; });
  rollTo(s, 5);
  assert.deepEqual([pend(s).k, pend(s).d, pend(s).optional], ["move", -1, true]);
  pick(s, 2);
  assert.equal(s.horses[1].pos, 4);
  s = owning(c); rollTo(s, 5); skip(s);
  assert.ok(legal(s, 0).main, "skipping leaves the turn's action");
});
card("boot6", "$2 for a helmet on a horse you have a bet on", (c) => {
  let s = owning(c);
  s.players[0].bets[2] = 1;
  rollTo(s, 3); go(s, { kind: "helmet" });
  assert.equal(s.players[0].money, 14);
  s = owning(c); rollTo(s, 3); go(s, { kind: "helmet" });
  assert.equal(s.players[0].money, 12);
});
card(["boot7", "mixed7"], "on a rolled 7, move a horse behind the lead 2, never over the line", (c) => {
  let s = owning(c);
  s.horses[0].pos = 12; s.horses[1].pos = 3;
  rollTo(s, 7, 1);
  assert.deepEqual([pend(s).k, pend(s).d, !!pend(s).optional], ["move", 2, true]);
  assert.deepEqual(pend(s).options, [2, 3, 4, 5, 6, 7, 8], "not the leader");
  pick(s, 2);
  assert.equal(s.horses[1].pos, 5);
  s = owning(c); s.horses[0].pos = TRACK - 1; s.horses[1].pos = TRACK - 1; s.horses[3].pos = TRACK - 2;
  rollTo(s, 7, 1);
  assert.ok(!pend(s).options.includes(2), "horse 2 leads the running horses once horse 1 is home");
  pick(s, 4);
  assert.deepEqual([s.horses[3].pos, s.horses[3].place, s.finish], [TRACK - 1, null, [1]], "the bar took horse 1 home, the ability stops horse 4 short");
});
card(["boot8", "mixed8"], "on a rolled 8, every other player loses $2, or what they have", (c) => {
  const s = owning(c);
  s.players[1].money = 1;
  rollTo(s, 8);
  assert.deepEqual(s.players.map((p) => p.money), [12, 0]);
});

card("market1", "when bought, the next round's horse die is set to 1", (c) => {
  const s = selling(c);
  rollTo(s, 1); go(s, { kind: "buy" });
  assert.equal(s.nextDie, 1);
  go(s, { kind: "helmet" });
  act(s, id(s.active), { type: "roll" }, () => 0.99);
  assert.deepEqual([s.roll, s.nextDie], [{ h: 1, m: 3 }, null]);
  finishRound(s);
  act(s, id(s.active), { type: "roll" }, () => 0.99);
  assert.equal(s.roll.h, 8, "the round after is rolled as usual");
});
card("market2", "when bought, another horse may be bought at half price", (c) => {
  const s = selling(c);
  s.players[0].money = 20;
  rollTo(s, 2); go(s, { kind: "buy" });
  assert.deepEqual([pend(s).k, pend(s).optional], ["buyhalf", true]);
  pick(s, 1);
  assert.deepEqual([s.horses[0].owner, s.players[0].money], [0, 5]);
});
card("market3", "when bought, erase up to two wild marks", (c) => {
  const s = selling(c);
  s.players[0].wilds = 3;
  rollTo(s, 3); go(s, { kind: "buy" });
  assert.equal(s.players[0].wilds, 1);
});
card("market4", "when bought, $2 back for each horse owned", (c) => {
  const s = selling(c);
  s.horses[6].owner = 0;
  rollTo(s, 4); go(s, { kind: "buy" });
  assert.equal(s.players[0].money, 12 - 8 + 4);
});
card("market5", "an opponent buying a second horse pays the owner $2 first", (c) => {
  let s = owning(c, 1);
  s.horses[6].owner = 0;
  rollTo(s, 4);
  assert.deepEqual(legal(s, 0).main.acts[4].price, { cost: 8, toll: 2, to: 1 });
  go(s, { kind: "buy" });
  assert.deepEqual(s.players.map((p) => p.money), [12 - 2 - 8 + 4, 14], "the toll, the cost, then Clip 'n Save's refund for two horses");
  s = owning(c, 1); rollTo(s, 4); go(s, { kind: "buy" });
  assert.deepEqual(s.players.map((p) => p.money), [12 - 8 + 2, 12], "a first horse pays no toll");
  s = owning(c, 1); s.horses[6].owner = 0; s.players[0].money = 9;
  rollTo(s, 4);
  assert.throws(() => go(s, { kind: "buy" }), /toll/);
});
card("market6", "as the turn's action, sell the horse back for its cost until a horse has finished", (c) => {
  let s = owning(c);
  rollTo(s, 3);
  assert.equal(legal(s, 0).main.sell, 6);
  go(s, { kind: "sell" });
  assert.deepEqual([s.horses[5].owner, s.players[0].money, s.turn], [null, 18, 1]);
  assert.equal(legal(s, 1).main.sell, null);
  s = owning(c); finished(s, 1, 1);
  rollTo(s, 3);
  assert.equal(legal(s, 0).main.sell, null);
  assert.throws(() => go(s, { kind: "sell" }), /cannot be sold/);
});
card("market7", "when bought, mark two jerseys without the Jersey action", (c) => {
  const s = selling(c);
  rollTo(s, 7); go(s, { kind: "buy" });
  assert.deepEqual([pend(s).k, pend(s).left], ["mark", 2]);
  pick(s, 1); pick(s, 2);
  assert.deepEqual(s.players[0].jerseys.slice(0, 3), [true, true, false]);
  assert.equal(s.turn, 1, "no X is owed");
  assert.equal(s.events.some((e) => e.t === "bar"), false);
});
card("market8", "on a rolled 8, $1 for each horse owned", (c) => {
  const s = owning(c);
  s.horses[2].owner = 0;
  rollTo(s, 8);
  assert.equal(s.players[0].money, 14);
});

card("scoring1", "$10 at scoring for owning three horses", (c) => {
  const s = owning(c);
  s.horses[2].owner = 0;
  assert.equal(scoreSeat(s, 0).bonus, 0);
  s.horses[6].owner = 0;
  assert.equal(scoreSeat(s, 0).bonus, 10);
});
card("scoring2", "costs $4, and loses $10 at scoring if it did not finish", (c) => {
  let s = selling(c);
  rollTo(s, 2);
  assert.equal(legal(s, 0).main.acts[2].price.cost, 4);
  go(s, { kind: "buy" });
  assert.equal(s.players[0].money, 8);
  assert.deepEqual([scoreSeat(s, 0).bonus, scoreSeat(s, 0).total], [-8, 0], "a total never goes below zero");
  s = owning(c);
  assert.deepEqual([scoreSeat(s, 0).bonus, scoreSeat(s, 0).total], [-10, 2]);
  finished(s, 2, 1);
  assert.equal(scoreSeat(s, 0).bonus, 0);
});
card("scoring3", "$10 at scoring for owning the horse that finishes 3rd", (c) => {
  const s = owning(c);
  s.horses[6].owner = 0;
  finished(s, 1, 1); finished(s, 8, 2); finished(s, 7, 3);
  assert.deepEqual([scoreSeat(s, 0).bonus, scoreSeat(s, 0).purse], [10, PURSE[2]]);
});
card("scoring4", "at scoring, each owned horse marked on this card pays its owner $4", (c) => {
  const s = owning(c);
  s.horses[3].bar[6] = s.horses[3].bar[2] = true;
  s.horses[6].owner = 1; s.horses[2].owner = 0;
  assert.deepEqual([scoreSeat(s, 0).bonus, scoreSeat(s, 1).bonus], [4, 4], "horse 2 is marked but unowned");
  s.horses[3].owner = null;
  assert.deepEqual([scoreSeat(s, 0).bonus, scoreSeat(s, 1).bonus], [0, 0], "nothing while the card is unowned");
});
card("scoring5", "$1 at scoring for each X on this card", (c) => {
  const s = owning(c);
  assert.equal(scoreSeat(s, 0).bonus, 2, "the two printed marks");
  s.horses[4].bar[7] = true;
  assert.equal(scoreSeat(s, 0).bonus, 3);
});
card("scoring6", "$2 at scoring for each horse with only a helmet or only a jersey", (c) => {
  const s = owning(c), p = s.players[0];
  p.helmets[0] = p.helmets[1] = p.jerseys[1] = p.jerseys[2] = true;
  assert.equal(scoreSeat(s, 0).bonus, 4);
});
card("scoring7", "$3 at scoring for each filled row", (c) => {
  const s = owning(c);
  for (let i = 0; i < 8; i++) s.players[0].grid[i] = true;
  assert.equal(scoreSeat(s, 0).bonus, 6);
});
card("scoring8", "if it finishes, all three purses are $10 bigger", (c) => {
  const s = owning(c);
  s.horses[0].owner = 1;
  finished(s, 1, 1);
  assert.equal(scoreSeat(s, 1).purse, PURSE[0]);
  finished(s, 8, 2);
  assert.deepEqual([scoreSeat(s, 0).purse, scoreSeat(s, 1).purse], [PURSE[1] + 10, PURSE[0] + 10]);
});

card("jockey2", "a completed set erases one used concession bonus", (c) => {
  const s = owning(c), p = s.players[0];
  p.bonuses = ["cash1", "fwd3"]; p.helmets[2] = true;
  rollTo(s, 3); go(s, { kind: "jersey" }); pick(s, 8);
  assert.deepEqual([pend(s).k, pend(s).options], ["unbonus", ["cash1", "fwd3"]]);
  pick(s, "fwd3");
  assert.deepEqual(p.bonuses, ["cash1"]);
  assert.equal(s.turn, 1);
});
card("jockey3", "a completed set moves that horse 2", (c) => {
  const s = owning(c);
  s.players[0].helmets[2] = true;
  rollTo(s, 3, 1); go(s, { kind: "jersey" }); barX(s); offered(s, 3); pick(s, 3);
  assert.equal(s.horses[2].pos, 3);
});
card("jockey4", "instead of the jersey, erase a mark on the rolled horse's card", (c) => {
  const s = owning(c);
  rollTo(s, 5);
  assert.deepEqual(legal(s, 0).main.acts[5].unbar, [1, 4]);
  assert.throws(() => go(s, { kind: "unbar", x: 2 }), /Pick a mark/);
  go(s, { kind: "unbar", x: 4 });
  assert.deepEqual([s.horses[4].bar[3], s.players[0].jerseys[4], s.turn], [false, false, 1]);
});
card("jockey5", "$10 at scoring with no helmet + jersey set", (c) => {
  const s = owning(c), p = s.players[0];
  p.helmets[0] = p.jerseys[1] = true;
  assert.equal(scoreSeat(s, 0).bonus, 10);
  p.jerseys[0] = true;
  assert.deepEqual([scoreSeat(s, 0).bonus, scoreSeat(s, 0).sets], [0, 5]);
});
card("jockey6", "$2 for a helmet on a horse past the No Bet line", (c) => {
  let s = owning(c);
  s.horses[5].pos = NOBET;
  rollTo(s, 6, 1); go(s, { kind: "helmet" });
  assert.equal(s.players[0].money, 14);
  s = owning(c); rollTo(s, 6, 1); go(s, { kind: "helmet" });
  assert.equal(s.players[0].money, 12, "not short of the line");
});
card("jockey7", "a jersey steals $2 from that card's owner", (c) => {
  let s = owning(c);
  s.horses[2].owner = 1;
  rollTo(s, 3); go(s, { kind: "jersey" });
  assert.deepEqual(s.players.map((p) => p.money), [14, 10]);
  s = owning(c); s.horses[2].owner = 1; s.players[1].money = 1;
  rollTo(s, 3); go(s, { kind: "jersey" });
  assert.deepEqual(s.players.map((p) => p.money), [13, 0], "only what they have");
  s = owning(c); rollTo(s, 3); go(s, { kind: "jersey" });
  assert.deepEqual(s.players.map((p) => p.money), [12, 12], "nothing from an unowned card");
});
card("jockey8", "a completed set places a free $3 bet on that horse", (c) => {
  let s = owning(c);
  s.players[0].helmets[2] = true;
  rollTo(s, 3); go(s, { kind: "jersey" });
  assert.deepEqual([s.players[0].bets[2], s.players[0].money], [3, 12]);
  s = owning(c); s.players[0].helmets[2] = true; finished(s, 3, 1);
  rollTo(s, 3); go(s, { kind: "jersey" });
  assert.equal(s.players[0].bets[2], 0, "never on a horse that has finished");
});

card("concession1", "$1 for a completed row or column", (c) => {
  let s = owning(c); rowReady(s); closeLine(s);
  assert.equal(s.players[0].money, 13);
  s = owning(c); colReady(s); closeLine(s);
  assert.equal(s.players[0].money, 13);
});
card("concession2", "a $7 bonus pays $9", (c) => {
  const s = owning(c); rowReady(s); closeLine(s); pick(s, "cash1");
  assert.equal(s.players[0].money, 21);
});
card("concession3", "a horse moved back by a bonus may go back 1 more", (c) => {
  const s = owning(c); rowReady(s);
  s.horses.forEach((h) => { h.pos = 8; });
  closeLine(s); pick(s, "back3"); pick(s, 5);
  assert.equal(s.horses[4].pos, 5);
  assert.deepEqual([pend(s).k, pend(s).d, pend(s).only, pend(s).optional], ["move", -1, [5], true]);
  pick(s, 5);
  assert.equal(s.horses[4].pos, 4);
});
card("concession4", "the free $3 bet bonus is a free $5 bet", (c) => {
  const s = owning(c); rowReady(s); closeLine(s); pick(s, "freebet");
  assert.equal(pend(s).amt, 5);
  pick(s, 1);
  assert.deepEqual([s.players[0].bets[0], s.players[0].money], [5, 12]);
});
card("concession5", "a completed row erases a wild mark", (c) => {
  let s = owning(c); rowReady(s); s.players[0].wilds = 2; closeLine(s);
  assert.equal(s.players[0].wilds, 1);
  s = owning(c); colReady(s); s.players[0].wilds = 2; closeLine(s);
  assert.equal(s.players[0].wilds, 2, "not a column");
});
card("concession6", "$6 for taking this horse with the free horse bonus", (c) => {
  let s = selling(c); rowReady(s); closeLine(s); pick(s, "horse"); pick(s, 6);
  assert.deepEqual([s.horses[5].owner, s.players[0].money], [0, 18]);
  s = selling(c); rollTo(s, 6); go(s, { kind: "buy" });
  assert.equal(s.players[0].money, 6, "nothing when it is bought");
});
card("concession7", "$7 for marking the third $7 bonus", (c) => {
  let s = owning(c); rowReady(s); s.players[0].bonuses = ["cash1", "cash2"]; closeLine(s); pick(s, "cash3");
  assert.equal(s.players[0].money, 26);
  s = owning(c); rowReady(s); s.players[0].bonuses = ["cash1"]; closeLine(s); pick(s, "cash3");
  assert.equal(s.players[0].money, 19);
});
card("concession8", "a completed line lets the owner take a bet back as money", (c) => {
  const s = owning(c); rowReady(s);
  s.players[0].bets[2] = 3;
  closeLine(s); pick(s, "cash1");
  assert.deepEqual([pend(s).k, pend(s).options, pend(s).optional], ["unbet", [3], true]);
  pick(s, 3);
  assert.deepEqual([s.players[0].bets[2], s.players[0].money], [0, 22]);
});

card("mixed1", "the bet may go on the horse numbered one below the rolled horse", (c) => {
  let s = owning(c);
  rollTo(s, 5);
  assert.deepEqual(legal(s, 0).main.acts[5].betBelow, [1, 2, 3]);
  go(s, { kind: "bet", amt: 2, below: true });
  assert.deepEqual([s.players[0].bets[3], s.players[0].bets[4], s.players[0].money], [2, 0, 10]);
  assert.throws(() => go(s, { kind: "bet", amt: 1, below: true }), /only bet on the rolled horse/, "only the owner");
  s = owning(c); rollTo(s, 1);
  assert.equal(legal(s, 0).main.acts[1].betBelow, undefined, "there is no horse below 1");
  assert.throws(() => go(s, { kind: "bet", amt: 1, below: true }), /only bet on the rolled horse/);
});
card("mixed3", "instead of the bet, $1 on each of two other horses", (c) => {
  let s = owning(c);
  rollTo(s, 3); go(s, { kind: "scoop" });
  assert.deepEqual([pend(s).k, pend(s).options], ["scoop", [1, 2, 4, 5, 6, 7, 8]]);
  pick(s, 1);
  assert.deepEqual(pend(s).options, [2, 4, 5, 6, 7, 8]);
  pick(s, 2);
  assert.deepEqual([s.players[0].bets.slice(0, 3), s.players[0].money, s.turn], [[1, 1, 0], 10, 1]);
  s = owning(c); s.players[0].money = 1; rollTo(s, 3);
  assert.throws(() => go(s, { kind: "scoop" }), /two \$1 bets/);
});
card("mixed4", "a jersey marks a second X on the same card", (c) => {
  const s = owning(c);
  rollTo(s, 4); go(s, { kind: "jersey" }); pick(s, 1);
  assert.deepEqual([pend(s).k, pend(s).card], ["bar", 4]);
  pick(s, 3);
  assert.deepEqual([s.horses[3].bar[0], s.horses[3].bar[2], s.turn], [true, true, 1]);
});
card("mixed5", "$1 after betting on a horse you have a helmet for", (c) => {
  let s = owning(c);
  s.players[0].helmets[4] = true;
  rollTo(s, 5); go(s, { kind: "bet", amt: 1 });
  assert.equal(s.players[0].money, 12);
  s = owning(c); rollTo(s, 5); go(s, { kind: "bet", amt: 1 });
  assert.equal(s.players[0].money, 11);
});
card("mixed6", "when bought, this horse and one other move 2 each", (c) => {
  const s = selling(c);
  s.horses.forEach((h) => { h.pos = 5; });
  rollTo(s, 6, 1); go(s, { kind: "buy" }); offered(s, 6); pick(s, 6);
  assert.equal(s.horses[5].pos, 8);
  assert.deepEqual([pend(s).k, pend(s).d, pend(s).options.includes(6), pend(s).optional], ["move", 2, false, true]);
  pick(s, 1);
  assert.equal(s.horses[0].pos, 7);
});

test("every card in horses.js has a test here and an ability in the engine", () => {
  assert.deepEqual(Object.keys(CARDS).filter((c) => !tested.has(c)), []);
  assert.deepEqual(Object.values(CARDS).filter((c) => !IMPLEMENTED.has(c.name)).map((c) => c.id), []);
  assert.equal(Object.keys(CARDS).length, 72);
  for (const set of SETS) assert.deepEqual(Object.values(CARDS).filter((c) => c.set === set.id).map((c) => c.n), [1, 2, 3, 4, 5, 6, 7, 8]);
});
test("an ability works only while the horse is owned, and only for its owner", () => {
  let s = selling("apple2");
  rollTo(s, 2);
  go(s, { kind: "helmet" }); go(s, { kind: "helmet" });
  assert.deepEqual(s.players.map((p) => p.money), [12, 12], "nothing while the horse is for sale");
  s = owning("apple2", 1);
  rollTo(s, 2);
  assert.equal(s.players[0].money, 12);
  go(s, { kind: "helmet" });
  assert.equal(s.players[1].money, 14, "the owner is paid when their turn starts");
});
test("a card sold back stops working", () => {
  const s = owning("market6");
  s.horses[7].owner = 0;
  rollTo(s, 3); go(s, { kind: "sell" }); go(s, { kind: "helmet" });
  again(s); rollTo(s, 8);
  assert.equal(s.players[0].money, 12 + 6 + 1, "Capital Gains counts the one horse left");
});

// ---------- horse sets ----------
test("the host picks one of the nine sets, a random set, or a random mix", () => {
  assert.deepEqual(SET_CHOICES, ["random", "mix", "apple", "gate", "set3", "boot", "market", "scoring", "jockey", "concession", "mixed"]);
  for (const set of SETS) {
    const s = table(2, { set: set.id });
    assert.deepEqual(s.cards, [1, 2, 3, 4, 5, 6, 7, 8].map((n) => set.id + n));
    assert.deepEqual(s.race, { set: set.id, event: null });
  }
  const seen = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const s = table(2, { set: "random", seed });
    assert.equal(new Set(s.cards.map((c) => CARDS[c].set)).size, 1, "a random set is one whole set");
    assert.equal(s.race.set, CARDS[s.cards[0]].set);
    seen.add(s.race.set);
  }
  assert.ok(seen.size >= 7, "random sets vary");
  const mix = table(2, { set: "mix", seed: 5 });
  mix.cards.forEach((c, i) => assert.equal(CARDS[c].n, i + 1));
  assert.ok(new Set(mix.cards.map((c) => CARDS[c].set)).size > 2, "a mix draws from several sets");
  assert.equal(mix.race.set, "mix");
});
test("each horse card starts with its printed marks and its own cost", () => {
  const s = table(2, { set: "scoring" });
  assert.deepEqual(s.horses.map((h) => h.bar.flatMap((x, j) => (x ? [j + 1] : []))), BARS);
  assert.deepEqual(view(s, id(0)).rules.COSTS, [10, 4, 8, 8, 6, 6, 4, 4]);
});
test("players see the card and the set, never where a card's text came from", () => {
  const s = table(2, { set: "gate" }), v = view(s, id(1));
  assert.deepEqual(v.race, { set: "gate", event: null });
  assert.deepEqual(Object.keys(v.deck[6]).sort(), ["cost", "die", "id", "n", "name", "on", "set", "text"]);
  assert.equal(CARDS.gate7.source, "generated");
  assert.ok(!/generated|"source"|"note"/i.test(JSON.stringify(v)));
});

// ---------- track events ----------
test("the host turns track events off, picks one, or leaves it to chance", () => {
  assert.deepEqual(EVENT_CHOICES, ["off", "random", "bank", "mud", "convention", "lucky", "narrow", "comeback"]);
  assert.equal(table(2).event, null);
  for (const e of EVENTS) assert.equal(table(2, { event: e.id }).event, e.id);
  const seen = new Set();
  for (let seed = 1; seed < 40; seed++) seen.add(table(2, { event: "random", seed }).event);
  assert.deepEqual([...seen].sort(), EVENTS.map((e) => e.id).sort());
  const s = table(2, { event: "comeback" });
  assert.throws(() => act(s, id(0), { type: "options", event: "mud" }), /fixed during/);
  const l = createRoom("ABCD", "A", "a");
  assert.throws(() => act(l, "a", { type: "options", event: "rain" }), /Unknown track event/);
  assert.deepEqual(s.events.find((e) => e.t === "start").event, "comeback");
});
test("Bank Grand Opening: as the turn's action, gain the movement die", () => {
  const s = table(2, { event: "bank" });
  rollTo(s, 3, 2);
  assert.equal(legal(s, 0).main.bank, 2);
  go(s, { kind: "bank" });
  assert.deepEqual([s.players[0].money, s.turn], [14, 1]);
  const t = table(2);
  rollTo(t, 3, 2);
  assert.equal(legal(t, 0).main.bank, null);
  assert.throws(() => go(t, { kind: "bank" }), /not open/);
});
test("Muddy Track: the first roller places the pit, and a horse that would pass it stops there", () => {
  const s = table(2, { event: "mud" });
  assert.equal(s.step, "setup");
  assert.deepEqual(legal(s, 0).setup.options, Array.from({ length: NOBET - 3 }, (_, i) => i + 3));
  assert.equal(legal(s, 1), null);
  assert.throws(() => rollTo(s, 1), /still being set up/);
  assert.throws(() => act(s, id(1), { type: "setup", value: 5 }), /nothing for you/);
  for (const bad of [0, 2, NOBET]) assert.throws(() => act(s, id(0), { type: "setup", value: bad }), /from 3 to/);
  act(s, id(0), { type: "setup", value: 5 });
  assert.deepEqual([s.mud, s.step, view(s, id(1)).mud], [5, "roll", 5]);
  s.horses[0].pos = 4;
  rollTo(s, 1, 3);
  assert.equal(s.horses[0].pos, 5);
  assert.equal(s.events.find((e) => e.t === "move" && e.n === 1).note, "mud");
  finishRound(s); again(s);
  rollTo(s, 1, 2);
  assert.equal(s.horses[0].pos, 7, "it leaves the pit freely");
  finishRound(s); again(s);
  s.horses[1].pos = 3;
  rollTo(s, 2, 2);
  assert.equal(s.horses[1].pos, 5, "landing on the pit is an ordinary move");
});
test("Lucky Number: every seat picks in secret and banks $1 whenever its number is rolled", () => {
  const s = table(3, { event: "lucky" });
  assert.equal(s.step, "setup");
  assert.ok(legal(s, 0).setup && legal(s, 1).setup && legal(s, 2).setup, "everyone picks at once");
  act(s, id(1), { type: "setup", value: 4 });
  assert.equal(legal(s, 1), null);
  assert.throws(() => act(s, id(1), { type: "setup", value: 5 }), /nothing for you/);
  assert.throws(() => act(s, id(0), { type: "setup", value: 9 }), /1 to 8/);
  s.players[2].bot = true;
  assert.equal(waitingSeat(s), 2, "bots pick without waiting for people");
  s.players[2].bot = false;
  act(s, id(0), { type: "setup", value: 4 }); act(s, id(2), { type: "setup", value: 7 });
  assert.equal(s.step, "roll");
  assert.deepEqual(view(s, id(0)).players.map((p) => p.lucky), [4, null, null]);
  rollTo(s, 4);
  assert.deepEqual(s.players.map((p) => [p.luckyPot, p.money]), [[1, 12], [1, 12], [0, 12]]);
  const v2 = view(s, id(2)), v1 = view(s, id(1));
  assert.equal(v2.events.some((e) => e.t === "lucky"), false, "another seat's win is not announced");
  assert.deepEqual(v2.players.map((p) => [p.lucky, p.luckyPot]), [[null, 0], [null, 0], [7, 0]]);
  assert.deepEqual(v1.events.filter((e) => e.t === "lucky").map((e) => e.by), [1]);
  assert.equal(scoreSeat(s, 0).bonus, 1);
  assert.equal(scoreSeat(s, 2).bonus, 0);
  s.phase = "over";
  assert.deepEqual(view(s, id(2)).players.map((p) => p.lucky), [4, 4, 7], "the picks are shown at scoring");
});
test("Jockey Convention: a completed set pays $5 now, or is circled to score $7", () => {
  const s = table(2, { event: "convention" });
  blank(s, 0); blank(s, 1);
  s.players[0].helmets[2] = s.players[1].helmets[2] = true;
  rollTo(s, 3);
  go(s, { kind: "jersey" }); pick(s, 8);
  assert.deepEqual([pend(s).k, pend(s).id, pend(s).options], ["menu", "convention", ["cash", "circle"]]);
  pick(s, "cash");
  assert.equal(s.players[0].money, 17);
  go(s, { kind: "jersey" }); pick(s, 7); pick(s, "circle");
  assert.deepEqual([s.players[1].money, s.players[1].circled[2]], [12, true]);
  assert.deepEqual([scoreSeat(s, 0).sets, scoreSeat(s, 1).sets], [0, 7]);
});
test("Narrow Track: a horse keeps moving while its space already holds two others, over the line too", () => {
  let s = table(2, { event: "narrow" });
  [4, 4, 3, 5, 5].forEach((pos, i) => { s.horses[i].pos = pos; });
  rollTo(s, 3, 1);
  assert.equal(s.horses[2].pos, 6, "past two crowded spaces");
  assert.equal(s.events.find((e) => e.t === "move" && e.n === 3).note, "narrow");
  assert.equal(s.horses[0].pos, 6, "card 3's bar moves horse 1 onto a crowded space as well");
  s = table(2, { event: "narrow" });
  rollTo(s, 8, 1);
  assert.deepEqual([s.horses[7].pos, s.horses[1].pos, s.horses[3].pos], [1, 1, 2]);
  s = table(2, { event: "narrow" });
  s.horses[0].pos = s.horses[1].pos = TRACK - 1; s.horses[2].pos = TRACK - 2; s.horses[7].pos = TRACK - 1;
  rollTo(s, 3, 1);
  assert.deepEqual(s.finish, [3, 1], "the crowded last space sends it home");
  s = table(2);
  [4, 4, 3].forEach((pos, i) => { s.horses[i].pos = pos; });
  rollTo(s, 3, 1);
  assert.equal(s.horses[2].pos, 4, "no such rule without the event");
});
test("The Comeback Kid: the horse furthest back moves 1 more when it is rolled", () => {
  const s = table(2, { event: "comeback" });
  rollTo(s, 5, 2);
  assert.equal(s.horses[4].pos, 3, "all eight are tied for last at the start");
  finishRound(s); again(s);
  rollTo(s, 5, 2);
  assert.equal(s.horses[4].pos, 5, "not once it is ahead of another horse");
  finishRound(s); again(s);
  s.horses.forEach((h, i) => { h.pos = i === 4 ? TRACK - 3 : TRACK - 2; });
  rollTo(s, 5, 2);
  assert.equal(s.horses[4].place, 1, "the extra space can carry it over the line");
});
test("a room stored before the real sets goes back to the lobby with the new options", () => {
  const old = { code: "ABCD", host: "a", phase: "play", players: [{ id: "a", name: "A" }], options: { set: "A", quickBots: true }, cards: ["A1"], horses: [{}], seq: 9, events: [], games: 2 };
  upgrade(old);
  assert.deepEqual([old.phase, old.options, old.cards], ["lobby", { set: "random", event: "off", quickBots: true }, []]);
  assert.equal(view(old, "a").phase, "lobby");
  const fresh = table(2);
  assert.equal(upgrade(fresh).phase, "play", "a current room is left alone");
});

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

// ---------- whole races ----------
function check(s) {
  assert.ok(s.finish.length <= 3);
  assert.equal(new Set(s.finish).size, s.finish.length);
  const stan = s.cards.some((c) => CARDS[c].name === "Lemonade Stan");
  s.horses.forEach((h, i) => {
    assert.ok(Number.isInteger(h.pos) && h.pos >= 0 && h.pos <= TRACK, "position on the track");
    assert.equal(h.pos === TRACK, h.place != null, "on the line exactly when placed");
    if (h.place) assert.equal(s.finish[h.place - 1], i + 1);
    assert.ok(h.owner == null || s.players[h.owner], "owned by a seat or for sale");
  });
  s.players.forEach((p, i) => {
    assert.ok(Number.isInteger(p.money) && p.money >= 0, "money never goes negative");
    assert.ok(p.wilds >= 0 && p.wilds <= 3);
    assert.ok(p.bets.every((b) => Number.isInteger(b) && b >= 0));
    const full = Object.entries(LINES).filter(([, c]) => c.every((k) => p.grid[k])).map(([k]) => k).sort();
    assert.deepEqual([...p.lines].sort(), full, "every completed line is recorded once");
    assert.equal(new Set(p.bonuses).size, p.bonuses.length);
    const owed = s.turn === i && s.phase === "play" ? s.pending.filter((x) => x.k === "bonus").length : 0;
    // Lemonade Stan reopens a line that has already paid, so only without him do bonuses track lines.
    if (!stan) assert.ok(p.bonuses.length + owed <= p.lines.length, "never more bonuses than lines");
    p.circled.forEach((x, k) => assert.ok(!x || (p.helmets[k] && p.jerseys[k]), "only a completed set is circled"));
    assert.ok(s.event === "lucky" || (p.lucky == null && p.luckyPot === 0));
  });
  if (s.mud != null) assert.ok(s.event === "mud" && s.mud >= 3 && s.mud < NOBET);
  if (s.phase === "play" && s.step !== "setup") for (const p of s.players) assert.ok(s.event !== "lucky" || p.lucky != null, "everyone has a lucky number once the race is on");
}
// Any legal move at random, so the odd lines get played too.
function randomMove(L, rng) {
  const any = (a) => a[Math.floor(rng() * a.length)];
  if (L.setup) return { type: "setup", value: any(L.setup.options) };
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
    for (const cell of o.erase ?? []) all.push({ kind: "erase", cell, n, wild });
    for (const target of o.jerseyAlt ?? []) all.push({ kind: "jersey", target, n, wild });
    for (const x of o.unbar ?? []) all.push({ kind: "unbar", x, n, wild });
    for (const amt of o.betBelow ?? []) all.push({ kind: "bet", amt, below: true, n, wild });
    if (o.scoop) all.push({ kind: "scoop", n, wild });
  }
  if (L.main.unwild) all.push({ kind: "unwild" });
  if (L.main.pass) all.push({ kind: "pass" });
  if (L.main.sell != null) all.push({ kind: "sell" });
  if (L.main.bank != null) all.push({ kind: "bank" });
  return all.length ? { type: "act", ...any(all) } : null;
}
const EVENT_CYCLE = ["off", ...EVENTS.map((e) => e.id)];
// Plays `count` races in one set, cycling through no event and each of the six, and returns what happened in them.
function races(set, count, seed0) {
  const stats = { over: 0, kinds: new Set(), fired: new Set(), events: {} };
  for (let g = 0; g < count; g++) {
    const rng = seeded(seed0 + g * 31), n = 2 + (g % 7), s = createRoom("ABCD", "P0", id(0)), event = EVENT_CYCLE[g % EVENT_CYCLE.length];
    for (let i = 1; i < n; i++) join(s, "P" + i, id(i));
    act(s, id(0), { type: "options", set, event });
    act(s, id(0), { type: "start" }, rng);
    assert.equal(s.event, event === "off" ? null : event);
    let steps = 0, roundActs = 0, seen = s.seq;
    while (s.phase === "play") {
      assert.ok(++steps < 9000, "the race ends");
      const seat = waitingSeat(s), L = legal(s, seat);
      assert.ok(L, "someone can always move");
      if (L.pending) assert.ok(L.pending.options.length, "a choice always has an option");
      let a = botMove(s, seat, rng);
      if (rng() < 0.3) a = randomMove(L, rng) ?? a;
      const before = s.finish.length, wasRound = s.round;
      act(s, s.players[seat].id, a, rng);
      if (a.type === "act") { stats.kinds.add(a.kind); roundActs++; }
      if (s.round !== wasRound || s.phase === "over") { assert.equal(roundActs, n, "everyone acted once this round"); roundActs = 0; }
      assert.ok(before < 3 || s.finish.length === 3);
      for (const e of s.events) if (e.seq > seen && e.t === "ability") stats.fired.add(CARDS[e.card].name);
      seen = s.seq;
      check(s);
    }
    assert.equal(s.finish.length, 3, "three horses finished");
    assert.equal(s.result.rows.length, n);
    const top = Math.max(...s.result.rows.map((r) => r.total));
    assert.deepEqual(s.result.winners, s.result.rows.filter((r) => r.total === top).map((r) => r.seat));
    for (const r of s.result.rows) {
      assert.equal(r.total, r.purse + r.bets + r.sets + r.money + r.bonus);
      assert.ok(r.total >= 0);
      for (const note of r.notes) stats.fired.add(note.name);
    }
    stats.over++; stats.events[event] = (stats.events[event] ?? 0) + 1;
  }
  return stats;
}
for (const [k, set] of [...SETS.map((x) => x.id), "mix"].entries()) {
  test(`308 random races with the ${set} cards, with and without each track event, reach a legal end`, () => {
    const st = races(set, 308, 7 + k * 1009);
    assert.equal(st.over, 308);
    for (const e of EVENT_CYCLE) assert.equal(st.events[e], 44, `44 races with the event ${e}`);
    for (const kind of ["concession", "helmet", "jersey", "bet", "buy", "bank"]) assert.ok(st.kinds.has(kind), `${kind} was used`);
    // Every card of the set did its thing in at least one of the races.
    if (set !== "mix") assert.deepEqual(Object.values(CARDS).filter((c) => c.set === set && !st.fired.has(c.name)).map((c) => c.name), []);
  });
}
test("bots answer every kind of choice and take every kind of action somewhere in the nine sets", () => {
  const kinds = new Set(), choices = new Set();
  for (const set of SETS) {
    for (let g = 0; g < 60; g++) {
      const rng = seeded(g * 17 + 3), s = createRoom("ABCD", "P0", id(0));
      for (let i = 1; i < 4; i++) join(s, "P" + i, id(i));
      act(s, id(0), { type: "options", set: set.id, event: EVENT_CYCLE[g % 7] });
      act(s, id(0), { type: "start" }, rng);
      for (let steps = 0; s.phase === "play"; steps++) {
        assert.ok(steps < 9000);
        const seat = waitingSeat(s), L = legal(s, seat), a = botMove(s, seat, rng);
        if (L.pending && !a.skip) choices.add(L.pending.k);
        if (L.setup) choices.add("setup:" + L.setup.k);
        if (a.type === "act") kinds.add(a.kind + (a.target ? ":alt" : a.below ? ":below" : ""));
        act(s, s.players[seat].id, a, rng);
      }
    }
  }
  for (const k of ["bonus", "move", "freebet", "helmet", "jersey", "mark", "bar", "horse", "cell", "menu", "paybet", "buyhalf", "unbonus", "scoop", "setup:mud", "setup:lucky"]) assert.ok(choices.has(k), `a bot answered ${k}`);
  for (const k of ["concession", "helmet", "jersey", "bet", "buy", "bank", "sell", "erase", "unbar", "scoop", "jersey:alt", "bet:below"]) assert.ok(kinds.has(k), `a bot chose ${k}`);
});

test("result: null mid-race, then one side per player with the winners in first", () => {
  const rng = seeded(5), s = createRoom("ABCD", "P0", id(0));
  for (let i = 1; i < 4; i++) join(s, "P" + i, id(i));
  assert.equal(result(s), null);
  act(s, id(0), { type: "start" }, rng);
  assert.equal(result(s), null);
  for (let n = 0; s.phase === "play"; n++) {
    assert.ok(n < 9000, "the race ends");
    const seat = waitingSeat(s);
    act(s, s.players[seat].id, botMove(s, seat, rng), rng);
    if (s.phase === "play") assert.equal(result(s), null);
  }
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]).sort(), [0, 1, 2, 3].map(id));
  const total = (pid) => s.result.rows[s.players.findIndex((p) => p.id === pid)].total;
  assert.deepEqual(r.scores, Object.fromEntries(s.players.map((p) => [p.id, total(p.id)])));
  const firsts = r.sides.filter((x) => x.place === 1).map((x) => s.players.findIndex((p) => p.id === x.players[0]));
  assert.deepEqual(firsts.sort(), [...s.result.winners].sort());
  for (const a of r.sides) for (const b of r.sides) if (total(a.players[0]) > total(b.players[0])) assert.ok(a.place < b.place);
});
