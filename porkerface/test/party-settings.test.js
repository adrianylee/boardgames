import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { configure } from "../src/party-settings.js";

const roster = (n) => Array.from({ length: n }, (_, i) => ({ p: `u${i}`, n: `P${i}`, c: {} }));
const seat = (o, humans, bots) => seatRoom({ m: "m", g: "porkerface", c: "ABCD", r: roster(humans), b: bots, o, a: true },
  { createRoom, join, addBot: (s) => act(s, s.host, { type: "addBot" }), configure });
const start = (s, humans) => { const record = { state: s, party: { auto: true } }; autoStart(record, roster(humans).map((r) => r.p), act); return record.state; };

test("Pest Poker with the quick rule and the Royal variant reaches the table", () => {
  const s = start(seat({ mode: "pest", royal: true, loseAt: 3 }, 2, 1), 2);
  assert.equal(s.phase, "playing");
  assert.equal(s.game.kind, "pest");
  assert.equal(s.players.filter((p) => p.bot).length, 1);
  assert.equal(s.game.loseAt, 3);
  assert.equal(s.game.royal, true);
  assert.ok(s.game.cards.some((c) => c.sp === "joker"), "the royal deck is dealt");
});

test("Hogshit with jokers, standard rank order and two decks reaches the table", () => {
  const s = start(seat({ mode: "hs", standard: true, jokers: true, twoDecks: true }, 3, 0), 3);
  assert.equal(s.game.kind, "hs");
  const cards = s.game.hands.reduce((n, h) => n + h.length, 0);
  assert.equal(cards, 2 * (52 + 2), "two decks of 52 plus two jokers each");
  assert.equal(s.game.standard, true);
});

test("without choices the default game is Pepper", () => {
  const s = start(seat({ mode: "pepper" }, 3, 0), 3);
  assert.equal(s.game.kind, "pepper");
  assert.deepEqual(s.options, { mode: "pepper", royal: false, loseAt: 4, standard: false, jokers: false, decks: 1 });
});
