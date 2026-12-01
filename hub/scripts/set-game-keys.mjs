// Sets the hub's own PARTY_SECRET to the master secret in hub/.env.production, then each game Worker's PARTY_SECRET
// to its key derived from that master.
// Run after a game's first deploy:   node scripts/set-game-keys.mjs cactus last-call cliffhoof
// With no names it sets every enrolled game. A game whose Worker isn't deployed yet is skipped, not created empty.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { gameKey } from "../../shared/party/server.js";

const hub = path.resolve(import.meta.dirname, ".."), root = path.resolve(hub, "..");
const wrangler = path.join(hub, "node_modules", "wrangler", "bin", "wrangler.js");
const master = fs.readFileSync(path.join(hub, ".env.production"), "utf8").match(/^PARTY_SECRET=(\S+)/m)?.[1];
if (!master) throw Error("hub/.env.production has no PARTY_SECRET line.");
const only = process.argv.slice(2);
const games = JSON.parse(fs.readFileSync(path.join(hub, "public/games.json"), "utf8")).filter((g) => g.party && (!only.length || only.includes(g.id)));
const run = (args, input) => spawnSync(process.execPath, [wrangler, ...args], { cwd: hub, input, encoding: "utf8", env: { ...process.env, CI: "1" } });

const hubSet = run(["secret", "put", "PARTY_SECRET", "--name", "boardgames"], master);
console.log(`hub: ${hubSet.status === 0 ? "master secret set" : "failed " + hubSet.stderr}`);
if (hubSet.status !== 0) process.exit(1);

for (const g of games) {
  const worker = fs.readFileSync(path.join(root, g.id, "wrangler.jsonc"), "utf8").replace(/\/\/.*$/gm, "").match(/"name"\s*:\s*"([^"]+)"/)[1];
  if (run(["deployments", "list", "--name", worker]).status !== 0) { console.log(`${g.id}: skipped, ${worker} isn't deployed yet`); continue; }
  const r = run(["secret", "put", "PARTY_SECRET", "--name", worker], await gameKey(master, g.id));
  console.log(`${g.id}: ${r.status === 0 ? "key set" : "failed"}`);
}
