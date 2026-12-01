import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { configure } from "../src/party-settings.js";

const seat = (o) => seatRoom({ m: "m", g: "toy-battle", c: "ABCD", r: [{ p: "u1", n: "Ana", c: {} }, { p: "u2", n: "Ben", c: {} }], b: 0, o, a: true }, { createRoom, join, configure });
const start = (s) => { const record = { state: s, party: { auto: true } }; autoStart(record, ["u1", "u2"], act); return record.state; };

test("hub map and base-effects choices reach the table, which starts by itself", () => {
  const s = start(seat({ map: "graveyard", baseEffects: false }));
  assert.equal(s.phase, "play", "no second setup page: the game started");
  assert.equal(s.terrain, "graveyard");
  assert.equal(s.baseEffects, false);
  assert.equal(s.randomTerrain, false);
});

test("a random map is drawn at the start, and the defaults match the table's own", () => {
  const lobby = seat({ map: "random" });
  assert.equal(lobby.randomTerrain, true);
  assert.equal(start(lobby).phase, "play");
  const d = seat({});
  assert.deepEqual([d.terrain, d.randomTerrain, d.baseEffects], ["meadow", false, true]);
});
