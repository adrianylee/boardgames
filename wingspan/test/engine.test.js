import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view } from "../src/engine.js";
import { BIRDS, BIRD, covers, autoPay, rankPoints, powerText, powerColor, tally, BONUS, GOALS } from "../public/rules.js";

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function table(n = 2, opts = {}, seed = 7) {
  const rng = seeded(seed);
  const s = createRoom("ABCD", "Ana", "a");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "a", { type: "opts", ...opts }, rng);
  act(s, "a", { type: "start" }, rng);
  for (const p of s.players) act(s, p.id, { type: "setup", birds: p.setup.birds.slice(0, 2), food: ["w", "s", "f"], bonus: p.setup.bonus[0] }, rng);
  return { s, rng };
}

test("deck data is complete and every power has card text", () => {
  assert.ok(BIRDS.length > 240);
  for (const b of BIRDS) {
    assert.ok(b.name && b.hab.length && b.nest && b.len > 0 && b.cols.length === 3, b.name);
    if (b.power) assert.notEqual(powerText(b.power), b.power, `${b.name} ${b.power}`);
  }
  assert.equal(new Set(BIRDS.map((b) => b.name)).size, BIRDS.length);
  assert.ok(BONUS.length >= 30 && GOALS.length >= 20);
});

test("payment: exact, wild nectar, two-for-one, alternatives", () => {
  const b = { cost: ["s", "b"], alt: false };
  assert.ok(covers(b, ["s", "b"]));
  assert.ok(!covers(b, ["s", "s"]));
  assert.ok(covers(b, ["s", "w", "w"]));
  assert.ok(covers(b, ["s", "n"], true));
  assert.ok(!covers(b, ["s", "n"], false));
  assert.ok(covers({ cost: ["w", "b"], alt: true }, ["b"]));
  assert.ok(covers({ cost: ["*"], alt: false }, ["m"]));
  assert.deepEqual(autoPay(b, { s: 1, b: 0, w: 2, f: 0, m: 0, n: 0 }).sort(), ["s", "w", "w"]);
  assert.equal(autoPay(b, { s: 1, b: 0, w: 0, f: 0, m: 0, n: 0 }), null);
});

test("goal ranking shares tied places and ignores zero", () => {
  assert.deepEqual(rankPoints([3, 5, 0], [4, 1, 0]), [1, 4, 0]);
  assert.deepEqual(rankPoints([2, 2, 1], [5, 2, 1]), [3, 3, 1]);
  assert.deepEqual(rankPoints([0, 0], [5, 2]), [0, 0]);
});

test("setup keeps five things and a bonus card", () => {
  const { s } = table(3);
  assert.equal(s.phase, "play");
  for (const p of s.players) { assert.equal(p.hand.length, 2); assert.equal(p.bonus.length, 1); assert.equal(p.food.w + p.food.s + p.food.f, 3); }
  assert.equal(s.tray.length, 3); assert.equal(s.feeder.length, 5);
});

test("play a bird pays food and the column's egg cost", () => {
  const { s, rng } = table(2);
  const pi = s.turn, p = s.players[pi];
  p.food = { w: 5, s: 5, f: 5, b: 5, m: 5, n: 0 };
  const id = BIRDS.find((b) => b.set === "b" && b.hab.includes("forest") && !b.power && b.cost.length <= 3).id;
  p.hand.push(id);
  act(s, p.id, { type: "play", bird: id, hab: "forest" }, rng);
  assert.equal(p.board.forest.length, 1); assert.equal(p.used, 1); assert.equal(p.cubes.play, 1);
  assert.notEqual(s.turn, pi);
  // second column costs an egg
  const q = s.players[s.turn]; q.food = { w: 5, s: 5, f: 5, b: 5, m: 5, n: 0 };
  q.board.forest.push({ id: "b2", eggs: 0, cache: 0, tuck: 0 });
  q.hand.push(id);
  assert.throws(() => act(s, q.id, { type: "play", bird: id, hab: "forest" }, rng), /egg/);
});

test("gain food takes dice, lay eggs fills birds, draw cards takes from tray", () => {
  const { s, rng } = table(2);
  let p = s.players[s.turn];
  act(s, p.id, { type: "action", hab: "forest" }, rng);
  const before = Object.values(p.food).reduce((a, n) => a + n, 0);
  act(s, p.id, { type: "die", i: 0 }, rng);
  assert.equal(Object.values(p.food).reduce((a, n) => a + n, 0), before + 1);
  p = s.players[s.turn];
  const plain = BIRDS.find((b) => !b.power && b.eggs >= 2).id;
  p.board.grassland.push({ id: plain, eggs: 0, cache: 0, tuck: 0 });
  act(s, p.id, { type: "action", hab: "grassland" }, rng);
  // 1 bird in the meadow: 2 eggs, and column 2 offers a trade
  if (view(s, p.id).prompt.k === "trade") act(s, p.id, { type: "skip" }, rng);
  act(s, p.id, { type: "egg", hab: "grassland", i: 0 }, rng);
  act(s, p.id, { type: "egg", hab: "grassland", i: 0 }, rng);
  assert.equal(p.board.grassland[0].eggs, 2);
  p = s.players[s.turn];
  const hand = p.hand.length;
  act(s, p.id, { type: "action", hab: "wetland" }, rng);
  act(s, p.id, { type: "draw", from: 0 }, rng);
  assert.equal(p.hand.length, hand + 1);
  assert.equal(s.tray.length, 3);
});

test("brown powers fire right to left after the row's action", () => {
  const { s, rng } = table(2);
  const p = s.players[s.turn];
  const gs = BIRDS.find((b) => b.power === "gs:w"), lt = BIRDS.find((b) => b.power === "lt");
  p.board.forest.push({ id: gs.id, eggs: 0, cache: 0, tuck: 0 }, { id: lt.id, eggs: 0, cache: 0, tuck: 0 });
  const w = p.food.w;
  act(s, p.id, { type: "action", hab: "forest" }, rng);
  while (view(s, p.id).prompt?.k === "trade" || view(s, p.id).prompt?.k === "food") {
    const k = view(s, p.id).prompt.k;
    act(s, p.id, k === "trade" ? { type: "skip" } : { type: "die", i: 0 }, rng);
  }
  assert.ok(p.food.w >= w + 1);
  assert.equal(p.board.forest[1].eggs, 1);
});

test("a full game reaches scoring with goals, bonus and winners", () => {
  for (const opts of [{}, { europe: true, oceania: true }, { goals: "friendly", oceania: true }]) {
    const { s, rng } = table(3, opts, 11);
    let guard = 0;
    while (s.phase === "play" && guard++ < 5000) {
      const it = s.q[0], pi = it ? it.p : s.turn, p = s.players[pi], v = view(s, p.id).prompt;
      try {
        if (v.k === "act") {
          const playable = p.hand.find((id) => BIRD[id].hab.some((h) => p.board[h].length < 5) && autoPay(BIRD[id], p.food, s.opts.oceania));
          const hab = playable && BIRD[playable].hab.find((h) => p.board[h].length < 5);
          const eggs = HABS_EGGS(p);
          if (playable && eggs >= [0, 1, 1, 2, 2][p.board[hab].length]) act(s, p.id, { type: "play", bird: playable, hab }, rng);
          else act(s, p.id, { type: "action", hab: ["forest", "grassland", "wetland"][guard % 3] }, rng);
        } else if (v.k === "food") act(s, p.id, s.feeder.length ? { type: "die", i: 0 } : { type: "reroll" }, rng);
        else if (v.k === "eggs" || v.k === "layOn") { const t = ["forest", "grassland", "wetland"].flatMap((h) => p.board[h].map((x, i) => ({ h, i, x }))).find((o) => o.x.eggs < BIRD[o.x.id].eggs); act(s, p.id, t ? { type: "egg", hab: t.h, i: t.i } : { type: "skip" }, rng); }
        else if (v.k === "cards") act(s, p.id, { type: "draw", from: "deck" }, rng);
        else if (v.k === "chooseFood") act(s, p.id, { type: "food", f: "s" }, rng);
        else if (v.k === "bonusPick") act(s, p.id, { type: "bonus", id: v.opts[0] }, rng);
        else act(s, p.id, { type: "skip" }, rng);
      } catch (e) { act(s, p.id, { type: "action", hab: "wetland" }, rng); }
    }
    if (process.env.SHOW) console.log(JSON.stringify(s.final), s.events.slice(-12).map((e) => e.msg));
    assert.equal(s.phase, "over", JSON.stringify(opts));
    assert.equal(s.goalCounts.length, 4);
    for (const p of s.players) assert.equal(p.goalPts.length, 4);
    assert.ok(s.winners.length >= 1);
    assert.ok(s.final.every((t) => t.total === t.birds + t.bonus + t.goals + t.eggs + t.cache + t.tuck + t.nectar));
  }
});
const HABS_EGGS = (p) => ["forest", "grassland", "wetland"].flatMap((h) => p.board[h]).reduce((a, x) => a + x.eggs, 0);

test("power colours", () => {
  assert.equal(powerColor("gs:w"), "brown"); assert.equal(powerColor("Wd:1"), "white"); assert.equal(powerColor("Pe:c"), "pink");
  assert.equal(powerColor("Tg:s"), "teal"); assert.equal(powerColor("Yl:g"), "yellow");
});
