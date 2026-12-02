import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, result, botMoves, waitingOn, EXPANSIONS } from "../src/engine.js";
import { addBot, nextBotMove } from "../../shared/party/bots.js";

const stream = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

// Bots in every seat, hard and normal alternating (the seed picks who goes first), played through the same loop the room's alarm runs.
function botGame(seats, opts, seed) {
  const rng = stream(seed);
  let s = createRoom("TEST", "Host", "host");
  const levels = seed % 2 ? ["hard", "normal"] : ["normal", "hard"];
  s.players[0].bot = levels[0];
  for (let i = 1; i < seats; i++) addBot(s, join, levels[i % 2]);
  for (const key of opts) act(s, "host", { type: "opts", key, value: true });
  act(s, "host", { type: "start" }, rng);
  const phases = new Set();
  for (let i = 0; i < 5000 && s.phase === "play"; i++) {
    phases.add(s.game.phase);
    const move = nextBotMove(s, act, botMoves, rng);
    assert.ok(move, `a bot can always move (${s.game.phase})`);
    s = move.next;
  }
  return { s, phases };
}

test("bots play whole games to a result with every supplement on", () => {
  const seen = new Set();
  for (const [seats, seed] of [[2, 1], [3, 2], [4, 3], [6, 4]]) {
    const { s, phases } = botGame(seats, EXPANSIONS, seed);
    assert.equal(s.phase, "over", `${seats} bots finish`);
    const r = result(s);
    assert.equal(r.sides.length, seats);
    assert.ok(r.sides.some((x) => x.place === 1));
    assert.ok(Object.values(r.scores).every((v) => Number.isInteger(v) && v >= 0));
    assert.equal(s.game.deck.length + s.game.riverDeck.length, 0, "every tile was drawn");
    for (const p of phases) seen.add(p);
  }
  for (const p of ["place", "meeple", "wyrmOrient", "sprite"]) assert.ok(seen.has(p), `the bots met the ${p} step`);
});

test("bots finish the base game and use their followers", () => {
  const { s } = botGame(4, [], 9);
  assert.equal(s.phase, "over");
  assert.ok(s.game.players.every((p) => p.score > 0), "every bot scored");
});

test("a bot offers moves only on its own turn", () => {
  const s = createRoom("TEST", "Ann", "p0");
  addBot(s, join, "hard");
  const bot = s.players[1].id;
  assert.deepEqual(botMoves(s, bot, "hard"), [], "nothing to do in the lobby");
  act(s, "p0", { type: "start" }, stream(4));
  assert.equal(waitingOn(s), "p0");
  assert.deepEqual(botMoves(s, bot, "hard"), []);
  assert.equal(nextBotMove(s, act, botMoves), null);
});

test("the hard bot outscores the normal bot over a run of games", () => {
  const total = { hard: 0, normal: 0 };
  for (let seed = 1; seed <= 8; seed++) {
    const { s } = botGame(2, seed % 2 ? EXPANSIONS : [], 100 + seed);
    s.players.forEach((p, i) => { total[p.bot] += s.game.players[i].score; });
  }
  assert.ok(total.hard > total.normal, `hard ${total.hard} against normal ${total.normal}`);
});
