import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, view } from "../src/engine.js";
import { botSeat, botMove } from "../src/bot.js";

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// The human host is switched to a bot of the same level so the whole table plays itself.
function room(n, level, seed, settings = {}) {
  const r = rng(seed), s = createRoom("TEST", "Host", "h");
  while (s.players.length < n) act(s, "h", { type: "addBot", level }, r);
  Object.assign(s.players[0], { bot: true, level });
  act(s, "h", { type: "settings", ...settings }, r);
  return { s, r };
}
function playOut(s, r) {
  let now = 1e6, steps = 0, rounds = 0;
  act(s, "h", { type: "start" }, r, now);
  while (s.phase !== "over") {
    assert.ok(++steps < 20000, "game does not end");
    if (s.phase === "roundEnd") { act(s, "h", { type: "next" }, r, now); rounds++; continue; }
    const seat = botSeat(s);
    assert.ok(seat >= 0, "a bot is always the one to move");
    let a = botMove(s, seat, r, now);
    if (!a) { now = s.turn.readyAt; a = botMove(s, seat, r, now); }
    act(s, s.players[seat].id, a, r, now);
  }
  return rounds;
}

for (const level of ["normal", "hard"]) {
  test(`${level} bots play whole games to the end`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const n = 2 + (seed % 7), { s, r } = room(n, level, seed, { rounds: seed % 3 === 0, columns: seed % 4 === 0, oneWay: seed % 5 === 0 });
      playOut(s, r);
      assert.equal(s.phase, "over");
      assert.ok(s.result.winners.length >= 1);
    }
  });
}

test("addBot is host-only, lobby-only and respects the table size", () => {
  const s = createRoom("TEST", "Host", "h"), r = rng(1);
  act(s, "h", { type: "addBot", level: "hard" }, r);
  assert.deepEqual(view(s, "h").players.map((p) => [p.bot, p.level, p.online]), [[false, null, false], [true, "hard", true]]);
  assert.match(s.players[1].id, /^bot-/);
  assert.throws(() => act(s, s.players[1].id, { type: "addBot", level: "normal" }, r), /host/);
  assert.throws(() => act(s, "h", { type: "addBot", level: "easy" }, r), /Normal or Hard/);
  while (s.players.length < 8) act(s, "h", { type: "addBot", level: "normal" }, r);
  assert.throws(() => act(s, "h", { type: "addBot", level: "normal" }, r), /full/);
  assert.equal(new Set(s.players.map((p) => p.name)).size, 8);
  act(s, "h", { type: "kick", player: 3 }, r);
  assert.equal(s.players.length, 7);
  act(s, "h", { type: "start" }, r);
  assert.throws(() => act(s, "h", { type: "addBot", level: "normal" }, r), /lobby/);
});

test("a single human can start a table with one bot", () => {
  const s = createRoom("TEST", "Host", "h"), r = rng(2);
  act(s, "h", { type: "addBot", level: "normal" }, r);
  act(s, "h", { type: "start" }, r);
  assert.equal(s.phase, "play");
});

test("bot choices do not depend on hidden cards", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { s, r } = room(4, "hard", seed);
    let now = 1e6;
    act(s, "h", { type: "start" }, r, now);
    for (let k = 0; k < 60 && s.phase === "play"; k++) {
      const seat = botSeat(s);
      if (s.turn.t !== "show" || now >= s.turn.readyAt) {
        const alt = structuredClone(s), top = alt.shop.length - 1;
        // The shop below its top card is hidden from everyone, so reshuffling it must change nothing.
        for (let i = 0; i < top; i++) { const j = Math.floor(r() * (i + 1)); [alt.shop[i], alt.shop[j]] = [alt.shop[j], alt.shop[i]]; }
        assert.deepEqual(botMove(alt, seat, rng(seed * 1000 + k), now), botMove(structuredClone(s), seat, rng(seed * 1000 + k), now));
      }
      let a = botMove(s, seat, r, now);
      if (!a) { now = s.turn.readyAt; a = botMove(s, seat, r, now); }
      act(s, s.players[seat].id, a, r, now);
    }
  }
});
