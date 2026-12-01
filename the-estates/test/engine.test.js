import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, stepBot, waitingOn, botSeat, START_CASH, result } from "../src/engine.js";
import {
  COMPANIES, ROOFTOPS, LOTS, WHITE, newBoard, offers, targets, place, ended, requirement, rowComplete,
  buildingScores, rowScores, pieceKey, targetKey,
} from "../public/rules.js";

let seed = 1;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
function table(n, s0 = 7) {
  seed = s0;
  const s = createRoom("ABCD", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "start" }, rng);
  return s;
}
const id = (s, seat) => s.players[seat].id;
const go = (s, seat, a) => act(s, id(s, seat), a, rng);
const cube = (c, v) => ({ k: "cube", y: 0, x: 0, c, v });
const lot = (...vs) => ({ cubes: vs.map((v) => ({ c: 0, v })), roof: null });
const roofed = (roof, ...cubes) => ({ cubes: cubes.map(([c, v]) => ({ c, v })), roof: { n: 0, v: roof } });
const keys = (ts) => ts.map(targetKey).sort();
// Runs one whole auction where everybody passes, so the auctioneer places for free.
function freeAuction(s, key) {
  const a = s.turn, n = s.players.length;
  go(s, a, { type: "pick", key });
  for (let k = 1; k < n; k++) go(s, (a + k) % n, { type: "pass" });
  return a;
}

test("setup: 36 cubes, 24 in three yard rows of 8, 12 rooftops, $12M each", () => {
  const s = table(4);
  const yard = s.board.yard.flat();
  assert.equal(yard.length, 24);
  assert.equal(new Set(yard.map((c) => `${c.c}-${c.v}`)).size, 24, "every cube is a distinct colour and number");
  assert.ok(yard.every((c) => c.c >= 0 && c.c < 6 && c.v >= 1 && c.v <= 6));
  assert.deepEqual([...s.roofs].sort(), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  assert.equal(s.board.roofsLeft, 12);
  assert.deepEqual(s.board.spare, { permits: [1, 2, 3], mayor: true, cancel: true });
  assert.ok(s.players.every((p) => p.cash === START_CASH && p.stash === 0));
  assert.equal(COMPANIES.length, 6);
  assert.equal(WHITE.flat().length, 5, "five white-dirt lots");
  assert.equal(s.stage, "choose");
});

test("player count is 2 to 5", () => {
  const s = createRoom("ABCD", "P0", "id0");
  assert.throws(() => act(s, "id0", { type: "start" }, rng), /needs 2 to 5/);
  for (let i = 1; i < 5; i++) join(s, "P" + i, "id" + i);
  assert.throws(() => join(s, "P5", "id5"), /full/);
  assert.throws(() => join(s, "p1", "idx"), /full|taken/);
});

test("only cubes at either end of a yard row can be auctioned", () => {
  const b = table(3).board;
  const cubes = offers(b).filter((o) => o.k === "cube");
  assert.equal(cubes.length, 6);
  assert.deepEqual(cubes.map((o) => o.x).sort(), [0, 0, 0, 7, 7, 7]);
  b.yard[0][0] = null; b.yard[0][7] = null;
  assert.deepEqual(offers(b).filter((o) => o.k === "cube" && o.y === 0).map((o) => o.x), [1, 6]);
  b.yard[1] = b.yard[1].map((c, x) => (x === 3 ? c : null));
  assert.equal(offers(b).filter((o) => o.y === 1).length, 1, "a lone cube is offered once");
  b.yard[2].fill(null);
  assert.equal(offers(b).filter((o) => o.y === 2).length, 0);
});

test("a rooftop is offered only while some building lacks one", () => {
  const b = newBoard();
  assert.ok(!offers(b).some((o) => o.k === "roof"));
  b.rows[0].lots.push(lot(4));
  assert.ok(offers(b).some((o) => o.k === "roof"));
  b.rows[0].lots[0].roof = { n: 0, v: 2 };
  assert.ok(!offers(b).some((o) => o.k === "roof"));
});

test("floor cubes: street first, no gaps, lower number on top, at most 6 high, never on a rooftop", () => {
  const b = newBoard();
  assert.deepEqual(keys(targets(b, cube(1, 3))), ["0:0::", "1:0::", "2:0::"], "an empty site only opens the street lots");
  b.rows[1].lots.push(lot(5), lot(3));
  const t = keys(targets(b, cube(1, 4)));
  assert.ok(t.includes("1:0::"), "a 4 goes on a 5");
  assert.ok(!t.includes("1:1::"), "a 4 does not go on a 3");
  assert.ok(t.includes("1:2::"), "or beside the last building");
  assert.ok(!keys(targets(b, cube(1, 5))).includes("1:0::"), "an equal number does not stack");
  b.rows[1].lots[0] = lot(6, 5, 4, 3, 2);
  assert.ok(keys(targets(b, cube(1, 1))).includes("1:0::"), "the sixth floor fits");
  b.rows[1].lots[0] = { cubes: [6, 5, 4, 3, 2, 1].map((v) => ({ c: 0, v })), roof: null };
  b.rows[1].lots[1] = { ...lot(6), roof: { n: 0, v: 1 } };
  const none = keys(targets(b, cube(1, 1)));
  assert.ok(!none.includes("1:0::") && !none.includes("1:1::"), "not on a rooftop, and six floors is the limit");
});

test("white-dirt lots hold a single floor cube", () => {
  const b = newBoard();
  b.rows[0].lots.push(lot(6));
  assert.ok(!keys(targets(b, cube(1, 2))).includes("0:0::"), "row 1 lot 1 is white dirt");
  b.rows[1].lots.push(lot(6), lot(6), lot(6));
  const t = keys(targets(b, cube(1, 2)));
  assert.ok(t.includes("1:0::") && t.includes("1:1::") && !t.includes("1:2::"), "row 2 lot 3 is white dirt");
  assert.ok(keys(targets(b, { k: "roof", n: 0, v: 1 })).includes("0:0::"), "a white lot still takes a rooftop");
});

test("a row stops at 4 buildings unless a permit moves the line; the meadow lots are real lots", () => {
  const b = newBoard();
  b.rows[0].lots.push(lot(1), lot(1), lot(1), lot(1));
  assert.ok(!keys(targets(b, cube(1, 6))).some((k) => k.startsWith("0:4")), "no fifth building without a permit");
  place(b, { k: "permit", v: 2 }, { row: 0, sign: 1 }, 0);
  assert.equal(requirement(b.rows[0]), 6);
  assert.ok(keys(targets(b, cube(1, 6))).includes("0:4::"), "the first meadow lot opens");
  b.rows[0].lots.push(lot(1), lot(1));
  assert.ok(!keys(targets(b, cube(1, 6))).some((k) => k.startsWith("0:6")), "nobody builds on or past the permit");
});

test("building permits lengthen or shorten by their barrier value and stack in one row", () => {
  const b = newBoard();
  const p2 = targets(b, { k: "permit", v: 2 }).filter((t) => t.row === 1);
  assert.deepEqual(p2.map((t) => [t.sign, t.req]), [[-1, 2], [1, 6]]);
  place(b, { k: "permit", v: 2 }, p2[0], 0);
  assert.equal(requirement(b.rows[1]), 2);
  assert.deepEqual(b.spare.permits, [1, 3]);
  // Rulebook example: a 2 barrier shortened the middle row, then the 3 barrier lengthens it to 5.
  const p3 = targets(b, { k: "permit", v: 3 }).find((t) => t.row === 1 && t.sign === 1);
  assert.equal(p3.req, 5);
  place(b, { k: "permit", v: 3 }, p3, 1);
  assert.equal(requirement(b.rows[1]), 5);
  assert.deepEqual(b.rows[1].permits, [{ v: 2, sign: -1 }, { v: 3, sign: 1 }], "both permits now mark the same lot");
});

test("a permit cannot shorten a row below the lots already developed, or leave the board", () => {
  const b = newBoard();
  b.rows[0].lots.push(lot(1), lot(1), lot(1));
  const signs = (v) => targets(b, { k: "permit", v }).filter((t) => t.row === 0).map((t) => t.sign);
  assert.deepEqual(signs(1), [-1, 1], "3 developed: shortening to 3 is fine");
  assert.deepEqual(signs(2), [1], "shortening to 2 is not");
  assert.deepEqual(targets(b, { k: "permit", v: 3 }).filter((t) => t.row === 2).map((t) => t.req), [1, 7]);
  place(b, { k: "permit", v: 3 }, { row: 2, sign: -1 }, 0);
  assert.deepEqual(targets(b, { k: "permit", v: 1 }).filter((t) => t.row === 2).map((t) => t.req), [2], "a row keeps at least one lot");
  const c = newBoard();
  place(c, { k: "permit", v: 3 }, { row: 0, sign: 1 }, 0);
  place(c, { k: "permit", v: 2 }, { row: 0, sign: 1 }, 0);
  assert.equal(requirement(c.rows[0]), 9);
  assert.deepEqual(targets(c, { k: "permit", v: 1 }).filter((t) => t.row === 0).map((t) => t.req), [8], `no lot ${LOTS + 1} for a permit to stand on`);
});

test("a permit can reopen a completed row", () => {
  const b = newBoard();
  b.rows[0].lots.push(roofed(1, [0, 1]), roofed(1, [0, 1]), roofed(1, [0, 1]), roofed(1, [0, 1]));
  assert.ok(rowComplete(b.rows[0]));
  const res = place(b, { k: "permit", v: 1 }, { row: 0, sign: 1 }, 0);
  assert.deepEqual(res.reopened, [0]);
  assert.ok(!rowComplete(b.rows[0]));
});

test("the cancel cube removes one permit and the row follows the permits that remain", () => {
  const b = newBoard();
  assert.deepEqual(targets(b, { k: "cancel" }), [], "nothing to cancel");
  place(b, { k: "permit", v: 2 }, { row: 1, sign: -1 }, 0);
  place(b, { k: "permit", v: 3 }, { row: 1, sign: 1 }, 0);
  assert.deepEqual(targets(b, { k: "cancel" }).map((t) => [t.v, t.req]), [[2, 7], [3, 2]]);
  place(b, { k: "cancel" }, { row: 1, v: 2 }, 0);
  assert.equal(requirement(b.rows[1]), 7);
  assert.deepEqual(b.rows[1].permits, [{ v: 3, sign: 1 }]);
  assert.equal(b.spare.cancel, false);
  assert.ok(!b.spare.permits.includes(2), "the cancelled permit is out of the game");
  const c = newBoard();
  place(c, { k: "permit", v: 1 }, { row: 0, sign: 1 }, 0);
  place(c, { k: "cancel" }, { row: 0, v: 1 }, 0);
  assert.equal(requirement(c.rows[0]), 4, "with no permits left the row is back to 4");
});

test("a lengthening permit cannot be cancelled once the row has grown past the shorter line", () => {
  const b = newBoard();
  place(b, { k: "permit", v: 2 }, { row: 0, sign: 1 }, 0);
  b.rows[0].lots.push(lot(1), lot(1), lot(1), lot(1), lot(1));
  assert.deepEqual(targets(b, { k: "cancel" }), []);
  b.rows[0].lots.pop();
  assert.equal(targets(b, { k: "cancel" }).length, 1);
});

test("the first cube of a colour wins its certificate, and only the first", () => {
  const b = newBoard();
  assert.equal(place(b, cube(3, 5), { row: 0, lot: 0 }, 2).cert, 3);
  assert.equal(place(b, cube(3, 2), { row: 1, lot: 0 }, 1).cert, null);
  assert.deepEqual(b.certs, [null, null, null, 2, null, null]);
});

test("scoring: the top cube's owner scores the whole building, plus in complete rows, minus otherwise, Mayor doubles", () => {
  const b = newBoard();
  b.certs = [0, 1, 2, null, null, null];
  // Rulebook example: grey 2, blue 1, rooftop 6 scores 9 for the owner of Blue.
  b.rows[0].lots.push(roofed(6, [2, 2], [0, 1]));
  assert.deepEqual(rowScores(b, 0, 3), [-9, 0, 0], "an incomplete row turns it into minus 9");
  b.rows[0].lots.push(roofed(3, [1, 4]), roofed(1, [3, 5]), roofed(2, [2, 6]));
  assert.ok(rowComplete(b.rows[0]));
  assert.deepEqual(rowScores(b, 0, 3), [9, 7, 8], "nobody owns Golden, so that building scores for no one");
  b.mayor = 0;
  assert.deepEqual(rowScores(b, 0, 3), [18, 14, 16]);
  b.rows[1].lots.push({ cubes: [{ c: 1, v: 5 }, { c: 0, v: 2 }], roof: null });
  b.mayor = 1;
  assert.deepEqual(rowScores(b, 1, 3), [-14, 0, 0], "an unroofed building still counts against its owner");
  assert.deepEqual(buildingScores(b, 3), [9 - 14, 7, 8]);
});

test("the game ends when two rows are complete, or when no building can be finished", () => {
  const b = newBoard();
  const full = () => [roofed(1, [0, 1]), roofed(1, [0, 1]), roofed(1, [0, 1]), roofed(1, [0, 1])];
  b.yard[0][0] = { c: 0, v: 1 };
  b.rows[0].lots = full();
  assert.equal(ended(b), null);
  b.rows[1].lots = full().slice(0, 3);
  assert.equal(ended(b), null);
  place(b, { k: "permit", v: 1 }, { row: 1, sign: -1 }, 0);
  assert.equal(ended(b), "rows", "shortening a row can complete it");
  const c = newBoard();
  c.yard[0][0] = { c: 0, v: 1 };
  c.roofsLeft = 0;
  assert.equal(ended(c), "roofs");
  const d = newBoard();
  assert.equal(ended(d), "cubes", "no cubes in the yard and nothing left to roof");
  d.rows[0].lots.push(lot(3));
  assert.equal(ended(d), null, "an open building can still take a rooftop");
});

test("illegal earnings: $1M at the start of your own turn, once, and it cannot be bid", () => {
  const s = table(3), a = s.turn, b = (a + 1) % 3;
  assert.throws(() => go(s, b, { type: "stash" }), /not your move/);
  go(s, a, { type: "stash" });
  assert.equal(s.players[a].cash, 11);
  assert.equal(s.players[a].stash, 1);
  assert.throws(() => go(s, a, { type: "stash" }), /once/);
  go(s, a, { type: "pick", key: "mayor" });
  assert.throws(() => go(s, a, { type: "stash" }), /not your move/);
  s.players[b].cash = 2; s.players[b].stash = 5;
  assert.throws(() => go(s, b, { type: "bid", amount: 3 }), /more money than you have/);
  go(s, b, { type: "bid", amount: 2 });
});

test("auction: clockwise from the auctioneer's left, one bid each, each higher than the last", () => {
  const s = table(4), a = s.turn, seat = (k) => (a + k) % 4;
  assert.throws(() => go(s, seat(1), { type: "pick", key: "mayor" }), /not your move/);
  assert.throws(() => go(s, a, { type: "pick", key: "nope" }), /cannot be auctioned/);
  go(s, a, { type: "pick", key: "mayor" });
  assert.equal(s.stage, "bid");
  assert.throws(() => go(s, seat(2), { type: "bid", amount: 1 }), /not your move/);
  assert.throws(() => go(s, a, { type: "bid", amount: 1 }), /not your move/, "the auctioneer does not bid");
  assert.throws(() => go(s, seat(1), { type: "bid", amount: 0 }), /whole number/);
  assert.throws(() => go(s, seat(1), { type: "bid", amount: 1.5 }), /whole number/);
  assert.throws(() => go(s, seat(1), { type: "bid", amount: 13 }), /more money/);
  go(s, seat(1), { type: "bid", amount: 3 });
  assert.throws(() => go(s, seat(1), { type: "bid", amount: 5 }), /not your move/, "one bid each");
  assert.throws(() => go(s, seat(2), { type: "bid", amount: 3 }), /more than \$3M/);
  go(s, seat(2), { type: "pass" });
  go(s, seat(3), { type: "bid", amount: 4 });
  assert.equal(s.stage, "decide");
  assert.deepEqual(s.auction.high, { seat: seat(3), amount: 4 });
  assert.equal(waitingOn(s), id(s, a));
});

test("the auctioneer sells to the high bidder, who pays the auctioneer and places the piece", () => {
  const s = table(3), a = s.turn, b = (a + 1) % 3, c = (a + 2) % 3;
  go(s, a, { type: "pick", key: "mayor" });
  go(s, b, { type: "bid", amount: 2 });
  go(s, c, { type: "bid", amount: 5 });
  assert.throws(() => go(s, c, { type: "sell" }), /not your move/);
  go(s, a, { type: "sell" });
  assert.deepEqual([a, b, c].map((i) => s.players[i].cash), [17, 12, 7]);
  assert.equal(s.auction.winner, c);
  assert.throws(() => go(s, a, { type: "place", target: { row: 0 } }), /not your move/);
  go(s, c, { type: "place", target: { row: 2 } });
  assert.equal(s.board.mayor, 2);
  assert.equal(s.board.spare.mayor, false);
  assert.equal(s.turn, b, "the next player clockwise is the new auctioneer");
  assert.equal(s.stage, "choose");
});

test("or keeps the piece and pays the high bid to the high bidder, if they can afford it", () => {
  const s = table(3), a = s.turn, b = (a + 1) % 3, c = (a + 2) % 3;
  go(s, a, { type: "pick", key: "p3" });
  go(s, b, { type: "bid", amount: 6 });
  go(s, c, { type: "pass" });
  s.players[a].cash = 5;
  assert.throws(() => go(s, a, { type: "keep" }), /do not have/);
  s.players[a].cash = 12;
  go(s, a, { type: "keep" });
  assert.deepEqual([a, b, c].map((i) => s.players[i].cash), [6, 18, 12]);
  assert.equal(s.auction.winner, a);
  go(s, a, { type: "place", target: { row: 0, sign: 1 } });
  assert.equal(requirement(s.board.rows[0]), 7);
});

test("if everyone passes the auctioneer takes the piece for free", () => {
  const s = table(4), key = pieceKey(offers(s.board)[0]);
  const a = freeAuction(s, key);
  assert.equal(s.stage, "place");
  assert.equal(s.auction.winner, a);
  assert.ok(s.players.every((p) => p.cash === 12));
  assert.throws(() => go(s, a, { type: "discard" }), /must be placed/);
  assert.throws(() => go(s, a, { type: "place", target: { row: 0, lot: 3 } }), /not a legal spot/);
  go(s, a, { type: "place", target: { row: 1, lot: 0 } });
  assert.equal(s.board.rows[1].lots.length, 1);
  assert.equal(s.board.certs[s.board.rows[1].lots[0].cubes[0].c], a);
  assert.equal(s.board.yard.flat().filter(Boolean).length, 23);
});

test("permits, the Mayor and the Cancel cube may be discarded; an unusable Cancel cube leaves the game", () => {
  const s = table(2);
  let a = freeAuction(s, "p1");
  go(s, a, { type: "discard" });
  assert.deepEqual(s.board.spare.permits, [2, 3]);
  assert.ok(!offers(s.board).some((o) => pieceKey(o) === "p1"), "a discarded piece never returns");
  a = freeAuction(s, "cancel");
  assert.equal(s.board.spare.cancel, false, "no permit on the board, so it is removed at once");
  assert.equal(s.events.at(-2).t, "discard");
  assert.equal(s.events.at(-2).forced, true);
  assert.equal(s.stage, "choose");
  assert.notEqual(s.turn, a);
});

test("a rooftop is turned face up for its auction and finishes a building", () => {
  const s = table(2);
  let a = freeAuction(s, pieceKey(offers(s.board)[0]));
  go(s, a, { type: "place", target: { row: 0, lot: 0 } });
  const top = s.roofs.at(-1);
  a = s.turn;
  go(s, a, { type: "pick", key: "roof" });
  assert.equal(s.auction.piece.v, top);
  assert.equal(s.roofs.length, 11);
  go(s, (a + 1) % 2, { type: "pass" });
  go(s, a, { type: "place", target: { row: 0, lot: 0 } });
  assert.deepEqual(s.board.rows[0].lots[0].roof, { n: 0, v: top });
  assert.equal(s.board.roofsLeft, 11);
  assert.ok(!offers(s.board).some((o) => o.k === "roof"), "every building is roofed");
});

test("the tie-break is the most checks, cash box included", () => {
  const s = table(3);
  s.board.yard.forEach((r) => r.fill(null));
  s.board.spare = { permits: [], mayor: true, cancel: false };
  s.players[0].stash = 2; s.players[0].cash = 3;
  s.players[1].stash = 2; s.players[1].cash = 9;
  s.players[2].stash = 1; s.players[2].cash = 30;
  const a = freeAuction(s, "mayor");
  go(s, a, { type: "discard" });
  assert.equal(s.phase, "over");
  assert.equal(s.result.why, "cubes");
  assert.deepEqual(s.result.winners, [1]);
  assert.deepEqual(s.result.rows.map((r) => r.score), [2, 2, 1]);
  assert.deepEqual(s.result.rows.map((r) => r.checks), [5, 11, 31]);
});

test("views hide other players' cash and cash boxes, and the face-down rooftops, until the end", () => {
  const s = table(3);
  go(s, s.turn, { type: "stash" });
  for (let seat = 0; seat < 3; seat++) {
    const v = view(s, id(s, seat));
    assert.equal(v.you, seat);
    v.players.forEach((p, i) => {
      if (i === seat) { assert.equal(typeof p.cash, "number"); assert.equal(typeof p.stash, "number"); }
      else { assert.equal(p.cash, null); assert.equal(p.stash, null); }
    });
    assert.ok(!("roofs" in v), "the rooftop stack is never sent");
    assert.ok(!JSON.stringify(v).includes('"roofs":'));
    assert.ok(!JSON.stringify(v).includes("id1"), "seat ids stay on the server");
  }
  const watcher = view(s, "nobody");
  assert.ok(watcher.players.every((p) => p.cash === null && p.stash === null));
});

test("host controls: bots fill seats, players are removed between games, an absent seat can be covered", () => {
  const s = createRoom("ABCD", "P0", "id0");
  join(s, "P1", "id1");
  assert.throws(() => act(s, "id1", { type: "addBot" }), /host/);
  for (let i = 0; i < 3; i++) act(s, "id0", { type: "addBot" });
  assert.throws(() => act(s, "id0", { type: "addBot" }), /full/);
  assert.equal(new Set(s.players.map((p) => p.name)).size, 5);
  act(s, "id0", { type: "kick", seat: 4 });
  assert.equal(s.players.length, 4);
  act(s, "id0", { type: "start" }, rng);
  assert.throws(() => act(s, "id0", { type: "kick", seat: 2 }), /between games/);
  assert.throws(() => act(s, "id0", { type: "addBot" }), /between games/);
  act(s, "id0", { type: "cover", seat: 1, on: true });
  assert.equal(s.players[1].auto, true);
  s.turn = 1;
  assert.equal(botSeat(s), 1);
  act(s, "id0", { type: "cover", seat: 1, on: false });
  assert.equal(botSeat(s), null);
});

// A cube or rooftop with no legal spot is removed from the game, so the checker counts those as they happen.
let gone = { cube: 0, roof: 0 }, seen = 0;
const fresh = () => { gone = { cube: 0, roof: 0 }; seen = 0; };
function checkInvariants(s, n) {
  const b = s.board;
  for (const e of s.events) if (e.seq > seen && e.t === "discard" && e.piece.k in gone) gone[e.piece.k]++;
  seen = s.seq;
  assert.equal(s.players.reduce((t, p) => t + p.cash + p.stash, 0), n * START_CASH, "money is conserved");
  assert.ok(s.players.every((p) => p.cash >= 0 && p.stash >= 0), "nobody is in debt");
  const placed = b.rows.flatMap((r) => r.lots.flatMap((l) => l.cubes));
  assert.equal(new Set([...placed, ...b.yard.flat().filter(Boolean)].map((c) => `${c.c}-${c.v}`)).size, 24 - gone.cube, "no cube is lost or copied");
  const roofsOn = b.rows.flatMap((r) => r.lots).filter((l) => l.roof).length;
  assert.equal(roofsOn + b.roofsLeft + gone.roof, ROOFTOPS.length, "rooftops are on a building or in the stack");
  assert.equal(s.roofs.length, b.roofsLeft - (s.auction?.piece.k === "roof" ? 1 : 0));
  b.rows.forEach((row, r) => {
    const req = requirement(row);
    assert.ok(req >= 1 && req <= LOTS - 1, "a permit always has a lot to stand on");
    assert.ok(row.lots.length <= req, "no building on or past a permit");
    row.lots.forEach((l, i) => {
      assert.ok(l.cubes.length >= 1 && l.cubes.length <= 6);
      if (WHITE[r].includes(i)) assert.equal(l.cubes.length, 1, "white dirt holds one cube");
      for (let k = 1; k < l.cubes.length; k++) assert.ok(l.cubes[k].v < l.cubes[k - 1].v, "numbers fall going up");
    });
  });
  const permitsOn = b.rows.flatMap((r) => r.permits.map((p) => p.v));
  assert.equal(new Set([...permitsOn, ...b.spare.permits]).size, permitsOn.length + b.spare.permits.length, "no permit in two places");
  b.certs.forEach((o, c) => assert.equal(o != null, placed.some((x) => x.c === c), "a certificate is held exactly when its colour is on the board"));
}

test("bots play 300 whole games at every player count with no illegal state", () => {
  const whys = {}, counts = { permit: 0, cancel: 0, mayor: 0, kept: 0, sold: 0, free: 0, stash: 0, forced: 0 };
  let seq = 0;
  for (let g = 0; g < 300; g++) {
    seed = 1000 + g * 7919;
    const n = 2 + (g % 4), s = createRoom("ABCD", "Bot0", "bot:0");
    s.players[0].bot = true;
    for (let i = 1; i < n; i++) act(s, "bot:0", { type: "addBot" });
    act(s, "bot:0", { type: "start" }, rng);
    fresh();
    let moves = 0;
    while (s.phase === "play") {
      assert.ok(stepBot(s, rng), "a bot always has a move");
      assert.ok(++moves < 600, "the game terminates");
      checkInvariants(s, n);
      for (const e of s.events) {
        if (e.seq <= seq) continue;
        if (e.t === "place" && e.piece.k in counts) counts[e.piece.k]++;
        if (e.t in counts) counts[e.t]++;
        if (e.t === "discard" && e.forced) counts.forced++;
      }
      seq = s.seq;
    }
    seq = 0;
    const r = s.result;
    whys[r.why] = (whys[r.why] ?? 0) + 1;
    assert.equal(r.rows.length, n);
    const built = buildingScores(s.board, n);
    r.rows.forEach((row, i) => assert.equal(row.score, built[i] + s.players[i].stash));
    const best = Math.max(...r.rows.map((x) => x.score));
    assert.ok(r.winners.length >= 1 && r.winners.every((w) => r.rows[w].score === best));
    if (r.why === "rows") assert.ok(s.board.rows.filter(rowComplete).length >= 2);
    assert.ok(view(s, "bot:0").players.every((p) => typeof p.cash === "number"), "money is shown at the end");
  }
  console.log("endings", JSON.stringify(whys), "pieces", JSON.stringify(counts));
  assert.ok(counts.permit > 0 && counts.mayor > 0 && counts.kept > 0 && counts.sold > 0 && counts.free > 0 && counts.stash > 0);
});

test("random legal moves also never break the board", () => {
  for (let g = 0; g < 200; g++) {
    seed = 5 + g * 104729;
    const n = 2 + (g % 4), s = table(n, seed);
    fresh();
    let moves = 0;
    while (s.phase === "play") {
      const seat = s.stage === "bid" ? s.auction.next : s.stage === "place" ? s.auction.winner : s.turn, me = s.players[seat];
      let a;
      if (s.stage === "choose") {
        const o = offers(s.board);
        a = !s.stashed && me.cash > 0 && rng() < 0.2 ? { type: "stash" } : { type: "pick", key: pieceKey(o[Math.floor(rng() * o.length)]) };
      } else if (s.stage === "bid") {
        const min = (s.auction.high?.amount ?? 0) + 1;
        a = me.cash >= min && rng() < 0.5 ? { type: "bid", amount: min + Math.floor(rng() * (me.cash - min + 1)) } : { type: "pass" };
      } else if (s.stage === "decide") {
        a = { type: me.cash >= s.auction.high.amount && rng() < 0.5 ? "keep" : "sell" };
      } else {
        const t = targets(s.board, s.auction.piece), k = Math.floor(rng() * (t.length + 1));
        a = k === t.length && ["permit", "mayor", "cancel"].includes(s.auction.piece.k) ? { type: "discard" } : { type: "place", target: t[k % t.length] };
      }
      go(s, seat, a);
      checkInvariants(s, n);
      assert.ok(++moves < 800);
    }
    assert.ok(s.result.winners.length >= 1);
  }
});

test("a rematch deals a fresh site and moves the start one seat left", () => {
  const s = table(3), first = s.starter;
  s.players.forEach((p) => { p.bot = true; });
  while (s.phase === "play") stepBot(s, rng);
  s.players.forEach((p) => { p.bot = false; });
  act(s, "id0", { type: "start" }, rng);
  assert.equal(s.phase, "play");
  assert.equal(s.games, 2);
  assert.equal(s.turn, (first + 1) % 3);
  assert.equal(s.board.yard.flat().filter(Boolean).length, 24);
  assert.ok(s.players.every((p) => p.cash === 12 && p.stash === 0));
});

test("result: null mid-game, then one side per player with the winners in first", () => {
  const s = table(3, 11);
  assert.equal(result(s), null);
  s.players.forEach((p) => { p.bot = true; });
  for (let n = 0; s.phase === "play"; n++) {
    assert.ok(n < 5000, "the game ends");
    assert.ok(stepBot(s, rng), "a bot always has a move");
    if (s.phase === "play") assert.equal(result(s), null);
  }
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]).sort(), s.players.map((p) => p.id).sort());
  const seatOf = (x) => s.players.findIndex((p) => p.id === x.players[0]);
  assert.deepEqual(r.sides.filter((x) => x.place === 1).map(seatOf).sort(), [...s.result.winners].sort());
  const score = (x) => s.result.rows[seatOf(x)].score;
  assert.deepEqual(r.scores, Object.fromEntries(r.sides.map((x) => [x.players[0], score(x)])));
  for (const a of r.sides) for (const b of r.sides) if (score(a) > score(b)) assert.ok(a.place <= b.place);
});
