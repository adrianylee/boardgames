// The fair starting penalty for every-shadow-for-itself games. The penalty never changes how a game
// plays out, so each game is played once with no penalty and every penalty is then scored from it.
//   node scripts/penalty.mjs [games] [contestants] [normal|hard]
import os from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { playSolo } from "./balance.mjs";

if (!isMainThread) {
  const out = [];
  for (let seed = workerData.from; seed < workerData.to; seed++) { const r = playSolo(seed, { soloPenalty: 0 }, workerData.players, workerData.level); out.push({ starter: r.starter, scores: r.scores }); }
  parentPort.postMessage(out);
} else {
  const games = Number(process.argv[2]) || 1000, players = Number(process.argv[3]) || 4, level = process.argv[4] ?? "normal", threads = os.cpus().length - 1, per = Math.ceil(games / threads);
  const runs = (await Promise.all(Array.from({ length: threads }, (_, w) => new Promise((resolve, reject) => {
    const from = 7000 + w * per, to = Math.min(7000 + games, from + per);
    if (from >= to) return resolve([]);
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { from, to, players, level } });
    worker.once("message", resolve); worker.once("error", reject);
  })))).flat();
  const fair = 1 / runs[0].scores.length;
  console.log(`${runs.length} games, ${runs[0].scores.length} ${level} contestants, fair share ${(100 * fair).toFixed(0)}%`);
  for (let p = 0; p <= 30; p += 1) {
    const wins = runs.filter(({ starter, scores }) => scores.every((v, k) => k === starter || scores[starter] > v - p)).length, r = wins / runs.length;
    console.log(`penalty ${String(p).padStart(2)}s  first lantern wins ${(100 * r).toFixed(1).padStart(5)}% ±${(196 * Math.sqrt((r * (1 - r)) / runs.length)).toFixed(1)}`);
  }
}
