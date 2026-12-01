import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const roster = (n, cs = []) => Array.from({ length: n }, (_, i) => ({ p: `p${i}`, n: `P${i}`, c: cs[i] ?? {} }));
const ticket = (o, r) => ({ m: "m1", g: "spot-it", c: "ABCD", r, b: 0, o, a: true });
const seat = (o, r) => seatRoom(ticket(o, r), { createRoom, join, configure });

test("the hub's mini-game, deck, tournament, colours and handicaps reach the table, which starts by itself", () => {
  const r = roster(3, [{ color: "#8b5cf6", handicap: 3 }, {}, { color: "#e8364e", handicap: 0 }]);
  const record = { state: seat({ game: "well", deckSize: 73, tournament: true }, r), party: { auto: true } };
  const s = record.state;
  assert.equal(s.game, "well");
  assert.equal(s.settings.deckSize, 73);
  assert.equal(s.settings.tournament, true);
  assert.deepEqual(s.players.map((p) => p.color), ["#8b5cf6", "#2f6df6", "#e8364e"], "picked colours win, the unpicked seat takes a free one");
  assert.deepEqual(s.players.map((p) => p.handicap), [3, 0, 0]);
  autoStart(record, ["p0", "p1", "p2"], act);
  assert.equal(record.state.phase, "play");
  assert.equal(record.state.plane, 8, "73 cards means the order-8 plane");
  assert.equal(record.state.tour.game, 1, "the tournament began");
  assert.equal(record.state.players[0].pile.length + record.state.center.length > 0, true);
});

test("Time Trial seats one player and starts; with more players, or a party game alone, the lobby is refused", () => {
  const record = { state: seat({ game: "time-trial", deckSize: 55 }, roster(1)), party: { auto: true } };
  autoStart(record, ["p0"], act);
  assert.equal(record.state.game, "time-trial");
  assert.equal(record.state.phase, "play");
  assert.throws(() => seat({ game: "time-trial" }, roster(2)), /one player/);
  assert.throws(() => seat({ game: "tower" }, roster(1)), /at least 2 players/);
});

test("without choices the defaults apply", () => {
  const s = seat({}, roster(2));
  assert.equal(s.game, "tower");
  assert.equal(s.settings.deckSize, 55);
  assert.equal(s.settings.tournament, false);
});
