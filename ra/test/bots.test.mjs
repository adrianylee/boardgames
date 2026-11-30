import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, waitingSeat } from "../src/engine.js";
import { botMove, botToMove } from "../src/bot.js";

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

// The host's seat is played by the bot brain too, so the whole game runs without a human decision.
function playOut(n, level, seed, traders = false) {
  const rng = seeded(seed), s = createRoom("TEST", "Host", "host");
  s.options.traders = traders;
  for (let i = 1; i < n; i++) act(s, "host", { type: "addBot", level }, rng);
  s.players[0].level = level;
  act(s, "host", { type: "start" }, rng);
  let moves = 0;
  while (s.phase !== "over") {
    assert.ok(++moves < 5000, "game finishes");
    if (s.phase === "scoring") { act(s, "host", { type: "next" }); continue; }
    const seat = waitingSeat(s);
    assert.ok(seat >= 0, `someone must act in phase ${s.phase}`);
    act(s, s.players[seat].id, botMove(s, seat, rng), rng);
  }
  return s;
}

for (const level of ["normal", "hard"]) {
  test(`${level} bots play full games to the end without an illegal move`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const n = 2 + (seed % 4), s = playOut(n, level, seed, seed % 3 === 0);
      assert.equal(s.epoch, 3);
      assert.ok(s.winners.length >= 1);
    }
  });
}

test("hard bots beat normal bots more often than not", () => {
  let hard = 0, games = 40;
  for (let seed = 1; seed <= games; seed++) {
    const rng = seeded(seed * 7), s = createRoom("T", "Host", "host");
    act(s, "host", { type: "addBot", level: "normal" }, rng);
    act(s, "host", { type: "addBot", level: "hard" }, rng);
    s.players[0].level = "normal";
    act(s, "host", { type: "start" }, rng);
    while (s.phase !== "over") {
      if (s.phase === "scoring") { act(s, "host", { type: "next" }); continue; }
      const seat = waitingSeat(s);
      act(s, s.players[seat].id, botMove(s, seat, rng), rng);
    }
    if (s.winners.includes(2)) hard++;
  }
  assert.ok(hard > games / 3, `hard won ${hard} of ${games} three-player games`);
});

test("only the host adds and removes bots, in the lobby, up to five seats", () => {
  const s = createRoom("T", "Host", "host");
  join(s, "Guest", "guest");
  assert.throws(() => act(s, "guest", { type: "addBot", level: "hard" }), /host/);
  assert.throws(() => act(s, "host", { type: "addBot", level: "easy" }), /Normal or Hard/);
  for (let i = 0; i < 3; i++) act(s, "host", { type: "addBot", level: i ? "hard" : "normal" });
  assert.throws(() => act(s, "host", { type: "addBot", level: "hard" }), /full/);
  const v = view(s, "host", ["host"]);
  assert.deepEqual(v.players.map((p) => [p.bot, p.level, p.online]), [[false, null, true], [false, null, false], [true, "normal", true], [true, "hard", true], [true, "hard", true]]);
  assert.ok(s.players.slice(2).every((p) => p.id.startsWith("bot-")));
  assert.equal(new Set(s.players.map((p) => p.color)).size, 5);
  assert.throws(() => act(s, "host", { type: "removeBot", seat: 1 }), /not a bot/);
  assert.throws(() => act(s, "guest", { type: "removeBot", seat: 2 }), /host/);
  act(s, "host", { type: "removeBot", seat: 2 });
  assert.equal(s.players.length, 4);
  join(s, "Late", "late");
  assert.equal(new Set(s.players.map((p) => p.color)).size, 5, "a freed colour is reused");
  act(s, "host", { type: "start" });
  assert.throws(() => act(s, "host", { type: "addBot", level: "hard" }), /lobby/);
  assert.equal(botToMove(s), !!s.players[waitingSeat(s)].bot);
});
