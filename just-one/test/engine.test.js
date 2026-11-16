import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, norm, waitingOn } from "../src/engine.js";

function table(n) { const s = createRoom("ABCD", "P0", "id0"); for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i); act(s, "id0", { type: "start" }); return s; }
const id = (s, i) => s.players[i].id;

test("normalising ignores case, accents, punctuation and plurals", () => {
  assert.equal(norm("Pirates!"), norm("pirate")); assert.equal(norm("Café"), norm("cafe")); assert.notEqual(norm("cat"), norm("car"));
});

test("a full round: pick, clues hidden from guesser, duplicates cancelled, verify, guess", () => {
  const s = table(4), g = s.guesser, others = [0, 1, 2, 3].filter((i) => i !== g);
  act(s, id(s, g), { type: "pick", n: 2 });
  assert.equal(view(s, id(s, g)).word, null, "guesser cannot see the word");
  const word = s.card[1];
  assert.equal(s.verifier, (g + 1) % 4, "the verifier sits after the guesser");
  act(s, id(s, others[0]), { type: "clue", text: "Parrot" });
  assert.ok(view(s, id(s, others[1])).clues[`${others[0]}:0`].hidden, "other givers cannot see clues yet");
  act(s, id(s, others[1]), { type: "clue", text: "parrots" });
  act(s, id(s, others[2]), { type: "clue", text: "Ship" });
  assert.equal(s.phase, "verify");
  assert.equal(waitingOn(s), id(s, s.verifier));
  assert.ok(s.clues[`${others[0]}:0`].invalid && s.clues[`${others[1]}:0`].invalid, "duplicates are cancelled");
  assert.ok(view(s, id(s, g)).clues[`${others[2]}:0`].hidden, "guesser does not see clues during verification");
  act(s, id(s, s.verifier), { type: "verified" });
  const gv = view(s, id(s, g));
  assert.ok(gv.clues[`${others[0]}:0`].removed && !gv.clues[`${others[2]}:0`].hidden, "only valid clues reach the guesser");
  assert.throws(() => act(s, id(s, g), { type: "guess", text: "two words" }), /single word/);
  act(s, id(s, g), { type: "guess", text: word.toUpperCase() });
  assert.equal(s.score, 1); assert.equal(s.phase, "result");
});

test("three players: each clue giver writes two clues", () => {
  const s = table(3), g = s.guesser, others = [0, 1, 2].filter((i) => i !== g);
  act(s, id(s, g), { type: "pick", n: 3 });
  act(s, id(s, others[0]), { type: "clue", text: "alpha" }); act(s, id(s, others[0]), { type: "clue", text: "beta" });
  act(s, id(s, others[1]), { type: "clue", text: "gamma" });
  assert.equal(s.phase, "clues");
  act(s, id(s, others[1]), { type: "clue", text: "delta", slot: 1 });
  assert.equal(s.phase, "verify"); assert.equal(Object.keys(s.clues).length, 4);
});

test("hurry timer needs a majority of clue givers; wrong guess loses two cards", () => {
  const s = table(5), g = s.guesser, others = [0, 1, 2, 3, 4].filter((i) => i !== g);
  act(s, id(s, g), { type: "pick", n: 1 });
  others.forEach((i, k) => act(s, id(s, i), { type: "clue", text: "clue" + k }));
  act(s, id(s, s.verifier), { type: "verified" });
  act(s, id(s, others[0]), { type: "hurry" }); act(s, id(s, others[1]), { type: "hurry" });
  assert.equal(s.hurry.until, null, "2 of 4 is not a majority");
  act(s, id(s, others[2]), { type: "hurry" });
  assert.ok(s.hurry.until > Date.now());
  act(s, id(s, g), { type: "guess", text: "zzzz" });
  assert.equal(s.phase, "judge");
  const before = s.deck.length;
  act(s, id(s, s.verifier), { type: "rule", ok: false });
  assert.equal(s.deck.length, before - 1); assert.equal(s.lost, 2);
});
