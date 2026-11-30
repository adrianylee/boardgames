// End-to-end check against `npm run dev`: a host and a guest share a lobby, one Start puts both at The Mind's table
// already playing, a rename shows up in the guest's lobby and on the leaderboard, then the name is put back.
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
const playing = await tables[1].until((m) => state(m) && m.state.phase !== "lobby", "the game to start on its own");
assert.equal(playing.state.players.length, 2, "both lobby members are seated");
console.log(`ok: one Start seated both players and The Mind began (phase "${playing.state.phase}")`);

await assert.rejects(call(`${game}/api/${seats[0].code}/join`, { name: "Gatecrasher" }, { Cookie: "" }), /belongs to a lobby/);
console.log("ok: the lobby's table refuses a direct join");

const renamed = `${user}-e2e`.slice(0, 20);
try {
  await call(`${HUB}/api/account`, { username: renamed });
  H.send({ type: "refresh-name" });
  await G.until((m) => state(m) && m.state.members.some((x) => x.name === renamed), "the guest to see the new name");
  console.log("ok: the rename reached the guest's lobby without a reload");
  const board = await call(`${HUB}/api/leaderboard?game=the-mind`);
  assert.ok(board.rows.some((r) => r.username === renamed), "leaderboard shows the new name");
  assert.ok(!board.rows.some((r) => r.username === user), "and not the old one");
  console.log("ok: The Mind leaderboard shows the new name");

  H.send({ type: "propose-exit" });
  G.send({ type: "vote", yes: true });
  await G.until((m) => state(m) && !m.state.match, "the vote to bring everyone back");
  H.send({ type: "pick", game: "azul" });
  H.send({ type: "start" });
  await Promise.all([H, G].map((s) => s.until((m) => state(m) && m.state.match?.game === "azul" && m.state.match.ticket, "an Azul ticket")));
  console.log("ok: after leaving The Mind, one Start moved the whole lobby to Azul");
} finally {
  await call(`${HUB}/api/account`, { username: user });
  for (const s of [H, G, ...tables]) s.ws.close();
  console.log("name restored, sockets closed");
}
