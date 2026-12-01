// Plays whole games with bots in every seat, straight against a game's engine (or room) module, to prove its bots
// always finish a game and to compare levels. Seats alternate hard and normal; it reports how often each level wins.
//   node shared/party/bot-sim.mjs <module with createRoom, join, act, botMoves, result> [players] [games]
import path from "node:path";
import { pathToFileURL } from "node:url";
import { addBot, nextBotMove } from "./bots.js";

const [file, players = "4", games = "20"] = process.argv.slice(2);
const m = await import(pathToFileURL(path.resolve(file)));
const n = Number(players), wins = { hard: 0, normal: 0 }, played = { hard: 0, normal: 0 };
let steps = 0;
for (let g = 0; g < Number(games); g++) {
  const s0 = m.createRoom("TEST", "Host", "host");
  s0.players[0].bot = g % 2 ? "normal" : "hard";
  for (let i = 1; i < n; i++) addBot(s0, m.join, (i + g) % 2 ? "normal" : "hard");
  let s = s0;
  m.act(s, "host", { type: "start" });
  let r = null;
  const recent = [];
  for (let k = 0; k < 20000 && !(r = m.result(s)); k++) {
    const move = nextBotMove(s, m.act, m.botMoves);
    if (!move) {
      const w = m.waitingOn?.(s), p = s.players.find((q) => q.id === w);
      const tried = p ? (m.botMoves(s, p.id, p.bot) ?? []).map((a) => { try { m.act(structuredClone(s), p.id, a); return "ok"; } catch (e) { return `${JSON.stringify(a)}: ${e.message}`; } }) : [];
      throw Error(`game ${g + 1}: no bot could move after ${k} moves (phase ${s.phase}); waiting on ${p ? `${p.name} ${JSON.stringify({ hp: p.hp, prompt: s.prompt?.kind })}` : w}; its moves: ${tried.join(" | ") || "none offered"}\n  last moves:\n  ${recent.join("\n  ")}`);
    }
    s = move.next; steps++;
    recent.push(`${s.players.find((p) => p.id === move.id).name}: ${JSON.stringify(move.a)}`); if (recent.length > 12) recent.shift();
  }
  if (!r) throw Error(`game ${g + 1}: still unfinished after 20000 moves. Last moves:\n  ${recent.join("\n  ")}`);
  const levelOf = (id) => s.players.find((p) => p.id === id)?.bot;
  const firsts = r.kind === "versus" ? r.sides.filter((x) => x.place === 1).flatMap((x) => x.players) : r.success ? r.players : [];
  for (const p of s.players) played[p.bot]++;
  for (const id of firsts) wins[levelOf(id)]++;
}
const rate = (l) => (played[l] ? `${Math.round((100 * wins[l]) / played[l])}%` : "n/a");
console.log(`${path.basename(path.dirname(path.dirname(path.resolve(file))))}: ${games} games of ${n}, ${Math.round(steps / Number(games))} moves each; win rate per seat: hard ${rate("hard")}, normal ${rate("normal")}`);
