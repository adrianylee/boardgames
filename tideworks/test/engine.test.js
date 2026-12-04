import assert from "node:assert/strict";
import test from "node:test";
import {
  act, botMove, BUOYS, createRoom, evaluate, hasMove, join, orient, ROUNDS, SHAPES, SIZE, view, waitingOn,
} from "../public/engine.js";

function startRoom() {
  const room = createRoom("TIDE", "Ada", "host");
  join(room, "Lin", "friend");
  act(room, "host", { type: "start" });
  room.market[0] = 0;
  return room;
}

test("buoys are symmetric, and rotating or mirroring a quay normalizes its coordinates", () => {
  assert.deepEqual([...BUOYS].reverse(), BUOYS.map((cell) => SIZE * SIZE - 1 - cell));
  assert(BUOYS.includes(40));
  assert.deepEqual(orient(SHAPES[6], 1), [[2, 0], [1, 0], [0, 0], [0, 1]]);
  assert.deepEqual(orient(SHAPES[6], 0, true), [[1, 0], [1, 1], [1, 2], [0, 2]]);
});

test("covering a buoy and joining existing docks scores once per eligible edge", () => {
  const room = startRoom();
  room.board[1] = 0;
  room.board[2] = 0;
  room.board[11 + SIZE] = 1;
  const placement = { type: "place", slot: 0, x: 1, y: 1 };
  assert.deepEqual(evaluate(room, 0, placement), { cells: [10, 11], points: 5 });
  act(room, "host", placement);
  assert.equal(room.players[0].score, 5);
  assert.deepEqual(room.board.slice(10, 12), [0, 0]);
  assert.equal(waitingOn(room), "friend");
  assert.equal(room.market.length, 3);
});

test("invalid actions never advance the turn or modify the harbor", () => {
  const room = startRoom();
  room.board[0] = 1;
  const before = structuredClone(room);
  const placement = { type: "place", slot: 0, x: 0, y: 0 };
  assert.throws(() => act(room, "friend", placement), /not your turn/);
  assert.throws(() => act(room, "host", placement), /overlaps/);
  assert.throws(() => act(room, "host", { ...placement, x: 8 }), /fit inside/);
  assert.throws(() => act(room, "host", { ...placement, x: -1 }), /inside the harbor/);
  assert.throws(() => act(room, "host", { ...placement, slot: "0" }), /market/);
  assert.throws(() => act(room, "host", { ...placement, rotation: 4 }), /orientation/);
  assert.throws(() => act(room, "host", { ...placement, mirror: "true" }), /orientation/);
  assert.throws(() => act(room, "host", { type: "pass" }), /still a piece/);
  assert.deepEqual(room, before);
});

test("selecting from the market and passing out a four-seat game completes six rounds", () => {
  const room = startRoom();
  assert.throws(() => join(room, "Kai", "guest"), /already started/);
  const four = createRoom("HARB", "Ada", "host");
  for (let i = 0; i < 3; i++) act(four, "host", { type: "addBot" });
  assert.throws(() => join(four, "Kai", "guest"), /full/);
  act(four, "host", { type: "start" });

  for (let round = 1; round <= ROUNDS; round++) {
    for (let seat = 0; seat < four.players.length; seat++) {
      assert.equal(four.phase, "play");
      assert.equal(four.round, round);
      assert.equal(four.turn, seat);
      const move = botMove(four);
      if (move.type === "pass") assert.equal(hasMove(four, seat), false);
      act(four, waitingOn(four), move);
      assert(four.market.every((shape) => Number.isInteger(shape) && SHAPES[shape]));
    }
  }
  assert.equal(four.phase, "done");
  assert.equal(waitingOn(four), null);
  assert.equal(four.log.length, 4 * ROUNDS);
  assert(view(four, "host").winners.length > 0);
  assert.throws(() => act(four, four.players[1].id, { type: "reset" }), /Only the host/);
  act(four, "host", { type: "reset" });
  assert.equal(four.phase, "lobby");
  assert.equal(four.players.length, 4);
  assert(four.players.every((player) => player.score === 0));
  assert(four.board.every((cell) => cell === -1));
});

test("the public state contains seat status and tied winners but omits credentials and the deck", () => {
  const room = startRoom();
  room.board.fill(0);
  assert.deepEqual(botMove(room), { type: "pass" });
  while (room.phase === "play") act(room, waitingOn(room), { type: "pass" });

  const state = view(room, "friend", ["friend"]);
  assert.equal(state.isHost, false);
  assert.equal(state.you, 1);
  assert.deepEqual(state.winners, [0, 1]);
  assert.deepEqual(state.players, [
    { name: "Ada", bot: false, score: 0, online: false },
    { name: "Lin", bot: false, score: 0, online: true },
  ]);
  assert.equal(Object.hasOwn(state, "host"), false);
  assert.equal(Object.hasOwn(state, "deck"), false);
  assert.notEqual(state.board, room.board);
});
