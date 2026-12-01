import test from "node:test";
import assert from "node:assert/strict";
import { DECK, PLANES, DECK_SIZES, shared, createRoom, join, act, result } from "../src/engine.js";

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
    if (game === "tower" || game === "well") { if (!p.pile.length) continue; act(s, p.id, { type: "match", sym: shared(top(s.center), top(p.pile), PLANES[s.plane])[0] }); }
    else if (game === "gift") { const ti = s.players.findIndex((q, i) => i !== pi && !q.out && q.pile.length); act(s, p.id, { type: "match", target: ti, sym: shared(top(s.center), top(s.players[ti].pile), PLANES[s.plane])[0] }); }
    else if (game === "potato") { if (!p.pile.length) continue; const ti = s.players.findIndex((q, i) => i !== pi && !q.out && q.pile.length); act(s, p.id, { type: "match", target: ti, sym: shared(top(p.pile), top(s.players[ti].pile), PLANES[s.plane])[0] }); }
    else {
      assert.equal(s.board.length, 9);
      const cnt = new Map(); s.board.forEach((c, i) => { if (c != null) PLANES[s.plane][c].forEach((x) => cnt.set(x, [...(cnt.get(x) ?? []), i])); });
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

test("bigger decks: 73 cards of 9 symbols and 91 cards of 10, every pair sharing exactly one", () => {
  for (const [q, n] of [[7, 57], [8, 73], [9, 91]]) {
    const D = PLANES[q];
    assert.equal(D.length, n, `order ${q} has ${n} cards`);
    for (const c of D) assert.equal(new Set(c).size, q + 1);
    assert.equal(new Set(D.flat()).size, n, `order ${q} uses ${n} symbols`);
    for (let a = 0; a < D.length; a++) for (let b = a + 1; b < D.length; b++) assert.equal(shared(a, b, D).length, 1, `order ${q}: ${a}/${b}`);
  }
  assert.deepEqual(DECK_SIZES, [55, 57, 73, 91]);
});

test("each deck size plays with its own deck", () => {
  for (const size of DECK_SIZES) for (const game of ["tower", "triplet", "well"]) {
    const s = room(3, game, { deck: size });
    const D = PLANES[s.plane], total = s.players.reduce((t, p) => t + p.pile.length, 0) + s.center.length + s.board.filter((c) => c != null).length + s.deck.length;
    assert.equal(total, size, `${game} uses all ${size} cards`);
    assert.equal(D[0].length, { 55: 8, 57: 8, 73: 9, 91: 10 }[size]);
    playOut(s);
  }
  const s = createRoom("ABCD", "P0", "id0");
  assert.throws(() => act(s, "id0", { type: "deckSize", n: 60 }), /deck sizes/);
});

test("every mini-game runs to the end; wrong taps cost a 3 second penalty", () => {
  for (const game of ["tower", "well", "potato", "gift", "triplet"]) for (const n of [2, 3, 5]) playOut(room(n, game));
  const s = room(2, "tower"), p = s.players[0];
  const wrong = DECK[top(p.pile)].find((x) => !DECK[top(s.center)].includes(x));
  act(s, p.id, { type: "match", sym: wrong });
  assert.ok(p.lock > Date.now() + 2500);
  assert.throws(() => act(s, p.id, { type: "match", sym: shared(top(s.center), top(p.pile), PLANES[s.plane])[0] }), /Penalty/);
});

test("the Well keeps going until one player is left; deck size and handicaps apply", () => {
  const s = room(4, "well", { deck: 55, handicap: [[1, 3]] });
  assert.equal(s.players.reduce((t, p) => t + p.pile.length, 0) + s.center.length, 55);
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

test("handicaps go up to +25 extra cards and stop there", () => {
  const s = room(2, "well", { deck: 91, handicap: [[0, 25]] });
  const sizes = s.players.map((p) => p.pile.length);
  assert.ok(sizes[0] - sizes[1] >= 25, `handicapped player holds 25 more (${sizes})`);
  const t = createRoom("ABCD", "P0", "id0");
  act(t, "id0", { type: "handicap", player: 0, n: 40 });
  assert.equal(t.players[0].handicap, 25);
});

test("result: null mid-game; every mini-game ranks its players and reports under its own mode", () => {
  for (const game of ["tower", "well", "potato", "gift", "triplet"]) {
    const s = room(3, game);
    assert.equal(result(s), null, game);
    playOut(s);
    const r = result(s);
    assert.equal(r.kind, "versus"); assert.equal(r.mode, game);
    assert.equal(r.sides.length, 3);
    assert.deepEqual(r.sides.filter((x) => x.place === 1).map((x) => x.players[0]).sort(), s.result.winners.map((i) => s.players[i].id).sort(), game);
    assert.ok(r.sides.every((x) => x.place >= 1 && x.place <= 3));
  }
});

test("result: a game the host stops does not count", () => {
  const s = room(2, "tower");
  act(s, "id0", { type: "stop" });
  assert.equal(s.phase, "over");
  assert.equal(result(s), null);
});

function trial() { const s = createRoom("ABCD", "P0", "id0"); act(s, "id0", { type: "start" }); return s; }
const match = (s) => shared(top(s.center), top(s.players[0].pile), PLANES[s.plane])[0];

test("time trial: the default and only mini-game for one player; others still need two", () => {
  const s = createRoom("ABCD", "P0", "id0");
  assert.equal(s.game, "time-trial");
  for (const game of ["tower", "well", "potato", "gift", "triplet"]) {
    act(s, "id0", { type: "game", game });
    assert.throws(() => act(s, "id0", { type: "start" }), /at least 2 players/, game);
  }
  join(s, "P1", "id1");
  assert.throws(() => act(s, "id0", { type: "game", game: "time-trial" }), /one player/);
  const t = createRoom("ABCD", "P0", "id0"); join(t, "P1", "id1");
  assert.equal(t.game, "tower", "a second player moves the table off Time Trial");
});

test("time trial: a correct match flips to the next card; a wrong tap locks out for 2 s", () => {
  const s = trial(), p = s.players[0];
  assert.equal(s.phase, "play");
  assert.equal(p.pile.length + s.center.length, 55);
  const next = top(p.pile);
  act(s, "id0", { type: "match", sym: match(s) });
  assert.equal(top(s.center), next);
  assert.equal(p.pile.length, 53);
  const wrong = DECK[top(p.pile)].find((x) => !DECK[top(s.center)].includes(x));
  act(s, "id0", { type: "match", sym: wrong });
  assert.ok(p.lock > Date.now() + 1500 && p.lock <= Date.now() + 2000);
  assert.equal(p.pile.length, 53, "a wrong tap does not advance");
  assert.throws(() => act(s, "id0", { type: "match", sym: match(s) }), /Penalty/);
});

test("time trial: clearing the deck ends it and result() reports the server time", () => {
  const s = trial();
  assert.equal(result(s), null);
  s.started -= 42345;
  while (s.phase === "play") act(s, "id0", { type: "match", sym: match(s) });
  assert.equal(s.players[0].pile.length, 0);
  const { seconds, ...rest } = result(s);
  assert.deepEqual(rest, { kind: "solo", mode: "time-trial", players: ["id0"] });
  assert.ok(seconds >= 42.3 && seconds < 44, `${seconds}`);
  assert.equal(seconds, Math.round(seconds * 10) / 10, "one decimal");
});

test("time trial: a run stopped early or still going does not count", () => {
  const s = trial();
  for (let i = 0; i < 10; i++) act(s, "id0", { type: "match", sym: match(s) });
  assert.equal(result(s), null);
  act(s, "id0", { type: "stop" });
  assert.equal(result(s), null);
});
