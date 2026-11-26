import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, join, view, botMove, waitingSeats } from "../src/engine.js";
import * as pepper from "../src/pepper.js";
import * as pest from "../src/pest.js";

function room(n, opts = {}, seed = 7) {
  const s = createRoom("ABCD", "Host", "h", seed);
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "h", { type: "opts", ...opts });
  act(s, "h", { type: "start" });
  return s;
}
function playOut(s, cap = 4000) {
  for (let k = 0; k < cap && s.phase === "playing"; k++) {
    const seat = waitingSeats(s)[0];
    act(s, s.players[seat].id, botMove(s, seat));
  }
  return s;
}
const ctx = (seq = []) => { let r = 1; return { int: (n) => (r = (r * 16807) % 2147483647) % n, emit: (e) => seq.push(e) }; };

test("every pig at the table gets its own breed", () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = createRoom("ABCD", "A", "a", seed);
    for (let i = 1; i < 6; i++) join(s, "x" + i, "x" + i);
    assert.deepEqual(s.players.map((p) => p.pig).sort(), [0, 1, 2, 3, 4, 5]);
    assert.throws(() => join(s, "seventh", "z"), /full/);
  }
});

test("a game needs three pigs and only the host starts it", () => {
  const s = createRoom("ABCD", "A", "a");
  join(s, "B", "b");
  assert.throws(() => act(s, "a", { type: "start" }), /3 to 6/);
  join(s, "C", "c");
  assert.throws(() => act(s, "b", { type: "start" }), /host/);
  act(s, "a", { type: "start" });
  assert.equal(s.phase, "playing");
});

test("random Pepper games always end with one winner and coasters are conserved", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const n = 3 + (seed % 4), s = playOut(room(n, { mode: "pepper" }, seed));
    assert.equal(s.phase, "over", `seed ${seed} finished`);
    const g = s.game;
    assert.ok(g.winner >= 0 && !g.seats[g.winner].out);
    for (const st of g.seats) assert.ok(st.hand.length + st.mat.length <= 4);
    const won = g.seats[g.winner];
    assert.ok(won.plate || g.seats.filter((x) => !x.out).length === 1);
  }
});

test("random Pest Poker games end with one loser who holds a set or an empty hand", () => {
  for (const royal of [false, true]) for (let seed = 1; seed <= 150; seed++) {
    const n = 3 + (seed % 4), s = playOut(room(n, { mode: "pest", royal }, seed));
    assert.equal(s.phase, "over", `seed ${seed} royal ${royal} finished`);
    const g = s.game, total = g.hands.flat().length + g.table.flat().length + g.penalty.length;
    assert.equal(total, royal ? 65 : 64, "no card is lost or duplicated");
    const counts = {};
    for (const c of g.table[g.loser].map((id) => g.cards[id])) if (!c.sp) counts[c.k] = (counts[c.k] ?? 0) + 1;
    if (g.reason === "set") assert.ok(Object.values(counts).some((v) => v >= 4));
    else assert.equal(g.hands[g.loser].length, 0);
  }
});

test("Pepper: the challenger must flip their own coasters first, and a pepper on another mat is a blind pick by its owner", () => {
  const ev = [], c = ctx(ev), g = pepper.setup(3, c);
  g.starter = 0;
  pepper.act(g, 0, { type: "place", face: "T" }, c);
  pepper.act(g, 1, { type: "place", face: "P" }, c);
  pepper.act(g, 2, { type: "place", face: "T" }, c);
  assert.equal(g.stage, "turns");
  assert.equal(g.turn, 0);
  pepper.act(g, 0, { type: "bid", n: 2 }, c);
  pepper.act(g, 1, { type: "pass" }, c);
  pepper.act(g, 2, { type: "pass" }, c);
  assert.equal(g.challenger, 0);
  assert.throws(() => pepper.act(g, 0, { type: "flip", seat: 1 }, c), /own coasters first/);
  pepper.act(g, 0, { type: "flip", seat: 0 }, c);
  pepper.act(g, 0, { type: "flip", seat: 1 }, c);
  assert.equal(g.stage, "discard");
  assert.equal(g.chooser, 1);
  assert.equal(pepper.view(g, 1).pool, 4, "the pepper's owner only sees how many coasters there are");
  pepper.act(g, 1, { type: "discard", i: 0 }, c);
  assert.equal(g.seats[0].hand.length, 3);
  assert.equal(g.stage, "setup");
  assert.equal(g.starter, 0, "the surviving challenger starts the next round");
  assert.ok(ev.some((e) => e.t === "spice" && e.seat === 0 && e.owner === 1));
});

test("Pepper: bidding every coaster in play starts the challenge at once; two wins take the game", () => {
  const c = ctx(), g = pepper.setup(3, c);
  g.starter = 0;
  for (let round = 0; round < 2; round++) {
    for (const i of [0, 1, 2]) pepper.act(g, i, { type: "place", face: "T" }, c);
    pepper.act(g, g.turn, { type: "bid", n: 3 }, c);
    const ch = g.challenger;
    assert.equal(g.stage, "reveal");
    pepper.act(g, ch, { type: "flip", seat: ch }, c);
    for (const t of [0, 1, 2]) if (t !== ch) pepper.act(g, ch, { type: "flip", seat: t }, c);
  }
  assert.equal(g.stage, "over");
});

test("Pepper: losing your last coaster to your own pepper lets you pick who starts", () => {
  const c = ctx(), g = pepper.setup(3, c);
  g.starter = 0;
  g.seats[0].hand = ["P"];
  pepper.act(g, 0, { type: "place", face: "P" }, c);
  pepper.act(g, 1, { type: "place", face: "T" }, c);
  pepper.act(g, 2, { type: "place", face: "T" }, c);
  pepper.act(g, 0, { type: "bid", n: 1 }, c);
  pepper.act(g, 1, { type: "pass" }, c);
  pepper.act(g, 2, { type: "pass" }, c);
  pepper.act(g, 0, { type: "flip", seat: 0 }, c);
  assert.deepEqual(pepper.view(g, 0).pool, ["P"], "the challenger sees their own coasters");
  pepper.act(g, 0, { type: "discard", i: 0 }, c);
  assert.ok(g.seats[0].out);
  assert.equal(g.stage, "chooseStarter");
  pepper.act(g, 0, { type: "starter", seat: 2 }, c);
  assert.equal(g.starter, 2);
});

test("Pest: right or wrong decides who keeps the card, and the last pig must call", () => {
  const c = ctx(), g = pest.setup(3, c);
  g.turn = 0;
  const id = g.hands[0][0], k = g.cards[id].k;
  pest.act(g, 0, { type: "offer", card: id, to: 1, claim: k }, c);
  pest.act(g, 1, { type: "peek" }, c);
  assert.equal(pest.view(g, 1).offer.card.k, k, "the peeker sees the pest");
  assert.equal(pest.view(g, 2).offer.card, null);
  pest.act(g, 1, { type: "pass", to: 2, claim: k }, c);
  assert.throws(() => pest.act(g, 2, { type: "peek" }, c), /must call/);
  pest.act(g, 2, { type: "call", says: false }, c);
  assert.deepEqual(g.table[2], [id], "doubting a true claim means you take it");
  assert.equal(g.turn, 2);
});

test("Pest Royal: royal cards fit their pest or Royal, take a penalty card, and specials go to the hand", () => {
  assert.ok(pest.truth({ k: "rat", royal: true }, "royal"));
  assert.ok(pest.truth({ k: "rat", royal: true }, "rat"));
  assert.ok(pest.truth({ k: "joker", sp: "joker" }, "fly"));
  assert.ok(!pest.truth({ k: "joker", sp: "joker" }, "royal"));
  assert.ok(!pest.truth({ k: "blank", sp: "blank" }, "fly"));
  const c = ctx(), g = pest.setup(4, c, { royal: true });
  assert.equal(g.hands.flat().length + g.penalty.length, 65);
  assert.ok(g.penalty.length >= 7);
  const royalId = g.cards.findIndex((x) => x.royal), owner = g.hands.findIndex((h) => h.includes(royalId));
  g.turn = owner;
  const to = (owner + 1) % 4, before = g.penalty.length;
  pest.act(g, owner, { type: "offer", card: royalId, to, claim: "royal" }, c);
  pest.act(g, to, { type: "call", says: false }, c);
  assert.ok(g.table[to].includes(royalId));
  assert.equal(g.penalty.length, before - 1, "a royal card pulls the top penalty card");
  const blank = g.cards.findIndex((x) => x.sp === "blank"), bo = g.hands.findIndex((h) => h.includes(blank));
  Object.assign(g, { stage: "offer", turn: bo });
  const bt = (bo + 1) % 4;
  pest.act(g, bo, { type: "offer", card: blank, to: bt, claim: "fly" }, c);
  pest.act(g, bt, { type: "call", says: true }, c);
  assert.equal(g.stage, "special");
  assert.ok(g.hands[bt].includes(blank), "the special card joins the hand");
  const plain = g.hands[bt].filter((x) => !g.cards[x].sp && g.cards[x].k !== "fly" && !g.cards[x].royal);
  assert.throws(() => pest.act(g, bt, { type: "place", cards: [plain[0]] }, c), /one fly or any two/);
  pest.act(g, bt, { type: "place", cards: plain.slice(0, 2) }, c);
  assert.ok(["offer", "over"].includes(g.stage));
});

test("views never leak another pig's hand or face-down coasters", () => {
  const s = room(4, { mode: "pepper" });
  const v = view(s, "p1");
  v.game.seats.forEach((st, i) => assert.equal("myHand" in st, i === 1));
  const t = room(4, { mode: "pest" });
  const w = view(t, "p2");
  assert.equal(typeof w.game.hands[0], "number");
});
