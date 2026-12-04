import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/worker.js";

test("only a confirmed account reset drops that player's game from all-time aggregates", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const migrations = new URL("../migrations/", import.meta.url);
    for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) {
      db.exec(readFileSync(new URL(file, migrations), "utf8"));
    }
    const now = Date.now();
    const token = "test-session";
    const hash = createHash("sha256").update(token).digest("hex");
    const addUser = db.prepare("INSERT INTO users (id, username, pw_hash, pw_salt, created_at, last_seen) VALUES (?, ?, '', '', ?, ?)");
    addUser.run("alice", "Alice", now, now);
    addUser.run("bob", "Bob", now, now);
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, 'alice', ?)").run(hash, now + 60_000);

    const env = {
      DB: {
        prepare(sql) {
          const query = db.prepare(sql);
          return { bind: (...values) => ({
            first: async () => query.get(...values),
            all: async () => ({ results: query.all(...values) }),
            run: async () => query.run(...values),
          }) };
        },
      },
    };
    const request = async (path, { body, signedIn = true } = {}) => {
      const response = await worker.fetch(new Request("https://hub.test" + path, {
        method: body ? "POST" : "GET",
        headers: signedIn ? { Cookie: "sid=" + token } : {},
        body: body ? JSON.stringify(body) : undefined,
      }), env);
      const data = await response.json();
      return { status: response.status, ...data };
    };
    const game = "machi-koro-2";
    const board = "/api/leaderboard?game=" + game;
    const reset = "/api/stats/reset";
    const addMatch = db.prepare("INSERT INTO matches (id, party, game, status, started_at) VALUES (?, 'TEST', ?, 'live', ?)");
    const addResult = db.prepare("INSERT INTO results (match_id, seq, user_id, game, mode, kind, won, at, score) VALUES (?, 0, ?, ?, 'standard', 'versus', ?, ?, ?)");
    const addExtra = db.prepare("INSERT INTO result_stats (match_id, seq, user_id, game, key, value) VALUES (?, 0, ?, ?, 'built', ?)");
    addMatch.run("old", game, now - 10_000);
    addMatch.run("late", game, now - 9_000);
    addMatch.run("other-game", "azul", now - 8_000);
    addResult.run("old", "alice", game, 1, now - 5_000, 20);
    addResult.run("old", "bob", game, 0, now - 5_000, 10);
    addResult.run("other-game", "alice", "azul", 1, now - 4_000, 80);
    addExtra.run("old", "alice", game, 4);
    addExtra.run("old", "bob", game, 1);
    db.prepare("INSERT INTO history (match_id, seq, user_id, game, mode, kind, at, won, place) VALUES ('old', 0, 'alice', ?, 'standard', 'versus', ?, 1, 1)").run(game, now - 5_000);

    const original = await request(board);
    assert.equal(original.status, 200);
    assert.deepEqual(original.rows.map(({ username }) => username), ["Alice", "Bob"]);
    assert.deepEqual(await request(board + "&scope=friends&since=9999999999999"), original);
    assert.equal((await request(reset, { body: { game, confirmed: true }, signedIn: false })).status, 401);
    assert.equal((await request(reset, { body: { game } })).status, 400);
    assert.equal((await request(reset, { body: { game: "unknown-game", confirmed: true } })).status, 400);
    assert.deepEqual(await request(board), original);

    assert.equal((await request(reset, { body: { game, confirmed: true, userId: "bob" } })).status, 200);
    const cutoff = db.prepare("SELECT reset_at FROM leaderboard_resets WHERE user_id = 'alice'").get().reset_at;
    addResult.run("late", "alice", game, 1, cutoff + 1, 90);
    addExtra.run("late", "alice", game, 8);
    const after = await request(board);
    assert.deepEqual(after.rows.map(({ username }) => username), ["Bob"]);
    assert.deepEqual(after.extras, { Bob: { built: 1 } });
    const mine = await request("/api/stats/me");
    assert.equal(mine.status, 200);
    assert.deepEqual(mine.stats.map(({ game }) => game), ["azul"]);
    assert.deepEqual(mine.extras, {});
    assert.equal(mine.history[0].game, game);

    addMatch.run("new", game, cutoff + 2);
    addResult.run("new", "alice", game, 1, cutoff + 3, 30);
    addExtra.run("new", "alice", game, 3);
    const rebuilt = await request(board);
    assert.deepEqual(rebuilt.rows.map(({ username, played }) => [username, played]), [["Alice", 1], ["Bob", 1]]);
    assert.deepEqual(rebuilt.extras.Alice, { built: 3 });

    db.prepare("UPDATE match_players SET user_id = NULL WHERE user_id = ?").run("alice");
    db.prepare("DELETE FROM users WHERE id = ?").run("alice");
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM leaderboard_resets").get().count, 0);
  } finally {
    db.close();
  }
});
