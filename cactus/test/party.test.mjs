// Party lobby glue: result() at round end, and a lobby ticket seating, starting and reporting a table.
// Run: node --test test/party.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { act, newGame, join, endRound, result, setRandom } from "../src/rules.js";
import { seatTable, claimSeat, seatOf, settle } from "../src/party.js";

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Plays the current round to its end: the turn player calls Cactus, then everyone draws and swaps into slot 0.
function playRound(s, online) {
  const ok = (pid, m) => assert.equal(typeof act(s, pid, m, online), "undefined", `${m.type} accepted`);
  for (const p of s.players) ok(p.id, { type: "ready" });
  assert.equal(result(s), null, "no result while the round is played");
  ok(s.players[s.turn].id, { type: "cactus" });
  while (s.status === "play") {
    const pid = s.players[s.turn].id;
    if (s.phase === "draw") ok(pid, { type: "draw" });
    else if (s.phase === "decide") ok(pid, { type: "swap", si: 0 });
    else ok(pid, { type: "skip" });
    assert.ok(s.status === "roundEnd" || result(s) === null, "no result mid-round");
  }
}

test("result is null until a round ends, then ranks every seat by that round's score", () => {
  setRandom(mulberry32(7));
  const s = newGame({ code: "TEST", hostId: "a", name: "Ann" });
  join(s, "b", "Ben"); join(s, "c", "Cat");
  const online = new Set(["a", "b", "c"]);
  assert.equal(result(s), null, "no result in the lobby");
  act(s, "a", { type: "start" }, online);
  assert.equal(result(s), null, "no result while peeking");
  playRound(s, online);
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]), ["a", "b", "c"]);
  assert.deepEqual(r.scores, { a: s.last.scores[0], b: s.last.scores[1], c: s.last.scores[2] }, "each seat reports the round score");
  assert.deepEqual(r.sides.filter((x) => x.place === 1).map((x) => x.players[0]), s.last.winners.map((i) => s.players[i].id), "round winners take first place");
  act(s, s.chooserId, { type: "start" }, online);
  assert.equal(result(s), null, "the next deal clears the result");
  setRandom();
});

test("ties share a place and the next place skips", () => {
  const s = newGame({ code: "TEST", hostId: "a", name: "Ann" });
  join(s, "b", "Ben"); join(s, "c", "Cat"); join(s, "d", "Dan");
  act(s, "a", { type: "start" }, new Set(["a", "b", "c", "d"]));
  s.players[0].hand = ["2S", "2C", "2D", "2H"]; // 8
  s.players[1].hand = ["AS", "AC", "AD", "AH"]; // 4
  s.players[2].hand = ["AS", "AC", "AD", "AH"]; // 4
  s.players[3].hand = ["KS", "KC", "2D", "2H"]; // 24
  endRound(s);
  assert.deepEqual(result(s).sides.map((x) => x.place), [3, 1, 1, 4]);
  assert.deepEqual(result(s).scores, { a: 8, b: 4, c: 4, d: 24 });
});

test("a lobby ticket seats the roster, starts once everyone is connected, and reports each round once", () => {
  setRandom(mulberry32(11));
  const ticket = (you) => ({ m: "match-1", g: "cactus", c: "ABCD", a: true, you, r: [{ p: "u-host", n: "Host" }, { p: "u-two", n: "Two" }] });
  const { s, party } = seatTable(ticket("u-host"));
  assert.deepEqual(s.players.map((p) => p.id), ["u-host", "u-two"]);
  assert.equal(s.hostId, "u-host", "the party host hosts the table");

  const host = claimSeat(s, party, ticket("u-host")).pid, two = claimSeat(s, party, ticket("u-two")).pid;
  assert.match(host, /^[a-z0-9]{12,40}$/, "the seat pid passes the Worker's hello check");
  assert.equal(claimSeat(s, party, ticket("u-host")).pid, host, "reopening the table keeps the seat");
  assert.equal(seatOf(party, two), "u-two");
  assert.equal(claimSeat(s, party, { ...ticket("u-host"), m: "match-2" }).status, 409);
  assert.equal(claimSeat(s, party, ticket("u-three")).status, 403);

  settle(s, party, new Set(["u-host"]));
  assert.equal(s.status, "lobby", "waits for the whole roster");
  const online = new Set(["u-host", "u-two"]);
  settle(s, party, online);
  assert.equal(s.status, "peek", "the lobby's Start is the only Start");

  playRound(s, online);
  settle(s, party, online);
  settle(s, party, online);
  assert.equal(party.outbox.length, 1, "one report per round");
  assert.deepEqual(party.outbox[0], { match: "match-1", game: "cactus", seq: 0, result: result(s) });

  act(s, s.chooserId, { type: "start" }, online);
  settle(s, party, online);
  playRound(s, online);
  settle(s, party, online);
  assert.deepEqual(party.outbox.map((x) => x.seq), [0, 1], "the next round reports with the next seq");
  setRandom();
});
