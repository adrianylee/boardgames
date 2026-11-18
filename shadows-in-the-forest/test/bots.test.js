import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, tick } from "../src/engine.js";
import { playOne, playSolo } from "../scripts/balance.mjs";

test("team bots walk to a frozen friend and hold still until it thaws", () => {
  for (const level of ["normal", "hard"]) {
    const s = createRoom("ABCD", "P0", "p0");
    join(s, "P1", "p1");
    act(s, "p0", { type: "start", seeker: 0 }, () => 0.3);
    s.map = { seed: 1, obstacles: [{ id: 0, type: "L", x: 14, z: 0, r: 1.45, h: 4.4, ux: 0, uz: 0 }], spawns: s.map.spawns };
    s.phase = "play"; s.ready = 0; s.lamp.reach = 6;
    const [f, ...rest] = s.sh;
    for (const x of s.sh) x.bot = { name: "B" + x.id, level };
    f.x = 18; f.z = 0; f.frozen = true;
    rest.forEach((x, k) => { x.x = 18 + 4 + k; x.z = 6; });
    let held = 0;
    for (let t = 0; t < 12 && f.frozen; t += 0.05) { tick(s, 0.05, ["p1"]); if (f.thaw > 0) held = Math.max(held, f.thaw); }
    assert.equal(f.frozen, false, `${level} bots thaw their friend`);
    assert.ok(held >= s.rules.thaw - 0.06, `${level}: the touch was never broken`);
  }
});

test("solo bots keep moving, and the bot lantern keeps sweeping", () => {
  for (const seed of [21, 22, 23]) {
    const r = playSolo(seed, {}, 4, "hard");
    assert.ok(r.catches > 0, `seed ${seed}: the lantern caught someone`);
  }
  const team = [11, 12, 13].map((seed) => ({ seed, ...playOne(seed, {}, "hard") }));
  for (const r of team) {
    assert.ok(r.stuck < 0.05, `seed ${r.seed}: the lantern stood still ${(100 * r.stuck).toFixed(0)}% of the time`);
    assert.ok(r.time < 30 || r.swept > 0.5, `seed ${r.seed}: the lantern lit only ${(100 * r.swept).toFixed(0)}% of the board`);
  }
});
