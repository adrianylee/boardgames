// The steal fan (catan-steal-contract.md): the thief aims, the victim may shuffle, the thief picks a face-down slot.
import test from "node:test";
import assert from "node:assert/strict";
import { blank } from "./helpers.js";
import { apply } from "../src/engine.js";

const hexOf = (t, terrain) => t.geo.hexes.find((h) => h.terrain === terrain);
const total = (hand) => Object.values(hand).reduce((a, b) => a + b, 0);
/** Seat 0 rolls a 7 with seat 1 (and optionally seat 2) on a forest hex, and moves the robber there. */
function robbed({ one = { brick: 1, lumber: 1, wool: 1, ore: 1 }, two = null } = {}) {
  const t = blank(3), hex = hexOf(t, "forest");
  t.building(hex.corners[0], 1).give(1, one);
  if (two) t.building(hex.corners[3], 2).give(2, two);
  t.roll((e) => e.total === 7);
  t.do(0, { type: "moveRobber", hex: hex.id });
  return t;
}

test("one eligible victim is aimed at automatically and everyone sees the open steal without card names", () => {
  const t = robbed();
  assert.equal(t.view(0).phase, "stealPick");
  assert.deepEqual(t.view(-1).waiting, [0], "the thief must act");
  for (const seat of [0, 1, 2, -1]) {
    const v = t.view(seat);
    assert.deepEqual(v.steal, { thief: 0, victim: 1, slots: 4, shuffles: 0, cause: "robber" });
    assert.ok(!JSON.stringify(v.prompt).includes("order") && !JSON.stringify(v.steal).includes("order"));
  }
  assert.deepEqual({ ...t.event("stealAim"), seq: 0 }, { type: "stealAim", by: 0, from: 1, cause: "robber", slots: 4, seq: 0 });
  assert.deepEqual(t.view(0).legal.stealPick, [0, 1, 2, 3]);
  assert.equal(t.view(1).legal.shuffleHand, true);
  assert.equal(t.view(2).legal.shuffleHand, undefined);
});

test("only the victim may shuffle, as often as they like; each shuffle is announced and counted", () => {
  const t = robbed();
  assert.throws(() => t.do(0, { type: "shuffleHand" }), /Nobody is choosing from your hand/);
  assert.throws(() => t.do(2, { type: "shuffleHand" }), /Nobody is choosing from your hand/);
  for (let i = 1; i <= 3; i++) {
    t.do(1, { type: "shuffleHand" });
    assert.deepEqual({ ...t.event("stealShuffle"), seq: 0 }, { type: "stealShuffle", by: 1, shuffles: i, seq: 0 });
  }
  assert.equal(t.view(2).steal.shuffles, 3);
  t.do(0, { type: "stealPick", slot: 0 });
  assert.throws(() => t.do(1, { type: "shuffleHand" }), /Nobody is choosing from your hand/, "the steal is closed");
});

test("only the thief picks, and only a real slot", () => {
  const t = robbed();
  assert.throws(() => t.do(1, { type: "stealPick", slot: 0 }), /not your move/);
  assert.throws(() => t.do(2, { type: "stealPick", slot: 0 }), /not your move/);
  for (const slot of [-1, 4, 1.5, "x"]) assert.throws(() => t.do(0, { type: "stealPick", slot }), /Choose one of their cards/);
  t.do(0, { type: "stealPick", slot: 3 });
  assert.equal(total(t.hand(0)), 1);
  assert.equal(total(t.hand(1)), 3);
  assert.equal(t.view(0).steal, null);
  assert.equal(t.view(0).phase, "main");
});

test("shuffling changes which card sits in each slot", () => {
  const t = robbed(), seen = new Set();
  let s = t.s;
  for (let i = 0; i < 12; i++) {
    seen.add(Object.entries(apply(s, "id0", { type: "stealPick", slot: 0 }).state.players[0].hand).find(([, n]) => n)[0]);
    s = apply(s, "id1", { type: "shuffleHand" }).state;
  }
  assert.ok(seen.size > 1, `slot 0 held ${[...seen]} across 12 shuffles`);
});

test("the stolen card is named only to the thief and the victim, in views and in events", () => {
  const t = robbed({ one: { ore: 1 } });
  t.do(1, { type: "shuffleHand" });
  t.do(0, { type: "stealPick", slot: 0 });
  const steal = (seat) => t.view(seat).events.find((e) => e.type === "steal");
  assert.deepEqual({ ...steal(0), seq: 0 }, { type: "steal", by: 0, from: 1, slot: 0, cause: "robber", card: "ore", seq: 0 });
  assert.equal(steal(1).card, "ore");
  for (const seat of [2, -1]) {
    const v = t.view(seat);
    assert.deepEqual({ ...steal(seat), seq: 0 }, { type: "steal", by: 0, from: 1, slot: 0, cause: "robber", seq: 0 });
    assert.ok(v.events.filter((e) => e.type.startsWith("steal")).every((e) => !("card" in e) && !("cards" in e)), `seat ${seat} sees no card in any steal event`);
    assert.equal(v.players[0].hand, null);
  }
});

test("a single-card victim offers one slot", () => {
  const t = robbed({ one: { grain: 1 } });
  assert.equal(t.view(2).steal.slots, 1);
  assert.throws(() => t.do(0, { type: "stealPick", slot: 1 }), /Choose one of their cards/);
  t.do(0, { type: "stealPick", slot: 0 });
  assert.deepEqual([t.hand(0).grain, t.hand(1).grain], [1, 0]);
});

test("players with no cards are never eligible: the other victim is aimed at, or nobody is robbed", () => {
  const t = robbed({ one: {}, two: { wool: 2 } });
  assert.equal(t.view(0).phase, "stealPick");
  assert.equal(t.view(0).steal.victim, 2);
  const none = robbed({ one: {} });
  assert.equal(none.view(0).phase, "main");
  assert.equal(none.view(0).steal, null);
  assert.equal(none.event("stealAim"), undefined);
});

test("with several eligible victims the thief aims first, then picks", () => {
  const t = robbed({ one: { ore: 1 }, two: { wool: 1, grain: 1 } });
  assert.equal(t.view(0).phase, "stealAim");
  assert.deepEqual(t.view(0).legal.stealAim, [1, 2]);
  assert.equal(t.view(0).steal, null);
  assert.throws(() => t.do(0, { type: "stealPick", slot: 0 }), /Choose who to steal from first/);
  assert.throws(() => t.do(1, { type: "stealAim", victim: 2 }), /not your move/);
  assert.throws(() => t.do(0, { type: "stealAim", victim: 0 }));
  t.do(0, { type: "stealAim", victim: 2 });
  assert.deepEqual(t.view(1).steal, { thief: 0, victim: 2, slots: 2, shuffles: 0, cause: "robber" });
  t.do(0, { type: "stealPick", slot: 1 });
  assert.deepEqual([total(t.hand(0)), total(t.hand(1)), total(t.hand(2))], [1, 1, 1]);
});

test("the Knight development card steals through the fan with cause knight", () => {
  const t = blank(3), hex = hexOf(t, "hills");
  t.building(hex.corners[0], 2).give(2, { lumber: 2 });
  t.s.players[0].dev.push({ type: "knight", turn: 0 });
  t.mainOf(0);
  t.do(0, { type: "playDev", card: "knight" });
  t.do(0, { type: "moveRobber", hex: hex.id });
  assert.equal(t.view(1).steal.cause, "knight");
  t.do(0, { type: "stealPick", slot: 0 });
  assert.equal(t.event("steal").cause, "knight");
  assert.equal(t.hand(0).lumber, 1);
});

test("Cities & Knights: commodities count, and the Bishop chains one steal per victim in seat order", () => {
  const t = blank(4, { ck: true }), hex = hexOf(t, "pasture");
  t.building(hex.corners[0], 3).building(hex.corners[2], 1).building(hex.corners[4], 2);
  t.give(1, { paper: 1 }).give(3, { ore: 1, coin: 1 });
  t.s.players[0].progress.push("bishop");
  t.s.barbarian.attacks = 1;
  t.mainOf(0);
  t.clearHand(0);
  t.do(0, { type: "playProgress", card: "bishop" });
  t.do(0, { type: "moveRobber", hex: hex.id });
  assert.deepEqual(t.view(2).steal, { thief: 0, victim: 1, slots: 1, shuffles: 0, cause: "bishop" }, "seat 1 first; seat 2 has no cards");
  assert.throws(() => t.do(3, { type: "shuffleHand" }), /Nobody is choosing/, "the next victim cannot shuffle yet");
  t.do(0, { type: "stealPick", slot: 0 });
  assert.deepEqual(t.view(2).steal, { thief: 0, victim: 3, slots: 2, shuffles: 0, cause: "bishop" });
  t.do(3, { type: "shuffleHand" });
  t.do(0, { type: "stealPick", slot: 1 });
  assert.equal(t.view(0).steal, null);
  assert.equal(t.view(0).phase, "main");
  assert.equal(t.hand(0).paper, 1);
  assert.equal(total(t.hand(0)), 2);
  assert.equal(total(t.hand(3)), 1);
  assert.deepEqual(t.view(0).events.filter((e) => e.type === "steal").map((e) => e.from), [1, 3]);
});
