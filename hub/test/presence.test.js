import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import vm from "node:vm";
import { friendRoutes } from "../src/friends.js";

function database() {
  const db = new DatabaseSync(":memory:");
  for (const name of ["0001_init", "0006_admin", "0007_display_names", "0008_friends"]) {
    db.exec(readFileSync(new URL("../migrations/" + name + ".sql", import.meta.url), "utf8"));
  }
  const prepare = (sql) => ({
    bind: (...args) => {
      const statement = db.prepare(sql);
      return {
        execute: () => sql.startsWith("SELECT") ? { results: statement.all(...args) } : statement.run(...args),
        all: async () => ({ results: statement.all(...args) }),
      };
    },
  });
  return { db, env: { DB: { prepare, batch: async (statements) => statements.map((statement) => statement.execute()) } } };
}

test("one active heartbeat records presence and returns waiting invites and the friend roster", async () => {
  const { db, env } = database();
  try {
    const now = Date.now();
    db.prepare("INSERT INTO users (id, username, display_name, pw_hash, pw_salt, created_at, party, last_seen) VALUES ('host', 'host', 'Host', '', '', 0, 'ABCD', ?), ('guest', 'guest', 'Guest', '', '', 0, NULL, 0)").run(now);
    db.exec("INSERT INTO friends VALUES ('guest', 'host', 0)");
    db.prepare("INSERT INTO invites (id, from_id, to_id, party, created_at, expires_at) VALUES ('invite', 'host', 'guest', 'ABCD', ?, ?)").run(now, now + 60_000);
    const heartbeat = async (body) => (await friendRoutes("/api/presence", new Request("https://hub/api/presence", {
      method: "POST", body: JSON.stringify(body),
    }), env, { id: "guest" })).json();

    const idle = await heartbeat({ away: true, includeFriends: true, party: "ABCD" });
    assert.equal(idle.invites[0].id, "invite");
    assert.equal(idle.friends, undefined);
    assert.equal(db.prepare("SELECT last_seen FROM users WHERE id = 'guest'").get().last_seen, 0);

    const active = await heartbeat({ away: false, includeFriends: true, party: "ABCD" });
    assert.deepEqual(active.invites, idle.invites);
    assert.deepEqual(active.friends, [{ id: "host", name: "Host", online: true, inLobby: true, lastSeen: now }]);
    const row = db.prepare("SELECT party, last_seen FROM users WHERE id = 'guest'").get();
    assert.equal(row.party, "ABCD");
    assert.ok(row.last_seen >= now);
  } finally {
    db.close();
  }
});

const browserSource = readFileSync(new URL("../public/friends.js", import.meta.url), "utf8")
  .replace(/^import .*$/m, "").replaceAll("export function ", "function ");

function browser() {
  let now = 1_000_000, next, user = { id: "player" }, party = null;
  const calls = [], listeners = {};
  const document = {
    hidden: false, body: { insertAdjacentHTML() {} }, querySelector: () => null,
    addEventListener: (event, callback) => { listeners[event] = callback; },
  };
  const vmContext = {
    document, location: { hash: "" }, Date: { now: () => now }, esc: String,
    addEventListener: document.addEventListener,
    setTimeout: (task, delay) => { next = { task, delay }; return next; },
    clearTimeout: (timer) => { if (next === timer) next = undefined; },
    hubMock: {
      me: () => user, party: () => party, renderLobby() {},
      api(path, body) {
        let resolve;
        const response = new Promise((done) => { resolve = done; });
        calls.push({ path, body, resolve: () => resolve({ friends: [], invites: [] }) });
        return response;
      },
    },
  };
  vm.runInNewContext(browserSource + "\ninitFriends(hubMock);", vmContext);
  return {
    document, calls, listeners,
    refresh: () => vm.runInNewContext("refreshFriends();", vmContext),
    delay: () => next?.delay,
    pass: (ms) => { now += ms; },
    fire: () => next.task(),
    signOut: () => { user = null; },
    join: () => { party = { code: "ABCD" }; },
  };
}

test("a single poll runs at a time and waking an idle tab refreshes immediately", async () => {
  const page = browser();
  const finish = async (i) => { page.calls[i].resolve(); await new Promise(setImmediate); };

  page.refresh();
  assert.equal(page.calls[0].path, "/api/presence");
  assert.equal(page.calls[0].body.includeFriends, true);
  await finish(0);
  assert.equal(page.delay(), 60_000);

  page.pass(5 * 60_000);
  page.fire();
  assert.equal(page.calls[1].body.away, true);
  assert.equal(page.calls[1].body.includeFriends, false);
  await finish(1);
  assert.equal(page.delay(), 5 * 60_000);

  page.listeners.pointerdown();
  assert.equal(page.calls.length, 3);
  assert.equal(page.calls[2].body.away, false);
  page.join();
  page.refresh();
  page.refresh();
  assert.equal(page.calls.length, 3, "lobby updates queue behind the current request");
  await finish(2);
  assert.equal(page.calls.length, 4, "queued lobby updates coalesce");
  assert.equal(page.calls[3].body.party, "ABCD");
  await finish(3);
  assert.equal(page.delay(), 60_000);

  page.document.hidden = true;
  page.listeners.visibilitychange();
  assert.equal(page.delay(), 5 * 60_000);
  page.fire();
  assert.equal(page.calls[4].body.away, true);
  await finish(4);
  page.signOut();
  page.refresh();
  assert.equal(page.delay(), undefined);
});
