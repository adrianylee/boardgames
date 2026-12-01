import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure, MONSTERS } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { TILE_PAIRS } from "../src/cards.js";
import { addBot } from "../../shared/party/bots.js";

const ticket = (o, r, b = 0) => ({ m: "m1", g: "king-of-tokyo", c: "ABCD", r: r.map((monster, i) => ({ p: "p" + i, n: "P" + i, c: { monster } })), b, bl: "hard", o, a: true });
const seat = (t) => seatRoom(t, { createRoom, join, addBot: (s) => addBot(s, join, t.bl), configure });

test("the hub's tile side and monster picks reach the table with bots, which then starts by itself", () => {
  const t = ticket({ wickedness: true, wickedSide: "green" }, ["gator", "nightjaw"], 2);
  const record = { state: seat(t), party: { auto: true } };
  const s = record.state;
  assert.equal(s.wickedSide, "green");
  assert.deepEqual(s.players.slice(0, 2).map((p) => p.monster), ["gator", "nightjaw"], "each seat gets the monster it picked");
  assert.equal(s.players.filter((p) => p.bot === "hard").length, 2, "lobby bots are seated at the lobby's level");
  assert.equal(new Set(s.players.map((p) => p.monster)).size, 4, "bots never share a picked monster");
  autoStart(record, ["p0", "p1"], act);
  assert.equal(record.state.phase, "roll", "no second setup page: the game started");
  assert.equal(record.state.players[0].monster, "gator");
  assert.deepEqual(record.state.available, TILE_PAIRS.map((p) => p.green), "the green side of every tile was dealt");
});

test("turning wickedness off and picking the monsters bots would have drawn still stays unique", () => {
  for (let i = 0; i < 20; i++) {
    const s = seat(ticket({ wickedness: false, wickedSide: "orange" }, MONSTERS.slice(0, 2).map((m) => m.id), 4));
    assert.equal(s.wickedness, false);
    assert.equal(new Set(s.players.map((p) => p.monster)).size, 6);
  }
});
