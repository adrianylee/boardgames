import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, addBot, leave, MIN_PLAYERS } from "../src/engine.js";
import { botToMove, botMove } from "../src/bot.js";

const mulberry = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// All seats are bots; the host seat is flipped to a bot after the lobby so the whole game is bot-played.
function botGame(n, level, seed, opts = {}) {
  const s = createRoom("BOTS", "Host", "h", seed);
  for (let i = 1; i < n; i++) act(s, "h", { type: "addBot", level });
  act(s, "h", { type: "opts", opts: { hands: 3, ...opts } });
  act(s, "h", { type: "start" });
  Object.assign(s.players.find((p) => p.id === "h"), { bot: true, level });
  return s;
}

function run(s, rng) {
  let steps = 0;
  while (s.phase !== "over") {
    const seat = botToMove(s);
    assert.notEqual(seat, null, `table stuck in ${s.phase}`);
    act(s, s.players[seat].id, botMove(s, seat, rng));
    assert.ok(++steps < 20000, "game did not finish");
  }
  return steps;
}

test("bot-only games finish at both levels over several seeds and table sizes", () => {
  for (const level of ["normal", "hard"]) for (const n of [4, 5, 6, 8]) for (let seed = 1; seed <= 4; seed++) {
    const s = botGame(n, level, seed * 101 + n, { exchange: n >= 6, firstRevolution: seed % 2 === 0 });
    run(s, mulberry(seed));
    assert.equal(s.final.order.length, n);
    assert.equal(s.hand, 3);
  }
});

test("host adds and removes bots; only the host, only in the lobby, never past the table size", () => {
  const s = createRoom("BOTS", "Host", "h", 5);
  join(s, "Guest", "g");
  assert.throws(() => act(s, "g", { type: "addBot", level: "hard" }), /host/);
  assert.throws(() => act(s, "h", { type: "addBot", level: "godlike" }), /Normal or Hard/);
  act(s, "h", { type: "addBot", level: "hard" });
  act(s, "h", { type: "addBot", level: "normal" });
  assert.equal(s.players.length, 4);
  const v = view(s, "h");
  assert.deepEqual(v.players.map((p) => [p.bot, p.level, p.online]), [[false, null, false], [false, null, false], [true, "hard", true], [true, "normal", true]]);
  assert.match(s.players[2].id, /^bot-/);
  act(s, "h", { type: "kick", seat: 3 });
  assert.equal(s.players.length, 3);
  while (s.players.length < 8) act(s, "h", { type: "addBot", level: "normal" });
  assert.throws(() => act(s, "h", { type: "addBot", level: "normal" }), /full/);
  assert.equal(new Set(s.players.map((p) => p.name)).size, 8);
  act(s, "h", { type: "start" });
  assert.throws(() => act(s, "h", { type: "addBot", level: "normal" }), /lobby/);
});

test("a host who leaves hands the table to a human, never a bot, and cannot leave bots alone", () => {
  const s = createRoom("BOTS", "Host", "h", 5);
  act(s, "h", { type: "addBot", level: "hard" });
  assert.equal(leave(s, "h"), false);
  join(s, "Guest", "g");
  assert.equal(leave(s, "h"), true);
  assert.equal(s.host, "g");
});

test("bots start with the minimum count and a bot waited on never needs a connection", () => {
  const s = createRoom("BOTS", "Host", "h", 9);
  for (let i = 1; i < MIN_PLAYERS; i++) act(s, "h", { type: "addBot", level: "normal" });
  act(s, "h", { type: "start" });
  assert.ok(view(s, "h").players.filter((p) => p.bot).every((p) => p.online));
});

test("a bot's choices are always accepted by the rules, and errors stay legal", () => {
  const rng = mulberry(42);
  for (let seed = 1; seed <= 6; seed++) {
    const s = botGame(6, seed % 2 ? "normal" : "hard", seed, { exchange: true });
    run(s, () => (rng() < 0.5 ? 0 : rng()));
  }
});

test("hard bots beat normal bots more often than not", () => {
  const wins = { hard: 0, normal: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const s = botGame(4, "normal", seed, { hands: 5 });
    s.players.forEach((p, i) => { p.level = i < 2 ? "hard" : "normal"; });
    run(s, mulberry(seed * 7));
    const hardTotal = s.players.reduce((a, p) => a + (p.level === "hard" ? s.scores[p.id] : 0), 0);
    const normalTotal = s.players.reduce((a, p) => a + (p.level === "normal" ? s.scores[p.id] : 0), 0);
    if (hardTotal > normalTotal) wins.hard++; else if (normalTotal > hardTotal) wins.normal++;
  }
  assert.ok(wins.hard > wins.normal, JSON.stringify(wins));
});
