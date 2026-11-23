import test from "node:test";
import assert from "node:assert/strict";
import { Table, blank } from "./helpers.js";

const BIG = { players56: true };

test("5-6 players: a bigger bank and development deck", () => {
  const t = new Table(6, BIG);
  assert.equal(t.view(0).devDeck, 34);
  assert.equal(t.view(0).bank.ore, 24);
  assert.equal(new Table(4).view(0).devDeck, 25);
  assert.equal(new Table(4).view(0).bank.ore, 19);
  assert.equal(t.view(0).players.length, 6);
});

test("Special Building Phase: after each turn the other players build in seat order, then the next player rolls", () => {
  const t = blank(5, BIG);
  for (let i = 0; i < 5; i++) t.give(i, { ore: 1 });
  t.mainOf(0);
  t.do(0, { type: "endTurn" });
  assert.equal(t.view(0).phase, "special");
  assert.deepEqual(t.view(0).special, { player: 1, order: [1, 2, 3, 4] });
  for (const seat of [1, 2, 3, 4]) {
    assert.deepEqual(t.view(-1).waiting, [seat]);
    assert.throws(() => t.do((seat % 4) + 1, { type: "pass" }), /not your move/);
    t.do(seat, { type: "pass" });
  }
  assert.equal(t.view(0).phase, "roll");
  assert.equal(t.current, 1);
  t.mainOf(1);
  t.do(1, { type: "endTurn" });
  assert.deepEqual(t.view(0).special.order, [2, 3, 4, 0]);
});

test("Special Building Phase: players with no cards are passed over, and with nobody able to build the next turn starts", () => {
  const t = blank(6, BIG);
  t.give(3, { brick: 1 });
  t.mainOf(0);
  t.do(0, { type: "endTurn" });
  assert.equal(t.view(0).special.player, 3);
  t.do(3, { type: "pass" });
  assert.deepEqual([t.view(0).phase, t.current], ["roll", 1]);
  t.clearHand(3);
  t.roll();
  t.do(1, { type: "endTurn" });
  assert.deepEqual([t.view(0).phase, t.current], ["roll", 2]);
});

test("Special Building Phase: building and buying only, no trades, cards, rolls or ship moves", () => {
  const t = blank(5, BIG), c = t.chain(2);
  t.building(c.vertices[0], 2).give(2, { brick: 5, lumber: 1, ore: 1, wool: 1, grain: 1 }).give(0, { ore: 1 });
  t.s.players[2].dev.push({ type: "monopoly", turn: 0 });
  t.s.devDeck.push("yearOfPlenty");
  t.mainOf(0);
  t.do(0, { type: "endTurn" });
  assert.equal(t.view(0).special.player, 2);
  for (const a of [{ type: "bankTrade", give: "brick", want: "ore" }, { type: "offer", give: { brick: 1 }, want: { ore: 1 } }, { type: "playDev", card: "monopoly", resource: "ore" }, { type: "roll" }, { type: "endTurn" }]) {
    assert.throws(() => t.do(2, a), /cannot do that right now/, a.type);
  }
  t.do(2, { type: "build", kind: "road", at: c.edges[0] });
  t.do(2, { type: "buyDev" });
  assert.equal(t.view(2).board.roads[c.edges[0]].owner, 2);
  assert.equal(t.view(2).players[2].devCount, 2);
  t.do(2, { type: "pass" });
  t.turnOf(2);
  t.do(2, { type: "playDev", card: "yearOfPlenty", resources: ["ore", "wool"] });
});

test("Special Building Phase: reaching the target there does not win until your own turn", () => {
  const t = blank(5, BIG), c = t.chain(1);
  t.building(c.vertices[0], 3).give(3, { grain: 2, ore: 3 });
  for (let i = 0; i < 8; i++) t.s.players[3].dev.push({ type: "vp", turn: 0 });
  t.mainOf(0);
  t.do(0, { type: "endTurn" });
  t.do(3, { type: "build", kind: "city", at: c.vertices[0] });
  assert.equal(t.view(3).players[3].vp, 10);
  assert.equal(t.view(3).phase, "special");
  t.do(3, { type: "pass" });
  assert.equal(t.view(3).winner, null);
  t.turnOf(2);
  t.endTurn();
  assert.equal(t.view(3).winner, 3);
});

test("a 4-player game has no Special Building Phase", () => {
  const t = blank(4);
  t.give(1, { brick: 3 });
  t.mainOf(0);
  t.do(0, { type: "endTurn" });
  assert.deepEqual([t.view(0).phase, t.current, t.view(0).special], ["roll", 1, null]);
  assert.throws(() => t.do(1, { type: "pass" }));
});

test("Cities & Knights special building: knights, walls and improvements may be bought, knights may not act", () => {
  const t = blank(5, { ...BIG, ck: true }), c = t.chain(2);
  t.building(c.vertices[0], 1, "city").line(c.edges, 1).knight(c.vertices[1], 1, 1, true).give(1, { wool: 2, ore: 2, brick: 2, paper: 1, grain: 1 });
  t.s.players[1].progress.push("warlord");
  t.s.barbarian.attacks = 1;
  t.mainOf(0);
  t.do(0, { type: "endTurn" });
  assert.equal(t.view(1).special.player, 1);
  assert.throws(() => t.do(1, { type: "moveKnight", from: c.vertices[1], to: c.vertices[2] }), /cannot do that right now/);
  for (const a of [{ type: "chase", at: c.vertices[1] }, { type: "playProgress", card: "warlord" }, { type: "bankTrade", give: "brick", want: "ore" }, { type: "offer", give: { brick: 1 }, want: { ore: 1 } }]) assert.throws(() => t.do(1, a), /cannot do that right now/, a.type);
  t.do(1, { type: "build", kind: "knight", at: c.vertices[2] });
  t.do(1, { type: "build", kind: "wall", at: c.vertices[0] });
  t.do(1, { type: "improve", track: "science" });
  t.do(1, { type: "activate", at: c.vertices[2] });
  t.do(1, { type: "promote", at: c.vertices[1] });
  assert.equal(t.view(1).players[1].improvements.science, 1);
  assert.deepEqual([t.view(1).board.knights[c.vertices[1]].level, t.view(1).board.knights[c.vertices[2]].active], [2, true]);
  assert.equal(t.view(1).players[1].cards, 0);
});
