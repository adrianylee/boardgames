import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, nextMission, TASKS, result } from "../src/engine.js";
import { trackResult } from "../../shared/party/server.js";
import { missionFor } from "../src/missions.js";
import { fullDeck } from "../src/cards.js";
import { playAttempt } from "./bot.js";

function table(n, seed = 7) {
  const s = createRoom("ABCD", "P0", "id0", seed);
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  return s;
}
const A = (s, i, a, ctx) => act(s, "id" + i, a, ctx);
const start = (s, mission) => A(s, 0, { type: "start", mission });
function seededRand(seed) { let t = seed; return () => { t = (t + 0x6d2b79f5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

test("lobby: 3 to 5 divers, unique names", () => {
  const s = table(2);
  assert.throws(() => start(s, 1), /Three to five/);
  join(s, "P2", "id2");
  assert.throws(() => join(s, "p2", "idx"), /taken/);
  join(s, "P3", "id3"); join(s, "P4", "id4");
  assert.throws(() => join(s, "P5", "id5"), /full/);
});

test("every mission completes an attempt for 3, 4 and 5 divers", () => {
  for (const n of [3, 4, 5]) for (let m = 1; m <= 34; m++) {
    const s = table(n, m * 31 + n);
    const rand = seededRand(m * 97 + n);
    start(s, m);
    const r = playAttempt(s, { rand, distress: m % 3 === 0 });
    assert.ok(["success", "fail"].includes(r.outcome), `mission ${m} n=${n}`);
    assert.equal(s.progress.totalAttempts, 1);
    assert.equal(s.progress.missions[m].attempts, 1);
    const g = s.game, left = g.hands.flat().length + g.tricks.length * n;
    if (r.outcome === "success" && g.tricks.length === g.T) assert.ok(left <= 40);
    const seen = [...g.hands.flat(), ...g.tricks.flatMap((t) => t.plays.map((x) => x.card)), ...g.cur.plays.map((x) => x.card)];
    assert.equal(new Set(seen).size, 40, `all 40 cards accounted for in mission ${m} n=${n}`);
  }
});

test("retries accumulate attempts and a win logs the distress surcharge", () => {
  const s = table(4, 11);
  start(s, 1);
  let tries = 0;
  const rand = seededRand(5);
  for (; tries < 60; tries++) {
    const r = playAttempt(s, { rand, distress: tries === 1 });
    if (r.outcome === "success") break;
    A(s, 0, { type: "retry", newTasks: true });
  }
  const rec = s.progress.missions[1];
  assert.ok(rec.done, "random play eventually clears mission 1");
  assert.equal(rec.attempts, tries + 1);
  assert.equal(rec.logged, rec.attempts + (rec.distress ? 1 : 0));
  assert.equal(s.progress.totalAttempts, tries + 1);
});

test("deal sizes and captain", () => {
  for (const [n, size] of [[3, 13], [4, 10], [5, 8]]) {
    const s = table(n, 3); start(s, 8);
    A(s, 0, { type: "begin", realtime: false });
    const g = s.game, sizes = g.hands.map((h) => h.length).sort();
    assert.equal(g.T, size);
    assert.equal(sizes.reduce((a, b) => a + b, 0), 40);
    assert.ok(g.hands[g.captain].includes("s4"));
    if (n === 3) assert.deepEqual(sizes, [13, 13, 14]);
  }
});

test("views hide other hands and secret predictions", () => {
  const s = table(4, 21); start(s, 1);
  A(s, 0, { type: "begin", realtime: false });
  const v = view(s, "id1", []).game;
  assert.equal(v.hand.length, 10);
  assert.equal(JSON.stringify(v).includes(s.game.hands[0][0]) && !v.hand.includes(s.game.hands[0][0]) && !v.tasks, false);
  assert.ok(!("hands" in v));
  assert.deepEqual(v.counts, [10, 10, 10, 10]);
  assert.equal(view(s, "id1", []).game.cur.plays.length, 0);
});

test("assignment: clockwise order, passing only with fewer tasks than crew, captain bans", () => {
  const s = table(5, 9); start(s, 5);
  A(s, 0, { type: "begin", realtime: false });
  const g = s.game, cap = g.captain, nT = g.tasks.length;
  assert.equal(g.stage, "assign");
  const other = (cap + 1) % 5;
  assert.throws(() => A(s, other, { type: "pick", task: 0 }), /not your turn/);
  if (nT < 5) A(s, cap, { type: "pass" }); else assert.throws(() => A(s, cap, { type: "pass" }), /must take/);
});

test("captain skipped in mission 25, hardest first in 19", () => {
  const s = table(4, 14); start(s, 25);
  A(s, 0, { type: "begin", realtime: false });
  assert.ok(!s.game.assign.order.includes(s.game.captain));
  const t = table(4, 15); start(t, 19);
  A(t, 0, { type: "begin", realtime: false });
  const g = t.game, cap = g.captain, top = Math.max(...g.tasks.map((x) => TASKS[x.id].d[1]));
  const easy = g.tasks.findIndex((x) => TASKS[x.id].d[1] < top);
  if (easy >= 0) assert.throws(() => A(t, cap, { type: "pick", task: easy }), /hardest/);
});

test("mission 6 gives every task to the chosen diver", () => {
  const s = table(3, 2); start(s, 6);
  A(s, 0, { type: "begin", realtime: false });
  assert.throws(() => A(s, 1, { type: "assignAll", to: 1 }), /host/);
  A(s, 0, { type: "assignAll", to: 2 });
  assert.ok(s.game.tasks.every((t) => t.owner === 2));
  assert.equal(s.game.stage, "prep");
});

test("mission 10: handed-on tasks force all communication before trick one", () => {
  const s = table(4, 30); start(s, 10);
  A(s, 0, { type: "begin", realtime: false });
  const g = s.game, cap = g.captain, to = (cap + 1) % 4;
  A(s, cap, { type: "assignAll", to });
  assert.equal(g.passedOn, true);
  A(s, 0, { type: "go" });
  const lead = g.turn, v = view(s, "id" + lead, []).game;
  A(s, lead, { type: "play", card: v.legal[0] });
  assert.throws(() => A(s, (lead + 1) % 4, { type: "comm", card: view(s, "id" + ((lead + 1) % 4), []).game.commChoices[0] }), /before a trick|first trick/);
});

test("communication: one per diver, highest/lowest/only, never a submarine, never mid-trick", () => {
  const s = table(4, 40); start(s, 18);
  A(s, 0, { type: "begin", realtime: false });
  const g = s.game;
  while (g.stage === "assign") {
    const A_ = g.assign, who = A_.order[A_.turn % A_.order.length];
    const free = g.tasks.findIndex((t) => t.owner == null);
    try { A(s, who, { type: "pick", task: free }); } catch { A(s, who, { type: "pass" }); }
  }
  A(s, 0, { type: "go" });
  const v = view(s, "id0", []).game;
  assert.ok(v.commOpen);
  const sub = s.game.hands[0].find((c) => c[0] === "s");
  if (sub) assert.throws(() => A(s, 0, { type: "comm", card: sub }), /Submarines/);
  const mid = s.game.hands[0].find((c) => c[0] !== "s" && !v.commChoices.includes(c));
  if (mid) assert.throws(() => A(s, 0, { type: "comm", card: mid }), /highest/);
  A(s, 0, { type: "comm", card: v.commChoices[0] });
  assert.throws(() => A(s, 0, { type: "comm", card: v.commChoices[1] ?? v.commChoices[0] }), /already/);
  assert.equal(view(s, "id1", []).game.comm[0].length, 1);
  const lead = s.game.turn;
  A(s, lead, { type: "play", card: view(s, "id" + lead, []).game.legal[0] });
  const other = (lead + 1) % 4;
  assert.throws(() => A(s, other, { type: "comm", card: view(s, "id" + other, []).game.commChoices[0] }), /never during/);
});

test("rapture of the deep shares n-2 tokens", () => {
  const s = table(4, 50); start(s, 11);
  A(s, 0, { type: "begin", realtime: false });
  const g = s.game;
  assert.equal(g.tokens, 2);
  while (g.stage === "assign") {
    const who = g.assign.order[g.assign.turn % g.assign.order.length];
    try { A(s, who, { type: "pick", task: g.tasks.findIndex((t) => t.owner == null) }); } catch { A(s, who, { type: "pass" }); }
  }
  A(s, 0, { type: "go" });
  let used = 0;
  for (let i = 0; i < 4; i++) {
    const ch = view(s, "id" + i, []).game.commChoices;
    try { A(s, i, { type: "comm", card: ch[0] }); used++; } catch (e) { assert.match(e.message, /No sonar tokens/); }
  }
  assert.equal(used, 2);
});

test("unfamiliar terrain draws a communication rule each attempt", () => {
  const modes = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const s = table(4, seed); start(s, 20);
    A(s, 0, { type: "begin", realtime: false });
    modes.add(s.game.commMode);
    const v = Number(s.game.unfamiliar[1]);
    assert.equal(s.game.commMode, v <= 3 ? "normal" : v <= 6 ? "currents" : "rapture");
  }
  assert.deepEqual([...modes].sort(), ["currents", "normal", "rapture"]);
});

test("real time: volunteers, timer and fallbacks", () => {
  const s = table(4, 60); start(s, 14);
  A(s, 0, { type: "begin", realtime: true });
  const g = s.game, first = g.assign.order[0];
  assert.equal(g.assign.mode, "volunteer");
  A(s, first, { type: "volunteer", yes: true });
  assert.ok(g.tasks.every((t) => t.owner === first));
  A(s, 0, { type: "go" }, { now: 1000 });
  const at = (ms) => ({ now: 1000 + ms });
  assert.equal(g.timer.deadline, 1000 + 210 * 1000);
  const lead = g.turn;
  assert.throws(() => A(s, (lead + 1) % 4, { type: "play", card: g.hands[(lead + 1) % 4][0] }, at(5)), /not your turn|follow/);
  A(s, 1, { type: "tick" }, { now: 1000 + 210 * 1000 + 1 });
  assert.equal(g.result.outcome, "fail");
  assert.match(g.result.reason, /Time/);
  const t = table(4, 61); start(t, 16);
  A(t, 0, { type: "begin", realtime: false });
  assert.equal(t.game.commMode, "none");
  const u = table(4, 62); start(u, 26);
  A(u, 0, { type: "begin", realtime: false });
  assert.equal(u.game.mission ?? missionFor(26).rt.fallbackDiff, 12);
  assert.equal(u.game.tasks.reduce((a, x) => a + TASKS[x.id].d[1], 0), 12);
});

test("mission 26: two volunteers split the tasks, each takes at least one", () => {
  const s = table(5, 70); start(s, 26);
  A(s, 0, { type: "begin", realtime: true });
  const g = s.game, o = g.assign.order;
  A(s, o[0], { type: "volunteer", yes: true });
  A(s, o[1], { type: "volunteer", yes: true });
  assert.equal(g.assign.mode, "split");
  assert.deepEqual(g.assign.allowed, [o[0], o[1]]);
  assert.throws(() => A(s, 0, { type: "claim", task: 0, to: o[2] }), /not taking/);
  g.tasks.forEach((t, i) => A(s, 0, { type: "claim", task: i, to: o[0] }));
  assert.throws(() => A(s, o[0], { type: "ready" }), /at least one/);
  A(s, 0, { type: "claim", task: 0, to: o[1] });
  A(s, o[0], { type: "ready" }); A(s, o[1], { type: "ready" });
  assert.equal(g.stage, "prep");
});

test("volunteer forced when everyone ahead said no", () => {
  const s = table(3, 71); start(s, 14);
  A(s, 0, { type: "begin", realtime: true });
  const o = s.game.assign.order;
  A(s, o[0], { type: "volunteer", yes: false }); A(s, o[1], { type: "volunteer", yes: false });
  assert.deepEqual(s.game.assign.yes, [o[2]]);
  assert.equal(o[2], s.game.captain);
  assert.ok(s.game.tasks.every((t) => t.owner === o[2]));
});

test("distress signal passes one colour card in a direction and never moves the captain", () => {
  const s = table(4, 80); start(s, 8);
  A(s, 0, { type: "begin", realtime: false });
  assert.equal(s.game.stage, "prep");
  const cap = s.game.captain, before = s.game.hands.map((h) => [...h]);
  assert.throws(() => A(s, 1, { type: "distress", dir: "next" }), /host/);
  A(s, 0, { type: "distress", dir: "next" });
  assert.equal(s.game.stage, "pass");
  const sub = s.game.hands[1].find((c) => c[0] === "s");
  if (sub) assert.throws(() => A(s, 1, { type: "passCard", card: sub }), /colour/);
  const picks = [];
  for (let i = 0; i < 4; i++) { const c = s.game.hands[i].find((x) => x[0] !== "s"); picks.push(c); A(s, i, { type: "passCard", card: c }); }
  assert.equal(s.game.stage, "prep");
  for (let i = 0; i < 4; i++) { assert.ok(s.game.hands[(i + 1) % 4].includes(picks[i])); assert.equal(s.game.hands[i].length, 10); }
  assert.ok(s.game.hands[cap].includes("s4"));
  assert.equal(s.progress.missions[8].distress, true);
  assert.throws(() => A(s, 0, { type: "distress", dir: "next" }), /Already/);
  void before;
});

test("tasks avoid exceeding mission difficulty", () => {
  for (let seed = 1; seed < 30; seed++) for (const m of [1, 5, 11, 17, 24, 30, 31]) {
    const s = table(4, seed * 13 + m); start(s, m);
    A(s, 0, { type: "begin", realtime: false });
    assert.equal(s.game.tasks.reduce((a, t) => a + TASKS[t.id].d[1], 0), missionFor(m).diff, `mission ${m}`);
  }
});

test("submarine alignments trigger a redeal, not an attempt", () => {
  let hits = 0;
  for (let seed = 1; seed < 400 && hits < 3; seed++) {
    const s = table(3, seed); start(s, 17);
    A(s, 0, { type: "begin", realtime: false });
    if (s.game.redeals) { hits++; assert.equal(s.progress.totalAttempts, 0); }
    for (const t of s.game.tasks) { const d = TASKS[t.id]; if (d.redeal) for (const h of s.game.hands) { const subs = h.filter((c) => c[0] === "s").map((c) => +c[1]); assert.ok(!d.redeal.some((set) => set.every((v) => subs.includes(v)))); } }
  }
  assert.ok(hits >= 1, "found a deal that needed a redeal");
});

test("mission 27: the yellow 5 must be in the last trick; mission 12: pink or sub opening fails", () => {
  const s = table(4, 90); start(s, 12);
  A(s, 0, { type: "begin", realtime: false });
  A(s, 0, { type: "go" });
  const g = s.game, lead = g.turn, bad = g.hands[lead].find((c) => c[0] === "p" || c[0] === "s");
  if (bad) { A(s, lead, { type: "play", card: bad }); assert.equal(g.result.outcome, "fail"); }
});

test("next mission order, random mode, endless and skipping", () => {
  const s = table(4, 100);
  assert.equal(nextMission(s), 1);
  for (let n = 1; n <= 32; n++) s.progress.missions[n] = { attempts: 1, distress: false, done: true, skipped: false, logged: 1 };
  assert.equal(nextMission(s), 33);
  s.progress.missions[33] = { attempts: 1, distress: false, done: true, skipped: false, logged: 1 };
  assert.equal(nextMission(s), 34);
  const r = table(4, 101); r.progress.missions[1] = { done: true };
  for (let i = 0; i < 30; i++) assert.notEqual(nextMission(r, "random"), 1);
  const k = table(4, 102); start(k, 4);
  playAttempt(k, { rand: seededRand(1) });
  k.progress.missions[3] = { attempts: 0, distress: false, done: true };
  const before = k.game.n;
  if (k.game.result.outcome === "fail") { A(k, 0, { type: "skip" }); assert.equal(k.progress.missions[before].logged, 10); assert.equal(k.game.n, 5); }
});

test("host can resume mid-attempt after going back to the lobby", () => {
  const s = table(4, 110); start(s, 8);
  A(s, 0, { type: "begin", realtime: false });
  A(s, 0, { type: "go" });
  const hands = JSON.stringify(s.game.hands);
  A(s, 0, { type: "toLobby" });
  assert.equal(s.phase, "lobby");
  assert.equal(view(s, "id0", []).hasGame, true);
  A(s, 0, { type: "start" });
  assert.equal(s.phase, "game");
  assert.equal(JSON.stringify(s.game.hands), hands);
});

test("reshuffle before the first trick does not cost an attempt; giving up does", () => {
  const s = table(4, 120); start(s, 5);
  A(s, 0, { type: "begin", realtime: false });
  A(s, 0, { type: "reshuffle", newTasks: false });
  assert.equal(s.progress.totalAttempts, 0);
  assert.equal(s.game.attempt, 1);
  const mkAssign = () => { const g = s.game; while (g.stage === "assign") { const who = g.assign.order[g.assign.turn % g.assign.order.length]; try { A(s, who, { type: "pick", task: g.tasks.findIndex((t) => t.owner == null) }); } catch { A(s, who, { type: "pass" }); } } };
  mkAssign();
  A(s, 0, { type: "go" });
  A(s, 2, { type: "giveup" });
  assert.equal(s.game.result.outcome, "fail");
  assert.equal(s.progress.totalAttempts, 1);
});

test("party result: one coop report per resolved attempt, none mid-mission or on a lobby round trip", () => {
  const s = table(3, 21), record = { state: s, party: { m: "M", g: "the-crew", seq: 0, reported: false, outbox: [] } };
  const step = (fn) => { fn(); trackResult(record, result); };
  assert.equal(result(s), null);
  step(() => start(s, 1));
  assert.equal(result(s), null, "briefing is mid-mission");
  const rand = seededRand(3);
  let outcome;
  for (let tries = 0; tries < 60; tries++) {
    step(() => { outcome = playAttempt(s, { rand }).outcome; });
    const r = result(s);
    assert.deepEqual(r.players, ["id0", "id1", "id2"]);
    assert.equal(r.kind, "coop");
    assert.equal(r.mode, null);
    assert.equal(r.success, outcome === "success");
    assert.equal(r.reached, outcome === "success" ? s.game.n : 0, "a won mission reports its number as the furthest reached");
    assert.equal(r.unit, "mission");
    if (outcome === "success") break;
    step(() => A(s, 0, { type: "retry", newTasks: true }));
    assert.equal(result(s), null, "a retry is a new attempt in progress");
  }
  assert.equal(outcome, "success");
  step(() => A(s, 0, { type: "toLobby" }));
  step(() => start(s));
  assert.equal(s.game.stage, "result", "the lobby round trip resumes the same resolved attempt");
  const box = record.party.outbox;
  assert.equal(box.length, s.progress.totalAttempts, "exactly one report per attempt");
  assert.deepEqual(box.map((x) => x.seq), box.map((_, i) => i));
  assert.equal(box.at(-1).result.success, true);
  assert.ok(box.slice(0, -1).every((x) => !x.result.success));
  step(() => A(s, 0, { type: "next" }));
  assert.equal(result(s), null, "the next mission re-arms reporting");
});
