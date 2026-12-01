import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, tick, result } from "../src/engine.js";

let seed = 11;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
const id = (i) => "id" + i;
function table(n, mode = "team", start = { type: "start" }) {
  const s = createRoom("ABCD", "P0", id(0));
  for (let i = 1; i < n; i++) join(s, "P" + i, id(i));
  if (mode !== "team") act(s, id(0), { type: "mode", mode });
  return { s, go: () => act(s, id(0), start, rng) };
}
const run = (s, secs) => { for (let t = 0; t < secs; t += 0.05) tick(s, 0.05); };
const open = (s) => { s.map = { seed: 1, obstacles: [], spawns: s.map.spawns }; s.phase = "play"; s.ready = 0; s.lamp.reach = 4; };

test("result is null in the lobby, the countdown and the night", () => {
  const { s, go } = table(3);
  assert.equal(result(s), null);
  go();
  assert.equal(s.phase, "ready");
  assert.equal(result(s), null);
  run(s, s.rules.ready + 1);
  assert.equal(s.phase, "play");
  assert.equal(result(s), null);
});

test("team: when the night runs out the Shadowlings, bots included, take first and the lantern second", () => {
  const { s, go } = table(3, "team", { type: "start", seeker: "0" });
  go();
  open(s);
  s.sh.forEach((x, k) => { x.x = 20 + k; x.z = 15; });
  s.t = s.rules.timeLimit - 0.02;
  tick(s, 0.05);
  assert.equal(s.winner, "shadows");
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, "team");
  assert.equal(r.sides.length, 2);
  assert.deepEqual(r.sides[0], { players: [id(0)], place: 2 });
  assert.equal(r.sides[1].place, 1);
  assert.deepEqual([...r.sides[1].players].sort(), [id(1), id(2), "bot:Bot 1", "bot:Bot 2"].sort());
});

test("team: the lantern wins by freezing every Shadowling", () => {
  const { s, go } = table(3, "team", { type: "start", seeker: "1" });
  go();
  open(s);
  s.sh.forEach((x, k) => { x.x = 20 + k; x.z = 15; x.frozen = true; });
  tick(s, 0.05);
  assert.equal(s.winner, "seeker");
  const r = result(s);
  assert.deepEqual(r.sides[0], { players: [id(1)], place: 1 });
  assert.equal(r.sides[1].place, 2);
  assert.ok(!r.sides[1].players.includes(id(1)), "the lantern is not also a Shadowling");
});

test("team: a bot carrying the lantern is the lantern side", () => {
  const { s, go } = table(2, "team", { type: "start", seeker: "b:1" });
  act(s, id(0), { type: "addBot" });
  act(s, id(0), { type: "start", seeker: "b:1" }, rng);
  open(s);
  s.sh.forEach((x, k) => { x.x = 20 + k; x.z = 15; });
  s.t = s.rules.timeLimit - 0.02;
  tick(s, 0.05);
  assert.deepEqual(result(s).sides[0].players, ["bot:Bot 1"]);
});

test("solo: every body is ranked by score and ties share a place", () => {
  const { s, go } = table(3, "solo");
  go();
  open(s);
  s.sh.forEach((x, k) => { x.x = 20 + k; x.z = 15; });
  run(s, 1);
  s.t = s.rules.timeLimit - 0.02;
  tick(s, 0.05);
  assert.equal(s.winner, "solo");
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, "solo");
  assert.equal(r.sides.length, s.sh.length);
  assert.ok(r.sides.every((x) => x.players.length === 1));
  const byId = Object.fromEntries(r.sides.map((x) => [x.players[0], x.place]));
  assert.equal(byId[Object.keys(byId).find((k) => byId[k] === 1)], 1);
  const top = s.sh[s.ranking[0]];
  assert.equal(r.sides.find((x) => x.players[0] === (top.owner >= 0 ? s.players[top.owner].id : `bot:${top.bot.name}`)).place, 1);
  for (const [i, x] of s.sh.entries()) assert.ok(x.owner < 0 ? byId[`bot:${x.bot.name}`] >= 1 : byId[s.players[x.owner].id] >= 1, `body ${i} is ranked`);
  s.sh.forEach((x) => { x.score = 5; });
  assert.ok(result(s).sides.every((x) => x.place === 1));
});

test("the mode on the result is the game that was played, even if the host switches modes afterwards", () => {
  const { s, go } = table(3, "solo");
  go();
  open(s);
  s.t = s.rules.timeLimit - 0.02;
  tick(s, 0.05);
  act(s, id(0), { type: "mode", mode: "team" });
  assert.equal(result(s).mode, "solo");
});

test("a new game clears the result", () => {
  const { s, go } = table(3);
  go();
  open(s);
  s.t = s.rules.timeLimit - 0.02;
  tick(s, 0.05);
  assert.ok(result(s));
  act(s, id(0), { type: "start" }, rng);
  assert.equal(result(s), null);
});
