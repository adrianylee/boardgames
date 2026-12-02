// Does the mechanical part of adding a game to the hub (shared/party/README.md, "Add a game to the hub"):
//   node shared/party/enroll.mjs <folder> [--name "Name"] [--kind "Genre"] [--players "2–5"] [--time "30 min"] [--blurb "..."]
// It copies the embed script and names the game in its embed tag, adds the PLATFORM binding, patches the seat route and
// result reporting into a worker on the house room template, and appends the game's card to hub/public/games.json with
// its settings and theme colour. Safe to rerun. It prints what is left to do by hand; hub/test/enrolled.test.js checks it.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [game, ...rest] = process.argv.slice(2);
if (!game || game.startsWith("--")) { console.error("usage: node shared/party/enroll.mjs <folder> [--name ...] [--kind ...] [--players ...] [--time ...] [--blurb ...]"); process.exit(1); }
const flag = (k) => { const i = rest.indexOf(`--${k}`); return i < 0 ? undefined : rest[i + 1]; };
const root = path.resolve(import.meta.dirname, "../..");
const dir = path.join(root, game);
const has = (f) => fs.existsSync(path.join(dir, f));
const crlf = new Set();
const read = (f) => { const t = fs.readFileSync(path.join(dir, f), "utf8"); if (t.includes("\r\n")) crlf.add(f); return t.replace(/\r\n/g, "\n"); };
const write = (f, t) => fs.writeFileSync(path.join(dir, f), crlf.has(f) ? t.replace(/\n/g, "\r\n") : t);
const todo = [];
process.on("uncaughtException", (e) => { console.error(e.message); process.exit(1); });

function patch(text, find, replace, label) {
  if (text.includes(replace)) return text;
  if (!text.includes(find)) throw Error(`${game}: could not find ${label} in src/worker.js; wire it by hand (see shared/party/README.md)`);
  return text.replace(find, replace);
}

if (!has("wrangler.jsonc")) throw Error(`${game}: no wrangler.jsonc; a game is a top-level folder with its own Worker`);
const page = ["public/index.html", "index.html"].find(has);
if (!page) throw Error(`${game}: no public/index.html or index.html`);

// The house room template: patch the seat route, seating from the ticket, late seats and result reporting.
const template = has("src/worker.js") && read("src/worker.js").includes("Room plumbing shared by the vanilla tables");
if (template) {
  if (!/export (function|const) result\b/.test(read("src/engine.js"))) throw Error(`${game}: src/engine.js must export result(state) first (see "The result shape" in shared/party/README.md)`);
  let w = read("src/worker.js");
  w = w.replace(/import \{([^}]*)\} from "\.\/engine\.js";/, (m, names) => names.includes("result") ? m : `import {${names.replace(/\s*$/, "")}, result } from "./engine.js";`);
  w = patch(w, 'from "./engine.js";\n', 'from "./engine.js";\nimport { verify, seatRoom, autoStart, trackResult, flushResults, seatLate } from "../../shared/party/server.js";\n', "the engine import");
  w = patch(w, `    try {\n      if (url.pathname === "/api/create"`,
    `    try {\n      if (url.pathname === "/api/party/seat" && req.method === "POST") {\n        const ticket = await verify(env.PARTY_SECRET, (await req.json()).token);\n        return env.ROOMS.get(env.ROOMS.idFromName(ticket.c)).fetch(new Request(\`\${url.origin}/api/\${ticket.c}/party\`, { method: "POST", body: JSON.stringify(ticket) }));\n      }\n      if (url.pathname === "/api/create"`, "the create route");
  w = patch(w, "  constructor(ctx) {\n    this.ctx = ctx;\n", "  constructor(ctx, env) {\n    this.ctx = ctx;\n    this.env = env;\n", "the Room constructor");
  w = patch(w, `    if (!this.record) return;\n    await this.ctx.storage.put("room", this.record);`,
    `    if (!this.record) return;\n    autoStart(this.record, this.online(), act);\n    trackResult(this.record, result, { join });\n    await this.ctx.storage.put("room", this.record);\n    await flushResults(this.record, this.env);\n    await this.ctx.storage.put("room", this.record);`, "persist()");
  w = patch(w, `      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);`,
    `      if (action === "party") {\n        const t = await req.json();\n        if (!this.record) this.record = { state: seatRoom(t, { createRoom, join }), sessions: {}, emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };\n        if (this.record.party?.m !== t.m) return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);\n        if (!this.s.players.some((p) => p.id === t.you)) { const no = seatLate(this.record, t, { join }); if (no) return json({ error: no }, 403); }\n        const token = crypto.randomUUID() + crypto.randomUUID();\n        this.record.sessions[await hash(token)] = t.you;\n        await this.persist();\n        return this.seat(t.you, token);\n      }\n      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);`, "the missing-table check");
  w = patch(w, "        join(this.s, name, id);\n", "        if (this.record.party) return json({ error: \"This table belongs to a lobby. Ask the host for the lobby link.\" }, 403);\n        join(this.s, name, id);\n", "the join action");
  write("src/worker.js", w);
  if (has("party.json")) todo.push("party.json declares settings: pass configure (apply ticket.o and each ticket.r[i].c) to seatRoom in src/worker.js, and check the setup screen's own Start");
} else {
  todo.push("the worker is not on the house room template: wire /api/party/seat, seatRoom, seatLate, autoStart (games with no settings), trackResult(record, result, { join }) and flushResults by hand, as no-thanks/src/worker.js does");
}

let cfg = read("wrangler.jsonc");
if (!/"binding":\s*"PLATFORM"/.test(cfg)) {
  const binding = `{ "binding": "PLATFORM", "service": "boardgames" }`;
  if (/"services":\s*\[/.test(cfg)) cfg = cfg.replace(/"services":\s*\[/, (m) => `${m}${binding}, `);
  else cfg = cfg.replace(/^(\s*)"main":[^\n]*\n/m, (line, indent) => `${line}${indent}"services": [${binding}],\n`);
  if (!/"binding":\s*"PLATFORM"/.test(cfg)) throw Error(`${game}: could not place the PLATFORM binding; add "services": [${binding}] to wrangler.jsonc`);
  write("wrangler.jsonc", cfg);
}

fs.copyFileSync(path.join(root, "shared/party/embed.js"), path.join(dir, "public/party-embed.js"));
const html = read(page);
const tag = html.match(/<script src="\/party-embed\.js"[^>]*>/)?.[0];
if (!tag) {
  const app = html.match(/<script[^>]*\ssrc="(\/[^"]+\.js)"[^>]*>/);
  todo.push(`${page}: replace ${app?.[0] ?? "the game's main script tag"} with\n      <script src="/party-embed.js" data-app="${app?.[1] ?? "/app.js"}" data-game="${game}"${/type="module"/.test(app?.[0] ?? "") ? " data-module" : ""} data-seat="local:<the key the client keeps its seat under>"></script>\n    and set data-seat, data-room-param, data-status and data-hide as shared/party/README.md describes`);
} else if (!/\bdata-game=/.test(tag)) {
  write(page, html.replace(tag, tag.replace(/data-app="[^"]*"/, (a) => `${a} data-game="${game}"`)));
}

// The card on the hub's shelf. The shelf keeps games.json order, so a new game goes at the end.
const gamesFile = path.join(root, "hub/public/games.json");
let list = fs.readFileSync(gamesFile, "utf8");
if (!JSON.parse(list).some((g) => g.id === game)) {
  const worker = cfg.match(/"name":\s*"([^"]+)"/)[1];
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1].split(/\s[|·–-]\s/)[0].trim();
  const color = html.match(/<meta[^>]*name="theme-color"[^>]*content="(#[0-9a-f]{6})"/i)?.[1] ?? "#333333";
  const card = { id: game, party: true, name: flag("name") ?? title ?? game, kind: flag("kind") ?? "Board game", blurb: flag("blurb") ?? html.match(/<meta[^>]*name="description"[^>]*content="([^"]*)"/i)?.[1] ?? "", players: flag("players") ?? "2–4", time: flag("time") ?? "30 min", url: `https://${worker}.beancryptomogul.workers.dev/`, bg: color.toLowerCase(), cover: { type: "image", src: `covers/${game}.webp` } };
  const value = (v) => typeof v === "object" ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${JSON.stringify(x)}`).join(", ")} }` : JSON.stringify(v);
  const eol = list.includes("\r\n") ? "\r\n" : "\n";
  const lines = Object.entries(card).map(([k, v]) => `    ${JSON.stringify(k)}: ${value(v)}`);
  list = list.replace(/\s*\]\s*$/, `,${eol}  {${eol}${lines.join(`,${eol}`)}${eol}  }${eol}]${eol}`);
  JSON.parse(list);
  fs.writeFileSync(gamesFile, list);
  todo.push(`hub/public/games.json: check the new card at the end (name, kind, blurb, players, time${flag("players") ? "" : "; players defaulted to 2–4"}), add "bots": true if the game seats bots, and make its cover with /hubimage`);
}
for (const script of ["game-options.mjs", "theme-colors.mjs"]) execFileSync(process.execPath, [path.join(root, "hub/scripts", script)], { stdio: "ignore" });

console.log(`${game}: enrolled${todo.length ? ". Still to do:" : ""}`);
for (const t of todo) console.log(`  - ${t}`);
console.log(`  - from hub/: npm test, then node scripts/dev.mjs ${game} and, in another terminal, node scripts/e2e-games.mjs ${game}`);
