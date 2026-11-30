import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view } from "../src/engine.js";
import { botToMove, botMove } from "../src/bot.js";

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const err = (re) => (e) => re.test(e.message);

// The host only starts the game; every seat after that is played by bots through act().
function playOut(levels, seed) {
  const rng = mulberry32(seed), s = createRoom("TEST", "Host", "host");
  act(s, "host", { type: "addBot", level: levels[0] }, rng);
  s.players.shift();
  s.host = s.players[0].id;
  for (const level of levels.slice(1)) act(s, s.host, { type: "addBot", level }, rng);
  act(s, s.host, { type: "start" }, rng);
  let steps = 0;
  while (s.phase === "play") {
    assert.ok(botToMove(s), "a bot is always on the move");
    assert.ok(++steps < 500, "game finishes");
    const seat = s.turn;
    act(s, s.players[seat].id, botMove(s, seat, rng), rng);
  }
  return s;
}

test("lobby: the host adds and removes bots, bots count toward the table", () => {
  const s = createRoom("T", "A", "a");
  join(s, "B", "b");
  assert.throws(() => act(s, "b", { type: "addBot", level: "hard" }), err(/host/));
  assert.throws(() => act(s, "a", { type: "addBot", level: "easy" }), err(/Normal or Hard/));
  act(s, "a", { type: "addBot", level: "normal" });
  act(s, "a", { type: "addBot", level: "hard" });
  act(s, "a", { type: "addBot", level: "hard" });
  assert.throws(() => act(s, "a", { type: "addBot", level: "hard" }), err(/full/));
  assert.throws(() => join(s, "C", "c"), err(/full/));
  const v = view(s, "a", ["a"]);
  assert.deepEqual(v.players.map((p) => [p.bot, p.level, p.online]), [[false, null, true], [false, null, false], [true, "normal", true], [true, "hard", true], [true, "hard", true]]);
  assert.ok(s.players.slice(2).every((p) => /^bot-/.test(p.id)));
  assert.equal(new Set(s.players.map((p) => p.name)).size, 5);
  assert.throws(() => act(s, "a", { type: "removeBot", seat: 1 }), err(/bot to remove/));
  act(s, "a", { type: "removeBot", seat: 2 });
  assert.deepEqual(s.players.map((p) => p.level ?? null), [null, null, "hard", "hard"]);
  assert.equal(new Set(s.players.map((p) => p.color)).size, 4);
  act(s, "a", { type: "start" });
  assert.throws(() => act(s, "a", { type: "addBot", level: "hard" }), err(/under way/));
});

test("a lone human plus one bot can start", () => {
  const s = createRoom("T", "A", "a");
  act(s, "a", { type: "addBot", level: "normal" });
  act(s, "a", { type: "start" });
  assert.equal(s.phase, "play");
});

for (const level of ["normal", "hard"]) {
  test(`bot-only games at ${level} level run to the end with only legal moves`, () => {
    for (let seed = 1; seed <= 6; seed++) {
      const n = 2 + (seed % 4);
      const s = playOut(Array(n).fill(level), seed);
      assert.equal(s.phase, "over");
      assert.equal(s.results.length, n);
    }
  });
}

test("hard bots outscore normal bots over many games", () => {
  let hard = 0, normal = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = playOut(seed % 2 ? ["hard", "normal"] : ["normal", "hard"], 100 + seed);
    for (const r of s.results) if (s.players[r.player].level === "hard") hard += r.total; else normal += r.total;
  }
  assert.ok(hard > normal, `hard ${hard} vs normal ${normal}`);
});
