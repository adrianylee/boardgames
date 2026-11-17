import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { PLANES } from "../src/engine.js";

const pub = new URL("../public/", import.meta.url);
const { SYM, FOOT, LAYOUT, layoutCard } = vm.runInNewContext(
  ["footprints.js", "symbols.js"].map((f) => readFileSync(new URL(f, pub), "utf8")).join("\n") + "\n;({ SYM, FOOT, LAYOUT, layoutCard })",
);

// The ink circle of each symbol: box half-side times its measured footprint, in card radii.
const circles = (placed) => placed.map((l) => ({ s: l.s, x: (l.x - 50) / 50, y: (l.y - 50) / 50, r: (l.d / 100) * FOOT[l.s] }));
function check(placed, label) {
  const c = circles(placed);
  for (const a of c) assert.ok(Math.hypot(a.x, a.y) + a.r <= LAYOUT.rim + 1e-9, `${label}: ${a.s} pokes past the rim`);
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
    const [a, b] = [c[i], c[j]], d = Math.hypot(a.x - b.x, a.y - b.y);
    assert.ok(d >= LAYOUT.hover * Math.max(a.r, b.r) + Math.min(a.r, b.r) + LAYOUT.gap - 1e-9, `${label}: ${a.s} and ${b.s} overlap (gap ${(d - a.r - b.r).toFixed(4)})`);
  }
  const rs = c.map((a) => a.r);
  return Math.max(...rs) / Math.min(...rs);
}

test("every symbol has a measured footprint", () => {
  assert.equal(SYM.length, 91);
  assert.equal(new Set(SYM).size, 91);
  for (const s of SYM) assert.ok(FOOT[s] > 0.5 && FOOT[s] < 2, `footprint for ${s}`);
  assert.ok(SYM.includes("@puppy") && SYM.includes("@dog") && !SYM.includes("@pea"));
});

test("real cards of all three decks: no two symbols overlap, sizes span 3x", () => {
  let cards = 0, ratios = [];
  for (const [plane, deck] of Object.entries(PLANES)) deck.forEach((card, i) => { ratios.push(check(layoutCard(card.map((s) => SYM[s]), i * 7 + 3), `plane ${plane} card ${i}`)); cards++; });
  assert.equal(cards, 57 + 73 + 91);
  for (const r of ratios) assert.ok(r > 2.99 && r < 3.01, `size ratio ${r}`);
});

test("random symbol sets and seeds: still no overlap, with the drawings forced in", () => {
  let x = 12345; const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const n of [8, 9, 10]) for (let seed = 0; seed < 300; seed++) {
    const pool = SYM.filter((s) => s[0] !== "@"), keys = ["@puppy", "@dog"];
    while (keys.length < n) { const s = pool[Math.floor(rnd() * pool.length)]; if (!keys.includes(s)) keys.push(s); }
    check(layoutCard(keys, seed), `n ${n} seed ${seed}`);
  }
});
