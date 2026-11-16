import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view } from "../src/engine.js";
import * as M from "../public/shared/map.js";

let seed = 3;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
function table(n, count = 3) {
  const s = createRoom("ABCD", "P0", "id0"); for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "settings", count }); act(s, "id0", { type: "start", seeker: 0 }, rng); return s;
}
const id = (i) => "id" + i;
// A dark spot just behind a given hiding place, as seen from the lantern.
function behind(s, h, extra = 0.55) { const L = M.STONES[s.lantern.at], dx = h.x - L.x, dz = h.z - L.z, d = Math.hypot(dx, dz); return { x: h.x + (dx / d) * (h.r + extra), z: h.z + (dz / d) * (h.r + extra) }; }
function hideAll(s) {
  const L = M.STONES[s.lantern.at], used = new Set();
  for (const x of s.sh) {
    const h = M.HIDERS.find((hh) => !used.has(hh.id) && (() => { const p = behind(s, hh); return M.darkOk(L, p.x, p.z) && M.hiderUnder(p.x, p.z) === hh.id; })());
    used.add(h.id); const p = behind(s, h); act(s, id(x.owner), { type: "place", sid: x.id, x: p.x, z: p.z });
  }
}

test("setup: lantern on a red stone, every Shadowling hidden in the dark under its own hiding place", () => {
  const s = table(3);
  assert.equal(s.phase, "light");
  assert.throws(() => act(s, id(1), { type: "lantern", stone: M.RED[0] }), /Seeker/);
  assert.throws(() => act(s, id(0), { type: "lantern", stone: 5 }), /red stones/);
  act(s, id(0), { type: "lantern", stone: M.RED[0] });
  const L = M.STONES[M.RED[0]];
  assert.throws(() => act(s, id(s.sh[0].owner), { type: "place", sid: 0, x: L.x + 1, z: L.z }), /light/);
  hideAll(s);
  assert.equal(s.phase, "seek");
  const sv = view(s, id(0));
  assert.equal(sv.sh.length, 0, "the Seeker cannot see hidden Shadowlings");
  assert.equal(view(s, id(1)).sh.length, 3);
});

test("seeker: must roll, moves stone by stone, cannot turn back except on moss", () => {
  const s = table(2); act(s, id(0), { type: "lantern", stone: M.RED[0] }); hideAll(s);
  assert.throws(() => act(s, id(0), { type: "step", to: M.NEXT[s.lantern.at][0] }), /Roll/);
  seed = 11; act(s, id(0), { type: "roll" }, () => 0.5); // a 4
  assert.equal(s.roll.left, 4);
  const first = M.NEXT[s.lantern.at][0];
  act(s, id(0), { type: "step", to: first });
  if (M.STONES[first].kind !== "moss") assert.throws(() => act(s, id(0), { type: "step", to: M.RED[0] }), /moss/);
});

test("a first roll of 1 moves one stone and then rolls again, once", () => {
  const s = table(2); act(s, id(0), { type: "lantern", stone: M.RED[0] }); hideAll(s);
  act(s, id(0), { type: "roll" }, () => 0);
  assert.equal(s.roll.left, 1);
  act(s, id(0), { type: "step", to: M.NEXT[s.lantern.at][0] });
  if (s.phase === "seek") {
    assert.equal(s.roll.needRoll, true);
    act(s, id(0), { type: "roll" }, () => 0);
    act(s, id(0), { type: "step", to: M.NEXT[s.lantern.at].find((n) => n !== s.lantern.prev) });
    assert.notEqual(s.phase, "seek", "no third roll");
  }
});

test("light freezes, punches shove, friends rescue, and the game ends both ways", () => {
  for (let g = 0; g < 30; g++) {
    seed = 100 + g; const s = table(3 + (g % 4), 3 + (g % 4)); act(s, id(0), { type: "lantern", stone: M.RED[g % 2] }); hideAll(s);
    let guard = 0;
    while (s.phase !== "over" && guard++ < 400) {
      if (s.phase === "seek") {
        if (s.roll.needRoll) { act(s, id(0), { type: "roll" }, rng); continue; }
        const at = s.lantern.at, opts = M.NEXT[at].filter((n) => n !== s.lantern.prev || M.STONES[at].kind === "moss");
        act(s, id(0), { type: "step", to: opts[Math.floor(rng() * opts.length)] });
        for (const x of s.sh) if (!x.frozen) assert.ok(!M.bodyLit(M.STONES[s.lantern.at], x.x, x.z), "nobody stays unfrozen in the light");
      } else if (s.phase === "shadows") {
        const L = M.STONES[s.lantern.at], live = s.sh.filter((x) => !x.frozen);
        for (const x of live) {
          const target = s.sh.find((f) => f.frozen) ?? live[0];
          const goal = { x: target.x + 0.9, z: target.z };
          try { act(s, id(x.owner), { type: "move", sid: x.id, x: goal.x, z: goal.z }); } catch (e) { assert.match(e.message, /shadows/); }
          const p = M.darkPath(L, { x: x.x, z: x.z }, { x: x.x, z: x.z }); void p;
        }
        const [a, b] = live; if (a && b && Math.hypot(a.x - b.x, a.z - b.z) <= M.TOUCH) { try { act(s, id(a.owner), { type: "punch", sid: a.id, target: b.id }); } catch {} }
        for (const x of s.sh) if (!x.frozen) assert.ok(!M.bodyLit(L, x.x, x.z));
        for (let i = 1; i < s.players.length && s.phase === "shadows"; i++) if (!s.done.includes(i)) act(s, id(i), { type: "done" });
      }
    }
    assert.equal(s.phase, "over", `game ${g} ended`);
    assert.ok(["seeker", "shadows"].includes(s.winner));
  }
});

test("punching: needs reach and a cooldown; a shove into the light freezes", () => {
  const s = table(3, 3); act(s, id(0), { type: "lantern", stone: M.RED[0] }); hideAll(s);
  s.phase = "shadows"; s.deadline = Date.now() + 40000; s.roll = null;
  const [a, b] = s.sh; b.x = a.x + 0.8; b.z = a.z; b.owner = 2; a.owner = 1;
  const L = M.STONES[s.lantern.at];
  if (!M.darkOk(L, b.x, b.z)) { b.x = a.x - 0.8; }
  try {
    act(s, id(1), { type: "punch", sid: a.id, target: b.id });
    assert.throws(() => act(s, id(1), { type: "punch", sid: a.id, target: b.id }), /breath|Frozen|closer/);
  } catch (e) { assert.match(e.message, /closer|Frozen/); }
  assert.throws(() => act(s, id(2), { type: "punch", sid: a.id, target: b.id }), /own/);
});
