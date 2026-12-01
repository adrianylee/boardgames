import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, result, botMoves } from "../src/engine.js";
import { addBot, nextBotMove } from "../../shared/party/bots.js";

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function botTable(levels, seed) {
  const rng = seeded(seed), s = createRoom("BOTS", "Host", "host");
  s.players[0].bot = levels[0];
  for (const lv of levels.slice(1)) addBot(s, join, lv);
  act(s, "host", { type: "start" }, rng);
  return { s, rng };
}
function playOut(s, rng) {
  for (let k = 0; k < 20000 && !result(s); k++) {
    const move = nextBotMove(s, act, botMoves, rng);
    assert.ok(move, `no bot could move (phase ${s.phase}, prompt ${s.q[0]?.k})`);
    s = move.next;
  }
  return s;
}

test("bots play whole games at every table size", () => {
  for (const levels of [["hard"], ["hard", "normal"], ["normal", "hard", "hard"]]) {
    const { s, rng } = botTable(levels, levels.length);
    const end = playOut(s, rng);
    assert.equal(end.phase, "over");
    assert.ok(end.final.every((t) => t.total > 0));
  }
});

test("the bot level survives the start of a game and a rematch", () => {
  const { s, rng } = botTable(["hard", "normal"], 5);
  assert.deepEqual(s.players.map((p) => p.bot), ["hard", "normal"]);
  const end = playOut(s, rng);
  act(end, "host", { type: "rematch" }, rng);
  assert.equal(end.phase, "lobby");
  assert.deepEqual(end.players.map((p) => p.bot), ["hard", "normal"]);
});

test("a bot offers moves only when it is the seat that owes one", () => {
  const { s } = botTable(["hard", "hard", "hard"], 9);
  const owing = s.players.filter((p) => botMoves(s, p.id, "hard").length);
  assert.equal(owing.length, 3, "all seats choose their opening cards at once");
  for (const p of s.players) act(s, p.id, botMoves(s, p.id, "hard")[0]);
  assert.equal(s.phase, "play");
  const turn = s.players[s.turn];
  assert.deepEqual(s.players.filter((p) => botMoves(s, p.id, "hard").length).map((p) => p.id), [turn.id]);
});
