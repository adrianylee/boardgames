import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { seatRoom, autoStart, seatLate, trackResult, inSetup } from "../../shared/party/server.js";
import { seats, defaultOptions, defaultCosmetics } from "../src/games.js";

const root = path.resolve(import.meta.dirname, "../..");
const games = JSON.parse(fs.readFileSync(path.join(root, "hub/public/games.json"), "utf8")).filter((g) => g.party);
const embed = fs.readFileSync(path.join(root, "shared/party/embed.js"), "utf8");
const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");
const exists = (...p) => fs.existsSync(path.join(root, ...p));

const fix = (id) => `(node shared/party/enroll.mjs ${id} does this; see "Add a game to the hub" in shared/party/README.md)`;
const sources = (id) => ["src", "worker"].filter((d) => exists(id, d)).flatMap((d) => fs.readdirSync(path.join(root, id, d), { recursive: true }).filter((f) => /\.(m?js|ts)$/.test(f)).map((f) => read(id, d, f))).join("\n");

for (const g of games) {
  test(`${g.id} is wired for party lobbies`, async () => {
    assert.equal(read(g.id, "public/party-embed.js"), embed, `${g.id}/public/party-embed.js differs from shared/party/embed.js: run node shared/party/copy-embed.mjs`);
    const html = ["public/index.html", "index.html"].filter((f) => exists(g.id, f)).map((f) => read(g.id, f)).join("\n");
    assert.match(html, /<script src="\/party-embed\.js"[^>]*data-app=/, `${g.id}'s page must load the game through <script src="/party-embed.js" data-app="..."> in place of its main script tag (node shared/party/enroll.mjs ${g.id} prints the tag to use)`);
    assert.ok(html.match(/<script src="\/party-embed\.js"[^>]*>/)?.[0].includes(` data-game="${g.id}"`), `${g.id}'s embed tag needs data-game="${g.id}", so a direct visit goes to its page on the hub: run node shared/party/copy-embed.mjs`);
    assert.match(read(g.id, "wrangler.jsonc"), /"binding": "PLATFORM"/, `${g.id}/wrangler.jsonc needs "services": [{ "binding": "PLATFORM", "service": "boardgames" }] to report results ${fix(g.id)}`);
    const worker = sources(g.id);
    for (const hook of ["/api/party/seat", "trackResult", ...(g.setup ? [] : ["autoStart"])]) assert.ok(worker.includes(hook), `${g.id}'s worker never uses ${hook} ${fix(g.id)}`);
    assert.match(worker, /\b(?:flushResults|GameRoom|RoomStore)\b/, `${g.id} must deliver queued results ${fix(g.id)}`);
    if (g.setup) assert.match(worker, /trackResult\([^,;]+,[^,;]+,\s*[^\s)]/, `${g.id} opens on its setup screen, so its worker must call trackResult(record, result, { join }) to tell the hub when the table is open, full or begun`);
    const enginePath = path.join(root, g.id, "src/engine.js");
    const exported = (fs.existsSync(enginePath) && typeof (await import(pathToFileURL(enginePath))).result === "function") || /export\s+(async\s+)?(function|const)\s+result\b|export\s*\{[^}]*\bresult\b/.test(worker);
    assert.ok(exported, `${g.id} must export result(state) from its engine, returning null mid-game and the report at the end (see "The result shape" in shared/party/README.md)`);
  });

  // Games on the shared engine shape can be checked without a server: seat the smallest legal table from a ticket,
  // and the single Start should begin the game with no result yet.
  const enginePath = path.join(root, g.id, "src/engine.js");
  test(`${g.id} starts from one lobby Start and reports nothing mid-game`, async (t) => {
    if (!fs.existsSync(enginePath)) return t.skip("no src/engine.js");
    const engine = await import(pathToFileURL(enginePath));
    if (!engine.createRoom || !engine.join || !engine.act || !engine.result) return t.skip("engine is not on the shared createRoom/join/act shape");
    const n = Math.max(2, seats(g.players)[0]);
    const r = Array.from({ length: n }, (_, i) => ({ p: `p${i}`, n: `Player ${i + 1}` }));
    const picks = defaultCosmetics(g, r.map((x) => x.p));
    for (const x of r) x.c = picks[x.p];
    const configure = engine.configure ?? engine.partyConfigure;
    const record = { state: seatRoom({ c: "TEST", r, o: defaultOptions(g) }, { createRoom: engine.createRoom, join: engine.join, configure }), party: { auto: !g.setup } };
    assert.equal(engine.result(record.state), null, "no result in the lobby");
    const online = r.map((x) => x.p);
    autoStart(record, online, engine.partyAct ? (s, id, a) => engine.partyAct(s, id, a, online) : engine.act);
    if (!g.setup) assert.notEqual(record.state.phase, "lobby", `${n} players start without a second Start`);
    assert.equal(engine.result(record.state), null, "no result right after the start");
  });

  // A game with settings opens on its own setup screen. Until its own Start, people who join the lobby late are seated
  // (while there's room); once it starts the table reports that it began and turns latecomers away.
  if (g.setup) test(`${g.id} seats latecomers during its setup, then reports that it began`, async (t) => {
    if (!fs.existsSync(enginePath)) return t.skip("no src/engine.js");
    const engine = await import(pathToFileURL(enginePath));
    if (!engine.createRoom || !engine.join || !engine.act || !engine.result) return t.skip("engine is not on the shared createRoom/join/act shape");
    const [min, max] = seats(g.players), open = engine.partyOpen ?? inSetup, join = engine.partyJoin ?? engine.join;
    const ticket = (r, you) => ({ c: "TEST", r, o: defaultOptions(g), a: false, you });
    const r = [{ p: "p0", n: "Player 1" }];
    const record = { state: seatRoom(ticket(r), { createRoom: engine.createRoom, join, configure: engine.configure ?? engine.partyConfigure }), party: { m: "m1", g: g.id, auto: false, seq: 0, outbox: [] } };
    assert.ok(open(record.state), "the table opens on its setup screen");
    const target = Math.max(2, min);
    for (let i = 1; i < target; i++) {
      r.push({ p: `p${i}`, n: `Player ${i + 1}` });
      assert.equal(seatLate(record, ticket(r, `p${i}`), { join, open }), null, `latecomer ${i} is seated during setup`);
    }
    const ids = (s) => JSON.stringify(s).includes("p1");
    assert.ok(ids(record.state), "the latecomer is at the table");
    if (Number.isFinite(max) && max <= 12) {
      const full = structuredClone(record);
      const rr = [...r];
      // The hub stops at the game's listed maximum. A mode may seat fewer: then the table reports itself full first.
      for (let i = target; i < max; i++) {
        rr.push({ p: `p${i}`, n: `Player ${i + 1}` });
        if (seatLate(full, ticket(rr, `p${i}`), { join, open }) === null) continue;
        trackResult(full, engine.result, { join, open });
        assert.equal(full.party.outbox.at(-1)?.table, "full", `refusing seat ${i + 1}, the table had already said it was full`);
        break;
      }
    }
    trackResult(record, engine.result, { join, open });
    const first = record.party.outbox.map((x) => x.table);
    assert.ok(["open", "full"].includes(first[0]) && first.length === 1, "the table tells the hub whether it has room for latecomers");
    // The default mode may need a bigger table (teams), so the host waits for more latecomers before Start works.
    const act = engine.partyAct ? (s, id, a) => engine.partyAct(s, id, a, r.map((x) => x.p)) : engine.act;
    for (let i = r.length; ; i++) {
      try { act(record.state, "p0", { type: "start" }); break; } catch (e) {
        if (i >= Math.min(max, 12)) throw e;
        r.push({ p: `p${i}`, n: `Player ${i + 1}` });
        assert.equal(seatLate(record, ticket(r, `p${i}`), { join, open }), null, `latecomer ${i} is seated during setup`);
      }
    }
    assert.ok(!open(record.state), "the table's own Start ends its setup");
    trackResult(record, engine.result, { join, open });
    trackResult(record, engine.result, { join, open });
    assert.equal(record.party.outbox.filter((x) => x.table === "begun").length, 1, "the table tells the hub, once, that it began");
    r.push({ p: "late", n: "Too Late" });
    assert.notEqual(seatLate(record, ticket(r, "late"), { join, open }), null, "after the start latecomers wait for the next game");
  });
}

test("every lobby game's banner colour matches its own page", async () => {
  const { themeOf } = await import("../scripts/theme-colors.mjs");
  for (const g of games) assert.equal(g.theme, themeOf(g), `${g.id}: rerun node scripts/theme-colors.mjs`);
});

test("each game has the requested mode leaderboards", () => {
  const boards = {
    wavelength: ["versus", "coop"],
    "wits-and-wagers": ["standard", "pvp"],
    "spot-it": ["standard", "time-trial"],
    "shadows-in-the-forest": ["team", "solo", "board"],
    "last-call": ["cards", "dice", "gilded-bid"],
    "tiny-towns": ["standard", "solo"],
    porkerface: ["pepper", "pest", "hs"],
  };
  for (const [id, modes] of Object.entries(boards))
    assert.deepEqual(games.find((g) => g.id === id).boards.map((b) => b.id), modes, id);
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
    assert.equal(!!g.setup, !!(spec.options.length || spec.cosmetics.length), `${g.id}: a game with settings opens on its own setup screen (rerun node scripts/game-options.mjs)`);
  }
});

test("every game folder that loads party-embed.js has a lobby card in hub/public/games.json", () => {
  const listed = new Set(games.map((g) => g.id));
  const loose = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && exists(d.name, "public/party-embed.js") && !exists(d.name, ".no-deploy")).map((d) => d.name).filter((id) => !listed.has(id));
  assert.deepEqual(loose, [], `append a card with "party": true for each of these at the end of hub/public/games.json, since the shelf keeps that order (node shared/party/enroll.mjs <folder> does it)`);
});
