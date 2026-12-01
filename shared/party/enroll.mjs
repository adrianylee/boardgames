// Enrolls a game that uses the shared vanilla room plumbing into party lobbies.
//   node shared/party/enroll.mjs <folder> [--embed '<script tag attributes>']
// Patches src/worker.js (party seat route, result reporting), adds the PLATFORM service binding to wrangler.jsonc
// and copies the client embed script. The game's engine must export `result(state)`. Safe to rerun.
import fs from "node:fs";
import path from "node:path";

const [game] = process.argv.slice(2);
if (!game) { console.error("usage: node shared/party/enroll.mjs <folder>"); process.exit(1); }
const root = path.resolve(import.meta.dirname, "../..");
const dir = path.join(root, game);
const crlf = new Set();
const read = (f) => { const t = fs.readFileSync(path.join(dir, f), "utf8"); if (t.includes("\r\n")) crlf.add(f); return t.replace(/\r\n/g, "\n"); };
const write = (f, t) => fs.writeFileSync(path.join(dir, f), crlf.has(f) ? t.replace(/\n/g, "\r\n") : t);

function patch(text, find, replace, label) {
  if (text.includes(replace)) return text;
  if (!text.includes(find)) throw Error(`${game}: could not find ${label}`);
  return text.replace(find, replace);
}

if (!/export (function|const) result\b/.test(read("src/engine.js"))) throw Error(`${game}: src/engine.js must export result(state)`);

let w = read("src/worker.js");
if (!w.includes("Room plumbing shared by the vanilla tables")) throw Error(`${game}: not the shared room plumbing; enroll by hand`);
w = w.replace(/import \{([^}]*)\} from "\.\/engine\.js";/, (m, names) => names.includes("result") ? m : `import {${names.replace(/\s*$/, "")}, result } from "./engine.js";`);
w = patch(w, 'from "./engine.js";\n', 'from "./engine.js";\nimport { verify, seatRoom, autoStart, trackResult, flushResults } from "../../shared/party/server.js";\n', "engine import");
w = patch(w, `    try {\n      if (url.pathname === "/api/create"`,
  `    try {\n      if (url.pathname === "/api/party/seat" && req.method === "POST") {\n        const ticket = await verify(env.PARTY_SECRET, (await req.json()).token);\n        return env.ROOMS.get(env.ROOMS.idFromName(ticket.c)).fetch(new Request(\`\${url.origin}/api/\${ticket.c}/party\`, { method: "POST", body: JSON.stringify(ticket) }));\n      }\n      if (url.pathname === "/api/create"`, "create route");
w = patch(w, "  constructor(ctx) {\n    this.ctx = ctx;\n", "  constructor(ctx, env) {\n    this.ctx = ctx;\n    this.env = env;\n", "Room constructor");
w = patch(w, `    if (!this.record) return;\n    await this.ctx.storage.put("room", this.record);`,
  `    if (!this.record) return;\n    autoStart(this.record, this.online(), act);\n    trackResult(this.record, result);\n    await this.ctx.storage.put("room", this.record);\n    await flushResults(this.record, this.env);\n    await this.ctx.storage.put("room", this.record);`, "persist");
w = patch(w, `      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);`,
  `      if (action === "party") {\n        const t = await req.json();\n        if (!this.record) this.record = { state: seatRoom(t, { createRoom, join }), sessions: {}, emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };\n        if (this.record.party?.m !== t.m) return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);\n        if (!this.s.players.some((p) => p.id === t.you)) return json({ error: "You are not seated in this game." }, 403);\n        const token = crypto.randomUUID() + crypto.randomUUID();\n        this.record.sessions[await hash(token)] = t.you;\n        await this.persist();\n        return this.seat(t.you, token);\n      }\n      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);`, "party action");
w = patch(w, "        join(this.s, name, id);\n", "        if (this.record.party) return json({ error: \"This table belongs to a lobby. Ask the host for the lobby link.\" }, 403);\n        join(this.s, name, id);\n", "join");
write("src/worker.js", w);

let cfg = read("wrangler.jsonc");
cfg = patch(cfg, `  "durable_objects": {`, `  "services": [{ "binding": "PLATFORM", "service": "boardgames" }],\n  "durable_objects": {`, "durable_objects block");
write("wrangler.jsonc", cfg);

fs.copyFileSync(path.join(root, "shared/party/embed.js"), path.join(dir, "public/party-embed.js"));
if (!read("public/index.html").includes("party-embed.js")) console.log(`${game}: add the party-embed.js script tag to public/index.html (see shared/party/README.md)`);
console.log(`${game}: enrolled`);
