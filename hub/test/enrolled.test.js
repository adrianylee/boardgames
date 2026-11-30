import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const games = JSON.parse(fs.readFileSync(path.join(root, "hub/public/games.json"), "utf8")).filter((g) => g.party);
const embed = fs.readFileSync(path.join(root, "shared/party/embed.js"), "utf8");

for (const g of games) {
  test(`${g.id} is wired for party lobbies`, () => {
    const dir = path.join(root, g.id);
    assert.equal(fs.readFileSync(path.join(dir, "public/party-embed.js"), "utf8"), embed, "party-embed.js matches shared/party/embed.js (rerun enroll.mjs)");
    assert.match(fs.readFileSync(path.join(dir, "public/index.html"), "utf8"), /<script src="\/party-embed\.js"[^>]*data-app=/, "index.html loads the game through party-embed.js");
    assert.match(fs.readFileSync(path.join(dir, "src/engine.js"), "utf8"), /export (function|const) result\b/, "engine exports result(state)");
    assert.match(fs.readFileSync(path.join(dir, "wrangler.jsonc"), "utf8"), /"binding": "PLATFORM"/, "wrangler.jsonc binds the platform");
  });
}
