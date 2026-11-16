import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, start, scoreEpoch, CIV, MON } from "../src/engine.js";
import "../public/hints.js";

const { hints, spaces, ROW } = globalThis.RaHints;

// Deterministic RNG so a failure names a reproducible seed.
const rng = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const KINDS = ["pharaoh", "nile", "flood", "god", "gold", "trader", ...CIV, ...MON];

function table(n, seed, { epoch, traders }) {
  const r = rng(seed), s = createRoom("T", "P0", "p0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  s.options.traders = traders;
  start(s, r);
  s.epoch = epoch;
  for (const p of s.players) {
    p.tiles = {};
    for (const t of KINDS) { const k = Math.floor(r() * 6) - 2; if (k > 0 && (traders || t !== "trader")) p.tiles[t] = k; }
    p.crates = traders ? Math.floor(r() * 4) : 0;
    for (const d of p.suns) { if (r() < 0.4) d.v = 1 + Math.floor(r() * 16); d.used = r() < 0.5; }
  }
  // Force ties now and then: they decide the most/fewest outcomes.
  if (r() < 0.3) for (const p of s.players) p.tiles.pharaoh = 2;
  if (r() < 0.2) for (const p of s.players) p.suns = [{ v: 5, used: false }, { v: 9, used: true }];
  return s;
}

test("every badge's current value equals what scoreEpoch awards for that space", () => {
  let checked = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const n = 2 + (seed % 4), epoch = 1 + (seed % 3), traders = seed % 2 === 0;
    const s = table(n, seed, { epoch, traders }), rows = scoreEpoch(s);
    s.players.forEach((_, i) => {
      for (const space of spaces) {
        if (space === "trade" && !traders) continue;
        const h = hints(space, s.players, i), when = h.epoch ? "epoch" : "game";
        // Game-end spaces only count in the final epoch's scoring.
        const awarded = when === "game" && epoch < 3 ? 0 : rows[i][ROW[space]];
        if (when === "game" && epoch < 3) assert.equal(rows[i][ROW[space]], 0, `seed ${seed}: ${space} scored before the end`);
        else assert.equal(h[when].now, awarded, `seed ${seed}, player ${i}, ${space}`);
        checked++;
      }
    });
    // The badges cover every scoring row: nothing the engine awards is missing from the board.
    const covered = rows.map((r, i) => spaces.filter((sp) => sp !== "trade" || traders).reduce((t, sp) => { const h = hints(sp, s.players, i); return t + (h.epoch ? h.epoch.now : epoch === 3 ? h.game.now : 0); }, 0));
    rows.forEach((r, i) => assert.equal(covered[i], r.total, `seed ${seed}, player ${i}: badge sum vs epoch total`));
  }
  assert.ok(checked > 3000);
});

test("game-end spaces show the value of the current set in the final scoring", () => {
  const s = table(3, 7, { epoch: 3, traders: false });
  s.players[0].tiles = { pyramids: 4, sphinx: 1, temple: 3 };
  const rows = scoreEpoch(s);
  // 3 types = 3, four Pyramids +10, three Temples +5.
  assert.equal(hints("mon", s.players, 0).game.now, 18);
  assert.equal(rows[0].mon, 18);
});

test("stakes name the outcome that applies now", () => {
  const P = [{ tiles: { pharaoh: 4 }, suns: [{ v: 13 }] }, { tiles: { pharaoh: 1 }, suns: [{ v: 2 }] }, { tiles: { pharaoh: 2 }, suns: [{ v: 5 }] }];
  const most = hints("pharaoh", P, 0).epoch, fewest = hints("pharaoh", P, 1).epoch, middle = hints("pharaoh", P, 2).epoch;
  assert.deepEqual([most.now, fewest.now, middle.now], [5, -2, 0]);
  assert.deepEqual(most.stakes.map((x) => [x.v, x.on]), [[5, true], [-2, false]]);
  assert.deepEqual(fewest.stakes.map((x) => x.on), [false, true]);
  assert.deepEqual(middle.stakes.map((x) => x.on), [false, false]);
  assert.deepEqual(hints("sun", P, 1).game.stakes.map((x) => [x.v, x.on]), [[5, false], [-5, true]]);
  const tied = P.map(() => ({ tiles: { pharaoh: 3 }, suns: [] }));
  assert.equal(hints("pharaoh", tied, 0).epoch.now, 0);
  assert.ok(hints("pharaoh", tied, 0).epoch.stakes.every((x) => !x.on));
});

test("Nile scores only with a Flood; Civilization by distinct types", () => {
  const one = (tiles) => [{ tiles, suns: [] }, { tiles: {}, suns: [] }];
  assert.equal(hints("river", one({ nile: 4 }), 0).epoch.now, 0);
  assert.equal(hints("river", one({ nile: 4, flood: 1 }), 0).epoch.now, 5);
  assert.equal(hints("civ", one({}), 0).epoch.now, -5);
  assert.equal(hints("civ", one({ art: 3, writing: 1 }), 0).epoch.now, 0);
  assert.equal(hints("civ", one({ art: 1, writing: 1, religion: 1 }), 0).epoch.now, 5);
  assert.equal(hints("civ", one({ art: 1, writing: 1, religion: 1, astronomy: 1, agriculture: 2 }), 0).epoch.now, 15);
});
