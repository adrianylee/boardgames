// Cryptid — authoritative rules engine. Pure functions over plain JSON.
//
// The map is an original procedurally generated 12 x 9 hex board (the published map tiles are not
// reproduced). Clues follow the rulebook's six families, and the server answers every question and
// search honestly from each player's clue, so players only choose where their *voluntary* cubes go.
export const COLS = 12, ROWS = 9, N = COLS * ROWS;
export const TERRAINS = ["water", "mountain", "forest", "swamp", "desert"];
export const SEATS = ["#c0392b", "#2f7d4f", "#2f63b8", "#d58a1b", "#7a4fa3"];
const fail = (m) => { throw Error(m); };

// ---------- geometry (odd-q offset: odd columns sit half a hex lower) ----------
export const col = (i) => i % COLS, row = (i) => Math.floor(i / COLS);
function cube(i) { const c = col(i), r = row(i), z = r - (c - (c & 1)) / 2; return [c, z, -c - z]; }
export function dist(a, b) { const [x1, y1, z1] = cube(a), [x2, y2, z2] = cube(b); return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2), Math.abs(z1 - z2)); }
export function neighbours(i) { const out = []; for (let j = 0; j < N; j++) if (j !== i && dist(i, j) === 1) out.push(j); return out; }

// ---------- random ----------
export function rngFrom(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2 ** 32; };
}
const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- map ----------
export function makeMap(rng, advanced) {
  // Terrain: blobs grown from scattered seeds, every terrain at least three times.
  const seeds = shuffle([...Array(N).keys()], rng).slice(0, 17);
  const kinds = shuffle([...TERRAINS, ...TERRAINS, ...TERRAINS, ...Array.from({ length: 2 }, () => pick(TERRAINS, rng))], rng);
  const terrain = Array.from({ length: N }, (_, i) => {
    let best = 0, bd = Infinity;
    seeds.forEach((s, k) => { const d = dist(i, s) + rng() * 1.3; if (d < bd) { bd = d; best = k; } });
    return kinds[best];
  });
  // Animal territories: three bear and three cougar areas of 2–3 hexes, kept apart.
  const animal = Array(N).fill(null), taken = new Set();
  for (const kind of ["bear", "bear", "bear", "cougar", "cougar", "cougar"]) {
    for (let tries = 0; tries < 500; tries++) {
      const start = Math.floor(rng() * N);
      if ([...taken].some((t) => dist(t, start) < 3)) continue;
      const area = [start], size = 2 + Math.floor(rng() * 2);
      while (area.length < size) {
        const next = shuffle(neighbours(pick(area, rng)), rng).find((j) => !area.includes(j) && ![...taken].some((t) => dist(t, j) < 2));
        if (next == null) break;
        area.push(next);
      }
      if (area.length < 2) continue;
      for (const a of area) { animal[a] = kind; taken.add(a); }
      break;
    }
  }
  // Structures: a standing stone and an abandoned shack in each colour.
  const colours = advanced ? ["white", "green", "blue", "black"] : ["white", "green", "blue"];
  const structures = [];
  for (const type of ["stone", "shack"]) for (const colour of colours) {
    for (let tries = 0; tries < 500; tries++) {
      const at = Math.floor(rng() * N);
      if (structures.some((s) => dist(s.at, at) < 2)) continue;
      structures.push({ at, type, colour });
      break;
    }
  }
  return { terrain, animal, structures };
}

// ---------- clues ----------
const PAIRS = [];
for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) PAIRS.push([TERRAINS[a], TERRAINS[b]]);
export function allClues(advanced) {
  const base = [
    ...PAIRS.map(([a, b]) => ({ kind: "terrain2", a, b })),
    ...TERRAINS.map((t) => ({ kind: "nearTerrain", t })),
    { kind: "nearAnimal" },
    { kind: "nearStructure", type: "stone" }, { kind: "nearStructure", type: "shack" },
    { kind: "nearAnimalType", animal: "bear" }, { kind: "nearAnimalType", animal: "cougar" },
    ...(advanced ? ["white", "green", "blue", "black"] : ["white", "green", "blue"]).map((colour) => ({ kind: "nearColour", colour })),
  ];
  return advanced ? [...base, ...base.map((c) => ({ ...c, not: true }))] : base;
}
export function clueKey(c) { return JSON.stringify(c); }
export function matches(map, c, i) {
  let ok;
  switch (c.kind) {
    case "terrain2": ok = map.terrain[i] === c.a || map.terrain[i] === c.b; break;
    case "nearTerrain": ok = map.terrain.some((t, j) => t === c.t && dist(i, j) <= 1); break;
    case "nearAnimal": ok = map.animal.some((a, j) => a && dist(i, j) <= 1); break;
    case "nearStructure": ok = map.structures.some((s) => s.type === c.type && dist(i, s.at) <= 2); break;
    case "nearAnimalType": ok = map.animal.some((a, j) => a === c.animal && dist(i, j) <= 2); break;
    case "nearColour": ok = map.structures.some((s) => s.colour === c.colour && dist(i, s.at) <= 3); break;
    default: ok = false;
  }
  return c.not ? !ok : ok;
}
export function clueText(c) {
  const not = c.not ? "not " : "";
  const T = { water: "water", mountain: "mountains", forest: "forest", swamp: "swamp", desert: "desert" };
  switch (c.kind) {
    case "terrain2": return c.not ? `The habitat is not on ${T[c.a]} or ${T[c.b]}.` : `The habitat is on ${T[c.a]} or ${T[c.b]}.`;
    case "nearTerrain": return `The habitat is ${not}within one space of ${T[c.t]}.`;
    case "nearAnimal": return `The habitat is ${not}within one space of either animal territory.`;
    case "nearStructure": return `The habitat is ${not}within two spaces of ${c.type === "stone" ? "a standing stone" : "an abandoned shack"}.`;
    case "nearAnimalType": return `The habitat is ${not}within two spaces of ${c.animal} territory.`;
    case "nearColour": return `The habitat is ${not}within three spaces of a ${c.colour} structure.`;
  }
  return "";
}
export const clueSet = (map, c) => { const s = []; for (let i = 0; i < N; i++) if (matches(map, c, i)) s.push(i); return s; };

// A puzzle: one clue per player whose sets meet in exactly one space, every clue needed.
export function makePuzzle(players, advanced, seed) {
  const rng = rngFrom(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const map = makeMap(rng, advanced);
    const pool = allClues(advanced).map((c) => ({ c, set: new Set(clueSet(map, c)) })).filter(({ set }) => set.size >= 14 && set.size <= 84);
    for (let t = 0; t < 400; t++) {
      const chosen = shuffle([...pool], rng).slice(0, players);
      if (new Set(chosen.map((x) => x.c.kind + (x.c.not ? "!" : ""))).size < Math.min(players, 3)) continue;
      const meet = (list) => [...Array(N).keys()].filter((i) => list.every((x) => x.set.has(i)));
      const all = meet(chosen);
      if (all.length !== 1) continue;
      if (chosen.some((_, k) => meet(chosen.filter((__, m) => m !== k)).length < 2)) continue;
      return { map, clues: chosen.map((x) => x.c), habitat: all[0] };
    }
  }
  fail("Could not build a map. Please try again.");
}

// ---------- room ----------
export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", options: { advanced: false }, players: [{ id, name, color: SEATS[0], clue: null }],
    map: null, habitat: null, pieces: Array.from({ length: N }, () => []), turn: 0, starter: 0, setupLeft: 0,
    penalty: null, search: null, pawn: null, winner: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= 5) fail("This table is full (5 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push({ id, name, color: SEATS[s.players.length], clue: null });
}
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 120) s.events.splice(0, s.events.length - 120); };
const hasCube = (s, i) => s.pieces[i].some((p) => p.k === "cube");
const hasMine = (s, i, pi) => s.pieces[i].some((p) => p.p === pi);
const fits = (s, pi, i) => matches(s.map, s.players[pi].clue, i);

// Spaces where this player may legally put a voluntary cube.
export function cubeSpaces(s, pi) { const out = []; for (let i = 0; i < N; i++) if (!hasCube(s, i) && !hasMine(s, i, pi) && !fits(s, pi, i)) out.push(i); return out; }

export const waitingOn = (s) => {
  if (s.phase === "setup") return s.players[s.turn]?.id;
  if (s.phase === "play") return s.players[s.penalty ?? s.search?.redo ?? s.turn]?.id;
  return null;
};

function place(s, pi, i, k, why) {
  s.pieces[i].push({ p: pi, k });
  ev(s, { t: "piece", by: pi, at: i, k, why });
}
function nextTurn(s) { s.turn = (s.turn + 1) % s.players.length; s.pawn = null; ev(s, { t: "turn", by: s.turn }); }

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not seated at this table.");
  switch (a?.type) {
    case "option": {
      if (s.phase !== "lobby" || s.host !== id) fail("Only the host can change options.");
      s.options.advanced = !!a.advanced; return;
    }
    case "start": {
      if (s.host !== id) fail("Only the host can start.");
      if (s.phase !== "lobby") fail("The game has already started.");
      if (s.players.length < 3) fail("Cryptid needs 3 to 5 players.");
      const puzzle = makePuzzle(s.players.length, s.options.advanced, Math.floor(rng() * 2 ** 32));
      s.map = puzzle.map; s.habitat = puzzle.habitat;
      shuffle(puzzle.clues, rng).forEach((c, k) => { s.players[k].clue = c; });
      s.pieces = Array.from({ length: N }, () => []);
      s.starter = Math.floor(rng() * s.players.length); s.turn = s.starter;
      s.setupLeft = s.players.length * 2; s.phase = "setup"; s.penalty = null; s.search = null; s.pawn = null; s.winner = null;
      ev(s, { t: "start", by: s.starter });
      return;
    }
    case "setupCube": {
      if (s.phase !== "setup") fail("Setup is over.");
      if (pi !== s.turn) fail("It is not your turn to place a cube.");
      const i = Number(a.at);
      if (!cubeSpaces(s, pi).includes(i)) fail(fits(s, pi, i) ? "Your clue says the habitat could be there — a cube would be dishonest." : "You cannot place a cube there.");
      place(s, pi, i, "cube", "setup");
      s.setupLeft--;
      s.turn = (s.turn + 1) % s.players.length;
      if (!s.setupLeft) { s.phase = "play"; s.turn = s.starter; ev(s, { t: "turn", by: s.turn, first: true }); }
      return;
    }
    case "penaltyCube": {
      if (s.phase !== "play" || s.penalty !== pi) fail("You do not owe a cube.");
      const i = Number(a.at);
      if (!cubeSpaces(s, pi).includes(i)) fail(fits(s, pi, i) ? "Your clue says the habitat could be there — a cube would be dishonest." : "You cannot place a cube there.");
      place(s, pi, i, "cube", "penalty");
      s.penalty = null; s.search = null;
      return nextTurn(s);
    }
    case "question": {
      if (s.phase !== "play" || pi !== s.turn || s.penalty != null || s.search) fail("It is not your turn to question.");
      const i = Number(a.at), ti = Number(a.target);
      if (!(i >= 0 && i < N)) fail("Choose a space.");
      if (ti === pi || !s.players[ti]) fail("Choose another player to question.");
      if (hasCube(s, i)) fail("No one may interact with a space that holds a cube.");
      if (hasMine(s, i, ti)) fail(`${s.players[ti].name} already has a piece on that space.`);
      s.pawn = i;
      ev(s, { t: "question", by: pi, to: ti, at: i });
      const yes = fits(s, ti, i);
      place(s, ti, i, yes ? "disc" : "cube", "answer");
      if (!yes) { if (cubeSpaces(s, pi).length) { s.penalty = pi; ev(s, { t: "owe", by: pi }); return; } }
      return nextTurn(s);
    }
    case "search": {
      if (s.phase !== "play" || pi !== s.turn || s.penalty != null || s.search) fail("It is not your turn to search.");
      const i = Number(a.at);
      if (!(i >= 0 && i < N)) fail("Choose a space.");
      if (hasCube(s, i)) fail("No one may interact with a space that holds a cube.");
      if (!fits(s, pi, i)) fail("You can only search a space your own clue allows.");
      s.pawn = i;
      ev(s, { t: "search", by: pi, at: i });
      if (hasMine(s, i, pi)) {
        // Rulebook: put your disc on another space your clue allows instead. If there is none left
        // (the rulebook is silent here), the search simply goes on without the extra disc.
        const spare = [...Array(N).keys()].some((j) => fits(s, pi, j) && !hasCube(s, j) && !hasMine(s, j, pi));
        if (spare) { s.search = { at: i, redo: pi }; ev(s, { t: "redo", by: pi }); return; }
        return resolveSearch(s, pi, i);
      }
      place(s, pi, i, "disc", "search");
      return resolveSearch(s, pi, i);
    }
    case "searchDisc": {
      // You already had a disc on the searched space: put one on another space your clue allows.
      if (s.phase !== "play" || s.search?.redo !== pi) fail("Not now.");
      const j = Number(a.at);
      if (!(j >= 0 && j < N) || hasCube(s, j) || hasMine(s, j, pi) || !fits(s, pi, j)) fail("Choose another space your clue allows that has no cube and none of your pieces.");
      place(s, pi, j, "disc", "search");
      const at = s.search.at; s.search = { at };
      return resolveSearch(s, pi, at);
    }
    case "rematch": {
      if (s.phase !== "over" || s.host !== id) fail("Only the host can set up a new game.");
      Object.assign(s, { phase: "lobby", map: null, habitat: null, pieces: Array.from({ length: N }, () => []), penalty: null, search: null, pawn: null, winner: null });
      for (const q of s.players) q.clue = null;
      return;
    }
  }
  fail("Unknown action.");
}
function resolveSearch(s, pi, i) {
  const n = s.players.length;
  for (let k = 1; k < n; k++) {
    const qi = (pi + k) % n;
    if (hasMine(s, i, qi)) continue;
    const yes = fits(s, qi, i);
    place(s, qi, i, yes ? "disc" : "cube", "search");
    if (!yes) {
      s.search = null;
      if (cubeSpaces(s, pi).length) { s.penalty = pi; ev(s, { t: "owe", by: pi }); return; }
      return nextTurn(s);
    }
  }
  s.search = null; s.phase = "over"; s.winner = pi;
  ev(s, { t: "found", by: pi, at: i });
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), over = s.phase === "over";
  return {
    code: s.code, phase: s.phase, options: s.options, you, isHost: s.host === id, map: s.map, pieces: s.pieces,
    turn: s.turn, starter: s.starter, setupLeft: s.setupLeft, penalty: s.penalty, search: s.search, pawn: s.pawn,
    winner: s.winner, habitat: over ? s.habitat : null, seq: s.seq, events: s.events,
    myClue: you >= 0 && s.players[you].clue ? { ...s.players[you].clue, text: clueText(s.players[you].clue) } : null,
    mySpaces: you >= 0 && s.players[you].clue ? clueSet(s.map, s.players[you].clue) : [],
    myCubeSpaces: you >= 0 && s.map ? cubeSpaces(s, you) : [],
    players: s.players.map((p, i) => ({ name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host,
      clue: over && p.clue ? clueText(p.clue) : null,
      cubes: s.pieces.flat().filter((x) => x.p === i && x.k === "cube").length, discs: s.pieces.flat().filter((x) => x.p === i && x.k === "disc").length })),
  };
}

// Party stats: whoever found the habitat wins and everyone else shares 2nd. Advanced clues rank on their own board.
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "versus", mode: s.options.advanced ? "advanced" : null, sides: s.players.map((p, i) => ({ players: [p.id], place: i === s.winner ? 1 : 2 })) };
}
