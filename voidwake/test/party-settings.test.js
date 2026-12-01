import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { addBot } from "../../shared/party/bots.js";
import { configure } from "../src/party-settings.js";

const roster = [{ p: "u1", n: "Ana", c: { color: 3 } }, { p: "u2", n: "Ben", c: { color: 1 } }];
const seat = (o, bots = 1) => seatRoom({ m: "m", g: "voidwake", c: "ABCD", r: roster, b: bots, o, a: true },
  { createRoom, join, addBot: (s) => act(s, s.host, { type: "addBot" }), configure });
const start = (s) => { const record = { state: s, party: { auto: true } }; autoStart(record, ["u1", "u2"], act); return record.state; };

test("hub options and colours reach the table, which starts by itself", () => {
  const lobby = seat({ leaders: "base", legacies: "off", setup: "home", expert: false });
  assert.deepEqual(lobby.opts, { leaders: "base", legacies: "off", setup: "3-home", expert: false });
  const s = start(lobby);
  assert.equal(s.phase, "play", "no second setup page: the game started");
  assert.equal(s.players.length, 3);
  assert.equal(s.players.filter((p) => p.bot).length, 1, "the lobby bot plays");
  assert.equal(s.game.setup, "3-home");
  assert.ok(s.game.opts.leaders && !s.game.opts.legacies);
  assert.equal(s.game.draft.legacies.length, 0, "legacies are off");
  const colors = (id) => s.players.find((p) => p.id === id).color;
  assert.deepEqual([colors("u1"), colors("u2")], [3, 1], "a chosen colour wins");
  assert.equal(new Set(s.players.map((p) => p.color)).size, 3);
  assert.equal(view(s, "u1").players.find((p) => p.name === "Ana").colorName, "Verdant");
});

test("a setup kind with no card for this many players falls back to random; defaults match the lobby's", () => {
  assert.equal(seat({ setup: "core" }, 0).opts.setup, "random", "Core Clash is a three-player card");
  assert.deepEqual(seat({}, 0).opts, { leaders: "all", legacies: "all", setup: "random", expert: false });
});
