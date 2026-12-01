import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, settle, view, waitingOn, normalise, sameTitle, result, PALETTE, MAX_PLAYERS } from "../src/engine.js";

const LINE = [100, 100, 200, 150, 300, 120];
// rng that returns the given values in order, then 0.
const seq = (...v) => () => (v.length ? v.shift() : 0);
// A table of n players p0..p(n-1). start picks QM index qmAt/n, choose picks fake index fakeAt among the artists.
function table(n = 5, { qm = 0, fake = 0, first, word = "Giraffe", category = "Animals" } = {}) {
  const s = createRoom("ABCD", "P0", "p0", seq(0.5));
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "p0", { type: "start" }, { rng: seq(qm / n) });
  if (word) act(s, s.round.qm, { type: "choose", category, word, first }, { rng: seq(fake / (n - 1)) });
  return s;
}
const drawAll = (s, away) => { while (s.round.stage === "draw") act(s, s.round.order[s.round.turn], { type: "draw", pts: LINE }, { away }); };
const voteAll = (s, target, away = new Set()) => { for (const id of s.round.dealt) if (!away.has(id)) act(s, id, { type: "vote", target: id === target ? s.round.dealt.find((x) => x !== id) : target }, { away }); };
const scores = (s) => Object.fromEntries(s.players.map((p) => [p.id, p.score]));

test("colours are ten distinct palette entries, shuffled per room", () => {
  const s = createRoom("ABCD", "P0", "p0");
  for (let i = 1; i < MAX_PLAYERS; i++) join(s, "P" + i, "p" + i);
  assert.equal(new Set(s.players.map((p) => p.color)).size, 10);
  assert.throws(() => join(s, "Late", "p10"), /full/);
  const orders = new Set(Array.from({ length: 20 }, () => createRoom("X", "a", "a").palette.join()));
  assert.ok(orders.size > 1, "palette order varies between rooms");
  assert.equal(PALETTE.length, 10);
});

test("a removed player's colour is reused by the next to join", () => {
  const s = createRoom("ABCD", "P0", "p0");
  for (let i = 1; i < 5; i++) join(s, "P" + i, "p" + i);
  const freed = s.players[2].color;
  act(s, "p0", { type: "kick", id: "p2" });
  join(s, "New", "p9");
  assert.equal(s.players.at(-1).color, freed);
});

test("the game needs five players and only the host starts it", () => {
  const s = createRoom("ABCD", "P0", "p0");
  for (let i = 1; i < 4; i++) join(s, "P" + i, "p" + i);
  assert.throws(() => act(s, "p0", { type: "start" }), /at least 5/);
  join(s, "P4", "p4");
  assert.throws(() => act(s, "p1", { type: "start" }), /host/);
  act(s, "p0", { type: "start" }, { rng: seq(0) });
  assert.equal(s.phase, "play");
  assert.equal(s.round.stage, "choose");
});

test("turn order runs clockwise from the artist the QM picks, two laps", () => {
  const s = table(6, { qm: 2, first: "p5" });
  assert.equal(s.round.qm, "p2");
  assert.deepEqual(s.round.dealt, ["p3", "p4", "p5", "p0", "p1"]);
  assert.deepEqual(s.round.order, ["p5", "p0", "p1", "p3", "p4", "p5", "p0", "p1", "p3", "p4"]);
  assert.throws(() => act(s, "p0", { type: "draw", pts: LINE }), /not your turn/);
  drawAll(s);
  assert.equal(s.round.lines.length, 10);
  assert.equal(s.round.stage, "vote");
});

test("without a pick the artist left of the QM draws first", () => {
  const s = table(5, { qm: 4 });
  assert.equal(s.round.order[0], "p0");
});

test("the QM cannot draw, and a stroke must be a real line", () => {
  const s = table(5);
  assert.ok(!s.round.order.includes("p0"));
  const who = s.round.order[0];
  assert.throws(() => act(s, who, { type: "draw", pts: [5, 5] }), /one line/);
  assert.throws(() => act(s, who, { type: "draw", pts: [5, 5, 6, 6] }), /too short/);
  assert.throws(() => act(s, who, { type: "draw", pts: [0, 0, "x", 4] }), /not valid/);
  act(s, who, { type: "draw", pts: [-50, 20, 2000, 900] });
  assert.deepEqual(s.round.lines[0], { by: who, pts: [0, 20, 1000, 750] }, "points are clamped to the canvas");
});

test("an away artist's drawing turn is skipped, and they draw again once back", () => {
  const s = table(5);
  const [a, b] = s.round.order;
  settle(s, new Set([a]));
  assert.equal(s.round.order[s.round.turn], b);
  assert.deepEqual(s.round.skipped, [a]);
  act(s, b, { type: "draw", pts: LINE });
  drawAll(s);
  assert.equal(s.round.lines.filter((l) => l.by === a).length, 1, "their second-lap turn still comes");
});

test("an away QM hands the choice to the next seat", () => {
  const s = table(5, { word: null });
  assert.equal(s.round.qm, "p0");
  settle(s, new Set(["p0"]));
  assert.equal(s.round.qm, "p1");
  assert.equal(s.round.n, 1);
  assert.ok(s.round.dealt.includes("p0"), "the old QM becomes an artist");
});

test("the fake is chosen among artists, never the QM, and does not see the word", () => {
  const s = table(5, { fake: 2 });
  assert.equal(s.round.fake, s.round.dealt[2]);
  const fake = view(s, s.round.fake), artist = view(s, s.round.dealt[0]), qm = view(s, "p0");
  assert.equal(fake.round.word, null);
  assert.equal(fake.round.youAreFake, true);
  assert.equal(fake.round.category, "Animals");
  assert.equal(artist.round.word, "Giraffe");
  assert.equal(artist.round.fake, null);
  assert.equal(qm.round.fake, s.round.fake, "the QM knows who holds the X");
});

test("fake escapes on a wrong accusation: fake and QM score 2", () => {
  const s = table(5, { fake: 0 });
  const fake = s.round.fake, other = s.round.dealt.find((id) => id !== fake);
  drawAll(s); voteAll(s, other);
  assert.equal(s.round.stage, "done");
  assert.equal(s.round.outcome, "wrong");
  assert.deepEqual(scores(s), { p0: 2, [fake]: 2, p2: 0, p3: 0, p4: 0, [other]: 0 });
});

test("a tie for most votes lets the fake escape", () => {
  const s = table(5, { fake: 0 });
  const [d1, d2, d3, d4] = s.round.dealt;
  drawAll(s);
  act(s, d1, { type: "vote", target: d2 });
  act(s, d2, { type: "vote", target: d1 });
  act(s, d3, { type: "vote", target: d1 });
  act(s, d4, { type: "vote", target: d2 });
  assert.equal(s.round.outcome, "tie");
  assert.deepEqual(s.round.tied.sort(), [d1, d2].sort());
  assert.equal(scores(s)[d1], 2);
  assert.equal(scores(s).p0, 2);
});

test("votes stay secret and changeable until the last artist votes", () => {
  const s = table(5, { fake: 0 });
  const [d1, d2, d3] = s.round.dealt;
  drawAll(s);
  act(s, d2, { type: "vote", target: d3 });
  act(s, d2, { type: "vote", target: d1 });
  assert.equal(view(s, d3).round.votes, null);
  assert.deepEqual(view(s, d3).round.voted, [d2]);
  assert.throws(() => act(s, "p0", { type: "vote", target: d1 }), /artists/);
  assert.throws(() => act(s, d1, { type: "vote", target: d1 }), /other artists/);
  assert.equal(s.round.votes[d2], d1);
});

test("caught fake who names the title wins the round", () => {
  const s = table(5, { fake: 1, word: "Giraffe" });
  const fake = s.round.fake;
  drawAll(s); voteAll(s, fake);
  assert.equal(s.round.stage, "guess");
  assert.equal(view(s, s.round.dealt[0]).round.fake, fake, "the caught fake is revealed");
  assert.throws(() => act(s, "p0", { type: "guess", guess: "x" }), /Fake Artist/);
  act(s, fake, { type: "guess", guess: "  the GIRAFFES " });
  assert.equal(s.round.outcome, "guessed");
  assert.equal(scores(s)[fake], 2);
  assert.equal(scores(s).p0, 2);
});

test("a near guess goes to the QM: accepted scores the fake, rejected scores every artist", () => {
  for (const ok of [true, false]) {
    const s = table(5, { fake: 1 });
    const fake = s.round.fake;
    drawAll(s); voteAll(s, fake);
    act(s, fake, { type: "guess", guess: "Giraf" });
    assert.equal(s.round.stage, "judge");
    assert.throws(() => act(s, fake, { type: "judge", ok: true }), /Question Master/);
    act(s, "p0", { type: "judge", ok });
    const want = ok ? { p0: 2, [fake]: 2 } : Object.fromEntries(s.round.dealt.filter((id) => id !== fake).map((id) => [id, 1]));
    for (const p of s.players) assert.equal(p.score, want[p.id] ?? 0, `${p.id} with ok=${ok}`);
  }
});

test("away players are skipped for votes, the guess and the judging", () => {
  const s = table(5, { fake: 1 });
  const fake = s.round.fake, idle = s.round.dealt.find((id) => id !== fake);
  drawAll(s);
  const away = new Set([idle]);
  voteAll(s, fake, away);
  assert.equal(s.round.stage, "guess", "the vote closed without the away artist");
  settle(s, new Set([fake]));
  assert.equal(s.round.stage, "done");
  assert.equal(s.round.winner, "artists");
  assert.equal(scores(s)[idle], 1, "an away artist who was dealt in still scores");

  const t = table(5, { fake: 1 });
  drawAll(t); voteAll(t, t.round.fake);
  act(t, t.round.fake, { type: "guess", guess: "zebra" });
  settle(t, new Set(["p0"]));
  assert.equal(t.round.winner, "artists");
});

test("waitingOn names the QM, the drawer, unvoted artists, then the fake", () => {
  const s = table(5, { word: null });
  assert.deepEqual(waitingOn(s), ["p0"]);
  act(s, "p0", { type: "choose", category: "Birds", word: "Owl" }, { rng: seq(0) });
  assert.deepEqual(waitingOn(s), [s.round.order[0]]);
  drawAll(s);
  assert.equal(waitingOn(s).length, 4);
  assert.deepEqual(waitingOn(s, new Set([s.round.dealt[0]])).length, 3);
});

test("the QM must pick a listed category and type a title", () => {
  const s = table(5, { word: null });
  assert.throws(() => act(s, "p0", { type: "choose", category: "Spaceships", word: "x" }), /category/);
  assert.throws(() => act(s, "p0", { type: "choose", category: "Birds", word: "   " }), /title/);
  assert.throws(() => act(s, "p1", { type: "choose", category: "Birds", word: "Owl" }), /Question Master/);
});

test("the QM rotates left each round, skipping anyone away", () => {
  const s = table(5, { qm: 1, fake: 0 });
  drawAll(s); voteAll(s, s.round.dealt.find((id) => id !== s.round.fake));
  act(s, "p3", { type: "next", n: 1 });
  assert.equal(s.round.qm, "p2");
  assert.equal(s.round.n, 2);
  act(s, "p3", { type: "next", n: 1 });
  assert.equal(s.round.n, 2, "a stale Next is ignored");
  act(s, "p2", { type: "choose", category: "Birds", word: "Owl" }, { rng: seq(0) });
  drawAll(s); voteAll(s, s.round.dealt.find((id) => id !== s.round.fake));
  act(s, "p0", { type: "next", n: 2 }, { away: new Set(["p3"]) });
  assert.equal(s.round.qm, "p4");
});

test("a mid-game joiner sits out the round and is dealt in at the next", () => {
  const s = table(5, { fake: 0 });
  join(s, "Late", "p5");
  assert.equal(s.players.at(-1).out, true);
  assert.ok(!s.round.dealt.includes("p5"));
  assert.ok(!s.round.order.includes("p5"));
  assert.equal(view(s, "p5").round.word, null, "they do not learn the title");
  drawAll(s);
  assert.throws(() => act(s, "p5", { type: "vote", target: "p1" }), /artists/);
  voteAll(s, s.round.dealt.find((id) => id !== s.round.fake));
  assert.equal(scores(s).p5, 0);
  act(s, "p1", { type: "next", n: 1 });
  assert.equal(s.players.at(-1).out, false);
  assert.ok(s.round.dealt.includes("p5"));
});

test("first to the target score ends the game; a shared top score is a shared win", () => {
  const s = table(5, { fake: 0 });
  s.opts.target = 3;
  const fake = s.round.fake;
  s.players.find((p) => p.id === fake).score = 1;
  s.players.find((p) => p.id === "p0").score = 1;
  drawAll(s); voteAll(s, s.round.dealt.find((id) => id !== fake));
  assert.equal(s.phase, "over");
  assert.deepEqual(s.winners.sort(), ["p0", fake].sort());
  assert.equal(s.history.length, 1);
  assert.equal(s.history[0].lines.length, 8, "the log keeps the finished drawing");
  assert.equal(s.history[0].fake, fake);
  assert.equal(s.history[0].qm, "p0");
});

test("result is null mid-game and ranks every artist once the target is reached", () => {
  const s = table(5, { fake: 0 });
  s.opts.target = 3;
  const fake = s.round.fake;
  s.players.find((p) => p.id === fake).score = 1;
  s.players.find((p) => p.id === "p0").score = 1;
  assert.equal(result(s), null);
  drawAll(s);
  assert.equal(result(s), null);
  voteAll(s, s.round.dealt.find((id) => id !== fake));
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.equal(r.sides.length, 5);
  const placeOf = (id) => r.sides.find((x) => x.players[0] === id).place;
  assert.equal(placeOf("p0"), 1);
  assert.equal(placeOf(fake), 1);
  for (const p of s.players) if (p.id !== "p0" && p.id !== fake) assert.equal(placeOf(p.id), 3);
});

test("a rematch resets scores and the log", () => {
  const s = table(5, { fake: 0 });
  s.opts.target = 1;
  drawAll(s); voteAll(s, s.round.dealt.find((id) => id !== s.round.fake));
  assert.equal(s.phase, "over");
  act(s, "p0", { type: "start" }, { rng: seq(0) });
  assert.equal(s.phase, "play");
  assert.ok(s.players.every((p) => p.score === 0));
  assert.equal(s.history.length, 0);
  assert.equal(s.round.n, 1);
});

test("settings change only in the lobby, by the host", () => {
  const s = createRoom("ABCD", "P0", "p0");
  join(s, "P1", "p1");
  assert.throws(() => act(s, "p1", { type: "opts", target: 7 }), /host/);
  assert.throws(() => act(s, "p0", { type: "opts", target: 4 }), /target/);
  act(s, "p0", { type: "opts", target: 7 });
  assert.equal(s.opts.target, 7);
});

test("guess matching ignores case, articles, accents and plurals", () => {
  assert.ok(sameTitle("The Éclairs!", "eclair"));
  assert.ok(sameTitle("Hot dog", "hotdogs"));
  assert.ok(sameTitle("box", "Boxes"));
  assert.ok(!sameTitle("cat", "car"));
  assert.ok(!sameTitle("", ""));
  assert.equal(normalise("  An Owl "), "owl");
});
