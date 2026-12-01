import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, botStep, botToMove, waitingOn, result } from "../src/engine.js";
import { MAPS, CARD_TYPES, emptyHand, handCount, paymentOptions, routeState, seededRng, ticketPath } from "../public/rules.js";

const route = (map, a, b, pick = () => true) => MAPS[map].routes.find((r) => ((r.a === a && r.b === b) || (r.a === b && r.b === a)) && pick(r));
const totalCards = (s) => s.players.reduce((n, p) => n + handCount(p.hand), 0) + s.deck.length + s.discard.length
  + s.faceUp.filter(Boolean).length + (s.pending ? s.pending.revealed.length : 0);

function table(map, humans = 2, bots = 0, seed = 7) {
  const s = createRoom("ABCD", "Ann", "ann");
  const rng = seededRng(seed);
  for (let i = 1; i < humans; i++) join(s, "P" + i, "p" + i);
  act(s, "ann", { type: "map", map });
  for (let i = 0; i < bots; i++) act(s, "ann", { type: "addBot" });
  act(s, "ann", { type: "start" }, rng);
  for (const p of s.players) if (p.offer) act(s, p.id, { type: "keepSetup", ids: p.offer.map((t) => t.id) }, rng);
  return { s, rng };
}
const give = (s, pi, cards) => { s.players[pi].hand = { ...emptyHand(), ...cards }; };
const cur = (s) => s.players[s.turn].id;

test("all-bot games finish on both maps and never lose a card", () => {
  for (const map of ["europe", "nordic"]) {
    for (let seed = 1; seed <= 15; seed++) {
      const s = createRoom("ABCD", "Ann", "ann"), rng = seededRng(seed);
      act(s, "ann", { type: "map", map });
      act(s, "ann", { type: "addBot" }); act(s, "ann", { type: "addBot" });
      s.players[0].bot = true;
      act(s, "ann", { type: "start" }, rng);
      let steps = 0;
      while (s.phase !== "over" && steps++ < 4000) { assert.ok(botStep(s, rng), `bot stuck in ${s.phase}`); assert.equal(totalCards(s), 110); }
      assert.equal(s.phase, "over", `${map} seed ${seed} ended`);
      assert.equal(s.scores.length, 3);
    }
  }
});

test("setup deals Europe 1 long + 3 and Nordic 5, keep at least 2", () => {
  const s = createRoom("ABCD", "Ann", "ann"), rng = seededRng(1);
  join(s, "Bob", "bob");
  act(s, "ann", { type: "start" }, rng);
  assert.equal(s.players[0].offer.length, 4);
  assert.equal(s.players[0].offer.filter((t) => t.long).length, 1);
  assert.throws(() => act(s, "ann", { type: "keepSetup", ids: [s.players[0].offer[0].id] }), /at least 2/);
  assert.equal(waitingOn(s), "ann");
  const n = createRoom("WXYZ", "Ann", "ann");
  join(n, "Bob", "bob"); act(n, "ann", { type: "map", map: "nordic" }); act(n, "ann", { type: "start" }, rng);
  assert.equal(n.players[1].offer.length, 5);
});

test("Europe: a face-up locomotive is the whole draw and cannot be the second card", () => {
  const { s, rng } = table("europe");
  s.faceUp = ["loco", "red", "blue", "green", "white"];
  const first = s.turn;
  act(s, cur(s), { type: "takeFace", slot: 0 }, rng);
  assert.notEqual(s.turn, first, "turn passed after one loco");
  s.faceUp = ["red", "loco", "blue", "green", "white"];
  act(s, cur(s), { type: "takeFace", slot: 0 }, rng);
  s.faceUp[1] = "loco";
  assert.throws(() => act(s, cur(s), { type: "takeFace", slot: 1 }, rng), /only card/);
});

test("Nordic: face-up locomotives are unlimited and never pay a regular route", () => {
  const { s, rng } = table("nordic");
  s.faceUp = ["loco", "red", "blue", "green", "white"];
  const first = s.turn;
  act(s, cur(s), { type: "takeFace", slot: 0 }, rng);
  assert.equal(s.turn, first, "still my turn after a loco");
  act(s, cur(s), { type: "takeDeck" }, rng);
  give(s, s.turn, { loco: 5, red: 1 });
  assert.equal(paymentOptions(s, route("nordic", "Umeå", "Luleå"), s.turn).length, 0, "red 3 needs real reds");
  assert.ok(paymentOptions(s, route("nordic", "Bergen", "Oslo", (r) => r.color === "red"), s.turn).length, "tunnels take locos");
});

test("Nordic ferry: any three cards stand in for a locomotive", () => {
  const { s, rng } = table("nordic");
  const r = route("nordic", "Helsinki", "Tallinn");
  give(s, s.turn, { red: 1, blue: 3 });
  const opts = paymentOptions(s, r, s.turn);
  assert.ok(opts.length);
  assert.equal(handCount(opts[0].cost), 4);
  const me = s.turn;
  act(s, cur(s), { type: "claim", route: r.id, opt: 0 }, rng);
  assert.equal(s.claims[r.id], me);
  assert.equal(handCount(s.players[me].hand), 0);
});

test("Murmansk–Lieksa: four cards stand in for one coloured card", () => {
  const { s } = table("nordic");
  const r = route("nordic", "Murmansk", "Lieksa");
  give(s, s.turn, { green: 8, red: 4 });
  const opts = paymentOptions(s, r, s.turn);
  assert.equal(opts[0].color, "green");
  assert.equal(opts[0].any, 4);
});

test("Europe ferry needs a locomotive per loco space", () => {
  const { s } = table("europe");
  const r = route("europe", "Athina", "Smyrna");
  give(s, s.turn, { red: 4 });
  assert.equal(paymentOptions(s, r, s.turn).length, 0);
  give(s, s.turn, { red: 1, loco: 1 });
  assert.equal(paymentOptions(s, r, s.turn)[0].label, "1× red + 1× loco");
});

test("tunnel: matching reveals cost extra; withdrawing keeps the cards", () => {
  const { s, rng } = table("europe");
  const r = route("europe", "Paris", "Zürich"), me = s.turn;
  give(s, me, { orange: 3 });
  s.deck.push("orange", "loco", "red");
  act(s, cur(s), { type: "claim", route: r.id, opt: 0 }, rng);
  assert.equal(s.phase, "tunnel");
  assert.equal(s.pending.extra, 2);
  assert.equal(s.pending.canPay, false);
  act(s, cur(s), { type: "tunnel", pay: true }, rng);
  assert.equal(s.claims[r.id], undefined);
  assert.equal(s.players[me].hand.orange, 3);
  assert.equal(s.phase, "idle");
  assert.notEqual(s.turn, me);
});

test("tunnel: paying the extra claims the route", () => {
  const { s, rng } = table("europe");
  const r = route("europe", "Paris", "Zürich"), me = s.turn;
  give(s, me, { orange: 4, loco: 1 });
  s.deck.push("orange", "loco", "red");
  act(s, cur(s), { type: "claim", route: r.id, opt: 0 }, rng);
  act(s, cur(s), { type: "tunnel", pay: true }, rng);
  assert.equal(s.claims[r.id], me);
  assert.equal(handCount(s.players[me].hand), 0);
  assert.equal(s.players[me].score, 4);
});

test("double routes close in a 3-player Europe game, open with 4", () => {
  const { s, rng } = table("europe", 3);
  const [a, b] = MAPS.europe.routes.filter((r) => r.a === "Bruxelles" && r.b === "Paris");
  give(s, s.turn, { yellow: 2 });
  act(s, cur(s), { type: "claim", route: a.id, opt: 0 }, rng);
  assert.equal(routeState(s, b, s.turn), "closed");
  const four = table("europe", 4).s;
  four.claims[a.id] = 0;
  assert.equal(routeState(four, b, 1), "open");
  assert.equal(routeState(four, b, 0), "ownTwin");
});

test("stations cost 1, 2, then 3 cards and borrow an opponent route", () => {
  const { s, rng } = table("europe");
  const me = s.turn, other = 1 - me, r = route("europe", "Paris", "Dieppe");
  s.claims[r.id] = other;
  s.players[me].tickets = [{ id: "x", a: "Paris", b: "Dieppe", pts: 5 }];
  give(s, me, { red: 1 });
  act(s, cur(s), { type: "station", city: "Paris", opt: 0 }, rng);
  assert.equal(s.stations.Paris, me);
  assert.equal(s.players[me].tickets[0].done, true);
  s.turn = me; give(s, me, { red: 1 });
  assert.throws(() => act(s, cur(s), { type: "station", city: "Wien", opt: 0 }, rng), /cards for a station/);
});

test("view hides other hands, tickets and blind draws", () => {
  const { s, rng } = table("europe");
  const me = s.turn, other = 1 - me;
  act(s, cur(s), { type: "takeDeck" }, rng);
  const mine = view(s, s.players[me].id), theirs = view(s, s.players[other].id);
  const lastDraw = (v) => v.events.filter((e) => e.type === "draw").at(-1);
  assert.ok(CARD_TYPES.includes(lastDraw(mine).card));
  assert.equal(lastDraw(theirs).card, undefined);
  assert.equal(theirs.players[me].hand, null);
  assert.equal(theirs.players[me].tickets, null);
  assert.ok(theirs.players[other].hand);
  assert.ok(!JSON.stringify(theirs).includes(JSON.stringify(s.players[me].hand)) || handCount(s.players[me].hand) === 0);
});

test("ticket path prefers your own routes and avoids taken ones", () => {
  const { s } = table("europe");
  const t = { a: "Paris", b: "Wien" };
  const path = ticketPath(s, 0, t);
  assert.ok(path.length >= 2);
  for (const id of path) s.claims[id] = 1;
  const detour = ticketPath(s, 0, t);
  assert.ok(detour === null || detour.every((id) => s.claims[id] === undefined));
});

test("map and seat limits", () => {
  const s = createRoom("ABCD", "Ann", "ann");
  for (let i = 0; i < 3; i++) act(s, "ann", { type: "addBot" });
  assert.throws(() => act(s, "ann", { type: "map", map: "nordic" }), /at most 3/);
  act(s, "ann", { type: "kick", seat: 3 });
  act(s, "ann", { type: "map", map: "nordic" });
  assert.throws(() => join(s, "Zed", "zed"), /full/);
  act(s, "ann", { type: "start" }, seededRng(3));
  assert.equal(s.phase, "setup");
  assert.equal(botToMove(s), false);
});

test("result is null until the game is over, then ranks every player by total", () => {
  const s = createRoom("ABCD", "Ann", "ann"), rng = seededRng(3);
  act(s, "ann", { type: "addBot" }); act(s, "ann", { type: "addBot" });
  s.players[0].bot = true;
  assert.equal(result(s), null);
  act(s, "ann", { type: "start" }, rng);
  for (let steps = 0; s.phase !== "over"; steps++) {
    assert.ok(steps < 4000, "the game ends");
    assert.equal(result(s), null);
    assert.ok(botStep(s, rng));
  }
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]).sort(), s.players.map((p) => p.id).sort());
  const total = (x) => s.scores[s.players.findIndex((p) => p.id === x.players[0])].total;
  for (const a of r.sides) for (const b of r.sides) {
    if (total(a) > total(b)) assert.ok(a.place < b.place);
    if (total(a) === total(b)) assert.equal(a.place, b.place);
  }
  assert.ok(r.sides.some((x) => x.place === 1));
});
