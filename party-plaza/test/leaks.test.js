import test from "node:test";
import assert from "node:assert/strict";
import { REGISTRY } from "../public/shared/registry.js";
import { seededRng } from "../public/shared/geom.js";
import { encode } from "../src/protocol.js";
import { PING_GAP_MS, TICK_MS, dropLive, offerInput, pingLive, snapFor, startRound, stepLive } from "../src/match.js";

const TOLERANCE = 0.5;
const TICKS = 1500;
const SEEDS = [7, 11];

const isNumber = (v) => typeof v === "number" && Number.isFinite(v);

/**
 * Every numeric pair in a parsed payload that could be a coordinate: two numeric fields whose keys
 * differ only by an x for a y (x/y, gx/gy, ghostX/ghostY, xPos/yPos), and any two neighbouring
 * numbers in an array ([x, y] tuples and packed [x, y, x, y] lists).
 */
function* coordinatePairs(node) {
  if (Array.isArray(node)) {
    for (let i = 0; i + 1 < node.length; i++) if (isNumber(node[i]) && isNumber(node[i + 1])) yield [node[i], node[i + 1]];
    for (const child of node) yield* coordinatePairs(child);
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (!isNumber(value)) continue;
      for (let i = 0; i < key.length; i++) {
        if (key[i] !== "x" && key[i] !== "X") continue;
        const twin = key.slice(0, i) + (key[i] === "x" ? "y" : "Y") + key.slice(i + 1);
        if (isNumber(node[twin])) yield [value, node[twin]];
      }
    }
    for (const child of Object.values(node)) yield* coordinatePairs(child);
  }
}

/** The secrets a payload gives away: each one that some coordinate pair lands within TOLERANCE of on both axes. */
function locatedSecrets(payload, secrets) {
  if (!secrets.length) return [];
  const pairs = [...coordinatePairs(payload)];
  return secrets.filter((s) => pairs.some(([x, y]) => Math.abs(x - s.x) <= TOLERANCE && Math.abs(y - s.y) <= TOLERANCE));
}

/**
 * Plays one seeded round of random input through the server's own path (offerInput, stepLive,
 * snapFor, encode) and checks every viewer's bytes on every tick, the deciding tick included. When
 * a round is decided the next one starts. One crew seat is dropped partway and keeps watching from
 * the bench. A second bench seat watches from the start.
 */
function fuzzRound(game, crewCount, seed) {
  const rng = seededRng(seed * 1000 + crewCount);
  const roster = { special: "seat-s", crew: Array.from({ length: crewCount }, (_, i) => `seat-c${i}`) };
  const viewers = [roster.special, ...roster.crew, "seat-bench"];
  const settings = Object.fromEntries(game.settings.map((s) => [s.key, s.options[Math.floor(rng() * s.options.length)]]));
  const round = (n) => startRound({ game: game.slug, settings, roster, names: {}, round: n, rounds: 99, points: {}, seed });
  let rounds = 1, live = round(rounds);
  const drive = new Map(viewers.map((seat) => [seat, { axes: [{ x: 0, y: 0 }, { x: 0, y: 0 }], aim: 0, held: 0, taps: new Array(8).fill(0), until: 0 }]));
  const leaks = [];
  let secretsSeen = 0;
  for (let t = 0; t < TICKS; t++) {
    if (t === Math.floor(TICKS / 2) && roster.crew.length > 1) {
      const gone = roster.crew.pop();
      dropLive(live, gone);
    }
    for (const [seat, d] of drive) {
      if (t >= d.until) {
        const turn = () => ({ x: rng() * 2 - 1, y: rng() * 2 - 1 });
        d.axes = [turn(), turn()];
        d.held = Math.floor(rng() * 4);
        d.until = t + 1 + Math.floor(rng() * 40);
      }
      d.aim = rng() * Math.PI * 2 - Math.PI;
      for (let b = 0; b < 2; b++) if (rng() < 0.05) d.taps[b] += 1;
      offerInput(live, roster, seat, { seq: t + 1, axes: d.axes, aim: d.aim, held: d.held, taps: [...d.taps] });
      if (rng() < 0.02) pingLive(live, roster, seat, { zone: "z", x: rng() * 1600, y: rng() * 900 }, t * PING_GAP_MS);
    }
    const decided = stepLive(live, roster, false);
    for (const seat of viewers) {
      const payload = JSON.parse(encode(snapFor(live, roster, seat, t * TICK_MS)));
      const role = roster.special === seat ? "special" : roster.crew.includes(seat) ? "crew" : "bench";
      const secrets = game.secrets(live.sim, { seat, role });
      secretsSeen += secrets.length;
      for (const secret of locatedSecrets(payload, secrets)) leaks.push({ tick: t, seat, role, secret });
    }
    if (decided) live = round(++rounds);
  }
  return { leaks, secretsSeen };
}

test("the oracle finds a coordinate however the payload spells it", () => {
  const secret = [{ x: 120.2, y: 80.4 }];
  const spellings = [
    { ghost: { x: 120, y: 80 } },
    { ghost: { x: 120.2, y: 80.4, hp: 3 } },
    { entities: [{ id: 1, x: 5, y: 5 }, { id: 2, x: 120, y: 80 }] },
    { ghostX: 120, ghostY: 80 },
    { gx: 120.5, gy: 80.1 },
    { xPos: 120, yPos: 80 },
    { ghost: [120, 80] },
    { packed: [5, 5, 120, 80, 9] },
    { deep: { deeper: [{ at: { pos: { x: 120, y: 80 } } }] } },
  ];
  for (const payload of spellings) assert.deepEqual(locatedSecrets(payload, secret), secret, JSON.stringify(payload));
  const clean = [
    { ghost: { hp: 3 } },
    { ghost: { x: 121, y: 80 } },
    { ghost: { x: 120, y: 81 } },
    { x: 120, other: { y: 80 } },
    { proximity: 0.75, band: "near", zone: { id: "east", label: "East", color: "#fff" } },
    { tick: 120, serverMs: 80 },
  ];
  for (const payload of clean) assert.deepEqual(locatedSecrets(payload, secret), [], JSON.stringify(payload));
});

test("the fuzz catches a game whose view leaks, and one that leaks only to the bench", () => {
  const leaky = (leakTo) => ({
    slug: "leaky",
    roles: { special: { avatars: 1, buttons: [] }, crew: { buttons: [] } },
    settings: [],
    init: () => ({ hidden: { x: 100, y: 100 } }),
    step(sim, inputs) {
      const axis = inputs.get("seat-s").axes[0];
      sim.hidden.x += axis.x * 3;
      sim.hidden.y += axis.y * 3;
    },
    outcome: () => null,
    view: (sim, viewer) => (leakTo.includes(viewer.role) ? { trail: [{ x: Math.round(sim.hidden.x), y: Math.round(sim.hidden.y) }] } : {}),
    dropSeat() {},
    secrets: (sim, viewer) => (viewer.role === "special" ? [] : [sim.hidden]),
  });
  try {
    REGISTRY.leaky = leaky(["special", "crew", "bench"]);
    const everyone = fuzzRound(REGISTRY.leaky, 2, 7);
    assert.ok(everyone.leaks.some((l) => l.role === "crew") && everyone.leaks.some((l) => l.role === "bench"));
    assert.ok(everyone.leaks.every((l) => l.role !== "special"), "the special owns the secret");
    REGISTRY.leaky = leaky(["bench"]);
    const benchOnly = fuzzRound(REGISTRY.leaky, 2, 7);
    assert.ok(benchOnly.leaks.length > 0 && benchOnly.leaks.every((l) => l.role === "bench"));
    REGISTRY.leaky = leaky(["special"]);
    assert.deepEqual(fuzzRound(REGISTRY.leaky, 2, 7).leaks, []);
  } finally {
    delete REGISTRY.leaky;
  }
});

let secretsAcrossRegistry = 0;
for (const game of Object.values(REGISTRY)) {
  test(`${game.slug}: no viewer payload locates a secret`, () => {
    for (let crew = game.roles.crew.min; crew <= game.roles.crew.max; crew++) {
      for (const seed of SEEDS) {
        const { leaks, secretsSeen } = fuzzRound(game, crew, seed);
        secretsAcrossRegistry += secretsSeen;
        assert.deepEqual(leaks.slice(0, 3), [], `${game.slug} with ${crew} crew, seed ${seed}: ${leaks.length} leaking payloads`);
      }
    }
  });
}

test("the secrets oracle is not empty across the registry", () => {
  assert.ok(secretsAcrossRegistry > 0, "no registered game ever reported a secret, so the leak test proved nothing");
});
