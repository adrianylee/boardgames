// Balance runs: bot Shadowlings against the sweeping stand-in Seeker, many seeded games per setting,
// spread over every CPU core.
//   node scripts/balance.mjs [games] [key=value ...]        e.g. node scripts/balance.mjs 400 reach=14,15.4,17
// mode=solo plays every-shadow-for-itself games instead (players=4 or 5 sets how many contestants).
// A list sweeps a setting. Games that reach the time cap count as "unfinished".
// SEED=<n> starts from other maps, to confirm a result on games it was not tuned on.
// Besides who wins, each row reports how the bots behaved:
//   idle   share of play time a free, ungathered Shadowling stood still (should be near 0)
//   stuck  share of play time the lantern did not move
//   swept  share of the open board the lantern lit at least once
import os from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { createRoom, join, act, tick } from "../src/engine.js";
import { EXTENT, walkable, pointLit } from "../public/shared/map.js";
import { makeLampBot } from "../src/lampbot.js";

const DT = 0.05, CAP = Number(process.env.CAP) || 240;
const rngFrom = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function playOne(seed, rules = {}, level = "normal") {
  const rnd = rngFrom(seed), s = createRoom("SIMS", "Lamp", "lamp");
  join(s, "Absent", "absent");
  Object.assign(s.rules, rules);
  act(s, "lamp", { type: "start", seeker: 0 }, rnd);
  for (const x of s.sh) x.bot = { name: `Sim ${x.id}`, level };
  const steer = makeLampBot(rnd), cells = [];
  for (let x = -EXTENT.x; x <= EXTENT.x; x += 1.5) for (let z = -EXTENT.z; z <= EXTENT.z; z += 1.5) if (walkable(s.map, x, z)) cells.push({ x, z, lit: false });
  let freezes = 0, thaws = 0, seen = 0, idle = 0, free = 0, still = 0, play = 0, nextSweep = 0;
  while (s.phase !== "over" && s.t < CAP) {
    const before = s.phase === "play" ? { x: s.lamp.x, z: s.lamp.z } : null;
    if (before) act(s, "lamp", { type: "input", ...steer(s.map, s.lamp, s.sh.filter((x) => x.frozen), s.t, DT) });
    tick(s, DT, ["absent"]);
    if (before && s.phase === "play") {
      play++;
      if (Math.hypot(s.lamp.x - before.x, s.lamp.z - before.z) < 1e-3) still++;
      let spread = 0;
      for (const a of s.sh) for (const b of s.sh) spread = Math.max(spread, Math.hypot(a.x - b.x, a.z - b.z));
      const gathered = s.sh.every((x) => !x.frozen) && spread <= s.rules.gather + 3.5;
      for (const x of s.sh) if (!x.frozen && !gathered) { free++; if (!x.moved && !x.slide) idle++; }
      if (s.t >= nextSweep) { nextSweep = s.t + 1; for (const c of cells) if (!c.lit && pointLit(s.map, s.lamp, c.x, c.z)) c.lit = true; }
    }
    for (const e of s.events) if (e.seq > seen) { seen = e.seq; if (e.t === "freeze") freezes += e.ids.length; if (e.t === "thaw") thaws++; }
  }
  return { winner: s.winner ?? "unfinished", time: s.t, freezes, thaws, idle: free ? idle / free : 0, stuck: play ? still / play : 0, swept: cells.filter((c) => c.lit).length / cells.length };
}

// Every shadow for itself, all bots: does the first lantern win as often as anyone else?
export function playSolo(seed, rules = {}, players = 4, level = "normal") {
  const rnd = rngFrom(seed), s = createRoom("SIMS", "P0", "p0"), ids = ["p0", "p1"];
  join(s, "P1", "p1");
  for (let i = 2; i < players; i++) act(s, "p0", { type: "addBot" });
  Object.assign(s.rules, rules);
  act(s, "p0", { type: "mode", mode: "solo" });
  act(s, "p0", { type: "start" }, rnd);
  for (const x of s.sh) x.bot = { name: `Sim ${x.id}`, level };
  const starter = s.lampBy;
  let catches = 0, seen = 0;
  while (s.phase !== "over" && s.t < CAP) {
    tick(s, DT, ids);
    for (const e of s.events) if (e.seq > seen) { seen = e.seq; if (e.t === "caught") catches++; }
  }
  const others = s.sh.filter((x) => x.id !== starter);
  return { starterWon: s.ranking?.[0] === starter, starter, scores: s.sh.map((x) => x.score), starterScore: s.sh[starter].score, otherScore: others.reduce((a, x) => a + x.score, 0) / others.length, catches, contestants: s.sh.length };
}

export function summarizeSolo(results) {
  const n = results.length, wins = results.filter((r) => r.starterWon).length, p = wins / n, mean = (k) => results.reduce((a, r) => a + r[k], 0) / n;
  return { n, starterRate: p, ci95: 1.96 * Math.sqrt((p * (1 - p)) / n), fair: 1 / results[0].contestants, starterScore: mean("starterScore"), otherScore: mean("otherScore"), catches: mean("catches") };
}

export function summarize(results) {
  const n = results.length, count = (w) => results.filter((r) => r.winner === w).length, mean = (k) => results.reduce((a, r) => a + r[k], 0) / n;
  const sh = count("shadows"), se = count("seeker"), p = sh / n;
  return { n, shadows: sh, seeker: se, unfinished: n - sh - se, shadowRate: p, ci95: 1.96 * Math.sqrt((p * (1 - p)) / n), time: mean("time"), freezes: mean("freezes"), thaws: mean("thaws"), idle: mean("idle"), stuck: mean("stuck"), swept: mean("swept") };
}

export async function runMany(games, rules, firstSeed = 1000) {
  const threads = Math.max(1, Math.min(games, os.cpus().length - 1)), per = Math.ceil(games / threads), jobs = [];
  for (let w = 0; w < threads; w++) {
    const from = firstSeed + w * per, to = Math.min(firstSeed + games, from + per);
    if (from >= to) break;
    jobs.push(new Promise((resolve, reject) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { balance: true, from, to, rules } });
      worker.once("message", resolve); worker.once("error", reject);
    }));
  }
  const all = (await Promise.all(jobs)).flat();
  return rules.mode === "solo" ? summarizeSolo(all) : summarize(all);
}

const pct = (v) => `${(100 * v).toFixed(0)}%`.padStart(4);
export const soloRow = (rules, r) => `${JSON.stringify(rules).padEnd(46)} n=${r.n}  first lantern wins ${pct(r.starterRate)} ±${(100 * r.ci95).toFixed(0)} (fair ${pct(r.fair)})  first lantern scores ${r.starterScore.toFixed(1)}s  others ${r.otherScore.toFixed(1)}s  catches ${r.catches.toFixed(1)}`;
export const row = (rules, r) => `${JSON.stringify(rules).padEnd(28)} n=${r.n}  shadows ${pct(r.shadowRate)} ±${(100 * r.ci95).toFixed(0)}  seeker ${pct(r.seeker / r.n)}  unfinished ${pct(r.unfinished / r.n)}  avg ${r.time.toFixed(0)}s  freezes ${r.freezes.toFixed(1)}  thaws ${r.thaws.toFixed(1)}  idle ${pct(r.idle)}  stuck ${pct(r.stuck)}  swept ${pct(r.swept)}`;

if (!isMainThread && workerData?.balance) {
  const out = [];
  const { mode, players, level, ...rules } = workerData.rules;
  for (let seed = workerData.from; seed < workerData.to; seed++) out.push(mode === "solo" ? playSolo(seed, rules, players ?? 4, level) : playOne(seed, rules, level ?? "normal"));
  parentPort.postMessage(out);
} else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const games = Number(process.argv[2]) || 100, sweep = {};
  for (const arg of process.argv.slice(3)) { const [k, v] = arg.split("="); sweep[k] = v.split(",").map((x) => (Number.isNaN(Number(x)) ? x : Number(x))); }
  const combos = Object.keys(sweep).reduce((acc, k) => acc.flatMap((c) => sweep[k].map((v) => ({ ...c, [k]: v }))), [{}]);
  for (const rules of combos) { const t0 = Date.now(), r = await runMany(games, rules, Number(process.env.SEED) || 1000); console.log((rules.mode === "solo" ? soloRow : row)(rules, r), ` (${((Date.now() - t0) / 1000).toFixed(0)}s)`); }
}
