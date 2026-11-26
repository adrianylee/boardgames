// The roll log: every throw of the food dice is recorded in s.rolls for the clients to animate.
import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view } from "../src/engine.js";
import { refillFeeder, ROLL_KEEP } from "../src/table.js";
import { BIRDS, DICE } from "../public/rules.js";

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function table(oceania, seed = 7) {
  const rng = seeded(seed);
  const s = createRoom("ABCD", "Ana", "a");
  act(s, "a", { type: "opts", europe: false, oceania, promos: false }, rng);
  act(s, "a", { type: "start" }, rng);
  act(s, "a", { type: "setup", birds: s.players[0].setup.birds.slice(0, 2), food: ["w", "s", "f"], bonus: s.players[0].setup.bonus[0] }, rng);
  return { s, rng };
}
const inSet = (s, faces) => faces.every((f) => DICE[s.dice].includes(f));

for (const oceania of [false, true]) {
  const set = oceania ? "oceania" : "base";
  test(`feeder refills are logged with ${set} faces`, () => {
    const { s, rng } = table(oceania);
    assert.equal(s.dice, set);
    const start = s.rolls.at(-1);
    assert.equal(start.kind, "feeder");
    assert.deepEqual(start.faces, s.feeder);
    refillFeeder(s, rng);
    const again = s.rolls.at(-1);
    assert.equal(again.kind, "feeder");
    assert.equal(again.faces.length, 5);
    assert.deepEqual(again.faces, s.feeder);
    assert.ok(inSet(s, again.faces));
    assert.ok(again.id > start.id);
    assert.ok(again.duration >= 3000 && again.duration <= 5000);
    assert.ok(Number.isInteger(again.seed) && again.seed >= 0 && again.seed < 2 ** 32);
    assert.notEqual(again.seed, start.seed);
    assert.ok(Math.abs(again.at - Date.now()) < 5000);
  });

  test(`a hunt outside the feeder is logged as one outside throw (${set})`, () => {
    const { s, rng } = table(oceania);
    const kestrel = BIRDS.find((b) => b.name === "American Kestrel");
    s.players[0].board.grassland.push({ id: kestrel.id, eggs: 0, cache: 0, tuck: 0 });
    s.q = []; s.turn = 0; s.feeder = ["f", "f"];
    const before = s.rolls.length;
    s.q = [{ p: 0, k: "layOn" }, { p: 0, k: "power", hab: "grassland", i: 0 }];
    act(s, "a", { type: "skip" }, rng);
    const log = s.rolls.slice(before);
    assert.equal(log.length, 1);
    assert.equal(log[0].kind, "outside");
    assert.equal(log[0].faces.length, 3, "5 dice minus the 2 left in the feeder");
    assert.ok(inSet(s, log[0].faces));
    assert.deepEqual(s.feeder, ["f", "f"], "a hunt does not touch the feeder");
  });
}

test("the roll log stays bounded and views carry it with serverNow", () => {
  const { s, rng } = table(true);
  const ids = [];
  for (let i = 0; i < ROLL_KEEP * 3; i++) { refillFeeder(s, rng); ids.push(s.rolls.at(-1).id); }
  assert.equal(s.rolls.length, ROLL_KEEP);
  assert.deepEqual(s.rolls.map((r) => r.id), ids.slice(-ROLL_KEEP));
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  const v = view(s, "a");
  assert.deepEqual(v.rolls, s.rolls);
  assert.ok(Math.abs(v.serverNow - Date.now()) < 5000);
});

test("logging dice never draws from the game rng", () => {
  const { s } = table(false);
  let draws = 0;
  const counting = () => { draws++; return 0.5; };
  refillFeeder(s, counting);
  assert.equal(draws, 5);
});
