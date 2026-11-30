import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, view } from "../src/engine.js";
import { botToMove, botMove } from "../src/bot.js";

const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

function botGame(level, seed, size) {
  const rng = lcg(seed), s = createRoom("TEST", "Host", "h");
  for (let i = 1; i < size; i++) act(s, "h", { type: "addBot", level }, rng);
  for (const p of s.players) Object.assign(p, { bot: true, level });
  act(s, "h", { type: "start" }, rng);
  let moves = 0;
  while (s.phase === "play") {
    assert.ok(botToMove(s));
    const seat = s.turn;
    act(s, s.players[seat].id, botMove(s, seat, rng), rng);
    assert.ok(++moves < 5000, "game did not end");
  }
  return s;
}

for (const level of ["normal", "hard"]) {
  test(`bot-only ${level} games finish with legal moves`, () => {
    for (let seed = 1; seed <= 25; seed++) for (const size of [3, 5, 7]) {
      const s = botGame(level, seed, size);
      assert.equal(s.phase, "over");
      assert.ok(s.result.winners.length >= 1);
    }
  });
}

test("host can add and remove bots, only in the lobby and only up to the table size", () => {
  const s = createRoom("TEST", "Host", "h");
  act(s, "h", { type: "addBot", level: "hard" });
  act(s, "h", { type: "addBot", level: "normal" });
  assert.equal(s.players.length, 3);
  assert.match(s.players[1].id, /^bot-/);
  assert.throws(() => act(s, s.players[1].id, { type: "addBot", level: "hard" }), /host/);
  assert.throws(() => act(s, "h", { type: "addBot", level: "easy" }), /Normal or Hard/);
  const v = view(s, "h");
  assert.deepEqual(v.players.map((p) => [p.bot, p.level, p.online]), [[false, null, false], [true, "hard", true], [true, "normal", true]]);
  act(s, "h", { type: "kick", seat: 1 });
  assert.equal(s.players.length, 2);
  for (let i = 0; i < 5; i++) act(s, "h", { type: "addBot", level: "normal" });
  assert.throws(() => act(s, "h", { type: "addBot", level: "normal" }), /full/);
  act(s, "h", { type: "start" });
  assert.throws(() => act(s, "h", { type: "addBot", level: "normal" }), /between games/);
});

test("hard bots score better than normal bots on average", () => {
  const avg = (level) => {
    let total = 0, n = 0;
    for (let seed = 1; seed <= 60; seed++) { const s = botGame(level, seed, 4); total += s.result.rows.reduce((t, r) => t + r.score, 0); n += 4; }
    return total / n;
  };
  assert.ok(avg("hard") <= avg("normal"));
});
