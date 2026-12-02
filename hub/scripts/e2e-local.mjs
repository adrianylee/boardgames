// End-to-end check against `node scripts/dev.mjs the-mind azul`: a host and a guest share a lobby, the lobby's Start seats
// both at The Mind's setup screen, the table's own Start begins it, the finished game reaches the leaderboard, a rename
// shows up in the guest's lobby and on the leaderboard, then the name is put back.
// Uses the TEST_HOST=<username>:<password> line in hub/.dev.vars.
//   node scripts/e2e-local.mjs
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const HUB = "http://localhost:8787";
const vars = fs.readFileSync(path.join(import.meta.dirname, "../.dev.vars"), "utf8");
const [user, pass] = vars.match(/TEST_HOST=([^:\s]+):(\S+)/).slice(1);
const origins = JSON.parse(vars.match(/^GAME_ORIGINS=(.+)$/m)[1]);
let cookie = "";

async function call(url, body, headers = {}) {
  const res = await fetch(url, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", Cookie: cookie, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const set = res.headers.get("set-cookie");
  if (set?.startsWith("sid=")) cookie = set.split(";")[0];
  const data = await res.json();
  if (!res.ok) throw Error(`${url}: ${data.error}`);
  return data;
}

function socket(url) {
  // Each wait reads frames in order from where the last one matched, so a stale frame never satisfies a later step.
  const ws = new WebSocket(url), frames = [];
  let seen = 0, waiter = null;
  const check = () => {
    if (!waiter) return;
    const i = frames.findIndex((m, k) => k >= seen && waiter.test(m));
    if (i < 0) return;
    seen = i + 1;
    const w = waiter; waiter = null; w.resolve(frames[i]);
  };
  ws.onmessage = (e) => { if (e.data !== "pong") { frames.push(JSON.parse(e.data)); check(); } };
  const until = (test, label, ms = 8000) => new Promise((resolve, reject) => {
    waiter = { test, resolve };
    check();
    setTimeout(() => reject(Error(`timed out waiting for ${label}`)), ms);
  });
  return { ws, frames, until, send: (m) => ws.send(JSON.stringify(m)), opened: new Promise((r) => (ws.onopen = r)) };
}
const state = (m) => m.type === "state";

await call(`${HUB}/api/login`, { username: user, password: pass });
const name = (await call(`${HUB}/api/me`)).user.name;
const host = await call(`${HUB}/api/party`, {});
const guestSeat = await fetch(`${HUB}/api/party/${host.code}/join`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "E2E Guest" }) }).then((r) => r.json());
const H = socket(`ws://localhost:8787/api/party/${host.code}/socket?token=${host.token}`);
const G = socket(`ws://localhost:8787/api/party/${host.code}/socket?token=${guestSeat.token}`);
await Promise.all([H.opened, G.opened]);
await H.until((m) => state(m) && m.state.members.filter((x) => x.online).length === 2, "both in the lobby");

H.send({ type: "pick", game: "the-mind" });
H.send({ type: "start" });
const [hs, gs] = await Promise.all([H.until((m) => state(m) && m.state.match?.ticket, "host ticket"), G.until((m) => state(m) && m.state.match?.ticket, "guest ticket")]);

const game = origins["the-mind"];
const seats = await Promise.all([hs, gs].map((f) => call(`${game}/api/party/seat`, { token: f.state.match.ticket }, { Cookie: "" })));
const tables = seats.map((s) => socket(`${game.replace("http", "ws")}/api/${s.code}/socket?token=${s.token}`));
await Promise.all(tables.map((t) => t.opened));
await tables[0].until((m) => state(m) && m.state.phase === "lobby" && m.state.players.length === 2, "both players on The Mind's setup screen");
tables[0].send({ type: "start" });
const playing = await tables[1].until((m) => state(m) && m.state.phase !== "lobby", "the host's Start on the setup screen");
console.log(`ok: the lobby's Start seated both players on The Mind's setup screen, and its own Start began the game (phase "${playing.state.phase}")`);

await assert.rejects(call(`${game}/api/${seats[0].code}/join`, { name: "Gatecrasher" }, { Cookie: "" }), /belongs to a lobby/);
console.log("ok: the lobby's table refuses a direct join");

const mindRow = async () => (await call(`${HUB}/api/leaderboard?game=the-mind`)).rows.find((r) => r.username === name);
const before = (await mindRow())?.played ?? 0;
const latest = (t) => t.frames.filter(state).at(-1)?.state;
const acted = new Set();
const once = (t, key, msg) => { if (!acted.has(key)) { acted.add(key); t.send(msg); } };
for (const until = Date.now() + 30000; Date.now() < until; await new Promise((r) => setTimeout(r, 100))) {
  const [a, b] = tables.map(latest), v = `${a.level}:${a.lives}:${a.played?.length ?? 0}`;
  if (a.phase === "lost" || a.phase === "won") break;
  if (a.phase === "focus") tables.forEach((t, i) => once(t, `ready${i}:${v}`, { type: "ready" }));
  if (a.phase === "level") once(tables[0], `next:${v}`, { type: "next" });
  if (a.phase === "play") {
    const low = (s) => s.players.find((p) => p.id === s.me)?.hand?.[0] ?? -1;
    const i = low(a) >= low(b) ? 0 : 1, s = i ? b : a;
    if (low(s) > 0) once(tables[i], `play:${v}`, { type: "play", value: low(s) });
  }
}
const ended = latest(tables[0]);
assert.ok(ended.phase === "lost" || ended.phase === "won", "The Mind reached its end");
let row;
for (let i = 0; i < 40 && (row = await mindRow())?.played !== before + 1; i++) await new Promise((r) => setTimeout(r, 250));
assert.equal(row?.played, before + 1, "the finished game reached the leaderboard once");
assert.equal(row.unit, "levels", "co-op rows carry their unit");
assert.ok(row.best >= ended.level - 1, "the furthest level is at least this game's");
console.log(`ok: a finished Mind game counted (${row.played} games, furthest ${row.best} ${row.unit})`);

const renamed = `${name}-e2e`.slice(0, 20);
try {
  await call(`${HUB}/api/account`, { name: renamed });
  H.send({ type: "refresh-name" });
  await G.until((m) => state(m) && m.state.members.some((x) => x.name === renamed), "the guest to see the new name");
  console.log("ok: the rename reached the guest's lobby without a reload");
  const board = await call(`${HUB}/api/leaderboard?game=the-mind`);
  assert.ok(board.rows.some((r) => r.username === renamed), "leaderboard shows the new name");
  assert.ok(!board.rows.some((r) => r.username === name), "and not the old one");
  console.log("ok: The Mind leaderboard shows the new name");

  H.send({ type: "lobby" });
  await G.until((m) => state(m) && !m.state.match, "the host to bring everyone back after the game ended");
  H.send({ type: "pick", game: "azul" });
  H.send({ type: "start" });
  await Promise.all([H, G].map((s) => s.until((m) => state(m) && m.state.match?.game === "azul" && m.state.match.ticket, "an Azul ticket")));
  console.log("ok: after The Mind ended, Back to lobby and one Start moved the whole lobby to Azul");
} finally {
  await call(`${HUB}/api/account`, { name });
  for (const s of [H, G, ...tables]) s.ws.close();
  console.log("name restored, sockets closed");
}
