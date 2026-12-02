import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, result, waitingOn, botMoves, configure, EXPANSIONS } from "../src/engine.js";
import { Game } from "../public/core/engine.js";

// A fixed stream so a whole game can be replayed move for move.
const stream = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const everything = Object.fromEntries(EXPANSIONS.map((k) => [k, true]));

function table(n = 2, opts = {}) {
  const s = createRoom("ABCD", "Ann", "p0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  configure(s, opts);
  return s;
}
// The seat to move plays what a hard bot would.
function step(s, rng) {
  const id = waitingOn(s);
  act(s, id, botMoves(s, id, "hard", rng)[0], rng);
}

test("the lobby seats two to six and only the host sets it up", () => {
  const s = table(1);
  assert.throws(() => act(s, "p0", { type: "start" }), /needs 2 to 6/);
  for (let i = 1; i < 6; i++) join(s, "P" + i, "p" + i);
  assert.throws(() => join(s, "Late", "p6"), /This table is full\./);
  assert.equal(new Set(s.players.map((p) => p.color)).size, 6, "six seats, six colours");
  assert.throws(() => act(s, "p1", { type: "opts", key: "wyrm", value: true }), /Only the host/);
  assert.throws(() => act(s, "p1", { type: "start" }), /Only the host/);
  assert.throws(() => act(s, "p1", { type: "color", color: s.players[2].color }), /taken/);
  act(s, "p0", { type: "opts", key: "wyrm", value: true });
  act(s, "p0", { type: "kick", seat: 5 });
  act(s, "p0", { type: "addBot", level: "hard" });
  assert.equal(s.players[5].bot, "hard");
  assert.throws(() => act(s, "p0", { type: "removeBot", seat: 1 }), /Pick another seat/);
  act(s, "p0", { type: "removeBot", seat: 5 });
  act(s, "p0", { type: "start" });
  assert.equal(s.phase, "play");
  assert.equal(s.game.exp.wyrm, true);
  assert.throws(() => join(s, "Late", "late"), /under way/);
});

test("a turn is a tile then a follower, and only the seat to move may act", () => {
  const s = table(2);
  act(s, "p0", { type: "start" }, stream(7));
  assert.equal(waitingOn(s), "p0");
  const spot = Game.fromJSON(s.game).legalPlacements()[0];
  assert.throws(() => act(s, "p1", { type: "place", x: spot.x, y: spot.y, rot: spot.rot }), /not your turn/);
  assert.throws(() => act(s, "p0", { type: "place", x: 40, y: 40, rot: 0 }), /illegal/);
  assert.throws(() => act(s, "p0", { type: "place", x: "0", y: 0, rot: 0 }), /not on the map/);
  act(s, "p0", { type: "place", x: spot.x, y: spot.y, rot: spot.rot });
  assert.equal(s.game.phase, "meeple");
  const o = Game.fromJSON(s.game).meepleOptions()[0];
  act(s, "p0", { type: "meeple", x: o.x, y: o.y, f: o.f, kind: o.kind });
  assert.ok(s.log.some((e) => e.type === "meeple" && e.fig.owner === 0), "the follower went onto the map");
  assert.equal(waitingOn(s), "p1");
  assert.ok(s.log.some((e) => e.type === "place") && s.log.every((e, i) => i === 0 || e.seq > s.log[i - 1].seq), "events are numbered in order");
});

test("players see the map but not the order of the tiles to come", () => {
  const s = table(2);
  act(s, "p0", { type: "start" }, stream(3));
  const v = view(s, "p1", ["p0"]);
  assert.equal(v.you, 1);
  assert.equal(v.game.left, s.game.deck.length);
  assert.ok(!("deck" in v.game) && !("riverDeck" in v.game) && !("rs" in v.game));
  assert.deepEqual(v.players.map((p) => p.online), [true, false]);
  const copy = Game.fromJSON({ ...v.game, deck: [], riverDeck: [] });
  assert.ok(copy.legalPlacements().length > 0, "the client can work out the legal spots from its view");
});

test("a game saved and restored after every move plays out identically", () => {
  const play = (restore) => {
    let s = table(3, everything);
    const rng = stream(11);
    act(s, "p0", { type: "start" }, rng);
    const phases = new Set();
    for (let i = 0; i < 5000 && s.phase === "play"; i++) {
      phases.add(s.game.phase);
      step(s, rng);
      if (restore) s = structuredClone(JSON.parse(JSON.stringify(s)));
    }
    return { s, phases };
  };
  const kept = play(false), restored = play(true);
  assert.equal(kept.s.phase, "over");
  assert.deepEqual(restored.s, kept.s);
  assert.ok(kept.phases.has("wyrmOrient"), "the game paused on a wyrm choice, which is saved as data");
});

test("the result ranks by final score and equal scores share a place", () => {
  const s = table(3);
  const rng = stream(5);
  act(s, "p0", { type: "start" }, rng);
  assert.equal(result(s), null);
  for (let i = 0; i < 5000 && s.phase === "play"; i++) step(s, rng);
  assert.equal(s.phase, "over");
  const r = result(s), scores = s.game.players.map((p) => p.score);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.scores, { p0: scores[0], p1: scores[1], p2: scores[2] });
  assert.deepEqual(r.sides.map((x) => x.place), scores.map((v) => 1 + scores.filter((w) => w > v).length));
  s.game.players[1].score = s.game.players[0].score = 99; s.game.players[2].score = 5;
  assert.deepEqual(result(s).sides.map((x) => x.place), [1, 1, 3]);
  assert.deepEqual(s.game.players.map((p) => Object.values(p.bd).reduce((a, b) => a + b, 0)), scores, "the breakdown by feature adds up to the score");
});

test("play again returns the same seats to the setup screen", () => {
  const s = table(2);
  const rng = stream(2);
  act(s, "p0", { type: "start" }, rng);
  assert.throws(() => act(s, "p0", { type: "again" }), /once this one is finished/);
  for (let i = 0; i < 5000 && s.phase === "play"; i++) step(s, rng);
  assert.throws(() => act(s, "p1", { type: "again" }), /Only the host/);
  act(s, "p0", { type: "again" });
  assert.equal(s.phase, "lobby");
  assert.equal(result(s), null);
  act(s, "p0", { type: "start" }, rng);
  assert.equal(s.games, 2);
});

test("hub settings apply at a one-player table, and a colour pick wins over a bot's", () => {
  const s = createRoom("ABCD", "Ann", "p0");
  act(s, "p0", { type: "addBot", level: "normal" });
  const botColor = s.players[1].color;
  configure(s, { river: true, hermit: true, bogus: true }, [{ p: "p0", c: { color: botColor } }, { p: "gone", c: { color: "#000000" } }]);
  assert.deepEqual(s.opts, { taverns: false, merchants: false, wyrm: false, river: true, hermit: true });
  assert.equal(s.players[0].color, botColor);
  assert.notEqual(s.players[1].color, botColor);
  assert.doesNotThrow(() => configure(s, undefined, undefined));
});
