import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, view, settleReveal } from "../src/engine.js";
import { botToMove, botMove } from "../src/bot.js";

const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function botGame(level, n, seed, opts = {}) {
  const rng = seeded(seed), s = createRoom("ABCD", "Host", "h");
  act(s, "h", { type: "opts", opts });
  for (let i = 1; i < n; i++) act(s, "h", { type: "addBot", level }, rng);
  s.players[0].bot = true; s.players[0].level = level;
  act(s, "h", { type: "start" }, rng);
  for (let guard = 0; s.phase !== "over" && guard < 500; guard++) {
    const seat = botToMove(s);
    assert.ok(seat >= 0, `a bot has a move in phase ${s.phase}`);
    act(s, s.players[seat].id, botMove(s, seat, rng), rng);
  }
  return s;
}

for (const level of ["normal", "hard"]) {
  test(`${level} bots play full games to the end`, () => {
    for (let seed = 1; seed <= 6; seed++) {
      for (const [n, opts] of [[2, {}], [4, { stars: true, veil: true }], [3, { advanced: true }], [5, { below: true, stars: true, veil: true, advanced: true }]]) {
        const s = botGame(level, n, seed * 7 + n, opts);
        assert.equal(s.phase, "over");
        assert.ok(s.winners.length >= 1);
        s.players.forEach((p) => assert.equal(p.played.length, 8));
      }
    }
  });
}

test("hard bots out-score normal bots on average", () => {
  const avg = (level) => { let t = 0, c = 0; for (let seed = 1; seed <= 12; seed++) for (const p of botGame(level, 3, seed).players) { t += p.score; c++; } return t / c; };
  assert.ok(avg("hard") > avg("normal"));
});

test("lobby: only the host adds and removes bots, within the player cap", () => {
  const s = createRoom("ABCD", "Host", "h");
  assert.throws(() => act(s, "h", { type: "addBot", level: "easy" }));
  act(s, "h", { type: "addBot", level: "hard" });
  const bot = s.players[1];
  assert.match(bot.id, /^bot-/);
  assert.equal(view(s, "h").players[1].online, true);
  assert.equal(view(s, "h").players[1].level, "hard");
  for (let i = s.players.length; i < 6; i++) act(s, "h", { type: "addBot", level: "normal" });
  assert.throws(() => act(s, "h", { type: "addBot", level: "normal" }), /full/);
  assert.throws(() => act(s, bot.id, { type: "removeBot", id: s.players[2].id }));
  act(s, "h", { type: "removeBot", id: bot.id });
  assert.equal(s.players.length, 5);
  assert.throws(() => act(s, "h", { type: "removeBot", id: "h" }));
  act(s, "h", { type: "start" });
  assert.throws(() => act(s, "h", { type: "addBot", level: "hard" }));
});

test("bots stay bots after a rematch and are not waited on at the reveal", () => {
  const s = botGame("hard", 2, 5);
  settleReveal(s, ["h"]);
  act(s, "h", { type: "ready" });
  assert.equal(settleReveal(s, ["h"]), true);
  s.reveal.step = 99;
  act(s, "h", { type: "rematch" });
  assert.equal(s.players[1].bot, true);
  assert.equal(s.players[1].level, "hard");
});
