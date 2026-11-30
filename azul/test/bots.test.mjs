import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view } from "../src/engine.js";
import { botToMove, botMove, ERR_RATE } from "../src/bot.js";

const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function botTable(n, level, rng) {
  const s = createRoom("ABCD", "Host", "host");
  for (let i = 1; i < n; i++) act(s, "host", { type: "addBot", level }, rng);
  return s;
}

function playOut(s, rng) {
  act(s, "host", { type: "start" }, rng);
  for (let guard = 0; guard < 2000 && s.phase !== "over"; guard++) {
    if (s.phase === "scoring") { act(s, "host", { type: "next" }, rng); continue; }
    const seat = s.turn;
    act(s, s.players[seat].id, botMove(s, seat, rng), rng);
  }
  assert.equal(s.phase, "over");
}

for (const level of ["normal", "hard"]) {
  test(`${level} bots play whole games without an illegal action`, () => {
    for (const n of [2, 3, 4]) for (let seed = 1; seed <= 6; seed++) {
      const rng = seeded(seed * 97 + n);
      const s = botTable(n, level, rng);
      assert.equal(s.players.length, n);
      playOut(s, rng);
      assert.ok(s.winners.length >= 1);
    }
  });
}

test("hard bots beat normal bots most of the time", () => {
  let hard = 0, games = 40;
  for (let seed = 1; seed <= games; seed++) {
    const rng = seeded(seed);
    const s = createRoom("ABCD", "Host", "host");
    act(s, "host", { type: "addBot", level: "hard" }, rng);
    act(s, "host", { type: "addBot", level: "normal" }, rng);
    s.players[0].bot = true; s.players[0].level = "normal";
    playOut(s, rng);
    const top = Math.max(...s.players.map((p) => p.score));
    const hs = Math.max(...s.players.filter((p) => p.level === "hard").map((p) => p.score));
    if (hs === top) hard++;
  }
  assert.ok(hard / games > 0.55, `hard won ${hard}/${games}`);
});

test("mistake rate is about 22% for normal and 3% for hard, and mistakes are legal", () => {
  for (const level of ["normal", "hard"]) {
    const rng = seeded(7);
    const s = botTable(2, level, rng);
    act(s, "host", { type: "start" }, rng);
    s.players[s.turn].bot = true; s.players[s.turn].level = level;
    const best = botMove(s, s.turn, () => 0.999), trials = 4000;
    let off = 0;
    for (let i = 0; i < trials; i++) {
      const m = botMove(s, s.turn, rng);
      if (JSON.stringify(m) !== JSON.stringify(best)) off++;
      act(structuredClone(s), s.players[s.turn].id, m);
    }
    assert.ok(Math.abs(off / trials - ERR_RATE[level]) < 0.04, `${level} ${off / trials}`);
  }
});

test("addBot and removeBot rules, view and rematch", () => {
  const s = createRoom("ABCD", "Host", "host");
  join(s, "Guest", "g1");
  assert.throws(() => act(s, "g1", { type: "addBot", level: "hard" }), /host/);
  assert.throws(() => act(s, "host", { type: "addBot", level: "easy" }), /Normal or Hard/);
  act(s, "host", { type: "addBot", level: "hard" });
  act(s, "host", { type: "addBot", level: "normal" });
  assert.throws(() => act(s, "host", { type: "addBot", level: "hard" }), /full/);
  const bot = s.players[2];
  assert.match(bot.id, /^bot-/);
  const v = view(s, "host", ["host"]);
  assert.deepEqual(v.players.map((p) => [!!p.bot, p.level, p.online]), [[false, undefined, true], [false, undefined, false], [true, "hard", true], [true, "normal", true]]);
  assert.throws(() => act(s, "host", { type: "removeBot", seat: 1 }), /not a bot/);
  act(s, "host", { type: "removeBot", seat: 2 });
  assert.equal(s.players.length, 3);
  act(s, "host", { type: "start" });
  assert.throws(() => act(s, "host", { type: "addBot", level: "hard" }), /between games/);
  assert.equal(botToMove(s) === null, !s.players[s.turn].bot);
  s.phase = "over"; s.winners = [0];
  act(s, "host", { type: "rematch" });
  assert.deepEqual(s.players.map((p) => p.level), [undefined, undefined, "normal"]);
});
