import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, norm, waitingOn, per } from "../src/engine.js";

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

const play = (s, g, n = 1) => {
  act(s, id(s, g), { type: 'pick', n });
  s.players.forEach((p, i) => { if (i !== g && !p.late) act(s, id(s, i), { type: 'clue', text: 'clue' + i }); });
};

test('there is no seat limit: forty players play a whole card', () => {
  const s = table(40), g = s.guesser;
  assert.equal(s.players.length, 40);
  assert.equal(per(s), 1);
  assert.equal(new Set(s.players.map((p) => p.color)).size, 40, 'every seat has its own colour');
  play(s, g);
  assert.equal(s.phase, 'verify');
  assert.equal(Object.keys(s.clues).length, 39);
  act(s, id(s, s.verifier), { type: 'verified' });
  act(s, id(s, g), { type: 'guess', text: s.card[0] });
  assert.equal(s.score, 1);
});

test('joining in the lobby or after the game is a normal seat', () => {
  const s = createRoom('ABCD', 'P0', 'id0');
  join(s, 'P1', 'id1');
  assert.ok(s.players.every((p) => !p.late));
  join(s, 'P2', 'id2'); act(s, 'id0', { type: 'start' });
  s.phase = 'over'; join(s, 'P3', 'id3');
  assert.ok(!s.players[3].late, 'a table between games seats newcomers straight away');
  assert.throws(() => join(s, 'p3', 'idx'), /name is taken/);
});

test('someone who joins mid-card sits out the card and is dealt in on the next', () => {
  const s = table(3), g = s.guesser, others = [0, 1, 2].filter((i) => i !== g);
  act(s, id(s, g), { type: 'pick', n: 2 });
  act(s, id(s, others[0]), { type: 'clue', text: 'alpha' }); act(s, id(s, others[0]), { type: 'clue', text: 'beta' });
  join(s, 'Late', 'id3');
  assert.ok(s.players[3].late);
  assert.equal(per(s), 2, 'a three-player card keeps its two clues each');
  assert.equal(waitingOn(s), id(s, others[1]), 'nobody waits on the newcomer');
  assert.throws(() => act(s, 'id3', { type: 'clue', text: 'nope' }), /next one/);
  act(s, id(s, others[1]), { type: 'clue', text: 'gamma' }); act(s, id(s, others[1]), { type: 'clue', text: 'delta', slot: 1 });
  assert.equal(s.phase, 'verify');
  assert.equal(Object.keys(s.clues).length, 4);
  assert.equal(view(s, 'id3').players[3].late, true);
  act(s, id(s, s.verifier), { type: 'verified' });
  assert.throws(() => act(s, 'id3', { type: 'hurry' }), /clue givers/);
  act(s, id(s, g), { type: 'guess', text: s.card[1] });
  assert.equal(s.phase, 'result');
  act(s, 'id3', { type: 'next' });
  assert.ok(!s.players[3].late);
  assert.equal(s.guesser, (g + 1) % 4, 'the newcomer is in the rotation');
  assert.equal(per(s), 1, 'four players write one clue each');
  assert.equal(s.verifier, (s.guesser + 1) % 4);
});

test('a late joiner does not change how many hurry votes are needed', () => {
  const s = table(4), g = s.guesser;
  play(s, g); act(s, id(s, s.verifier), { type: 'verified' });
  join(s, 'Late', 'id4');
  assert.equal(view(s, id(s, g)).hurry.need, 2, 'three clue givers need two votes');
});

test('joining at the pick step does not stall the card', () => {
  const s = table(5), g = s.guesser;
  join(s, 'Late', 'id5');
  act(s, id(s, g), { type: 'pick', n: 1 });
  for (let i = 0; i < 5; i++) if (i !== g) act(s, id(s, i), { type: 'clue', text: 'clue' + i });
  assert.equal(s.phase, 'verify', 'the five seated players are enough');
  assert.equal(waitingOn(s), id(s, s.verifier));
});
