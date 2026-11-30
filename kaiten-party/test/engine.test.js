import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, scoreRound, scoreDesserts, handSize, dessertsFor, waitingOn, result } from "../src/engine.js";
import { CARDS, TYPES, PRESETS, menuProblem } from "../public/cards.js";

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const ids = (prefix, n) => Object.keys(CARDS).filter((id) => id.startsWith(prefix + "#") || id.startsWith(prefix + ".")).slice(0, n);
const one = (id) => (CARDS[id] ? id : Object.keys(CARDS).find((k) => k.startsWith(id + "#")));
const entries = (list, turn = 1) => list.map((x) => (typeof x === "string" ? { id: one(x), turn } : x));
// A scoring table: each argument is one player's tray (card ids), all on menu `menu`.
function tableOf(menu, ...trays) {
  return { opts: { menu, gentle: false }, players: trays.map((t, i) => ({ id: "p" + i, tray: entries(t), ura: 0, desserts: [] })), uraPlace: 0, events: [], seq: 0 };
}
const pts = (s, k) => scoreRound(s).map((r) => r.parts[k] ?? 0);
function room(n, opts = {}, seed = 7) {
  const s = createRoom("ABCD", "P0", "id0");
  act(s, "id0", { type: "opts", opts });
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "start" }, seeded(seed));
  return s;
}
// Every seat plays its first legal dish until the meal ends; the host serves each new round.
function autoplay(s, rng = seeded(3)) {
  for (let guard = 0; s.phase !== "over" && guard < 5000; guard++) {
    if (s.phase === "scored") { act(s, "id0", { type: "next" }, rng); continue; }
    if (s.phase === "menu") { const p = s.players[s.menu.pi]; act(s, p.id, { type: "menuPick", card: s.menu.drawn.find((c) => CARDS[c].type !== "menu") }, rng); continue; }
    for (const p of s.players) {
      if (s.phase !== "choose" || p.choice) continue;
      const c = p.hand[Math.floor(rng() * p.hand.length)];
      const a = { type: "choose", card: c, copy: p.tray[0]?.id, flips: p.tray.filter((e) => e.turn < s.turn).slice(0, 1).map((e) => e.id) };
      const chop = p.tray.find((e) => e.turn < s.turn && CARDS[e.copy ?? e.id].type === "chopsticks" && !e.flipped);
      if (chop && p.hand.length > 1 && rng() < 0.5) a.chop = { card: p.hand.find((x) => x !== c) };
      else if (p.tray.some((e) => e.turn < s.turn && CARDS[e.copy ?? e.id].type === "spoon" && !e.flipped) && rng() < 0.5) a.spoon = s.opts.menu[Math.floor(rng() * 8)];
      act(s, p.id, a, rng);
    }
  }
  return s;
}

test("catalog: 12 nigiri, 12 of each roll, 8 of each appetizer, 3 of each special, 15 of each dessert", () => {
  const count = (t) => Object.values(CARDS).filter((c) => c.type === t).length;
  for (const [t, def] of Object.entries(TYPES)) assert.equal(count(t), { nigiri: 12, roll: 12, appetizer: 8, special: 3, dessert: 15 }[def.cat], t);
  assert.deepEqual(["chopsticks", "spoon", "menu", "takeout"].map((t) => Object.values(CARDS).filter((c) => c.type === t).map((c) => c.num)), [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12]]);
});

test("menus: every printed menu is valid, and player-count limits apply unless waived", () => {
  for (const p of Object.values(PRESETS)) assert.equal(menuProblem(p.types, 4), null, p.name);
  assert.match(menuProblem(PRESETS.points.types, 2), /Edamame/);
  assert.match(menuProblem(PRESETS.sampler.types, 7), /Menu/);
  assert.equal(menuProblem(PRESETS.sampler.types, 7, true), null);
  assert.match(menuProblem(["nigiri", "maki", "tofu", "eel", "miso", "sashimi", "tea", "pudding"], 4), /appetizers/);
});

test("setup: hand sizes 10/9/8/7 and dessert cards per round by player count", () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(handSize), [10, 10, 9, 9, 8, 8, 7]);
  assert.deepEqual([1, 2, 3].map((r) => dessertsFor(4, r)), [5, 3, 2]);
  assert.deepEqual([1, 2, 3].map((r) => dessertsFor(6, r)), [7, 5, 3]);
  const s = room(4);
  assert.ok(s.players.every((p) => p.hand.length === 9));
  assert.equal(s.deck.length + 36, 54 + 5);
});

test("nigiri: egg 1, salmon 2, squid 3, tripled on wasabi", () => {
  const s = tableOf(PRESETS.first.types, [{ id: "wasabi#1", turn: 1, nigiri: "nigiri.squid#1" }, { id: "nigiri.squid#1", turn: 2 }, { id: "nigiri.egg#1", turn: 3 }, { id: "nigiri.salmon#1", turn: 4 }]);
  assert.deepEqual(pts(s, "nigiri"), [9 + 1 + 2]);
});

test("maki: most 6, second 3, ties score in full; 6+ players add third place", () => {
  const s = tableOf(PRESETS.classic.types, ["maki.3#1", "maki.2#1"], ["maki.3#2", "maki.2#2"], ["maki.3#3"], ["maki.1#1"], []);
  assert.deepEqual(pts(s, "maki"), [6, 6, 3, 0, 0]);
  const six = tableOf(PRESETS.banquet.types, ["maki.3#1"], ["maki.2#1"], ["maki.1#1"], [], [], []);
  assert.deepEqual(pts(six, "maki"), [6, 4, 2, 0, 0, 0]);
});

test("temaki: most 4, fewest (including none) -4, no loss with 2 players", () => {
  const s = tableOf(PRESETS.sampler.types, ids("temaki", 3), ids("temaki", 5).slice(3), [], []);
  assert.deepEqual(pts(s, "temaki"), [4, 0, -4, -4]);
  assert.deepEqual(pts(tableOf(PRESETS.sampler.types, ids("temaki", 1), []), "temaki"), [4, 0]);
});

test("appetizers: dumplings, eel, onigiri sets, sashimi, tempura, tofu, miso", () => {
  const menu = PRESETS.first.types;
  assert.deepEqual(pts(tableOf(menu, ids("dumpling", 1), ids("dumpling", 3), ids("dumpling", 6)), "dumpling"), [1, 6, 15]);
  assert.deepEqual(pts(tableOf(menu, ids("eel", 1), ids("eel", 3)), "eel"), [-3, 7]);
  assert.deepEqual(pts(tableOf(menu, ["onigiri.circle#1", "onigiri.triangle#1", "onigiri.square#1", "onigiri.square#2"]), "onigiri"), [10]);
  assert.deepEqual(pts(tableOf(menu, ids("sashimi", 5), ids("sashimi", 6)), "sashimi"), [10, 20]);
  assert.deepEqual(pts(tableOf(menu, ids("tempura", 3)), "tempura"), [5]);
  assert.deepEqual(pts(tableOf(menu, ids("tofu", 1), ids("tofu", 2), ids("tofu", 3)), "tofu"), [2, 6, 0]);
  assert.deepEqual(pts(tableOf(menu, ids("miso", 2)), "miso"), [6]);
});

test("edamame: 1 per opponent with edamame for each one, at most 4 each", () => {
  const s = tableOf(PRESETS.points.types, ids("edamame", 3), ids("edamame", 5).slice(3), ids("edamame", 6).slice(5), []);
  assert.deepEqual(pts(s, "edamame"), [6, 4, 2, 0]);
});

test("tea, soy sauce and takeout: colour sets, most colours, flipped cards worth 2", () => {
  const s = tableOf(PRESETS.cutthroat.types, [{ id: "wasabi#1", turn: 1 }, { id: "nigiri.squid#1", turn: 1 }, { id: "nigiri.salmon#1", turn: 2 }, { id: "nigiri.salmon#2", turn: 2 }, { id: "tea#1", turn: 3 }, { id: "tofu#1", turn: 4, flipped: true }]);
  assert.deepEqual(pts(s, "tea"), [4]);
  assert.deepEqual(pts(s, "flipped"), [2]);
  const soy = tableOf(PRESETS.cutthroat.types, ["soy#1", "tofu#1", "eel#1"], ["soy#2", "tofu#2", "eel#2"], ["tofu#3"]);
  assert.deepEqual(pts(soy, "soy"), [4, 4, 0]);
});

test("desserts: pudding most/fewest, green tea sets of 4, fruit per type", () => {
  const d = (menu, ...lists) => { const s = tableOf(menu, ...lists.map(() => [])); s.players.forEach((p, i) => { p.desserts = entries(lists[i]); }); return scoreDesserts(s); };
  assert.deepEqual(d(PRESETS.classic.types, ids("pudding", 4), ids("pudding", 6).slice(4), ids("pudding", 7).slice(6), []), [6, 0, 0, -6]);
  assert.deepEqual(d(PRESETS.first.types, ids("greentea", 9)), [24]);
  assert.deepEqual(d(PRESETS.master.types, ["fruit.oo#1", "fruit.pp#1", "fruit.pp#2"]), [-2 + 1 + 6]);
});

test("gentle scoring removes every penalty", () => {
  const s = tableOf(PRESETS.cutthroat.types, ids("eel", 1), ids("temaki", 2), []);
  s.opts.gentle = true;
  const r = scoreRound(s);
  assert.ok(r.every((x) => Object.values(x.parts).every((v) => v >= 0)));
});

test("a turn: two miso soups on one turn are both discarded, one alone stays", () => {
  const s = room(3, { preset: "first" });
  const [a, b, c] = s.players;
  a.hand[0] = "miso#1"; b.hand[0] = "miso#2"; c.hand[0] = "tempura#8";
  for (const p of s.players) act(s, p.id, { type: "choose", card: p.hand[0] });
  assert.equal(s.players.flatMap((p) => p.tray).filter((e) => e.id.startsWith("miso")).length, 0);
  assert.equal(s.turn, 2);
  assert.ok(s.players.every((p) => p.hand.length === 9), "hands passed on");
});

test("special order copies a dish already played; with nothing to copy it is discarded", () => {
  const s = room(2, { preset: "dinner" });
  const [a, b] = s.players;
  a.hand[0] = "special#1"; b.hand[0] = "tofu#8";
  act(s, a.id, { type: "choose", card: "special#1" }); act(s, b.id, { type: "choose", card: "tofu#8" });
  assert.equal(a.tray.length, 0, "nothing to copy");
  a.hand[0] = "tofu#1"; b.hand[0] = "tofu#2";
  act(s, a.id, { type: "choose", card: "tofu#1" }); act(s, b.id, { type: "choose", card: "tofu#2" });
  a.hand[0] = "special#2"; b.hand[0] = "tofu#3";
  act(s, a.id, { type: "choose", card: "special#2", copy: "tofu#1" }); act(s, b.id, { type: "choose", card: "tofu#3" });
  assert.equal(a.tray.filter((e) => (e.copy ?? e.id).startsWith("tofu")).length, 2);
  assert.equal(scoreRound(s)[0].parts.tofu, 6);
});

test("chopsticks: a later turn takes two dishes and the chopsticks go back into the hand", () => {
  const s = room(2, { preset: "classic" });
  const [a, b] = s.players;
  a.hand[0] = "chopsticks.1#1";
  act(s, a.id, { type: "choose", card: "chopsticks.1#1" }); act(s, b.id, { type: "choose", card: b.hand[0] });
  assert.throws(() => act(s, a.id, { type: "choose", card: a.hand[0], chop: { card: a.hand[0] } }), /second, different/);
  const [x, y] = a.hand;
  act(s, a.id, { type: "choose", card: x, chop: { card: y } }); act(s, b.id, { type: "choose", card: b.hand[0] });
  assert.deepEqual(a.tray.map((e) => e.id).sort(), [x, y].sort());
  assert.ok(s.players.some((p) => p.hand.includes("chopsticks.1#1")), "chopsticks passed on in a hand");
  assert.equal(a.hand.length, b.hand.length);
});

test("spoon: the first player to the left holding the named dish gives it and takes the spoon", () => {
  const s = room(3, { preset: "master" });
  const [a, b, c] = s.players;
  a.hand[0] = "spoon.4#1";
  for (const p of s.players) act(s, p.id, { type: "choose", card: p.hand[0] });
  const giver = s.players[2].hand.includes("tofu#1") ? null : s.players[2];
  s.players[1].hand[0] = "tofu#1";
  s.players[2].hand = s.players[2].hand.filter((id) => !id.startsWith("tofu"));
  for (const p of s.players) act(s, p.id, p === a ? { type: "choose", card: p.hand[0], spoon: "tofu" } : { type: "choose", card: p.hand.find((id) => id !== "tofu#1") });
  assert.ok(a.tray.some((e) => e.id === "tofu#1"), "took the tofu");
  assert.ok(s.players.some((p) => p.hand.includes("spoon.4#1")), "the spoon went to the giver's hand and passed on");
  void giver;
});

test("menu: its owner draws 4, plays one, and the rest go back into the deck", () => {
  const s = room(3, { preset: "sampler" });
  const [a] = s.players;
  a.hand[0] = "menu.7#1";
  const deckBefore = s.deck.length;
  for (const p of s.players) act(s, p.id, { type: "choose", card: p.hand[0] });
  assert.equal(s.phase, "menu");
  assert.deepEqual(waitingOn(s), [a.id]);
  assert.equal(view(s, "id1").menu.drawn, null, "others cannot see the draw");
  const pick = s.menu.drawn.find((c) => CARDS[c].type !== "menu");
  act(s, a.id, { type: "menuPick", card: pick });
  assert.equal(s.phase, "choose");
  assert.ok(a.tray.some((e) => e.id === pick));
  assert.equal(s.deck.length, deckBefore - 1);
});

test("uramaki: first to 10 icons scores 8 at once; leftovers take the next place at round end", () => {
  const s = tableOf(PRESETS.points.types, ["uramaki.5#1", "uramaki.5#2"], ["uramaki.4#1"], []);
  const r = scoreRound(s);
  assert.deepEqual(r.map((x) => x.parts.uramaki ?? 0), [8, 0, 0], "with nobody scored yet, the most icons takes 8 at round end");
  const live = room(3, { preset: "points" });
  const [a, b] = live.players;
  a.tray = entries(["uramaki.5#1"], 0); b.tray = entries(["uramaki.4#1"], 0);
  a.hand[0] = "uramaki.5#2"; b.hand[0] = "uramaki.3#1";
  for (const p of live.players) act(live, p.id, { type: "choose", card: p.hand[0] });
  assert.equal(a.ura, 8);
  assert.equal(a.tray.filter((e) => e.id.startsWith("uramaki")).length, 0, "scored uramaki are discarded");
  assert.equal(live.uraPlace, 1);
});

test("full meals on every printed menu, 2 to 8 diners, end with a ranked winner", () => {
  const counts = { first: 2, classic: 5, sampler: 6, master: 4, points: 3, cutthroat: 8, banquet: 7, dinner: 2 };
  for (const [preset, n] of Object.entries(counts)) {
    const s = autoplay(room(n, { preset }, n * 11));
    assert.equal(s.phase, "over", preset);
    assert.equal(s.round, 3);
    assert.ok(s.winners.length >= 1);
    assert.equal(s.summary.players.length, n);
    for (const [i, p] of s.players.entries()) {
      assert.equal(p.hand.length, 0);
      assert.equal(view(s, s.players[(i + 1) % n].id).players[i].hand, null, "hands stay private");
    }
  }
});

test("house rules: 2 or 4 rounds, alternating pass, hidden scores", () => {
  const s = autoplay(room(3, { preset: "first", rounds: 4, pass: "alternate", hideScores: true }));
  assert.equal(s.round, 4);
  const mid = room(3, { preset: "first", hideScores: true });
  assert.equal(view(mid, "id0").players[1].score, null);
  assert.equal(view(mid, "id0").players[0].score, 0);
  const two = autoplay(room(2, { preset: "dinner", rounds: 2 }));
  assert.equal(two.round, 2);
});

test("rematch returns to the lobby with the same menu", () => {
  const s = autoplay(room(2, { preset: "classic" }));
  act(s, "id0", { type: "rematch" });
  assert.equal(s.phase, "lobby");
  assert.equal(s.opts.preset, "classic");
});

test("every player count is dealt its full hand each round: 2-3 get 10, 4-5 get 9, 6-7 get 8, 8 get 7", () => {
  const expected = { 2: 10, 3: 10, 4: 9, 5: 9, 6: 8, 7: 8, 8: 7 };
  for (const [n, size] of Object.entries(expected).map(([k, v]) => [+k, v])) {
    const s = room(n, { preset: "banquet", anyCount: true }, n * 3);
    const rng = seeded(n);
    for (let round = 1; round <= 3; round++) {
      assert.equal(s.round, round);
      assert.deepEqual(s.players.map((p) => p.hand.length), Array(n).fill(size), `${n} diners, round ${round}`);
      const dealt = s.players.flatMap((p) => p.hand);
      assert.equal(new Set(dealt).size, dealt.length, "no card dealt twice");
      while (s.phase === "choose" || s.phase === "menu") {
        if (s.phase === "menu") { act(s, s.players[s.menu.pi].id, { type: "menuPick", card: s.menu.drawn.find((c) => CARDS[c].type !== "menu") }, rng); continue; }
        for (const p of s.players) if (s.phase === "choose" && !p.choice) act(s, p.id, { type: "choose", card: p.hand[0], copy: p.tray[0]?.id }, rng);
      }
      if (s.phase === "scored") act(s, "id0", { type: "next" }, rng);
    }
    assert.equal(s.phase, "over");
  }
});

test("result is null mid-meal, then one side per diner with the winners first and the rest ranked by score", () => {
  const s = room(4, { preset: "classic" }, 21);
  assert.equal(result(s), null);
  for (const p of s.players) act(s, p.id, { type: "choose", card: p.hand[0] });
  assert.equal(result(s), null);
  autoplay(s);
  assert.equal(s.phase, "over");
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]).sort(), s.players.map((p) => p.id).sort());
  const seat = (x) => s.players.findIndex((p) => p.id === x.players[0]);
  assert.deepEqual(r.sides.filter((x) => x.place === 1).map(seat).sort(), [...s.winners].sort());
  for (const a of r.sides) for (const b of r.sides) if (s.players[seat(a)].score > s.players[seat(b)].score && a.place !== 1) assert.ok(a.place < b.place);
});
