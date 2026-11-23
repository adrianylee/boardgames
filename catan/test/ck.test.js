import test from "node:test";
import assert from "node:assert/strict";
import { Table, blank } from "./helpers.js";
import { PROGRESS } from "../src/engine.js";

const CK = { ck: true };
const total = (hand) => Object.values(hand).reduce((a, b) => a + b, 0);
const spots = (t) => t.geo.vertices.filter((v) => v.land && v.nbrs.length === 3).map((v) => v.id).filter((_, i) => i % 5 === 0);
const hexOf = (t, terrain) => t.geo.hexes.find((h) => h.terrain === terrain);
const gate = (track, red) => (e) => e.event === track && e.dice[1] === red && e.total !== 7;
const attack = (t) => { t.s.barbarian.pos = 6; return t.roll((e) => e.event === "ship" && e.total !== 7); };

test("setup: the second placement is a city that pays one resource per adjacent hex; there are no development cards", () => {
  const t = new Table(3, CK).setup();
  for (let seat = 0; seat < 3; seat++) {
    const mine = Object.values(t.view(seat).board.buildings).filter((b) => b.owner === seat).map((b) => b.type).sort();
    assert.deepEqual(mine, ["city", "settlement"]);
    assert.equal(t.view(seat).players[seat].vp, 3);
    const hand = t.hand(seat);
    assert.equal(hand.paper + hand.cloth + hand.coin, 0);
    assert.ok(total(hand) <= 3);
  }
  assert.equal(t.view(0).devDeck, 0);
  t.give(t.current, { ore: 1, wool: 1, grain: 1 });
  t.mainOf(t.current);
  assert.throws(() => t.do(t.current, { type: "buyDev" }), /no development cards/);
  assert.equal(t.view(0).largestArmy.owner, null);
});

test("the progress decks hold the 54 printed cards, 18 per colour", () => {
  const per = { trade: 0, politics: 0, science: 0 };
  for (const def of Object.values(PROGRESS)) per[def.track] += def.n;
  assert.deepEqual(per, { trade: 18, politics: 18, science: 18 });
  assert.equal(Object.keys(PROGRESS).length, 25);
  assert.deepEqual(new Table(3, CK).view(0).progressDecks, per);
  assert.deepEqual(Object.keys(PROGRESS).filter((c) => PROGRESS[c].vp).sort(), ["constitution", "printer"]);
});

test("cities produce a commodity with the resource on forest, pasture and mountains, and two resources elsewhere", () => {
  for (const [terrain, expected] of [["forest", { lumber: 1, paper: 1 }], ["pasture", { wool: 1, cloth: 1 }], ["mountains", { ore: 1, coin: 1 }], ["fields", { grain: 2 }], ["hills", { brick: 2 }]]) {
    const t = blank(3, CK), hex = hexOf(t, terrain), n = t.s.board.numbers[hex.id];
    t.building(hex.corners[0], 0, "city").building(hex.corners[3], 1);
    t.roll((e) => e.total === n && e.event !== "ship");
    const got = (v) => Object.fromEntries(t.event("produce").gains.filter((g) => g.hex === hex.id && g.vertex === v).map((g) => [g.item, g.n]));
    assert.deepEqual(got(hex.corners[0]), expected, terrain);
    assert.equal(Object.values(got(hex.corners[3])).join(), "1", "a settlement still earns one resource");
    for (const [item, k] of Object.entries(expected)) assert.ok(t.hand(0)[item] >= k);
  }
});

test("city improvements cost 1, 2, 3 ... commodities of the track's kind and need a city", () => {
  const t = blank(3, CK), [a, b] = spots(t);
  t.building(a, 0).building(b, 1, "city").give(0, { cloth: 1 }).give(1, { cloth: 6, coin: 1 });
  t.mainOf(0);
  assert.throws(() => t.do(0, { type: "improve", track: "trade" }), /need a city/);
  t.mainOf(1);
  assert.throws(() => t.do(1, { type: "improve", track: "science" }), /afford/);
  for (const [level, left] of [[1, 5], [2, 3], [3, 0]]) {
    t.do(1, { type: "improve", track: "trade" });
    assert.equal(t.view(0).players[1].improvements.trade, level);
    assert.equal(t.hand(1).cloth, left);
  }
  t.do(1, { type: "improve", track: "politics" });
  assert.deepEqual(t.view(0).players[1].improvements, { trade: 3, politics: 1, science: 0 });
});

test("Trading House (trade level 3) trades commodities 2:1", () => {
  const t = blank(3, CK);
  t.give(0, { paper: 4 });
  t.mainOf(0);
  assert.equal(t.view(0).players[0].rates.paper, 4);
  t.s.players[0].improvements.trade = 3;
  const rates = t.view(0).players[0].rates;
  assert.deepEqual([rates.paper, rates.cloth, rates.coin, rates.ore], [2, 2, 2, 4]);
  t.do(0, { type: "bankTrade", give: "paper", want: "coin", n: 2 });
  assert.deepEqual([t.hand(0).paper, t.hand(0).coin], [0, 2]);
});

test("Aqueduct (science level 3) grants a resource of choice when a non-7 roll produces nothing for you", () => {
  const t = blank(3, CK), hex = hexOf(t, "hills"), n = t.s.board.numbers[hex.id];
  t.building(hex.corners[0], 1);
  t.s.players[0].improvements.science = 3;
  t.s.players[1].improvements.science = 3;
  t.roll((e) => e.total === n && e.event === "trade");
  assert.equal(t.view(0).phase, "pick");
  assert.deepEqual(t.view(0).prompt.need, { 0: 1 }, "seat 1 produced brick and gets nothing extra");
  assert.equal(t.view(0).prompt.why[0], "aqueduct");
  assert.throws(() => t.do(0, { type: "pick", cards: ["coin"] }), "a resource, not a commodity");
  t.do(0, { type: "pick", cards: ["ore"] });
  assert.equal(t.hand(0).ore, 1);
  t.do(0, { type: "endTurn" });
  t.roll((e) => e.total === 7 && e.event === "trade");
  assert.equal(t.view(0).phase, "main", "no Aqueduct on a 7");
});

test("the first to reach level 4 gets the metropolis (2 points); reaching level 5 takes it from a level-4 holder for good", () => {
  const t = blank(3, CK), [a, b] = spots(t);
  t.building(a, 0, "city").building(b, 1, "city").give(0, { cloth: 9 }).give(1, { cloth: 9 });
  t.s.players[0].improvements.trade = 3;
  t.s.players[1].improvements.trade = 3;
  t.mainOf(0);
  t.do(0, { type: "improve", track: "trade" });
  assert.equal(t.view(0).metropolis.trade, 0);
  assert.equal(t.view(0).board.buildings[a].metropolis, "trade");
  assert.equal(t.view(0).players[0].vp, 4);
  assert.deepEqual({ ...t.event("metropolis"), seq: 0 }, { type: "metropolis", player: 0, track: "trade", vertex: a, from: null, seq: 0 });
  t.mainOf(1);
  t.do(1, { type: "improve", track: "trade" });
  assert.equal(t.view(0).metropolis.trade, 0, "level 4 against level 4 changes nothing");
  t.do(1, { type: "improve", track: "trade" });
  assert.equal(t.view(0).metropolis.trade, 1);
  assert.equal(t.view(0).board.buildings[a].metropolis, null);
  assert.equal(t.view(0).board.buildings[b].metropolis, "trade");
  assert.deepEqual([t.view(0).players[0].vp, t.view(0).players[1].vp], [2, 4]);
  t.mainOf(0);
  t.do(0, { type: "improve", track: "trade" });
  assert.equal(t.view(0).metropolis.trade, 1, "a metropolis held at level 5 is safe");
});

test("with two free cities the builder chooses which becomes the metropolis", () => {
  const t = blank(3, CK), [a, b] = spots(t);
  t.building(a, 0, "city").building(b, 0, "city").give(0, { coin: 4 });
  t.s.players[0].improvements.politics = 3;
  t.mainOf(0);
  assert.deepEqual(t.view(0).legal.metropolisCities.sort(), [a, b].sort());
  assert.throws(() => t.do(0, { type: "improve", track: "politics" }), /Choose the city/);
  t.do(0, { type: "improve", track: "politics", city: b });
  assert.equal(t.view(0).board.buildings[b].metropolis, "politics");
});

test("a city gate on the event die deals progress cards to players whose level reaches the red die", () => {
  const t = blank(3, CK);
  t.s.players[0].improvements.trade = 1;
  t.s.players[2].improvements.trade = 3;
  t.roll(gate("trade", 3));
  assert.deepEqual([0, 1, 2].map((i) => t.view(0).players[i].progressCount), [0, 0, 1], "level 1 draws on red 1-2, level 3 on red 1-4");
  const draw = (seat) => t.view(seat).events.find((e) => e.type === "progressDraw");
  assert.equal(draw(2).card, t.view(2).players[2].progress[0]);
  assert.equal(draw(0).card, undefined, "others see only that a card was drawn");
  assert.equal(t.view(0).players[2].progress, null);
  assert.equal(t.view(0).progressDecks.trade, 17);
  t.do(0, { type: "endTurn" });
  t.roll(gate("trade", 2));
  assert.deepEqual([0, 1, 2].map((i) => t.view(0).players[i].progressCount), [1, 0, 2]);
  t.do(1, { type: "endTurn" });
  t.roll(gate("trade", 5));
  assert.deepEqual([0, 1, 2].map((i) => t.view(0).players[i].progressCount), [1, 0, 2]);
});

test("a hand holds 4 progress cards: drawing a fifth forces a discard", () => {
  const t = blank(3, CK);
  t.s.players[0].improvements.trade = 2;
  t.s.players[0].progress = ["spy", "spy", "mining", "crane"];
  t.roll(gate("trade", 1));
  assert.equal(t.view(0).phase, "progressDiscard");
  assert.deepEqual(t.view(-1).waiting, [0]);
  assert.throws(() => t.do(0, { type: "endTurn" }));
  assert.throws(() => t.do(0, { type: "discardProgress", card: "bishop" }));
  t.do(0, { type: "discardProgress", card: "spy" });
  assert.equal(t.view(0).players[0].progress.length, 4);
  assert.equal(t.view(0).phase, "main");
});

test("Printer and Constitution are shown at once, score 1 point and do not count toward the hand", () => {
  const t = blank(3, CK);
  t.s.players[0].improvements.science = 1;
  t.s.progress.science.push("printer");
  t.roll(gate("science", 1));
  assert.deepEqual(t.view(1).players[0].vpCards, ["printer"]);
  assert.equal(t.view(1).players[0].vp, 1);
  assert.equal(t.view(1).players[0].progressCount, 0);
  assert.equal(t.view(1).events.find((e) => e.type === "progressDraw").card, "printer");
});

test("knights: recruited on your road for wool and ore, activated for grain, promoted once a turn, mighty only with the Fortress", () => {
  const t = blank(3, CK), c = t.chain(2);
  t.building(c.vertices[0], 0).line(c.edges, 0).give(0, { wool: 3, ore: 3, grain: 1 });
  t.mainOf(0);
  const off = t.chain(1, undefined, new Set(c.vertices)).vertices[0];
  assert.throws(() => t.do(0, { type: "build", kind: "knight", at: off }), "no road there");
  t.do(0, { type: "build", kind: "knight", at: c.vertices[1] });
  assert.deepEqual(t.view(1).board.knights[c.vertices[1]], { owner: 0, level: 1, active: false, activatedTurn: 0, promotedTurn: 0 });
  assert.ok(!t.view(0).legal.settlement.includes(c.vertices[1]), "a knight occupies its intersection");
  assert.throws(() => t.do(0, { type: "build", kind: "knight", at: c.vertices[1] }));
  t.do(0, { type: "activate", at: c.vertices[1] });
  assert.equal(t.view(1).board.knights[c.vertices[1]].active, true);
  assert.equal(t.view(1).players[0].knightStrength, 1);
  assert.throws(() => t.do(0, { type: "activate", at: c.vertices[1] }));
  t.do(0, { type: "promote", at: c.vertices[1] });
  assert.equal(t.view(1).board.knights[c.vertices[1]].level, 2);
  assert.deepEqual([t.hand(0).wool, t.hand(0).ore, t.hand(0).grain], [1, 1, 0]);
  assert.throws(() => t.do(0, { type: "promote", at: c.vertices[1] }), /once per turn/);
  t.mainOf(0);
  assert.throws(() => t.do(0, { type: "promote", at: c.vertices[1] }), /Fortress/);
  t.s.players[0].improvements.politics = 3;
  t.do(0, { type: "promote", at: c.vertices[1] });
  assert.equal(t.view(1).players[0].knightStrength, 3);
});

test("each player has two knights of each rank", () => {
  const t = blank(3, CK), c = t.chain(3);
  t.building(c.vertices[0], 0).line(c.edges, 0).knight(c.vertices[1], 0).knight(c.vertices[2], 0).give(0, { wool: 3, ore: 3 });
  t.mainOf(0);
  assert.throws(() => t.do(0, { type: "build", kind: "knight", at: c.vertices[3] }), /no basic knights/);
  t.knight(c.vertices[1], 0, 2).knight(c.vertices[3], 0, 2);
  assert.throws(() => t.do(0, { type: "promote", at: c.vertices[2] }), /no knight of that rank/);
  assert.deepEqual(t.view(0).players[0].pieces.knights, [1, 0, 2]);
});

test("an active knight moves along its owner's roads and is spent; one activated this turn cannot act", () => {
  const t = blank(3, CK), c = t.chain(3);
  t.building(c.vertices[0], 0).line(c.edges, 0).knight(c.vertices[1], 0, 1, true).give(0, { grain: 1 });
  t.mainOf(0);
  const reach = t.view(0).legal.moveKnight[c.vertices[1]];
  assert.deepEqual(reach.move.sort(), [c.vertices[2], c.vertices[3]].sort(), "the settlement's intersection is taken");
  const off = t.chain(1, undefined, new Set(c.vertices)).vertices[0];
  assert.throws(() => t.do(0, { type: "moveKnight", from: c.vertices[1], to: off }));
  t.do(0, { type: "moveKnight", from: c.vertices[1], to: c.vertices[3] });
  assert.equal(t.view(0).board.knights[c.vertices[1]], undefined);
  assert.equal(t.view(0).board.knights[c.vertices[3]].active, false);
  t.do(0, { type: "activate", at: c.vertices[3] });
  assert.throws(() => t.do(0, { type: "moveKnight", from: c.vertices[3], to: c.vertices[2] }), /earlier turn/);
  assert.deepEqual(t.view(0).legal.moveKnight, {});
  t.mainOf(0);
  t.do(0, { type: "moveKnight", from: c.vertices[3], to: c.vertices[2] });
});

test("a stronger knight displaces a weaker one, whose owner moves it along their own roads with its status intact", () => {
  const t = blank(3, CK), c = t.chain(3), end = c.vertices[3];
  const out = t.geo.vertices[end].edges.find((e) => !c.edges.includes(e) && t.geo.edges[e].land), refuge = t.other(out, end);
  t.line(c.edges, 0).knight(c.vertices[1], 0, 2, true).knight(end, 1, 1, true).line([out], 1);
  t.mainOf(0);
  assert.deepEqual(t.view(0).legal.moveKnight[c.vertices[1]].displace, [end]);
  t.do(0, { type: "moveKnight", from: c.vertices[1], to: end });
  assert.equal(t.view(0).phase, "displaced");
  assert.deepEqual(t.view(-1).waiting, [1]);
  assert.deepEqual(t.view(1).legal.placeKnight, [refuge]);
  assert.throws(() => t.do(1, { type: "placeKnight", to: c.vertices[1] }));
  t.do(1, { type: "placeKnight", to: refuge });
  const k = t.view(0).board.knights;
  assert.deepEqual([k[end].owner, k[end].level, k[end].active], [0, 2, false]);
  assert.deepEqual([k[refuge].owner, k[refuge].level, k[refuge].active], [1, 1, true]);
  assert.equal(t.view(0).phase, "main");
});

test("a knight of equal rank cannot be displaced, and a displaced knight with nowhere to go leaves the board", () => {
  const t = blank(3, CK), c = t.chain(3), end = c.vertices[3];
  t.line(c.edges, 0).knight(c.vertices[1], 0, 2, true).knight(end, 1, 2);
  t.mainOf(0);
  assert.deepEqual(t.view(0).legal.moveKnight[c.vertices[1]].displace, []);
  assert.throws(() => t.do(0, { type: "moveKnight", from: c.vertices[1], to: end }));
  t.knight(end, 1, 1);
  t.do(0, { type: "moveKnight", from: c.vertices[1], to: end });
  assert.equal(t.view(0).phase, "main");
  assert.equal(Object.values(t.view(0).board.knights).filter((k) => k.owner === 1).length, 0);
  assert.equal(t.events.find((e) => e.action === "displaced").removed, true);
});

test("city walls cost 2 brick, raise the hand limit by 2 each, and a player has three", () => {
  const t = blank(3, CK), [a, b, c, d] = spots(t);
  t.building(a, 0, "city").give(0, { brick: 2, ore: 9 });
  t.mainOf(0);
  assert.equal(t.view(0).players[0].handLimit, 7);
  t.do(0, { type: "build", kind: "wall", at: a });
  assert.equal(t.view(1).board.buildings[a].wall, true);
  assert.equal(t.view(0).players[0].handLimit, 9);
  assert.throws(() => t.do(0, { type: "build", kind: "wall", at: a }));
  t.do(0, { type: "endTurn" });
  t.give(1, { ore: 9 });
  t.roll((e) => e.total === 7 && e.event !== "ship");
  assert.deepEqual(t.view(0).prompt.need, { 1: 4 }, "nine cards behind one wall are safe");
  t.building(b, 0, "city", { wall: true }).building(c, 0, "city", { wall: true }).building(d, 0, "city");
  assert.deepEqual(t.view(0).players[0].pieces.wall, 0);
  assert.equal(t.view(0).players[0].handLimit, 13);
});

test("the robber does not move on a 7 until the barbarians have attacked once, but hands are still discarded", () => {
  const t = blank(3, CK), hex = hexOf(t, "hills");
  t.give(1, { ore: 8 }).knight(hex.corners[0], 0, 1, true);
  t.s.robber = hex.id;
  t.roll((e) => e.total === 7 && e.event !== "ship");
  assert.equal(t.view(0).phase, "discard");
  t.do(1, { type: "discard", cards: { ore: 4 } });
  assert.equal(t.view(0).phase, "main");
  assert.equal(t.view(0).robberActive, false);
  assert.throws(() => t.do(0, { type: "chase", at: hex.corners[0] }), /barbarians/);
  t.s.barbarian.attacks = 1;
  t.do(0, { type: "chase", at: hex.corners[0] });
  assert.equal(t.view(0).phase, "robber");
  const to = t.view(0).legal.robber.robber[0].hex;
  t.do(0, { type: "moveRobber", hex: to });
  assert.equal(t.view(0).board.robber, to);
  assert.equal(t.view(0).board.knights[hex.corners[0]].active, false, "chasing the robber spends the knight");
  t.do(0, { type: "endTurn" });
  t.roll((e) => e.total === 7 && e.event !== "ship");
  assert.equal(t.view(1).phase, "robber", "after the first attack a 7 moves the robber");
});

test("the barbarian ship advances on each ship face and attacks on the seventh step", () => {
  const t = blank(3, CK);
  assert.deepEqual(t.view(0).barbarian, { pos: 0, steps: 7, attacks: 0, strength: 0, defense: 0 });
  t.roll((e) => e.event === "ship" && e.total !== 7);
  assert.equal(t.view(0).barbarian.pos, 1);
  assert.equal(t.event("barbarian").pos, 1);
  t.do(0, { type: "endTurn" });
  t.roll((e) => e.event === "trade" && e.total !== 7);
  assert.equal(t.view(0).barbarian.pos, 1);
  t.s.barbarian.pos = 6;
  t.do(1, { type: "endTurn" });
  t.roll((e) => e.event === "ship" && e.total !== 7);
  assert.deepEqual([t.view(0).barbarian.pos, t.view(0).barbarian.attacks], [0, 1]);
  assert.ok(t.event("attack"));
});

test("barbarians repelled: the strongest defender earns a Defender of Catan point and every knight is spent", () => {
  const t = blank(3, CK), [a, b, c, d] = spots(t);
  t.building(a, 0, "city").building(b, 1, "city").knight(c, 0, 2, true).knight(d, 1, 1, true);
  assert.deepEqual([t.view(0).barbarian.strength, t.view(0).barbarian.defense], [2, 3]);
  attack(t);
  const e = t.event("attack");
  assert.deepEqual([e.strength, e.defense, e.contrib, e.win, e.defenders, e.losers], [2, 3, [2, 1, 0], true, [0], []]);
  assert.equal(t.view(1).players[0].defender, 1);
  assert.equal(t.view(1).players[0].vp, 3);
  assert.equal(t.view(1).players[1].vp, 2);
  assert.ok(Object.values(t.view(0).board.knights).every((k) => !k.active));
  assert.equal(t.view(0).phase, "main");
});

test("barbarians repelled with tied defenders: each draws a progress card of their choice and nobody scores", () => {
  const t = blank(3, CK), [a, b, c, d] = spots(t);
  t.building(a, 0, "city").building(b, 1, "city").knight(c, 0, 1, true).knight(d, 1, 1, true);
  attack(t);
  assert.equal(t.view(0).phase, "defender");
  assert.deepEqual(t.view(-1).waiting.sort(), [0, 1]);
  t.do(1, { type: "drawProgress", track: "politics" });
  t.do(0, { type: "drawProgress", track: "trade" });
  assert.deepEqual([0, 1, 2].map((i) => t.view(0).players[i].progressCount + t.view(0).players[i].vpCards.length), [1, 1, 0]);
  assert.deepEqual([t.view(0).players[0].defender, t.view(0).players[1].defender], [0, 0]);
  assert.deepEqual([t.view(0).progressDecks.politics, t.view(0).progressDecks.trade], [17, 17]);
  assert.equal(t.view(0).phase, "main");
});

test("barbarians win: the weakest defenders with a city lose it, walls included; settlements-only players are spared", () => {
  const t = blank(3, CK), [a, b, c, d, e] = spots(t);
  t.building(a, 0, "city").building(b, 1, "city", { wall: true }).building(c, 1, "city", { metropolis: "trade" }).building(d, 2).knight(e, 0, 1, true);
  t.s.metropolis.trade = 1;
  attack(t);
  const ev = t.event("attack");
  assert.deepEqual([ev.strength, ev.defense, ev.win, ev.losers], [3, 1, false, [1]]);
  const B = t.view(0).board.buildings;
  assert.deepEqual([B[b].type, B[b].wall], ["settlement", false]);
  assert.equal(B[a].type, "city", "seat 0 defended with a knight");
  assert.equal(B[c].type, "city", "a metropolis is never pillaged");
  assert.equal(B[d].type, "settlement");
  assert.deepEqual({ ...t.event("pillage"), seq: 0 }, { type: "pillage", player: 1, vertex: b, removed: false, seq: 0 });
  assert.equal(t.view(0).players[1].defender, 0);
});

test("barbarians win: a player whose only city is a metropolis is immune, so the loss falls on the weakest exposed player", () => {
  const t = blank(3, CK), [a, b, c] = spots(t);
  t.building(a, 0, "city", { metropolis: "science" }).building(b, 2, "city").knight(c, 2, 1, true);
  attack(t);
  assert.deepEqual(t.event("attack").losers, [2]);
  assert.equal(t.view(0).board.buildings[b].type, "settlement");
});

test("barbarians win: a loser with several cities chooses which one is pillaged", () => {
  const t = blank(3, CK), [a, b] = spots(t);
  t.building(a, 1, "city").building(b, 1, "city");
  attack(t);
  assert.equal(t.view(0).phase, "pillage");
  assert.deepEqual(t.view(1).legal.pillage.sort(), [a, b].sort());
  assert.throws(() => t.do(0, { type: "pillage", at: a }), /not your move/);
  t.do(1, { type: "pillage", at: b });
  assert.deepEqual([t.view(0).board.buildings[a].type, t.view(0).board.buildings[b].type], ["city", "settlement"]);
  assert.equal(t.view(0).phase, "main");
});

test("a pillaged city produces as a settlement on the same roll", () => {
  const t = blank(3, CK), hex = hexOf(t, "fields"), n = t.s.board.numbers[hex.id];
  t.building(hex.corners[0], 1, "city");
  t.s.barbarian.pos = 6;
  t.roll((e) => e.event === "ship" && e.total === n);
  assert.equal(t.event("produce").gains.find((g) => g.hex === hex.id).n, 1);
});

// ---------- progress cards ----------
const holding = (card, opts = {}) => { const t = blank(3, { ...CK, ...opts }); t.s.players[0].progress = [card]; return t; };
const play = (t, card, params = {}) => t.do(0, { type: "playProgress", card, ...params });

test("progress cards are played on your own turn after the roll, leave the hand and return to their deck", () => {
  const t = holding("warlord");
  t.s.players[1].progress = ["warlord"];
  assert.throws(() => play(t, "warlord"), /Roll the dice first/);
  assert.throws(() => t.do(1, { type: "playProgress", card: "warlord" }), /not your move/);
  t.mainOf(0);
  assert.throws(() => play(t, "mining"), /do not hold/);
  const deck = t.view(0).progressDecks.politics;
  play(t, "warlord");
  assert.deepEqual(t.view(0).players[0].progress, []);
  assert.equal(t.view(0).progressDecks.politics, deck + 1);
  assert.equal(t.view(1).events.find((e) => e.type === "progressPlay").card, "warlord");
});

test("Alchemist: played before the roll, it sets both number dice", () => {
  const t = holding("alchemist");
  assert.throws(() => play(t, "alchemist", { dice: [0, 9] }));
  play(t, "alchemist", { dice: [2, 6] });
  t.do(0, { type: "roll" });
  assert.deepEqual([t.view(0).dice.a, t.view(0).dice.b, t.view(0).dice.total], [2, 6, 8]);
  const late = holding("alchemist");
  late.mainOf(0);
  assert.throws(() => play(late, "alchemist", { dice: [1, 1] }), /before the roll/);
});

test("Crane: a city improvement for one commodity less", () => {
  const t = holding("crane"), [a] = spots(t);
  t.building(a, 0, "city").give(0, { paper: 2 });
  t.s.players[0].improvements.science = 2;
  t.mainOf(0);
  t.clearHand(0).give(0, { paper: 2 });
  play(t, "crane", { track: "science" });
  assert.equal(t.view(0).players[0].improvements.science, 3);
  assert.equal(t.hand(0).paper, 0);
});

test("Engineer: a free city wall", () => {
  const t = holding("engineer"), [a] = spots(t);
  t.building(a, 0, "city");
  t.mainOf(0);
  play(t, "engineer", { at: a });
  assert.equal(t.view(0).board.buildings[a].wall, true);
});

test("Inventor: swaps two number tokens, never a 2, 6, 8 or 12", () => {
  const t = holding("inventor"), n = t.s.board.numbers, plain = n.map((x, i) => (x && ![2, 6, 8, 12].includes(x) ? i : -1)).filter((i) => i >= 0);
  const [x, y] = [plain[0], plain.find((i) => n[i] !== n[plain[0]])], six = n.indexOf(6);
  t.mainOf(0);
  assert.throws(() => play(t, "inventor", { hexes: [x, six] }));
  assert.deepEqual(t.view(0).players[0].progress, ["inventor"], "a refused play keeps the card");
  play(t, "inventor", { hexes: [x, y] });
  assert.deepEqual([t.view(0).board.numbers[x], t.view(0).board.numbers[y]], [n[y], n[x]]);
});

test("Irrigation and Mining: 2 grain per fields hex, 2 ore per mountains hex you have built on", () => {
  for (const [card, terrain, item] of [["irrigation", "fields", "grain"], ["mining", "mountains", "ore"]]) {
    const t = holding(card), hex = hexOf(t, terrain), v = hex.corners[0];
    t.building(v, 0).building(hex.corners[2], 0);
    t.mainOf(0);
    t.clearHand(0);
    const hexes = new Set([v, hex.corners[2]].flatMap((x) => t.hexesOf(x)).filter((h) => h.terrain === terrain).map((h) => h.id));
    play(t, card);
    assert.equal(t.hand(0)[item], 2 * hexes.size, card);
    assert.equal(total(t.hand(0)), 2 * hexes.size);
  }
});

test("Medicine: a city for 2 ore and 1 grain", () => {
  const t = holding("medicine"), [a] = spots(t);
  t.building(a, 0);
  t.mainOf(0);
  t.clearHand(0).give(0, { ore: 2, grain: 1 });
  play(t, "medicine", { at: a });
  assert.equal(t.view(0).board.buildings[a].type, "city");
  assert.equal(total(t.hand(0)), 0);
});

test("Road Building (progress): two free roads", () => {
  const t = holding("roadBuilding"), c = t.chain(2);
  t.building(c.vertices[0], 0);
  t.mainOf(0);
  t.clearHand(0);
  play(t, "roadBuilding");
  t.do(0, { type: "build", kind: "road", at: c.edges[0] });
  t.do(0, { type: "build", kind: "road", at: c.edges[1] });
  assert.equal(t.view(0).players[0].pieces.road, 13);
});

test("Smith: two free knight promotions", () => {
  const t = holding("smith"), [a, b] = spots(t);
  t.knight(a, 0).knight(b, 0);
  t.mainOf(0);
  t.clearHand(0);
  play(t, "smith");
  t.do(0, { type: "promote", at: a });
  t.do(0, { type: "promote", at: b });
  assert.deepEqual([t.view(0).board.knights[a].level, t.view(0).board.knights[b].level], [2, 2]);
  assert.equal(t.view(0).turn.freePromote, 0);
});

test("Bishop: moves the robber and takes a card from every player on the hex, once the barbarians have attacked", () => {
  const t = holding("bishop"), hex = hexOf(t, "pasture");
  t.building(hex.corners[0], 1).building(hex.corners[2], 2).give(1, { ore: 1 }).give(2, { brick: 1 });
  t.mainOf(0);
  t.clearHand(0);
  assert.throws(() => play(t, "bishop"), /barbarians/);
  t.s.barbarian.attacks = 1;
  play(t, "bishop");
  assert.equal(t.view(0).prompt.bishop, true);
  t.do(0, { type: "moveRobber", hex: hex.id });
  t.do(0, { type: "stealPick", slot: 0 });
  t.do(0, { type: "stealPick", slot: 0 });
  assert.deepEqual([t.hand(0).ore, t.hand(0).brick, total(t.hand(1)), total(t.hand(2))], [1, 1, 0, 0]);
});

test("Deserter: the opponent removes a knight of their choice and you place one of the same rank", () => {
  const t = holding("deserter"), c = t.chain(1), [a, b] = spots(t).filter((v) => !c.vertices.includes(v));
  t.line(c.edges, 0).knight(a, 1, 2, true).knight(b, 1, 1);
  t.mainOf(0);
  assert.throws(() => play(t, "deserter", { target: 2 }), /no knights/);
  play(t, "deserter", { target: 1 });
  assert.equal(t.view(0).phase, "deserterRemove");
  assert.deepEqual(t.view(-1).waiting, [1]);
  t.do(1, { type: "removeKnight", at: a });
  assert.equal(t.view(0).phase, "deserterPlace");
  assert.deepEqual([t.view(0).prompt.level, t.view(0).prompt.active], [2, true]);
  t.do(0, { type: "placeKnight", to: c.vertices[1] });
  const k = t.view(0).board.knights;
  assert.equal(k[a], undefined);
  assert.deepEqual([k[c.vertices[1]].owner, k[c.vertices[1]].level, k[c.vertices[1]].active], [0, 2, true]);
  assert.equal(k[b].owner, 1);
});

test("Diplomat: removes an open road; your own may be rebuilt elsewhere for free", () => {
  const t = holding("diplomat"), c = t.chain(3);
  t.building(c.vertices[0], 1).line(c.edges, 1);
  t.mainOf(0);
  assert.throws(() => play(t, "diplomat", { edge: c.edges[1] }), /open road/);
  play(t, "diplomat", { edge: c.edges[2] });
  assert.equal(t.view(0).board.roads[c.edges[2]], undefined);
  assert.equal(t.view(0).turn.free.road, 0);
  const own = holding("diplomat"), d = own.chain(2);
  own.building(d.vertices[0], 0).line(d.edges, 0);
  own.mainOf(0);
  own.clearHand(0);
  play(own, "diplomat", { edge: d.edges[1] });
  const other = own.view(0).legal.road.find((e) => e !== d.edges[1]);
  own.do(0, { type: "build", kind: "road", at: other });
  assert.equal(own.view(0).board.roads[other].owner, 0);
  assert.equal(own.view(0).players[0].pieces.road, 13);
});

test("Intrigue: displaces an opponent's knight standing on your road", () => {
  const t = holding("intrigue"), c = t.chain(1), [far] = spots(t).filter((v) => !c.vertices.includes(v));
  t.line(c.edges, 0).knight(c.vertices[1], 1, 3, true).knight(far, 1);
  t.mainOf(0);
  assert.throws(() => play(t, "intrigue", { at: far }), /on one of your roads/);
  play(t, "intrigue", { at: c.vertices[1] });
  assert.equal(t.view(0).board.knights[c.vertices[1]], undefined, "with no road of its own to retreat along, the knight is gone");
});

test("Saboteur: everyone with at least as many points as you discards half their hand", () => {
  const t = holding("saboteur"), [a, b] = spots(t);
  t.building(a, 0).building(b, 1, "city").give(1, { ore: 5 }).give(2, { ore: 6 });
  t.mainOf(0);
  play(t, "saboteur");
  assert.equal(t.view(0).phase, "discard");
  assert.deepEqual(t.view(0).prompt.need, { 1: 2 }, "seat 2 has fewer points than the player and keeps its hand");
  t.do(1, { type: "discard", cards: { ore: 2 } });
  assert.equal(t.view(0).phase, "main");
});

test("Spy: look at an opponent's progress cards and take one", () => {
  const t = holding("spy");
  t.s.players[1].progress = ["mining", "crane"];
  t.mainOf(0);
  assert.throws(() => play(t, "spy", { target: 2 }), /no progress cards/);
  play(t, "spy", { target: 1 });
  assert.deepEqual(t.view(0).prompt.cards, ["mining", "crane"]);
  assert.equal(t.view(2).prompt.cards, undefined, "only the spy sees the hand");
  assert.throws(() => t.do(0, { type: "take", card: "bishop" }));
  t.do(0, { type: "take", card: "crane" });
  assert.deepEqual([t.view(0).players[0].progress, t.view(1).players[1].progress], [["crane"], ["mining"]]);
});

test("Warlord: activates all your knights for free", () => {
  const t = holding("warlord"), [a, b, c] = spots(t);
  t.knight(a, 0).knight(b, 0, 2).knight(c, 1);
  t.mainOf(0);
  t.clearHand(0);
  play(t, "warlord");
  const k = t.view(0).board.knights;
  assert.deepEqual([k[a].active, k[b].active, k[c].active], [true, true, false]);
});

test("Wedding: each opponent with more points gives you 2 cards of their choice", () => {
  const t = holding("wedding"), [a, b, c] = spots(t);
  t.building(a, 0).building(b, 1, "city").building(c, 2, "city").give(1, { ore: 2, wool: 1 }).give(2, { brick: 1 });
  t.mainOf(0);
  t.clearHand(0);
  play(t, "wedding");
  assert.equal(t.view(0).phase, "give");
  assert.deepEqual(t.view(0).prompt.need, { 1: 2, 2: 1 });
  assert.throws(() => t.do(1, { type: "give", cards: { ore: 1 } }), /exactly 2/);
  t.do(1, { type: "give", cards: { ore: 1, wool: 1 } });
  t.do(2, { type: "give", cards: ["brick"] });
  assert.deepEqual([t.hand(0).ore, t.hand(0).wool, t.hand(0).brick, t.hand(1).ore], [1, 1, 1, 1]);
  assert.equal(t.view(0).phase, "main");
});

test("Commercial Harbor: offer each opponent a resource; they must return a commodity of their choice", () => {
  const t = holding("commercialHarbor");
  t.mainOf(0);
  t.clearHand(0).give(0, { brick: 2 }).give(1, { cloth: 1, coin: 1 }).give(2, { ore: 1 });
  play(t, "commercialHarbor");
  assert.equal(t.view(0).phase, "harbor");
  t.do(0, { type: "harborGive", target: 1, resource: "brick" });
  assert.equal(t.view(0).phase, "harborReply");
  assert.deepEqual(t.view(-1).waiting, [1]);
  assert.throws(() => t.do(1, { type: "harborReply", commodity: "paper" }));
  t.do(1, { type: "harborReply", commodity: "coin" });
  assert.deepEqual([t.hand(0).brick, t.hand(0).coin, t.hand(1).brick, t.hand(1).coin, t.hand(1).cloth], [1, 1, 1, 0, 1]);
  assert.throws(() => t.do(0, { type: "harborGive", target: 1, resource: "brick" }), /already traded/);
  t.do(0, { type: "harborGive", target: 2, resource: "brick" });
  assert.equal(t.event("harbor").traded, false, "no commodity, no exchange");
  assert.equal(t.hand(0).brick, 1);
  t.do(0, { type: "harborDone" });
  assert.equal(t.view(0).phase, "main");
});

test("Master Merchant: look at a richer opponent's hand and take 2 cards", () => {
  const t = holding("masterMerchant"), [a] = spots(t);
  t.building(a, 1).give(1, { ore: 1, wool: 1, grain: 1 }).give(2, { ore: 3 });
  t.mainOf(0);
  t.clearHand(0);
  assert.throws(() => play(t, "masterMerchant", { target: 2 }), /more victory points/);
  play(t, "masterMerchant", { target: 1 });
  assert.equal(t.view(0).prompt.hand.wool, 1);
  assert.equal(t.view(2).prompt.hand, undefined);
  assert.throws(() => t.do(0, { type: "take", cards: ["ore"] }));
  t.do(0, { type: "take", cards: ["ore", "grain"] });
  assert.deepEqual([t.hand(0).ore, t.hand(0).grain, total(t.hand(1))], [1, 1, 1]);
});

test("Merchant: 2:1 for the hex's resource and 1 point, until someone else moves it", () => {
  const t = holding("merchant"), hex = hexOf(t, "hills");
  t.building(hex.corners[0], 0).building(hex.corners[3], 1);
  t.s.players[1].progress = ["merchant"];
  t.mainOf(0);
  assert.throws(() => play(t, "merchant", { hex: hexOf(t, "desert").id }));
  const away = t.geo.hexes.find((h) => h.terrain === "fields" && !h.corners.includes(hex.corners[0]));
  assert.throws(() => play(t, "merchant", { hex: away.id }), "not next to my settlement");
  play(t, "merchant", { hex: hex.id });
  assert.equal(t.view(0).players[0].rates.brick, 2);
  assert.equal(t.view(0).players[0].rates.ore, 4);
  assert.deepEqual(t.view(0).board.merchant, { hex: hex.id, owner: 0 });
  assert.equal(t.view(1).players[0].vp, 2);
  t.mainOf(1);
  t.do(1, { type: "playProgress", card: "merchant", hex: hex.id });
  assert.deepEqual([t.view(0).players[0].vp, t.view(0).players[1].vp], [1, 2]);
  assert.equal(t.view(0).players[0].rates.brick, 4);
});

test("Merchant Fleet: one resource or commodity trades 2:1 for the rest of the turn", () => {
  const t = holding("merchantFleet");
  t.mainOf(0);
  play(t, "merchantFleet", { item: "cloth" });
  assert.equal(t.view(0).players[0].rates.cloth, 2);
  assert.equal(t.view(0).players[0].rates.paper, 4);
  t.mainOf(0);
  assert.equal(t.view(0).players[0].rates.cloth, 4);
});

test("Resource Monopoly takes up to 2 of a resource from each opponent, Trade Monopoly 1 of a commodity", () => {
  const t = holding("resourceMonopoly");
  t.s.players[0].progress.push("tradeMonopoly");
  t.mainOf(0);
  t.clearHand(0).give(1, { wool: 3, cloth: 2 }).give(2, { wool: 1, cloth: 1 });
  play(t, "resourceMonopoly", { resource: "wool" });
  assert.deepEqual([t.hand(0).wool, t.hand(1).wool, t.hand(2).wool], [3, 1, 0]);
  play(t, "tradeMonopoly", { commodity: "cloth" });
  assert.deepEqual([t.hand(0).cloth, t.hand(1).cloth, t.hand(2).cloth], [2, 1, 0]);
});

test("Cities & Knights is won at 13 points", () => {
  const t = blank(3, CK), [a, b, c, d] = spots(t);
  for (const v of [a, b, c, d]) t.building(v, 0, "city");
  t.s.players[0].defender = 4;
  t.roll();
  assert.equal(t.view(0).players[0].vp, 12);
  assert.equal(t.view(0).phase, "main");
  t.turnOf(2);
  t.s.players[0].defender = 5;
  assert.equal(t.view(0).phase, "roll", "13 points on someone else's turn do not end the game");
  t.endTurn();
  assert.equal(t.view(0).winner, 0);
});
