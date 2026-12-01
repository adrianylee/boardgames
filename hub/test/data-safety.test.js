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
