// Group x: engine-level rules (extra plays, cached food as payment, new pink triggers, bonus-card
// discards, a cached round goal, game-end plays) and the cards that lean on them.
import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, settle } from "../src/engine.js";
import { BIRDS, BIRD, HABS, GOAL_BY, BONUS_BY, bonusPoints, playCost, cachedFood, tally } from "../public/rules.js";

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const named = (n) => BIRDS.find((b) => b.name === n) ?? assert.fail(`no bird called ${n}`);
const id = (n) => named(n).id;
const none = () => ({ w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 });
const lots = () => ({ w: 5, s: 5, f: 5, b: 5, m: 5, n: 0 });
const eggsOf = (p) => HABS.flatMap((h) => p.board[h]).reduce((a, x) => a + x.eggs, 0);
const foodOf = (p) => Object.values(p.food).reduce((a, n) => a + n, 0);
// Dice faces by roll value on the Oceania dice: w, s/n, f, b/n, m, w/s.
const always = (face) => () => (["w", "s/n", "f", "b/n", "m", "w/s"].indexOf(face) + 0.5) / 6;

// A started game with every expansion. Players begin with nothing, so each test states what matters.
function table(n = 2, seed = 7) {
  const rng = seeded(seed), s = createRoom("ABCD", "Ana", "a");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "a", { type: "opts", europe: true, oceania: true, promos: true }, rng);
  act(s, "a", { type: "start" }, rng);
  for (const p of s.players) act(s, p.id, { type: "setup", birds: [], food: ["w", "s", "f", "b", "m"], bonus: p.setup.bonus[0] }, rng);
  for (const p of s.players) { p.food = none(); p.bonus = []; p.hand = []; }
  s.bonusDeck = ["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8"]; s.bonusDiscard = [];
  const seat = (k) => s.players[(s.turn + k) % n], idx = (p) => s.players.indexOf(p);
  const say = (p, a) => act(s, p.id, a, rng);
  const put = (p, h, name, extra = {}) => { p.board[h].push({ id: id(name), eggs: 0, cache: 0, tuck: 0, ...extra }); p.cached = (p.cached ?? 0) + (extra.cache ?? 0); return p.board[h].at(-1); };
  // Run a bird's power as the engine would from the queue, up to the first question.
  const fire = (p, x, dice = rng) => { for (const h of HABS) { const i = p.board[h].indexOf(x); if (i >= 0) s.q.unshift({ p: idx(p), k: "power", hab: h, i }); } settle(s, dice); };
  const play = (p, name, hab = named(name).hab[0], extra = {}) => { if (!s.q.length) p.hand.push(id(name)); say(p, { type: "play", bird: id(name), hab, ...extra }); return p.board[hab].find((x) => x.id === id(name)); };
  const ask = () => s.q[0] ?? {};
  // Answer the plain questions of a habitat action so the turn can end.
  const finish = (p) => {
    for (let guard = 0; guard < 40 && s.q[0]?.p === idx(p); guard++) {
      const k = s.q[0].k;
      if (k === "trade" || k === "reset" || k === "eggs") say(p, { type: "skip" });
      else if (k === "cards") say(p, { type: "draw", from: "deck" });
      else if (k === "food") say(p, { type: "die", i: 0 });
      else return;
    }
  };
  // Leave one action in the game: the player to move takes it and the game runs into its end.
  const lastTurn = () => { s.round = 4; for (const p of s.players) p.used = 5; seat(0).used = 4; const p = seat(0); say(p, { type: "action", hab: "grassland" }); finish(p); };
  return { s, rng, me: seat(0), you: seat(1), third: seat(2), say, put, fire, play, ask, finish, lastTurn, idx };
}

/* ---------------- extra plays ---------------- */
test("Black-Capped Chickadee plays a bird from the tray at its normal cost", () => {
  const { s, me, say, put, play, ask } = table();
  me.food = lots(); const dove = put(me, "forest", "Mourning Dove", { eggs: 3 });
  s.tray = [id("American Goldfinch"), id("Killdeer"), id("Trumpeter Swan")];
  play(me, "Black-Capped Chickadee", "forest");
  assert.deepEqual([ask().k, ask().from, dove.eggs], ["playExtra", "tray", 2], "the second forest space cost 1 egg");
  me.hand.push(id("American Redstart"));
  assert.throws(() => say(me, { type: "play", bird: id("American Redstart"), hab: "forest" }), /not in the tray/);
  assert.equal(ask().k, "playExtra", "a refused play leaves the question open");
  const seeds = me.food.s;
  say(me, { type: "play", bird: id("American Goldfinch"), hab: "grassland" });
  assert.equal(BIRD[me.board.grassland[0].id].name, "American Goldfinch");
  assert.equal(me.food.s, seeds - 2 + 3, "paid 2 seeds, then its when-played power gained 3");
  assert.ok(!s.tray.includes(id("American Goldfinch")) && s.tray.length === 3, "the tray refilled at the end of the turn");
  assert.deepEqual([me.used, me.cubes.play], [1, 1], "one action for both birds");
  assert.notEqual(s.players[s.turn], me);
});

test("Grey Warbler's extra bird costs 1 egg less; Golden-Headed Cisticola makes the second space free", () => {
  let t = table();
  t.me.food = lots(); const dove = t.put(t.me, "forest", "Mourning Dove", { eggs: 5 }); t.put(t.me, "forest", "American Redstart"); t.put(t.me, "forest", "Pygmy Nuthatch");
  t.me.hand.push(id("Hermit Thrush"));
  t.play(t.me, "Grey Warbler", "forest");
  assert.deepEqual([dove.eggs, t.ask().eggOff, t.ask().target], [3, 1, "forest"]);
  t.say(t.me, { type: "play", bird: id("Hermit Thrush") });
  assert.deepEqual([dove.eggs, t.me.board.forest.length], [2, 5], "the fifth space costs 2 eggs, less 1");

  t = table(); t.me.food = lots(); t.me.hand.push(id("Killdeer"));
  t.play(t.me, "Golden-Headed Cisticola", "grassland");
  t.say(t.me, { type: "play", bird: id("Killdeer") });
  assert.deepEqual([t.me.board.grassland.length, eggsOf(t.me)], [2, 0], "a 1 egg space is free with the discount, even with no eggs at all");
});

test("Blackpoll Warbler draws a bonus card only if the extra bird is played", () => {
  let t = table(); t.me.food = lots(); t.me.hand.push(id("American Redstart"));
  t.play(t.me, "Blackpoll Warbler", "forest");
  t.say(t.me, { type: "skip" });
  assert.equal(t.me.bonus.length, 0);
  t = table(); t.me.food = lots();
  t.play(t.me, "Blackpoll Warbler", "forest");
  assert.notEqual(t.s.players[t.s.turn], t.me, "with no other card in hand there is nothing to ask");

  t = table(); t.me.food = lots(); t.put(t.me, "grassland", "Mourning Dove", { eggs: 2 }); t.me.hand.push(id("Alpine Swift"));
  t.play(t.me, "Blackpoll Warbler", "forest");
  t.say(t.me, { type: "play", bird: id("Alpine Swift") });
  assert.deepEqual([t.me.bonus, t.me.board.forest.length], [["B8"], 2]);
  assert.deepEqual([t.me.cubes.play, t.me.cubes.forest, foodOf(t.me)], [1, 0, 25 - 4], "an Alpine Swift played by a power has no cube to move, so no action");
});

test("Brown Creeper lets the new bird's brown power be used at once", () => {
  const { me, say, play, ask } = table(); me.food = lots(); me.hand.push(id("Northern Cardinal"));
  me.board.grassland.push({ id: id("Mourning Dove"), eggs: 1, cache: 0, tuck: 0 });
  play(me, "Brown Creeper", "forest");
  say(me, { type: "play", bird: id("Northern Cardinal") });
  assert.deepEqual([ask().k, ask().fx], ["pick", "xActivate"]);
  const berries = me.food.b;
  say(me, { type: "pick", v: "go" });
  assert.equal(me.food.b, berries + 1);
});

test("Garden Warbler lays on both birds after the new bird's power, or on neither", () => {
  let t = table(); t.me.food = lots(); t.me.hand.push(id("American Goldfinch"));
  const warbler = t.play(t.me, "Garden Warbler", "grassland");
  t.say(t.me, { type: "skip" });
  assert.equal(warbler.eggs, 0, "no second bird, no eggs");

  t = table(); t.me.food = lots(); t.me.hand.push(id("American Goldfinch")); t.put(t.me, "forest", "Mourning Dove", { eggs: 1 });
  const w2 = t.play(t.me, "Garden Warbler", "grassland");
  t.say(t.me, { type: "play", bird: id("American Goldfinch") });
  assert.deepEqual([w2.eggs, t.me.board.grassland[1].eggs], [1, 1]);

  t = table(); t.me.food = lots(); t.me.hand.push(id("Red Kite"));
  t.play(t.me, "Garden Warbler", "grassland");
  t.say(t.me, { type: "play", bird: id("Red Kite"), onTop: 0 });
  const top = t.me.board.grassland[0];
  assert.deepEqual([BIRD[top.id].name, top.tuck, top.eggs, t.me.board.grassland.length], ["Red Kite", 1, 1, 1], "a kite played over the warbler still gets its egg");
});

test("Alpine Swift moves its cube and takes the habitat's action, brown powers included", () => {
  const { s, me, put, play, finish } = table(); me.food = lots();
  put(me, "forest", "Northern Cardinal", { eggs: 1 }); s.feeder = ["f", "f", "m", "m", "w"];
  play(me, "Alpine Swift", "forest");
  assert.deepEqual([me.cubes.play, me.cubes.forest, me.used, s.q[0].k], [0, 1, 1, "food"]);
  finish(me);
  assert.deepEqual([me.food.f, me.food.b, me.food.w], [7, 6, 3], "two dice for the third forest space, a berry from the Cardinal, 2 insects paid");
  assert.notEqual(s.players[s.turn], me);
});

/* ---------------- counting double ---------------- */
test("teal doublers count twice for bird goals, the Wagtail twice for bonus cards, eggs never", () => {
  const { s, me, put } = table();
  put(me, "wetland", "Greylag Goose", { eggs: 1 }); put(me, "wetland", "Trumpeter Swan", { eggs: 2 }); put(me, "forest", "Western Yellow Wagtail");
  assert.deepEqual([GOAL_BY.G3.f(me), GOAL_BY.G12.f(me), GOAL_BY.G6.f(me), GOAL_BY.G1.f(me)], [3, 4, 3, 1]);
  assert.equal(GOAL_BY.G16.f(me), 1, "the Wagtail is one bird with no eggs for a goal");
  assert.deepEqual([BONUS_BY.B9.f(me), BONUS_BY.E2.f(me), BONUS_BY.E1.f(me), BONUS_BY.O5.f(me)], [2, 2, 1, 3]);
  assert.equal(BONUS_BY.E3.f(me), 2, "fullest habitat: the Wagtail makes its row count 2");
  me.bonus = ["B13"];
  assert.equal(tally(me, s).bonus, bonusPoints(BONUS_BY.B13, me));
  assert.equal(BONUS_BY.B13.f(me), 2);
});

/* ---------------- cached food as payment ---------------- */
test("food cached on a Coal Tit pays for a bird: supply first, cache when asked or when needed", () => {
  const setup = (food) => { const t = table(); t.me.food = { ...none(), ...food }; t.tit = t.put(t.me, "forest", "Coal Tit", { cache: 2, eggs: 2 }); return t; };
  let t = setup({ w: 1 });
  t.play(t.me, "Pygmy Nuthatch", "forest");
  assert.deepEqual([t.tit.cache, foodOf(t.me), t.me.board.forest.length], [1, 0, 2], "no seed in the supply: a cached seed paid");
  t = setup({ w: 1, s: 1 });
  t.play(t.me, "Pygmy Nuthatch", "forest");
  assert.deepEqual([t.tit.cache, foodOf(t.me)], [2, 0], "the supply pays first");
  t = setup({ w: 1, s: 1 });
  t.play(t.me, "Pygmy Nuthatch", "forest", { cacheFirst: true });
  assert.deepEqual([t.tit.cache, t.me.food.s], [1, 1], "cached food first when the player says so");
  t = setup({});
  t.me.hand.push(id("Pygmy Nuthatch"));
  assert.throws(() => t.say(t.me, { type: "play", bird: id("Pygmy Nuthatch"), hab: "forest" }), /Not enough food/);
  assert.equal(t.tit.cache, 2);
});

test("Rock Ptarmigan's cache is any food but nectar, and only for playing birds", () => {
  const { me, put } = table();
  put(me, "grassland", "Rock Ptarmigan", { cache: 1 });
  const tokens = cachedFood(me, "play");
  assert.deepEqual(tokens.map((t) => t.f), ["?"]);
  assert.deepEqual([cachedFood(me, "power"), cachedFood(me, "mat")], [[], []]);
  const pay = playCost(named("Hermit Thrush"), { ...none(), w: 1, b: 1 }, 0, true, tokens);
  assert.deepEqual([pay.pay.sort(), pay.cached.length], [["b", "w"], 1]);
  assert.equal(playCost(named("Spangled Drongo"), { ...none(), w: 1, s: 1 }, 0, true, tokens), null, "it cannot stand in for nectar");
  assert.ok(playCost(named("Spangled Drongo"), { ...none(), w: 1, n: 1 }, 0, true, tokens), "but it pays the any-food part");
});

test("Great Spotted Kiwi's cache can be spent only while it has an egg", () => {
  const { me, put } = table();
  const kiwi = put(me, "forest", "Great Spotted Kiwi", { cache: 2 });
  assert.equal(cachedFood(me, "play").length, 0);
  kiwi.eggs = 1;
  assert.deepEqual(cachedFood(me, "play").map((t) => t.f), ["w", "w"]);
});

test("Ivory Gull caches a food from the top discard and spends it on a power cost, not on a bird", () => {
  const { s, me, say, put, fire, ask } = table();
  const gull = put(me, "wetland", "Ivory Gull"), crane = put(me, "wetland", "Sandhill Crane");
  s.discard = []; fire(me, gull);
  assert.equal(gull.cache, 0, "empty discard pile: nothing to choose");
  s.discard.push(id("Pygmy Nuthatch")); fire(me, gull);
  assert.deepEqual(ask().opts.map((o) => o.v), ["w", "s"]);
  say(me, { type: "pick", v: "s" });
  assert.deepEqual([gull.cache, gull.held], [1, "s"]);
  assert.equal(cachedFood(me, "play").length, 0);
  fire(me, crane);
  assert.deepEqual([ask().k, ask().only], ["foods", "s"], "the Crane's seed cost can be met from the Gull");
  assert.throws(() => say(me, { type: "food", f: "s" }), /Pick a food you have/);
  say(me, { type: "food", f: "s", from: ["wetland", 0] });
  assert.deepEqual([gull.cache, gull.held, crane.tuck], [0, "", 2]);
});

test("a cached seed pays for a mat upgrade", () => {
  const { me, say, put, ask } = table();
  const tit = put(me, "forest", "Coal Tit", { cache: 1 });
  say(me, { type: "action", hab: "grassland" });
  assert.equal(ask().k, "trade", "the cached seed is the only thing that can pay");
  say(me, { type: "trade", food: "s", from: ["forest", 0] });
  assert.deepEqual([tit.cache, ask().k, ask().n], [0, "eggs", 2]);
});

/* ---------------- the round goal on a bird ---------------- */
test("Daurian Jackdaw caches the round goal: no goal scores, later rounds are a turn longer", () => {
  const { s, me, you, say, play, finish } = table();
  me.food = lots(); s.goals[0] = "G12";
  const jackdaw = play(me, "Daurian Jackdaw", "forest");
  assert.deepEqual([jackdaw.cache, s.goalGone, view(s, me.id).cubes], [1, [1], 8]);
  me.used = 8; you.used = 7;
  say(you, { type: "action", hab: "wetland" }); finish(you);
  assert.deepEqual([s.round, me.goalPts, you.goalPts, s.goalCounts[0].gone], [2, [0], [0], true]);
  assert.equal(view(s, me.id).cubes, 8, "round 2 has 7 turns, plus 1");
  me.used = you.used = 7;
  const a = s.players[s.turn]; say(a, { type: "action", hab: "wetland" }); finish(a);
  assert.equal(s.round, 2, "an eighth turn is still to come");
  const b = s.players[s.turn]; say(b, { type: "action", hab: "wetland" }); finish(b);
  assert.equal(s.round, 3);
  assert.equal(view(s, me.id).cubes, 7, "round 3 has 6 turns, plus 1");
});

/* ---------------- game end ---------------- */
test("Gould's Finch plays a bird at game end, which may use its own game-end power", () => {
  for (const use of [true, false]) {
    const { s, me, say, put, ask, lastTurn } = table();
    put(me, "forest", "Gould's Finch"); me.food = { ...none(), w: 1, n: 1 }; me.hand.push(id("Spotless Crake"));
    lastTurn();
    assert.deepEqual([ask().k, ask().p, me.food.n], ["playExtra", s.players.indexOf(me), 0], "nectar is gone before game-end powers");
    say(me, { type: "play", bird: id("Spotless Crake"), hab: "wetland" });
    assert.deepEqual([ask().k, ask().fx, ask().optional], ["pick", "usePower", true], "the player is asked whether to use the power");
    say(me, use ? { type: "pick", v: "yes" } : { type: "skip" });
    assert.equal(s.phase, "over");
    assert.equal(me.board.wetland[0].eggs, use ? 1 : 0, use ? "the Crake laid on itself with its own power" : "declining leaves the Crake without an egg");
  }
});

test("Grey-Headed Mannikin ignores 1 egg of the cost", () => {
  const { s, me, say, put, lastTurn } = table();
  put(me, "grassland", "Grey-Headed Mannikin"); put(me, "forest", "Mourning Dove"); me.food = { ...none(), w: 1, b: 1 };
  me.hand.push(id("American Redstart")); lastTurn();
  say(me, { type: "play", bird: id("American Redstart"), hab: "forest" });
  assert.deepEqual([s.phase, me.board.forest.length], ["over", 2]);
});

test("Magpie-Lark trades 2 woodland eggs for a meadow bird that costs no eggs", () => {
  let t = table();
  t.put(t.me, "grassland", "Magpie-Lark"); const dove = t.put(t.me, "forest", "Mourning Dove", { eggs: 1 }), red = t.put(t.me, "forest", "American Redstart", { eggs: 1 });
  t.me.food = { ...none(), s: 2, b: 1 };
  t.me.hand.push(id("Wild Turkey")); t.lastTurn();
  assert.deepEqual([t.ask().k, t.ask().only], ["bird", [["forest", 0], ["forest", 1]]]);
  t.say(t.me, { type: "egg", hab: "forest", i: 0 });
  assert.throws(() => t.say(t.me, { type: "skip" }), /Choose a bird/, "the second egg is owed once the first is gone");
  t.say(t.me, { type: "egg", hab: "forest", i: 1 });
  assert.deepEqual([t.ask().k, t.ask().target, t.ask().noEgg], ["playExtra", "grassland", true]);
  t.say(t.me, { type: "play", bird: id("Wild Turkey") });
  assert.deepEqual([t.s.phase, dove.eggs + red.eggs, t.me.board.grassland.length], ["over", 0, 2]);

  t = table(); t.put(t.me, "grassland", "Magpie-Lark"); t.put(t.me, "forest", "Mourning Dove", { eggs: 1 });
  t.lastTurn();
  assert.equal(t.s.phase, "over", "one egg is not enough, so nothing is asked");
});

test("Dovekie draws for the player with the most game-end birds and plays one card free", () => {
  const { s, me, you, say, put, ask, lastTurn } = table();
  put(me, "wetland", "Dovekie"); put(you, "grassland", "Crested Pigeon"); put(you, "wetland", "Black Swan");
  // The tray is refreshed after the last round, which takes the top 3 cards.
  s.deck.push(id("Hermit Thrush"), id("Trumpeter Swan"), id("Killdeer"), id("Emu"), id("Wild Turkey"));
  lastTurn();
  assert.deepEqual([ask().k, ask().cards, ask().free], ["playExtra", [id("Trumpeter Swan"), id("Hermit Thrush")], true]);
  const card = id("Trumpeter Swan"), other = id("Hermit Thrush");
  assert.throws(() => say(me, { type: "play", bird: id("Killdeer"), hab: "wetland" }), /cards drawn/);
  say(me, { type: "play", bird: card, hab: "wetland" });
  assert.equal(s.phase, "over");
  assert.ok(HABS.some((h) => me.board[h].some((x) => x.id === card)) && s.discard.includes(other));
  assert.deepEqual([foodOf(me), eggsOf(me)], [0, 0], "nothing was paid");
});

test("Yellow-Eyed Penguin plays one of 5 cards free and caches fish for a fish eater", () => {
  let t = table(); const pen = t.put(t.me, "wetland", "Yellow-Eyed Penguin");
  t.lastTurn();
  const cards = [...t.ask().cards];
  assert.equal(cards.length, 5);
  t.say(t.me, { type: "skip" });
  assert.deepEqual([t.s.phase, pen.cache, cards.every((c) => t.s.discard.includes(c))], ["over", 0, true]);

  t = table(); const pen2 = t.put(t.me, "wetland", "Yellow-Eyed Penguin");
  t.s.deck.push(id("Little Penguin"), id("Killdeer"), id("Emu"), id("Wild Turkey"));
  t.lastTurn();
  const fish = t.ask().cards.find((c) => BIRD[c].cost.includes("f") && BIRD[c].hab.includes("wetland") && BIRD[c].color !== "white") ?? assert.fail("no fish eater drawn");
  t.say(t.me, { type: "play", bird: fish, hab: "wetland" });
  assert.equal(pen2.cache, 2);
});

/* ---------------- new pink triggers ---------------- */
test("a birdfeeder reset on another player's turn feeds the Laughing Gull and the Weka at the end of that turn", () => {
  const { s, me, you, say, put, ask, idx } = table();
  put(you, "wetland", "Laughing Gull"); const weka = put(you, "forest", "Weka");
  put(me, "forest", "Mourning Dove"); me.food.s = 1;
  say(me, { type: "action", hab: "forest" });
  assert.equal(ask().k, "reset");
  say(me, { type: "food", f: "s" });
  assert.equal(s.after.length, 2);
  say(me, { type: "die", i: 0 }); say(me, { type: "die", i: 0 });
  if (ask().k === "layOn") say(me, { type: "skip" });
  assert.deepEqual([ask().k, ask().p, ask().cache], ["food", idx(you), true], "the turn waits for the Weka's owner");
  say(you, { type: "die", i: 0 });
  assert.deepEqual([weka.cache, foodOf(you)], [1, 0]);
  assert.deepEqual([ask().k, ask().cache], ["food", false]);
  say(you, { type: "die", i: 0 });
  assert.deepEqual([weka.cache, foodOf(you), s.players[s.turn]], [1, 1, you]);
  // On their own turn the same reset does nothing for them.
  put(you, "forest", "Mourning Dove"); you.food.s = 1; s.after.length = 0;
  say(you, { type: "action", hab: "forest" });
  if (ask().k === "reset") say(you, { type: "food", f: Object.keys(you.food).find((f) => you.food[f]) });
  assert.equal(s.after.length, 0);
});

test("Eurasian Skylark draws and discards a bonus card after another player draws one", () => {
  const { s, me, you, say, put, play, ask, idx } = table();
  put(you, "grassland", "Eurasian Skylark"); you.bonus = ["O1"]; me.food = lots();
  play(me, "Atlantic Puffin", "wetland");
  assert.equal(ask().k, "bonusPick");
  say(me, { type: "bonus", id: ask().opts[0] });
  assert.deepEqual([ask().fx, ask().p, you.bonus.length], ["xDrop", idx(you), 2]);
  assert.throws(() => say(you, { type: "skip" }), /Choose one/);
  say(you, { type: "pick", v: "O1" });
  assert.deepEqual([you.bonus.length, s.bonusDiscard.includes("O1"), s.bonusDiscard.length], [1, true, 2]);
  assert.equal(s.players[s.turn], you);
});

test("Spangled Drongo answers nectar gained by any means, once, and never on its owner's turn", () => {
  const { s, me, you, say, put } = table();
  put(you, "forest", "Spangled Drongo"); put(me, "forest", "Spangled Drongo");
  s.feeder = ["s/n", "b/n", "f", "f", "f"];
  say(me, { type: "action", hab: "forest" });
  say(me, { type: "die", i: 0, f: "n" });
  assert.deepEqual([me.food.n, you.food.n], [1, 1], "their Drongo gained; mine stayed quiet on my own turn");
  say(me, { type: "die", i: 0, f: "n" });
  assert.deepEqual([me.food.n, you.food.n], [2, 1], "once between turns");
});

test("Eurasian Blue Tit answers seed gained from a bird power", () => {
  const { me, you, put, play } = table();
  put(you, "forest", "Eurasian Blue Tit"); me.food = lots();
  play(me, "American Goldfinch", "grassland");
  assert.equal(you.food.s, 1);
});

test("caching sets off the Broadbill and the Grackle, which pays from its own supply", () => {
  const { s, me, you, say, put, ask, finish, idx } = table();
  const bill = put(you, "forest", "Black-and-Yellow Broadbill"), grackle = put(you, "grassland", "Boat-Tailed Grackle"); you.food.m = 1;
  put(me, "forest", "Carolina Chickadee"); s.feeder = ["f", "f", "f", "f", "w"];
  say(me, { type: "action", hab: "forest" }); finish(me);
  assert.deepEqual([bill.cache, grackle.cache, you.food.m], [1, 1, 0]);
  assert.deepEqual([ask().k, ask().p], ["food", idx(you)], "the Grackle's die at the end of the turn");
  say(you, { type: "die", i: 0 });
  assert.equal(foodOf(you), 1);

  const t = table(); const g2 = t.put(t.you, "grassland", "Boat-Tailed Grackle");
  t.put(t.me, "forest", "Carolina Chickadee");
  t.say(t.me, { type: "action", hab: "forest" }); t.finish(t.me);
  assert.deepEqual([g2.cache, g2.pk, t.s.players[t.s.turn]], [0, false, t.you], "no food to cache: the power stays unused");
});

test("California Scrub-Jay copies the food, egg or card another player pays for an upgrade", () => {
  let t = table(); let jay = t.put(t.you, "forest", "California Scrub-Jay"); t.me.food.s = 1;
  t.say(t.me, { type: "action", hab: "grassland" });
  t.say(t.me, { type: "trade", food: "s" });
  assert.equal(jay.cache, 1);

  t = table(); jay = t.put(t.you, "forest", "California Scrub-Jay"); const dove = t.put(t.me, "forest", "Mourning Dove", { eggs: 1 });
  t.say(t.me, { type: "action", hab: "wetland" });
  t.say(t.me, { type: "trade", hab: "forest", i: 0 });
  assert.deepEqual([jay.eggs, dove.eggs], [1, 0]);

  t = table(); jay = t.put(t.you, "forest", "California Scrub-Jay"); t.me.hand = [id("Killdeer")];
  const pile = t.s.discard.length;
  t.say(t.me, { type: "action", hab: "forest" });
  t.say(t.me, { type: "trade", card: id("Killdeer") });
  assert.deepEqual([jay.tuck, t.s.discard.length], [1, pile], "the card went behind the Jay, not to the discard pile");
  jay.eggs = BIRD[jay.id].eggs; jay.pk = false; t.s.q.length = 0; t.put(t.me, "grassland", "Mourning Dove", { eggs: 1 });
  t.say(t.me, { type: "action", hab: "wetland" });
  t.say(t.me, { type: "trade", hab: "grassland", i: 0 });
  assert.deepEqual([jay.eggs, jay.pk], [BIRD[jay.id].eggs, false], "a full Jay cannot take the egg, so its power is not used up");
});

test("Indian Courser and Tundra Swan draw at the end of another player's draw-cards turn", () => {
  const { s, me, you, say, put, ask, idx } = table();
  put(you, "grassland", "Indian Courser"); put(you, "wetland", "Tundra Swan");
  s.tray = [id("Killdeer")];
  say(me, { type: "action", hab: "wetland" });
  say(me, { type: "draw", from: 0 });
  assert.deepEqual([ask().k, ask().p, s.tray.length], ["trayPick", idx(you), 3], "the empty tray was refilled for the Courser");
  say(you, { type: "draw", from: 1 });
  assert.equal(you.hand.length, 2, "one from the tray, one from the deck");
  assert.equal(s.players[s.turn], you);
});

test("pink powers that watch which bird is played: nest, habitat, cost and when-played power", () => {
  const { s, me, you, say, put, play, ask, idx } = table();
  const oven = put(you, "forest", "Ovenbird"), grouse = put(you, "forest", "Sharp-Tailed Grouse"); put(you, "wetland", "Black-Necked Grebe");
  me.food = lots(); put(me, "forest", "Mourning Dove", { eggs: 1 });
  play(me, "Black Redstart", "grassland");
  assert.deepEqual([oven.eggs, grouse.eggs], [1, 1], "an any-nest bird in the meadow");
  assert.deepEqual([ask().k, ask().p], ["cards", idx(you)], "it cost 3 food: the Grebe draws");
  say(you, { type: "draw", from: "deck" });
  assert.equal(you.hand.length, 1);

  const t = table(); t.me.food = lots();
  const wren = t.put(t.you, "forest", "Eurasian Wren"), oven2 = t.put(t.you, "forest", "Ovenbird"); t.s.feeder = ["f", "m"];
  t.play(t.me, "American Goldfinch", "grassland");
  assert.deepEqual([t.ask().k, t.ask().p, wren.pk], ["food", t.idx(t.you), true]);
  t.say(t.you, { type: "die", i: 1 });
  assert.deepEqual([t.you.food.m, oven2.eggs], [1, 0], "a when-played bird with a cup nest");
});

test("Snow Bunting may tuck a chosen card and draws at the end of the turn; Merlin needs a flocking bird", () => {
  const { s, me, you, say, put, ask, idx } = table();
  const bunting = put(you, "grassland", "Snow Bunting"), merlin = put(you, "forest", "Merlin");
  you.hand = [id("Killdeer"), id("Emu")]; me.hand = [id("Wild Turkey")];
  put(me, "grassland", "Barn Swallow");
  say(me, { type: "action", hab: "grassland" });
  say(me, { type: "skip" });
  assert.deepEqual([ask().k, ask().p], ["tuck", idx(me)]);
  say(me, { type: "tuck", card: id("Wild Turkey") });
  assert.equal(merlin.tuck, 1, "the Swallow flocks");
  assert.deepEqual([ask().k, ask().p, ask().then], ["tuck", idx(you), "xBunting"]);
  say(you, { type: "tuck", card: id("Emu") });
  assert.deepEqual([bunting.tuck, you.hand], [1, [id("Killdeer")]]);
  assert.deepEqual([ask().k, ask().p, ask().n], ["cards", idx(you), 1], "its card at the end of the turn");
  say(you, { type: "draw", from: "deck" });
  assert.deepEqual([you.hand.length, s.players[s.turn]], [2, you]);

  const t = table(); const b2 = t.put(t.you, "grassland", "Snow Bunting"), m2 = t.put(t.you, "forest", "Merlin");
  t.you.hand = [id("Killdeer")]; const owl = t.put(t.me, "forest", "Great Horned Owl"); t.s.deck.push(id("Pygmy Nuthatch"));
  t.say(t.me, { type: "action", hab: "forest" }); t.finish(t.me);
  assert.deepEqual([owl.tuck, m2.tuck, t.ask().then], [1, 0, "xBunting"], "an owl does not flock");
  t.say(t.you, { type: "skip" });
  assert.deepEqual([b2.tuck, b2.pk, t.you.hand.length], [0, false, 1], "declining keeps the power for the next tuck");
});

test("lay-eggs pinks: on this bird, on another bird in the row, on a small or flightless bird", () => {
  const { me, you, say, put } = table();
  const coucal = put(you, "grassland", "Pheasant Coucal"); put(you, "forest", "Long-Tailed Cuckoo"); const dove = put(you, "forest", "Mourning Dove");
  put(you, "wetland", "Horsfield's Bronze-Cuckoo"); const emu = put(you, "wetland", "Emu");
  say(me, { type: "action", hab: "grassland" });
  assert.deepEqual([coucal.eggs, dove.eggs, emu.eggs], [1, 1, 1]);
});

/* ---------------- bonus cards ---------------- */
test("discarded bonus cards form a pile that Wrybill and Steppe Eagle draw from", () => {
  const { s, me, say, put, fire, ask } = table();
  const wry = put(me, "wetland", "Wrybill"), eagle = put(me, "grassland", "Steppe Eagle");
  fire(me, wry);
  assert.equal(s.q.length, 0, "no discarded bonus cards yet");
  s.bonusDiscard = ["O1", "O2"]; fire(me, wry);
  assert.deepEqual(ask().opts, ["O1", "O2"]);
  say(me, { type: "bonus", id: "O2" });
  assert.deepEqual([me.bonus, s.bonusDiscard], [["O2"], ["O1"]]);
  s.bonusDiscard = ["O1", "O3", "O4", "O5"]; fire(me, eagle);
  assert.equal(ask().opts.length, 3);
  say(me, { type: "bonus", id: ask().opts[0] });
  assert.deepEqual([me.bonus.length, s.bonusDiscard.length], [2, 3]);
});

test("the bonus deck reshuffles its discards when it runs out", () => {
  const { s, me, you, put, fire } = table();
  s.bonusDeck = []; s.bonusDiscard = ["O1", "O2"];
  fire(me, put(me, "forest", "Evening Grosbeak"));
  assert.deepEqual([me.bonus.length, you.bonus.length, s.bonusDeck.length + s.bonusDiscard.length], [1, 1, 0], "2 cards came back from the discards; the owner's extra card had nothing left to draw");
});

test("Abbott's Booby draws 3 and must discard 2, old cards included", () => {
  const { s, me, say, put, fire, ask } = table(); me.bonus = ["O1"];
  fire(me, put(me, "wetland", "Abbott's Booby"));
  assert.deepEqual([me.bonus, ask().left], [["O1", "B8", "B7", "B6"], 2]);
  assert.throws(() => say(me, { type: "skip" }), /Choose one/);
  say(me, { type: "pick", v: "O1" }); say(me, { type: "pick", v: "B7" });
  assert.deepEqual([me.bonus, s.bonusDiscard, s.q.length], [["B8", "B6"], ["O1", "B7"], 0]);
});

test("Bali Starling redraws its newest bonus card up to 3 times", () => {
  const { s, me, say, put, fire, ask } = table();
  fire(me, put(me, "forest", "Bali Starling"));
  for (const last of ["B8", "B7", "B6"]) { assert.equal(ask().last, last); say(me, { type: "pick", v: last }); }
  assert.deepEqual([me.bonus, s.bonusDiscard, s.q.length], [["B5"], ["B8", "B7", "B6"], 0]);
});

test("Bengal Florican scores the best of 3 drawn bonus cards as cached seed", () => {
  const { s, me, put, fire } = table();
  const flo = put(me, "grassland", "Bengal Florican"); put(me, "forest", "Mourning Dove");
  s.bonusDeck = ["B1", "E2", "B2"]; fire(me, flo);
  assert.deepEqual([flo.cache, me.bonus, [...s.bonusDiscard].sort()], [2, [], ["B1", "B2", "E2"]], "Empty Nests is worth 2 now");
});

test("Rufous Hummingbird deals one bonus card to each player, the owner choosing first", () => {
  const { s, me, you, third, say, put, fire, ask, idx } = table(3);
  fire(me, put(me, "forest", "Rufous Hummingbird"));
  assert.deepEqual([ask().p, ask().opts.map((o) => o.v)], [idx(me), ["B8", "B7", "B6"]]);
  say(me, { type: "pick", v: "B7" });
  assert.deepEqual([ask().p, ask().opts.map((o) => o.v)], [idx(you), ["B8", "B6"]]);
  say(you, { type: "pick", v: "B6" });
  assert.deepEqual([me.bonus, you.bonus, third.bonus, s.q.length], [["B7"], ["B6"], ["B8"], 0]);
});

test("Black Robin: draw 2, every player passes a bonus card left, then the owner discards 1", () => {
  const { s, me, you, say, put, fire, ask, idx } = table(); me.bonus = ["O1"]; you.bonus = ["O2"];
  fire(me, put(me, "forest", "Black Robin"));
  assert.deepEqual([ask().fx, ask().p], ["xPass", idx(me)]);
  say(me, { type: "pick", v: "O1" });
  assert.deepEqual([ask().p, you.bonus], [idx(you), ["O2", "O1"]]);
  say(you, { type: "pick", v: "O1" });
  assert.deepEqual([ask().fx, ask().p, me.bonus], ["xDrop", idx(me), ["B8", "B7", "O1"]]);
  say(me, { type: "pick", v: "B8" });
  assert.deepEqual([me.bonus, you.bonus, s.bonusDiscard], [["B7", "O1"], ["O2"], ["B8"]]);
});

test("Western Capercaillie keeps one of 2 bonus cards and gives the other away", () => {
  const { me, you, say, put, fire } = table();
  fire(me, put(me, "forest", "Western Capercaillie"));
  say(me, { type: "pick", v: "B7" });
  assert.deepEqual([me.bonus, you.bonus], [["B7"], ["B8"]]);
  const solo = table(1);
  solo.fire(solo.me, solo.put(solo.me, "forest", "Western Capercaillie"));
  solo.say(solo.me, { type: "pick", v: "B7" });
  assert.deepEqual([solo.me.bonus, solo.s.bonusDiscard], [["B7"], ["B8"]], "with nobody to give to, the other card is discarded");
});

test("Black Rosy Finch scores the other card as eggs, up to its egg limit", () => {
  const { s, me, say, put, fire } = table();
  const finch = put(me, "grassland", "Black Rosy Finch"); for (const h of HABS) put(me, h, "Mourning Dove");
  s.bonusDeck = ["B1", "E2"]; fire(me, finch);
  say(me, { type: "pick", v: "B1" });
  assert.deepEqual([finch.eggs, me.bonus, s.bonusDiscard], [3, ["B1"], ["E2"]], "4 points, but only 3 eggs fit");
});

test("Eastern Whip-Poor-Will keeps both bonus cards for 2 food", () => {
  let t = table(); t.me.food.w = 1;
  t.fire(t.me, t.put(t.me, "forest", "Eastern Whip-Poor-Will"));
  assert.deepEqual(t.ask().opts.map((o) => o.v), ["B8", "B7"], "1 food cannot buy both");
  t = table(); t.me.food = { ...none(), w: 1, f: 1 };
  t.fire(t.me, t.put(t.me, "forest", "Eastern Whip-Poor-Will"));
  t.say(t.me, { type: "pick", v: "both" });
  assert.throws(() => t.say(t.me, { type: "skip" }), /Choose a food/);
  t.say(t.me, { type: "food", f: "w" }); t.say(t.me, { type: "food", f: "f" });
  assert.deepEqual([t.me.bonus, foodOf(t.me), t.s.q.length], [["B8", "B7"], 0, 0]);
});

test("Lesser Prairie-Chicken reveals a bonus card that every player scores", () => {
  const { s, me, you, say, put, fire } = table();
  put(you, "forest", "Mourning Dove"); s.bonusDeck = ["E2", "B1"];
  fire(me, put(me, "grassland", "Lesser Prairie-Chicken"));
  say(me, { type: "pick", v: "B1" });
  assert.deepEqual([s.shared, view(s, you.id).shared, me.bonus], [["E2"], ["E2"], ["B1"]]);
  assert.deepEqual([tally(me, s).bonus, tally(you, s).bonus], [1, 1], "one empty nest each");
});

test("Mediterranean Shearwater: discard a bonus card for 4 new ones, keep 1, then draw a card", () => {
  let t = table(); t.me.bonus = ["O1"];
  t.fire(t.me, t.put(t.me, "wetland", "Mediterranean Shearwater"));
  t.say(t.me, { type: "skip" });
  assert.deepEqual([t.me.bonus, t.me.hand.length, t.s.q.length], [["O1"], 0, 0]);
  t = table(); t.me.bonus = ["O1"];
  t.fire(t.me, t.put(t.me, "wetland", "Mediterranean Shearwater"));
  t.say(t.me, { type: "pick", v: "O1" });
  assert.deepEqual([t.ask().k, t.ask().opts.length], ["bonusPick", 4]);
  t.say(t.me, { type: "bonus", id: "B6" });
  assert.equal(t.ask().k, "cards");
  t.say(t.me, { type: "draw", from: 0 });
  assert.deepEqual([t.me.bonus, t.me.hand.length, t.s.bonusDiscard.length], [["B6"], 1, 4]);
});

test("Shore Plover draws 2 more bonus cards for each mouse discarded and keeps 1 in all", () => {
  const { me, say, put, fire, ask } = table(); me.food.m = 2;
  fire(me, put(me, "wetland", "Shore Plover"));
  say(me, { type: "food", f: "m" }); say(me, { type: "food", f: "m" });
  assert.deepEqual([ask().k, ask().opts.length], ["bonusPick", 6]);
  say(me, { type: "bonus", id: "B3" });
  assert.deepEqual(me.bonus, ["B3"]);
});

test("Rusty Blackbird swaps any number of bonus cards and draws 1 more", () => {
  const { me, say, put, fire } = table(); me.bonus = ["O1", "O2", "O3"];
  fire(me, put(me, "forest", "Rusty Blackbird"));
  say(me, { type: "pick", v: "O1" }); say(me, { type: "pick", v: "O3" }); say(me, { type: "skip" });
  assert.deepEqual(me.bonus, ["O2", "B8", "B7", "B6"]);
  const t = table();
  t.fire(t.me, t.put(t.me, "forest", "Rusty Blackbird"));
  assert.deepEqual(t.me.bonus, ["B8"], "nothing to discard: just the extra card");
});

test("bonus cards for fish: New Zealand Fairy Tern and Giant Fish Owl", () => {
  const { me, say, put, fire, ask } = table(); me.bonus = ["O1", "O2"];
  const tern = put(me, "wetland", "New Zealand Fairy Tern"), owl = put(me, "forest", "Giant Fish Owl");
  fire(me, tern);
  say(me, { type: "pick", v: "O1" }); say(me, { type: "skip" });
  assert.deepEqual([tern.cache, me.bonus], [3, ["O2", "B8"]]);
  fire(me, owl);
  assert.deepEqual([me.bonus.length, ask().optional], [3, true]);
  say(me, { type: "pick", v: "B7" });
  assert.deepEqual([owl.cache, me.bonus], [3, ["O2", "B8"]], "the new card itself may be the one discarded");
});

test("New Zealand Rock Wren cycles a bonus card at most twice", () => {
  const { me, say, put, fire } = table();
  fire(me, put(me, "grassland", "New Zealand Rock Wren"));
  say(me, { type: "pick", v: "B8" }); say(me, { type: "pick", v: "B7" });
  assert.deepEqual([me.bonus], [["B6"]]);
});

test("Magenta Petrel gives a bonus card away for 2 new ones and an egg", () => {
  const { me, you, say, put, fire } = table(); me.bonus = ["O1"];
  const petrel = put(me, "wetland", "Magenta Petrel");
  fire(me, petrel); say(me, { type: "pick", v: "O1" });
  assert.deepEqual([me.bonus, you.bonus, petrel.eggs], [["B8", "B7"], ["O1"], 1]);
  const solo = table(1); solo.me.bonus = ["O1"];
  solo.fire(solo.me, solo.put(solo.me, "wetland", "Magenta Petrel"));
  assert.deepEqual([solo.me.bonus, solo.s.q.length], [["O1"], 0], "nobody to give to");
});

test("South Island Takahē discards a bonus card only when it shares its habitat", () => {
  let t = table();
  t.fire(t.me, t.put(t.me, "grassland", "South Island Takahē"));
  assert.deepEqual([t.me.bonus.length, t.s.q.length], [2, 0]);
  t = table(); t.put(t.me, "grassland", "Killdeer");
  t.fire(t.me, t.put(t.me, "grassland", "South Island Takahē"));
  assert.equal(t.ask().fx, "xDrop");
  t.say(t.me, { type: "pick", v: "B8" });
  assert.deepEqual(t.me.bonus, ["B7"]);
});

test("bonus cards counted from boards: Plains-Wanderer, Sulu Hornbill, Evening Grosbeak, Qupanuaq", () => {
  const { s, me, you, say, put, fire, ask } = table();
  put(me, "grassland", "Killdeer"); fire(me, put(me, "grassland", "Plains-Wanderer"));
  assert.equal(ask().opts.length, 2, "itself and the Killdeer");
  say(me, { type: "bonus", id: "B8" });
  put(you, "wetland", "Atlantic Puffin"); put(you, "forest", "Bali Starling"); put(you, "forest", "Mourning Dove");
  fire(me, put(me, "forest", "Sulu Hornbill"));
  assert.equal(ask().opts.length, 2, "two birds with a bonus-card power on their mat");
  say(me, { type: "bonus", id: ask().opts[0] });
  const mine = me.bonus.length;
  fire(me, put(me, "forest", "Evening Grosbeak"));
  assert.deepEqual([me.bonus.length - mine, you.bonus.length], [2, 1]);
  me.hand = [id("Killdeer"), id("Emu"), id("Wild Turkey")]; me.bonus = []; s.bonusDeck = ["B1", "B2", "B3", "B4"];
  const qup = put(me, "grassland", "Qupanuaq"); fire(me, qup);
  say(me, { type: "tuck", card: id("Emu") }); say(me, { type: "tuck", card: id("Killdeer") }); say(me, { type: "skip" });
  assert.deepEqual([qup.tuck, ask().k, ask().opts.length], [2, "bonusPick", 2]);
  const solo = table(1);
  solo.fire(solo.me, solo.put(solo.me, "forest", "Sulu Hornbill"));
  assert.equal(solo.s.q.length, 0, "no other player to choose");
});

test("draw a bonus card, then a choice: European Turtle Dove, Black-Tailed Godwit, Corsican Nuthatch", () => {
  const { s, me, say, put, fire, ask } = table();
  const dove = put(me, "forest", "European Turtle Dove"); fire(me, dove);
  assert.deepEqual([me.bonus, ask().opts.map((o) => o.v)], [["B8"], ["d", "e", "c"]]);
  say(me, { type: "pick", v: "e" });
  say(me, { type: "egg", hab: "forest", i: 0 });
  assert.equal(dove.eggs, 1);
  fire(me, put(me, "wetland", "Black-Tailed Godwit"));
  assert.deepEqual([ask().k, ask().n], ["cards", 3]);
  say(me, { type: "draw", from: "deck" }); say(me, { type: "draw", from: 0 }); say(me, { type: "draw", from: "deck" });
  assert.deepEqual([ask().fx, ask().opts.length, me.hand.length], ["xKeepOne", 3, 3]);
  const kept = me.hand[1], pile = s.discard.length;
  say(me, { type: "pick", v: kept });
  assert.deepEqual([me.hand, s.discard.length, me.bonus.length], [[kept], pile + 2, 2]);
  s.feeder = ["m"]; fire(me, put(me, "forest", "Corsican Nuthatch"));
  say(me, { type: "die", i: 0 });
  assert.deepEqual([me.food.m, me.bonus.length], [1, 3]);
});

/* ---------------- round end ---------------- */
test("Black Redstart lays on every bird of a habitat that has no eggs", () => {
  const { me, say, put, fire, ask } = table();
  const red = put(me, "grassland", "Black Redstart"), dove = put(me, "grassland", "Mourning Dove"); put(me, "forest", "Mourning Dove", { eggs: 1 });
  fire(me, red);
  assert.deepEqual(ask().opts.map((o) => o.v), ["grassland"], "the woodland has an egg and the wetland no birds");
  say(me, { type: "pick", v: "grassland" });
  assert.deepEqual([red.eggs, dove.eggs], [1, 1]);
  fire(me, red);
  assert.equal(ask().k, undefined, "no habitat without eggs is left");
});

test("round-end counts: Carrion Crow, Common Goldeneye, Common Pheasant, Eurasian Curlew, Sand Martin, Pine Grosbeak, Kiwi", () => {
  const { me, you, put, fire } = table();
  put(you, "forest", "Great Horned Owl"); put(you, "grassland", "American Kestrel");
  const crow = put(me, "wetland", "Carrion Crow"); fire(me, crow);
  assert.equal(crow.cache, 2, "the other player has the most hunters");
  const gold = put(me, "wetland", "Common Goldeneye"); put(me, "forest", "Coal Tit", { eggs: 2 }); put(me, "grassland", "Garden Warbler", { eggs: 2 });
  fire(me, gold);
  assert.equal(gold.eggs, 2, "a cavity nest and an any nest");
  gold.eggs = 1;
  const pheasant = put(me, "forest", "Common Pheasant"); fire(me, pheasant);
  assert.equal(pheasant.eggs, 0, "the wetland has no bird with 2 eggs");
  me.board.wetland[0].eggs = 2; fire(me, pheasant);
  assert.equal(pheasant.eggs, 3);
  const curlew = put(me, "grassland", "Eurasian Curlew"); fire(me, curlew);
  assert.equal(curlew.eggs, 0);
  put(me, "grassland", "American Kestrel"); fire(me, curlew);
  assert.equal(curlew.eggs, 2);
  const martin = put(me, "grassland", "Sand Martin"); fire(me, martin);
  assert.equal(martin.tuck, 3);
  const gros = put(me, "forest", "Pine Grosbeak", { cache: 1 }); fire(me, gros); fire(me, gros);
  assert.equal(gros.cache, 3, "1 is fewer than 2, 3 is not");
  const kiwi = put(me, "forest", "Great Spotted Kiwi"); fire(me, kiwi);
  assert.equal(kiwi.cache, 2);
});

test("action cubes of another player: Dunnock lays, Willow Warbler tucks from the deck, Hooded Crow from hand", () => {
  const { me, you, say, put, fire, ask } = table();
  you.cubes.grassland = 3; you.cubes.forest = 2;
  const dun = put(me, "forest", "Dunnock"), willow = put(me, "forest", "Willow Warbler"), crow = put(me, "grassland", "Hooded Crow");
  fire(me, dun); fire(me, willow);
  assert.deepEqual([dun.eggs, willow.tuck], [3, 2]);
  me.hand = [id("Killdeer"), id("Emu")];
  fire(me, crow);
  assert.deepEqual([ask().k, ask().left], ["tuck", 3]);
  say(me, { type: "tuck", card: id("Emu") }); say(me, { type: "tuck", card: id("Killdeer") });
  assert.deepEqual([crow.tuck, ask().k, ask().n], [2, "cards", 2], "out of cards after 2: draw 2");
  const solo = table(1);
  const d2 = solo.put(solo.me, "forest", "Dunnock"); solo.fire(solo.me, d2);
  assert.equal(d2.eggs, 0);
});

test("Ruff draws only after it stops tucking", () => {
  const { me, say, put, fire, ask } = table(); me.hand = [id("Killdeer"), id("Emu")];
  const ruff = put(me, "wetland", "Ruff"); fire(me, ruff);
  say(me, { type: "tuck", card: id("Emu") });
  assert.equal(me.hand.length, 1, "nothing drawn yet");
  say(me, { type: "skip" });
  assert.deepEqual([ruff.tuck, ask().k, ask().n], [1, "cards", 1]);
  const t = table(); t.fire(t.me, t.put(t.me, "wetland", "Ruff"));
  assert.equal(t.s.q.length, 0, "an empty hand tucks nothing");
});

test("birdfeeder resets at round end: Honey Buzzard, Mountain Quail, Blue-Winged Teal, Tufted Puffin", () => {
  const { s, me, say, put, fire, ask } = table();
  fire(me, put(me, "forest", "European Honey Buzzard"), always("w/s"));
  assert.deepEqual([me.food.w, s.feeder.length], [5, 0], "the insect or seed face counts as insect");
  const quail = put(me, "grassland", "Mountain Quail"); fire(me, quail, always("b/n"));
  assert.deepEqual(ask().opts.map((o) => o.v), ["b/n"]);
  say(me, { type: "pick", v: "b/n" });
  assert.deepEqual([quail.eggs, s.feeder.length], [5, 0]);
  const teal = put(me, "wetland", "Blue-Winged Teal"); me.hand = [id("Wild Turkey")];
  fire(me, teal, always("f"));
  assert.equal(s.q.length, 0, "no seed showing, no cards");
  fire(me, teal, always("s/n"));
  assert.deepEqual([ask().k, ask().n], ["cards", 5]);
  for (let k = 0; k < 5; k++) say(me, { type: "draw", from: "deck" });
  assert.deepEqual([ask().k, ask().only.length], ["tuck", 5]);
  assert.throws(() => say(me, { type: "tuck", card: id("Wild Turkey") }), /lit cards/);
  say(me, { type: "tuck", card: me.hand[1] }); say(me, { type: "tuck", card: me.hand[1] }); say(me, { type: "skip" });
  assert.deepEqual([teal.tuck, me.hand.length], [2, 4]);
  const puffin = put(me, "wetland", "Tufted Puffin");
  s.feeder = ["w", "w"]; fire(me, puffin, always("f"));
  assert.equal(puffin.cache, 9, "3 dice outside, rolled 3 times");
  s.feeder = ["w", "w", "w", "w", "w"]; fire(me, puffin, always("f"));
  assert.equal(puffin.cache, 9, "no dice outside the feeder");
});

test("Chinese Copper Pheasant lays in each filled column only", () => {
  const { me, say, put, fire, ask } = table();
  const pheasant = put(me, "forest", "Chinese Copper Pheasant"); put(me, "forest", "Mourning Dove");
  const dove = put(me, "grassland", "Mourning Dove"); put(me, "wetland", "Trumpeter Swan");
  fire(me, pheasant);
  assert.deepEqual([ask().k, ask().only], ["layOn", [["forest", 0], ["grassland", 0], ["wetland", 0]]]);
  assert.throws(() => say(me, { type: "egg", hab: "forest", i: 1 }));
  say(me, { type: "egg", hab: "grassland", i: 0 });
  assert.deepEqual([dove.eggs, ask().k], [1, undefined], "the second column is not filled");
});

test("Pacific Sea-Eagle and Tawny Owl cache for the food in the tucked card's cost", () => {
  const { me, say, put, fire } = table(); me.hand = [id("Atlantic Puffin"), id("Great Horned Owl"), id("Killdeer")];
  const eagle = put(me, "wetland", "Pacific Sea-Eagle"), owl = put(me, "forest", "Tawny Owl");
  fire(me, eagle); say(me, { type: "tuck", card: id("Atlantic Puffin") });
  fire(me, owl); say(me, { type: "tuck", card: id("Great Horned Owl") });
  assert.deepEqual([eagle.cache, eagle.tuck, owl.cache], [3, 1, 3]);
  fire(me, owl); say(me, { type: "tuck", card: id("Killdeer") });
  assert.deepEqual([owl.cache, owl.tuck], [3, 2], "no mouse in that cost");
});

test("Greater Snow Goose moves up to 4 eggs, one at a time, to other birds with room", () => {
  const { me, say, put, fire, ask } = table();
  const goose = put(me, "wetland", "Greater Snow Goose"), dove = put(me, "forest", "Mourning Dove", { eggs: 5 }), swan = put(me, "wetland", "Trumpeter Swan");
  fire(me, goose);
  assert.deepEqual(ask().only, [["forest", 0]]);
  say(me, { type: "egg", hab: "forest", i: 0 });
  assert.deepEqual(ask().only, [["wetland", 0], ["wetland", 1]], "not back onto the same bird");
  say(me, { type: "egg", hab: "wetland", i: 1 });
  say(me, { type: "egg", hab: "forest", i: 0 }); say(me, { type: "egg", hab: "wetland", i: 1 });
  say(me, { type: "egg", hab: "forest", i: 0 });
  assert.deepEqual(ask().only, [["wetland", 0]], "the Swan is full");
  say(me, { type: "egg", hab: "wetland", i: 0 });
  say(me, { type: "skip" });
  assert.deepEqual([dove.eggs, swan.eggs, goose.eggs], [2, 2, 1]);
  fire(me, goose);
  for (let k = 0; k < 4; k++) { say(me, { type: "egg", hab: ask().only[0][0], i: ask().only[0][1] }); say(me, { type: "egg", hab: ask().only.at(-1)[0], i: ask().only.at(-1)[1] }); }
  assert.equal(ask().k, undefined, "4 moves and it is over");
});

test("Common Snipe draws per kind of action used and keeps or tucks one card", () => {
  const { s, me, say, put, fire, ask } = table(); me.cubes.forest = 2; me.cubes.play = 1;
  const snipe = put(me, "wetland", "Common Snipe"); fire(me, snipe);
  assert.deepEqual([ask().opts.length, me.hand.length], [2, 0]);
  const [a, b] = ask().opts.map((o) => o.v);
  say(me, { type: "pick", v: a }); say(me, { type: "pick", v: "tuck" });
  assert.deepEqual([snipe.tuck, me.hand, s.discard.at(-1)], [1, [], b]);
  fire(me, snipe); const c = ask().opts[1].v;
  say(me, { type: "pick", v: c }); say(me, { type: "pick", v: "keep" });
  assert.deepEqual([snipe.tuck, me.hand], [1, [c]]);
  me.cubes.forest = 0; me.cubes.play = 0; fire(me, snipe);
  assert.equal(s.q.length, 0);
});

test("food for eggs and food for dice: European Stonechat, Stubble Quail, Western Jackdaw", () => {
  const { s, me, say, put, fire, ask } = table(); me.food = { ...none(), w: 1, s: 1, f: 5 };
  const chat = put(me, "grassland", "European Stonechat"); fire(me, chat);
  assert.throws(() => say(me, { type: "food", f: "f" }), /foods asked for/);
  say(me, { type: "food", f: "w" }); say(me, { type: "food", f: "s" });
  assert.deepEqual([chat.eggs, s.q.length, me.food.f], [2, 0, 5], "it stops when no insect, seed or berry is left");
  const quail = put(me, "grassland", "Stubble Quail", { eggs: 5 }); fire(me, quail);
  say(me, { type: "food", f: "f" });
  assert.deepEqual([quail.eggs, s.q.length], [6, 0], "full: no more food is taken");
  const jack = put(me, "forest", "Western Jackdaw"); s.feeder = ["m", "m", "m"]; fire(me, jack);
  say(me, { type: "food", f: "f" }); say(me, { type: "food", f: "f" }); say(me, { type: "skip" });
  assert.deepEqual([jack.cache, ask().k, ask().n], [2, "food", 2]);
  say(me, { type: "die", i: 0 }); say(me, { type: "die", i: 0 });
  assert.deepEqual([me.food.m, me.food.f], [2, 2]);
});

/* ---------------- when played ---------------- */
test("American Oystercatcher: each player takes a card in turn and the owner gets the last", () => {
  const { s, me, you, say, put, fire, ask, idx } = table();
  s.deck.push(id("Killdeer"), id("Emu"), id("Wild Turkey"));
  fire(me, put(me, "wetland", "American Oystercatcher"));
  assert.deepEqual([ask().p, ask().opts.map((o) => o.v)], [idx(me), [id("Wild Turkey"), id("Emu"), id("Killdeer")]]);
  say(me, { type: "pick", v: id("Emu") });
  assert.equal(ask().p, idx(you));
  say(you, { type: "pick", v: id("Killdeer") });
  assert.deepEqual([me.hand, you.hand], [[id("Emu"), id("Wild Turkey")], [id("Killdeer")]]);
});

test("Variable Oystercatcher deals from the discard pile, however small", () => {
  const { s, me, you, say, put, fire } = table();
  const oyster = put(me, "wetland", "Variable Oystercatcher");
  s.discard = []; fire(me, oyster);
  assert.equal(s.q.length, 0);
  s.discard = [id("Killdeer"), id("Emu")]; fire(me, oyster);
  say(me, { type: "pick", v: id("Emu") });
  assert.deepEqual([me.hand, you.hand, s.discard], [[id("Emu")], [id("Killdeer")], []]);
});

test("Brant takes the whole tray, which refills when the turn ends", () => {
  const { s, me, play } = table(); me.food = lots();
  const tray = [...s.tray];
  play(me, "Brant", "wetland");
  assert.deepEqual([me.hand, s.tray.length], [tray, 3]);
});

test("Blyth's Hornbill, Manx Shearwater, Pyrrhuloxia and Spotted Shag tuck", () => {
  const { s, me, say, put, fire, ask } = table();
  const horn = put(me, "forest", "Blyth's Hornbill"); const tit = put(me, "forest", "Coal Tit", { eggs: 2 }); put(me, "forest", "Mourning Dove", { eggs: 3 });
  fire(me, horn);
  assert.deepEqual(ask().only, [["forest", 1]], "only cavity nests with eggs");
  say(me, { type: "egg", hab: "forest", i: 1 });
  assert.deepEqual([tit.eggs, horn.tuck], [0, 4]);
  const manx = put(me, "wetland", "Manx Shearwater"); put(me, "grassland", "Garden Warbler"); fire(me, manx);
  assert.equal(manx.tuck, 2, "itself and the Garden Warbler have an any nest");
  const pyr = put(me, "grassland", "Pyrrhuloxia"); fire(me, pyr, always("w/s"));
  assert.deepEqual([me.food.s, pyr.tuck, s.feeder.length], [5, 0, 0]);
  fire(me, pyr, always("m"));
  assert.deepEqual([me.food.s, pyr.tuck], [5, 5]);
  me.hand = [id("Killdeer"), id("Emu")]; const shag = put(me, "wetland", "Spotted Shag"); fire(me, shag);
  say(me, { type: "tuck", card: id("Emu") }); say(me, { type: "tuck", card: id("Killdeer") });
  assert.deepEqual([shag.tuck, s.q.length], [2, 0]);
});

test("Indian Paradise Flycatcher: everyone gains, lays and draws, and the owner may repeat it", () => {
  const { s, me, you, say, put, fire, ask, idx } = table();
  put(you, "forest", "Mourning Dove"); const fly = put(me, "forest", "Indian Paradise Flycatcher");
  fire(me, fly);
  for (let round = 0; round < 2; round++) {
    say(me, { type: "food", f: "m" }); say(me, { type: "egg", hab: "forest", i: 0 });
    assert.equal(ask().p, idx(you));
    say(you, { type: "food", f: "f" }); say(you, { type: "egg", hab: "forest", i: 0 });
    if (!round) { assert.equal(ask().fx, "xAgain"); say(me, { type: "pick", v: "again" }); }
  }
  assert.deepEqual([me.food.m, you.food.f, fly.eggs, me.hand.length, you.hand.length, s.q.length], [2, 2, 2, 2, 2, 0]);
});

test("Eurasian Siskin: players who give a food lay 2 eggs; fewer than 3 gifts also tucks 2", () => {
  const { s, me, you, third, say, put, fire, ask, idx } = table(3);
  you.food.b = 1; third.food.f = 1; const dove = put(you, "forest", "Mourning Dove");
  const siskin = put(me, "forest", "Eurasian Siskin"); fire(me, siskin);
  assert.equal(ask().p, idx(you));
  say(you, { type: "food", f: "b" });
  say(you, { type: "egg", hab: "forest", i: 0 }); say(you, { type: "egg", hab: "forest", i: 0 });
  assert.equal(ask().p, idx(third));
  say(third, { type: "skip" });
  assert.deepEqual([dove.eggs, me.food.b, third.food.f, siskin.tuck, s.q.length], [2, 1, 1, 2, 0]);
});

test("Marsh Tit copies the food kinds of the player on the right, House Martin of the left", () => {
  const { s, me, you, third, put, fire } = table(3);
  you.food = { ...none(), w: 2, f: 1 }; third.food = { ...none(), m: 3 };
  fire(me, put(me, "forest", "Western House Martin"));
  assert.deepEqual(me.food, { ...none(), w: 1, f: 1 }, "the next seat is on the left");
  fire(me, put(me, "forest", "Marsh Tit"));
  assert.equal(me.food.m, 1);
  const solo = table(1);
  solo.fire(solo.me, solo.put(solo.me, "forest", "Marsh Tit"));
  assert.equal(foodOf(solo.me), 0);
});

test("Virginia Rail discards any cards, draws as many, plus 1", () => {
  const { me, say, put, fire, ask } = table(); me.hand = [id("Killdeer"), id("Emu"), id("Wild Turkey")];
  const rail = put(me, "wetland", "Virginia Rail"); fire(me, rail);
  say(me, { type: "card", card: id("Emu") }); say(me, { type: "card", card: id("Killdeer") }); say(me, { type: "skip" });
  assert.deepEqual([ask().k, ask().n, me.hand.length], ["cards", 3, 1]);
  me.hand = []; me.board.wetland.length = 0; const t = table();
  t.fire(t.me, t.put(t.me, "wetland", "Virginia Rail"));
  assert.deepEqual([t.ask().k, t.ask().n], ["cards", 1], "an empty hand still draws 1");
});

test("eggs for many birds: Dartford Warbler, White-Breasted Woodswallow", () => {
  const { me, you, put, fire } = table();
  const cup = put(you, "forest", "American Redstart"), any = put(you, "forest", "Hermit Thrush", { eggs: 2 }), ground = put(you, "wetland", "Trumpeter Swan");
  const dart = put(me, "grassland", "Dartford Warbler"); fire(me, dart);
  assert.deepEqual([dart.eggs, cup.eggs, any.eggs, ground.eggs], [1, 1, 2, 0], "cup nests, and any nests with room");
  const swallow = put(me, "grassland", "White-Breasted Woodswallow"); fire(me, swallow);
  assert.deepEqual([dart.eggs, swallow.eggs], [2, 1]);
});

/* ---------------- game end, the rest ---------------- */
test("game-end eggs: Pacific Black Duck, Splendid Fairywren, Eurasian Blackcap, Iberian Magpie, American Cliff Swallow", () => {
  const { me, put, fire } = table();
  const duck = put(me, "wetland", "Pacific Black Duck"), swan = put(me, "wetland", "Trumpeter Swan", { eggs: 2 }); put(me, "wetland", "Emu", { eggs: 3 });
  fire(me, duck);
  assert.equal(duck.eggs, 2, "5 eggs in the wetland");
  const wren = put(me, "forest", "Splendid Fairywren"), emu = me.board.wetland[2]; fire(me, wren);
  assert.deepEqual([wren.eggs, emu.eggs, swan.eggs], [1, 4, 2], "under 30 cm, and the flightless Emu");
  const cap = put(me, "forest", "Eurasian Blackcap"); fire(me, cap);
  assert.deepEqual([cap.eggs, emu.eggs, wren.eggs], [1, 5, 1], "berry eaters only");
  const magpie = put(me, "grassland", "Iberian Magpie"); const kite = put(me, "grassland", "Red Kite"); fire(me, magpie);
  assert.deepEqual([kite.eggs, wren.eggs, duck.eggs], [2, 3, 2], "next to it: the platform Kite and the any-nest Fairywren above");
  const cliff = put(me, "grassland", "American Cliff Swallow"); fire(me, cliff);
  assert.deepEqual([cliff.eggs, magpie.eggs, emu.eggs, duck.eggs], [1, 1, 6, 2], "its row and its column, itself included");
});

test("game-end tucks and caches: Australasian Pipit, Pinktail, Common Murre, Varied Thrush, Crested Tit, Yellowhead", () => {
  const { me, put, fire } = table();
  const pipit = put(me, "grassland", "Australasian Pipit"), pink = put(me, "grassland", "Pinktail");
  fire(me, pipit); fire(me, pink);
  assert.deepEqual([pipit.tuck, pink.tuck], [1, 3], "one each from the Pipit, then one per flocking bird");
  const murre = put(me, "wetland", "Common Murre"); put(me, "wetland", "Trumpeter Swan"); put(me, "forest", "Varied Thrush");
  fire(me, murre);
  assert.equal(murre.tuck, 3, "the Swan in its row, the Pipit and the Thrush in its column");
  const thrush = me.board.forest[0]; put(me, "forest", "Pygmy Nuthatch"); put(me, "forest", "Great Horned Owl"); fire(me, thrush);
  assert.equal(thrush.cache, 2, "itself and the Nuthatch eat insects or berries");
  const tit = put(me, "forest", "Crested Tit"); me.food = { ...none(), w: 1, s: 1, f: 1, b: 1 }; fire(me, tit);
  assert.equal(tit.cache, 0, "4 kinds");
  me.food.m = 2; fire(me, tit);
  assert.equal(tit.cache, 4);
  const head = put(me, "forest", "Yellowhead"); fire(me, head, always("w"));
  assert.equal(head.cache, 10);
});

test("Marsh Warbler copies a game-end power from its own mat or a neighbour's", () => {
  const { me, you, say, put, fire, ask } = table();
  put(you, "grassland", "Crested Pigeon"); put(me, "wetland", "Spotless Crake"); put(me, "forest", "Western Yellow Wagtail");
  const warbler = put(me, "wetland", "Marsh Warbler"); me.food.s = 3;
  fire(me, warbler);
  assert.deepEqual(ask().opts.map((o) => o.label), ["Spotless Crake", `Crested Pigeon (${you.name})`], "the Wagtail's power cannot be copied");
  say(me, { type: "pick", v: ask().opts[1].v });
  assert.deepEqual([warbler.cache, me.food.s], [3, 0], "the Pigeon's power, with my own seed");
});

test("Yellow-Billed Magpie runs each brown hunt and caches for the ones that succeed", () => {
  const { s, me, put, fire } = table();
  const magpie = put(me, "forest", "Yellow-Billed Magpie"), kestrel = put(me, "grassland", "American Kestrel"), owl = put(me, "forest", "Great Horned Owl");
  s.feeder = ["w", "w"]; s.deck.push(id("Trumpeter Swan"));
  fire(me, magpie, always("m"));
  assert.deepEqual([kestrel.cache, owl.tuck, magpie.cache], [1, 0, 1], "the Kestrel caught a mouse; the Owl's swan was too big");
});
