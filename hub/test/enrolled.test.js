import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { seats, resolveOptions, resolveCosmetics, optionsMisfit } from "../src/games.js";

const root = path.resolve(import.meta.dirname, "../..");
const games = JSON.parse(fs.readFileSync(path.join(root, "hub/public/games.json"), "utf8")).filter((g) => g.party);
const embed = fs.readFileSync(path.join(root, "shared/party/embed.js"), "utf8");
const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");
const exists = (...p) => fs.existsSync(path.join(root, ...p));

for (const g of games) {
  test(`${g.id} is wired for party lobbies`, () => {
    assert.equal(read(g.id, "public/party-embed.js"), embed, "party-embed.js matches shared/party/embed.js (rerun enroll.mjs or copy it)");
    const html = ["public/index.html", "index.html"].filter((f) => exists(g.id, f)).map((f) => read(g.id, f)).join("\n");
    assert.match(html, /<script src="\/party-embed\.js"[^>]*data-app=/, "the page loads the game through party-embed.js");
    assert.match(read(g.id, "wrangler.jsonc"), /"binding": "PLATFORM"/, "wrangler.jsonc binds the platform");
    const worker = ["src", "worker"].filter((d) => exists(g.id, d)).flatMap((d) => fs.readdirSync(path.join(root, g.id, d)).filter((f) => /\.(m?js|ts)$/.test(f)).map((f) => read(g.id, d, f))).join("\n");
    for (const hook of ["/api/party/seat", "trackResult", "flushResults", ...(g.setup ? [] : ["autoStart"])]) assert.ok(worker.includes(hook), `worker uses ${hook}`);
  });

  // Games on the shared engine shape can be checked without a server: seat the smallest legal table from a ticket,
  // and the single Start should begin the game with no result yet.
  const enginePath = path.join(root, g.id, "src/engine.js");
  test(`${g.id} starts from one lobby Start and reports nothing mid-game`, async (t) => {
    if (!fs.existsSync(enginePath)) return t.skip("no src/engine.js");
    const engine = await import(pathToFileURL(enginePath));
    if (!engine.createRoom || !engine.join || !engine.act || !engine.result) return t.skip("engine is not on the shared createRoom/join/act shape");
    const n = Math.max(2, seats(g.players)[0]);
    // The hub refuses Start, with a reason, when the default settings don't suit the smallest table (Wavelength teams).
    if (optionsMisfit(g, resolveOptions(g), n)) return t.skip(optionsMisfit(g, resolveOptions(g), n));
    const r = Array.from({ length: n }, (_, i) => ({ p: `p${i}`, n: `Player ${i + 1}` }));
    // The ticket the hub sends: every option resolved to its default, each seat's picks resolved too.
    const picks = resolveCosmetics(g, r.map((x) => ({ pid: x.p })));
    for (const x of r) x.c = picks.get(x.p);
    const configure = engine.configure ?? engine.partyConfigure;
    const record = { state: seatRoom({ c: "TEST", r, o: resolveOptions(g) }, { createRoom: engine.createRoom, join: engine.join, configure }), party: { auto: !g.setup } };
    assert.equal(engine.result(record.state), null, "no result in the lobby");
    const online = r.map((x) => x.p);
    autoStart(record, online, engine.partyAct ? (s, id, a) => engine.partyAct(s, id, a, online) : engine.act);
    if (!g.setup) assert.notEqual(record.state.phase, "lobby", `${n} players start without a second Start`);
    assert.equal(engine.result(record.state), null, "no result right after the start");
  });
}

test("every lobby game's banner colour matches its own page", async () => {
  const { themeOf } = await import("../scripts/theme-colors.mjs");
  for (const g of games) assert.equal(g.theme, themeOf(g), `${g.id}: rerun node scripts/theme-colors.mjs`);
});

test("each game's leaderboards are well formed", () => {
  for (const g of games.filter((x) => x.boards)) {
    const ids = g.boards.map((b) => b.id), modes = g.boards.flatMap((b) => b.modes);
    assert.ok(g.boards.every((b) => b.id && b.label && Array.isArray(b.modes) && b.modes.length), `${g.id}: every board has an id, a label and its modes`);
    assert.equal(new Set(ids).size, ids.length, `${g.id}: board ids are unique`);
    assert.equal(new Set(modes).size, modes.length, `${g.id}: a mode belongs to one board`);
    for (const m of Object.keys(g.scoreModes ?? {})) assert.ok(ids.includes(m), `${g.id}: scoreModes.${m} names a board`);
  }
});

test("every lobby game's settings in the hub match its party.json", async () => {
  const { partySettings } = await import("../scripts/game-options.mjs");
  for (const g of games) {
    const spec = partySettings(g.id) ?? { options: [], cosmetics: [] };
    assert.deepEqual([g.options ?? [], g.cosmetics ?? []], [spec.options, spec.cosmetics], `${g.id}: rerun node scripts/game-options.mjs`);
    if (spec.setup === false) assert.ok(!g.setup, `${g.id}: its party.json brings all setup into the hub, so it is not a setup game`);
  }
});
