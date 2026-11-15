import test from "node:test";
import assert from "node:assert/strict";
import { DECK, shared, createRoom, join, act } from "../src/engine.js";

test("deck: 55 cards of 8 distinct symbols; every pair shares exactly one", () => {
  assert.equal(DECK.length, 55);
  for (const c of DECK) assert.equal(new Set(c).size, 8);
  for (let a = 0; a < DECK.length; a++) for (let b = a + 1; b < DECK.length; b++) assert.equal(shared(a, b).length, 1, `${a}/${b}`);
  assert.ok(Math.max(...DECK.flat()) <= 56);
});

function room(n, game) { const s = createRoom("ABCD", "P0", "id0"); for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i); act(s, "id0", { type: "game", game }); act(s, "id0", { type: "start" }); return s; }
const top = (a) => a[a.length - 1];

test("every mini-game runs to the end with correct taps; wrong taps lock out", () => {
  for (const game of ["tower", "well", "potato", "gift", "triplet"]) for (const n of [2, 3, 5]) {
    const s = room(n, game); let guard = 0;
    while (s.phase === "play" && guard++ < 2000) {
      const pi = guard % n, p = s.players[pi];
      p.lock = 0;
      if (game === "tower" || game === "well") act(s, p.id, { type: "match", sym: shared(top(s.center), top(p.pile))[0] });
      else if (game === "gift") { const ti = (pi + 1) % n; act(s, p.id, { type: "match", target: ti, sym: shared(top(s.center), top(s.players[ti].pile))[0] }); }
      else if (game === "potato") { if (!p.pile.length) continue; const ti = s.players.findIndex((q, i) => i !== pi && q.pile.length); act(s, p.id, { type: "match", target: ti, sym: shared(top(p.pile), top(s.players[ti].pile))[0] }); }
      else { const cnt = new Map(); s.board.forEach((c, i) => DECK[c].forEach((x) => cnt.set(x, [...(cnt.get(x) ?? []), i]))); const ix = [...cnt.values()].find((v) => v.length >= 3); act(s, p.id, { type: "triplet", cards: ix.slice(0, 3) }); }
    }
    assert.equal(s.phase, "over", `${game} n=${n}`);
  }
  const s = room(2, "tower"), p = s.players[0];
  const wrong = DECK[top(p.pile)].find((x) => !DECK[top(s.center)].includes(x));
  act(s, p.id, { type: "match", sym: wrong });
  assert.ok(p.lock > Date.now());
  assert.throws(() => act(s, p.id, { type: "match", sym: shared(top(s.center), top(p.pile))[0] }), /Too fast/);
});
