import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, tick, view } from "../src/engine.js";
import { soloPenalty } from "../public/shared/map.js";

let seed = 7;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
const id = (i) => "id" + i;
function soloTable(n) {
  const s = createRoom("ABCD", "P0", id(0));
  for (let i = 1; i < n; i++) join(s, "P" + i, id(i));
  act(s, id(0), { type: "mode", mode: "solo" });
  act(s, id(0), { type: "start" }, rng);
  return s;
}
const run = (s, secs, away = []) => { for (let t = 0; t < secs; t += 0.05) tick(s, 0.05, away); };
const tree = (x, z) => ({ id: 0, type: "L", x, z, r: 1.45, h: 4.4, ux: 0, uz: 0 });
// An open clearing where only the given trees cast shade, already lit and running.
function clearing(s, obstacles = []) { s.map = { seed: 1, obstacles: obstacles.map((o, k) => ({ ...o, id: k })), spawns: s.map.spawns }; s.phase = "play"; s.ready = 0; }
const place = (x, p) => { x.x = p.x; x.z = p.z; };
const lampBody = (s) => s.sh[s.lampBy];
const ownerId = (s, x) => id(x.owner);
// Hides every Shadowling but `except` behind its own tree on the far side of the lantern.
function hideAll(s, except = []) {
  const trees = [];
  s.sh.forEach((x, k) => {
    if (x.id === s.lampBy || except.includes(x)) return;
    const ang = -0.9 + k * 0.45, p = { x: Math.cos(ang) * 18, z: Math.sin(ang) * 16 }, d = Math.hypot(p.x, p.z);
    trees.push(tree(p.x * (1 - 2.2 / d), p.z * (1 - 2.2 / d))); place(x, p);
  });
  clearing(s, trees);
}

test("the host picks the mode in the lobby", () => {
  const s = createRoom("ABCD", "P0", id(0)); join(s, "P1", id(1));
  assert.throws(() => act(s, id(1), { type: "mode", mode: "solo" }), /host/);
  assert.throws(() => act(s, id(0), { type: "mode", mode: "chaos" }), /Unknown mode/);
  act(s, id(0), { type: "mode", mode: "solo" });
  assert.equal(view(s, id(1)).mode, "solo");
  act(s, id(0), { type: "start" }, rng);
  assert.throws(() => act(s, id(0), { type: "mode", mode: "team" }), /between games/);
});

test("solo: everyone plays for themselves; one random lantern in the middle; the rest start behind", () => {
  const s = soloTable(2);
  assert.equal(s.sh.length, 4, "bots join so there are 4 contestants");
  assert.deepEqual(s.sh.map((x) => x.owner).filter((o) => o >= 0).sort(), [0, 1]);
  const lamp = lampBody(s);
  assert.deepEqual([s.lamp.x, s.lamp.z, lamp.x, lamp.z], [0, 0, 0, 0]);
  assert.equal(lamp.score, 0);
  for (const x of s.sh) if (x !== lamp) assert.equal(x.score, -17, "4 contestants start 17s behind");
  assert.equal(soloTable(5).sh.find((x) => x.score < 0).score, -13, "5 contestants start 13s behind");
  assert.ok(s.lamp.reach >= 1000, "the light reaches the whole forest");
});

test("solo: a caught Shadowling freezes for 3 seconds, then carries the lantern", () => {
  const s = soloTable(5), old = lampBody(s), [victim] = s.sh.filter((x) => x !== old);
  hideAll(s, [victim]);
  place(victim, { x: -25, z: 0 });
  tick(s, 0.05);
  assert.equal(victim.frozen, true, "light reaches across the forest");
  assert.throws(() => act(s, ownerId(s, victim), { type: "shove" }), /Frozen|Shadowlings/);
  run(s, s.rules.catchFreeze - 0.2);
  assert.equal(s.lampBy, old.id, "still frozen just before the handover");
  run(s, 0.3);
  assert.equal(s.lampBy, victim.id);
  assert.deepEqual([s.lamp.x, s.lamp.z], [victim.x, victim.z], "the lantern lights where it was caught");
  assert.equal(view(s, ownerId(s, victim)).isSeeker, true);
  assert.equal(old.frozen, false);
  const far = Math.max(...s.map.spawns.map((p) => Math.hypot(p.x - victim.x, p.z - victim.z)));
  assert.ok(Math.abs(Math.hypot(old.x - victim.x, old.z - victim.z) - far) < 1e-6, "the old lantern returns at the farthest start spot");
  act(s, ownerId(s, victim), { type: "input", x: 1, z: 0 });
  run(s, 1);
  assert.ok(s.lamp.x > -25 + 2, "the new holder walks the lantern");
});

test("solo: the old lantern is safe for a moment; one catch at a time", () => {
  const s = soloTable(5), old = lampBody(s), [a, b] = s.sh.filter((x) => x !== old);
  hideAll(s, [a, b]);
  place(a, { x: -20, z: 3 }); place(b, { x: -24, z: -3 });
  tick(s, 0.05);
  assert.equal(a.frozen, true, "the nearer one is caught");
  assert.equal(b.frozen, false, "only one at a time");
  run(s, s.rules.catchFreeze + 0.1);
  place(old, { x: a.x + 3, z: a.z });
  tick(s, 0.05);
  assert.equal(old.frozen, false, "the old lantern is safe right after the handover");
});

test("solo: frozen players and the lantern can't be shoved; free ones can", () => {
  const s = soloTable(5), lamp = lampBody(s), [a, b, c] = s.sh.filter((x) => x !== lamp);
  hideAll(s, [c]);
  place(c, { x: -20, z: 0 });
  tick(s, 0.05);
  assert.equal(c.frozen, true);
  place(a, { x: -20.8, z: 0 });
  try { act(s, ownerId(s, a), { type: "shove" }); } catch {}
  assert.equal(c.slide, null, "a frozen player is never shoved");
  place(a, { x: b.x - 0.8 * Math.cos(Math.atan2(b.z, b.x)), z: b.z - 0.8 * Math.sin(Math.atan2(b.z, b.x)) });
  act(s, ownerId(s, a), { type: "shove" });
  assert.ok(b.slide, "a free rival slides away");
  assert.throws(() => act(s, ownerId(s, lamp), { type: "shove" }), /Shadowlings/);
});

test("solo: score counts free seconds; the highest score at 2 minutes wins", () => {
  const s = soloTable(5), lamp = lampBody(s);
  hideAll(s);
  run(s, 15);
  for (const x of s.sh) assert.ok(Math.abs(x.score - (x === lamp ? 0 : 15 - soloPenalty(s.rules, 5))) < 0.06, `body ${x.id} scored ${x.score}`);
  s.t = s.rules.timeLimit - 0.02;
  tick(s, 0.05);
  assert.equal(s.phase, "over");
  assert.equal(s.ranking.length, 5);
  assert.notEqual(s.ranking[0], lamp.id);
  assert.ok(s.sh[s.ranking[0]].score >= s.sh[s.ranking.at(-1)].score);
});

test("solo: the lantern sees only the caught, never free Shadowlings", () => {
  const s = soloTable(5), lamp = lampBody(s);
  hideAll(s);
  const seen = view(s, ownerId(s, lamp)).sh;
  assert.deepEqual(seen.map((x) => x.id), [lamp.id]);
  const other = s.sh.find((x) => x !== lamp);
  assert.equal(view(s, ownerId(s, other)).sh.length, 5, "Shadowlings see everyone");
});

test("solo: an offline lantern is walked by a bot", () => {
  const s = soloTable(5), lamp = lampBody(s);
  hideAll(s);
  run(s, 2, [ownerId(s, lamp)]);
  assert.ok(Math.hypot(s.lamp.x, s.lamp.z) > 1, "the bot moved the lantern");
});

test("solo: each new lantern speeds up from 110% to 150% over 20 seconds", () => {
  const s = soloTable(5);
  hideAll(s);
  tick(s, 0.05);
  assert.ok(Math.abs(s.lamp.speed - s.rules.shadowSpeed * 1.1) < 0.02, `starts at ${s.lamp.speed}`);
  run(s, 10);
  assert.ok(Math.abs(s.lamp.speed - s.rules.shadowSpeed * 1.3) < 0.03, `halfway at ${s.lamp.speed}`);
  run(s, 15);
  assert.ok(Math.abs(s.lamp.speed - s.rules.shadowSpeed * 1.5) < 1e-9, "150% from 20 s on");
});

test("solo: the lantern boosts after 10 s; only the bottom half of the scores can boost", () => {
  const s = soloTable(5), lamp = lampBody(s);
  hideAll(s);
  assert.throws(() => act(s, ownerId(s, lamp), { type: "boost" }), /isn't ready/);
  run(s, s.rules.lampBoostAfter + 0.1);
  act(s, ownerId(s, lamp), { type: "boost" });
  assert.ok(s.lamp.slide);
  const others = s.sh.filter((x) => x !== lamp);
  others.forEach((x, k) => (x.score = 10 * k));
  assert.throws(() => act(s, ownerId(s, others[3]), { type: "boost" }), /bottom half/);
  act(s, ownerId(s, others[0]), { type: "boost" });
  assert.ok(others[0].slide?.boost);
});

test("solo: the lantern always sees the leader, all tied leaders, and no one while it leads", () => {
  const s = soloTable(5), lamp = lampBody(s), others = s.sh.filter((x) => x !== lamp);
  hideAll(s);
  const seen = () => view(s, ownerId(s, lamp)).sh.filter((x) => x.leader).map((x) => x.id).sort();
  others.forEach((x, k) => (x.score = k));
  lamp.score = 0;
  assert.deepEqual(seen(), [others[3].id]);
  others[2].score = 3;
  assert.deepEqual(seen(), [others[2].id, others[3].id].sort(), "every tied leader");
  lamp.score = 5;
  assert.deepEqual(seen(), [], "nobody while the lantern leads");
});

test("solo: Shadowlings still shove each other", () => {
  const s = soloTable(5), lamp = lampBody(s), [a, b] = s.sh.filter((x) => x !== lamp);
  hideAll(s);
  place(a, { x: b.x - 0.8 * Math.cos(Math.atan2(b.z, b.x)), z: b.z - 0.8 * Math.sin(Math.atan2(b.z, b.x)) });
  act(s, ownerId(s, a), { type: "shove" });
  assert.ok(b.slide);
  assert.equal(view(s, ownerId(s, a)).pings.length, 0, "a rival in reach is shoved, not a tree punched");
});

test("solo: with no rival in reach, a punch rings the nearest obstacle for everyone", () => {
  const s = soloTable(5), lamp = lampBody(s), [a] = s.sh.filter((x) => x !== lamp);
  hideAll(s);
  const t = s.map.obstacles.find((o) => Math.hypot(o.x - a.x, o.z - a.z) < 3);
  const d = Math.hypot(a.x - t.x, a.z - t.z);
  place(a, { x: t.x + ((a.x - t.x) / d) * (t.r + 0.6), z: t.z + ((a.z - t.z) / d) * (t.r + 0.6) });
  act(s, ownerId(s, a), { type: "shove" });
  assert.deepEqual(view(s, ownerId(s, lamp)).pings.map((p) => p.id), [t.id], "the lantern sees the ring");
});
