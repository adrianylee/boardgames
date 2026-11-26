// Behaviour tests for group b2: brown "when activated" powers. Each test sets up a board, fires the power
// through the real engine and answers its prompts the way a player would.
import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { BIRDS, BIRD, HABS, powerText } from "../public/rules.js";

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// An rng that returns the listed values in order and then 0 (the first face of every die).
const seq = (...v) => { const r = seeded(99); return () => (v.length ? v.shift() : r()); };
const FACE = { w: 0.05, s: 0.2, f: 0.4, b: 0.55, m: 0.75 };

function S(n = 2, script) {
  const rng = seeded(7);
  const s = createRoom("ABCD", "Ana", "a");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "a", { type: "opts", europe: true, oceania: true, promos: true }, rng);
  act(s, "a", { type: "start" }, rng);
  for (const p of s.players) act(s, p.id, { type: "setup", birds: p.setup.birds.slice(0, 2), food: ["w", "s", "f"], bonus: p.setup.bonus[0] }, rng);
  s.q = []; s.turn = 0;
  for (const p of s.players) { p.food = none(); p.hand = []; }
  return { s, rng: script ?? rng, p: s.players[0] };
}
const none = () => ({ w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 });
const named = (n) => { const b = BIRDS.find((x) => x.name === n); assert.ok(b, n); return b; };
const put = (p, h, name, extra = {}) => { const b = named(name); assert.ok(b.power, `${name} has a power`); p.board[h].push({ id: b.id, eggs: 0, cache: 0, tuck: 0, ...extra }); return p.board[h].at(-1); };
// Filler birds sit on a board without ever running a power: no power at all, or a white one (it only runs when played).
// Never a brown or pink power, so which other birds have powers cannot change a test. The pick depends only on how many
// birds are already on that player's board, so every test chooses the same fillers whatever ran before it.
const silent = (b) => !b.power || b.color === "white";
const filler = (p, hab, min) => {
  const pool = BIRDS.filter((b) => silent(b) && b.hab.includes(hab) && b.eggs >= min);
  assert.ok(pool.length >= 6, `filler pool for ${hab} is too small`);
  return pool[HABS.reduce((n, h) => n + p.board[h].length, 0) % pool.length];
};
const putPlain = (p, h, extra = {}, min = 1) => { const b = filler(p, h, min); p.board[h].push({ id: b.id, eggs: 0, cache: 0, tuck: 0, ...extra }); return p.board[h].at(-1); };
// A bird that can be played from hand without firing a power: white powers fire on play, brown ones only when activated.
const playable = (b) => !b.power || b.color === "brown";
const full = (x) => { x.eggs = BIRD[x.id].eggs; return x; };
const fire = (s, rng, pi, h, i = 0) => {
  s.q = [{ p: pi, k: "layOn" }, { p: pi, k: "power", hab: h, i }];
  act(s, s.players[pi].id, { type: "skip" }, rng);
};
const ans = (s, rng, a) => act(s, s.players[s.q[0].p].id, a, rng);
const pick = (s, rng, v) => ans(s, rng, { type: "pick", v });
const eat = (s, rng, f, from) => ans(s, rng, from ? { type: "foods", f, from } : { type: "foods", f });
const front = (s) => s.q[0];
const ptsIds = (...pts) => { const used = new Set(); return pts.map((n) => { const b = BIRDS.find((x) => x.pts === n && !used.has(x.id)); used.add(b.id); return b.id; }); };
const stack = (s, ...ids) => { s.deck = [...s.deck.slice(0, 20), ...[...ids].reverse()]; };
const cards = (s) => s.deck.length;

test("every b2 bird has a code and card text", () => {
  const codes = new Set(BIRDS.filter((b) => b.power?.startsWith("b2")).map((b) => b.power));
  assert.ok(codes.size >= 50);
  for (const c of codes) assert.notEqual(powerText(c), c, c);
});

test("cards with one printed text share one code, whichever group wrote the card", () => {
  const code = (n) => named(n).power;
  assert.equal(code("Pink-Eared Duck"), "b2duck"); assert.equal(code("Green Pygmy-Goose"), "b2duck");
  assert.equal(code("White-Faced Heron"), "b2heron:f"); assert.equal(code("Grey Shrikethrush"), "b2heron:m");
  assert.equal(code("Squacco Heron"), "b1TrayHab:w"); assert.equal(code("Common Little Bittern"), "b1TrayHab:g");
  assert.equal(code("White-Backed Woodpecker"), "b1Die"); assert.equal(code("American Redstart"), "b1Die");
  assert.equal(code("Ruddy Turnstone"), "b2turnstone:w", "no cache clause, so not the Acadian Flycatcher code");
  assert.equal(code("Acadian Flycatcher"), "b1Flycatcher"); assert.equal(code("Black Noddy"), "b1Noddy");
});

test("King Eider takes a die only with fewer than 4 food", () => {
  const { s, rng, p } = S(); put(p, "wetland", "King Eider");
  s.feeder = ["s", "w", "w", "w", "w"]; p.food = { ...none(), w: 2, s: 1 };
  fire(s, rng, 0, "wetland");
  assert.equal(front(s).k, "food");
  ans(s, rng, { type: "die", i: 0, f: "s" });
  assert.equal(p.food.s, 2); assert.equal(s.feeder.length, 4); assert.equal(s.q.length, 0);
  fire(s, rng, 0, "wetland");
  assert.equal(s.q.length, 0, "4 food: nothing");
  assert.equal(p.food.w + p.food.s, 4);
});
test("King Eider rerolls an empty feeder before taking", () => {
  const { s, rng, p } = S(); put(p, "wetland", "King Eider"); s.feeder = [];
  fire(s, rng, 0, "wetland");
  assert.equal(front(s).k, "food"); assert.equal(s.feeder.length, 5);
});

test("Korimako turns any number of rodents into nectar", () => {
  const { s, rng, p } = S(); put(p, "forest", "Korimako"); p.food.m = 3;
  fire(s, rng, 0, "forest");
  assert.deepEqual(front(s).opts.map((o) => o.v), [1, 2, 3]);
  pick(s, rng, 2);
  assert.equal(p.food.m, 1); assert.equal(p.food.n, 2); assert.equal(s.q.length, 0);
  fire(s, rng, 0, "forest"); ans(s, rng, { type: "skip" });
  assert.equal(p.food.m, 1);
  p.food.m = 0; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
});

test("Lesser Frigatebird: each player with a wetland egg may trade it for food, in turn order", () => {
  const { s, rng, p } = S(3); const x = put(p, "wetland", "Lesser Frigatebird", { eggs: 1 });
  const q1 = putPlain(s.players[1], "wetland", { eggs: 1 }), q2 = putPlain(s.players[2], "grassland", { eggs: 2 });
  fire(s, rng, 0, "wetland");
  assert.equal(front(s).p, 0); pick(s, rng, 0);
  assert.equal(x.eggs, 0); assert.equal(front(s).k, "chooseFood");
  ans(s, rng, { type: "food", f: "s" });
  assert.equal(p.food.s, 1); assert.equal(front(s).p, 1);
  ans(s, rng, { type: "skip" });
  assert.equal(q1.eggs, 1); assert.equal(s.q.length, 0, "player 2 has no wetland egg");
  assert.equal(q2.eggs, 2); assert.equal(s.players[2].food.s, 0);
});
test("Lesser Frigatebird with nobody holding a wetland egg does nothing", () => {
  const { s, rng, p } = S(); put(p, "wetland", "Lesser Frigatebird");
  fire(s, rng, 0, "wetland"); assert.equal(s.q.length, 0);
});

test("Lesser Spotted Woodpecker and Thekla's Lark: pay a food to lay 2, capped by the egg limit", () => {
  for (const [name, hab, f] of [["Lesser Spotted Woodpecker", "forest", "w"], ["Thekla's Lark", "grassland", "s"]]) {
    const { s, rng, p } = S(); const x = put(p, hab, name); p.food[f] = 2;
    fire(s, rng, 0, hab); eat(s, rng, f);
    assert.equal(x.eggs, 2); assert.equal(p.food[f], 1);
    x.eggs = BIRD[x.id].eggs - 1; fire(s, rng, 0, hab); eat(s, rng, f);
    assert.equal(x.eggs, BIRD[x.id].eggs, "only 1 fits"); assert.equal(p.food[f], 0);
    p.food[f] = 1; fire(s, rng, 0, hab); assert.equal(s.q.length, 0, "full bird: no prompt"); assert.equal(p.food[f], 1);
    x.eggs = 0; p.food[f] = 0; fire(s, rng, 0, hab); assert.equal(s.q.length, 0, "no food: no prompt");
    p.food[f] = 1; x.eggs = 0; fire(s, rng, 0, hab); ans(s, rng, { type: "skip" }); assert.equal(x.eggs, 0); assert.equal(p.food[f], 1);
  }
});

test("Luzon Bleeding-Heart tucks cheap draws and discards expensive ones", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Luzon Bleeding-Heart");
  const [a, b, c] = ptsIds(1, 2, 2); stack(s, a, b, c);
  fire(s, rng, 0, "forest"); pick(s, rng, "draw"); pick(s, rng, "draw");
  assert.match(front(s).opts[1].label, /Stop at 3 points and tuck/);
  pick(s, rng, "draw");
  assert.equal(x.tuck, 3, "3 cards at 5 points are tucked"); assert.equal(s.q.length, 0);
  const [d, e] = ptsIds(5, 3); stack(s, d, e); const disc = s.discard.length;
  fire(s, rng, 0, "forest"); pick(s, rng, "draw"); pick(s, rng, "draw");
  assert.match(front(s).opts[1].label, /discard/);
  pick(s, rng, "stop");
  assert.equal(x.tuck, 3); assert.equal(s.discard.length, disc + 2); assert.ok(s.discard.includes(d));
});
test("Luzon Bleeding-Heart: 6 points is not less than 6, stopping early tucks, an empty deck does nothing", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Luzon Bleeding-Heart");
  const [a, b] = ptsIds(3, 3); stack(s, a, b);
  fire(s, rng, 0, "forest"); pick(s, rng, "draw"); pick(s, rng, "draw"); pick(s, rng, "stop");
  assert.equal(x.tuck, 0, "exactly 6 points discards");
  const [c] = ptsIds(2); stack(s, c);
  fire(s, rng, 0, "forest"); pick(s, rng, "draw"); pick(s, rng, "stop"); assert.equal(x.tuck, 1);
  fire(s, rng, 0, "forest"); pick(s, rng, "stop"); assert.equal(x.tuck, 1, "stopping at once tucks nothing");
  s.deck = []; s.discard = [];
  fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0, "no cards at all: no prompt");
});

test("Many-Colored Fruit-Dove gives everyone a fruit and you one more", () => {
  const { s, rng, p } = S(3); put(p, "forest", "Many-Colored Fruit-Dove");
  fire(s, rng, 0, "forest");
  assert.deepEqual(s.players.map((q) => q.food.b), [2, 1, 1]);
});
test("Many-Colored Fruit-Dove alone still gains 2", () => {
  const { s, rng, p } = S(1); put(p, "forest", "Many-Colored Fruit-Dove");
  fire(s, rng, 0, "forest"); assert.equal(p.food.b, 2);
});

test("Mistletoebird gains a fruit, or swaps one for nectar", () => {
  const { s, rng, p } = S(); put(p, "forest", "Mistletoebird");
  fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0); assert.equal(p.food.b, 1, "no fruit to swap: gains one");
  fire(s, rng, 0, "forest"); assert.equal(front(s).opts.length, 2); pick(s, rng, "conv"); eat(s, rng, "b");
  assert.equal(p.food.b, 0); assert.equal(p.food.n, 1);
  p.food.b = 2; fire(s, rng, 0, "forest"); pick(s, rng, "gain"); assert.equal(p.food.b, 3); assert.equal(p.food.n, 1);
});

test("New Zealand Dabchick keeps 1 of 3, puts 1 on top and discards 1", () => {
  const { s, rng, p } = S(); put(p, "wetland", "New Zealand Dabchick");
  const [x1, x2, x3] = ptsIds(1, 2, 3); stack(s, x1, x2, x3); const hand = p.hand.length, disc = s.discard.length;
  fire(s, rng, 0, "wetland");
  assert.deepEqual(front(s).opts.map((o) => o.v), [x1, x2, x3]); pick(s, rng, x2);
  assert.deepEqual(front(s).opts.map((o) => o.v), [x1, x3]); pick(s, rng, x3);
  assert.equal(p.hand.length, hand + 1); assert.ok(p.hand.includes(x2));
  assert.equal(s.deck.at(-1), x3); assert.equal(s.discard.length, disc + 1); assert.ok(s.discard.includes(x1));
});
test("New Zealand Dabchick with a short deck and with none", () => {
  const { s, rng, p } = S(); put(p, "wetland", "New Zealand Dabchick");
  const [x1, x2] = ptsIds(1, 2); s.deck = [x2, x1]; s.discard = [];
  fire(s, rng, 0, "wetland"); pick(s, rng, x1);
  assert.ok(p.hand.includes(x1)); assert.deepEqual(s.deck, [x2], "the other goes back on top"); assert.equal(s.q.length, 0);
  s.deck = []; s.discard = []; const hand = p.hand.length;
  fire(s, rng, 0, "wetland"); assert.equal(p.hand.length, hand);
  s.deck = [x1]; fire(s, rng, 0, "wetland"); assert.ok(p.hand.includes(x1), "one card: kept"); assert.equal(s.q.length, 0);
});

test("New Zealand Falcon tucks only a small bird from hand and caches a rodent", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "New Zealand Falcon");
  const small = BIRDS.find((b) => b.len && b.len < 65), big = BIRDS.find((b) => b.len && b.len >= 65), flightless = BIRDS.find((b) => b.len == null);
  p.hand = [big.id, small.id, flightless.id];
  fire(s, rng, 0, "forest");
  assert.deepEqual(front(s).opts.map((o) => o.v), [small.id, flightless.id], "65 cm and over cannot be tucked, flightless can");
  pick(s, rng, flightless.id);
  assert.equal(x.tuck, 1); assert.equal(x.cache, 1); assert.deepEqual(p.hand, [big.id, small.id]);
  p.hand = [big.id]; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0, "no small bird: nothing"); assert.equal(x.cache, 1);
  p.hand = []; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
});

test("New Zealand Scaup tucks a card without invertebrate cost and discards one with", () => {
  const { s, rng, p } = S(); const x = put(p, "wetland", "New Zealand Scaup");
  const withW = BIRDS.find((b) => b.cost.includes("w")), without = BIRDS.find((b) => !b.cost.includes("w") && b.cost.length);
  stack(s, withW.id); fire(s, rng, 0, "wetland");
  assert.equal(p.food.w, 1); assert.equal(x.tuck, 0); assert.equal(s.discard.at(-1), withW.id);
  stack(s, without.id); const n = cards(s); fire(s, rng, 0, "wetland");
  assert.equal(x.tuck, 1); assert.equal(p.food.w, 1); assert.equal(cards(s), n - 1);
  s.deck = []; s.discard = []; fire(s, rng, 0, "wetland"); assert.equal(x.tuck, 1, "empty deck: nothing");
});

test("North Island Kokako: optional reset, then a fruit or nectar die", () => {
  const { s, rng, p } = S(); put(p, "forest", "North Island Kōkako");
  s.feeder = ["w", "b/n", "s", "s", "s"];
  fire(s, rng, 0, "forest");
  assert.equal(front(s).k, "pick"); assert.ok(front(s).optional);
  ans(s, rng, { type: "skip" });
  assert.equal(front(s).k, "food"); assert.equal(front(s).only, "bn");
  ans(s, rng, { type: "die", i: 1, f: "n" });
  assert.equal(p.food.n, 1); assert.equal(s.feeder.length, 4); assert.equal(s.q.length, 0);
});
test("North Island Kokako: resetting rerolls all five dice and nothing shows without fruit or nectar", () => {
  const { s, rng, p } = S(2, seq(0.2, 0.2, 0.2, 0.2, 0.2)); put(p, "forest", "North Island Kōkako");
  s.feeder = ["w", "w", "w", "w", "w"];
  fire(s, rng, 0, "forest"); pick(s, rng, "reset");
  assert.deepEqual(s.feeder, ["s/n", "s/n", "s/n", "s/n", "s/n"]);
  assert.equal(s.q.length, 1, "nectar is on the dice, so the die prompt stays");
  ans(s, rng, { type: "die", i: 0, f: "n" }); assert.equal(p.food.n, 1);
  s.feeder = ["w", "w", "w", "w", "w"]; fire(s, rng, 0, "forest"); ans(s, rng, { type: "skip" });
  assert.equal(s.q.length, 0, "no fruit or nectar die: nothing to take"); assert.equal(p.food.b, 0);
});

test("Northern Pintail tucks, draws, and may redraw twice", () => {
  const { s, rng, p } = S(); const x = put(p, "grassland", "Northern Pintail");
  const [a, b, c, d] = ptsIds(1, 2, 3, 4); p.hand = [a]; stack(s, b, c, d);
  fire(s, rng, 0, "grassland"); ans(s, rng, { type: "tuck", card: a });
  assert.equal(x.tuck, 1); assert.deepEqual(p.hand, [b]);
  pick(s, rng, "again"); assert.deepEqual(p.hand, [c]); assert.ok(s.discard.includes(b));
  pick(s, rng, "again"); assert.deepEqual(p.hand, [d]);
  assert.equal(s.q.length, 0, "no third redraw");
});
test("Northern Pintail with an empty deck still tucks and may decline the redraw", () => {
  const { s, rng, p } = S(); const x = put(p, "grassland", "Northern Pintail");
  const [a, b] = ptsIds(1, 2); p.hand = [a]; s.deck = []; s.discard = [];
  fire(s, rng, 0, "grassland"); ans(s, rng, { type: "tuck", card: a });
  assert.equal(x.tuck, 1); assert.deepEqual(p.hand, []); assert.equal(s.q.length, 0);
  p.hand = [a]; stack(s, b); fire(s, rng, 0, "grassland"); ans(s, rng, { type: "tuck", card: a });
  ans(s, rng, { type: "skip" }); assert.deepEqual(p.hand, [b]);
});

test("Northern Saw-Whet Owl hunts by rolling the dice outside the feeder", () => {
  const { s, rng, p } = S(2, () => FACE.m); const x = put(p, "forest", "Northern Saw-Whet Owl");
  s.feeder = ["w", "w", "w"]; fire(s, rng, 0, "forest");
  assert.equal(p.food.m, 1); assert.equal(x.cache, 1);
  const none2 = S(2, () => FACE.w); const y = put(none2.p, "forest", "Northern Saw-Whet Owl"); none2.s.feeder = [];
  fire(none2.s, none2.rng, 0, "forest"); assert.equal(none2.p.food.m, 0); assert.equal(y.cache, 0);
  const full5 = S(2, () => FACE.m); const z = put(full5.p, "forest", "Northern Saw-Whet Owl"); full5.s.feeder = ["w", "s", "f", "b", "m"];
  fire(full5.s, full5.rng, 0, "forest"); assert.equal(z.cache, 0, "no dice outside the feeder");
});
test("a successful hunt lets a vulture take a die from the feeder", () => {
  const { s, rng, p } = S(2, () => FACE.m); put(p, "forest", "Northern Saw-Whet Owl"); put(s.players[1], "grassland", "Turkey Vulture");
  s.feeder = ["w", "w", "w"]; fire(s, rng, 0, "forest");
  assert.equal(s.feeder.length, 2); assert.equal(Object.values(s.players[1].food).reduce((a, n) => a + n, 0), 1);
});

test("Paradise Shelduck draws if a neighbour has an egg, otherwise lays on itself", () => {
  const { s, rng, p } = S(); const x = put(p, "grassland", "Paradise Shelduck"); const nb = putPlain(p, "grassland", { eggs: 1 });
  const hand = p.hand.length;
  fire(s, rng, 0, "grassland"); assert.equal(front(s).k, "cards");
  ans(s, rng, { type: "draw", from: "deck" }); assert.equal(p.hand.length, hand + 1); assert.equal(x.eggs, 0);
  nb.eggs = 0; fire(s, rng, 0, "grassland"); assert.equal(x.eggs, 1); assert.equal(s.q.length, 0);
  full(x); fire(s, rng, 0, "grassland"); assert.equal(x.eggs, BIRD[x.id].eggs, "egg limit full: nothing");
  nb.eggs = 1; s.deck = []; s.discard = []; s.tray = []; fire(s, rng, 0, "grassland"); assert.equal(s.q.length, 0, "nothing to draw");
});
test("Paradise Shelduck alone in its row lays on itself", () => {
  const { s, rng, p } = S(1); const x = put(p, "wetland", "Paradise Shelduck");
  putPlain(p, "forest", { eggs: 3 });
  fire(s, rng, 0, "wetland"); assert.equal(x.eggs, 1, "a bird in another row above is adjacent only in its own column");
});

test("Parrot Crossbill removes a die, then gains a seed from the supply", () => {
  const { s, rng, p } = S(); put(p, "forest", "Parrot Crossbill");
  s.feeder = ["w", "f", "f", "m", "b"];
  fire(s, rng, 0, "forest"); assert.deepEqual(front(s).opts.map((o) => o.v), ["w", "f", "m", "b"]);
  pick(s, rng, "f"); assert.deepEqual(s.feeder, ["w", "f", "m", "b"]); assert.equal(p.food.s, 1); assert.equal(p.food.f, 0);
});
test("Parrot Crossbill may reroll first when every die matches, and handles an empty feeder", () => {
  const { s, rng, p } = S(2, seq(0.05, 0.2, 0.4, 0.55, 0.75)); put(p, "forest", "Parrot Crossbill");
  s.feeder = ["w", "w", "w", "w", "w"];
  fire(s, rng, 0, "forest"); assert.deepEqual(front(s).opts.map((o) => o.v), ["reroll", "keep"]);
  pick(s, rng, "reroll"); assert.equal(front(s).k, "pick"); assert.equal(front(s).fx, "b2crossbillDie");
  pick(s, rng, "m"); assert.equal(s.feeder.length, 4); assert.equal(p.food.s, 1);
  s.feeder = ["w", "w", "w"]; fire(s, rng, 0, "forest"); pick(s, rng, "keep");
  assert.equal(s.feeder.length, 2); assert.equal(p.food.s, 2, "one face only: removed at once");
  s.feeder = []; fire(s, rng, 0, "forest");
  assert.equal(s.feeder.length, 5, "an empty feeder is rerolled first"); assert.equal(front(s).k, "pick");
  pick(s, rng, front(s).opts[0].v); assert.equal(s.feeder.length, 4); assert.equal(p.food.s, 3);
});

test("Peaceful Dove lays one egg per seed discarded, up to its room", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Peaceful Dove"); p.food.s = 3;
  fire(s, rng, 0, "forest"); eat(s, rng, "s"); eat(s, rng, "s"); ans(s, rng, { type: "skip" });
  assert.equal(x.eggs, 2); assert.equal(p.food.s, 1);
  p.food.s = 3; x.eggs = BIRD[x.id].eggs - 1; fire(s, rng, 0, "forest"); eat(s, rng, "s");
  assert.equal(s.q.length, 0, "the last room is filled"); assert.equal(x.eggs, BIRD[x.id].eggs); assert.equal(p.food.s, 2);
  fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0, "full: no prompt");
  x.eggs = 0; p.food.s = 0; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
});

test("Phainopepla activates a brown power on an adjacent bird, on that bird", () => {
  const { s, rng, p } = S(); put(p, "forest", "Phainopepla"); const w = put(p, "forest", "White-Backed Woodpecker");
  s.feeder = ["m", "w", "s", "s", "s"];
  fire(s, rng, 0, "forest"); assert.equal(front(s).k, "food"); ans(s, rng, { type: "die", i: 0, f: "m" });
  assert.equal(p.food.m, 1);
  assert.equal(w.cache, 0);
});
test("Phainopepla picks among adjacent brown birds only", () => {
  const { s, rng, p } = S(); put(p, "forest", "Phainopepla"); put(p, "forest", "Mistletoebird");
  put(p, "grassland", "Red-Legged Partridge"); put(p, "wetland", "Rifleman");
  fire(s, rng, 0, "forest", 0);
  assert.equal(front(s).k, "pick");
  assert.deepEqual(front(s).opts.map((o) => o.v), ["forest:1", "grassland:0"], "the wetland bird is two rows away");
  pick(s, rng, "forest:1"); assert.equal(s.q.length, 0); assert.equal(p.food.b, 1);
});
test("Phainopepla ignores white, pink and copying neighbours and does nothing alone", () => {
  const white = BIRDS.find((b) => b.color === "white" && b.hab.includes("grassland") && b.power !== "wSideways");
  const { s, rng, p } = S(); put(p, "forest", "Phainopepla"); put(p, "grassland", white.name); put(p, "forest", "Spotless Starling");
  fire(s, rng, 0, "forest", 0); assert.equal(s.q.length, 0, "white and copy powers cannot be activated");
  const alone = S(); put(alone.p, "forest", "Phainopepla"); fire(alone.s, alone.rng, 0, "forest"); assert.equal(alone.s.q.length, 0);
});

test("Pink-Eared Duck: keep 1 of 2 and give the other to a chosen player", () => {
  const { s, rng, p } = S(3); put(p, "wetland", "Pink-Eared Duck");
  const [a, b] = ptsIds(1, 2); stack(s, a, b); const hand = p.hand.length;
  fire(s, rng, 0, "wetland"); pick(s, rng, a);
  assert.deepEqual(front(s).opts.map((o) => o.v), [1, 2]); pick(s, rng, 2);
  assert.equal(p.hand.length, hand + 1); assert.ok(p.hand.includes(a)); assert.ok(s.players[2].hand.includes(b)); assert.equal(s.players[1].hand.includes(b), false);
});
test("Pink-Eared Duck with one opponent gives automatically, alone it discards the spare", () => {
  const { s, rng, p } = S(2); put(p, "wetland", "Pink-Eared Duck");
  const [a, b] = ptsIds(1, 2); stack(s, a, b);
  fire(s, rng, 0, "wetland"); pick(s, rng, b);
  assert.ok(s.players[1].hand.includes(a)); assert.equal(s.q.length, 0);
  const solo = S(1); put(solo.p, "wetland", "Pink-Eared Duck"); stack(solo.s, a, b); const d = solo.s.discard.length;
  fire(solo.s, solo.rng, 0, "wetland"); pick(solo.s, solo.rng, a);
  assert.equal(solo.s.discard.length, d + 1); assert.equal(solo.s.q.length, 0);
  solo.s.deck = [a]; solo.s.discard = []; const h = solo.p.hand.length;
  fire(solo.s, solo.rng, 0, "wetland"); assert.equal(solo.p.hand.length, h + 1, "one card left: kept");
});

test("Piping Plover caches an insect when it rolls one within 3 tries", () => {
  const { s, rng, p } = S(2, seq(FACE.s, FACE.f, FACE.w)); const x = put(p, "wetland", "Piping Plover"); s.feeder = ["w", "w", "w"];
  fire(s, rng, 0, "wetland"); assert.equal(x.cache, 1);
  const miss = S(2, seq(FACE.s, FACE.f, FACE.m, FACE.w)); const y = put(miss.p, "wetland", "Piping Plover"); miss.s.feeder = [];
  fire(miss.s, miss.rng, 0, "wetland"); assert.equal(y.cache, 0, "the fourth face is never rolled");
});
test("Piping Plover with all five dice in the feeder rerolls one of them", () => {
  const { s, rng, p } = S(2, seq(FACE.w)); const x = put(p, "wetland", "Piping Plover"); s.feeder = ["s", "f", "m", "b", "m"];
  fire(s, rng, 0, "wetland"); assert.equal(front(s).k, "pick"); pick(s, rng, "m");
  assert.equal(x.cache, 1); assert.equal(s.feeder.length, 5); assert.equal(s.feeder[2], "w", "the rolled die keeps its new face");
});

test("Prairie Falcon tucks a small tray bird or caches a rodent from the feeder", () => {
  const { s, rng, p } = S(); const x = put(p, "grassland", "Prairie Falcon");
  const small = BIRDS.find((b) => b.len && b.len < 65), big = BIRDS.find((b) => b.len && b.len >= 65);
  s.tray = [big.id, small.id]; s.feeder = ["m", "w", "w", "w", "w"];
  fire(s, rng, 0, "grassland");
  assert.deepEqual(front(s).opts.map((o) => o.v), [`tray:${small.id}`, "die"]);
  pick(s, rng, `tray:${small.id}`); assert.equal(x.tuck, 1); assert.deepEqual(s.tray, [big.id]);
  fire(s, rng, 0, "grassland"); pick(s, rng, "die"); assert.equal(x.cache, 1); assert.equal(s.feeder.length, 4);
  fire(s, rng, 0, "grassland"); assert.equal(s.q.length, 0, "big tray bird and no rodent in the feeder");
});

test("Princess Stephanie's Astrapia: you and the chosen player each lay an egg", () => {
  const { s, rng, p } = S(3); const x = put(p, "forest", "Princess Stephanie's Astrapia"); const q = putPlain(s.players[2], "forest");
  fire(s, rng, 0, "forest"); pick(s, rng, 2);
  assert.equal(front(s).p, 0); ans(s, rng, { type: "egg", hab: "forest", i: 0 });
  assert.equal(front(s).p, 2); ans(s, rng, { type: "egg", hab: "forest", i: 0 });
  assert.equal(x.eggs, 1); assert.equal(q.eggs, 1);
});
test("Astrapia with a full opponent and when alone", () => {
  const { s, rng, p } = S(2); const x = put(p, "forest", "Princess Stephanie's Astrapia"); full(putPlain(s.players[1], "forest"));
  fire(s, rng, 0, "forest"); ans(s, rng, { type: "egg", hab: "forest", i: 0 }); assert.equal(x.eggs, 1); assert.equal(s.q.length, 0, "their prompt is dropped: no room");
  const solo = S(1); put(solo.p, "forest", "Princess Stephanie's Astrapia"); fire(solo.s, solo.rng, 0, "forest"); assert.equal(solo.s.q.length, 0);
});

test("Purple Finch draws then tucks", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Purple Finch"); p.hand = [];
  fire(s, rng, 0, "forest"); assert.equal(p.hand.length, 1); ans(s, rng, { type: "tuck", card: p.hand[0] });
  assert.equal(x.tuck, 1); assert.equal(p.hand.length, 0);
  s.deck = []; s.discard = []; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0, "no deck, empty hand: nothing to tuck");
});

test("Purple Sunbird resets the feeder and every player takes a die, starting with you", () => {
  const { s, rng, p } = S(3); put(p, "forest", "Purple Sunbird"); s.feeder = ["w"];
  fire(s, rng, 0, "forest"); assert.equal(s.feeder.length, 5);
  assert.deepEqual(s.q.map((q) => [q.k, q.p]), [["food", 0], ["food", 1], ["food", 2]]);
  for (let k = 0; k < 3; k++) ans(s, rng, { type: "die", i: 0 });
  assert.equal(s.feeder.length, 2); assert.equal(s.q.length, 0);
  for (const q of s.players) assert.equal(Object.values(q.food).reduce((a, n) => a + n, 0), 1);
});

test("Pygmy Nuthatch and Red-Crowned Parakeet pay a tucked card for a reward", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Pygmy Nuthatch"); const y = put(p, "forest", "Red-Crowned Parakeet");
  const [a] = ptsIds(1); p.hand = [a];
  fire(s, rng, 0, "forest", 0); ans(s, rng, { type: "tuck", card: a });
  assert.equal(x.tuck, 1); assert.equal(front(s).only, "ws"); ans(s, rng, { type: "food", f: "s" }); assert.equal(p.food.s, 1);
  assert.throws(() => { p.hand = [a]; fire(s, rng, 0, "forest", 0); ans(s, rng, { type: "tuck", card: a }); ans(s, rng, { type: "food", f: "f" }); }, /Pick one of the foods/);
  s.q = []; p.hand = [a]; s.feeder = ["f", "w", "w", "w", "w"];
  fire(s, rng, 0, "forest", 1); ans(s, rng, { type: "tuck", card: a });
  assert.equal(y.tuck, 1); ans(s, rng, { type: "die", i: 0 }); assert.equal(p.food.f, 1);
  p.hand = []; fire(s, rng, 0, "forest", 1); assert.equal(s.q.length, 0, "no hand: no tuck, no die");
  fire(s, rng, 0, "forest", 0); assert.equal(s.q.length, 0);
});

test("Red-Footed Falcon gains a rodent only if another player holds one", () => {
  const { s, rng, p } = S(3); put(p, "grassland", "Red-Footed Falcon");
  fire(s, rng, 0, "grassland"); assert.equal(p.food.m, 0);
  p.food.m = 1; fire(s, rng, 0, "grassland"); assert.equal(p.food.m, 1, "own rodent does not count");
  s.players[2].food.m = 1; fire(s, rng, 0, "grassland"); assert.equal(p.food.m, 2);
  const solo = S(1); put(solo.p, "grassland", "Red-Footed Falcon"); fire(solo.s, solo.rng, 0, "grassland"); assert.equal(solo.p.food.m, 0);
});

test("Red-Legged Partridge lays on every bird in its column that has room", () => {
  const { s, rng, p } = S(); const x = put(p, "grassland", "Red-Legged Partridge");
  const f = putPlain(p, "forest"), w = putPlain(p, "wetland"); const side = putPlain(p, "grassland");
  full(f);
  fire(s, rng, 0, "grassland");
  assert.equal(x.eggs, 1); assert.equal(f.eggs, BIRD[f.id].eggs, "full bird is skipped, power still works"); assert.equal(w.eggs, 1); assert.equal(side.eggs, 0);
});
test("Red-Legged Partridge counts a sideways bird that covers its column", () => {
  const { s, rng, p } = S(); putPlain(p, "grassland"); const x = put(p, "grassland", "Red-Legged Partridge");
  const wide = putPlain(p, "forest", { wide: true }), after = putPlain(p, "forest");
  fire(s, rng, 0, "grassland", 1);
  assert.equal(x.eggs, 1); assert.equal(wide.eggs, 1, "the sideways bird spans columns 0 and 1"); assert.equal(after.eggs, 0);
});

test("Red-Winged Parrot gives nectar away, then lays 2 eggs or takes 2 dice", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Red-Winged Parrot"); p.food.n = 1; const spent = p.spent.forest;
  fire(s, rng, 0, "forest"); pick(s, rng, 1);
  assert.equal(p.food.n, 0); assert.equal(s.players[1].food.n, 1); assert.equal(p.spent.forest, spent, "giving is not spending");
  pick(s, rng, "lay"); assert.equal(x.eggs, 2);
  p.food.n = 1; s.feeder = ["w", "s", "f", "b", "m"]; fire(s, rng, 0, "forest"); pick(s, rng, 1);
  assert.equal(front(s).opts.length, 1, "the bird is full: only dice");
  pick(s, rng, "dice"); assert.equal(front(s).n, 2);
  ans(s, rng, { type: "die", i: 0 }); ans(s, rng, { type: "die", i: 0 }); assert.equal(s.feeder.length, 3);
});
test("Red-Winged Parrot needs nectar and another player", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Red-Winged Parrot");
  fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
  p.food.n = 1; fire(s, rng, 0, "forest"); ans(s, rng, { type: "skip" }); assert.equal(p.food.n, 1); assert.equal(x.eggs, 0);
  const solo = S(1); put(solo.p, "forest", "Red-Winged Parrot"); solo.p.food.n = 1; fire(solo.s, solo.rng, 0, "forest"); assert.equal(solo.s.q.length, 0); assert.equal(solo.p.food.n, 1);
});

test("Rifleman gains an insect when the feeder shows no rodent, even an empty feeder", () => {
  const { s, rng, p } = S(); put(p, "forest", "Rifleman");
  s.feeder = ["m", "w", "w", "w", "w"]; fire(s, rng, 0, "forest"); assert.equal(p.food.w, 0);
  s.feeder = ["w", "s", "f", "b", "w/s"]; fire(s, rng, 0, "forest"); assert.equal(p.food.w, 1);
  s.feeder = []; fire(s, rng, 0, "forest"); assert.equal(p.food.w, 2); assert.equal(s.feeder.length, 0, "the feeder is only looked at");
});

test("Ruddy Turnstone and Night-Heron look at the top card of the deck", () => {
  const { s, rng, p } = S(); const rt = put(p, "wetland", "Ruddy Turnstone"); const h = put(p, "wetland", "Rufous Night-Heron");
  const withW = BIRDS.find((b) => b.cost.includes("w")), without = BIRDS.find((b) => !b.cost.includes("w") && b.cost.length);
  stack(s, withW.id); fire(s, rng, 0, "wetland", 0); assert.equal(p.food.w, 1); assert.equal(s.discard.at(-1), withW.id); assert.equal(rt.cache, 0, "gains the insect, caches nothing");
  stack(s, without.id); fire(s, rng, 0, "wetland", 0); assert.equal(p.food.w, 1);
  const wet = BIRDS.find((b) => b.hab.includes("wetland")), dry = BIRDS.find((b) => !b.hab.includes("wetland"));
  stack(s, wet.id); fire(s, rng, 0, "wetland", 1); assert.equal(h.tuck, 1);
  stack(s, dry.id); fire(s, rng, 0, "wetland", 1); assert.equal(h.tuck, 1); assert.equal(s.discard.at(-1), dry.id);
  s.deck = []; s.discard = []; fire(s, rng, 0, "wetland", 0); fire(s, rng, 0, "wetland", 1); assert.equal(h.tuck, 1);
});

test("Rufous Owl tucks a tray bird under 75 cm", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Rufous Owl");
  const a = BIRDS.find((b) => b.len && b.len < 75), c = BIRDS.find((b) => b.len && b.len < 75 && b !== a), big = BIRDS.find((b) => b.len >= 75), fl = BIRDS.find((b) => b.len == null);
  s.tray = [big.id, a.id, c.id]; fire(s, rng, 0, "forest");
  assert.deepEqual(front(s).opts.map((o) => o.v), [a.id, c.id]); pick(s, rng, c.id);
  assert.equal(x.tuck, 1); assert.deepEqual(s.tray, [big.id, a.id]);
  s.tray = [big.id, fl.id]; fire(s, rng, 0, "forest"); assert.equal(x.tuck, 2, "a flightless bird is under any limit, taken at once");
  s.tray = [big.id]; fire(s, rng, 0, "forest"); assert.equal(x.tuck, 2); s.tray = []; fire(s, rng, 0, "forest"); assert.equal(x.tuck, 2);
});

test("Rufous-Banded Honeyeater swaps an insect for nectar", () => {
  const { s, rng, p } = S(); put(p, "forest", "Rufous-Banded Honeyeater");
  fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
  p.food.w = 1; fire(s, rng, 0, "forest"); eat(s, rng, "w"); assert.equal(p.food.w, 0); assert.equal(p.food.n, 1);
});

test("Sandwich Tern gives a fish to tuck a card and lay an egg", () => {
  const { s, rng, p } = S(3); const x = put(p, "wetland", "Sandwich Tern"); p.food.f = 1; const n = cards(s);
  fire(s, rng, 0, "wetland"); assert.deepEqual(front(s).opts.map((o) => o.v), [1, 2]); pick(s, rng, 2);
  assert.equal(p.food.f, 0); assert.equal(s.players[2].food.f, 1); assert.equal(x.tuck, 1); assert.equal(x.eggs, 1); assert.equal(cards(s), n - 1);
  p.food.f = 1; full(x); s.deck = []; s.discard = []; fire(s, rng, 0, "wetland"); pick(s, rng, 1);
  assert.equal(x.tuck, 1, "empty deck: nothing to tuck"); assert.equal(p.food.f, 0, "the fish is still given");
  p.food.f = 0; fire(s, rng, 0, "wetland"); assert.equal(s.q.length, 0);
  const solo = S(1); put(solo.p, "wetland", "Sandwich Tern"); solo.p.food.f = 1; fire(solo.s, solo.rng, 0, "wetland"); assert.equal(solo.s.q.length, 0);
});

test("Savi's Warbler: you draw 2 from tray or deck, the others draw 1 from the deck", () => {
  const { s, rng, p } = S(3); put(p, "wetland", "Savi's Warbler"); const h = s.players.map((q) => q.hand.length);
  fire(s, rng, 0, "wetland");
  assert.equal(s.players[1].hand.length, h[1] + 1); assert.equal(s.players[2].hand.length, h[2] + 1); assert.equal(front(s).n, 2);
  const t = s.tray[0]; ans(s, rng, { type: "draw", from: 0 }); ans(s, rng, { type: "draw", from: "deck" });
  assert.equal(p.hand.length, h[0] + 2); assert.ok(p.hand.includes(t)); assert.equal(s.q.length, 0);
});

test("Scarlet Tanager: optional reset, takes an insect and a fruit, then the others gain one", () => {
  const { s, rng, p } = S(3); put(p, "forest", "Scarlet Tanager"); s.feeder = ["s", "b/n", "w", "s", "m"];
  fire(s, rng, 0, "forest"); pick(s, rng, "keep");
  assert.equal(front(s).only, "w"); ans(s, rng, { type: "die", i: 2 });
  assert.equal(front(s).only, "b"); ans(s, rng, { type: "die", i: 1, f: "b" });
  assert.equal(p.food.w, 1); assert.equal(p.food.b, 1);
  assert.deepEqual(s.q.map((q) => [q.k, q.p]), [["chooseFood", 1], ["chooseFood", 2]]);
  ans(s, rng, { type: "food", f: "w" }); ans(s, rng, { type: "food", f: "b" });
  assert.equal(s.players[1].food.w, 1); assert.equal(s.players[2].food.b, 1); assert.equal(s.q.length, 0);
});
test("Scarlet Tanager: only one of the two kinds, none, and a reset", () => {
  const { s, rng, p } = S(2, seq(FACE.w, FACE.s, FACE.s, FACE.s, FACE.s)); put(p, "forest", "Scarlet Tanager");
  s.feeder = ["s", "s", "m", "w/s", "f"]; fire(s, rng, 0, "forest"); pick(s, rng, "keep");
  assert.equal(front(s).only, "w"); ans(s, rng, { type: "die", i: 3 }); assert.equal(p.food.w, 1);
  assert.deepEqual(s.q.map((q) => q.p), [1], "no fruit die, but the other player still may gain");
  ans(s, rng, { type: "food", f: "b" }); assert.equal(s.players[1].food.b, 1);
  s.feeder = ["s", "f", "m", "s", "s"]; fire(s, rng, 0, "forest"); pick(s, rng, "keep");
  assert.equal(s.q.length, 0, "nothing gained, so nobody else gains");
  fire(s, rng, 0, "forest"); pick(s, rng, "reset"); assert.equal(front(s).only, "w");
});

test("Short-Toed Treecreeper trades an egg for another forest bird", () => {
  const { s, rng, p } = S(); put(p, "forest", "Short-Toed Treecreeper"); const e = putPlain(p, "grassland", { eggs: 2 });
  const b = BIRDS.find((x) => playable(x) && x.hab.includes("forest") && x.cost.length === 1 && !x.alt && !x.cost.includes("*"));
  p.hand = [b.id]; p.food[b.cost[0]] = 1; const used = p.used;
  fire(s, rng, 0, "forest"); pick(s, rng, "grassland:0");
  assert.equal(e.eggs, 1); assert.equal(front(s).k, "playExtra"); assert.equal(front(s).target, "forest");
  ans(s, rng, { type: "play", bird: b.id });
  assert.equal(p.board.forest.length, 2); assert.equal(e.eggs, 0, "the second column costs an egg"); assert.equal(p.used, used, "no action cube");
});
test("Short-Toed Treecreeper does nothing without an egg, a forest bird in hand or room", () => {
  const { s, rng, p } = S(); put(p, "forest", "Short-Toed Treecreeper"); const e = putPlain(p, "grassland", { eggs: 1 });
  const b = BIRDS.find((x) => playable(x) && x.hab.includes("forest")), wet = BIRDS.find((x) => playable(x) && x.hab.length === 1 && x.hab[0] === "wetland");
  p.hand = [wet.id]; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0); assert.equal(e.eggs, 1);
  p.hand = [b.id]; e.eggs = 0; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
  e.eggs = 1; for (let k = 0; k < 4; k++) putPlain(p, "forest"); fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0); assert.equal(e.eggs, 1);
});

test("South Island Robin caches an insect when the player to your right has one", () => {
  const { s, rng, p } = S(3); const x = put(p, "forest", "South Island Robin");
  s.players[1].food.w = 2; fire(s, rng, 0, "forest"); assert.equal(x.cache, 0, "the left neighbour does not count");
  s.players[2].food.w = 1; fire(s, rng, 0, "forest"); assert.equal(x.cache, 1); assert.equal(s.players[2].food.w, 1, "from the general supply");
  const solo = S(1); const y = put(solo.p, "forest", "South Island Robin"); solo.p.food.w = 1; fire(solo.s, solo.rng, 0, "forest"); assert.equal(y.cache, 0);
});

test("Spotless Starling may copy a brown power it discards", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Spotless Starling");
  const brown = named("Pygmy Nuthatch"), white = BIRDS.find((b) => b.color === "white");
  stack(s, brown.id); p.hand = [ptsIds(1)[0]]; fire(s, rng, 0, "forest");
  assert.equal(s.discard.at(-1), brown.id); pick(s, rng, "copy");
  assert.equal(front(s).k, "tuck"); assert.equal(front(s).hab, "forest");
  ans(s, rng, { type: "tuck", card: p.hand[0] }); assert.equal(x.tuck, 1);
  ans(s, rng, { type: "food", f: "w" }); assert.equal(p.food.w, 1);
  stack(s, white.id); fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0, "a white power cannot be copied");
  const pink = BIRDS.find((b) => b.color === "pink"); stack(s, pink.id); fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
  s.deck = []; s.discard = []; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
  stack(s, brown.id); fire(s, rng, 0, "forest"); ans(s, rng, { type: "skip" }); assert.equal(s.q.length, 0);
});

test("Squacco Heron takes a tray card that can live in the wetland", () => {
  const { s, rng, p } = S(); put(p, "wetland", "Squacco Heron");
  const wet = BIRDS.find((b) => b.hab.includes("wetland")), [dry, dry2] = BIRDS.filter((b) => !b.hab.includes("wetland"));
  s.tray = [dry.id, wet.id, dry2.id];
  fire(s, rng, 0, "wetland"); assert.deepEqual(front(s).only, [wet.id]);
  ans(s, rng, { type: "draw", from: 1 }); assert.ok(p.hand.includes(wet.id)); assert.equal(s.tray.length, 2);
  fire(s, rng, 0, "wetland"); assert.equal(s.q.length, 0, "none qualify: nothing");
  s.tray = []; fire(s, rng, 0, "wetland"); assert.equal(s.q.length, 0);
});

test("Stitchbird: a left-pointing beak lays 2 eggs, otherwise 1", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Stitchbird");
  const left = BIRDS.find((b) => b.beakLeft), right = BIRDS.find((b) => !b.beakLeft); p.food.s = 2;
  stack(s, left.id); fire(s, rng, 0, "forest"); eat(s, rng, "s");
  assert.equal(x.eggs, 2); assert.equal(p.food.s, 1); assert.equal(s.discard.at(-1), left.id);
  stack(s, right.id); fire(s, rng, 0, "forest"); eat(s, rng, "s"); assert.equal(x.eggs, 3);
  x.eggs = BIRD[x.id].eggs - 1; p.food.s = 1; stack(s, left.id); fire(s, rng, 0, "forest"); eat(s, rng, "s"); assert.equal(x.eggs, BIRD[x.id].eggs, "capped by the limit");
  p.food = none(); fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0);
  p.food.n = 1; const spent = p.spent.forest; x.eggs = 0; stack(s, right.id); fire(s, rng, 0, "forest"); eat(s, rng, "n");
  assert.equal(p.spent.forest, spent + 1, "a discarded nectar is spent"); assert.equal(x.eggs, 1);
  p.food.w = 1; s.deck = []; s.discard = []; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0, "no card to draw: no discard");
});

test("Surfbird: all draw, then you may swap a hand card for a tray card", () => {
  const { s, rng, p } = S(3); put(p, "wetland", "Surfbird"); const h = s.players.map((q) => q.hand.length);
  s.tray = ptsIds(1, 2, 3); const mine = ptsIds(4)[0]; p.hand = [mine];
  fire(s, rng, 0, "wetland");
  assert.deepEqual(s.players.map((q) => q.hand.length), [2, h[1] + 1, h[2] + 1]);
  pick(s, rng, mine); pick(s, rng, s.tray[1]);
  assert.ok(!p.hand.includes(mine)); assert.deepEqual(s.tray.length, 3); assert.equal(s.tray[1], mine);
  fire(s, rng, 0, "wetland"); ans(s, rng, { type: "skip" }); assert.equal(s.q.length, 0);
  s.tray = []; fire(s, rng, 0, "wetland"); assert.equal(s.q.length, 0, "empty tray: no trade");
});

test("Taiwan Blue-Magpie pays a food, egg or card for 2 dice and caches one", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Taiwan Blue-Magpie"); const e = putPlain(p, "grassland", { eggs: 1 });
  p.food.s = 1; const c = ptsIds(1)[0]; p.hand = [c]; s.feeder = ["w", "f", "m", "b", "s"];
  fire(s, rng, 0, "forest");
  assert.deepEqual(front(s).opts.map((o) => o.v), ["food", "e:grassland:0", `c:${c}`]);
  pick(s, rng, "e:grassland:0"); assert.equal(e.eggs, 0);
  ans(s, rng, { type: "die", i: 1 }); assert.equal(p.food.f, 1); assert.equal(front(s).cache, true);
  ans(s, rng, { type: "die", i: 1 }); assert.equal(x.cache, 1); assert.equal(p.food.m, 0); assert.equal(s.feeder.length, 3);
  fire(s, rng, 0, "forest"); pick(s, rng, `c:${c}`); assert.deepEqual(p.hand, []); assert.ok(s.discard.includes(c));
  s.q = []; p.food = none(); p.hand = []; e.eggs = 0; fire(s, rng, 0, "forest"); assert.equal(s.q.length, 0, "nothing to pay");
});
test("Taiwan Blue-Magpie rerolls the feeder when it runs out, and a nectar payment is spent", () => {
  const { s, rng, p } = S(); const x = put(p, "forest", "Taiwan Blue-Magpie"); p.food.n = 1; s.feeder = ["m"]; const spent = p.spent.forest;
  fire(s, rng, 0, "forest"); pick(s, rng, "food"); eat(s, rng, "n"); assert.equal(p.spent.forest, spent + 1);
  ans(s, rng, { type: "die", i: 0 }); assert.equal(s.feeder.length, 5, "the last die was taken, so the feeder is rerolled");
  ans(s, rng, { type: "die", i: 0 }); assert.equal(x.cache, 1);
});

test("Tomtit and Whiskered Treeswift cache an insect for an egg or a card", () => {
  const { s, rng, p } = S(); const t = put(p, "forest", "Tomtit"), w = put(p, "forest", "Whiskered Treeswift"); p.food.w = 2;
  fire(s, rng, 0, "forest", 0); pick(s, rng, "yes"); assert.equal(t.eggs, 1); assert.equal(t.cache, 1); assert.equal(p.food.w, 1);
  const hand = p.hand.length; fire(s, rng, 0, "forest", 1); pick(s, rng, "yes"); assert.equal(w.cache, 1); assert.equal(p.hand.length, hand + 1); assert.equal(p.food.w, 0);
  fire(s, rng, 0, "forest", 0); assert.equal(s.q.length, 0, "no insect: nothing");
  p.food.w = 1; full(t); fire(s, rng, 0, "forest", 0); assert.equal(s.q.length, 0, "full bird: no cache for nothing");
  s.deck = []; s.discard = []; fire(s, rng, 0, "forest", 1); assert.equal(s.q.length, 0, "empty deck: Treeswift does not offer");
});

test("Tree Pipit: you gain an insect and each other player may pay an egg for one", () => {
  const { s, rng, p } = S(3); put(p, "forest", "Tree Pipit"); const a = putPlain(s.players[1], "forest", { eggs: 2 });
  fire(s, rng, 0, "forest"); assert.equal(p.food.w, 1);
  assert.deepEqual(s.q.map((q) => q.p), [1], "the player without eggs is not asked");
  pick(s, rng, "forest:0"); assert.equal(a.eggs, 1); assert.equal(s.players[1].food.w, 1);
  fire(s, rng, 0, "forest"); ans(s, rng, { type: "skip" }); assert.equal(s.players[1].food.w, 1);
  const solo = S(1); put(solo.p, "forest", "Tree Pipit"); fire(solo.s, solo.rng, 0, "forest"); assert.equal(solo.p.food.w, 1); assert.equal(solo.s.q.length, 0);
});

test("Western Screech-Owl rolls the feeder dice, caches what shows and resets", () => {
  const { s, rng, p } = S(2, seq(FACE.w, FACE.m, FACE.s, FACE.s, FACE.s, 0.3, 0.3, 0.3, 0.3, 0.3)); const x = put(p, "forest", "Western Screech-Owl");
  s.feeder = ["f", "f", "f", "f", "f"]; fire(s, rng, 0, "forest");
  assert.equal(x.cache, 2); assert.equal(s.feeder.length, 5); assert.deepEqual(p.food, none());
  const miss = S(2, seq(FACE.s, FACE.f, FACE.f, FACE.f, FACE.f)); const y = put(miss.p, "forest", "Western Screech-Owl");
  miss.s.feeder = ["m", "w", "m", "w", "m"]; fire(miss.s, miss.rng, 0, "forest");
  assert.equal(y.cache, 0); assert.equal(miss.s.feeder.length, 5, "reset even without a catch");
  const half = S(2, seq(FACE.m, FACE.m, FACE.s)); const z = put(half.p, "forest", "Western Screech-Owl"); half.s.feeder = ["w", "w", "w"];
  fire(half.s, half.rng, 0, "forest"); assert.equal(z.cache, 1, "two rodents still cache only 1");
  const empty = S(); const e = put(empty.p, "forest", "Western Screech-Owl"); empty.s.feeder = [];
  fire(empty.s, empty.rng, 0, "forest"); assert.equal(e.cache, 0); assert.equal(empty.s.feeder.length, 5);
});

test("White-Backed Woodpecker takes any die", () => {
  const { s, rng, p } = S(); put(p, "forest", "White-Backed Woodpecker"); s.feeder = ["s/n", "w", "w", "w", "w"];
  fire(s, rng, 0, "forest"); assert.equal(front(s).only, undefined); ans(s, rng, { type: "die", i: 0, f: "n" }); assert.equal(p.food.n, 1);
  s.feeder = []; fire(s, rng, 0, "forest"); assert.equal(s.feeder.length, 5);
});

test("White-Bellied Sea-Eagle resets the feeder and caches a fish or rodent die", () => {
  const { s, rng, p } = S(2, seq(FACE.f, FACE.w, FACE.w, FACE.w, FACE.w)); const x = put(p, "wetland", "White-Bellied Sea-Eagle"); put(s.players[1], "forest", "Turkey Vulture");
  fire(s, rng, 0, "wetland"); assert.equal(front(s).k, "food"); assert.equal(front(s).only, "fm"); assert.equal(front(s).cache, true);
  ans(s, rng, { type: "die", i: 0 });
  assert.equal(x.cache, 1); assert.deepEqual(p.food, none());
  assert.equal(s.feeder.length, 3, "the cached die and the vulture's die are gone"); assert.equal(s.q.length, 0);
  const miss = S(2, seq(FACE.w, FACE.w, FACE.w, FACE.w, FACE.w)); put(miss.p, "wetland", "White-Bellied Sea-Eagle");
  fire(miss.s, miss.rng, 0, "wetland"); assert.equal(miss.s.q.length, 0); assert.equal(miss.s.feeder.length, 5);
});

test("White-Faced Heron takes every fish after a reset and may cache them", () => {
  const { s, rng, p } = S(2, seq(FACE.f, FACE.f, FACE.w, FACE.w, FACE.w)); const x = put(p, "wetland", "White-Faced Heron");
  fire(s, rng, 0, "wetland"); assert.equal(p.food.f, 2); assert.equal(s.feeder.length, 3);
  assert.deepEqual(front(s).opts.map((o) => o.v), [1, 2]); pick(s, rng, 1);
  assert.equal(x.cache, 1); assert.equal(p.food.f, 1);
  const none2 = S(2, seq(FACE.w, FACE.w, FACE.w, FACE.w, FACE.w)); put(none2.p, "wetland", "White-Faced Heron"); fire(none2.s, none2.rng, 0, "wetland");
  assert.equal(none2.s.q.length, 0); assert.equal(none2.s.feeder.length, 5);
  const skip = S(2, seq(FACE.f, FACE.w, FACE.w, FACE.w, FACE.w)); const y = put(skip.p, "wetland", "White-Faced Heron"); fire(skip.s, skip.rng, 0, "wetland");
  ans(skip.s, skip.rng, { type: "skip" }); assert.equal(skip.p.food.f, 1); assert.equal(y.cache, 0);
});

test("White-Throated Swift tucks a card to lay an egg on any bird", () => {
  const { s, rng, p } = S(); const x = put(p, "grassland", "White-Throated Swift"); const o = putPlain(p, "forest"); const [a] = ptsIds(1); p.hand = [a];
  fire(s, rng, 0, "grassland"); ans(s, rng, { type: "tuck", card: a }); assert.equal(x.tuck, 1);
  ans(s, rng, { type: "egg", hab: "forest", i: 0 }); assert.equal(o.eggs, 1);
  p.hand = []; fire(s, rng, 0, "grassland"); assert.equal(s.q.length, 0);
  p.hand = [a]; full(x); full(o); fire(s, rng, 0, "grassland"); ans(s, rng, { type: "tuck", card: a }); assert.equal(s.q.length, 0, "every bird is full: the tuck still counts");
  assert.equal(x.tuck, 2);
});

test("Whooper Swan tucks behind chosen birds in its column, then draws once", () => {
  const { s, rng, p } = S(); const x = put(p, "wetland", "Whooper Swan"); const g = putPlain(p, "grassland"), f = putPlain(p, "forest"); putPlain(p, "forest");
  const [a, b, c] = ptsIds(1, 2, 3); p.hand = [a, b, c];
  fire(s, rng, 0, "wetland");
  assert.deepEqual(s.q.map((q) => [q.hab, q.i]), [["forest", 0], ["grassland", 0], ["wetland", 0]]);
  ans(s, rng, { type: "tuck", card: a }); assert.equal(f.tuck, 1);
  assert.deepEqual(s.q.map((q) => q.k), ["tuck", "tuck", "cards"], "the draw waits behind the last tuck");
  ans(s, rng, { type: "skip" }); ans(s, rng, { type: "tuck", card: c });
  assert.equal(x.tuck, 1); assert.equal(g.tuck, 0); assert.equal(front(s).k, "cards");
  ans(s, rng, { type: "draw", from: "deck" }); assert.equal(p.hand.length, 2); assert.equal(s.q.length, 0);
});
test("Whooper Swan with no tucks draws nothing, and an empty hand does nothing", () => {
  const { s, rng, p } = S(); put(p, "wetland", "Whooper Swan"); putPlain(p, "grassland"); const [a] = ptsIds(1); p.hand = [a];
  fire(s, rng, 0, "wetland"); ans(s, rng, { type: "skip" }); ans(s, rng, { type: "skip" }); assert.equal(s.q.length, 0); assert.deepEqual(p.hand, [a]);
  p.hand = []; fire(s, rng, 0, "wetland"); assert.equal(s.q.length, 0);
});
test("Whooper Swan counts a sideways bird that covers its column and stops when the hand empties", () => {
  const { s, rng, p } = S(); putPlain(p, "wetland"); put(p, "wetland", "Whooper Swan"); const wide = putPlain(p, "forest", { wide: true });
  const [a] = ptsIds(1); p.hand = [a];
  fire(s, rng, 0, "wetland", 1); assert.deepEqual(s.q.map((q) => q.hab), ["forest", "wetland"]);
  ans(s, rng, { type: "tuck", card: a }); assert.equal(s.q.length, 1, "the wetland tuck is dropped with no hand, the draw stays"); assert.equal(front(s).k, "cards");
  assert.equal(wide.tuck, 1);
});

test("cached food a bird lets you spend pays the discard costs of b2 powers", () => {
  const tit = (p, n = 2) => put(p, "forest", "Coal Tit", { cache: n });
  const kiwi = (p) => put(p, "grassland", "Great Spotted Kiwi", { eggs: 1, cache: 2 });
  {
    const { s, rng, p } = S(); const x = put(p, "forest", "Peaceful Dove"), t = tit(p);
    fire(s, rng, 0, "forest"); assert.equal(front(s).k, "foods");
    eat(s, rng, "s", ["forest", 1]); eat(s, rng, "s", ["forest", 1]);
    assert.equal(x.eggs, 2); assert.equal(t.cache, 0); assert.equal(s.q.length, 0, "no food left: the prompt ends");
  }
  {
    const { s, rng, p } = S(); const x = put(p, "forest", "Lesser Spotted Woodpecker"), k = kiwi(p);
    fire(s, rng, 0, "forest"); eat(s, rng, "w", ["grassland", 0]);
    assert.equal(x.eggs, 2); assert.equal(k.cache, 1);
  }
  {
    const { s, rng, p } = S(); put(p, "forest", "Rufous-Banded Honeyeater"); const k = kiwi(p);
    fire(s, rng, 0, "forest"); eat(s, rng, "w", ["grassland", 0]);
    assert.equal(p.food.n, 1); assert.equal(k.cache, 1);
  }
  {
    const { s, rng, p } = S(); put(p, "forest", "Mistletoebird"); const g = put(p, "wetland", "Ivory Gull", { cache: 1, held: "b" });
    fire(s, rng, 0, "forest"); assert.equal(front(s).opts.length, 2, "a cached fruit offers the swap"); pick(s, rng, "conv");
    eat(s, rng, "b", ["wetland", 0]);
    assert.equal(p.food.n, 1); assert.equal(p.food.b, 0); assert.equal(g.cache, 0); assert.equal(g.held, "");
  }
  {
    const { s, rng, p } = S(); const x = put(p, "forest", "Stitchbird"), t = tit(p);
    stack(s, BIRDS.find((b) => b.beakLeft).id); fire(s, rng, 0, "forest"); eat(s, rng, "s", ["forest", 1]);
    assert.equal(x.eggs, 2); assert.equal(t.cache, 1);
  }
  {
    const { s, rng, p } = S(); put(p, "forest", "Taiwan Blue-Magpie"); const t = tit(p); s.feeder = ["w", "f", "m", "b", "s"];
    fire(s, rng, 0, "forest"); pick(s, rng, "food"); eat(s, rng, "s", ["forest", 1]);
    assert.equal(t.cache, 1); assert.equal(front(s).k, "food"); assert.equal(s.q[1].cache, true);
  }
});

test("Thekla's Lark discards seed from the supply only, so cached seed does not pay", () => {
  const { s, rng, p } = S(); const x = put(p, "grassland", "Thekla's Lark"), t = put(p, "forest", "Coal Tit", { cache: 2 });
  fire(s, rng, 0, "grassland"); assert.equal(s.q.length, 0); assert.equal(x.eggs, 0); assert.equal(t.cache, 2);
  p.food.s = 1; fire(s, rng, 0, "grassland"); assert.equal(front(s).supply, true); assert.throws(() => eat(s, rng, "s", ["forest", 0]));
});
