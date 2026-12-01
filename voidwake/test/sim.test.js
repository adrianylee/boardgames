// Full games played by bots at every player count, with and without Leaders and Legacies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, autoMove, waitingOn, view, result } from "../src/engine.js";
import { SETUPS } from "../src/data.js";

function conserve(s) {
  const g = s.game;
  g.players.forEach((P, p) => {
    let ships = P.ships, ports = P.starports, cities = P.cityBoard.filter(Boolean).length;
    for (const b of Object.values(g.board)) {
      const sh = b.ships[p]; if (sh) { assert.ok(sh[0] >= 0 && sh[1] >= 0, "negative ships"); ships += sh[0] + sh[1]; }
      for (const x of b.buildings) if (x.p === p) x.kind === "city" ? cities++ : ports++;
    }
    for (const Q of g.players) for (const t of Q.trophies) if (t.owner === p) { if (t.kind === "ship") ships++; if (t.kind === "city") cities++; if (t.kind === "starport") ports++; }
    const hated = P.leader === "l10" && g.phase !== "draft";
    assert.equal(ships, hated ? 13 : 15, `ships for seat ${p}`);
    assert.equal(ports, 5, `starports for seat ${p}`);
    assert.equal(cities, 5 - P.scrapped.length, `cities for seat ${p}`);
    assert.ok(P.envoys >= 0, "negative envoys");
  });
  for (const r of ["alloy", "fuel", "arms", "artifact", "psi"]) {
    let n = 0;
    for (const P of g.players) n += P.res.filter((x) => x === r).length + (P.vault === r) + (P.over ?? []).filter((x) => x === r).length;
    assert.ok(n <= 5, `too many ${r}`);
  }
}

function play(n, opts, seed) {
  const s = createRoom("TEST", "Host", "h", seed);
  act(s, "h", { type: "opts", opts });
  for (let i = 1; i < n; i++) act(s, "h", { type: "addBot" });
  s.players[0].bot = true; // the host is played by the bot too
  act(s, "h", { type: "start" });
  let steps = 0;
  while (s.phase === "play" && steps < 20000) {
    const [id] = waitingOn(s);
    assert.ok(id, "someone must be on the move");
    const a = autoMove(s, id);
    assert.ok(a, `no move for ${JSON.stringify(s.game.stack.at(-1) ?? s.game.turn)}`);
    act(s, id, a);
    if (steps % 25 === 0) conserve(s);
    view(s, id, []);
    steps++;
  }
  conserve(s);
  return { s, steps };
}

for (const n of [2, 3, 4]) {
  for (const [label, opts] of [["base", { leaders: "off", legacies: "off" }], ["leaders+legacies", { leaders: "all", legacies: "all" }]]) {
    test(`${n} players, ${label}: bots finish a game`, () => {
      for (let seed = 1; seed <= 10; seed++) {
        const { s, steps } = play(n, opts, seed * 7919 + n);
        assert.equal(s.phase, "over", `game did not end in ${steps} steps (chapter ${s.game.chapter})`);
      }
    });
  }
}

test("every setup card starts", () => {
  for (const x of SETUPS) {
    const s = createRoom("TEST", "Host", "h", 5);
    act(s, "h", { type: "opts", opts: { setup: x.id, leaders: "off", legacies: "off" } });
    for (let i = 1; i < x.players; i++) act(s, "h", { type: "addBot" });
    act(s, "h", { type: "start" });
    assert.equal(s.game.setup, x.id);
  }
});

test("result is null until the game is over, then places every seat by renown", () => {
  for (const n of [2, 3, 4]) {
    const s = createRoom("TEST", "Host", "h", 31 + n);
    for (let i = 1; i < n; i++) act(s, "h", { type: "addBot" });
    s.players[0].bot = true;
    assert.equal(result(s), null);
    act(s, "h", { type: "start" });
    for (let steps = 0; s.phase === "play" && steps < 20000; steps++) {
      assert.equal(result(s), null);
      const [id] = waitingOn(s);
      act(s, id, autoMove(s, id));
    }
    assert.equal(s.phase, "over");
    const r = result(s), renown = s.game.result.renown;
    assert.equal(r.kind, "versus");
    assert.equal(r.mode, null);
    assert.deepEqual(r.sides.map((x) => x.players[0]), s.players.map((p) => p.id));
    assert.deepEqual(r.sides.flatMap((x, i) => (x.place === 1 ? [i] : [])), [s.game.result.winner]);
    assert.equal(renown[s.game.result.winner], Math.max(...renown));
    r.sides.forEach((a, i) => r.sides.forEach((b, j) => { if (renown[i] > renown[j]) assert.ok(a.place <= b.place); }));
  }
});
