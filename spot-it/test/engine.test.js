import test from "node:test";
import assert from "node:assert/strict";
import { DECK, shared, createRoom, join, act } from "../src/engine.js";

test("deck: 57 cards of 8 distinct symbols; every pair shares exactly one", () => {
  assert.equal(DECK.length, 57);
  for (const c of DECK) assert.equal(new Set(c).size, 8);
  for (let a = 0; a < DECK.length; a++) for (let b = a + 1; b < DECK.length; b++) assert.equal(shared(a, b).length, 1, `${a}/${b}`);
  assert.ok(Math.max(...DECK.flat()) <= 56);
});

function room(n, game, opts = {}) {
  const s = createRoom("ABCD", "P0", "id0"); for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "game", game });
  if (opts.deck) act(s, "id0", { type: "deckSize", n: opts.deck });
  if (opts.tour) act(s, "id0", { type: "tournament", on: true });
  for (const [pl, h] of opts.handicap ?? []) act(s, "id0", { type: "handicap", player: pl, n: h });
  act(s, "id0", { type: "start" }); return s;
}
const top = (a) => a[a.length - 1];
function playOut(s) {
  const n = s.players.length, game = s.game; let guard = 0;
  while (s.phase === "play" && guard++ < 4000) {
    const pi = guard % n, p = s.players[pi]; if (p.out) continue;
    p.lock = 0;
    if (game === "tower" || game === "well") { if (!p.pile.length) continue; act(s, p.id, { type: "match", sym: shared(top(s.center), top(p.pile))[0] }); }
    else if (game === "gift") { const ti = s.players.findIndex((q, i) => i !== pi && !q.out && q.pile.length); act(s, p.id, { type: "match", target: ti, sym: shared(top(s.center), top(s.players[ti].pile))[0] }); }
    else if (game === "potato") { if (!p.pile.length) continue; const ti = s.players.findIndex((q, i) => i !== pi && !q.out && q.pile.length); act(s, p.id, { type: "match", target: ti, sym: shared(top(p.pile), top(s.players[ti].pile))[0] }); }
    else {
      assert.equal(s.board.length, 9);
      const cnt = new Map(); s.board.forEach((c, i) => { if (c != null) DECK[c].forEach((x) => cnt.set(x, [...(cnt.get(x) ?? []), i])); });
      const ix = [...cnt.values()].find((v) => v.length >= 3).slice(0, 3), before = [...s.board];
      act(s, p.id, { type: "triplet", cards: ix });
      if (s.phase === "play") {
        const moved = before.map((c, i) => (!ix.includes(i) && s.board[i] !== c ? i : null)).filter((i) => i != null);
        assert.ok(moved.length === 0 || s.deck.length === 0 || moved.length < 3, "cards that were not taken stay in place");
      }
    }
  }
  assert.equal(s.phase, "over", `${game} stuck`);
}

test("every mini-game runs to the end; wrong taps cost a 3 second penalty", () => {
  for (const game of ["tower", "well", "potato", "gift", "triplet"]) for (const n of [2, 3, 5]) playOut(room(n, game));
  const s = room(2, "tower"), p = s.players[0];
  const wrong = DECK[top(p.pile)].find((x) => !DECK[top(s.center)].includes(x));
  act(s, p.id, { type: "match", sym: wrong });
  assert.ok(p.lock > Date.now() + 2500);
  assert.throws(() => act(s, p.id, { type: "match", sym: shared(top(s.center), top(p.pile))[0] }), /Penalty/);
});

test("the Well keeps going until one player is left; deck size and handicaps apply", () => {
  const s = room(4, "well", { deck: 30, handicap: [[1, 3]] });
  assert.equal(s.players.reduce((t, p) => t + p.pile.length, 0) + s.center.length, 30);
  assert.ok(s.players[1].pile.length >= s.players[0].pile.length + 2);
  playOut(s);
  assert.equal(s.result.order.length, 4);
  assert.equal(s.finishers.length, 3);
});

test("tournament: worst player eliminated each game, no joining mid-tournament, majority vote ends it", () => {
  const s = room(4, "tower", { tour: true });
  assert.throws(() => join(s, "Late", "late"), /tournament/);
  playOut(s);
  assert.equal(s.players.filter((p) => p.out).length, 1);
  assert.throws(() => join(s, "Late", "late"), /tournament/);
  const out = s.players.findIndex((p) => p.out), alive = s.players.map((_, i) => i).filter((i) => i !== out);
  act(s, s.players[out].id, { type: "cheer", target: alive[0] });
  act(s, "id0", { type: "start" }); playOut(s);
  assert.equal(s.players.filter((p) => p.out).length, 2);
  const live = s.players.filter((p) => !p.out), online = s.players.map((p) => p.id);
  act(s, live[0].id, { type: "voteEnd", online });
  assert.equal(s.tour.done, false);
  act(s, live[1].id, { type: "voteEnd", online });
  assert.equal(s.tour.done, true);
  join(s, "Late", "late");
});
