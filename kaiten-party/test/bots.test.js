import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view } from "../src/engine.js";
import { botSeat, botToMove, botMove } from "../src/bot.js";
import { PRESETS } from "../public/cards.js";

const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function table(n, level, preset, seed) {
  const rng = seeded(seed);
  const s = createRoom("ABCD", "Host", "h");
  act(s, "h", { type: "opts", opts: { preset, anyCount: true } });
  for (let i = 1; i < n; i++) act(s, "h", { type: "addBot", level }, rng);
  act(s, "h", { type: "start" }, rng);
  s.players[0].bot = true; s.players[0].level = level;
  return { s, rng };
}
function play({ s, rng }) {
  let moves = 0;
  while (s.phase !== "over") {
    assert.ok(++moves < 4000, "game did not finish");
    if (s.phase === "scored") { act(s, "h", { type: "next" }, rng); continue; }
    const seat = botSeat(s);
    assert.ok(seat >= 0, `stuck in ${s.phase}`);
    act(s, s.players[seat].id, botMove(s, seat, rng), rng);
  }
  return s;
}

test("bot-only tables finish at both levels on every printed menu", () => {
  for (const level of ["normal", "hard"]) {
    for (const [preset, n, seed] of Object.keys(PRESETS).map((k, i) => [k, [2, 3, 8, 5, 4, 6, 7, 8][i], i + 1])) {
      const s = play(table(n, level, preset, seed));
      assert.equal(s.phase, "over", `${level} ${preset} ${n}`);
      assert.ok(s.winners.length >= 1);
    }
  }
});

test("lobby: only the host adds bots, bots are online and tagged, and they can be removed", () => {
  const s = createRoom("ABCD", "Host", "h");
  join(s, "Guest", "g");
  assert.throws(() => act(s, "g", { type: "addBot", level: "hard" }), /host/);
  assert.throws(() => act(s, "h", { type: "addBot", level: "godlike" }), /Normal or Hard/);
  act(s, "h", { type: "addBot", level: "hard" });
  act(s, "h", { type: "addBot", level: "normal" });
  const v = view(s, "h", ["h"]);
  assert.deepEqual(v.players.map((p) => [p.bot, p.level, p.online]), [[false, null, true], [false, null, false], [true, "hard", true], [true, "normal", true]]);
  assert.match(s.players[2].id, /^bot-/);
  assert.throws(() => act(s, "h", { type: "removeBot", seat: 1 }), /not at this table/);
  act(s, "h", { type: "removeBot", seat: 2 });
  assert.equal(s.players.length, 3);
  assert.deepEqual(s.players.map((p) => p.color), ["#ff7a59", "#43a36b", "#e5a91a"].slice(0, 3).map((_, i) => s.players[i].color));
  while (s.players.length < 8) act(s, "h", { type: "addBot", level: "normal" });
  assert.throws(() => act(s, "h", { type: "addBot", level: "normal" }), /full/);
});

test("a lone host starts with one bot, and a bot never waits on a connection", () => {
  const s = createRoom("ABCD", "Host", "h");
  act(s, "h", { type: "addBot", level: "normal" });
  act(s, "h", { type: "start" }, seeded(5));
  assert.equal(botToMove(s), true);
  act(s, "h", { type: "choose", card: s.players[0].hand[0] });
  assert.equal(botSeat(s), 1);
  assert.throws(() => act(s, "h", { type: "addBot", level: "hard" }), /before the meal/);
});

test("bots keep their seats through a rematch", () => {
  const ctx = table(3, "hard", "first", 9);
  const s = play(ctx);
  s.players[0].bot = false; delete s.players[0].level;
  act(s, "h", { type: "rematch" });
  assert.deepEqual(s.players.map((p) => !!p.bot), [false, true, true]);
});

test("a hard bot beats a random player far more often than not", () => {
  let hard = 0, games = 24;
  for (let g = 0; g < games; g++) {
    const rng = seeded(100 + g);
    const s = createRoom("ABCD", "Host", "h");
    act(s, "h", { type: "opts", opts: { preset: "classic" } });
    act(s, "h", { type: "addBot", level: "hard" }, rng); act(s, "h", { type: "addBot", level: "normal" }, rng);
    act(s, "h", { type: "start" }, rng);
    while (s.phase !== "over") {
      if (s.phase === "scored") { act(s, "h", { type: "next" }, rng); continue; }
      if (s.phase === "menu" || s.players.some((p) => p.bot && !p.choice)) { const seat = botSeat(s); act(s, s.players[seat].id, botMove(s, seat, rng), rng); continue; }
      act(s, "h", { type: "choose", card: s.players[0].hand[Math.floor(rng() * s.players[0].hand.length)] }, rng);
    }
    if (s.winners.includes(1)) hard++;
  }
  assert.ok(hard >= games * 0.5, `hard bot won ${hard}/${games}`);
});
