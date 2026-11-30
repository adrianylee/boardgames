import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, view, GOAL } from "../src/engine.js";
import { botToMove, botMove } from "../src/bot.js";

function rngFrom(seed) { let x = seed || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2 ** 32; }; }

function botTable(n, level, rng) {
  const s = createRoom("ABCD", "Host", "host");
  for (let i = 1; i < n; i++) act(s, "host", { type: "addBot", level }, rng);
  s.players[0].bot = true; s.players[0].level = level;
  return s;
}

for (const level of ["normal", "hard"]) {
  test(`bot-only ${level} games finish with legal moves`, () => {
    for (let g = 0; g < 40; g++) {
      const rng = rngFrom(100 + g), n = 2 + (g % 5), s = botTable(n, level, rng);
      act(s, "host", { type: "start" }, rng);
      let guard = 0;
      while (s.phase !== "over" && guard++ < 5000) {
        if (s.phase === "roundEnd") { act(s, "host", { type: "next" }, rng); continue; }
        const seat = botToMove(s);
        assert.notEqual(seat, null);
        act(s, s.players[seat].id, botMove(s, seat, rng), rng);
      }
      assert.equal(s.phase, "over");
      assert.ok(s.winners.every((i) => s.players[i].tokens >= GOAL[n]));
    }
  });
}

test("host-only lobby bot controls", () => {
  const s = createRoom("ABCD", "Host", "host");
  act(s, "host", { type: "addBot", level: "hard" });
  assert.throws(() => act(s, s.players[1].id, { type: "addBot", level: "hard" }), /Only the host/);
  assert.throws(() => act(s, "host", { type: "addBot", level: "evil" }), /Normal or Hard/);
  for (let i = 0; i < 4; i++) act(s, "host", { type: "addBot", level: "normal" });
  assert.throws(() => act(s, "host", { type: "addBot", level: "normal" }), /full/);
  const v = view(s, "host", ["host"]);
  assert.ok(v.players.slice(1).every((p) => p.bot && p.online && p.level));
  assert.throws(() => act(s, "host", { type: "removeBot", seat: 0 }), /not a bot/);
  act(s, "host", { type: "removeBot", seat: 5 });
  assert.equal(s.players.length, 5);
  act(s, "host", { type: "start" });
  assert.throws(() => act(s, "host", { type: "addBot", level: "hard" }), /between games/);
});

test("hard bots beat normal bots more often than not", () => {
  let hard = 0, total = 0;
  for (let g = 0; g < 60; g++) {
    const rng = rngFrom(900 + g), s = createRoom("ABCD", "Host", "host");
    act(s, "host", { type: "addBot", level: "normal" }, rng); act(s, "host", { type: "addBot", level: "hard" }, rng);
    Object.assign(s.players[0], { bot: true, level: "normal" });
    act(s, "host", { type: "start" }, rng);
    let guard = 0;
    while (s.phase !== "over" && guard++ < 5000) {
      if (s.phase === "roundEnd") { act(s, "host", { type: "next" }, rng); continue; }
      const seat = botToMove(s); act(s, s.players[seat].id, botMove(s, seat, rng), rng);
    }
    total++; if (s.winners.includes(2) && s.winners.length === 1) hard++;
  }
  assert.ok(hard / total > 0.33, `hard won ${hard}/${total}`);
});
