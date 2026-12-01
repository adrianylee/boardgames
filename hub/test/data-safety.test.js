// Accounts and leaderboards live in the D1 database, apart from the hub's code: deploying the hub replaces code only.
// The two ways a deploy could still lose data are a migration that deletes rows and a config change that points the
// hub at a different (empty) database. These checks run in CI before every hub deploy.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const hub = path.resolve(import.meta.dirname, "..");
const PRODUCTION_DB = { binding: "DB", database_name: "boardgames", database_id: "312537ab-7027-4aa7-8485-021f78fb8d98", migrations_dir: "migrations" };
const DESTRUCTIVE = /\b(DROP\s+TABLE|DROP\s+COLUMN|DELETE\s+FROM|TRUNCATE|ALTER\s+TABLE\s+\S+\s+DROP|DROP\s+INDEX\s+\S+\s*;\s*$)/im;

test("the hub stays bound to the production database", () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(hub, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
  assert.deepEqual(cfg.d1_databases, [PRODUCTION_DB], "changing the D1 binding would point the hub at another database; update PRODUCTION_DB only when moving data on purpose");
});

const migrations = fs.readdirSync(path.join(hub, "migrations")).filter((f) => f.endsWith(".sql")).sort();

test("migrations are numbered once each, in order", () => {
  const numbers = migrations.map((f) => f.match(/^(\d{4})_[a-z0-9_]+\.sql$/)?.[1]);
  assert.ok(numbers.every(Boolean), `migration names look like 0007_short_name.sql: ${migrations.join(", ")}`);
  assert.deepEqual(numbers, numbers.map((_, i) => String(i + 1).padStart(4, "0")), "a renamed or skipped number would make D1 re-run or miss a migration");
});

for (const file of migrations) {
  test(`${file} keeps every account and score`, () => {
    const sql = fs.readFileSync(path.join(hub, "migrations", file), "utf8");
    if (!DESTRUCTIVE.test(sql)) return;
    assert.match(sql, /^-- keeps-data: \S.+$/m, `${file} drops or deletes something; add a "-- keeps-data: <how the rows survive>" line once the data is copied first`);
  });
}

// The admin flag is set by hand in the database, never by code, so no sign-up or setting can make another admin.
test("no hub code can make anyone an admin", () => {
  const src = fs.readdirSync(path.join(hub, "src")).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(hub, "src", f), "utf8")).join("\n");
  assert.doesNotMatch(src, /SET\s+[^;"`]*is_admin|is_admin\s*=\s*\?|ADMIN_USERNAME/i, "nothing may write is_admin from a request or a setting");
  const args = (call) => { const out = []; let depth = 0, cur = ""; for (const ch of call) { if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; continue; } if ("([{".includes(ch)) depth++; if (")]}".includes(ch)) depth--; cur += ch; } out.push(cur.trim()); return out; };
  const inserts = [...src.matchAll(/INSERT INTO users \(([^)]*)\) VALUES \([^)]*\)"\)\.bind\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)];
  assert.ok(inserts.length > 0, "the account inserts were found");
  for (const [, cols, bound] of inserts) {
    const i = cols.split(",").map((c) => c.trim()).indexOf("is_admin");
    if (i >= 0) assert.equal(args(bound)[i], "0", "a new account is never an admin");
  }
});

// Accounts and scores belong to the hub alone: no game Worker may bind the accounts database, so pushing or
// redeploying any game can neither read nor change accounts, and only the hub's migrations ever run against it.
test("only the hub is bound to the accounts database", () => {
  const root = path.resolve(hub, "..");
  const others = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "hub" && fs.existsSync(path.join(root, d.name, "wrangler.jsonc")));
  assert.ok(others.length > 40, "the game folders were found");
  for (const d of others) {
    const cfg = fs.readFileSync(path.join(root, d.name, "wrangler.jsonc"), "utf8");
    assert.ok(!cfg.includes(PRODUCTION_DB.database_id) && !/"database_name"\s*:\s*"boardgames"/.test(cfg), `${d.name} must not bind the hub's accounts database`);
  }
});
