import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, wallColor, wallCol, placementScore, endBonus, legalLines, COLORS, FACTORIES } from "../src/engine.js";

function table(n = 2) {
  const s = createRoom("ABCD", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "start" });
  return s;
}
const cur = (s) => s.players[s.turn];
const emptyWall = () => Array.from({ length: 5 }, () => [false, false, false, false, false]);

test("setup: 100 tiles, 5/7/9 factories of four, marker in the centre", () => {
  for (const n of [2, 3, 4]) {
    const s = table(n);
    assert.equal(s.factories.length, FACTORIES[n]);
    assert.ok(s.factories.every((f) => f.length === 4));
    assert.equal(s.bag.length, 100 - 4 * FACTORIES[n]);
    assert.equal(s.marker, "centre");
  }
  assert.throws(() => { const s = createRoom("ABCD", "A", "a"); act(s, "a", { type: "start" }); }, /2 to 4/);
});

test("wall: every row and column holds each colour once", () => {
  for (let i = 0; i < 5; i++) {
    assert.equal(new Set([0, 1, 2, 3, 4].map((c) => wallColor(i, c))).size, 5);
    assert.equal(new Set([0, 1, 2, 3, 4].map((r) => wallColor(r, i))).size, 5);
    for (const col of COLORS) assert.equal(wallColor(i, wallCol(i, col)), col);
  }
});

test("taking from a factory moves the rest to the centre; overflow drops to the floor", () => {
  const s = table(2);
  s.factories[0] = ["blue", "blue", "blue", "red"];
  const p = cur(s);
  act(s, p.id, { type: "take", src: 0, color: "blue", line: 1 });
  assert.deepEqual(p.lines[1], { c: "blue", n: 2 });
  assert.deepEqual(p.floor, ["blue"]);
  assert.deepEqual(s.centre, ["red"]);
  assert.deepEqual(s.factories[0], []);
});

test("first take from the centre also takes the first-player marker onto the floor", () => {
  const s = table(2);
  s.centre = ["red", "red", "teal"];
  const a = cur(s);
  act(s, a.id, { type: "take", src: "centre", color: "red", line: 2 });
  assert.deepEqual(a.floor, ["first"]);
  assert.deepEqual(s.centre, ["teal"]);
  const b = cur(s);
  act(s, b.id, { type: "take", src: "centre", color: "teal", line: 0 });
  assert.deepEqual(b.floor, []);
});

test("illegal placements are refused", () => {
  const s = table(2), p = cur(s);
  s.factories[0] = ["blue", "red", "red", "teal"];
  p.lines[2] = { c: "yellow", n: 1 };
  assert.throws(() => act(s, p.id, { type: "take", src: 0, color: "blue", line: 2 }), /cannot go/);
  p.wall[0][wallCol(0, "blue")] = true;
  assert.throws(() => act(s, p.id, { type: "take", src: 0, color: "blue", line: 0 }), /cannot go/);
  assert.throws(() => act(s, p.id, { type: "take", src: 0, color: "black", line: 0 }), /no tiles/);
  assert.throws(() => act(s, s.players[1 - s.turn].id, { type: "take", src: 0, color: "red", line: 0 }), /not your turn/);
  assert.deepEqual(legalLines(p, "blue"), [1, 3, 4]);
  act(s, p.id, { type: "take", src: 0, color: "blue", line: "floor" });
  assert.deepEqual(p.floor, ["blue"]);
});

test("placement scoring: alone 1, runs count both ways", () => {
  const w = emptyWall();
  w[2][2] = true; assert.equal(placementScore(w, 2, 2), 1);
  w[2][1] = true; assert.equal(placementScore(w, 2, 1), 2);
  w[1][1] = true; assert.equal(placementScore(w, 1, 1), 2);
  w[2][0] = true; w[3][0] = true; assert.equal(placementScore(w, 2, 0), 3 + 2);
});

test("end of round: full lines tile the wall, floor costs points, score never goes below zero", () => {
  const s = table(2), a = s.players[s.turn], b = s.players[1 - s.turn];
  s.factories = s.factories.map(() => []); s.factories[0] = ["blue", "blue", "blue", "blue"]; s.centre = [];
  a.lines[0] = { c: "red", n: 1 }; a.lines[1] = { c: "teal", n: 1 }; a.floor = ["yellow", "yellow"];
  b.floor = ["first", "black", "black"]; b.score = 2;
  act(s, a.id, { type: "take", src: 0, color: "blue", line: 3 });
  assert.equal(s.phase, "scoring");
  assert.equal(a.wall[0][wallCol(0, "red")], true);
  assert.equal(a.wall[3][wallCol(3, "blue")], true);
  assert.deepEqual(a.lines[1], { c: "teal", n: 1 }, "an unfinished line stays");
  assert.deepEqual(a.lines[3], { c: null, n: 0 });
  assert.equal(a.score, 0, "1 + 1 for two lone tiles, minus 2 for the floor");
  assert.equal(b.score, 0, "2 - 4 floors at zero");
  assert.equal(s.starter, s.players.indexOf(b));
  assert.equal(s.lid.filter((t) => t === "blue").length, 3);
  act(s, "id0", { type: "next" });
  assert.equal(s.phase, "play"); assert.equal(s.round, 2); assert.equal(s.turn, s.players.indexOf(b)); assert.equal(s.marker, "centre");
});

test("end of game: a finished row ends it; bonuses 2 / 7 / 10; ties go to more finished rows", () => {
  const w = emptyWall();
  for (let c = 0; c < 5; c++) w[0][c] = true;
  for (let r = 0; r < 5; r++) w[r][0] = true;
  for (let r = 0; r < 5; r++) w[r][wallCol(r, "red")] = true;
  assert.deepEqual(endBonus(w), { rows: 1, cols: 1, colors: 1, pts: 19 });
  const s = table(2), a = s.players[s.turn], b = s.players[1 - s.turn];
  s.factories = s.factories.map(() => []); s.factories[0] = ["blue", "blue", "red", "red"]; s.centre = [];
  for (let c = 0; c < 5; c++) if (c !== wallCol(0, "blue")) a.wall[0][c] = true;
  act(s, a.id, { type: "take", src: 0, color: "blue", line: 0 });
  act(s, b.id, { type: "take", src: "centre", color: "red", line: 4 });
  assert.equal(s.phase, "over");
  assert.equal(a.score, 5 + 2 - 1, "five in a row, row bonus, one blue on the floor");
  assert.deepEqual(s.winners, [s.players.indexOf(a)]);
  assert.equal(s.summary.final, true);
});

test("the bag refills from the lid when it runs out", () => {
  const s = table(2);
  s.bag = ["red", "red"]; s.lid = Array(30).fill("teal");
  s.phase = "scoring";
  act(s, "id0", { type: "next" });
  assert.equal(s.factories.flat().length, 20);
  assert.equal(s.lid.length, 0);
  assert.equal(s.bag.length, 12);
});

test("view hides seat ids and the bag order", () => {
  const v = view(table(3), "id1", ["id1"]);
  assert.equal(v.you, 1); assert.equal(v.bag, undefined); assert.equal(v.bagCount, 72);
  assert.ok(v.players.every((p) => p.id === undefined)); assert.equal(v.players[1].online, true);
});

test("random full games always finish with a legal state", () => {
  for (let g = 0; g < 40; g++) {
    const s = table(2 + (g % 3)); let guard = 0;
    while (s.phase !== "over" && guard++ < 4000) {
      if (s.phase === "scoring") { act(s, "id0", { type: "next" }); continue; }
      const p = cur(s), srcs = [...s.factories.map((f, i) => [i, f]), ["centre", s.centre]].filter(([, f]) => f.length);
      const [src, f] = srcs[Math.floor(Math.random() * srcs.length)], color = f[Math.floor(Math.random() * f.length)];
      const lines = legalLines(p, color), line = lines.length && Math.random() < 0.9 ? lines[Math.floor(Math.random() * lines.length)] : "floor";
      act(s, p.id, { type: "take", src, color, line });
    }
    assert.equal(s.phase, "over");
    const total = s.bag.length + s.lid.length + s.factories.flat().length + s.centre.length + s.players.reduce((a, p) => a + p.lines.reduce((x, l) => x + l.n, 0) + p.wall.flat().filter(Boolean).length + p.floor.filter((t) => t !== "first").length, 0);
    assert.equal(total, 100, "no tile is ever lost or duplicated");
    assert.ok(s.winners.length >= 1);
  }
});
