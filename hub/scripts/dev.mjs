// Runs the platform and every party-enabled game locally, each in its own `wrangler dev`, wired together through
// wrangler's dev registry (the games' PLATFORM service binding finds the local hub). Writes .dev.vars with a shared
// PARTY_SECRET on first run (each game gets only its own derived key), keeps any other lines such as the Google
// OAuth client, and applies the D1 migrations to the local database.
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { gameKey } from "../../shared/party/server.js";

const hub = path.resolve(import.meta.dirname, "..");
const root = path.resolve(hub, "..");
const wrangler = path.join(hub, "node_modules", "wrangler", "bin", "wrangler.js");
// `npm run dev -- azul the-mind` runs only those games; with no names it runs every enrolled game.
const only = process.argv.slice(2);
const games = JSON.parse(fs.readFileSync(path.join(hub, "public/games.json"), "utf8")).filter((g) => g.party && (!only.length || only.includes(g.id)));
const ports = Object.fromEntries(games.map((g, i) => [g.id, 8791 + i]));
const folder = (id) => (fs.existsSync(path.join(root, id, "wrangler.jsonc")) ? id : null);

const varsFile = path.join(hub, ".dev.vars");
const vars = fs.existsSync(varsFile) ? fs.readFileSync(varsFile, "utf8") : "";
const PARTY_SECRET = vars.match(/^PARTY_SECRET=(\S+)/m)?.[1] ?? crypto.randomUUID() + crypto.randomUUID();
const origins = Object.fromEntries(games.map((g) => [g.id, `http://localhost:${ports[g.id]}`]));
const kept = vars.split(/\r?\n/).filter((l) => l && !/^(PARTY_SECRET|GAME_ORIGINS)=/.test(l));
fs.writeFileSync(varsFile, [`PARTY_SECRET=${PARTY_SECRET}`, `GAME_ORIGINS=${JSON.stringify(origins)}`, ...kept].join("\n") + "\n");
for (const g of games) if (folder(g.id)) fs.writeFileSync(path.join(root, g.id, ".dev.vars"), `PARTY_SECRET=${await gameKey(PARTY_SECRET, g.id)}\n`);

execFileSync(process.execPath, [wrangler, "d1", "migrations", "apply", "boardgames", "--local"], { cwd: hub, stdio: "inherit", env: { ...process.env, CI: "1" } });

const run = (cwd, port, label) => {
  const child = spawn(process.execPath, [wrangler, "dev", "--port", String(port), "--inspector-port", String(port + 1000)], { cwd, env: { ...process.env, FORCE_COLOR: "0" } });
  const tag = (s) => String(s).split("\n").filter(Boolean).map((l) => `[${label}] ${l}`).join("\n");
  child.stdout.on("data", (d) => console.log(tag(d)));
  child.stderr.on("data", (d) => console.error(tag(d)));
  return child;
};
const children = [run(hub, 8787, "hub")];
for (const g of games) if (folder(g.id)) children.push(run(path.join(root, g.id), ports[g.id], g.id));
console.log(`Hub on http://localhost:8787 with ${games.map((g) => `${g.id} :${ports[g.id]}`).join(", ")}`);
process.on("SIGINT", () => { for (const c of children) c.kill(); process.exit(0); });
