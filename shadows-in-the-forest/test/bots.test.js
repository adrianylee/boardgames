import test from "node:test";
import assert from "node:assert/strict";
import { playOne } from "../scripts/balance.mjs";

test("bot Shadowlings keep moving until they gather, and the bot lantern keeps sweeping", () => {
  const games = [11, 12, 13, 14, 15, 16].map((seed) => ({ seed, ...playOne(seed) }));
  for (const r of games) {
    assert.ok(r.idle < 0.25, `seed ${r.seed}: free Shadowlings stood still ${(100 * r.idle).toFixed(0)}% of the time`);
    assert.ok(r.stuck < 0.05, `seed ${r.seed}: the lantern stood still ${(100 * r.stuck).toFixed(0)}% of the time`);
    assert.ok(r.time < 30 || r.swept > 0.5, `seed ${r.seed}: the lantern lit only ${(100 * r.swept).toFixed(0)}% of the board`);
  }
  const idle = games.reduce((a, r) => a + r.idle, 0) / games.length;
  assert.ok(idle < 0.1, `on average free Shadowlings stood still ${(100 * idle).toFixed(0)}% of the time`);
});
