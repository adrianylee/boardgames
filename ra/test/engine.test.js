import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, start, view, scoreEpoch, BASE_TILES, SUN_GROUPS, RA_SPACES } from "../src/engine.js";

function table(n = 3, traders = false) {
  const s = createRoom("TEST", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  s.options.traders = traders;
  start(s);
  // Deterministic seating: P0 holds the highest sun.
  SUN_GROUPS[n].forEach((g, i) => { s.players[i].suns = g.map((v) => ({ v, used: false })); });
  s.turn = 0;
  return s;
}
const id = (s) => s.players[s.turn].id;
const bidder = (s) => s.players[s.auction.order[s.auction.pos]].id;
const draw = (s, tile) => { s.bag.push(tile); act(s, id(s), { type: "draw" }); };

test("setup: 180 tiles, suns by player count, 10 starting points", () => {
  assert.equal(Object.values(BASE_TILES).reduce((a, b) => a + b), 180);
  for (const n of [2, 3, 4, 5]) {
    const s = createRoom("T", "A", "a");
    for (let i = 1; i < n; i++) join(s, "B" + i, "b" + i);
    start(s);
    assert.equal(s.bag.length, 180);
    assert.equal(s.raMax, RA_SPACES[n]);
    assert.deepEqual(s.players.flatMap((p) => p.suns.map((x) => x.v)).sort((a, b) => a - b), SUN_GROUPS[n].flat().sort((a, b) => a - b));
    assert.ok(s.players.every((p) => p.score === 10));
    const top = Math.max(...s.players.flatMap((p) => p.suns.map((x) => x.v)));
    assert.ok(s.players[s.turn].suns.some((x) => x.v === top), "highest sun starts");
  }
  const t = createRoom("T", "A", "a"); join(t, "B", "b"); t.options.traders = true; start(t);
  assert.equal(t.bag.length, 200);
});

test("draw places tiles left to right and passes the turn; full track blocks drawing", () => {
  const s = table();
  for (let i = 0; i < 8; i++) draw(s, "nile");
  assert.equal(s.track.length, 8);
  assert.equal(s.turn, 8 % 3);
  s.bag.push("gold");
  assert.throws(() => act(s, id(s), { type: "draw" }), /full/);
});

test("Ra tile advances the boat and starts an auction left of the Ra player; all may pass and tiles remain", () => {
  const s = table();
  draw(s, "gold");
  assert.equal(s.turn, 1);
  draw(s, "ra");
  assert.equal(s.phase, "auction");
  assert.equal(s.raCount, 1);
  assert.deepEqual(s.auction.order, [2, 0, 1]);
  for (let i = 0; i < 3; i++) act(s, bidder(s), { type: "pass" });
  assert.equal(s.phase, "play");
  assert.deepEqual(s.track, ["gold"]);
  assert.equal(s.turn, 2, "play continues clockwise from the Ra player");
});

test("bids must rise; winner takes tiles and swaps the sun face down", () => {
  const s = table();
  draw(s, "gold"); draw(s, "pharaoh");
  act(s, id(s), { type: "invoke" }); // P2 invokes; order 0,1,2
  act(s, "id0", { type: "bid", v: 5 });
  assert.throws(() => act(s, "id1", { type: "bid", v: 3 }), /higher/);
  act(s, "id1", { type: "bid", v: 9 });
  act(s, "id2", { type: "pass" });
  const w = s.players[1];
  assert.deepEqual(w.tiles, { gold: 1, pharaoh: 1 });
  assert.equal(s.centerSun, 9);
  assert.ok(w.suns.some((x) => x.v === 1 && x.used));
  assert.ok(s.players[0].suns.every((x) => !x.used), "losing bids return face up");
  assert.equal(s.track.length, 0);
  assert.equal(s.turn, 0, "continues clockwise from the Ra player (P2)");
});

test("invoking with a non-full track forces the Ra player to bid if all others pass", () => {
  const s = table();
  draw(s, "gold");
  act(s, "id1", { type: "invoke" });
  act(s, "id2", { type: "pass" }); act(s, "id0", { type: "pass" });
  assert.throws(() => act(s, "id1", { type: "pass" }), /must bid/);
  act(s, "id1", { type: "bid", v: 3 });
  assert.equal(s.players[1].tiles.gold, 1);
});

test("invoking with a full track: if all pass the tiles are discarded", () => {
  const s = table();
  for (let i = 0; i < 8; i++) draw(s, "nile");
  act(s, id(s), { type: "invoke" });
  for (let i = 0; i < 3; i++) act(s, bidder(s), { type: "pass" });
  assert.equal(s.track.length, 0);
  assert.ok(s.players.every((p) => !p.tiles.nile));
});

test("the last Ra space ends the epoch without an auction", () => {
  const s = table();
  s.raCount = s.raMax - 1;
  draw(s, "gold");
  draw(s, "ra");
  assert.equal(s.phase, "scoring");
  assert.equal(s.scoring.why, "ra");
});

test("epoch ends when every sun is face down; next epoch keeps pharaohs, niles and monuments", () => {
  const s = table(2);
  s.players[0].tiles = { pharaoh: 2, nile: 1, flood: 1, gold: 1, god: 1, art: 1, sphinx: 1 };
  for (const p of s.players) p.suns.forEach((x, i) => { if (i) x.used = true; });
  draw(s, "gold");
  act(s, "id1", { type: "invoke" });
  act(s, "id0", { type: "bid", v: 9 });
  act(s, "id1", { type: "pass" });
  assert.equal(s.phase, "play");
  assert.equal(s.turn, 1, "only P1 has a sun left");
  act(s, "id1", { type: "invoke" });
  assert.deepEqual(s.auction.order, [1]);
  act(s, "id1", { type: "bid", v: 8 });
  assert.equal(s.phase, "scoring");
  act(s, "id0", { type: "next" });
  assert.equal(s.epoch, 2);
  assert.deepEqual(s.players[0].tiles, { pharaoh: 2, nile: 1, sphinx: 1 });
  assert.ok(s.players.every((p) => p.suns.every((x) => !x.used)));
});

test("disasters: funeral and drought resolve automatically (floods first)", () => {
  const s = table();
  s.players[0].tiles = { pharaoh: 3, flood: 1, nile: 3 };
  s.track = ["funeral", "drought"];
  act(s, "id0", { type: "invoke" });
  act(s, "id1", { type: "pass" }); act(s, "id2", { type: "pass" });
  act(s, "id0", { type: "bid", v: 2 });
  assert.deepEqual(s.players[0].tiles, { pharaoh: 1, nile: 2 });
  assert.equal(s.phase, "play");
});

test("disasters: war and earthquake ask the player which tiles to lose", () => {
  const s = table();
  s.players[0].tiles = { art: 1, writing: 1, religion: 1, sphinx: 2 };
  s.track = ["war", "earthquake"];
  act(s, "id0", { type: "invoke" });
  act(s, "id1", { type: "pass" }); act(s, "id2", { type: "pass" });
  act(s, "id0", { type: "bid", v: 2 });
  assert.equal(s.phase, "disaster");
  assert.equal(s.pending.cat, "civ");
  assert.throws(() => act(s, "id0", { type: "discard", picks: ["art", "sphinx"] }));
  act(s, "id0", { type: "discard", picks: ["art", "writing"] });
  assert.deepEqual(s.players[0].tiles, { religion: 1 }, "earthquake auto-removes the only monument type");
  assert.equal(s.phase, "play");
});

test("god tiles: take non-god tiles, chain, and end the turn", () => {
  const s = table();
  s.players[0].tiles = { god: 2 };
  s.track = ["gold", "god", "pharaoh"];
  assert.throws(() => act(s, "id0", { type: "god", slot: 1 }), /God/);
  act(s, "id0", { type: "god", slot: 0 });
  assert.equal(s.turn, 0);
  assert.ok(s.godChain);
  assert.throws(() => act(s, "id0", { type: "draw" }));
  act(s, "id0", { type: "god", slot: 1 });
  assert.deepEqual(s.players[0].tiles, { gold: 1, pharaoh: 1 });
  assert.deepEqual(s.track, ["god"]);
  assert.equal(s.turn, 1, "no gods left, turn ends");
});

test("scoring: every category", () => {
  const s = table(3);
  s.players[0].tiles = { god: 2, gold: 1, pharaoh: 3, nile: 4, flood: 1, art: 1, writing: 1, astronomy: 1 };
  s.players[1].tiles = { pharaoh: 1, nile: 5, art: 1, religion: 1, writing: 1, agriculture: 1, astronomy: 1 };
  s.players[2].tiles = { pharaoh: 1 };
  let r = scoreEpoch(s);
  assert.deepEqual([r[0].gods, r[0].gold, r[0].pharaoh, r[0].nile, r[0].civ, r[0].mon], [4, 3, 5, 5, 5, 0]);
  assert.deepEqual([r[1].pharaoh, r[1].nile, r[1].civ], [-2, 0, 15]);
  assert.deepEqual([r[2].pharaoh, r[2].civ, r[2].total, r[2].after], [-2, -5, -7, 3]);
  s.epoch = 3;
  s.players[0].tiles = { art: 1, sphinx: 3, pyramids: 5, obelisks: 1 };
  s.players[1].tiles = { art: 1, sphinx: 1, pyramids: 1, obelisks: 1, statues: 1, mortuary: 1, shrine: 1, temple: 4 };
  s.players[2].tiles = { art: 1, sphinx: 1, pyramids: 1, obelisks: 1, statues: 1, mortuary: 1, shrine: 1, temple: 1, steppyramid: 1 };
  r = scoreEpoch(s);
  assert.equal(r[0].mon, 3 + 5 + 15);
  assert.equal(r[1].mon, 10 + 10);
  assert.equal(r[2].mon, 15);
  assert.deepEqual(r.map((x) => x.suns), [-5, 0, 5], "sun totals 28 / 30 / 32");
  s.players[2].score = 0; s.players[2].tiles = {};
  assert.equal(scoreEpoch(s)[2].after, 0, "score never drops below zero");
});

test("traders: others gain crates per trader they hold; scored and cleared each epoch", () => {
  const s = table(3, true);
  s.players[1].tiles = { trader: 2 };
  s.players[2].tiles = { trader: 1 };
  s.track = ["trader", "trader"];
  act(s, "id0", { type: "invoke" });
  act(s, "id1", { type: "pass" }); act(s, "id2", { type: "pass" });
  act(s, "id0", { type: "bid", v: 2 });
  assert.deepEqual(s.players.map((p) => p.crates), [0, 4, 2]);
  const r = scoreEpoch(s);
  assert.deepEqual(r.map((x) => x.traders), [2, 6, 3]);
  s.players[s.turn].tiles.god = 1; s.track = ["trader"];
  assert.equal(s.turn, 1);
  act(s, id(s), { type: "god", slot: 0 });
  assert.deepEqual(s.players.map((p) => p.crates), [2, 4, 3], "P1 claims one trader: P0 (2 traders) +2, P2 (1 trader) +1");
});

test("full game to a winner, then a rematch; view hides the bag", () => {
  const s = table(2);
  for (let e = 1; e <= 3; e++) {
    s.raCount = s.raMax - 1;
    draw(s, "ra");
    if (e < 3) { assert.equal(s.phase, "scoring"); act(s, "id0", { type: "next" }); }
  }
  assert.equal(s.phase, "over");
  assert.equal(s.winners.length, 1, "ties break on the highest sun disk");
  const v = view(s, "id1", ["id1"]);
  assert.equal(v.bag, undefined);
  assert.equal(v.you, 1);
  assert.equal(v.players[1].online, true);
  act(s, "id0", { type: "rematch" });
  assert.equal(s.phase, "lobby");
});
