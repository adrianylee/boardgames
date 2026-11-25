// Random play that hands out every Syndicate card and Legacy and tries their abilities with random inputs.
// Rule refusals are fine; any other exception (TypeError and friends) is a bug.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, autoMove, waitingOn } from "../src/engine.js";
import { SYNDICATES, LEGACIES, LEADERS, RESOURCES, AMBITIONS } from "../src/data.js";
import { NEW_ACTIONS } from "../src/game.js";

export const OK = {}, ERR = {};
function lcg(seed) { let x = seed >>> 0; return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32); }

function tryAct(s, id, a, bugs) {
  const c = structuredClone(s);
  try { act(c, id, a); const k = a.type + ":" + (a.card ?? a.via ?? a.action ?? ""); OK[k] = (OK[k] ?? 0) + 1; return c; } catch (e) {
    const k = a.type + ":" + (a.card ?? a.via ?? a.action ?? "") + " " + e.message; ERR[k] = (ERR[k] ?? 0) + 1;
    if (!(e instanceof Error) || e.constructor !== Error) bugs.push(`${e.constructor.name}: ${e.message} for ${JSON.stringify(a)}\n${e.stack.split("\n").slice(1, 4).join("\n")}`);
    return null;
  }
}

function randomAction(g, p, r) {
  const pick = (l) => l[Math.floor(r() * l.length)];
  const systems = Object.keys(g.map), P = g.players[p];
  const sys = pick(systems), b = pick(g.board[sys].buildings)?.id;
  const src = r() < 0.7 ? "pip" : r() < 0.5 ? "bonus" : { res: Math.floor(r() * 6), as: r() < 0.3 ? pick(RESOURCES) : undefined };
  const kinds = [
    () => ({ type: "use", card: pick([...P.cards, ...P.legacies]), sys, slot: Math.floor(r() * 4), from: Math.floor(r() * g.n), take: pick(g.players[Math.floor(r() * g.n)].cards), res: pick(RESOURCES), target: g.round?.lead?.card, cards: P.hand.slice(0, Math.floor(r() * 2)), ambition: pick(Object.keys(AMBITIONS)), release: Math.floor(r() * g.n), trophy: undefined, clear: r() < 0.5 }),
    () => ({ type: "act", src, action: pick(["tax", "build", "repair", "move", "battle", "secure", "influence"]), via: r() < 0.4 ? pick(Object.keys(NEW_ACTIONS)) : undefined, sys, building: r() < 0.2 ? "slot" : b, kind: pick(["city", "starport", "ship"]), from: sys, to: pick(g.map[sys].adj), groups: [{ path: [pick(g.map[sys].adj)], fresh: 1, damaged: 0 }], defender: Math.floor(r() * g.n), slot: Math.floor(r() * 4), slots: [0, 1], target: pick(g.map[sys].adj), release: [{ owner: Math.floor(r() * g.n), res: pick(RESOURCES) }], give: pick(RESOURCES), as: pick(RESOURCES), ruthless: r() < 0.5, mythic: r() < 0.3 ? 0 : undefined, ships: { [Math.floor(r() * g.n)]: [1, 0] } }),
    () => ({ type: "arm", src: { res: Math.floor(r() * 6) } }),
  ];
  return pick(kinds)();
}

function run(n, seed) {
  const r = lcg(seed), bugs = [];
  let s = createRoom("FUZZ", "Host", "h", seed);
  act(s, "h", { type: "opts", opts: { leaders: "all", legacies: "all" } });
  for (let i = 1; i < n; i++) act(s, "h", { type: "addBot" });
  s.players[0].bot = true;
  act(s, "h", { type: "start" });
  // Finish the draft, then hand out extra cards so every effect gets exercised.
  while (s.game.phase === "draft") { const [id] = waitingOn(s); act(s, id, autoMove(s, id)); }
  const g0 = s.game;
  const syn = SYNDICATES.map((c) => c.id).sort(() => r() - 0.5), leg = LEGACIES.map((c) => c.id).sort(() => r() - 0.5);
  g0.players.forEach((P, i) => {
    P.cards.push(...syn.filter((_, k) => k % n === i).slice(0, 6));
    P.legacies.push(...leg.filter((_, k) => k % n === i).slice(0, 7));
    P.leader = LEADERS[(seed + i * 5) % LEADERS.length].id;
  });
  g0.councilDeck = g0.councilDeck.filter((c) => !syn.includes(c) || !g0.players.some((P) => P.cards.includes(c)));
  let steps = 0;
  while (s.phase === "play" && steps < 6000) {
    const [id] = waitingOn(s);
    const p = s.players.findIndex((x) => x.id === id), g = s.game;
    if (g.turn?.stage === "act" && !g.stack.length && r() < 0.6) {
      const next = tryAct(s, id, randomAction(g, p, r), bugs);
      if (next) { s = next; steps++; continue; }
    }
    const a = autoMove(s, id);
    assert.ok(a, "bot found no move");
    const next = tryAct(s, id, a, bugs);
    assert.ok(next, `bot move refused: ${JSON.stringify(a)}`);
    s = next;
    steps++;
  }
  return { s, bugs, steps };
}

for (const n of [2, 3, 4]) {
  test(`fuzz ${n} players`, () => {
    const all = [];
    for (let seed = 1; seed <= 12; seed++) {
      const { bugs } = run(n, seed * 104729 + n);
      all.push(...bugs);
    }
    if (process.env.FUZZ_STATS) console.log(JSON.stringify(OK), JSON.stringify(Object.entries(ERR).sort((a,b)=>b[1]-a[1]).slice(0,80)));
    assert.deepEqual([...new Set(all)].slice(0, 8), []);
  });
}
