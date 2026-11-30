import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view } from "../src/engine.js";
import { botSeat, botToMove, botMove, ERR } from "../src/bot.js";

const seeded = (seed) => () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };

function table(n, level, rng) {
  const s = createRoom("ABCD", "Host", "id0");
  for (let i = 1; i < n; i++) act(s, "id0", { type: "addBot", level }, rng);
  s.players[0].bot = true; s.players[0].level = level; // the host id still flips cards and moves the game on
  return s;
}

// Plays the game to the end; every bot move goes through act(), and the host seat is driven by the same brain.
function playOut(s, rng, onMove = () => {}) {
  let guard = 0;
  while (s.phase !== "over" && guard++ < 5000) {
    if (botToMove(s)) { const seat = botSeat(s), a = botMove(s, seat, rng); onMove(s, seat, a); act(s, s.players[seat].id, a, rng); }
    else if (s.phase === "race") act(s, "id0", { type: "flip" }, rng);
    else if (s.phase === "payout") act(s, "id0", { type: "next" }, rng);
    else assert.fail(`stuck in ${s.phase}`);
  }
  assert.equal(s.phase, "over");
}

test("bot-only games finish at both levels, every table size, over several seeds", () => {
  for (const level of ["normal", "hard"]) for (let n = 2; n <= 8; n++) for (let seed = 1; seed <= 12; seed++) {
    const rng = seeded(seed * 97 + n), s = table(n, level, rng);
    act(s, "id0", { type: "start" }, rng);
    playOut(s, rng);
    assert.ok(s.players.every((p) => p.money >= 0));
  }
});

test("bots only use their own hand and never act out of turn", () => {
  const rng = seeded(5), s = table(4, "hard", rng);
  act(s, "id0", { type: "start" }, rng);
  while (s.phase === "draft") {
    const seat = botSeat(s);
    assert.equal(seat, s.draft.order[0]);
    for (let other = 0; other < 4; other++) if (other !== seat) assert.throws(() => botMove(s, other, rng), /nothing to do/);
    const a = botMove(s, seat, rng); act(s, s.players[seat].id, a, rng);
  }
  assert.equal(s.phase, "submit");
  const seat = botSeat(s), hand = s.players[seat].hand.map((c) => c.id);
  assert.ok(botMove(s, seat, rng).cards.every((id) => hand.includes(id)));
});

test("error rates: hard about 3%, normal about 22%, and a mistake is always a legal move", () => {
  const stat = { normal: [0, 0], hard: [0, 0] };
  for (const level of ["normal", "hard"]) for (let seed = 1; seed <= 40; seed++) {
    const rng = seeded(seed * 31), s = table(4, level, rng), pick = seeded(seed * 7919);
    act(s, "id0", { type: "start" }, rng);
    playOut(s, rng, (st, seat) => {
      const best = botMove(st, seat, () => 0.999), a = botMove(st, seat, pick);
      stat[level][0]++; if (JSON.stringify(a) !== JSON.stringify(best)) stat[level][1]++;
      act(structuredClone(st), st.players[seat].id, a, rng);
    });
  }
  const rate = (l) => stat[l][1] / stat[l][0];
  assert.ok(Math.abs(rate("hard") - ERR.hard) < 0.02, `hard ${rate("hard")}`);
  assert.ok(Math.abs(rate("normal") - ERR.normal) < 0.04, `normal ${rate("normal")}`);
});

test("lobby: only the host adds or removes bots, only between games, and the table caps at 8", () => {
  const s = createRoom("ABCD", "Host", "id0"); join(s, "Guest", "id1");
  assert.throws(() => act(s, "id1", { type: "addBot", level: "hard" }), /host/);
  assert.throws(() => act(s, "id0", { type: "addBot", level: "godlike" }), /Normal or Hard/);
  act(s, "id0", { type: "addBot", level: "normal" }); act(s, "id0", { type: "addBot", level: "hard" });
  assert.deepEqual(s.players.slice(2).map((p) => [p.bot, p.level]), [[true, "normal"], [true, "hard"]]);
  assert.ok(s.players[2].id.startsWith("bot-") && s.players[2].id !== s.players[3].id);
  const v = view(s, "id0", ["id0"]);
  assert.ok(v.players[2].bot && v.players[2].level === "normal" && v.players[2].online && !v.players[1].online);
  assert.throws(() => act(s, "id1", { type: "removeBot", seat: 2 }), /host/);
  assert.throws(() => act(s, "id0", { type: "removeBot", seat: 1 }), /bot/);
  act(s, "id0", { type: "removeBot", seat: 2 }); assert.equal(s.players.length, 3);
  while (s.players.length < 8) act(s, "id0", { type: "addBot", level: "hard" });
  assert.throws(() => act(s, "id0", { type: "addBot", level: "hard" }), /full/);
  act(s, "id0", { type: "start" });
  assert.throws(() => act(s, "id0", { type: "addBot", level: "hard" }), /between games/);
  assert.throws(() => act(s, "id0", { type: "removeBot", seat: 2 }), /between games/);
});

test("a lone host plus one bot can start", () => {
  const s = createRoom("ABCD", "Host", "id0");
  assert.throws(() => act(s, "id0", { type: "start" }), /at least 2/);
  act(s, "id0", { type: "addBot", level: "normal" });
  act(s, "id0", { type: "start" });
  assert.equal(s.phase, "draft");
});
