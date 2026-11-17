// Balance runs: bot Shadowlings against the stand-in Seeker, many seeded games per setting.
//   node scripts/balance.mjs [games] [key=value ...]        e.g. node scripts/balance.mjs 60 obstacles=56 shadowSpeed=5
// A list sweeps a setting: obstacles=40,48,56. Games that reach the time cap count as "unfinished".
import { createRoom, join, act, tick } from "../src/engine.js";
import { makeLampBot } from "./lampbot.mjs";

const DT = 0.05, CAP = 240;
const rngFrom = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function playOne(seed, rules = {}) {
  const rnd = rngFrom(seed), s = createRoom("SIMS", "Lamp", "lamp");
  join(s, "Absent", "absent");
  Object.assign(s.rules, rules);
  act(s, "lamp", { type: "start", seeker: 0 }, rnd);
  const steer = makeLampBot(rnd);
  let freezes = 0, thaws = 0, seen = 0;
  while (s.phase !== "over" && s.t < CAP) {
    if (s.phase === "play") act(s, "lamp", { type: "input", ...steer(s.map, s.lamp, s.sh.filter((x) => x.frozen), s.t, DT) });
    tick(s, DT, ["absent"]);
    for (const e of s.events) if (e.seq > seen) { seen = e.seq; if (e.t === "freeze") freezes += e.ids.length; if (e.t === "thaw") thaws++; }
  }
  return { winner: s.winner ?? "unfinished", time: s.t, freezes, thaws, obstacles: s.map.obstacles.length };
}

if (process.argv[1]?.endsWith("balance.mjs")) {
  const games = Number(process.argv[2]) || 40, sweep = { _: [null] };
  for (const arg of process.argv.slice(3)) { const [k, v] = arg.split("="); sweep[k] = v.split(",").map(Number); }
  const keys = Object.keys(sweep).filter((k) => k !== "_"), combos = keys.reduce((acc, k) => acc.flatMap((c) => sweep[k].map((v) => ({ ...c, [k]: v }))), [{}]);
  for (const rules of combos) {
    const tally = { shadows: 0, seeker: 0, unfinished: 0 }, t0 = Date.now();
    let time = 0, freezes = 0, thaws = 0;
    for (let g = 0; g < games; g++) { const r = playOne(1000 + g, rules); tally[r.winner]++; time += r.time; freezes += r.freezes; thaws += r.thaws; }
    const pct = (n) => `${Math.round((100 * n) / games)}%`.padStart(4);
    console.log(`${JSON.stringify(rules).padEnd(44)} shadows ${pct(tally.shadows)}  seeker ${pct(tally.seeker)}  unfinished ${pct(tally.unfinished)}  avg ${(time / games).toFixed(0)}s  freezes ${(freezes / games).toFixed(1)}  thaws ${(thaws / games).toFixed(1)}  (${((Date.now() - t0) / 1000).toFixed(0)}s wall)`);
  }
}
