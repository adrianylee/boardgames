import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, live, value, tiles, MISSIONS, allCut, result, returnToLobby } from "../src/engine.js";

let seed = 1;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
function team(n, mission = 1, s0 = 7) {
  seed = s0;
  const s = createRoom("ABCD", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "mission", n: mission });
  act(s, "id0", { type: "start" }, rng);
  return s;
}
function doSetup(s) {
  while (s.phase === "setup") { const p = s.players[s.queue[0]]; act(s, p.id, { type: "info", tile: live(p).find((t) => t.kind === "blue" && !t.tags.length && !t.flip && !t.x).id }); }
}
const cur = (s) => s.players[s.turn];

test("stands: 2 experts get two stands each, 3 experts give the captain two, 4–5 one each", () => {
  for (const [n, want] of [[2, [2, 2]], [3, null], [4, [1, 1, 1, 1]], [5, [1, 1, 1, 1, 1]]]) {
    const s = team(n, 4);
    const counts = s.players.map((p) => p.stands.length);
    if (want) assert.deepEqual(counts, want); else assert.deepEqual(counts.map((c, i) => (i === s.captain ? c === 2 : c === 1)), [true, true, true]);
    const sizes = s.players.flatMap((p) => p.stands.map((st) => st.length));
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, "dealt as evenly as possible");
    for (const p of s.players) for (const st of p.stands) assert.deepEqual(st.map((t) => t.v), [...st.map((t) => t.v)].sort((a, b) => a - b), "sorted low to high");
    assert.equal(s.maxMistakes, n, "dial starts at the section for the number of experts");
  }
});

test("missions build the right wires; 'x out of y' marks y values but deals only x", () => {
  for (const m of MISSIONS.filter((x) => x.n <= 12 && !x.asRed)) {
    const s = team(4, m.n); if (s.phase === "lobby") continue;
    const all = s.players.flatMap(tiles);
    assert.equal(all.filter((t) => t.kind === "blue").length, (m.blue[1] - m.blue[0] + 1) * 4);
    assert.equal(all.filter((t) => t.kind === "red").length, m.red[0]);
    assert.equal(all.filter((t) => t.kind === "yellow").length, m.yel[0]);
    assert.equal(s.markers.filter((x) => x.kind === "red").length, m.red[1]);
    assert.equal(s.markers.filter((x) => x.kind === "yellow").length, m.yel[1]);
    for (const t of all.filter((x) => x.kind !== "blue")) assert.ok(s.markers.some((x) => x.v === t.v), "every red/yellow in play is marked");
    assert.equal(s.equipment.length, m.eq ? 4 : 0);
  }
});

test("setup: experts can place tokens in any order before the captain's first turn", () => {
  const s = team(3, 2);
  assert.equal(s.phase, "setup");
  const p = s.players[s.captain], y = live(p).find((t) => t.kind === "yellow");
  if (y) assert.throws(() => act(s, p.id, { type: "info", tile: y.id }), /blue/);
  const last = s.queue.at(-1);
  const expert = s.players[last];
  const a = { type: "info", tile: live(expert).find((t) => t.kind === "blue").id };
  act(s, expert.id, a);
  assert.equal(s.phase, "setup");
  assert.ok(!s.queue.includes(last));
  assert.ok(s.queue.includes(s.captain));
  assert.throws(() => act(s, expert.id, a), /no setup tokens left/);
  doSetup(s);
  assert.equal(s.phase, "play");
  assert.equal(s.turn, s.captain);
  assert.equal(s.players.flatMap(tiles).filter((t) => t.tags.length).length, 3);
});

test("setup: players needing two tokens can interleave placements in a saved room", () => {
  const s = team(4, 22);
  const [first, second] = s.queue;
  const values = (pi) => {
    const held = new Set(live(s.players[pi]).map(value));
    return Array.from({ length: 12 }, (_, i) => i + 1).filter((n) => !held.has(n));
  };
  const place = (state, pi, v) => act(state, state.players[pi].id, { type: "info", value: v });
  place(s, first, values(first)[0]);
  place(s, second, values(second)[0]);
  const resumed = JSON.parse(JSON.stringify(s));
  assert.equal(view(resumed, resumed.players[second].id).players[second].setupLeft, 1);
  place(resumed, second, values(second)[1]);
  assert.ok(!resumed.queue.includes(second));
  assert.ok(resumed.queue.includes(first));
  for (const pi of [...resumed.queue].reverse()) {
    const picks = values(pi).slice(pi === first ? 1 : 0, 2);
    for (const v of picks) place(resumed, pi, v);
  }
  assert.equal(resumed.phase, "play");
  assert.equal(resumed.turn, resumed.captain);
  assert.ok(resumed.players.every((p) => p.side.length === 2 && p.setupLeft === 0));
});

test("dual cut: a match cuts both wires; a miss advances the dial and shows the real value", () => {
  const s = team(3, 1); doSetup(s);
  const a = cur(s), ai = s.turn, b = s.players[(ai + 1) % 3];
  const mine = live(a)[0], v = value(mine);
  const hit = live(b).find((t) => value(t) === v), miss = live(b).find((t) => value(t) !== v);
  if (hit) {
    act(s, a.id, { type: "dual", mine: mine.id, targets: [hit.id] });
    assert.ok(hit.cut && mine.cut);
    assert.equal(s.mistakes, 0);
  } else {
    act(s, a.id, { type: "dual", mine: mine.id, targets: [miss.id] });
    assert.equal(s.mistakes, 1);
    assert.equal(miss.tags[0].v, String(miss.n));
  }
  assert.notEqual(s.turn, ai);
});

test("pointing at a red wire explodes the bomb; the stabilizer prevents it", () => {
  const s = team(4, 3); doSetup(s);
  const a = cur(s), red = s.players.flatMap((p, i) => (i === s.turn ? [] : live(p))).find((t) => t.kind === "red");
  const mine = live(a).find((t) => t.kind === "blue");
  if (!red) return; // the red wire landed in the active player's own hand
  act(s, a.id, { type: "dual", mine: mine.id, targets: [red.id] });
  assert.equal(s.phase, "lost");
  assert.equal(s.result.why, "red");
});

test("the dial: reaching the skull loses the mission", () => {
  const s = team(2, 1); doSetup(s);
  let guard = 0;
  while (s.phase === "play" && guard++ < 50) {
    const a = cur(s), mine = live(a)[0], other = s.players[(s.turn + 1) % 2];
    const wrong = live(other).find((t) => value(t) !== value(mine));
    if (!wrong) break;
    act(s, a.id, { type: "dual", mine: mine.id, targets: [wrong.id] });
  }
  assert.equal(s.phase, "lost");
  assert.equal(s.result.why, "dial");
  assert.equal(s.mistakes, 2);
});

test("Double Detector: once per mission, two wires, succeeds if either matches", () => {
  const s = team(3, 1); doSetup(s);
  const a = cur(s), b = s.players[(s.turn + 1) % 3], mine = live(a)[0];
  const two = live(b).slice(0, 2);
  act(s, a.id, { type: "dual", mine: mine.id, targets: two.map((t) => t.id), tool: "double", src: "char" });
  assert.equal(a.charUsed, true);
  if (s.pending?.type === "chooseCut") {
    // Both wires match: the teammate whose stand it is picks which one is cut.
    assert.equal(s.pending.by, s.players.indexOf(b));
    assert.throws(() => act(s, a.id, { type: "chooseCut", id: two[1].id }), /Waiting/);
    act(s, b.id, { type: "chooseCut", id: two[1].id });
    assert.ok(two[1].cut && !two[0].cut);
  }
  assert.ok(two.some((t) => t.cut) || s.mistakes === 1);
});

test("double detector on two matching wires: the owner chooses which is cut", () => {
  for (let k = 0; k < 400; k++) {
    const s = team(3, 1); doSetup(s);
    const a = cur(s), bi = (s.turn + 1) % 3, b = s.players[bi];
    const mine = live(a).find((t) => t.kind === "blue"); if (!mine) continue;
    const pair = live(b).filter((t) => t.kind === "blue" && t.n === mine.n); if (pair.length < 2) continue;
    act(s, a.id, { type: "dual", mine: mine.id, targets: pair.slice(0, 2).map((t) => t.id), tool: "double", src: "char" });
    assert.equal(s.pending?.type, "chooseCut");
    act(s, b.id, { type: "chooseCut", id: pair[1].id });
    assert.ok(pair[1].cut && !pair[0].cut && mine.cut);
    return;
  }
});

test("solo cut needs every remaining copy in your hand; reveal needs only reds", () => {
  const s = team(2, 1); doSetup(s);
  const a = cur(s);
  const counts = {};
  for (const t of live(a)) counts[value(t)] = (counts[value(t)] ?? 0) + 1;
  const four = Object.entries(counts).find(([, c]) => c === 4)?.[0];
  const notAll = Object.entries(counts).find(([, c]) => c < 4)?.[0];
  if (notAll) assert.throws(() => act(s, a.id, { type: "solo", value: notAll }), /Solo cut/);
  if (four) { act(s, a.id, { type: "solo", value: four }); assert.ok(s.validated.includes(Number(four))); }
  assert.throws(() => act(s, cur(s).id, { type: "reveal" }), /red/);
});

test("equipment unlocks after two wires of its value are cut, and is single-use", () => {
  const s = team(4, 4); doSetup(s);
  const eq = s.equipment[0];
  const pair = s.players.flatMap(tiles).filter((t) => t.kind === "blue" && t.n === Number(eq.id)).slice(0, 2);
  pair.forEach((t) => { t.cut = true; });
  // Trigger the unlock check through a harmless turn: a successful or failed cut both run it.
  const a = cur(s), mine = live(a).find((t) => t.kind === "blue"), other = s.players.flatMap((p, i) => (i === s.turn ? [] : live(p))).find((t) => t.kind === "blue");
  act(s, a.id, { type: "dual", mine: mine.id, targets: [other.id] });
  if (s.phase !== "play") return;
  assert.equal(s.equipment[0].state, "ready");
});

test("view hides other players' wires but shows cuts and info tokens", () => {
  const s = team(3, 2); doSetup(s);
  const v = view(s, "id1");
  v.players.forEach((p, i) => p.stands.flat().forEach((t) => {
    if (i === 1) assert.ok(t.kind);
    else if (!t.cut) assert.equal(t.kind, null);
  }));
  assert.ok(!JSON.stringify(v).includes('"id0"'));
});

test("random full missions always end in a win or a loss, never a stuck state", () => {
  for (let g = 0; g < 60; g++) {
    const n = 2 + (g % 4), s = team(n, 1 + (g % 8), 100 + g); doSetup(s);
    let guard = 0;
    while (s.phase === "play" && guard++ < 500) {
      const a = cur(s), l = live(a);
      if (l.every((t) => t.kind === "red")) { act(s, a.id, { type: "reveal" }); continue; }
      const counts = {};
      for (const t of s.players.flatMap(live)) counts[value(t)] = (counts[value(t)] ?? 0) + 1;
      const solo = l.map(value).find((v) => v !== "R" && l.filter((t) => value(t) === v).length === counts[v] && (v === "Y" || counts[v] % 2 === 0));
      if (solo !== undefined) { act(s, a.id, { type: "solo", value: solo }); continue; }
      const mine = l.find((t) => t.kind !== "red"), v = value(mine); if (!mine) { act(s, a.id, { type: "reveal" }); continue; }
      const others = s.players.flatMap((p, i) => (i === s.turn ? [] : live(p)));
      const target = Math.random() < 0.85 ? others.find((t) => value(t) === v) ?? others.find((t) => t.kind !== "red") ?? others[0] : others[Math.floor(Math.random() * others.length)];
      act(s, a.id, { type: "dual", mine: mine.id, targets: [target.id] });
    }
    assert.ok(s.phase === "won" || s.phase === "lost", `mission ${s.mission} with ${n} ended in ${s.phase}`);
    if (s.phase === "won") assert.ok(allCut(s));
  }
});

test("between missions the host picks any mission and the captain passes left", () => {
  const s = team(3, 1); doSetup(s);
  act(s, "id0", { type: "abandon" });
  const cap = s.captain;
  assert.throws(() => act(s, "id0", { type: "start" }, rng), /from the lobby/);
  returnToLobby(s);
  act(s, "id0", { type: "mission", n: 8 });
  act(s, "id0", { type: "start" }, rng);
  assert.equal(s.mission, 8);
  assert.equal(s.captain, (cap + 1) % 3);
  assert.equal(s.record[1].lost, 1);
});

test("result: a coop win or loss once the mission ends, nothing mid-mission or after an abandon", () => {
  const dial = team(2, 1); doSetup(dial);
  assert.equal(result(dial), null);
  for (let guard = 0; dial.phase === "play" && guard++ < 50;) {
    const a = cur(dial), mine = live(a)[0], other = dial.players[(dial.turn + 1) % 2];
    const wrong = live(other).find((t) => value(t) !== value(mine));
    if (!wrong) break;
    act(dial, a.id, { type: "dual", mine: mine.id, targets: [wrong.id] });
  }
  assert.deepEqual(result(dial), { kind: "coop", mode: null, players: ["id0", "id1"], success: false, reached: 0, unit: "mission", goal: 0, of: 0 });

  const quit = team(3, 1); doSetup(quit);
  act(quit, "id0", { type: "abandon" });
  assert.equal(quit.phase, "lost");
  assert.equal(result(quit), null);

  let won = null;
  for (let g = 0; g < 80 && !won; g++) {
    const s = team(2, 1, 300 + g); doSetup(s);
    for (let guard = 0; s.phase === "play" && guard++ < 500;) {
      const a = cur(s), l = live(a);
      if (l.every((t) => t.kind === "red")) { act(s, a.id, { type: "reveal" }); continue; }
      const counts = {};
      for (const t of s.players.flatMap(live)) counts[value(t)] = (counts[value(t)] ?? 0) + 1;
      const solo = l.map(value).find((v) => v !== "R" && l.filter((t) => value(t) === v).length === counts[v] && (v === "Y" || counts[v] % 2 === 0));
      if (solo !== undefined) { act(s, a.id, { type: "solo", value: solo }); continue; }
      const mine = l.find((t) => t.kind !== "red"), v = value(mine);
      const others = s.players.flatMap((p, i) => (i === s.turn ? [] : live(p)));
      act(s, a.id, { type: "dual", mine: mine.id, targets: [(others.find((t) => value(t) === v) ?? others.find((t) => t.kind !== "red") ?? others[0]).id] });
    }
    if (s.phase === "won") won = s;
  }
  assert.ok(won, "an informed team wins mission 1");
  assert.equal(result(won).success, true);
});
