import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createRoom, join, act, view, waitingOn, columns, result, GIFT_COUNT, SHOW_MS, PENALTY_LIMIT } from "../src/engine.js";

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ids = "abcdefgh".split("");
function table(n, settings = {}, seed = 1) {
  const s = createRoom("TEST", "P0", ids[0]), r = rng(seed);
  for (let i = 1; i < n; i++) join(s, "P" + i, ids[i]);
  act(s, ids[0], { type: "settings", ...settings }, r);
  act(s, ids[0], { type: "start" }, r);
  return { s, r, do: (who, a, now = 1e6) => act(s, ids[who], a, r, now) };
}
const lastEv = (s) => s.events.at(-1);
// Draws for whoever must draw and offers the card under its true name. Returns the offer.
function drawAndOffer(t, claim) {
  const who = t.s.turn.who;
  t.do(who, { type: "draw" }, 0);
  const g = t.s.turn.t === "show" ? t.s.turn.g : t.s.players[who].gifts[0].g;
  t.do(who, { type: "give", name: claim ?? g }, SHOW_MS);
  return { from: who, to: t.s.turn.to, g };
}
const cardCount = (s) => s.shop.length + s.players.reduce((n, p) => n + p.gifts.length + p.pile.length, 0) + (s.turn?.g != null ? 1 : 0);

test("setup: one face-up gift each, the rest is the shop, arrows split evenly", () => {
  const { s } = table(5);
  assert.equal(s.phase, "play");
  for (const p of s.players) assert.deepEqual(p.gifts.map((c) => c.up), [true]);
  assert.equal(s.shop.length, GIFT_COUNT - 5);
  assert.equal(new Set([...s.shop, ...s.players.flatMap((p) => p.gifts.map((c) => c.g))]).size, GIFT_COUNT);
  assert.equal(s.dirs.filter((d) => d === 1).length, GIFT_COUNT / 2);
  assert.equal(s.dirs.filter((d) => d === -1).length, GIFT_COUNT / 2);
  assert.deepEqual(s.turn, { t: "draw", who: s.starter });
});

test("the starting player is random", () => {
  const starters = new Set(Array.from({ length: 40 }, (_, k) => table(4, {}, k + 1).s.starter));
  assert.equal(starters.size, 4);
});

test("lobby: joining, limits, host-only options and start", () => {
  const s = createRoom("TEST", "Ann", "a");
  assert.throws(() => act(s, "a", { type: "start" }), /at least 2/);
  join(s, "Bo", "b");
  assert.throws(() => join(s, "ann", "x"), /taken/);
  assert.throws(() => act(s, "b", { type: "start" }), /host/);
  assert.throws(() => act(s, "b", { type: "settings", rounds: true }), /host/);
  act(s, "a", { type: "settings", rounds: true });
  assert.equal(s.settings.rounds, true);
  for (let i = 2; i < 8; i++) join(s, "P" + i, ids[i]);
  assert.throws(() => join(s, "Late", "z"), /full/);
  act(s, "a", { type: "kick", player: 7 });
  assert.equal(s.players.length, 7);
  assert.throws(() => act(s, "a", { type: "kick", player: 0 }), /another/);
  act(s, "a", { type: "start" });
  assert.throws(() => join(s, "Late", "z"), /in progress/);
  assert.throws(() => act(s, "a", { type: "settings", rounds: false }), /lobby/);
  assert.throws(() => act(s, "zzz", { type: "draw" }), /not at this table/);
});

test("draw: only the player whose turn it is; the card is shown before it can be given", () => {
  const t = table(4), who = t.s.turn.who, other = (who + 1) % 4, top = t.s.shop.at(-1);
  assert.throws(() => t.do(other, { type: "draw" }), /not your turn/);
  assert.throws(() => t.do(who, { type: "give", name: 0 }), /not your turn/);
  t.do(who, { type: "draw" }, 5000);
  assert.deepEqual(t.s.turn, { t: "show", who, g: top, readyAt: 5000 + SHOW_MS });
  assert.equal(t.s.shop.length, GIFT_COUNT - 5);
  assert.deepEqual({ ...lastEv(t.s), seq: 0 }, { seq: 0, t: "draw", who, g: top, dir: t.s.dirs[top], next: t.s.shop.at(-1), left: GIFT_COUNT - 5 });
  assert.throws(() => t.do(who, { type: "give", name: top }, 5000 + SHOW_MS - 1), /look first/);
  assert.throws(() => t.do(other, { type: "give", name: top }, 9e9), /not your turn/);
  for (const bad of [undefined, -1, GIFT_COUNT, 1.5, "3", null]) assert.throws(() => t.do(who, { type: "give", name: bad }, 9e9), /Pick a gift name/);
  t.do(who, { type: "give", name: top }, 5000 + SHOW_MS);
  assert.equal(t.s.turn.t, "offer");
  assert.equal(t.s.players[who].gifts.length, 1, "a shop gift is never kept by the drawer");
});

test("a gift goes to the neighbour its arrow points at", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const t = table(5, {}, seed), { from, to, g } = drawAndOffer(t);
    assert.equal(to, (from + t.s.dirs[g] + 5) % 5);
    assert.deepEqual({ ...lastEv(t.s), seq: 0 }, { seq: 0, t: "give", from, to, claim: g, src: "shop", dir: t.s.dirs[g], g });
  }
});

test("accept: the gift lands face down above the old one, and the old one must be given next", () => {
  const t = table(4), { from, to, g } = drawAndOffer(t), old = t.s.players[to].gifts[0].g;
  assert.throws(() => t.do(from, { type: "accept" }), /Nobody is offering/);
  assert.throws(() => t.do(to, { type: "draw" }), /not your turn/);
  t.do(to, { type: "accept" });
  assert.deepEqual(t.s.players[to].gifts, [{ g: old, up: true }, { g, up: false }]);
  assert.deepEqual(t.s.turn, { t: "give", who: to });
  assert.deepEqual({ ...lastEv(t.s), seq: 0 }, { seq: 0, t: "accept", who: to, from });
  t.do(to, { type: "give", name: old });
  const next = (to + t.s.dirs[old] + 4) % 4;
  assert.deepEqual(t.s.turn, { t: "offer", from: to, to: next, g: old, claim: old });
  assert.deepEqual(t.s.players[to].gifts, [{ g, up: false }]);
  assert.equal(lastEv(t.s).g, old, "a setup gift was face up when it left, so its face is public");
});

test("passing a face-down gift does not publish its face", () => {
  const t = table(3, { oneWay: true });
  let { to } = drawAndOffer(t);
  for (let k = 0; k < 4; k++) {
    t.do(to, { type: "accept" });
    const card = t.s.players[to].gifts[0];
    t.do(to, { type: "give", name: 7 });
    assert.equal("g" in lastEv(t.s), card.up, `pass ${k}`);
    to = t.s.turn.to;
  }
  assert.equal("g" in lastEv(t.s), false);
});

test("refuse a correctly named gift: the receiver takes the penalty and draws", () => {
  const t = table(4), { from, to, g } = drawAndOffer(t);
  assert.throws(() => t.do(from, { type: "refuse" }), /Nobody is offering/);
  t.do(to, { type: "refuse" });
  assert.deepEqual(t.s.players[to].pile, [g]);
  assert.deepEqual(t.s.players[from].pile, []);
  assert.deepEqual(t.s.turn, { t: "draw", who: to });
  assert.deepEqual({ ...lastEv(t.s), seq: 0 }, { seq: 0, t: "refuse", who: to, from, claim: g, g, loser: to, points: 1 });
  assert.equal(t.s.players[to].gifts.length, 1);
});

test("refuse a wrongly named gift: the giver takes the penalty and draws", () => {
  const t = table(4), top = t.s.shop.at(-1), { from, to, g } = drawAndOffer(t, (top + 1) % GIFT_COUNT);
  t.do(to, { type: "refuse" });
  assert.deepEqual(t.s.players[from].pile, [g]);
  assert.deepEqual(t.s.players[to].pile, []);
  assert.deepEqual(t.s.turn, { t: "draw", who: from });
  assert.equal(lastEv(t.s).loser, from);
});

test("the game ends when a player reaches 3 penalty points; the lowest score wins", () => {
  const t = table(3);
  const liar = t.s.turn.who;
  for (let k = 0; k < PENALTY_LIMIT; k++) { const { to } = drawAndOffer(t, ((k ? t.s.players[liar].gifts[0].g : t.s.shop.at(-1)) + 1) % GIFT_COUNT); t.do(to, { type: "refuse" }); }
  assert.equal(t.s.phase, "over");
  assert.equal(t.s.players[liar].total, PENALTY_LIMIT);
  const totals = t.s.players.map((p) => p.total), low = Math.min(...totals);
  assert.equal(Math.max(...totals), PENALTY_LIMIT);
  assert.deepEqual(t.s.result.winners, totals.flatMap((v, i) => (v === low ? [i] : [])));
  assert.equal(t.s.result.reason, "limit");
  assert.equal(t.s.turn, null);
  assert.equal(lastEv(t.s).t, "over");
  assert.ok(t.s.players.every((p) => p.gifts.every((c) => c.up)), "gifts are turned up once the round is over");
  assert.throws(() => t.do(0, { type: "draw" }), /No round/);
});

test("ties share the win", () => {
  const t = table(3);
  // Every refusal of a true claim costs the receiver; receivers differ, so two players stay level below the loser.
  while (t.s.phase === "play") { const { to } = drawAndOffer(t); t.do(to, { type: "refuse" }); }
  const totals = t.s.players.map((p) => p.total), low = Math.min(...totals);
  assert.deepEqual(t.s.result.winners, totals.flatMap((v, i) => (v === low ? [i] : [])));
  assert.ok(t.s.result.winners.length >= 1);
});

test("if the shop runs out the round ends and is scored as it stands", () => {
  const t = table(3);
  const { to } = drawAndOffer(t);
  t.s.shop.length = 0;
  t.do(to, { type: "refuse" });
  assert.equal(t.s.phase, "over");
  assert.equal(t.s.result.reason, "shop");
  assert.deepEqual(t.s.players.map((p) => p.total).sort(), [0, 0, 1]);
});

test("rounds mode: as many rounds as players, scores add up, the round's loser starts the next", () => {
  const t = table(3, { rounds: true });
  assert.equal(t.s.rounds, 3);
  for (let round = 1; round <= 3; round++) {
    assert.equal(t.s.round, round);
    while (t.s.phase === "play") { const { to } = drawAndOffer(t); t.do(to, { type: "refuse" }); }
    if (round < 3) {
      assert.equal(t.s.phase, "roundEnd");
      assert.deepEqual(t.s.result.winners, []);
      assert.throws(() => t.do((t.s.players.findIndex((p) => p.id === t.s.host) + 1) % 3, { type: "next" }), /host/);
      const loser = t.s.result.loser;
      t.do(0, { type: "next" });
      assert.deepEqual(t.s.turn, { t: "draw", who: loser });
      assert.ok(t.s.players.every((p) => p.pile.length === 0 && p.gifts.length === 1));
      assert.equal(t.s.shop.length, GIFT_COUNT - 3);
    }
  }
  assert.equal(t.s.phase, "over");
  for (const p of t.s.players) { assert.equal(p.scores.length, 3); assert.equal(p.total, p.scores.reduce((a, b) => a + b, 0)); }
  const totals = t.s.players.map((p) => p.total), low = Math.min(...totals);
  assert.deepEqual(t.s.result.winners, totals.flatMap((v, i) => (v === low ? [i] : [])));
  t.do(0, { type: "again" });
  assert.equal(t.s.round, 1);
  assert.ok(t.s.players.every((p) => p.total === 0 && p.scores.length === 0));
});

test("one-direction variant: every arrow points the same way", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 12; seed++) { const { s } = table(4, { oneWay: true }, seed); assert.equal(new Set(s.dirs).size, 1); seen.add(s.dirs[0]); }
  assert.deepEqual([...seen].sort(), [-1, 1]);
});

test("two players: columns of two gifts, new gifts go on top, the bottom one is always passed", () => {
  const t = table(2);
  assert.equal(columns(t.s), true);
  for (const p of t.s.players) assert.deepEqual(p.gifts.map((c) => c.up), [true, true]);
  assert.equal(t.s.shop.length, GIFT_COUNT - 4);
  const { from, to, g } = drawAndOffer(t);
  assert.equal(to, 1 - from);
  const [bottom, middle] = t.s.players[to].gifts.map((c) => c.g);
  t.do(to, { type: "accept" });
  assert.deepEqual(t.s.players[to].gifts.map((c) => c.g), [bottom, middle, g]);
  t.do(to, { type: "give", name: bottom });
  assert.equal(t.s.turn.g, bottom);
  assert.deepEqual(t.s.players[to].gifts.map((c) => c.g), [middle, g]);
});

test("after a penalty, both older column gifts precede the face-up replacement", () => {
  const t = table(2), { to } = drawAndOffer(t);
  t.do(to, { type: "refuse" });
  const older = [...t.s.players[to].gifts], replacement = { g: t.s.shop.at(-1), up: true };
  t.do(to, { type: "draw" });
  assert.deepEqual(t.s.players[to].gifts, [...older, replacement]);
  t.do(to, { type: "give", name: older[0].g });
  assert.equal(t.s.turn.g, older[0].g);
  assert.deepEqual(t.s.players[to].gifts, [older[1], replacement]);
});

test("columns can be switched on for bigger tables", () => {
  const { s } = table(4, { columns: true });
  assert.ok(s.players.every((p) => p.gifts.length === 2));
  assert.equal(table(4).s.players[0].gifts.length, 1);
});

test("host can send the table back to the lobby mid-game", () => {
  const t = table(3);
  drawAndOffer(t);
  const host = t.s.players.findIndex((p) => p.id === t.s.host);
  assert.throws(() => t.do((host + 1) % 3, { type: "lobby" }), /host/);
  t.do(host, { type: "lobby" });
  assert.equal(t.s.phase, "lobby");
  assert.equal(view(t.s, "a").turn, null);
  join(t.s, "New", "n");
  t.do(host, { type: "start" });
  assert.equal(t.s.players.length, 4);
});

test("waitingOn names whoever must act", () => {
  const t = table(3), host = t.s.host;
  assert.equal(waitingOn(t.s), ids[t.s.turn.who]);
  const { to } = drawAndOffer(t);
  assert.equal(waitingOn(t.s), ids[to]);
  t.do(to, { type: "accept" });
  assert.equal(waitingOn(t.s), ids[to]);
  t.do(to, { type: "give", name: 0 });
  assert.equal(waitingOn(t.s), ids[t.s.turn.to]);
  while (t.s.phase === "play") { if (t.s.turn.t === "offer") t.do(t.s.turn.to, { type: "refuse" }); else drawAndOffer(t); }
  assert.equal(waitingOn(t.s), host);
});

// Plays random legal moves; `check` runs after every move.
function playout(n, settings, seed, check) {
  const t = table(n, settings, seed), r = rng(seed * 977);
  let moves = 0;
  while (t.s.phase !== "over" && moves++ < 5000) {
    if (t.s.phase === "roundEnd") t.do(t.s.players.findIndex((p) => p.id === t.s.host), { type: "next" });
    else {
      const T = t.s.turn;
      if (T.t === "draw") t.do(T.who, { type: "draw" }, 0);
      else if (T.t === "show") t.do(T.who, { type: "give", name: r() < 0.8 ? T.g : Math.floor(r() * GIFT_COUNT) }, SHOW_MS);
      else if (T.t === "give") t.do(T.who, { type: "give", name: r() < 0.5 ? t.s.players[T.who].gifts[0].g : Math.floor(r() * GIFT_COUNT) });
      else t.do(T.to, { type: r() < 0.75 ? "accept" : "refuse" });
    }
    check(t.s);
  }
  assert.equal(t.s.phase, "over", "the game finishes");
  return t.s;
}

test("random games: cards are conserved and everyone holds the right number of gifts", () => {
  for (const [n, settings] of [[2, {}], [3, {}], [5, { rounds: true }], [8, {}], [8, { columns: true }], [4, { oneWay: true, columns: true, rounds: true }]]) {
    for (let seed = 1; seed <= 15; seed++) {
      const k = n === 2 || settings.columns ? 2 : 1;
      playout(n, settings, seed, (s) => {
        if (s.phase !== "play") return;
        assert.equal(cardCount(s), GIFT_COUNT);
        s.players.forEach((p, i) => assert.equal(p.gifts.length, k + (s.turn.t === "give" && s.turn.who === i ? 1 : 0)));
        assert.ok(s.players.every((p) => p.pile.length < PENALTY_LIMIT));
        assert.ok(s.events.length <= 60);
      });
    }
  }
});

const publicView = (s) => s.players.map((p) => JSON.stringify({ ...view(s, p.id), now: 0 }));
// Hidden cards: face-down gifts and a card on offer. The shop below its top card is hidden too.
function hiddenSlots(s) {
  const slots = s.players.flatMap((p) => p.gifts.filter((c) => !c.up).map((c) => ({ get: () => c.g, set: (g) => { c.g = g; } })));
  if (s.turn?.t === "offer") slots.push({ get: () => s.turn.g, set: (g) => { s.turn.g = g; } });
  for (let i = 0; i < s.shop.length - 1; i++) slots.push({ get: () => s.shop[i], set: (g) => { s.shop[i] = g; } });
  return slots;
}

test("no view depends on the face of a hidden card", () => {
  let swaps = 0;
  for (const [n, settings] of [[2, {}], [4, {}], [6, { columns: true }]]) {
    for (let seed = 1; seed <= 6; seed++) {
      const r = rng(seed + 400);
      playout(n, settings, seed, (s) => {
        if (s.phase !== "play") return;
        const slots = hiddenSlots(s);
        if (slots.length < 2) return;
        const a = slots[Math.floor(r() * slots.length)], b = slots[Math.floor(r() * slots.length)];
        if (a.get() === b.get()) return;
        const before = publicView(s), ga = a.get(), gb = b.get();
        // Swap the two faces but leave each arrow where it is: arrows are printed on the backs and are public.
        a.set(gb); b.set(ga); [s.dirs[ga], s.dirs[gb]] = [s.dirs[gb], s.dirs[ga]];
        assert.deepEqual(publicView(s), before);
        a.set(ga); b.set(gb); [s.dirs[ga], s.dirs[gb]] = [s.dirs[gb], s.dirs[ga]];
        swaps++;
      });
    }
  }
  assert.ok(swaps > 300, `only ${swaps} swaps were exercised`);
});

test("the view shows faces only where the table shows them", () => {
  const t = table(4), { to } = drawAndOffer(t);
  t.do(to, { type: "accept" });
  for (const p of t.s.players) {
    const v = view(t.s, p.id);
    assert.deepEqual(Object.keys(v.shop).sort(), ["count", "top"]);
    assert.equal(v.shop.top, t.s.shop.at(-1));
    for (const q of v.players) for (const c of q.gifts) assert.deepEqual(Object.keys(c).sort(), c.up ? ["dir", "g", "up"] : ["dir", "up"]);
    assert.deepEqual(v.players[to].gifts.map((c) => c.up), [true, false]);
    assert.deepEqual(Object.keys(v.turn).sort(), ["dir", "t", "to", "who"]);
    assert.equal("dirs" in v, false);
  }
  t.do(to, { type: "give", name: 3 });
  assert.deepEqual(Object.keys(view(t.s, "a").turn).sort(), ["claim", "dir", "from", "t", "to"]);
  assert.equal(view(t.s, "stranger").you, -1);
});

test("gifts.js draws exactly one distinct, named gift per card", () => {
  const ctx = {};
  vm.runInNewContext(readFileSync(new URL("../public/gifts.js", import.meta.url), "utf8") + "\nthis.out = GIFTS;", ctx);
  assert.equal(ctx.out.length, GIFT_COUNT);
  assert.equal(new Set(ctx.out.map((g) => g.name)).size, GIFT_COUNT);
  assert.equal(new Set(ctx.out.map((g) => g.art)).size, GIFT_COUNT);
  for (const g of ctx.out) { assert.match(g.name, /^[a-z ]{3,12}$/); assert.ok(g.art.length > 30); }
});

test("result: null until the game is over, then places by penalty points with ties sharing a place", () => {
  const t = table(3, { rounds: true });
  assert.equal(result(t.s), null);
  for (let round = 1; round <= 3; round++) {
    while (t.s.phase === "play") { const { to } = drawAndOffer(t); t.do(to, { type: "refuse" }); }
    if (round < 3) { assert.equal(t.s.phase, "roundEnd"); assert.equal(result(t.s), null, "a finished round is not a finished game"); t.do(0, { type: "next" }); }
  }
  assert.equal(t.s.phase, "over");
  const r = result(t.s), totals = t.s.players.map((p) => p.total);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players), t.s.players.map((p) => [p.id]));
  assert.deepEqual(r.sides.map((x) => x.place), totals.map((v) => 1 + totals.filter((o) => o < v).length));
  assert.deepEqual(r.sides.flatMap((x, i) => (x.place === 1 ? [i] : [])), t.s.result.winners);
  t.do(0, { type: "again" });
  assert.equal(result(t.s), null);
});

test("result: a tie for fewest points shares first place", () => {
  const t = table(3);
  t.s.players.forEach((p, i) => { p.total = [2, 0, 0][i]; });
  t.s.phase = "over";
  assert.deepEqual(result(t.s).sides.map((x) => x.place), [3, 1, 1]);
});
