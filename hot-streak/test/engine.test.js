import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, fullDeck, result } from "../src/engine.js";

let seed = 9;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };

test("53 racing cards; every race deck has exactly 18 cards when it starts", () => {
  assert.equal(fullDeck().length, 53);
  for (const n of [2, 3, 4, 5, 6, 8]) {
    seed = 100 + n; const s = createRoom("ABCD", "P0", "id0"); for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
    act(s, "id0", { type: "start" }, rng);
    while (s.phase === "draft") { const p = s.players[s.draft.order[0]]; const st = s.stacks.findIndex((x) => x.tiers.length); act(s, p.id, { type: "draft", stack: st, side: "safe" }, rng); }
    assert.equal(s.players[0].tickets.length, n === 2 ? 3 : 2);
    for (const p of s.players) act(s, p.id, { type: "submit", cards: p.hand.slice(0, n === 2 ? 2 : 1).map((c) => c.id) }, rng);
    assert.equal(s.deck.length + s.burned.length, 18, `n=${n}`);
  }
});

test("tickets flip between safe and risky until your secret card is in; runners start on space 3", () => {
  seed = 77; const s = createRoom("ABCD", "P0", "id0"); join(s, "P1", "id1"); join(s, "P2", "id2");
  act(s, "id0", { type: "start" }, rng);
  assert.ok(s.runners.every((r) => r.pos === 3) && s.back === 1);
  const p = s.players[s.draft.order[0]]; act(s, p.id, { type: "draft", stack: 0, side: "safe" }, rng);
  act(s, p.id, { type: "flipTicket", ticket: 0 }, rng); assert.equal(p.tickets[0].side, "risky");
  act(s, p.id, { type: "flipTicket", ticket: 0 }, rng); assert.equal(p.tickets[0].side, "safe");
  while (s.phase === "draft") { const q = s.players[s.draft.order[0]]; act(s, q.id, { type: "draft", stack: s.stacks.findIndex((x) => x.tiers.length), side: "safe" }, rng); }
  act(s, p.id, { type: "submit", cards: [p.hand[0].id] }, rng);
  assert.throws(() => act(s, p.id, { type: "flipTicket", ticket: 0 }, rng), /locked/);
});

test("full games run 3 races, always finish, and money never goes negative", () => {
  for (let g = 0; g < 120; g++) {
    seed = 500 + g; const n = 2 + (g % 7), s = createRoom("ABCD", "P0", "id0"); for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
    act(s, "id0", { type: "start" }, rng); let guard = 0;
    while (s.phase !== "over" && guard++ < 3000) {
      if (s.phase === "draft") { const p = s.players[s.draft.order[0]]; const st = s.stacks.findIndex((x) => x.tiers.length); act(s, p.id, { type: "draft", stack: st, side: g % 2 ? "risky" : "safe" }, rng); }
      else if (s.phase === "double") { for (const p of s.players) if (!p.tickets.some((t) => t.double)) act(s, p.id, { type: "double", ticket: 1 }, rng); }
      else if (s.phase === "submit") { for (const p of s.players) if (!p.submitted) act(s, p.id, { type: "submit", cards: p.hand.slice(0, n === 2 ? 2 : 1).map((c) => c.id) }, rng); }
      else if (s.phase === "race") act(s, "id0", { type: "flip" }, rng);
      else if (s.phase === "payout") { if (new Set(s.payouts.places).size !== 4) console.log("DUP", JSON.stringify(s.podium), JSON.stringify(s.events.slice(-8).map((e) => [e.t, e.m, e.why, e.card?.k, e.card?.m]))); assert.equal(new Set(s.payouts.places).size, 4); act(s, "id0", { type: "next" }, rng); }
    }
    assert.equal(s.phase, "over", `game ${g} stuck in ${s.phase}`);
    assert.ok(s.players.every((p) => p.money >= 0));
  }
});

test("result: null mid-game; players are placed by money once the meeting ends", () => {
  seed = 41; const s = createRoom("ABCD", "P0", "id0"); join(s, "P1", "id1"); join(s, "P2", "id2");
  act(s, "id0", { type: "start" }, rng);
  assert.equal(result(s), null);
  s.phase = "over"; s.players[0].money = 12; s.players[1].money = 30; s.players[2].money = 12;
  assert.deepEqual(result(s), { kind: "versus", mode: null, sides: [{ players: ["id0"], place: 2 }, { players: ["id1"], place: 1 }, { players: ["id2"], place: 2 }], scores: { id0: 12, id1: 30, id2: 12 } });
});
