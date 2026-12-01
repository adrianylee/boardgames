import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, settle, result } from "../src/engine.js";
import { BIRDS, BIRD, MATS, inDeck, covers, autoPay, playCost, cachedFood, rankPoints, powerText, BONUS, GOALS } from "../public/rules.js";

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function table(n = 2, opts = {}, seed = 7) {
  const rng = seeded(seed);
  const s = createRoom("ABCD", "Ana", "a");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "a", { type: "opts", europe: false, oceania: false, promos: false, ...opts }, rng);
  act(s, "a", { type: "start" }, rng);
  for (const p of s.players) act(s, p.id, { type: "setup", birds: p.setup.birds.slice(0, 2), food: ["w", "s", "f"], bonus: p.setup.bonus[0] }, rng);
  return { s, rng };
}
const named = (n) => BIRDS.find((b) => b.name === n);
const put = (p, h, n, extra = {}) => { p.board[h].push({ id: named(n).id, eggs: 0, cache: 0, tuck: 0, ...extra }); return p.board[h].at(-1); };
const none = () => ({ w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 });
const lots = () => ({ w: 5, s: 5, f: 5, b: 5, m: 5, n: 0 });
const eggsOf = (p) => ["forest", "grassland", "wetland"].flatMap((h) => p.board[h]).reduce((a, x) => a + x.eggs, 0);
const spanOf = (row) => row.reduce((a, x) => a + (x.wide ? 2 : 1), 0);

test("deck data is complete and every power has card text", () => {
  assert.equal(BIRDS.length, 506);
  for (const b of BIRDS) {
    assert.ok(b.name && b.hab.length && b.nest && (b.len === null || b.len > 0) && b.range.length && b.cols.length === 3, b.name);
    assert.equal(!!b.power, !!b.color, b.name);
    if (b.power) assert.notEqual(powerText(b.power), b.power, `${b.name} ${b.power}`);
  }
  assert.equal(new Set(BIRDS.map((b) => b.name)).size, BIRDS.length);
  assert.ok(BONUS.length >= 30 && GOALS.length >= 20);
});

test("cards carry the printed stats, power and range", () => {
  const kite = named("Red Kite"), emu = named("Emu"), owl = named("Great Horned Owl");
  assert.deepEqual([kite.set, kite.pts, kite.nest, kite.eggs, kite.len, kite.color, kite.power], ["e", 4, "platform", 2, 157, "white", "wOnTop"]);
  assert.deepEqual([emu.len, emu.power, emu.range], [null, "emu:s", ["O"]]);
  assert.deepEqual([owl.cost, owl.pts, owl.power, owl.hunter], [["m", "m", "m"], 8, "huntCard:100", true]);
  assert.deepEqual(named("American Robin").range, ["N", "C"]);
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
  p.food = lots();
  const id = BIRDS.find((b) => b.set === "b" && b.hab.includes("forest") && !b.power && b.cost.length <= 3).id;
  p.hand.push(id);
  act(s, p.id, { type: "play", bird: id, hab: "forest" }, rng);
  assert.equal(p.board.forest.length, 1); assert.equal(p.used, 1); assert.equal(p.cubes.play, 1);
  assert.notEqual(s.turn, pi);
  const q = s.players[s.turn]; q.food = lots();
  q.board.forest.push({ id, eggs: 0, cache: 0, tuck: 0 });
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
  assert.equal(view(s, p.id).prompt.k, "trade", "base mat: second meadow space offers an upgrade");
  act(s, p.id, { type: "skip" }, rng);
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
  put(p, "forest", "Northern Cardinal"); const dove = put(p, "forest", "Mourning Dove");
  const b = p.food.b;
  act(s, p.id, { type: "action", hab: "forest" }, rng);
  while (["trade", "food"].includes(view(s, p.id).prompt?.k)) act(s, p.id, view(s, p.id).prompt.k === "trade" ? { type: "skip" } : { type: "die", i: 0 }, rng);
  assert.ok(p.food.b >= b + 1, "cardinal gained a berry");
  assert.equal(dove.eggs, 1, "dove laid on itself");
});

test("the Oceania mat gives each row its own spaces, resets and upgrades", () => {
  const o = MATS.oceania;
  assert.deepEqual(o.forest.spaces.map((x) => x.n), [1, 2, 2, 2, 3, 4]);
  assert.deepEqual(o.grassland.spaces.map((x) => x.trades), [1, 0, 1, 2, 1, 0]);
  assert.deepEqual(o.wetland.spaces.map((x) => x.reset), [false, true, false, true, false, false]);
  assert.deepEqual(MATS.base.grassland.spaces.map((x) => x.n), [2, 2, 3, 3, 4, 4]);
  const { s, rng } = table(2, { oceania: true });
  const p = s.players[s.turn];
  p.board.forest.push({ id: BIRDS.find((b) => b.hab.includes("forest") && !b.power).id, eggs: 0, cache: 0, tuck: 0 });
  act(s, p.id, { type: "action", hab: "forest" }, rng);
  assert.equal(view(s, p.id).prompt.k, "reset", "space 2 offers a feeder reset");
  act(s, p.id, { type: "food", f: "n" }, rng);
  assert.equal(p.spent.forest, 1, "nectar spent on a reset counts in that row");
  assert.deepEqual([view(s, p.id).prompt.k, view(s, p.id).prompt.n], ["food", 2]);
});

test("Red Kite plays free on top of a bird, which becomes tucked", () => {
  const { s, rng } = table(2, { europe: true });
  const p = s.players[s.turn]; p.food = none();
  const under = put(p, "grassland", "Killdeer", { eggs: 2, tuck: 1 });
  p.hand.push(named("Red Kite").id);
  act(s, p.id, { type: "play", bird: named("Red Kite").id, hab: "grassland", onTop: 0 }, rng);
  assert.equal(BIRD[p.board.grassland[0].id].name, "Red Kite");
  assert.deepEqual([p.board.grassland[0].eggs, p.board.grassland[0].tuck], [0, 2]);
  assert.equal(under.eggs, 2, "the covered bird's record is gone from the mat");
});

test("a sideways bird covers two spaces", () => {
  const { s, rng } = table(2, { europe: true });
  const p = s.players[s.turn]; p.food = lots();
  const bird = named("Common Blackbird"); p.hand.push(bird.id);
  act(s, p.id, { type: "play", bird: bird.id, hab: "forest" }, rng);
  assert.ok(p.board.forest[0].wide);
  const q = s.players[s.turn];
  q.board.forest.push({ id: bird.id, eggs: 2, cache: 0, tuck: 0, wide: true }, { id: bird.id, eggs: 2, cache: 0, tuck: 0, wide: true });
  q.food = lots(); q.hand.push(bird.id);
  assert.throws(() => act(s, q.id, { type: "play", bird: bird.id, hab: "forest" }, rng), /two free spaces/);
});

test("hunts treat flightless birds as any wingspan", () => {
  const { s, rng } = table(2, { oceania: true });
  const p = s.players[s.turn], owl = put(p, "forest", "Great Horned Owl");
  s.deck.push(named("Emu").id);
  act(s, p.id, { type: "action", hab: "forest" }, rng);
  while (s.q[0]?.p === s.players.indexOf(p) && s.q[0].k !== "endTurn") act(s, p.id, view(s, p.id).prompt.k === "food" ? { type: "die", i: 0 } : { type: "skip" }, rng);
  assert.equal(owl.tuck, 1);
});

test("Goshawk can pay its mice with cards", () => {
  const gos = named("Northern Goshawk");
  assert.equal(playCost(gos, none(), 1), null);
  assert.deepEqual(playCost(gos, { ...none(), m: 1 }, 1), { pay: ["m"], cards: 1, cached: [] });
});

// A seeded bot that answers every prompt kind. Any engine error fails the test.
function bot(s, rng) {
  const it = s.q[0], pi = it ? it.p : s.turn, p = s.players[pi], v = view(s, p.id).prompt, r = () => rng();
  const birds = ["forest", "grassland", "wetland"].flatMap((h) => p.board[h].map((x, i) => ({ h, i, x })));
  const food = Object.keys(p.food).filter((f) => p.food[f] > 0);
  const send = (a) => act(s, p.id, a, rng);
  switch (v.k) {
    case "act": case "playExtra": {
      const fits = (id, h) => BIRD[id].hab.includes(h) && (!v.target || v.target === h) && spanOf(p.board[h]) + (BIRD[id].power === "wSideways" ? 2 : 1) <= 5;
      const pool = v.cards ?? (v.from === "tray" ? s.tray : p.hand);
      const id = pool.find((c) => BIRD[c].hab.some((h) => fits(c, h)) && (v.free || playCost(BIRD[c], p.food, p.hand.length - (pool === p.hand ? 1 : 0), s.opts.oceania, cachedFood(p, "play"))));
      const h = id && BIRD[id].hab.find((k) => fits(id, k));
      const eggCost = id && (v.free || v.noEgg ? 0 : Math.max(0, [0, 1, 1, 2, 2][spanOf(p.board[h])] - (v.eggOff ?? 0)));
      if (id && eggsOf(p) >= eggCost && r() < 0.6) return send({ type: "play", bird: id, hab: h });
      return send(v.k === "act" ? { type: "action", hab: ["forest", "grassland", "wetland"][Math.floor(r() * 3)] } : { type: "skip" });
    }
    case "food": { const i = s.feeder.findIndex((f) => !v.only || f.split("/").some((k) => v.only.includes(k))); return send(i >= 0 ? { type: "die", i, f: v.only?.[0] } : { type: "reroll" }); }
    case "eggs": case "layOn": { const t = birds.find((o) => o.x.eggs < BIRD[o.x.id].eggs && (!v.only || v.only.some(([h, i]) => h === o.h && i === o.i))); return send(t ? { type: "egg", hab: t.h, i: t.i } : { type: "skip" }); }
    case "eggOff": { const t = birds.find((o) => o.x.eggs && !(v.other && o.h === v.hab && o.i === v.i)); return send(t ? { type: "egg", hab: t.h, i: t.i } : { type: "skip" }); }
    case "cards": return send({ type: "draw", from: r() < 0.5 && s.tray.length ? 0 : "deck" });
    case "chooseFood": return send({ type: "food", f: [...(v.only ?? "wsfbm")].find((f) => f !== v.not) });
    case "bonusPick": return send({ type: "bonus", id: v.opts[0] });
    case "tuck": return send(r() < 0.8 ? { type: "tuck", card: p.hand.find((c) => !v.only || v.only.includes(c)) } : { type: "skip" });
    case "card": return send(v.optional && r() < 0.5 ? { type: "skip" } : { type: "card", card: p.hand[0] });
    case "bird": return send(v.optional && r() < 0.2 ? { type: "skip" } : { type: "egg", hab: v.only[0][0], i: v.only[0][1] });
    case "pick": return send(r() < 0.85 || !v.optional ? { type: "pick", v: v.opts[0].v } : { type: "skip" });
    case "foods": {
      const f = food.find((k) => !v.only || v.only.includes(k)), t = v.supply ? null : cachedFood(p, "power").find((o) => !v.only || v.only.includes(o.f));
      if (v.optional !== false && r() >= 0.7) return send({ type: "skip" });
      return send(f ? { type: "food", f } : t ? { type: "food", f: t.f, from: [t.h, t.i] } : { type: "skip" });
    }
    case "trayPick": return send({ type: "draw", from: s.tray.findIndex((t) => !v.only || v.only.includes(t)) });
    case "repeat": return send({ type: "bird", i: v.opts[0] });
    case "trade": {
      const pay = MATS[s.opts.oceania ? "oceania" : "base"][v.hab].pay, egg = birds.find((o) => o.x.eggs);
      if (r() < 0.4) return send({ type: "skip" });
      if (pay.includes("card") && p.hand.length) return send({ type: "trade", card: p.hand[0] });
      if (pay.includes("food") && food.length) return send({ type: "trade", food: food[0] });
      if (pay.includes("egg") && egg) return send({ type: "trade", hab: egg.h, i: egg.i });
      if (pay.includes("nectar") && p.food.n) return send({ type: "trade", food: "n" });
      return send({ type: "skip" });
    }
    case "reset": return send(food.length && r() < 0.5 ? { type: "food", f: food[0] } : { type: "skip" });
    default: return send(v.opts?.length && !v.optional ? { type: "pick", v: v.opts[0].v } : { type: "skip" });
  }
}

test("many full games reach scoring with every power in play", () => {
  // Every game starts with one bird in each habitat, dealt in turn from all the birds with a power, so each
  // power sits on a board in some game whatever the bots choose to play.
  const ran = new Set(), waiting = [];
  const deal = (s, p, h) => {
    if (!waiting.some((b) => inDeck(b, s.opts) && b.hab.includes(h))) waiting.push(...BIRDS.filter((b) => b.power));
    const b = waiting.splice(waiting.findIndex((o) => inDeck(o, s.opts) && o.hab.includes(h)), 1)[0];
    p.board[h].push({ id: b.id, eggs: 0, cache: 0, tuck: 0, ...(b.power === "wSideways" ? { wide: true } : {}) });
  };
  for (let seed = 1; seed <= 120; seed++) {
    const opts = [{ europe: true, oceania: true, promos: true }, { europe: true, promos: true }, { europe: true, oceania: true }, { goals: "friendly", oceania: true, europe: true, promos: true }][seed % 4];
    const { s, rng } = table(2 + (seed % 4), opts, seed);
    for (const p of s.players) for (const h of ["forest", "grassland", "wetland"]) deal(s, p, h);
    let guard = 0;
    while (s.phase === "play" && guard++ < 20000) {
      for (const p of s.players) for (const h of ["forest", "grassland", "wetland"]) for (const x of p.board[h]) ran.add(x.id);
      bot(s, rng);
    }
    assert.equal(s.phase, "over", `seed ${seed} ${JSON.stringify(opts)} stuck on ${JSON.stringify(s.q[0])}`);
    assert.equal(s.goalCounts.length, 4);
    for (const p of s.players) assert.equal(p.goalPts.length, 4);
    assert.ok(s.final.every((t) => t.total === t.birds + t.bonus + t.goals + t.eggs + t.cache + t.tuck + t.nectar));
  }
  assert.ok(ran.size > 250, `only ${ran.size} birds reached a board`);
});

// Every power, run on its own under hard tables. A bot answers whatever it asks until it resolves.
const EDGES = {
  normal: () => {},
  "empty feeder": (s) => { s.feeder = []; },
  "empty deck and discard": (s) => { s.deck = []; s.discard = []; s.tray = []; },
  "empty hand, no food": (s, p) => { p.hand = []; p.food = none(); },
  "egg limits full": (s, p) => { for (const h of ["forest", "grassland", "wetland"]) for (const x of p.board[h]) x.eggs = BIRD[x.id].eggs; },
};
const FILL = ["American Robin", "Mallard", "Killdeer", "Barn Owl", "Emu", "Common Blackbird"].map(named);
function sweepTable(n, edge, bird, seed) {
  const { s, rng } = table(n, { europe: true, oceania: true, promos: true }, seed);
  for (const p of s.players) {
    p.food = lots(); p.food.n = 2;
    for (const f of FILL) { const h = f.hab.find((k) => spanOf(p.board[k]) + (f.power === "wSideways" ? 2 : 1) <= 4); if (h) p.board[h].push({ id: f.id, eggs: 1, cache: 1, tuck: 1, wide: f.power === "wSideways" || undefined }); }
  }
  const p = s.players[0], h = bird.hab.find((k) => spanOf(p.board[k]) < 5) ?? bird.hab[0];
  if (spanOf(p.board[h]) >= 5) p.board[h].pop();
  p.board[h].push({ id: bird.id, eggs: 0, cache: 0, tuck: 0, pk: false });
  EDGES[edge](s, p);
  return { s, rng, h, i: p.board[h].length - 1 };
}
const counts = (s) => s.players.flatMap((p) => [...Object.values(p.food), p.hand.length, ...["forest", "grassland", "wetland"].flatMap((h) => p.board[h].flatMap((x) => [x.eggs, x.cache, x.tuck]))]);

test("every bird's power resolves on hard tables without errors", async () => {
  const { runPower, pink } = await import("../src/powers.js");
  const failures = [];
  for (const bird of BIRDS.filter((b) => b.power)) for (const edge of Object.keys(EDGES)) for (const n of [1, 3]) {
    const { s, rng, h, i } = sweepTable(n, edge, bird, 3 + bird.id.length);
    s.q = [];
    try {
      if (bird.color === "pink") { if (n > 1) for (const kind of ["eggs", "food", "cards", "play", "hunt", "tuck", "reset", "bonus", "cache", "upgrade"]) pink(s, 1, kind, { hab: h, bird: FILL[0].id, gained: ["s", "w", "n"] }, rng); }
      else runPower(s, 0, h, i, rng);
      settle(s, rng);
      let guard = 0;
      while (s.q.length && guard++ < 200) {
        bot(s, rng);
      }
      assert.ok(guard < 200, "power kept asking");
      assert.ok(counts(s).every((v) => Number.isInteger(v) && v >= 0), "a count went negative or non-integer");
      for (const p of s.players) for (const x of ["forest", "grassland", "wetland"].flatMap((k) => p.board[k])) assert.ok(x.eggs <= BIRD[x.id].eggs + 3, `${BIRD[x.id].name} over its egg limit`);
    } catch (e) { failures.push(`${bird.name} [${bird.power}] ${edge}, ${n}p: ${e.message}`); }
  }
  assert.deepEqual(failures, []);
});

test("result is null until the game is over, then ranks every seat by the engine's final scores", () => {
  const { s, rng } = table(3, { europe: true, oceania: true, promos: true }, 5);
  assert.equal(result(s), null);
  for (let guard = 0; s.phase === "play" && guard < 20000; guard++) { assert.equal(result(s), null); bot(s, rng); }
  assert.equal(s.phase, "over");
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]).sort(), s.players.map((p) => p.id).sort());
  assert.deepEqual(r.scores, Object.fromEntries(s.players.map((p, i) => [p.id, s.final[i].total])));
  const placeOf = (i) => r.sides.find((x) => x.players[0] === s.players[i].id).place;
  for (const i of s.winners) assert.equal(placeOf(i), 1);
  s.players.forEach((_, i) => { if (!s.winners.includes(i)) assert.ok(placeOf(i) > 1); });
  s.players.forEach((_, i) => s.players.forEach((_, j) => { if (s.final[i].total > s.final[j].total) assert.ok(placeOf(i) <= placeOf(j)); }));
});
