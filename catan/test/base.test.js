import test from "node:test";
import assert from "node:assert/strict";
import { Table, blank, RES } from "./helpers.js";
import { result } from "../src/engine.js";

const YIELD = { forest: "lumber", pasture: "wool", fields: "grain", hills: "brick", mountains: "ore" };
const total = (hand) => Object.values(hand).reduce((a, b) => a + b, 0);

test("setup: seats place in snake order, a settlement then a road each", () => {
  const t = new Table(4), order = [];
  while (t.s.phase === "setup") {
    const seat = t.view(-1).waiting[0], v = t.view(seat);
    assert.equal(v.phase, "setup");
    if (v.setup.step === "settlement") { order.push(seat); t.do(seat, { type: "build", kind: "settlement", at: v.legal.settlement[0] }); }
    else {
      assert.throws(() => t.do(seat, { type: "build", kind: "settlement", at: v.legal.road[0] }), "a road is due");
      assert.ok(v.legal.road.every((e) => [t.geo.edges[e].a, t.geo.edges[e].b].includes(v.setup.last)), "the road touches the new settlement");
      t.do(seat, { type: "build", kind: "road", at: v.legal.road[0] });
    }
  }
  assert.equal(new Set(order.slice(0, 4)).size, 4);
  assert.deepEqual(order.slice(4), order.slice(0, 4).reverse());
  assert.equal(t.view().phase, "roll");
  assert.equal(t.current, order[0], "the first to place takes the first turn");
  for (let i = 0; i < 4; i++) assert.equal(t.view(i).players[i].vp, 2);
});

test("setup: the second settlement pays one resource per adjacent producing hex, the first pays nothing", () => {
  const t = new Table(3);
  while (t.s.phase === "setup") {
    const seat = t.view(-1).waiting[0], v = t.view(seat);
    if (v.setup.step === "road") { t.do(seat, { type: "build", kind: "road", at: v.legal.road[0] }); continue; }
    const at = v.legal.settlement.at(-1), before = total(t.hand(seat));
    t.do(seat, { type: "build", kind: "settlement", at });
    const expected = {};
    for (const h of t.hexesOf(at)) if (YIELD[h.terrain]) expected[YIELD[h.terrain]] = (expected[YIELD[h.terrain]] ?? 0) + 1;
    if (v.setup.round === 1) assert.equal(total(t.hand(seat)), before);
    else for (const r of RES) assert.equal(t.hand(seat)[r], expected[r] ?? 0, r);
  }
});

test("distance rule: no settlement on or next to another, in setup and after", () => {
  const t = new Table(3), first = t.view(-1).waiting[0], at = t.view(first).legal.settlement[10];
  t.do(first, { type: "build", kind: "settlement", at });
  t.do(first, { type: "build", kind: "road", at: t.view(first).legal.road[0] });
  const next = t.view(-1).waiting[0], legal = t.view(next).legal.settlement;
  for (const v of [at, ...t.geo.vertices[at].nbrs]) {
    assert.ok(!legal.includes(v));
    assert.throws(() => t.do(next, { type: "build", kind: "settlement", at: v }));
  }
});

test("only the player to move may act", () => {
  const t = new Table(3).setup(), idle = (t.current + 1) % 3;
  assert.throws(() => t.do(idle, { type: "roll" }), /not your move/);
  assert.throws(() => t.do(t.current, { type: "endTurn" }), "must roll first");
  assert.throws(() => t.do(t.current, { type: "dance" }), /Unknown action/);
});

test("roads cost brick and lumber and must continue the player's network", () => {
  const t = blank(3), c = t.chain(3);
  t.building(c.vertices[0], 0).give(0, { brick: 2, lumber: 2 });
  t.mainOf(0);
  assert.throws(() => t.do(0, { type: "build", kind: "road", at: c.edges[1] }), "not connected yet");
  t.do(0, { type: "build", kind: "road", at: c.edges[0] });
  t.do(0, { type: "build", kind: "road", at: c.edges[1] });
  assert.deepEqual([t.hand(0).brick, t.hand(0).lumber], [0, 0]);
  assert.throws(() => t.do(0, { type: "build", kind: "road", at: c.edges[2] }), /afford/);
  assert.throws(() => t.do(0, { type: "build", kind: "road", at: c.edges[0] }), "occupied");
});

test("a road cannot pass through an opponent's settlement", () => {
  const t = blank(3), c = t.chain(3);
  t.building(c.vertices[0], 0).line([c.edges[0]], 0).building(c.vertices[1], 1).give(0, { brick: 1, lumber: 1 });
  t.mainOf(0);
  assert.ok(!t.view(0).legal.road.includes(c.edges[1]));
  assert.throws(() => t.do(0, { type: "build", kind: "road", at: c.edges[1] }));
});

test("settlements need the player's road, cost four resources and score 1; cities replace them for 2 grain 3 ore and score 2", () => {
  const t = blank(3), c = t.chain(2);
  t.building(c.vertices[0], 0).line(c.edges, 0).give(0, { brick: 1, lumber: 1, wool: 1, grain: 3, ore: 3 });
  t.mainOf(0);
  const far = t.chain(1, undefined, new Set(c.vertices)).vertices[0];
  assert.throws(() => t.do(0, { type: "build", kind: "settlement", at: far }), "no road there");
  assert.throws(() => t.do(0, { type: "build", kind: "city", at: c.vertices[2] }), "nothing to upgrade");
  t.do(0, { type: "build", kind: "settlement", at: c.vertices[2] });
  assert.equal(t.view(0).players[0].vp, 2);
  t.do(0, { type: "build", kind: "city", at: c.vertices[2] });
  assert.equal(t.view(0).players[0].vp, 3);
  assert.equal(total(t.hand(0)), 0);
  assert.equal(t.view(0).board.buildings[c.vertices[2]].type, "city");
});

test("piece limits: 5 settlements, 4 cities, 15 roads", () => {
  const t = blank(3), c = t.chain(1);
  t.building(c.vertices[0], 0).line([c.edges[0]], 0);
  t.mainOf(0);
  assert.deepEqual(t.view(0).players[0].pieces, { road: 14, ship: 15, settlement: 4, city: 4, wall: 3, knights: [2, 2, 2] });
  const spots = t.geo.vertices.filter((v) => v.land && v.id !== c.vertices[0]).map((v) => v.id);
  for (const v of spots.slice(0, 4)) t.building(v, 0);
  t.give(0, { brick: 1, lumber: 1, wool: 1, grain: 1 });
  assert.deepEqual(t.view(0).legal.settlement, []);
  assert.throws(() => t.do(0, { type: "build", kind: "settlement", at: c.vertices[1] }), /no settlements left/);
});

test("production: a settlement earns 1 and a city 2 from each adjacent hex showing the roll", () => {
  const t = blank(3), hex = t.geo.hexes.find((h) => h.terrain === "hills"), n = t.s.board.numbers[hex.id];
  t.building(hex.corners[0], 0).building(hex.corners[2], 1, "city");
  t.roll((e) => e.total === n);
  const gains = t.event("produce").gains.filter((g) => g.hex === hex.id);
  assert.deepEqual(gains.map((g) => [g.player, g.vertex, g.item, g.n]).sort(), [[0, hex.corners[0], "brick", 1], [1, hex.corners[2], "brick", 2]]);
  const others = (seat, v) => t.hexesOf(v).filter((h) => h.id !== hex.id && t.s.board.numbers[h.id] === n && h.terrain === "hills").length;
  assert.equal(t.hand(0).brick, 1 + others(0, hex.corners[0]));
  assert.equal(t.hand(1).brick, 2 + 2 * others(1, hex.corners[2]));
  assert.equal(total(t.hand(2)), 0);
});

test("the robber's hex produces nothing", () => {
  const t = blank(3), hex = t.geo.hexes.find((h) => h.terrain === "mountains"), n = t.s.board.numbers[hex.id];
  t.building(hex.corners[5], 0);
  t.s.robber = hex.id;
  t.roll((e) => e.total === n);
  assert.ok(!t.event("produce").gains.some((g) => g.hex === hex.id));
});

test("bank shortage: when the bank cannot pay everyone nobody gets that resource, unless one player alone is owed", () => {
  const hexOf = (t) => t.geo.hexes.find((h) => h.terrain === "fields");
  const both = blank(3), h = hexOf(both), n = both.s.board.numbers[h.id];
  both.building(h.corners[0], 0, "city").building(h.corners[3], 1, "city");
  both.s.bank.grain = 3;
  both.roll((e) => e.total === n);
  assert.equal(both.hand(0).grain + both.hand(1).grain, 0);
  assert.equal(both.event("shortage").item, "grain");
  const one = blank(3);
  one.building(h.corners[0], 0, "city");
  one.s.bank.grain = 1;
  one.roll((e) => e.total === n);
  assert.equal(one.hand(0).grain, 1);
});

test("rolling 7: hands over 7 cards discard half rounded down, then the roller moves the robber and steals one card", () => {
  const t = blank(3), hex = t.geo.hexes.find((h) => h.terrain === "forest");
  t.building(hex.corners[0], 1).give(1, { wool: 9 }).give(2, { ore: 7 }).give(0, { brick: 8 });
  t.roll((e) => e.total === 7);
  assert.equal(t.view(0).phase, "discard");
  assert.deepEqual(t.view(0).prompt.need, { 0: 4, 1: 4 });
  assert.deepEqual(t.view(-1).waiting.sort(), [0, 1]);
  assert.throws(() => t.do(2, { type: "discard", cards: { ore: 3 } }), "seven cards is safe");
  assert.throws(() => t.do(1, { type: "discard", cards: { wool: 3 } }), /exactly 4/);
  assert.throws(() => t.do(0, { type: "moveRobber", hex: hex.id }), "discards come first");
  t.do(1, { type: "discard", cards: { wool: 4 } });
  t.do(0, { type: "discard", cards: ["brick", "brick", "brick", "brick"] });
  assert.equal(t.view(0).phase, "robber");
  assert.throws(() => t.do(0, { type: "moveRobber", hex: t.s.robber }), "must move away");
  assert.throws(() => t.do(0, { type: "build", kind: "road", at: 0 }), "the robber comes first");
  const option = t.view(0).legal.robber.robber.find((o) => o.hex === hex.id);
  assert.deepEqual(option.victims, [1]);
  t.do(0, { type: "moveRobber", hex: hex.id });
  assert.equal(t.view(0).board.robber, hex.id);
  assert.equal(t.view(0).phase, "stealPick", "a single victim is aimed at automatically");
  t.do(0, { type: "stealPick", slot: 2 });
  assert.equal(t.hand(0).wool, 1);
  assert.equal(t.hand(1).wool, 4);
  assert.equal(t.view(0).phase, "main");
  const seen = (seat) => t.view(seat).events.find((e) => e.type === "steal");
  assert.equal(seen(0).card, "wool");
  assert.equal(seen(1).card, "wool");
  assert.equal(seen(2).card, undefined, "a bystander does not learn the card");
});

test("the robber's thief chooses among several victims and cannot rob an empty hand", () => {
  const t = blank(3), hex = t.geo.hexes.find((h) => h.terrain === "pasture");
  t.building(hex.corners[0], 1).building(hex.corners[2], 2).building(hex.corners[4], 0).give(1, { ore: 1 }).give(2, { grain: 1 });
  t.roll((e) => e.total === 7);
  t.do(0, { type: "moveRobber", hex: hex.id });
  assert.equal(t.view(0).phase, "stealAim");
  assert.deepEqual(t.view(0).legal.stealAim, [1, 2]);
  assert.throws(() => t.do(0, { type: "stealPick", slot: 0 }), /Choose who to steal from first/);
  assert.throws(() => t.do(0, { type: "stealAim", victim: 0 }));
  t.do(0, { type: "stealAim", victim: 2 });
  t.do(0, { type: "stealPick", slot: 0 });
  assert.deepEqual([t.hand(0).grain, t.hand(1).ore, t.hand(2).grain], [1, 1, 0]);
});

test("hands and development cards are private; opponents see counts", () => {
  const t = blank(3);
  t.give(1, { ore: 2, wool: 1 });
  t.s.players[1].dev.push({ type: "vp", turn: 0 });
  const mine = t.view(1).players[1], theirs = t.view(0).players[1], watcher = t.view(-1).players[1];
  assert.equal(mine.hand.ore, 2);
  assert.equal(mine.dev[0].type, "vp");
  assert.equal(mine.vp, 1, "the owner counts a hidden victory point card");
  for (const p of [theirs, watcher]) {
    assert.equal(p.hand, null);
    assert.equal(p.dev, null);
    assert.equal(p.cards, 3);
    assert.equal(p.devCount, 1);
    assert.equal(p.vp, 0);
  }
  assert.ok(!JSON.stringify(t.view(0)).includes('"vp","turn"'));
});

test("development cards: bought for ore, wool and grain, hidden from others, and not playable the turn they are bought", () => {
  const t = blank(3);
  t.give(0, { ore: 1, wool: 1, grain: 1 });
  t.s.devDeck.push("monopoly");
  t.mainOf(0);
  t.do(0, { type: "buyDev" });
  assert.equal(total(t.hand(0)), 0);
  assert.equal(t.view(0).events.at(-1).card, "monopoly");
  assert.equal(t.view(1).events.at(-1).card, undefined);
  assert.throws(() => t.do(0, { type: "playDev", card: "monopoly", resource: "ore" }), /earlier turn/);
  t.give(1, { ore: 3 }).give(2, { ore: 2, wool: 1 });
  t.turnOf(0);
  t.do(0, { type: "playDev", card: "monopoly", resource: "ore" });
  assert.equal(t.hand(0).ore, 5);
  assert.equal(t.hand(2).wool, 1);
});

test("one development card per turn; Year of Plenty takes two from the bank; Road Building lays two free roads", () => {
  const t = blank(3), c = t.chain(2);
  t.building(c.vertices[0], 0);
  t.s.players[0].dev.push({ type: "yearOfPlenty", turn: 0 }, { type: "roadBuilding", turn: 0 });
  t.mainOf(0);
  t.do(0, { type: "playDev", card: "yearOfPlenty", resources: ["ore", "ore"] });
  assert.equal(t.hand(0).ore, 2);
  assert.throws(() => t.do(0, { type: "playDev", card: "roadBuilding" }), /one development card/);
  t.turnOf(0);
  t.do(0, { type: "playDev", card: "roadBuilding" });
  t.roll();
  t.do(0, { type: "build", kind: "road", at: c.edges[0] });
  t.do(0, { type: "build", kind: "road", at: c.edges[1] });
  assert.equal(t.hand(0).ore, 2, "both roads were free");
  assert.throws(() => t.do(0, { type: "build", kind: "road", at: t.view(0).legal.road[0] }), /afford/);
});

test("a knight may be played before the roll, moves the robber, and three of them take Largest Army for 2 points", () => {
  const t = blank(3);
  for (const seat of [0, 1]) for (let i = 0; i < 4; i++) t.s.players[seat].dev.push({ type: "knight", turn: 0 });
  const play = (seat) => { t.turnOf(seat); t.do(seat, { type: "playDev", card: "knight" }); assert.equal(t.view(seat).phase, "robber"); t.clear(); assert.equal(t.view(seat).phase, "roll"); t.endTurn(); };
  play(0); play(0);
  assert.equal(t.view(0).largestArmy.owner, null);
  play(0);
  assert.equal(t.view(0).largestArmy.owner, 0);
  assert.equal(t.view(0).players[0].vp, 2);
  play(1); play(1); play(1);
  assert.equal(t.view(0).largestArmy.owner, 0, "a tie does not take the card");
  play(1);
  assert.equal(t.view(0).largestArmy.owner, 1);
  assert.deepEqual([t.view(0).players[0].vp, t.view(0).players[1].vp], [0, 2]);
});

test("bank trades: 4:1 by default, 3:1 at a generic harbor, 2:1 at a matching harbor", () => {
  const t = blank(3), g = t.geo, generic = g.harbors.find((h) => h.type === "any"), wool = g.harbors.find((h) => h.type === "wool");
  t.give(0, { brick: 4, wool: 4, grain: 3 });
  t.mainOf(0);
  assert.deepEqual(t.view(0).players[0].rates, { brick: 4, lumber: 4, wool: 4, grain: 4, ore: 4 });
  assert.throws(() => t.do(0, { type: "bankTrade", give: "grain", want: "ore" }), /afford/);
  assert.throws(() => t.do(0, { type: "bankTrade", give: "brick", want: "brick" }));
  t.do(0, { type: "bankTrade", give: "brick", want: "ore" });
  assert.deepEqual([t.hand(0).brick, t.hand(0).ore], [0, 1]);
  t.building(generic.vertices[0], 0);
  assert.equal(t.view(0).players[0].rates.grain, 3);
  t.do(0, { type: "bankTrade", give: "grain", want: "ore" });
  t.building(wool.vertices[1], 0);
  assert.equal(t.view(0).players[0].rates.wool, 2);
  t.do(0, { type: "bankTrade", give: "wool", want: "lumber", n: 2 });
  assert.deepEqual(t.hand(0), { brick: 0, lumber: 2, wool: 0, grain: 0, ore: 2, paper: 0, cloth: 0, coin: 0 });
});

test("domestic trade: the player on turn offers, another accepts, the offerer confirms and the cards swap", () => {
  const t = blank(3);
  t.give(0, { brick: 2 }).give(1, { ore: 1 }).give(2, { wool: 1 });
  assert.throws(() => t.do(0, { type: "offer", give: { brick: 1 }, want: { ore: 1 } }), "no trading before the roll");
  t.mainOf(0);
  assert.throws(() => t.do(1, { type: "offer", give: { ore: 1 }, want: { brick: 1 } }), /not your move/);
  assert.throws(() => t.do(0, { type: "offer", give: { lumber: 1 }, want: { ore: 1 } }), "cannot offer what you lack");
  assert.throws(() => t.do(0, { type: "offer", give: { brick: 1 }, want: {} }), "no gifts");
  t.do(0, { type: "offer", give: { brick: 1 }, want: { ore: 1 } });
  assert.deepEqual(t.view(2).offer.give, { brick: 1 });
  assert.throws(() => t.do(2, { type: "respond", accept: true }), "seat 2 has no ore");
  t.do(2, { type: "respond", accept: false });
  assert.throws(() => t.do(0, { type: "confirm", with: 1 }), "nobody accepted yet");
  t.do(1, { type: "respond", accept: true });
  assert.deepEqual(t.view(0).offer.responses, { 1: "accept", 2: "decline" });
  assert.throws(() => t.do(0, { type: "confirm", with: 2 }));
  t.do(0, { type: "confirm", with: 1 });
  assert.deepEqual([t.hand(0).brick, t.hand(0).ore, t.hand(1).brick, t.hand(1).ore], [1, 1, 1, 0]);
  assert.equal(t.view(0).offer, null);
});

test("domestic trade: a counter-offer the offerer accepts trades on the counter's terms; offers end with the turn", () => {
  const t = blank(3);
  t.give(0, { brick: 2 }).give(1, { wool: 2 });
  t.mainOf(0);
  t.do(0, { type: "offer", give: { brick: 1 }, want: { ore: 1 } });
  t.do(1, { type: "counter", give: { wool: 2 }, want: { brick: 2 } });
  assert.deepEqual(t.view(0).offer.responses[1], { give: { wool: 2 }, want: { brick: 2 } });
  t.do(0, { type: "confirm", with: 1 });
  assert.deepEqual([t.hand(0).wool, t.hand(0).brick, t.hand(1).brick, t.hand(1).wool], [2, 0, 2, 0]);
  t.do(0, { type: "offer", give: { wool: 1 }, want: { ore: 1 } });
  t.do(0, { type: "endTurn" });
  assert.equal(t.view(0).offer, null);
});

test("the game ends at 10 points, and only on the winner's own turn", () => {
  const t = blank(3), c = t.chain(1);
  t.building(c.vertices[0], 1);
  for (let i = 0; i < 9; i++) t.s.players[1].dev.push({ type: "vp", turn: 0 });
  t.roll();
  assert.equal(t.view(1).players[1].vp, 10);
  assert.equal(t.view(0).phase, "main", "seat 1 has 10 points but it is seat 0's turn");
  t.do(0, { type: "endTurn" });
  const v = t.view(0);
  assert.equal(v.phase, "over");
  assert.equal(v.winner, 1);
  assert.equal(v.players[1].vp, 10, "hidden cards are revealed at the end");
  assert.equal(v.players[1].dev.length, 9);
  assert.equal(t.event("win").player, 1);
  assert.throws(() => t.do(1, { type: "roll" }), /over/);
});

test("building the tenth point ends the game at once on your turn", () => {
  const t = blank(3), c = t.chain(1);
  t.building(c.vertices[0], 0);
  for (let i = 0; i < 8; i++) t.s.players[0].dev.push({ type: "vp", turn: 0 });
  t.give(0, { grain: 2, ore: 3 });
  t.mainOf(0);
  assert.equal(t.view(0).phase, "main");
  t.do(0, { type: "build", kind: "city", at: c.vertices[0] });
  assert.equal(t.view(0).winner, 0);
});

test("apply is pure and deterministic: the input state is untouched and the same seed replays the same game", () => {
  const play = () => { const t = new Table(3, { fixedBoard: false }, 77).setup(); for (let i = 0; i < 6; i++) { t.do(t.current, { type: "roll" }); t.clear(); t.do(t.current, { type: "endTurn" }); } return t.s; };
  assert.deepEqual(play(), play());
  const t = new Table(3).setup(), frozen = JSON.stringify(t.s), before = t.s;
  t.do(t.current, { type: "roll" });
  assert.equal(JSON.stringify(before), frozen);
});

test("result is null until someone wins, then the winner is first and the rest follow by points", () => {
  const t = blank(3), c = t.chain(1);
  t.building(c.vertices[0], 0);
  t.building(c.vertices[1], 2);
  for (let i = 0; i < 8; i++) t.s.players[0].dev.push({ type: "vp", turn: 0 });
  t.give(0, { grain: 2, ore: 3 });
  t.mainOf(0);
  assert.equal(result(t.s), null);
  t.do(0, { type: "build", kind: "city", at: c.vertices[0] });
  const r = result(t.s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides, [{ players: ["id0"], place: 1 }, { players: ["id1"], place: 3 }, { players: ["id2"], place: 2 }]);
  assert.equal(result({ ...t.s, opts: { ...t.s.opts, seafarers: true } }).mode, "seafarers");
  assert.equal(result({ ...t.s, opts: { ...t.s.opts, seafarers: true, ck: true } }).mode, "seafarers-cities-knights");
});
