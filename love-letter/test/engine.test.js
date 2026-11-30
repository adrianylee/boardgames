import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, CARDS, GOAL, result } from "../src/engine.js";

let seed = 1;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
function table(n, s0 = 3) { seed = s0; const s = createRoom("ABCD", "P0", "id0"); for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i); act(s, "id0", { type: "start" }, rng); return s; }

test("deck has 21 cards; 2 players set 3 aside face up", () => {
  assert.equal(Object.values(CARDS).reduce((a, c) => a + c.count, 0), 21);
  const s = table(2); assert.equal(s.faceUp.length, 3);
  assert.equal(s.deck.length + s.players.reduce((a, p) => a + p.hand.length, 0) + 1 + 3, 21);
});

test("Countess must be played with King or Prince; Princess discard knocks you out", () => {
  const s = table(3), p = s.players[s.turn];
  p.hand = [7, 8];
  assert.throws(() => act(s, p.id, { type: "play", index: 0, target: (s.turn + 1) % 3 }), /Countess/);
  act(s, p.id, { type: "play", index: 1 });
  const q = s.players[s.turn]; q.hand = [5, 1]; const victim = (s.turn + 1) % 3; s.players[victim].hand = [9]; s.players[victim].protected = false;
  act(s, q.id, { type: "play", index: 0, target: victim });
  assert.ok(s.players[victim].out);
});

test("random games always finish with a winner at the token goal", () => {
  for (let g = 0; g < 200; g++) {
    const n = 2 + (g % 5), s = table(n, 50 + g); let guard = 0;
    while (s.phase !== "over" && guard++ < 3000) {
      if (s.phase === "roundEnd") { act(s, "id0", { type: "next" }, rng); continue; }
      if (s.pending) { const p = s.players[s.pending.by]; act(s, p.id, { type: "chancellor", keep: 0 }); continue; }
      const pi = s.turn, p = s.players[pi];
      let done = false;
      for (const index of [0, 1]) for (let t = 0; t < n && !done; t++) for (const guess of [2, 3, 5, 9]) {
        if (done) break;
        const c = structuredClone(s);
        try { act(c, p.id, { type: "play", index, target: t, guess }, rng); Object.assign(s, c); done = true; } catch {}
      }
      if (!done) for (const index of [0, 1]) { try { act(s, p.id, { type: "play", index }, rng); done = true; break; } catch {} }
      assert.ok(done, `stuck: hand ${p.hand}`);
    }
    assert.equal(s.phase, "over");
    assert.ok(s.winners.every((i) => s.players[i].tokens >= GOAL[n]));
  }
});

test("result: null mid-game; the token winners share first and the rest are placed by tokens", () => {
  const s = table(3, 7);
  assert.equal(result(s), null);
  s.players[0].tokens = 4; s.players[1].tokens = 2; s.players[2].tokens = 0;
  s.phase = "over"; s.winners = [0];
  assert.deepEqual(result(s), { kind: "versus", mode: null, sides: [{ players: ["id0"], place: 1 }, { players: ["id1"], place: 2 }, { players: ["id2"], place: 3 }] });
  s.winners = [0, 1];
  assert.deepEqual(result(s).sides.map((x) => x.place), [1, 1, 3]);
});
