import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, legal, view, waitingOn, result } from "../src/engine.js";

function table() { const s = createRoom("ABCD", "Ann", "a"); join(s, "Bo", "b"); act(s, "a", { type: "start" }); return s; }
const mv = (s, id, from, to) => act(s, id, { type: "move", from, to });

test("only two seats, and only the player to move can move", () => {
  const s = table();
  assert.throws(() => join(s, "Cy", "c"), /two players/);
  assert.throws(() => mv(s, "b", ["r", 0], 0), /not your turn/);
  mv(s, "a", ["r", 0], 0);
  assert.equal(waitingOn(s), "b");
});

test("a bigger piece covers a smaller one, and the view hides what is underneath", () => {
  const s = table();
  mv(s, "a", ["r", 0], 5);
  mv(s, "b", ["r", 0], 6);
  mv(s, "a", ["r", 0], 0);
  assert.throws(() => mv(s, "b", ["c", 6], 5), /not allowed/, "equal size cannot cover");
  mv(s, "b", ["r", 0], 1);
  mv(s, "a", ["c", 5], 1);
  for (const id of ["a", "b"]) {
    const v = view(s, id);
    assert.deepEqual(v.cells[1], { p: 0, s: 4 });
    assert.equal(JSON.stringify(v).includes('"n":'), true, "reserve counts are public");
    assert.equal(Object.keys(v.cells[1]).sort().join(), "p,s", "board cells expose only the top piece");
  }
  assert.deepEqual(view(s, "b").last.covered, { p: 1, s: 3 });
  assert.deepEqual(view(s, "a").players.map((p) => `${p.name}/${p.team}`), ["Ann/Rose", "Bo/Frost"]);
});

test("a reserve piece may cover only a piece in an opponent's line of three", () => {
  const s = table();
  mv(s, "a", ["r", 0], 0); mv(s, "b", ["r", 0], 15);
  mv(s, "a", ["r", 0], 1); mv(s, "b", ["r", 0], 14);
  assert.ok(!legal(s).some(([k, , to]) => k === "r" && to === 14), "no reserve cover without a line of three");
  mv(s, "a", ["r", 0], 2);
  assert.ok(legal(s).some(([k, i, to]) => k === "r" && i === 1 && to === 2), "reserve giant may cover the third piece of a line");
  mv(s, "b", ["r", 1], 2);
  assert.deepEqual(view(s, "a").cells[2], { p: 1, s: 4 });
});

test("lifting a piece reveals the one underneath, and four in a line wins", () => {
  const s = table();
  mv(s, "a", ["r", 0], 0); mv(s, "b", ["r", 0], 4);
  mv(s, "a", ["r", 0], 1); mv(s, "b", ["r", 0], 5);
  mv(s, "a", ["r", 0], 2); mv(s, "b", ["r", 1], 2);
  mv(s, "a", ["r", 1], 6); mv(s, "b", ["c", 2], 7);
  assert.deepEqual(view(s, "a").last.revealed, { p: 0, s: 2 });
  mv(s, "a", ["r", 2], 3);
  assert.equal(s.phase, "over");
  assert.equal(s.winner, 0);
  assert.deepEqual(s.line, [0, 1, 2, 3]);
  assert.deepEqual(s.score, [1, 0]);
  act(s, "b", { type: "start" });
  assert.equal(s.turn, 1, "the other player starts the rematch");
});

test("random games always end or keep offering moves", () => {
  for (let g = 0; g < 200; g++) {
    const s = table();
    let seed = g + 1;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let k = 0; k < 400 && s.phase === "play"; k++) {
      const ms = legal(s);
      assert.ok(ms.length > 0, "a player always has a move");
      const [kind, i, to] = ms[Math.floor(rnd() * ms.length)];
      mv(s, s.players[s.turn].id, [kind, i], to);
    }
  }
});

test("party result is null until a line is made, then puts the winner first", () => {
  const s = table();
  assert.equal(result(createRoom("ABCD", "Ann", "a")), null);
  assert.equal(result(s), null);
  mv(s, "a", ["r", 0], 0); mv(s, "b", ["r", 0], 4);
  mv(s, "a", ["r", 0], 1); mv(s, "b", ["r", 0], 5);
  mv(s, "a", ["r", 0], 2); mv(s, "b", ["r", 1], 2);
  mv(s, "a", ["r", 1], 6); mv(s, "b", ["c", 2], 7);
  mv(s, "a", ["r", 2], 3);
  assert.deepEqual(result(s), { kind: "versus", mode: null, sides: [{ players: ["a"], place: 1 }, { players: ["b"], place: 2 }] });
});

test("party result follows the rematch: null again once the next game starts", () => {
  const s = table();
  s.phase = "over"; s.winner = 1;
  assert.deepEqual(result(s).sides.map((x) => x.place), [2, 1]);
  act(s, "a", { type: "start" });
  assert.equal(result(s), null);
});
