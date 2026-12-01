import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, join, view, botMove, waitingSeats, deadline, tick, result } from "../src/engine.js";
import * as pepper from "../src/pepper.js";
import * as pest from "../src/pest.js";
import * as hs from "../src/hs.js";

function room(n, opts = {}, seed = 7) {
  const s = createRoom("ABCD", "Host", "h", seed);
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "h", { type: "opts", ...opts });
  act(s, "h", { type: "start" });
  return s;
}
// Drives a game with bot moves on a fake clock, jumping to each deadline when nobody has a move to make.
function playOut(s, cap = 40000) {
  let now = 1e6;
  for (let k = 0; k < cap && s.phase === "playing"; k++) {
    const g = s.game;
    if (g.stage === "vote") {
      for (const p of s.players) if (!p.bot) try { act(s, p.id, { type: "vote", yes: true }, now); } catch {}
      continue;
    }
    const seat = waitingSeats(s)[0];
    if (seat === undefined) { now = Math.max(now, deadline(s)); tick(s, now); continue; }
    now = Math.max(now + 100, g.lockUntil ?? 0);
    if ((deadline(s) ?? Infinity) <= now) { tick(s, now); continue; }
    act(s, s.players[seat].id, botMove(s, seat), now);
  }
  return s;
}
const ctx = (seq = [], extra = {}) => {
  let r = 1;
  const next = () => (r = (r * 16807) % 2147483647);
  return { now: 0, int: (n) => next() % n, rand: () => next() / 2147483647, emit: (e) => seq.push(e), isBot: () => false, humans: [], ...extra };
};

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
    else assert.ok(g.hands[g.loser].every((id) => g.cards[id].sp), "the loser has nothing playable left");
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

function hsRoom(n, opts, seed) {
  const s = createRoom("ABCD", "Host", "h", seed);
  act(s, "h", { type: "opts", mode: "hs", ...opts });
  for (let i = 1; i < n; i++) act(s, "h", { type: "addBot" });
  act(s, "h", { type: "start" }, 1e6);
  return s;
}

test("Hogshit seats up to ten pigs, and the lobby will not switch to a six-seat game past six", () => {
  const s = createRoom("ABCD", "A", "a", 3);
  act(s, "a", { type: "opts", mode: "hs" });
  for (let i = 0; i < 9; i++) act(s, "a", { type: "addBot" });
  assert.equal(s.players.length, 10);
  assert.throws(() => act(s, "a", { type: "addBot" }), /full/);
  assert.throws(() => act(s, "a", { type: "opts", mode: "pepper" }), /6 pigs at most/);
  assert.equal(new Set(s.players.map((p) => p.color)).size, 10, "every pig has its own colour");
});

test("random Hogshit games in every variant end, with no card lost", () => {
  for (const opts of [{}, { standard: true }, { jokers: true }, { decks: 2 }, { standard: true, jokers: true, decks: 2 }]) {
    for (let seed = 1; seed <= 40; seed++) {
      const n = 3 + (seed % 8), s = playOut(hsRoom(n, opts, seed));
      assert.notEqual(s.phase, "playing", `seed ${seed} ${JSON.stringify(opts)} finished`);
      if (s.phase === "over") {
        const g = s.game, total = g.hands.flat().length + g.pile.reduce((t, p) => t + p.ids.length, 0) + g.discarded;
        assert.equal(total, (52 + (opts.jokers ? 2 : 0)) * (opts.decks ?? 1));
        assert.equal(g.finished.length, n - 1);
      }
    }
  }
});

test("Hogshit: the deal is even and a pig with the most cards starts", () => {
  for (let seed = 1; seed < 30; seed++) {
    const g = hs.setup(5, ctx([], { int: (n) => (seed * 7) % n }));
    const sizes = g.hands.map((h) => h.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.equal(sizes[g.starter], Math.max(...sizes));
  }
});

test("Hogshit: a true play makes the caller take the pile; a lie makes the liar take it", () => {
  const ev = [], c = ctx(ev), g = hs.setup(3, c);
  g.turn = g.starter = g.leader = 0;
  const id = g.hands[0].find((x) => g.cards[x].r > 0), r = g.cards[id].r;
  hs.act(g, 0, { type: "play", rank: r, cards: [id] }, c);
  const before = g.hands[1].length;
  hs.act(g, 1, { type: "bs" }, c);
  assert.equal(g.hands[1].length, before + 1, "the caller was wrong and takes the stack");
  assert.equal(g.stage, "lead");
  assert.equal(g.turn, 0, "the honest pig leads the next round");
  const claim = r === 13 ? 1 : r + 1, lie = g.hands[0].find((x) => g.cards[x].r !== claim && g.cards[x].r !== 0);
  c.now = 10000;
  const mine = g.hands[0].length;
  hs.act(g, 0, { type: "play", rank: claim, cards: [lie] }, c);
  hs.act(g, 2, { type: "bs" }, c);
  assert.equal(g.hands[0].length, mine, "the liar takes it back");
  assert.equal(g.turn, 2, "the pig who called it right leads");
  assert.ok(ev.some((e) => e.t === "hogshit" && !e.truthful && e.taker === 0));
});

test("Hogshit: jokers are wild for any claim", () => {
  const c = ctx(), g = hs.setup(3, c, { jokers: true });
  Object.assign(g, { turn: 0, starter: 0, leader: 0 });
  const joker = g.cards.findIndex((x) => x.r === 0), owner = g.hands.findIndex((h) => h.includes(joker));
  g.hands[owner].splice(g.hands[owner].indexOf(joker), 1);
  g.hands[0].push(joker);
  hs.act(g, 0, { type: "play", rank: 9, cards: [joker] }, c);
  const before = g.hands[1].length;
  hs.act(g, 1, { type: "bs" }, c);
  assert.equal(g.hands[1].length, before + 1);
});

test("Hogshit: after everyone passes back to the leader, they add more or bin the pile for good", () => {
  const c = ctx(), g = hs.setup(3, c);
  Object.assign(g, { turn: 0, starter: 0, leader: 0 });
  hs.act(g, 0, { type: "play", rank: 5, cards: [g.hands[0][0]] }, c);
  c.now = 5000;
  hs.act(g, 1, { type: "pass" }, c);
  hs.act(g, 2, { type: "pass" }, c);
  assert.equal(g.stage, "choose");
  assert.equal(g.turn, 0);
  hs.act(g, 0, { type: "discard" }, c);
  assert.equal(g.discarded, 1);
  assert.equal(g.pile.length, 0);
  assert.equal(g.stage, "lead");
});

test("Hogshit standard: ranks run Aces, 2s, 3s in seat order and nobody may pass", () => {
  const c = ctx(), g = hs.setup(3, c, { standard: true });
  Object.assign(g, { turn: 0 });
  assert.equal(g.rank, 1);
  hs.act(g, 0, { type: "play", cards: [g.hands[0][0]] }, c);
  assert.equal(g.rank, 2);
  assert.equal(g.turn, 1);
  c.now = 5000;
  assert.throws(() => hs.act(g, 1, { type: "pass" }, c), /not allowed/);
  g.rank = 13;
  hs.act(g, 1, { type: "play", cards: [g.hands[1][0]] }, c);
  assert.equal(g.rank, 1, "after kings it loops back to aces");
});

test("Hogshit: your last cards only count once the next pig plays on top, then the table votes", () => {
  const ev = [], c = ctx(ev, { humans: [0, 1, 2] }), g = hs.setup(3, c);
  Object.assign(g, { turn: 0, starter: 0, leader: 0 });
  g.hands[0] = g.hands[0].slice(0, 1);
  hs.act(g, 0, { type: "play", rank: 3, cards: g.hands[0].slice() }, c);
  assert.ok(g.finishing);
  c.now = 60000;
  hs.tick(g, c);
  assert.deepEqual(g.finished, [], "no timer finishes a pig");
  hs.act(g, 1, { type: "play", cards: [g.hands[1][0]] }, c);
  assert.deepEqual(g.finished, [0]);
  assert.equal(g.stage, "vote");
  hs.act(g, 1, { type: "vote", yes: true }, c);
  hs.act(g, 2, { type: "vote", yes: true }, c);
  assert.equal(g.stage, "vote", "waits for every human, the winner included");
  hs.act(g, 0, { type: "vote", yes: false }, c);
  assert.equal(g.stage, "play");
  assert.ok(ev.some((e) => e.t === "voted" && e.go));
});

test("Hogshit: a majority for stopping sends everyone back to the lobby", () => {
  const s = createRoom("ABCD", "A", "a", 5);
  act(s, "a", { type: "opts", mode: "hs" });
  join(s, "B", "b"); join(s, "C", "c");
  act(s, "a", { type: "start" }, 0);
  const g = s.game;
  g.turn = g.leader = 0;
  g.stage = "lead";
  g.hands[0] = g.hands[0].slice(0, 1);
  act(s, "a", { type: "play", rank: 4, cards: g.hands[0].slice() }, 0);
  act(s, "b", { type: "play", cards: [g.hands[1][0]] }, 10000);
  for (const id of ["a", "b", "c"]) act(s, id, { type: "vote", yes: id === "b" }, 10001);
  assert.equal(s.phase, "lobby");
  assert.deepEqual(s.results.finished, [0]);
});

test("Pepper: an unpicked coaster is chosen at random after ten seconds", () => {
  const c = ctx(), g = pepper.setup(3, c);
  g.starter = 0;
  pepper.act(g, 0, { type: "place", face: "T" }, c);
  pepper.act(g, 1, { type: "place", face: "P" }, c);
  pepper.act(g, 2, { type: "place", face: "T" }, c);
  pepper.act(g, 0, { type: "bid", n: 3 }, c);
  pepper.act(g, 0, { type: "flip", seat: 0 }, c);
  pepper.act(g, 0, { type: "flip", seat: 1 }, c);
  assert.equal(pepper.deadline(g), 10000);
  c.now = 10000;
  pepper.tick(g, c);
  assert.equal(g.seats[0].hand.length, 3);
  assert.equal(g.stage, "setup");
});

test("Hogshit: when the vote times out, only cast votes count", () => {
  const ev = [], c = ctx(ev, { humans: [0, 1, 2] }), g = hs.setup(3, c);
  Object.assign(g, { turn: 0, starter: 0, leader: 0 });
  g.hands[0] = g.hands[0].slice(0, 1);
  hs.act(g, 0, { type: "play", rank: 3, cards: g.hands[0].slice() }, c);
  c.now = 6000;
  hs.act(g, 1, { type: "play", cards: [g.hands[1][0]] }, c);
  c.now = 7000;
  hs.act(g, 1, { type: "vote", yes: true }, c);
  c.now = 40000;
  hs.tick(g, c);
  assert.equal(g.stage, "play", "one yes and two silent pigs keeps the game going");
});

test("Hogshit: if everyone passes round to your last cards, they stand", () => {
  const c = ctx([], { humans: [] }), g = hs.setup(3, c);
  Object.assign(g, { turn: 0, starter: 0, leader: 0 });
  g.hands[0] = g.hands[0].slice(0, 1);
  hs.act(g, 0, { type: "play", rank: 3, cards: g.hands[0].slice() }, c);
  c.now = 5000;
  hs.act(g, 1, { type: "pass" }, c);
  hs.act(g, 2, { type: "pass" }, c);
  assert.deepEqual(g.finished, [0]);
  assert.equal(g.pile.length, 0, "the stack is binned");
});

test("result is null while a game runs and names each game's winners once it ends", () => {
  const ids = (side) => side.players.slice().sort();
  const pep = room(4, { mode: "pepper" }, 3);
  assert.equal(result(pep), null);
  playOut(pep);
  const r1 = result(pep), winner = pep.players[pep.game.winner].id;
  assert.equal(r1.kind, "versus");
  assert.equal(r1.mode, "pepper");
  assert.deepEqual(r1.sides.find((x) => x.place === 1).players, [winner]);
  assert.equal(r1.sides.find((x) => x.place === 2).players.length, 3);

  const pst = playOut(room(3, { mode: "pest" }, 9));
  const r2 = result(pst), loser = pst.players[pst.game.loser].id;
  assert.equal(r2.mode, "pest");
  assert.deepEqual(r2.sides.find((x) => x.place === 2).players, [loser]);
  assert.deepEqual(ids(r2.sides.find((x) => x.place === 1)), pst.players.map((p) => p.id).filter((id) => id !== loser).sort());

  const hog = room(4, { mode: "hs" }, 11);
  assert.equal(result(hog), null);
  playOut(hog);
  const r3 = result(hog);
  assert.equal(r3.mode, "hs");
  assert.deepEqual(r3.sides.flatMap((x) => x.players).sort(), hog.players.map((p) => p.id).sort());
  assert.deepEqual(r3.sides.slice(0, hog.game.finished.length).map((x) => x.players[0]), hog.game.finished.map((i) => hog.players[i].id));
  act(hog, "h", { type: "lobby" });
  assert.equal(result(hog), null, "back in the lobby the next game is not decided");
});

test("a Hogshit table that votes to stop reports the pigs that got out, then everyone else", () => {
  const s = createRoom("ABCD", "A", "a", 5);
  act(s, "a", { type: "opts", mode: "hs" });
  join(s, "B", "b"); join(s, "C", "c");
  act(s, "a", { type: "start" }, 0);
  const g = s.game;
  g.turn = g.leader = 0;
  g.stage = "lead";
  g.hands[0] = g.hands[0].slice(0, 1);
  act(s, "a", { type: "play", rank: 4, cards: g.hands[0].slice() }, 0);
  act(s, "b", { type: "play", cards: [g.hands[1][0]] }, 10000);
  assert.equal(result(s), null);
  for (const id of ["a", "b", "c"]) act(s, id, { type: "vote", yes: id === "b" }, 10001);
  assert.deepEqual(result(s), { kind: "versus", mode: "hs", sides: [{ players: ["a"], place: 1 }, { players: ["b", "c"], place: 2 }] });
});
