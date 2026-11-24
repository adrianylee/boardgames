import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, tick, view } from "../src/engine.js";
import * as M from "../public/shared/map.js";

let seed = 3;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
const id = (i) => "id" + i;
function table(n) {
  const s = createRoom("ABCD", "P0", id(0));
  for (let i = 1; i < n; i++) join(s, "P" + i, id(i));
  act(s, id(0), { type: "start", seeker: 0 }, rng);
  return s;
}
const run = (s, secs, away = []) => { for (let t = 0; t < secs; t += 0.05) tick(s, 0.05, away); };
// An empty clearing with one tree, so the light is easy to reason about.
function clearing(s, obstacles = [{ id: 0, type: "L", x: 6, z: 0, r: 1.45, h: 4.4, ux: 0, uz: 0 }]) {
  s.map = { seed: 1, obstacles, spawns: s.map.spawns };
  s.phase = "play"; s.ready = 0;
}
const place = (x, p) => { x.x = p.x; x.z = p.z; };

test("2 to 5 players; one sprite each; bots make up at least 4 Shadowlings", () => {
  const two = table(2);
  assert.equal(two.sh.length, 4);
  assert.equal(two.sh.filter((x) => x.owner === 1).length, 1);
  assert.equal(two.sh.filter((x) => x.owner === -1).length, 3);
  const five = table(5);
  assert.equal(five.sh.length, 4);
  assert.deepEqual(five.sh.map((x) => x.owner).sort(), [1, 2, 3, 4]);
  const lobby = createRoom("ABCD", "P0", id(0));
  for (let i = 1; i < 5; i++) join(lobby, "P" + i, id(i));
  assert.throws(() => join(lobby, "P5", id(5)), /full/);
  const solo = createRoom("ABCD", "P0", id(0));
  assert.throws(() => act(solo, id(0), { type: "start" }), /2 to 5/);
});

test("the lantern starts in the middle; Shadowlings start at the fixed spots", () => {
  const s = table(3);
  assert.deepEqual([s.lamp.x, s.lamp.z], [0, 0]);
  assert.deepEqual(s.sh.map((x) => ({ x: x.x, z: x.z })), M.spawnPoints(4));
  assert.equal(s.phase, "ready");
  run(s, s.rules.ready + 0.1);
  assert.equal(s.phase, "play");
});

test("a new random forest each game", () => {
  const s = table(2), first = s.map.seed;
  s.phase = "over";
  act(s, id(0), { type: "start" }, rng);
  assert.notEqual(s.map.seed, first);
  assert.equal(s.seeker, 1, "the lantern passes to the next player");
});

test("the lantern walks at its set share of a Shadowling's speed", () => {
  const s = table(5);
  clearing(s, []);
  const me = s.sh.find((x) => x.owner === 1);
  for (const x of s.sh) place(x, { x: 15, z: 12 });
  s.lamp.x = -15; s.lamp.z = 0;
  act(s, id(0), { type: "input", x: 0, z: -1 });
  act(s, id(1), { type: "input", x: 0, z: -1 });
  run(s, 1);
  assert.ok(Math.abs(-s.lamp.z - s.rules.shadowSpeed * s.rules.lampRatio) < 0.1, `lantern moved ${(-s.lamp.z).toFixed(2)}`);
  assert.ok(Math.abs(12 - me.z - s.rules.shadowSpeed) < 0.1, `Shadowling moved ${(12 - me.z).toFixed(2)}`);
});

test("light freezes instantly; obstacles block it; frozen Shadowlings do not", () => {
  const s = table(5);
  clearing(s);
  const [a, b, c, d] = s.sh;
  place(a, { x: 10, z: 0 });   // behind the tree
  place(b, { x: 3, z: 0 });    // in the open, between the lantern and c
  place(c, { x: 4.3, z: 0.05 });
  place(d, { x: 10, z: 0.3 });
  b.frozen = true;
  tick(s, 0.05);
  assert.equal(a.frozen, false, "the tree shades a");
  assert.equal(c.frozen, true, "frozen b does not shade c");
});

test("a friend's touch thaws a frozen Shadowling after 2 seconds", () => {
  const s = table(5);
  clearing(s);
  const [f, u, x, y] = s.sh;
  place(f, { x: 9.5, z: 0 }); place(u, { x: 10.4, z: 0.2 }); place(x, { x: 10.5, z: -0.4 }); place(y, { x: 11, z: 0 });
  f.frozen = true;
  run(s, 1.8);
  assert.equal(f.frozen, true);
  assert.ok(f.thaw > 1.7);
  place(u, { x: 13, z: 0 }); place(x, { x: 13, z: 1 }); place(y, { x: 13, z: -1 });
  tick(s, 0.05);
  assert.equal(f.thaw, 0, "stepping away restarts the thaw");
  place(u, { x: 10.4, z: 0.2 });
  run(s, s.rules.thaw + 0.1);
  assert.equal(f.frozen, false);
});

test("team: punching rings the nearest obstacle for everyone, and never moves a Shadowling", () => {
  const s = table(5);
  clearing(s);
  const [a, b] = s.sh;
  place(a, { x: 8.1, z: 0 }); place(b, { x: 8.5, z: 0.9 });
  place(s.sh[2], { x: 12, z: 3 }); place(s.sh[3], { x: 12, z: -3 });
  act(s, id(a.owner), { type: "shove" });
  assert.deepEqual([b.x, b.z, !!b.slide], [8.5, 0.9, false], "no shoving teammates");
  const seen = view(s, id(0));
  assert.deepEqual(seen.pings.map((p) => p.id), [0], "the lantern sees the punched tree");
  assert.equal(seen.sh.length, 0, "but not who punched it");
  assert.throws(() => act(s, id(a.owner), { type: "shove" }), /breath/);
  place(s.sh[2], { x: 20, z: 3 });
  assert.throws(() => act(s, id(s.sh[2].owner), { type: "shove" }), /Nothing to punch/);
  run(s, s.rules.pingTime + 0.1);
  assert.equal(view(s, id(0)).pings.length, 0, "the ring fades");
});

test("team: the host sets the lantern's speed in the lobby, 65% by default", () => {
  const s = createRoom("ABCD", "P0", id(0)); join(s, "P1", id(1));
  assert.equal(s.rules.lampRatio, 0.65);
  assert.throws(() => act(s, id(1), { type: "settings", lampRatio: 0.6 }), /host/);
  act(s, id(0), { type: "settings", lampRatio: 0.63 });
  assert.equal(s.rules.lampRatio, 0.65, "snaps to 5% steps");
  act(s, id(0), { type: "settings", lampRatio: 3 });
  assert.equal(s.rules.lampRatio, 1, "never faster than a Shadowling");
});

test("players add bots with a difficulty, and can make one the lantern", () => {
  const s = createRoom("ABCD", "P0", id(0)); join(s, "P1", id(1));
  act(s, id(1), { type: "addBot", level: "hard" });
  act(s, id(0), { type: "addBot" });
  assert.deepEqual(s.bots.map((b) => [b.name, b.level]), [["Bot 1", "hard"], ["Bot 2", "normal"]]);
  act(s, id(0), { type: "botLevel", id: s.bots[1].id, level: "hard" });
  assert.equal(s.bots[1].level, "hard");
  act(s, id(0), { type: "start", seeker: "b:" + s.bots[0].id }, rng);
  assert.equal(s.seeker, -1);
  assert.deepEqual(s.seekerBot, { name: "Bot 1", level: "hard" });
  assert.deepEqual(s.sh.map((x) => x.owner).filter((o) => o >= 0).sort(), [0, 1], "both players are Shadowlings");
  assert.ok(s.sh.some((x) => x.bot?.name === "Bot 2" && x.bot.level === "hard"), "the other added bot hides with them");
  assert.throws(() => act(s, id(0), { type: "addBot" }), /between games/);
  run(s, s.rules.ready + 2, []);
  assert.ok(Math.hypot(s.lamp.x, s.lamp.z) > 1, "the bot lantern walks");
});

test("at most 8 players and bots", () => {
  const s = createRoom("ABCD", "P0", id(0));
  for (let k = 0; k < 7; k++) act(s, id(0), { type: "addBot" });
  assert.throws(() => act(s, id(0), { type: "addBot" }), /At most 8/);
  assert.throws(() => join(s, "P1", id(1)), /full/);
  act(s, id(0), { type: "removeBot", id: s.bots[0].id });
  join(s, "P1", id(1));
});

test("gathered and still for 5 seconds wins, and the lantern sees the countdown", () => {
  const s = table(5);
  clearing(s);
  s.sh.forEach((x, k) => place(x, { x: 10 + (k % 2) * 0.9, z: -0.4 + Math.floor(k / 2) * 0.9 }));
  run(s, 2);
  assert.equal(s.phase, "play");
  assert.ok(view(s, id(0)).gather > 1.9, "the lantern's view carries the countdown");
  assert.equal(view(s, id(0)).sh.length, 0, "but not where they are");
  act(s, id(1), { type: "input", x: 0, z: 1 });
  tick(s, 0.05);
  act(s, id(1), { type: "input", x: 0, z: 0 });
  assert.equal(s.gather, 0, "moving resets the countdown");
  run(s, s.rules.hold + 0.2);
  assert.equal(s.winner, "shadows");
});

test("the lantern wins when every Shadowling is frozen", () => {
  const s = table(2);
  clearing(s, []);
  s.sh.forEach((x, k) => place(x, { x: 2 + k, z: 1 }));
  run(s, 0.05);
  assert.equal(s.winner, "seeker");
});

test("bots fill the empty seats and mind offline players", () => {
  const s = table(2);
  const spawn = s.sh.map((x) => ({ x: x.x, z: x.z }));
  run(s, s.rules.ready + 6);
  assert.ok(s.sh.filter((x) => x.owner === -1).some((x) => x.frozen || Math.hypot(x.x - spawn[x.id].x, x.z - spawn[x.id].z) > 2), "bots move on their own");
  clearing(s, [{ id: 0, type: "L", x: 12, z: 8, r: 1.45, h: 4.4, ux: 0, uz: 0 }]);
  s.lamp.reach = 5;
  const human = s.sh.find((x) => x.owner === 1);
  for (const x of s.sh) place(x, { x: 14, z: 9.5 });
  place(human, { x: -12, z: -8 });
  run(s, 4);
  assert.deepEqual([human.x, human.z], [-12, -8], "a present player's Shadowling waits for its player");
  run(s, 4, [id(1)]);
  assert.ok(Math.hypot(human.x + 12, human.z + 8) > 5, "an absent player's Shadowling is played by a bot");
});

test("the Shadowlings win when the night runs out", () => {
  const s = table(5);
  clearing(s);
  s.sh.forEach((x, k) => place(x, { x: 9 + (k % 2) * 3, z: -0.3 + Math.floor(k / 2) * 0.3 }));
  s.lamp.reach = 4;
  s.t = s.rules.timeLimit - 0.5;
  run(s, 0.4);
  assert.equal(s.phase, "play", "still night just before the limit");
  run(s, 0.2);
  assert.equal(s.winner, "shadows");
  assert.equal(s.events.at(-1).why, "time");
});

test("team: Space boosts two obstacles' length every 15 s; a boosting Shadowling can't be frozen but is seen", () => {
  const s = table(5);
  clearing(s, []);
  const [a, ...rest] = s.sh;
  rest.forEach((x, k) => place(x, { x: 20, z: -12 + k }));
  place(a, { x: -14, z: 0 }); s.lamp.x = -20; s.lamp.reach = 4;
  act(s, id(a.owner), { type: "input", x: 1, z: 0 });
  act(s, id(a.owner), { type: "boost" });
  s.lamp.reach = 1000;
  tick(s, 0.05);
  assert.equal(a.frozen, false, "not frozen mid-boost");
  assert.ok(view(s, id(0)).sh.some((x) => x.id === a.id), "the lantern sees it boosting");
  run(s, 0.4);
  assert.ok(Math.abs(a.x + 14 - s.rules.boostDist - s.rules.shadowSpeed * 0.1) < 1.5, `went ${(a.x + 14).toFixed(2)}`);
  assert.throws(() => act(s, id(a.owner), { type: "boost" }), /isn't ready/);
});

test("team: at the end of the night the lantern wins with half the Shadowlings frozen (rounded down)", () => {
  for (const [frozen, winner] of [[2, "seeker"], [1, "shadows"]]) {
    const s = table(5);
    clearing(s);
    s.sh.forEach((x, k) => place(x, { x: 9 + (k % 2) * 3, z: -3 + k * 2 }));
    s.lamp.reach = 4;
    s.sh.slice(0, frozen).forEach((x) => (x.frozen = true));
    s.t = s.rules.timeLimit - 0.02;
    tick(s, 0.05);
    assert.equal(s.winner, winner, `${frozen} of 4 frozen`);
  }
});
