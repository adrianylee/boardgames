import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { runPower } from "../src/powers.js";
import { BIRDS, BIRD, powerText } from "../public/rules.js";

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const face = (i) => () => (i + 0.5) / 6;
let rng = seeded(11);

function table(n = 2, opts = {}) {
  rng = seeded(11);
  const s = createRoom("ABCD", "Ana", "a");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "a", { type: "opts", europe: true, oceania: true, promos: true, ...opts }, rng);
  act(s, "a", { type: "start" }, rng);
  for (const p of s.players) act(s, p.id, { type: "setup", birds: p.setup.birds.slice(0, 2), food: ["w", "s", "f"], bonus: p.setup.bonus[0] }, rng);
  for (const p of s.players) { p.hand = []; p.food = { w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 }; }
  s.q = [];
  return s;
}
const named = (n) => BIRDS.find((b) => b.name === n);
const put = (p, h, n, extra = {}) => { p.board[h].push({ id: named(n).id, eggs: 0, cache: 0, tuck: 0, ...extra }); return p.board[h].at(-1); };
const where = (p, n) => { for (const h of ["forest", "grassland", "wetland"]) { const i = p.board[h].findIndex((x) => BIRD[x.id].name === n); if (i >= 0) return [h, i]; } };
const fire = (s, pi, n, r = rng) => runPower(s, pi, ...where(s.players[pi], n), r);
const ans = (s, pi, a, r = rng) => act(s, s.players[pi].id, a, r);
const stack = (s, ...ids) => { s.deck = [...ids].reverse(); s.discard = []; };
const find = (pred) => BIRDS.find(pred).id;
const findAll = (pred, n) => BIRDS.filter(pred).slice(0, n).map((b) => b.id);
const ids = (...ns) => ns.map((n) => named(n).id);
const eggs = (p) => ["forest", "grassland", "wetland"].flatMap((h) => p.board[h]).reduce((a, x) => a + x.eggs, 0);
const total = (p) => Object.values(p.food).reduce((a, n) => a + n, 0);
const wCost = (b) => b.cost.includes("w"), noW = (b) => !b.cost.includes("w");
// Cards that only sit in a hand, the deck, the tray or the discard pile: never one with a brown power, which a copy
// power could pick up. Whether any other bird has a power cannot change which cards a test finds.
const plain = (b) => b.color !== "brown";

test("every b1 power code has card text", () => {
  for (const b of BIRDS) if (b.power?.startsWith("b1")) assert.notEqual(powerText(b.power), b.power, b.name);
});

test("Acadian Flycatcher: draws and discards, gains and caches an insect only when the cost has one", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Acadian Flycatcher");
  const hit = find((b) => wCost(b) && plain(b)), miss = find((b) => noW(b) && plain(b));
  stack(s, hit); fire(s, 0, "Acadian Flycatcher");
  assert.deepEqual([p.food.w, x.cache, s.discard.at(-1)], [1, 1, hit]);
  stack(s, miss); fire(s, 0, "Acadian Flycatcher");
  assert.deepEqual([p.food.w, x.cache], [1, 1]);
  s.deck = []; s.discard = []; fire(s, 0, "Acadian Flycatcher");
  assert.equal(p.food.w, 1);
});

test("American Redstart takes any die; Great Crested Flycatcher only an insect", () => {
  const s = table(), p = s.players[0];
  put(p, "forest", "American Redstart"); s.feeder = ["m", "f", "w", "b", "s"];
  fire(s, 0, "American Redstart"); ans(s, 0, { type: "food", i: 0 });
  assert.equal(p.food.m, 1);
  put(p, "forest", "Great Crested Flycatcher"); s.feeder = ["m", "w"];
  fire(s, 0, "Great Crested Flycatcher");
  assert.throws(() => ans(s, 0, { type: "food", i: 0 }), "only an insect die may be taken");
  ans(s, 0, { type: "food", i: 1 }); assert.deepEqual([p.food.w, s.feeder], [1, ["m"]]);
});

test("American Wigeon: everyone may tuck; only your own tuck earns the deck tuck", () => {
  const s = table(), a = s.players[0], b = s.players[1];
  const w = put(a, "wetland", "American Wigeon"), other = put(a, "wetland", "American Avocet");
  const theirs = put(b, "wetland", "American Avocet");
  const [c1, c2, c3, c4] = findAll(plain, 4); a.hand = [c1]; b.hand = [c2]; stack(s, c3, c4);
  fire(s, 0, "American Wigeon");
  assert.equal(s.q[0].p, 0);
  ans(s, 0, { type: "pick", v: "wetland:1" });
  ans(s, 0, { type: "tuck", card: c1 });
  assert.deepEqual([other.tuck, w.tuck, a.hand.length], [1, 1, 0]);
  assert.equal(s.q[0].p, 1);
  ans(s, 1, { type: "tuck", card: c2 });
  assert.deepEqual([theirs.tuck, w.tuck, s.q.length], [1, 1, 0]);
  a.hand = [c1]; b.hand = []; stack(s, c3);
  fire(s, 0, "American Wigeon"); ans(s, 0, { type: "skip" });
  assert.equal(w.tuck, 1, "declined: no deck tuck");
});

test("Audouin's Gull: tuck one of two drawn cards, keep the other; one card left means it is tucked", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Audouin's Gull");
  const [c1, c2] = findAll(plain, 2); stack(s, c1, c2);
  fire(s, 0, "Audouin's Gull"); ans(s, 0, { type: "pick", v: c1 });
  assert.deepEqual([x.tuck, p.hand], [1, [c2]]);
  stack(s, c1); p.hand = []; fire(s, 0, "Audouin's Gull");
  assert.deepEqual([x.tuck, p.hand.length], [2, 0]);
  s.deck = []; s.discard = []; fire(s, 0, "Audouin's Gull");
  assert.equal(x.tuck, 2);
});

test("Australasian Shoveler: you and the chosen player draw; alone it does nothing", () => {
  const s = table(3);
  put(s.players[0], "wetland", "Australasian Shoveler"); fire(s, 0, "Australasian Shoveler");
  ans(s, 0, { type: "pick", v: 2 });
  assert.deepEqual(s.players.map((p) => p.hand.length), [1, 0, 1]);
  const solo = table(1); put(solo.players[0], "wetland", "Australasian Shoveler"); fire(solo, 0, "Australasian Shoveler");
  assert.equal(solo.players[0].hand.length, 0);
});

test("Australian Ibis: draws 2 from the shuffled discard, tucks or keeps one, discards the other", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Australian Ibis");
  const [c1, c2, c3] = findAll(plain, 3); s.discard = [c1, c2, c3];
  fire(s, 0, "Australian Ibis");
  const opts = s.q[0].opts.map((o) => o.v), pick = opts.find((v) => v.startsWith("t:")), id = pick.slice(2);
  ans(s, 0, { type: "pick", v: pick });
  assert.equal(x.tuck, 1);
  assert.equal(s.discard.length, 2); assert.ok(!s.discard.includes(id));
  s.discard = []; fire(s, 0, "Australian Ibis"); assert.equal(s.q.length, 0);
});

test("Black Noddy: resets, gains every fish, may discard them to tuck", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Black Noddy");
  fire(s, 0, "Black Noddy", face(2));
  assert.deepEqual([p.food.f, s.feeder.length], [5, 0]);
  ans(s, 0, { type: "foods", f: "f" }); ans(s, 0, { type: "foods", f: "f" }); ans(s, 0, { type: "skip" });
  assert.deepEqual([p.food.f, x.tuck], [3, 2]);
  const t = table(); put(t.players[0], "wetland", "Black Noddy"); fire(t, 0, "Black Noddy", face(0));
  assert.deepEqual([t.players[0].food.f, t.q.length], [0, 0]);
});

test("Black-Shouldered Kite: gains a mouse; giving it away lays up to 3 eggs, capped by the limit", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Black-Shouldered Kite");
  fire(s, 0, "Black-Shouldered Kite", face(4));
  assert.equal(p.food.m, 1);
  ans(s, 0, { type: "pick", v: 1 });
  assert.deepEqual([p.food.m, s.players[1].food.m, x.eggs], [0, 1, 3]);
  const lim = table(), y = put(lim.players[0], "wetland", "Black-Shouldered Kite", { eggs: 1 });
  fire(lim, 0, "Black-Shouldered Kite", face(4)); ans(lim, 0, { type: "pick", v: 1 });
  assert.equal(y.eggs, 3);
  const full = table(), z = put(full.players[0], "wetland", "Black-Shouldered Kite", { eggs: 3 });
  fire(full, 0, "Black-Shouldered Kite", face(4)); assert.deepEqual([full.q.length, full.players[0].food.m], [0, 1]);
  const none = table(); put(none.players[0], "wetland", "Black-Shouldered Kite"); fire(none, 0, "Black-Shouldered Kite", face(0));
  assert.equal(total(none.players[0]), 0);
});

test("Black-and-White Warbler: offers the rolled food and the opposite face", () => {
  const s = table(), p = s.players[0]; put(p, "forest", "Black-and-White Warbler");
  fire(s, 0, "Black-and-White Warbler", face(1));
  const v = s.q[0].opts.map((o) => o.v); assert.deepEqual(v.sort(), ["b", "n", "s"], "pearl die: seed/nectar faces berry/nectar");
  ans(s, 0, { type: "pick", v: "b" }); assert.equal(p.food.b, 1);
  s.dice = "base"; s.q = []; fire(s, 0, "Black-and-White Warbler", face(0));
  assert.deepEqual(s.q[0].opts.map((o) => o.v).sort(), ["m", "w"], "wood die: insect faces mouse");
  s.q = []; fire(s, 0, "Black-and-White Warbler", face(2));
  assert.deepEqual(s.q[0].opts.map((o) => o.v).sort(), ["f", "s", "w"], "wood die: fish faces insect/seed");
});

test("Blood Pheasant: only food kinds missing from the feeder", () => {
  const s = table(); put(s.players[0], "grassland", "Blood Pheasant");
  s.feeder = ["w", "s", "f", "w/s", "b"]; fire(s, 0, "Blood Pheasant");
  assert.throws(() => ans(s, 0, { type: "chooseFood", f: "w" }));
  ans(s, 0, { type: "chooseFood", f: "m" }); assert.equal(s.players[0].food.m, 1);
  s.feeder = ["w", "s", "f", "b", "m"]; s.opts.oceania = false; s.q = []; fire(s, 0, "Blood Pheasant");
  assert.equal(s.q.length, 0);
});

test("Blue Duck: lays an egg only when the reset feeder holds no mouse", () => {
  const s = table(), x = put(s.players[0], "wetland", "Blue Duck");
  fire(s, 0, "Blue Duck", face(0)); assert.equal(x.eggs, 1);
  fire(s, 0, "Blue Duck", face(4)); assert.equal(x.eggs, 1);
  x.eggs = 3; fire(s, 0, "Blue Duck", face(0)); assert.equal(x.eggs, 3);
});

test("Brahminy Starling: each discarded food tucks a card, any discard earns a die", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Brahminy Starling");
  p.food.w = 2; p.food.n = 1; s.feeder = ["s", "w"];
  fire(s, 0, "Brahminy Starling");
  ans(s, 0, { type: "foods", f: "w" }); ans(s, 0, { type: "foods", f: "n" }); ans(s, 0, { type: "skip" });
  assert.deepEqual([x.tuck, p.food.w, p.food.n], [2, 1, 0]);
  assert.equal(s.q[0].k, "food"); ans(s, 0, { type: "food", i: 0 }); assert.equal(p.food.s, 1);
  const t = table(); put(t.players[0], "forest", "Brahminy Starling"); t.players[0].food.w = 1;
  fire(t, 0, "Brahminy Starling"); ans(t, 0, { type: "skip" }); assert.equal(t.q.length, 0);
  const u = table(); put(u.players[0], "forest", "Brahminy Starling"); fire(u, 0, "Brahminy Starling"); assert.equal(u.q.length, 0);
});

test("Brown Falcon: tucks a card costing insect or mouse, discards the rest", () => {
  const s = table(), x = put(s.players[0], "grassland", "Brown Falcon");
  const hit = find((b) => (wCost(b) || b.cost.includes("m")) && plain(b)), miss = find((b) => !wCost(b) && !b.cost.includes("m") && plain(b));
  stack(s, hit, miss); fire(s, 0, "Brown Falcon"); assert.equal(x.tuck, 1);
  fire(s, 0, "Brown Falcon"); assert.deepEqual([x.tuck, s.discard.at(-1)], [1, miss]);
  const wild = find((b) => b.cost.length > 0 && b.cost.every((f) => f === "*"));
  stack(s, wild); fire(s, 0, "Brown Falcon"); assert.equal(x.tuck, 1, "a wild cost is not an insect or a mouse");
});

test("Brown Thrasher: discards a brown tray card and may copy it; reset can find one", () => {
  const s = table(), p = s.players[0]; put(p, "wetland", "Brown Thrasher");
  const brown = find((b) => /^gain:s:1$/.test(b.power ?? "")), junk = findAll(plain, 2);
  s.tray = [brown, ...junk];
  fire(s, 0, "Brown Thrasher"); ans(s, 0, { type: "pick", v: "go" });
  ans(s, 0, { type: "pick", v: `c:${brown}` });
  assert.deepEqual([p.food.s, s.tray.length, s.discard.includes(brown)], [1, 2, true]);
  s.tray = [...junk]; s.q = [];
  fire(s, 0, "Brown Thrasher"); assert.ok(!s.q[0].opts.some((o) => o.v === "go"));
  ans(s, 0, { type: "skip" }); assert.equal(s.q.length, 0);
});

test("Cactus Wren: discard a card, lay 2 on a bird with the same nest, limited by the egg limit", () => {
  const s = table(), p = s.players[0]; put(p, "grassland", "Cactus Wren");
  const card = find((b) => b.nest === "ground" && plain(b)), cup = find((b) => b.nest === "cup" && plain(b));
  const g = put(p, "grassland", BIRD[find((b) => b.nest === "ground" && b.eggs >= 2 && b.hab.includes("grassland") && plain(b))].name);
  p.hand = [card];
  fire(s, 0, "Cactus Wren"); ans(s, 0, { type: "pick", v: card }); ans(s, 0, { type: "pick", v: "grassland:1" });
  assert.equal(g.eggs, 2);
  p.hand = [cup]; fire(s, 0, "Cactus Wren"); ans(s, 0, { type: "pick", v: cup });
  assert.equal(g.eggs, 2, "only the wild-nest Wren itself matches a cup nest");
  assert.equal(p.board.grassland[0].eggs, 2);
  p.hand = []; fire(s, 0, "Cactus Wren"); assert.equal(s.q.length, 0);
});

test("Canada Jay: cache a food, then gain a food of a cached type", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Canada Jay"); p.food.s = 1;
  fire(s, 0, "Canada Jay"); ans(s, 0, { type: "foods", f: "s" });
  assert.deepEqual([x.cache, p.food.s], [1, 0]);
  ans(s, 0, { type: "pick", v: "s" }); assert.equal(p.food.s, 1);
  fire(s, 0, "Canada Jay"); ans(s, 0, { type: "skip" }); ans(s, 0, { type: "pick", v: "s" });
  assert.deepEqual([x.cache, p.food.s], [1, 2]);
  const t = table(); put(t.players[0], "forest", "Canada Jay"); fire(t, 0, "Canada Jay"); assert.equal(t.q.length, 0);
});

test("Canada Warbler: all lay an egg or all draw", () => {
  const s = table(), [a, b] = s.players; put(a, "grassland", "Canada Warbler"); const y = put(b, "forest", "American Redstart");
  fire(s, 0, "Canada Warbler"); ans(s, 0, { type: "pick", v: "card" });
  assert.deepEqual([a.hand.length, b.hand.length], [1, 1]);
  fire(s, 0, "Canada Warbler"); ans(s, 0, { type: "pick", v: "egg" });
  ans(s, 0, { type: "eggs", hab: "grassland", i: 0 });
  ans(s, 1, { type: "eggs", hab: "forest", i: 0 });
  assert.deepEqual([a.board.grassland[0].eggs, y.eggs], [1, 1]);
});

test("Cockatiel: discards a seed to tuck a tray card; needs a seed", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Cockatiel"); p.food.s = 1;
  const [c1] = findAll(plain, 1); s.tray = [c1, ...findAll(plain, 2).slice(1)];
  fire(s, 0, "Cockatiel"); ans(s, 0, { type: "foods", f: "s" }); ans(s, 0, { type: "pick", v: c1 });
  assert.deepEqual([x.tuck, p.food.s, s.tray.includes(c1)], [1, 0, false]);
  fire(s, 0, "Cockatiel"); assert.equal(s.q.length, 0);
});

test("Common Crane and Common Tern", () => {
  const s = table(), p = s.players[0]; put(p, "grassland", "Common Crane"); put(p, "wetland", "Common Tern");
  s.discard = [find((b) => b.cost.includes("s") && plain(b))]; fire(s, 0, "Common Crane"); assert.equal(p.food.s, 1);
  s.discard = [find((b) => !b.cost.includes("s") && plain(b))]; fire(s, 0, "Common Crane"); assert.equal(p.food.s, 1);
  s.discard = []; fire(s, 0, "Common Crane"); assert.equal(p.food.s, 1);
  fire(s, 0, "Common Tern"); assert.equal(p.food.f, 0);
  s.players[1].food.f = 1; fire(s, 0, "Common Tern"); assert.deepEqual([p.food.f, s.players[1].food.f], [1, 1]);
});

test("Common Eider: moves an egg to a neighbour to draw", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Common Eider", { eggs: 1 }), n = put(p, "wetland", "Common Goldeneye");
  fire(s, 0, "Common Eider"); ans(s, 0, { type: "pick", v: "wetland:1" });
  assert.deepEqual([x.eggs, n.eggs, p.hand.length], [0, 1, 1]);
  fire(s, 0, "Common Eider"); assert.equal(s.q.length, 0);
  x.eggs = 1; n.eggs = BIRD[n.id].eggs; fire(s, 0, "Common Eider"); assert.equal(s.q.length, 0);
});

test("Common Little Bittern takes only a card that can live in the meadow", () => {
  const s = table(), p = s.players[0]; put(p, "wetland", "Common Little Bittern");
  const g = find((b) => b.hab.includes("grassland")), nog = find((b) => !b.hab.includes("grassland"));
  s.tray = [nog, g]; fire(s, 0, "Common Little Bittern");
  assert.throws(() => ans(s, 0, { type: "trayPick", from: 0 }));
  ans(s, 0, { type: "trayPick", from: 1 }); assert.deepEqual(p.hand, [g]);
  s.tray = [nog]; fire(s, 0, "Common Little Bittern"); assert.equal(s.q.length, 0);
});

test("Common Wood Pigeon needs two dice with the same face", () => {
  const s = table(), p = s.players[0]; put(p, "forest", "Common Wood Pigeon");
  s.feeder = ["w", "s", "f", "b", "m"]; fire(s, 0, "Common Wood Pigeon"); assert.equal(total(p), 0);
  s.feeder = ["f", "s", "f", "b", "m"]; fire(s, 0, "Common Wood Pigeon");
  assert.deepEqual([p.food.f, s.feeder.length], [1, 4]);
  s.feeder = ["w/s", "w/s", "b"]; fire(s, 0, "Common Wood Pigeon"); ans(s, 0, { type: "pick", v: "w/s|s" });
  assert.deepEqual([p.food.s, s.feeder], [1, ["w/s", "b"]]);
});

test("Crimson-Bellied Tragopan: give a food to lay 2 eggs; no room means no prompt", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Crimson-Bellied Tragopan"); p.food.b = 1;
  fire(s, 0, "Crimson-Bellied Tragopan"); ans(s, 0, { type: "foods", f: "b" });
  assert.deepEqual([x.eggs, s.players[1].food.b, p.food.b], [2, 1, 0]);
  x.eggs = BIRD[x.id].eggs; p.food.b = 1; fire(s, 0, "Crimson-Bellied Tragopan"); assert.equal(s.q.length, 0);
  const solo = table(1), y = put(solo.players[0], "forest", "Crimson-Bellied Tragopan"); solo.players[0].food.b = 1;
  fire(solo, 0, "Crimson-Bellied Tragopan"); assert.equal(solo.q.length, 0); assert.equal(y.eggs, 0);
});

test("Demoiselle Crane: keep one, the other returns to the top of the deck", () => {
  const s = table(), p = s.players[0]; put(p, "grassland", "Demoiselle Crane");
  const [c1, c2, c3] = findAll(plain, 3); stack(s, c1, c2, c3);
  fire(s, 0, "Demoiselle Crane"); ans(s, 0, { type: "pick", v: c1 });
  assert.deepEqual([p.hand, s.deck.at(-1), s.deck.length], [[c1], c2, 2]);
});

test("Eastern Meadowlark: 2 eggs on itself, others lay on a ground nest", () => {
  const s = table(), [a, b] = s.players, x = put(a, "grassland", "Eastern Meadowlark");
  const g = put(b, "grassland", BIRD[find((bd) => bd.nest === "ground" && bd.hab.includes("grassland") && plain(bd))].name), cup = put(b, "forest", BIRD[find((bd) => bd.nest === "cup" && bd.hab.includes("forest") && plain(bd))].name);
  fire(s, 0, "Eastern Meadowlark");
  assert.equal(x.eggs, 2);
  assert.throws(() => ans(s, 1, { type: "eggs", hab: "forest", i: 0 }));
  ans(s, 1, { type: "eggs", hab: "grassland", i: 0 }); assert.deepEqual([g.eggs, cup.eggs], [1, 0]);
  const solo = table(1), y = put(solo.players[0], "grassland", "Eastern Meadowlark"); fire(solo, 0, "Eastern Meadowlark"); assert.deepEqual([y.eggs, solo.q.length], [2, 0]);
});

test("Eastern Rosella: everyone gains nectar, you also a seed", () => {
  const s = table(); put(s.players[0], "forest", "Eastern Rosella"); fire(s, 0, "Eastern Rosella");
  assert.deepEqual(s.players.map((p) => p.food.n), [1, 1]); assert.equal(s.players[0].food.s, 1);
});

test("Eleonora's Falcon: lays an egg only when a rolled die shows a mouse", () => {
  const s = table(), x = put(s.players[0], "grassland", "Eleonora's Falcon");
  s.feeder = []; fire(s, 0, "Eleonora's Falcon", face(4)); assert.equal(x.eggs, 1);
  fire(s, 0, "Eleonora's Falcon", face(0)); assert.equal(x.eggs, 1);
  s.feeder = ["w", "w", "w", "w", "w"]; fire(s, 0, "Eleonora's Falcon", face(4)); assert.equal(x.eggs, 1, "no dice outside the feeder");
});

test("Eurasian Nutcracker caches a seed on each chosen forest bird, limited by seeds", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Eurasian Nutcracker"), y = put(p, "forest", "American Redstart"); p.food.s = 2;
  fire(s, 0, "Eurasian Nutcracker"); ans(s, 0, { type: "pick", v: "forest:1" }); ans(s, 0, { type: "pick", v: "forest:0" });
  assert.deepEqual([x.cache, y.cache, p.food.s, s.q.length], [1, 1, 0, 0]);
  const t = table(); put(t.players[0], "forest", "Eurasian Nutcracker"); fire(t, 0, "Eurasian Nutcracker"); assert.equal(t.q.length, 0);
});

test("Eurasian Wigeon: takes a seed card from the tray, after an optional reset", () => {
  const s = table(), p = s.players[0]; put(p, "wetland", "Eurasian Wigeon");
  const seed = find((b) => b.cost.includes("s") && plain(b)), other = find((b) => !b.cost.includes("s") && plain(b));
  s.tray = [other, seed, other]; fire(s, 0, "Eurasian Wigeon"); ans(s, 0, { type: "pick", v: "go" });
  assert.throws(() => ans(s, 0, { type: "trayPick", from: 0 }));
  ans(s, 0, { type: "trayPick", from: 1 }); assert.deepEqual(p.hand, [seed]);
  fire(s, 0, "Eurasian Wigeon"); ans(s, 0, { type: "pick", v: "reset" });
  assert.equal(s.tray.length, 3);
});

test("Eurasian Wryneck: more food than every neighbour", () => {
  const s = table(3), p = s.players[0]; put(p, "forest", "Eurasian Wryneck"); s.feeder = ["w"];
  p.food.s = 2; s.players[1].food.s = 1; s.players[2].food.s = 2;
  fire(s, 0, "Eurasian Wryneck"); assert.equal(s.q.length, 0);
  s.players[2].food.s = 1; fire(s, 0, "Eurasian Wryneck"); assert.equal(s.q[0].k, "food");
  const duo = table(), q = duo.players[0]; put(q, "forest", "Eurasian Wryneck"); q.food.s = 1; fire(duo, 0, "Eurasian Wryneck"); assert.equal(duo.q.length, 1);
});

test("European Golden Plover: tuck, then each player takes a die from the chosen starter", () => {
  const s = table(), [a, b] = s.players, x = put(a, "grassland", "European Golden Plover"); a.hand = findAll(plain, 1); s.feeder = ["w", "s", "f"];
  fire(s, 0, "European Golden Plover"); ans(s, 0, { type: "tuck", card: a.hand[0] });
  assert.equal(x.tuck, 1);
  ans(s, 0, { type: "pick", v: 1 });
  assert.deepEqual(s.q.map((q) => q.p), [1, 0]);
  ans(s, 1, { type: "food", i: 0 }); ans(s, 0, { type: "food", i: 0 });
  assert.deepEqual([b.food.w, a.food.s], [1, 1]);
});

test("European Herring Gull: tuck a card to take the top of the discard pile", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "European Herring Gull"); const [c1, c2] = findAll(plain, 2);
  p.hand = [c1]; s.discard = [c2];
  fire(s, 0, "European Herring Gull"); ans(s, 0, { type: "tuck", card: c1 });
  assert.deepEqual([x.tuck, p.hand, s.discard], [1, [c2], []]);
  fire(s, 0, "European Herring Gull"); assert.equal(s.q.length, 0);
});

test("European Serin discards all food to tuck 3 and needs at least 1", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "European Serin"); fire(s, 0, "European Serin"); assert.equal(s.q.length, 0);
  p.food.s = 2; p.food.n = 1; stack(s, ...findAll(plain, 5));
  fire(s, 0, "European Serin"); ans(s, 0, { type: "pick", v: "yes" });
  assert.deepEqual([total(p), x.tuck], [0, 3]);
  p.food.w = 1; stack(s, ...findAll(plain, 2)); fire(s, 0, "European Serin"); ans(s, 0, { type: "pick", v: "yes" });
  assert.equal(x.tuck, 5);
});

test("European Shag tucks a card from hand to gain a fish", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "European Shag"); p.hand = findAll(plain, 1);
  fire(s, 0, "European Shag"); ans(s, 0, { type: "tuck", card: p.hand[0] }); assert.deepEqual([p.food.f, x.tuck], [1, 1]);
});

test("Fernbird: keep an insect card or discard it for an egg; other cards are discarded", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Fernbird"), w = find((b) => wCost(b) && plain(b)), n = find((b) => noW(b) && plain(b));
  stack(s, w); fire(s, 0, "Fernbird"); ans(s, 0, { type: "pick", v: "keep" }); assert.deepEqual(p.hand, [w]);
  stack(s, w); fire(s, 0, "Fernbird"); ans(s, 0, { type: "pick", v: "lay" }); assert.deepEqual([x.eggs, p.hand.length], [1, 1]);
  stack(s, n); fire(s, 0, "Fernbird"); assert.deepEqual([p.hand.length, s.discard.at(-1)], [1, n]);
  x.eggs = BIRD[x.id].eggs; stack(s, w); fire(s, 0, "Fernbird"); assert.equal(p.hand.length, 2, "no room: keeps");
});

test("Goldcrest: discard a card to play another bird in the woodland", () => {
  const s = table(), p = s.players[0]; put(p, "forest", "Goldcrest"); const [c1, c2] = findAll((b) => plain(b) && b.hab.includes("forest") && b.cost.length === 0 || (plain(b) && b.hab.includes("forest")), 2);
  p.hand = [c1, c2]; fire(s, 0, "Goldcrest"); ans(s, 0, { type: "pick", v: c1 });
  assert.deepEqual([s.q[0].k, s.q[0].target, p.hand], ["playExtra", "forest", [c2]]);
  p.hand = [c1]; s.q = []; fire(s, 0, "Goldcrest"); assert.equal(s.q.length, 0);
});

test("Great Argus caches a food to lay an egg in the woodland", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Great Argus"); p.food.b = 1;
  fire(s, 0, "Great Argus"); ans(s, 0, { type: "pick", v: "b" }); ans(s, 0, { type: "eggs", hab: "forest", i: 0 });
  assert.deepEqual([x.cache, x.eggs, p.food.b], [1, 1, 0]);
  x.eggs = BIRD[x.id].eggs; p.food.b = 1; fire(s, 0, "Great Argus"); assert.deepEqual([s.q.length, p.food.b], [0, 1]);
});

test("Great Eared Nightjar: caches an insect per woodland card drawn before the first other card", () => {
  const s = table(), x = put(s.players[0], "grassland", "Great Eared Nightjar");
  const f = findAll((b) => b.hab.includes("forest") && plain(b), 2), nf = find((b) => !b.hab.includes("forest") && plain(b));
  stack(s, f[0], f[1], nf, f[0]); fire(s, 0, "Great Eared Nightjar");
  assert.deepEqual([x.cache, s.discard.length, s.deck.length], [2, 3, 1]);
  stack(s, ...f); fire(s, 0, "Great Eared Nightjar"); assert.equal(x.cache, 4);
  s.deck = []; s.discard = []; fire(s, 0, "Great Eared Nightjar"); assert.equal(x.cache, 4);
});

test("Greater Flamingo tucks and draws once per action cube on the other player's wetland", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Greater Flamingo"); s.players[1].cubes.wetland = 2;
  p.hand = findAll(plain, 3); const [c1, c2, c3] = p.hand;
  fire(s, 0, "Greater Flamingo"); ans(s, 0, { type: "pick", v: c1 }); ans(s, 0, { type: "pick", v: c2 });
  assert.deepEqual([x.tuck, p.hand.length], [2, 3]);
  p.hand = [c3]; fire(s, 0, "Greater Flamingo"); ans(s, 0, { type: "pick", v: c3 });
  assert.deepEqual([x.tuck, p.hand.length], [3, 1], "one card to tuck, one drawn");
  s.players[1].cubes.wetland = 0; fire(s, 0, "Greater Flamingo"); assert.equal(s.q.length, 0);
});

test("Greater Racket-Tailed Drongo tucks a brown-power bird and may copy it", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Greater Racket-Tailed Drongo");
  const brown = find((b) => /^gain:s:1$/.test(b.power ?? "")), junk = find(plain); p.hand = [junk];
  fire(s, 0, "Greater Racket-Tailed Drongo"); assert.equal(s.q.length, 0);
  p.hand = [junk, brown]; fire(s, 0, "Greater Racket-Tailed Drongo"); ans(s, 0, { type: "pick", v: `c:${brown}` });
  assert.deepEqual([x.tuck, p.food.s, p.hand], [1, 1, [junk]]);
});

test("Greater Scaup: keep or tuck one of three, return the others in a chosen order", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Greater Scaup"); const [c1, c2, c3] = findAll(plain, 3);
  stack(s, c1, c2, c3); fire(s, 0, "Greater Scaup"); ans(s, 0, { type: "pick", v: `t:${c1}` }); ans(s, 0, { type: "pick", v: c3 });
  assert.deepEqual([x.tuck, s.deck.slice(-2)], [1, [c2, c3]].map((v) => v));
});

test("Greater Spotted Eagle: tuck tray cards while the wingspans stay under 45 cm in total", () => {
  const s = table(), x = put(s.players[0], "wetland", "Greater Spotted Eagle");
  const small = findAll((b) => b.len && b.len < 20 && plain(b), 3), big = find((b) => b.len > 60 && plain(b)), flightless = find((b) => b.len === null && plain(b));
  s.tray = [small[0], big, small[1]]; fire(s, 0, "Greater Spotted Eagle");
  assert.throws(() => ans(s, 0, { type: "pick", v: big }));
  ans(s, 0, { type: "pick", v: small[0] }); ans(s, 0, { type: "pick", v: small[1] });
  assert.equal(x.tuck, 2);
  s.tray = [flightless, flightless, big]; s.q = []; fire(s, 0, "Greater Spotted Eagle");
  assert.ok(s.q[0].opts.some((o) => o.v === flightless));
});

test("Green Pygmy-Goose (shares b2duck with Pink-Eared Duck): keep one, give the other; alone it keeps one and discards the spare", () => {
  const s = table(), p = s.players[0]; put(p, "wetland", "Green Pygmy-Goose"); const [c1, c2] = findAll(plain, 2); stack(s, c1, c2);
  fire(s, 0, "Green Pygmy-Goose"); ans(s, 0, { type: "pick", v: c1 });
  assert.deepEqual([p.hand, s.players[1].hand], [[c1], [c2]]);
  const solo = table(1); put(solo.players[0], "wetland", "Green Pygmy-Goose"); stack(solo, c1, c2); fire(solo, 0, "Green Pygmy-Goose"); ans(solo, 0, { type: "pick", v: c2 });
  assert.deepEqual([solo.players[0].hand, solo.discard, solo.deck], [[c2], [c1], []]);
});

test("Grey Butcherbird: wingspan under 40 cm is tucked with a mouse cached", () => {
  const s = table(), x = put(s.players[0], "forest", "Grey Butcherbird"), sm = find((b) => b.len < 40 && plain(b)), big = find((b) => b.len > 60 && plain(b)), fl = find((b) => b.len === null && plain(b));
  stack(s, sm, big, fl); fire(s, 0, "Grey Butcherbird"); assert.deepEqual([x.tuck, x.cache], [1, 1]);
  fire(s, 0, "Grey Butcherbird"); assert.deepEqual([x.tuck, s.discard.at(-1)], [1, big]);
  fire(s, 0, "Grey Butcherbird"); assert.equal(x.tuck, 2, "flightless counts as under");
});

test("Grey Shrikethrush (shares b2heron with White-Faced Heron): gains every mouse and may cache some", () => {
  const s = table(), p = s.players[0], x = put(p, "forest", "Grey Shrikethrush");
  fire(s, 0, "Grey Shrikethrush", face(4)); assert.equal(p.food.m, 5);
  assert.deepEqual(s.q[0].opts.map((o) => o.v), [1, 2, 3, 4, 5]);
  ans(s, 0, { type: "pick", v: 2 }); assert.deepEqual([x.cache, p.food.m, s.q.length], [2, 3, 0]);
  const k = table(); const y = put(k.players[0], "forest", "Grey Shrikethrush"); fire(k, 0, "Grey Shrikethrush", face(4)); ans(k, 0, { type: "skip" });
  assert.deepEqual([y.cache, k.players[0].food.m], [0, 5]);
  const t = table(); put(t.players[0], "forest", "Grey Shrikethrush"); fire(t, 0, "Grey Shrikethrush", face(0)); assert.equal(t.q.length, 0);
});

test("Grey Teal keeps a wetland bird in hand or tucked and discards the rest", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Grey Teal");
  const wet = find((b) => b.hab.includes("wetland") && plain(b)), dry = findAll((b) => !b.hab.includes("wetland") && plain(b), 2);
  stack(s, dry[0], wet, dry[1]); fire(s, 0, "Grey Teal"); ans(s, 0, { type: "pick", v: `t:${wet}` });
  assert.deepEqual([x.tuck, p.hand.length, s.discard.length], [1, 0, 2]);
  stack(s, dry[0], dry[1]); fire(s, 0, "Grey Teal"); assert.deepEqual([s.q.length, s.discard.length], [0, 2]);
});

test("Gyrfalcon tucks a bird under 100 cm and returns the others in order", () => {
  const s = table(), x = put(s.players[0], "wetland", "Gyrfalcon");
  const sm = find((b) => b.len < 100 && plain(b)), bg = findAll((b) => b.len >= 100 && plain(b), 2);
  stack(s, bg[0], sm, bg[1]); fire(s, 0, "Gyrfalcon"); ans(s, 0, { type: "pick", v: bg[1] });
  assert.deepEqual([x.tuck, s.deck.slice(-2)], [1, [bg[0], bg[1]]].map((v) => v).reverse().reverse().slice().sort(() => 0));
});

test("Harlequin Duck discards an insect or fish to tuck up to 2 tray cards", () => {
  const s = table(), p = s.players[0], x = put(p, "wetland", "Harlequin Duck"); p.food.f = 1; s.tray = findAll(plain, 3);
  const [t1, t2] = s.tray;
  fire(s, 0, "Harlequin Duck"); ans(s, 0, { type: "foods", f: "f" }); ans(s, 0, { type: "pick", v: t1 }); ans(s, 0, { type: "skip" });
  assert.deepEqual([x.tuck, p.food.f, s.tray.length], [1, 0, 2]);
  fire(s, 0, "Harlequin Duck"); assert.equal(s.q.length, 0);
  p.food.s = 3; fire(s, 0, "Harlequin Duck"); assert.equal(s.q.length, 0, "a seed does not pay");
});

test("Hermit Thrush: every player with the fewest woodland birds takes a die, zero counts", () => {
  const s = table(3), [a, b, c] = s.players; put(a, "forest", "Hermit Thrush"); put(b, "forest", "American Redstart"); s.feeder = ["w", "s", "f"];
  fire(s, 0, "Hermit Thrush");
  assert.deepEqual(s.q.map((q) => q.p), [2]);
  ans(s, 2, { type: "food", i: 0 }); assert.equal(c.food.w, 1);
  const tie = table(2); put(tie.players[0], "forest", "Hermit Thrush"); put(tie.players[1], "forest", "American Redstart"); tie.feeder = ["w", "s"];
  fire(tie, 0, "Hermit Thrush"); assert.deepEqual(tie.q.map((q) => q.p), [0, 1]);
  const solo = table(1); put(solo.players[0], "forest", "Hermit Thrush"); solo.feeder = ["w"]; fire(solo, 0, "Hermit Thrush"); assert.deepEqual(solo.q.map((q) => q.p), [0]);
});

test("Horsfield's Bushlark discards a seed for up to 2 eggs", () => {
  const s = table(), p = s.players[0], x = put(p, "grassland", "Horsfield's Bushlark", { eggs: 1 }); fire(s, 0, "Horsfield's Bushlark"); assert.equal(s.q.length, 0);
  p.food.s = 1; fire(s, 0, "Horsfield's Bushlark"); ans(s, 0, { type: "foods", f: "s" });
  assert.deepEqual([x.eggs, p.food.s, s.q.length], [2 + (BIRD[x.id].eggs > 2 ? 1 : 0), 0, 0]);
});

test("Italian Sparrow lays only with 2 or 3 eggs", () => {
  const s = table(), x = put(s.players[0], "grassland", "Italian Sparrow", { eggs: 1 }); fire(s, 0, "Italian Sparrow"); assert.equal(x.eggs, 1);
  x.eggs = 2; fire(s, 0, "Italian Sparrow"); assert.equal(x.eggs, 3);
  fire(s, 0, "Italian Sparrow"); assert.equal(x.eggs, 4);
  fire(s, 0, "Italian Sparrow"); assert.equal(x.eggs, 4);
});

test("Kelp Gull draws a card for each food discarded", () => {
  const s = table(), p = s.players[0]; put(p, "wetland", "Kelp Gull"); p.food.w = 2; p.food.n = 1; fire(s, 0, "Kelp Gull");
  ans(s, 0, { type: "foods", f: "w" }); ans(s, 0, { type: "foods", f: "n" }); ans(s, 0, { type: "skip" });
  assert.deepEqual([p.hand.length, total(p)], [2, 1]);
  p.food = { w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 }; fire(s, 0, "Kelp Gull"); assert.equal(s.q.length, 0);
});

test("food cached on a bird you may spend pays b1 discard costs", () => {
  const setup = (name, hab = "forest") => { const s = table(), p = s.players[0], x = put(p, hab, name), tit = put(p, "forest", "Coal Tit", { cache: 2 }); return { s, p, x, tit, from: ["forest", p.board.forest.indexOf(tit)] }; };
  {
    const { s, p, x, tit, from } = setup("Horsfield's Bushlark", "grassland"); fire(s, 0, "Horsfield's Bushlark");
    ans(s, 0, { type: "foods", f: "s", from }); assert.deepEqual([x.eggs, tit.cache], [2, 1]);
  }
  {
    const { s, p, x, tit, from } = setup("Cockatiel"); const [t1] = s.tray = findAll(plain, 2); fire(s, 0, "Cockatiel");
    ans(s, 0, { type: "foods", f: "s", from }); ans(s, 0, { type: "pick", v: t1 }); assert.deepEqual([x.tuck, tit.cache], [1, 1]);
  }
  {
    const { s, p, x, tit, from } = setup("Brahminy Starling"); s.feeder = ["s", "w"]; fire(s, 0, "Brahminy Starling");
    ans(s, 0, { type: "foods", f: "s", from }); ans(s, 0, { type: "foods", f: "s", from });
    assert.deepEqual([x.tuck, tit.cache, s.q[0].k], [2, 0, "food"], "both cached seeds paid, the prompt ended");
  }
  {
    const { s, p, tit, from } = setup("Kelp Gull", "wetland"); const hand = p.hand.length; fire(s, 0, "Kelp Gull");
    ans(s, 0, { type: "foods", f: "s", from }); assert.deepEqual([p.hand.length, tit.cache], [hand + 1, 1]);
  }
  {
    const s = table(), p = s.players[0], x = put(p, "wetland", "Harlequin Duck"), k = put(p, "grassland", "Great Spotted Kiwi", { eggs: 1, cache: 1 });
    s.tray = findAll(plain, 3); const [t1] = s.tray;
    fire(s, 0, "Harlequin Duck"); ans(s, 0, { type: "foods", f: "w", from: ["grassland", 0] }); ans(s, 0, { type: "pick", v: t1 }); ans(s, 0, { type: "skip" });
    assert.deepEqual([x.tuck, k.cache, s.tray.length], [1, 0, 2]);
  }
});

test("Canada Jay and Crimson-Bellied Tragopan take food from the supply, never from a cache", () => {
  const s = table(), p = s.players[0], jay = put(p, "forest", "Canada Jay"), tit = put(p, "forest", "Coal Tit", { cache: 2 });
  p.food.b = 1; fire(s, 0, "Canada Jay"); assert.equal(s.q[0].supply, true);
  assert.throws(() => ans(s, 0, { type: "foods", f: "s", from: ["forest", 1] }), /supply/); assert.equal(tit.cache, 2);
  const t = table(), q = t.players[0]; put(q, "forest", "Crimson-Bellied Tragopan"); q.food.b = 1; fire(t, 0, "Crimson-Bellied Tragopan");
  assert.equal(t.q[0].supply, true);
});
