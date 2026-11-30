import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRoom,
  join,
  act,
  view,
  codes,
  expireTimer,
  expireVotes,
  members,
  giver,
  result,
} from "../src/engine.js";
function setup(n = 4, three = false, laser = false) {
  const s = createRoom("TEST", "P0", "p0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  for (let i = 0; i < n; i++)
    act(s, "p0", { type: "move", id: "p" + i, team: i % 2 });
  act(s, "p0", { type: "settings", capacity: n, three, laser });
  if (three) {
    act(s, "p0", { type: "move", id: "p1", team: 0 });
    act(s, "p0", { type: "move", id: "p2", team: 1 });
  }
  return s;
}
function start(s) {
  for (const p of s.players) act(s, p.id, { type: "ready" });
  act(s, "p0", { type: "start" });
  for (const p of s.players)
    if (!s.wordDone[p.team]) act(s, p.id, { type: "wordVote", word: -1 });
}
function clues(s) {
  for (const r of s.current.filter(Boolean))
    act(s, r.giver, {
      type: "clues",
      clues: ["Clue  One!", "A sentence, precisely.", "Third"],
    });
}
function guessTeam(s, t, kind, value) {
  for (const p of members(s, t).filter(
    (p) => kind !== "own" || p.id !== giver(s, t),
  ))
    act(s, p.id, { type: "guess", kind, code: value });
  act(s, members(s, t).find((p) => kind !== "own" || p.id !== giver(s, t)).id, {
    type: "lock",
    kind,
  });
}
function round(s, { wrongOwn = false, hit = false } = {}) {
  clues(s);
  for (const t of s.three ? [0] : [0, 1]) {
    const c = s.current[t].code;
    guessTeam(s, t, "own", wrongOwn ? [c[1], c[0], c[2]] : c);
  }
  if (s.round > 1)
    for (const t of s.three ? [1] : [0, 1]) {
      const c = s.current[1 - t].code;
      guessTeam(s, t, "intercept", hit ? c : [c[1], c[0], c[2]]);
    }
}
function next(s) {
  for (const p of s.players) act(s, p.id, { type: "continue" });
}
test("24 unique distinct-digit cards", () => {
  assert.equal(codes().length, 24);
  assert.equal(new Set(codes().map(String)).size, 24);
  assert.ok(codes().every((c) => new Set(c).size === 3));
});
test("readiness, team sizes and host authority enforced", () => {
  const s = setup();
  assert.throws(() => act(s, "p0", { type: "start" }), /ready/);
  assert.throws(() => act(s, "p1", { type: "shuffle" }));
  for (const p of s.players) act(s, p.id, { type: "ready" });
  act(s, "p0", { type: "move", id: "p1", team: 0 });
  assert.ok(s.players.every((p) => !p.ready));
  for (const p of s.players) act(s, p.id, { type: "ready" });
  assert.throws(() => act(s, "p0", { type: "start" }), /two players/);
});
test("private words and codes never sent to opponents or guessers", () => {
  const s = setup();
  start(s);
  const v = view(s, "p1");
  assert.equal(v.teams[0].words, undefined);
  assert.equal(v.teams[0].deck, undefined);
  assert.equal(v.wordPool, undefined);
  assert.equal(v.current[0].code, undefined);
  assert.equal(view(s, "p2").current[0].code, undefined);
  assert.equal(view(s, giver(s, 0)).current[0].code.length, 3);
});
test("word voting is one-shot, strict majority, and unique replacement", () => {
  const s = setup(6);
  for (const p of s.players) act(s, p.id, { type: "ready" });
  act(s, "p0", { type: "start" });
  const old = s.teams[0].words[0];
  for (const [i, p] of members(s, 0).entries())
    act(s, p.id, { type: "wordVote", word: i < 2 ? 0 : -1 });
  assert.equal(old, s.teams[0].words[0]);
  for (const p of members(s, 1)) act(s, p.id, { type: "wordVote", word: -1 });
  assert.notEqual(old, s.teams[0].words[0]);
  assert.throws(() => act(s, "p0", { type: "wordVote", word: 1 }));
  assert.equal(new Set(s.teams.flatMap((t) => t.words)).size, 8);
});
test("first round skips interception, exact clue text preserved and giver rotates", () => {
  const s = setup();
  start(s);
  const g = giver(s, 0);
  round(s);
  assert.equal(s.phase, "review");
  assert.equal(s.teams[0].white, 0);
  assert.equal(s.teams[0].history[0].clues[0], "Clue  One!");
  next(s);
  assert.equal(s.round, 2);
  assert.notEqual(giver(s, 0), g);
  assert.equal(s.teams[0].deck.length, 22);
});
test("unanimity includes all guessers and hides private chat from encryptor", () => {
  const s = setup(6);
  start(s);
  clues(s);
  const ps = members(s, 0).filter((p) => p.id !== giver(s, 0));
  act(s, ps[0].id, { type: "guess", kind: "own", code: s.current[0].code });
  assert.throws(() => act(s, ps[0].id, { type: "lock", kind: "own" }), /Every/);
  act(s, ps[0].id, { type: "chat", private: true, text: "secret guess" });
  assert.equal(view(s, giver(s, 0)).privateChat, null);
  assert.equal(view(s, ps[1].id).privateChat[0].text, "secret guess");
  assert.throws(() =>
    act(s, giver(s, 0), { type: "chat", private: true, text: "hint" }),
  );
  assert.deepEqual(view(s, giver(s, 0)).guesses.own, {});
});
test("opponent clues and scoring held until appropriate phases", () => {
  const s = setup();
  start(s);
  round(s);
  next(s);
  clues(s);
  guessTeam(s, 0, "own", s.current[0].code);
  assert.deepEqual(view(s, "p0").current[1].clues, ["", "", ""]);
  assert.equal(view(s, "p0").current[1].code, undefined);
  guessTeam(s, 1, "own", s.current[1].code);
  assert.equal(s.phase, "intercept");
  assert.equal(view(s, "p0").current[1].code, undefined);
  guessTeam(s, 0, "intercept", s.current[1].code);
  assert.equal(s.teams[0].white, 0);
  guessTeam(s, 1, "intercept", s.current[0].code);
  assert.equal(s.phase, "review");
  assert.equal(s.teams[0].white, 1);
});
test("manual timer, grace deadline, and partial drafts", () => {
  const s = setup();
  start(s);
  const a = s.current[0],
    b = s.current[1];
  act(s, a.giver, { type: "clues", clues: ["one", "two", "three"] });
  assert.equal(s.deadline, null);
  assert.throws(() => act(s, b.giver, { type: "timer" }));
  act(s, b.giver, { type: "draft", clues: ["partial", "", ""] });
  act(s, a.giver, { type: "timer" });
  assert.equal(expireTimer(s, s.deadline - 1), false);
  assert.equal(expireTimer(s, s.deadline), true);
  assert.equal(s.phase, "own");
  assert.deepEqual(s.current[1].clues, ["partial", "", ""]);
});
test("three-player round five victory leads to losing interceptor challenge", () => {
  const s = setup(3, true);
  start(s);
  assert.equal(s.teams[1].words.length, 0);
  for (let i = 0; i < 5; i++) {
    round(s);
    next(s);
  }
  assert.equal(s.phase, "final");
  assert.equal(s.final.turn, 1);
  assert.equal(s.provisional, 0);
});
test("three-player wrong communication earns interceptor white tokens", () => {
  const s = setup(3, true);
  start(s);
  round(s, { wrongOwn: true });
  assert.equal(s.teams[1].white, 1);
  assert.equal(s.teams[0].black, 0);
  next(s);
  round(s, { wrongOwn: true });
  next(s);
  assert.equal(s.phase, "ended");
  assert.equal(s.winner, 1);
});
function finalGuess(s, t, w) {
  const p = members(s, t)[0];
  act(s, p.id, { type: "finalDraft", words: w });
  for (const q of members(s, t))
    act(s, q.id, { type: "finalAgree", player: p.id });
}
function judge(s, team, accept) {
  act(s, s.final.verifiers[team], { type: "judge", accept });
}
function finale() {
  const s = setup();
  start(s);
  s.phase = "final";
  s.provisional = 0;
  s.final = {
    stage: "challenger",
    turn: 1,
    guesses: [null, null],
    judgments: [null, null],
    drafts: {},
    accepted: {},
  };
  return s;
}
test("house finale: challenger fails, succeeds, or both succeed", () => {
  for (const [first, second, winner] of [
    [false, false, 0],
    [true, false, 1],
    [true, true, 0],
  ]) {
    const s = finale();
    finalGuess(s, 1, ["a", "b", "c", "d"]);
    finalGuess(s, 0, ["e", "f", "g", "h"]);
    judge(s, 0, [first, true, true, true]);
    if (first) {
      assert.equal(s.final.stage, "counter");

      judge(s, 1, [second, true, true, true]);
    }
    assert.equal(s.phase, "ended");
    assert.equal(s.winner, winner);
  }
});
test("tie-break guesses stay sealed until both teams submit", () => {
  const s = finale();
  s.provisional = "tie";
  s.final.stage = "tie";
  s.final.turn = null;
  finalGuess(s, 0, ["a", "b", "c", "d"]);
  assert.equal(view(s, members(s, 1)[0].id).final.guesses[0], null);
  finalGuess(s, 1, ["e", "f", "g", "h"]);
  assert.deepEqual(view(s, members(s, 1)[0].id).final.guesses[0], [
    "a",
    "b",
    "c",
    "d",
  ]);
});
test("a tied final chance scores only the verified final words", () => {
  for (const [opponent, winner] of [
    [[true, true, false, false], 1],
    [[true, false, false, false], "tie"],
  ]) {
    const s = finale();
    s.provisional = "tie";
    s.laser = true;
    s.teams[0].laser = 3;
    s.teams[0].known = { 2: "earlier", 3: "earlier" };
    finalGuess(s, 0, ["a", "b", "c", "d"]);
    finalGuess(s, 1, ["e", "f", "g", "h"]);
    judge(s, 1, [true, false, false, false]);
    assert.equal(s.phase, "final");
    judge(s, 0, opponent);
    assert.equal(s.phase, "ended");
    assert.equal(s.winner, winner);
  }
});
test("both encryptors can use team chat while intercepting and during final chance", () => {
  const s = setup();
  start(s);
  round(s);
  next(s);
  clues(s);
  const a = giver(s, 0);
  const b = giver(s, 1);
  assert.equal(view(s, a).privateChat, null);
  assert.throws(() => act(s, a, { type: "chat", private: true, text: "own" }), /unavailable/);
  guessTeam(s, 0, "own", s.current[0].code);
  guessTeam(s, 1, "own", s.current[1].code);
  assert.equal(s.phase, "intercept");
  act(s, a, { type: "chat", private: true, text: "Intercept plan" });
  assert.equal(view(s, a).privateChat.at(-1).text, "Intercept plan");
  assert.deepEqual(view(s, b).privateChat, []);
  const final = finale();
  const white = giver(final, 0);
  const black = giver(final, 1);
  act(final, black, { type: "chat", private: true, text: "Final guesses" });
  assert.equal(view(final, black).privateChat.at(-1).text, "Final guesses");
  assert.deepEqual(view(final, white).privateChat, []);
});
test("Laser contest requires a second person and strict majority", () => {
  const s = setup(4, false, true);
  start(s);
  round(s);
  assert.equal(s.phase, "category");
  for (const t of [0, 1])
    for (let i = 0; i < 3; i++)
      act(s, giver(s, t), { type: "claim", team: t, index: i, valid: true });
  act(s, "p0", { type: "contest", team: 1, index: 0 });
  assert.throws(() => act(s, "p0", { type: "second", contest: 0 }));
  act(s, "p2", { type: "second", contest: 0 });
  act(s, "p0", { type: "vote", contest: 0, valid: false });
  act(s, "p1", { type: "vote", contest: 0, valid: false });
  assert.equal(s.contests[0].resolved, false);
  act(s, "p2", { type: "vote", contest: 0, valid: false });
  assert.equal(s.categoryClaims[1][0], false);
  assert.throws(() =>
    act(s, giver(s, 1), { type: "claim", team: 1, index: 0, valid: true }),
  );
  for (const p of s.players) act(s, p.id, { type: "categoryReady" });
  assert.equal(s.teams[0].laser, 1);
  assert.equal(s.teams[1].laser, 0);
  assert.equal(s.phase, "disc");
});
test("shared notes isolated by team and editable by teammates", () => {
  const s = setup();
  start(s);
  const key = "sheet-0-1-0";
  act(s, "p0", { type: "note", key, text: "private" });
  assert.equal(view(s, "p1").notes[key], undefined);
  act(s, "p2", { type: "note", key, text: "private" });
  assert.equal(view(s, "p0").notes[key][0].contributors.length, 1);
  act(s, "p2", { type: "note", key, text: "changed" });
  act(s, "p2", { type: "note", key, text: "changed again" });
  const [note, extra] = view(s, "p0").notes[key];
  assert.equal(note.text, "changed again");
  assert.equal(extra, undefined);
  assert.deepEqual(note.contributors.map((p) => p.by), ["p0", "p2"]);
  act(s, "p2", { type: "note", key, text: "" });
  assert.equal(s.notes[0][key].length, 0);
});

test("legacy comments keep their text and authors in a single shared comment", () => {
  const s = setup();
  const key = "sheet-0-1-0";
  s.notes[0][key] = [
    { id: "first", by: "p0", color: "#111111", text: "First" },
    { id: "second", by: "p2", color: "#222222", text: "Second" },
  ];
  assert.deepEqual(view(s, "p0").notes[key], [{
    id: "first",
    text: "First\n\nSecond",
    contributors: [{ by: "p0", color: "#111111" }, { by: "p2", color: "#222222" }],
  }]);
});

test("only a lone guesser can submit a valid code directly", () => {
  const solo = setup();
  start(solo);
  clues(solo);
  const { giver: encryptor, code: answer } = solo.current[0];
  const guesser = members(solo, 0).find((p) => p.id !== encryptor);
  assert.throws(() => act(solo, encryptor, { type: "lock", kind: "own", code: answer }));
  assert.throws(() => act(solo, guesser.id, { type: "lock", kind: "own", code: [1, 1, 2] }), /different/);
  act(solo, guesser.id, { type: "lock", kind: "own", code: answer });
  assert.deepEqual(solo.current[0].own, answer);
  assert.equal(solo.locked.own[0], true);

  const group = setup(6);
  start(group);
  clues(group);
  const teammate = members(group, 0).find((p) => p.id !== group.current[0].giver);
  assert.throws(() => act(group, teammate.id, { type: "lock", kind: "own", code: answer }), /teammates/);
  assert.equal(group.locked.own[0], false);
});

test("rematch clears prior roles, private chats, and finale state", () => {
  const s = finale();
  s.privateChat = [[{ text: "old secret" }], []];
  s.phase = "ended";
  s.winner = 0;
  act(s, "p0", { type: "rematch" });
  assert.equal(s.phase, "lobby");
  assert.equal(s.current, undefined);
  assert.equal(s.final, undefined);
  assert.equal(s.privateChat, undefined);
  assert.equal(s.players.length, 4);
  assert.ok(s.players.every((p) => !p.ready));
});

function kick(s, target, proposer = s.players.find((p) => p.id !== target).id) {
  act(s, proposer, { type: "proposeVote", kind: "kick", target });
  const vote = s.tableVote.id;
  for (const p of [...s.players])
    if (p.id !== target && p.id !== proposer && !s.tableVote.resolved)
      act(s, p.id, { type: "tableBallot", vote, yes: true });
}
test("three-player option needs exactly three actual players, cap stays twelve", () => {
  const s = setup();
  assert.throws(
    () => act(s, "p0", { type: "settings", three: true, laser: false }),
    /exactly three/,
  );
  const three = setup(3, true);
  join(three, "Fourth", "new");
  assert.equal(three.three, false);
  assert.equal(three.capacity, 12);
  const full = setup(12);
  assert.throws(() => join(full, "13th", "new"), /12-player/);
});
test("team names can be changed by teammates or host and are locked during play", () => {
  const s = setup();
  act(s, "p2", { type: "teamName", team: 0, name: "Radio Owls" });
  assert.equal(view(s, "p1").teamNames[0], "Radio Owls");
  assert.throws(() => act(s, "p1", { type: "teamName", team: 0, name: "No" }));
  start(s);
  assert.throws(() => act(s, "p0", { type: "teamName", team: 0, name: "No" }));
});
test("pregame votes remain editable until both teams have finished", () => {
  const s = setup();
  for (const p of s.players) act(s, p.id, { type: "ready" });
  act(s, "p0", { type: "start" });
  const before = [...s.teams[0].words];
  act(s, "p0", { type: "wordVote", word: 0 });
  act(s, "p2", { type: "wordVote", word: 0 });
  assert.equal(s.phase, "words");
  assert.deepEqual(s.teams[0].words, before);
  act(s, "p0", { type: "wordVote", word: 1 });
  act(s, "p1", { type: "wordVote", word: -1 });
  act(s, "p3", { type: "wordVote", word: -1 });
  assert.equal(s.phase, "clues");
  assert.deepEqual(s.teams[0].words, before);
});
test("late arrival balances teams and does not change current giver or skip turn queue", () => {
  const s = setup();
  start(s);
  const original = s.current.map((r) => r.giver);
  join(s, "Late", "late");
  const t = s.players.find((p) => p.id === "late").team;
  assert.deepEqual(
    s.current.map((r) => r.giver),
    original,
  );
  assert.ok(
    s.turnQueues[t].indexOf("late") < s.turnQueues[t].indexOf(original[t]),
  );
  join(s, "Later", "later");
  assert.equal(members(s, 0).length, 3);
  assert.equal(members(s, 1).length, 3);
  assert.equal(view(s, "late").teams[1 - t].words, undefined);
});
test("late join preserves already locked ballots but joins remaining consensus", () => {
  const s = setup();
  start(s);
  clues(s);
  guessTeam(s, 0, "own", s.current[0].code);
  join(s, "New", "new");
  assert.equal(s.locked.own[0], true);
  if (s.players.find((p) => p.id === "new").team === 1) {
    act(s, "p3", { type: "guess", kind: "own", code: s.current[1].code });
    assert.throws(() => act(s, "p3", { type: "lock", kind: "own" }), /Every/);
  }
});
test("35-second deadline has no grace extension and does not expire early", () => {
  const s = setup();
  start(s);
  act(s, giver(s, 0), { type: "clues", clues: ["a", "b", "c"] });
  const before = Date.now();
  act(s, giver(s, 0), { type: "timer" });
  assert.ok(s.deadline >= before + 35000 && s.deadline <= Date.now() + 35000);
  assert.equal(expireTimer(s, s.deadline - 1), false);
  assert.equal(expireTimer(s, s.deadline), true);
});
test("all three wrong positions award exactly one black token, with a notice", () => {
  const s = setup();
  start(s);
  clues(s);
  for (const t of [0, 1]) {
    const [a, b, c] = s.current[t].code;
    guessTeam(s, t, "own", [b, c, a]);
  }
  assert.deepEqual(
    s.teams.map((t) => t.black),
    [1, 1],
  );
  assert.equal(s.notices.filter((n) => n.token === "black").length, 2);
  assert.equal(new Set(s.notices.map((n) => n.id)).size, s.notices.length);
});
test("Laser category failure plus failed communication still cap at one black per round", () => {
  const s = setup(4, false, true);
  start(s);
  round(s, { wrongOwn: true });
  for (const t of [0, 1])
    act(s, giver(s, t), { type: "claim", team: t, index: 0, valid: false });
  for (const p of s.players) act(s, p.id, { type: "categoryReady" });
  assert.deepEqual(
    s.teams.map((t) => t.black),
    [1, 1],
  );
  assert.equal(s.notices.filter((n) => n.token === "black").length, 2);
});
test("draw vote requires strict majority; unanswered votes become no after 30s", () => {
  const s = setup();
  start(s);
  act(s, "p0", { type: "proposeVote", kind: "draw" });
  const v = s.tableVote;
  act(s, "p1", { type: "tableBallot", vote: v.id, yes: true });
  assert.notEqual(s.phase, "ended");
  expireVotes(s, v.deadline);
  assert.equal(v.passed, false);
  assert.equal(v.votes.p2, false);
  assert.equal(v.votes.p3, false);
  act(s, "p0", { type: "proposeVote", kind: "draw" });
  for (const id of ["p1", "p2"])
    act(s, id, { type: "tableBallot", vote: s.tableVote.id, yes: true });
  assert.equal(s.phase, "ended");
  assert.equal(s.winner, "tie");
  act(s, "p2", { type: "rematch" });
  assert.equal(s.phase, "lobby");
});
test("only connected seats count in a running table vote", () => {
  const s = setup();
  start(s);
  act(s, "p0", { type: "proposeVote", kind: "draw" }, ["p0", "p1", "p2"]);
  join(s, "New", "new");
  assert.deepEqual(s.tableVote.electorate, ["p0", "p1", "p2"]);
  assert.throws(() =>
    act(s, "new", { type: "tableBallot", vote: s.tableVote.id, yes: true }, ["p0", "p1", "p2"]),
  );
  expireVotes(s, Date.now(), ["p0", "p1", "p2", "new"]);
  act(s, "new", { type: "tableBallot", vote: s.tableVote.id, yes: true }, s.tableVote.electorate);
  assert.equal(s.tableVote.resolved, false);
  expireVotes(s, Date.now(), ["p0", "p1", "new"]);
  assert.equal(s.winner, "tie");
});
test("kicking a player removes seat, ballots, turn order, and retires the old seat id", () => {
  const s = setup(6);
  start(s);
  clues(s);
  act(s, "p2", { type: "guess", kind: "own", code: s.current[0].code });
  kick(s, "p4");
  assert.ok(!s.players.some((p) => p.id === "p4"));
  assert.ok(s.banned.includes("p4"));
  assert.ok(!s.turnQueues[0].includes("p4"));
  assert.throws(() => join(s, "Again", "p4"), /removed/);
  assert.throws(() => act(s, "p4", { type: "chat", text: "no" }), /Seat/);
  act(s, "p2", { type: "lock", kind: "own" });
  assert.equal(s.locked.own[0], true);
});
test("kicked encryptor is replaced with blank clues and the same deadline", () => {
  const s = setup(6);
  start(s);
  const old = giver(s, 0);
  act(s, old, { type: "draft", clues: ["secret", "", ""] });
  act(s, giver(s, 1), { type: "clues", clues: ["a", "b", "c"] });
  act(s, giver(s, 1), { type: "timer" });
  const deadline = s.deadline;
  kick(s, old);
  assert.notEqual(giver(s, 0), old);
  assert.equal(s.deadline, deadline);
  act(s, giver(s, 1), { type: "timer" });
  assert.equal(s.deadline, deadline);
  assert.deepEqual(s.current[0].clues, ["", "", ""]);
  assert.equal(view(s, giver(s, 0)).privateChat, null);
});
test("kick during review clears removed readiness requirement", () => {
  const s = setup(6);
  start(s);
  round(s);
  for (const id of ["p0", "p1", "p2", "p4", "p5"])
    act(s, id, { type: "continue" });
  kick(s, "p3");
  assert.equal(s.round, 2);
});
test("short-handed team pauses without a penalty and a fresh join restores play", () => {
  const s = setup();
  start(s);
  clues(s);
  kick(s, "p2");
  assert.equal(s.rosterPause, true);
  assert.equal(s.teams[0].black, 0);
  assert.throws(() => guessTeam(s, 1, "own", s.current[1].code), /paused/);
  act(s, "p0", { type: "chat", text: "Please rejoin" });
  join(s, "P2 again", "new-seat");
  assert.equal(s.rosterPause, false);
  assert.equal(members(s, 0).length, 2);
  guessTeam(s, 0, "own", s.current[0].code);
  guessTeam(s, 1, "own", s.current[1].code);
  assert.equal(s.phase, "review");
  assert.equal(s.teams[0].black, 0);
});
test("short-handed pause freezes the running clue timer", () => {
  const s = setup();
  start(s);
  act(s, giver(s, 0), { type: "clues", clues: ["a", "b", "c"] });
  act(s, giver(s, 0), { type: "timer" });
  kick(s, "p2");
  assert.equal(s.deadline, null);
  assert.ok(s.pausedTimerMs > 0 && s.pausedTimerMs <= 35000);
  expireTimer(s, Date.now() + 90000);
  assert.equal(s.phase, "clues");
  const remaining = s.pausedTimerMs;
  join(s, "Replacement", "replacement");
  assert.equal(s.rosterPause, false);
  assert.ok(Math.abs(s.deadline - Date.now() - remaining) < 100);
});
test("three-player mode keeps its 2 versus 1 minimum and resumes after replacement", () => {
  const s = setup(3, true);
  start(s);
  assert.equal(s.rosterPause, false);
  kick(s, "p2");
  assert.equal(s.rosterPause, true);
  join(s, "New interceptor", "new-interceptor");
  assert.equal(s.rosterPause, false);
});
test("draw remains available while paused and clears the pause", () => {
  const s = setup();
  start(s);
  kick(s, "p2");
  act(s, "p0", { type: "proposeVote", kind: "draw" });
  act(s, "p1", { type: "tableBallot", vote: s.tableVote.id, yes: true });
  assert.equal(s.phase, "ended");
  assert.equal(s.rosterPause, false);
});
test("simultaneous finale stays sealed and only next encryptor may judge challenger first", () => {
  const s = finale();
  finalGuess(s, 0, ["a", "b", "c", "d"]);
  assert.equal(view(s, "p1").final.guesses[0], null);
  finalGuess(s, 1, ["e", "f", "g", "h"]);
  assert.equal(s.final.revealed, true);
  assert.equal(s.final.turn, 1);
  const judgeId = s.final.verifiers[0],
    notJudge = members(s, 0).find((p) => p.id !== judgeId).id;
  assert.throws(
    () => act(s, notJudge, { type: "judge", accept: [true, true, true, true] }),
    /next encryptor/,
  );
  assert.throws(
    () =>
      act(s, s.final.verifiers[1], {
        type: "judge",
        accept: [true, true, true, true],
      }),
    /next encryptor/,
  );
  judge(s, 0, [true, true, true, true]);
  assert.equal(s.final.turn, 0);
  judge(s, 1, [false, true, true, true]);
  assert.equal(s.winner, 1);
});
test("kicking final verifier selects another without requiring removed player", () => {
  const s = finale();
  finalGuess(s, 0, ["a", "b", "c", "d"]);
  finalGuess(s, 1, ["e", "f", "g", "h"]);
  const old = s.final.verifiers[0];
  kick(s, old);
  assert.notEqual(s.final.verifiers[0], old);
  assert.equal(s.rosterPause, true);
  join(s, "Replacement", "replacement");
  judge(s, 0, [false, true, true, true]);
  assert.equal(s.phase, "ended");
  assert.equal(s.winner, 0);
});
test("fourth player in three-player game transitions to standard at next round", () => {
  const s = setup(3, true);
  start(s);
  join(s, "Fourth", "fourth");
  assert.equal(s.three, true);
  assert.equal(s.pendingStandard, true);
  round(s);
  next(s);
  assert.equal(s.three, false);
  assert.equal(s.teams[1].words.length, 4);
  assert.ok(s.current[1]);
});
test("public activity records the actor but never private guesses or drafts", () => {
  const s = setup();
  start(s);
  const actor = giver(s, 0),
    before = s.activity.length;
  act(s, actor, { type: "draft", clues: ["private clue", "", ""] });
  assert.equal(s.activity.length, before);
  act(s, actor, { type: "clues", clues: ["private clue", "two", "three"] });
  const entry = s.activity.at(-1);
  assert.equal(entry.player, actor);
  assert.equal(entry.color, s.players.find((p) => p.id === actor).color);
  assert.equal(entry.text, "submitted their clues");
  assert.ok(
    !JSON.stringify(view(s, members(s, 1)[0].id).activity).includes(
      "private clue",
    ),
  );
});
const sides = (r) =>
  r.sides.map((x) => ({ players: [...x.players].sort(), place: x.place }));
test("party result: null until the game ends, then one side per team", () => {
  const s = setup(3, true);
  assert.equal(result(s), null);
  start(s);
  round(s, { wrongOwn: true });
  next(s);
  assert.equal(result(s), null);
  round(s, { wrongOwn: true });
  next(s);
  assert.equal(s.winner, 1);
  assert.equal(result(s).mode, "three");
  assert.deepEqual(sides(result(s)), [
    { players: ["p0", "p1"], place: 2 },
    { players: ["p2"], place: 1 },
  ]);
  act(s, "p0", { type: "rematch" });
  assert.equal(result(s), null);

  const f = finale();
  assert.equal(result(f), null);
  finalGuess(f, 1, ["a", "b", "c", "d"]);
  finalGuess(f, 0, ["e", "f", "g", "h"]);
  judge(f, 0, [false, true, true, true]);
  assert.equal(f.winner, 0);
  assert.deepEqual(sides(result(f)), [
    { players: ["p0", "p2"], place: 1 },
    { players: ["p1", "p3"], place: 2 },
  ]);
  assert.equal(result(f).mode, null);
});
test("party result: a shared victory puts both teams first", () => {
  const s = finale();
  s.provisional = "tie";
  s.laser = true;
  finalGuess(s, 0, ["a", "b", "c", "d"]);
  finalGuess(s, 1, ["e", "f", "g", "h"]);
  judge(s, 1, [true, false, false, false]);
  judge(s, 0, [true, false, false, false]);
  assert.equal(s.winner, "tie");
  assert.deepEqual(result(s).sides.map((x) => x.place), [1, 1]);
  assert.equal(result(s).mode, "laser");
});
