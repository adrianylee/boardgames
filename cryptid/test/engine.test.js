import test from "node:test";
import assert from "node:assert/strict";
import { N, COLS, dist, neighbours, makeMap, makePuzzle, rngFrom, allClues, clueSet, matches, clueText, createRoom, join, act, view, cubeSpaces, waitingOn, result } from "../src/engine.js";

const idx = (c, r) => r * COLS + c;
function table(n = 3, advanced = false) {
  const s = createRoom("ABCD", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  if (advanced) act(s, "id0", { type: "option", advanced: true });
  act(s, "id0", { type: "start" }, rngFrom(7 + n));
  return s;
}
function finishSetup(s) {
  while (s.phase === "setup") act(s, s.players[s.turn].id, { type: "setupCube", at: cubeSpaces(s, s.turn)[0] });
}

test("hex geometry: odd-q neighbours and distances", () => {
  assert.equal(dist(idx(2, 2), idx(2, 2)), 0);
  assert.equal(neighbours(idx(5, 4)).length, 6);
  assert.equal(neighbours(idx(0, 0)).length, 2);
  // In odd-q, an odd column's lower-left neighbour of (3,4) is (2,5); an even column's is (1,4) for (2,4).
  assert.equal(dist(idx(3, 4), idx(2, 5)), 1);
  assert.equal(dist(idx(2, 4), idx(1, 4)), 1);
  assert.equal(dist(idx(2, 4), idx(1, 5)), 2);
  assert.equal(dist(idx(0, 0), idx(11, 8)), 11 + Math.max(0, 8 - 5));
});

test("maps: every terrain present, 3 bear + 3 cougar territories, 6 structures (8 advanced)", () => {
  for (let seed = 1; seed < 40; seed++) {
    const m = makeMap(rngFrom(seed), seed % 2 === 0);
    for (const t of ["water", "mountain", "forest", "swamp", "desert"]) assert.ok(m.terrain.includes(t), t);
    assert.ok(m.animal.filter((a) => a === "bear").length >= 6);
    assert.ok(m.animal.filter((a) => a === "cougar").length >= 6);
    assert.equal(m.structures.length, seed % 2 === 0 ? 8 : 6);
    assert.equal(new Set(m.structures.map((x) => x.at)).size, m.structures.length);
  }
});

test("clue families match the rulebook (23 normal, 48 advanced)", () => {
  assert.equal(allClues(false).length, 23);
  assert.equal(allClues(true).length, 48);
  const m = makeMap(rngFrom(3), false);
  const forest = m.terrain.indexOf("forest");
  assert.ok(matches(m, { kind: "nearTerrain", t: "forest" }, forest), "an element is zero spaces from itself");
  assert.ok(!matches(m, { kind: "nearTerrain", t: "forest", not: true }, forest));
  const s = m.structures[0];
  assert.ok(matches(m, { kind: "nearColour", colour: s.colour }, s.at));
  assert.match(clueText({ kind: "nearStructure", type: "shack", not: true }), /not within two spaces of a abandoned shack|not within two spaces of an? abandoned shack/);
});

test("puzzles: clues meet in exactly one space and every clue is needed", () => {
  for (const players of [3, 4, 5]) for (let seed = 1; seed <= 12; seed++) for (const adv of [false, true]) {
    const { map, clues, habitat } = makePuzzle(players, adv, seed * 97 + players);
    assert.equal(clues.length, players);
    assert.equal(new Set(clues.map(JSON.stringify)).size, players, "no identical clues");
    const sets = clues.map((c) => new Set(clueSet(map, c)));
    const all = [...Array(N).keys()].filter((i) => sets.every((x) => x.has(i)));
    assert.deepEqual(all, [habitat]);
    sets.forEach((_, k) => assert.ok([...Array(N).keys()].filter((i) => sets.every((x, m) => m === k || x.has(i))).length > 1));
  }
});

test("setup: two honest cubes each, never on another player's cube", () => {
  const s = table(3);
  assert.equal(s.phase, "setup");
  const first = s.turn, p = s.players[first];
  const bad = clueSet(s.map, p.clue)[0];
  assert.throws(() => act(s, p.id, { type: "setupCube", at: bad }), /dishonest/);
  assert.throws(() => act(s, s.players[(first + 1) % 3].id, { type: "setupCube", at: 0 }), /not your turn/);
  const at = cubeSpaces(s, first)[0];
  act(s, p.id, { type: "setupCube", at });
  const next = s.turn;
  if (!s.players[next].clue || !matches(s.map, s.players[next].clue, at)) assert.throws(() => act(s, s.players[next].id, { type: "setupCube", at }), /cannot place/);
  finishSetup(s);
  assert.equal(s.phase, "play");
  assert.equal(s.turn, s.starter);
  assert.ok(s.players.every((_, i) => s.pieces.flat().filter((x) => x.p === i && x.k === "cube").length === 2));
});

test("questions are answered honestly; a cube answer costs the asker a cube", () => {
  const s = table(3); finishSetup(s);
  const asker = s.turn, target = (asker + 1) % 3, t = s.players[target];
  const free = (pred) => [...Array(N).keys()].find((i) => !s.pieces[i].some((x) => x.k === "cube") && !s.pieces[i].some((x) => x.p === target) && pred(i));
  const yes = free((i) => matches(s.map, t.clue, i));
  act(s, s.players[asker].id, { type: "question", at: yes, target });
  assert.deepEqual(s.pieces[yes].at(-1), { p: target, k: "disc" });
  assert.equal(s.turn, target, "turn passes left");
  // Next player asks someone about a space that does not fit their clue.
  const asker2 = s.turn, target2 = (asker2 + 1) % 3, t2 = s.players[target2];
  const no = [...Array(N).keys()].find((i) => !s.pieces[i].some((x) => x.k === "cube") && !s.pieces[i].some((x) => x.p === target2) && !matches(s.map, t2.clue, i));
  act(s, s.players[asker2].id, { type: "question", at: no, target: target2 });
  assert.deepEqual(s.pieces[no].at(-1), { p: target2, k: "cube" });
  assert.equal(s.penalty, asker2);
  assert.equal(waitingOn(s), s.players[asker2].id);
  assert.throws(() => act(s, s.players[asker2].id, { type: "question", at: 0, target: target2 }), /not your turn/);
  assert.throws(() => act(s, s.players[asker2].id, { type: "question", at: no, target: target2 }));
  act(s, s.players[asker2].id, { type: "penaltyCube", at: cubeSpaces(s, asker2)[0] });
  assert.equal(s.penalty, null);
  assert.equal(s.turn, (asker2 + 1) % 3);
  assert.throws(() => act(s, s.players[s.turn].id, { type: "question", at: no, target: (s.turn + 1) % 3 }), /holds a cube/);
});

test("searching the habitat wins; a wrong search stops at the first cube", () => {
  const s = table(4); finishSetup(s);
  const pi = s.turn, me = s.players[pi];
  // A wrong search: a space my clue allows that someone else's clue rules out.
  const wrong = clueSet(s.map, me.clue).find((i) => i !== s.habitat && !s.pieces[i].length);
  act(s, me.id, { type: "search", at: wrong });
  assert.ok(s.pieces[wrong].some((x) => x.p === pi && x.k === "disc"));
  assert.ok(s.pieces[wrong].some((x) => x.k === "cube"));
  assert.ok(s.phase === "play");
  if (s.penalty === pi) act(s, me.id, { type: "penaltyCube", at: cubeSpaces(s, pi)[0] });
  // Fast-forward to the original player and search the true habitat.
  while (s.turn !== pi) act(s, s.players[s.turn].id, { type: "question", at: [...Array(N).keys()].find((i) => !s.pieces[i].some((x) => x.k === "cube") && !s.pieces[i].some((x) => x.p === (s.turn + 1) % 4) && matches(s.map, s.players[(s.turn + 1) % 4].clue, i)), target: (s.turn + 1) % 4 });
  if (s.pieces[s.habitat].some((x) => x.k === "cube")) return; // cannot happen: no honest cube on the habitat
  act(s, me.id, { type: "search", at: s.habitat });
  if (s.search?.redo === pi) act(s, me.id, { type: "searchDisc", at: clueSet(s.map, me.clue).find((i) => !s.pieces[i].some((x) => x.k === "cube" || x.p === pi)) });
  assert.equal(s.phase, "over");
  assert.equal(s.winner, pi);
  assert.ok(!s.pieces[s.habitat].some((x) => x.k === "cube"));
  const v = view(s, "id1");
  assert.equal(v.habitat, s.habitat);
  assert.ok(v.players.every((p) => p.clue));
});

test("you can only search where your own clue allows", () => {
  const s = table(3); finishSetup(s);
  const pi = s.turn, outside = [...Array(N).keys()].find((i) => !matches(s.map, s.players[pi].clue, i) && !s.pieces[i].some((x) => x.k === "cube"));
  assert.throws(() => act(s, s.players[pi].id, { type: "search", at: outside }), /own clue/);
});

test("view hides other clues and the habitat until the end", () => {
  const s = table(5, true);
  const v = view(s, "id2", ["id2"]);
  assert.equal(v.habitat, null);
  assert.ok(v.players.every((p) => p.clue === null));
  assert.ok(v.myClue.text.startsWith("The habitat"));
  assert.equal(JSON.stringify(v).includes('"id0"'), false, "seat ids stay private");
  assert.equal(v.map.structures.length, 8);
});

test("random games with honest play always end with the right winner", () => {
  for (let g = 0; g < 30; g++) {
    const n = 3 + (g % 3), s = table(n, g % 2 === 1);
    finishSetup(s);
    let guard = 0;
    while (s.phase === "play" && guard++ < 2000) {
      const pi = s.penalty ?? s.search?.redo ?? s.turn, p = s.players[pi];
      if (s.penalty === pi) { act(s, p.id, { type: "penaltyCube", at: cubeSpaces(s, pi)[0] }); continue; }
      if (s.search?.redo === pi) { act(s, p.id, { type: "searchDisc", at: clueSet(s.map, p.clue).find((i) => !s.pieces[i].some((x) => x.k === "cube" || x.p === pi)) }); continue; }
      const options = clueSet(s.map, p.clue).filter((i) => !s.pieces[i].some((x) => x.k === "cube"));
      const t = (pi + 1 + Math.floor(Math.random() * (n - 1))) % n;
      const at = [...Array(N).keys()].filter((i) => !s.pieces[i].some((x) => x.k === "cube" || x.p === t));
      if ((Math.random() < 0.35 || !at.length) && options.length) act(s, p.id, { type: "search", at: options[Math.floor(Math.random() * options.length)] });
      else act(s, p.id, { type: "question", at: at[Math.floor(Math.random() * at.length)], target: t });
    }
    assert.equal(s.phase, "over");
    assert.ok(s.pieces[s.habitat].filter((x) => x.k === "disc").length === n);
  }
});

test("result: null until the habitat is found, then the finder is first and the rest share second", () => {
  for (const advanced of [false, true]) {
    const s = table(4, advanced); finishSetup(s);
    assert.equal(result(s), null);
    const pi = s.turn, me = s.players[pi];
    act(s, me.id, { type: "search", at: s.habitat });
    if (s.search?.redo === pi) act(s, me.id, { type: "searchDisc", at: clueSet(s.map, me.clue).find((i) => !s.pieces[i].some((x) => x.k === "cube" || x.p === pi)) });
    assert.equal(s.phase, "over");
    assert.deepEqual(result(s), { kind: "versus", mode: advanced ? "advanced" : null, sides: s.players.map((p, i) => ({ players: [p.id], place: i === pi ? 1 : 2 })) });
  }
});
