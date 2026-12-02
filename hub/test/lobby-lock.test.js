// Every lobby game's Worker refuses standalone tables off localhost: the hub is the only way to play.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { localRequest } from "../../shared/party/server.js";

const root = path.resolve(import.meta.dirname, "../..");
const games = JSON.parse(fs.readFileSync(path.join(root, "hub/public/games.json"), "utf8")).filter((g) => g.party);
const LOBBY_ONLY = "Play this game from the hub lobby.";

// Durable Object base classes come from the Workers runtime; the routers under test never construct one.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "cloudflare:workers" ? { url: "data:text/javascript,export class DurableObject {}", shortCircuit: true } : next(specifier, context),
});

// The routes that hand out a table or a seat without a lobby ticket, by game. Games that seat people over their socket
// (Cactus, Cliffhoof, Last Call, Dice Mogul 2, Quacks) also refuse a stranger's hello there.
const DEFAULT = ["/api/create", "/api/ABCD/join"];
const ROUTES = {
  beananza: ["/api/create", "/api/rooms/ABCD/join"],
  "wits-and-wagers": ["/api/rooms", "/api/rooms/ABCD/join"],
  "machi-koro-2": ["/api/rooms"],
  quacks: ["/api/rooms"],
  cliffhoof: ["/api/rooms"],
  "last-call": ["/api/rooms"],
  cactus: [],
  "the-crew": [...DEFAULT, "/api/ABCD/claim"],
  "shadows-in-the-forest": [...DEFAULT, "/api/b/create", "/api/b/ABCD/join"],
};
// Built at deploy time (bundled HTML and assets), so these routers cannot load under node; the source check covers them.
const UNLOADABLE = new Set(["cliffhoof", "last-call", "cactus"]);

const room = { fetch: async () => Response.json({ ok: true }), create: async () => true, claim: async () => true };
const rooms = { get: () => room, getByName: () => room, idFromName: (n) => n };
const env = { ROOMS: rooms, BOARDS: rooms, GAMES: rooms, ASSETS: { fetch: async () => new Response("asset") } };
const post = (host, route) => new Request(`${host}${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Ada" }) });
const mainOf = (id) => fs.readFileSync(path.join(root, id, "wrangler.jsonc"), "utf8").match(/"main"\s*:\s*"([^"]+)"/)[1];

test("localRequest is true only for local development hosts", () => {
  for (const host of ["http://localhost:8787", "http://127.0.0.1:8790", "http://[::1]:8787"]) assert.equal(localRequest(new Request(`${host}/api/create`)), true, host);
  for (const host of ["https://example.com", "https://ra.beancryptomogul.workers.dev", "https://localhost.example.com"]) assert.equal(localRequest(new Request(`${host}/api/create`)), false, host);
});

for (const g of games) {
  test(`${g.id} refuses standalone tables off localhost`, async () => {
    const dir = path.join(root, g.id);
    const source = fs.readdirSync(dir, { recursive: true }).filter((f) => /\.(m?js|ts)$/.test(f) && !/node_modules|dist|public|test/.test(f)).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    assert.match(source, /localRequest\(/, "the worker checks localRequest before a standalone create or join");
    if (UNLOADABLE.has(g.id)) return;
    const worker = (await import(pathToFileURL(path.join(dir, mainOf(g.id))))).default;
    for (const route of ROUTES[g.id] ?? DEFAULT) {
      const res = await worker.fetch(post("https://example.com", route), env);
      assert.equal(res.status, 403, `${route} off localhost`);
      assert.equal((await res.json()).error, LOBBY_ONLY, `${route} off localhost`);
      const local = await worker.fetch(post("http://localhost:8787", route), env);
      assert.notEqual((await local.json().catch(() => ({}))).error, LOBBY_ONLY, `${route} on localhost`);
    }
  });
}
