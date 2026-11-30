// End-to-end smoke: starts local-server.mjs on a free port and plays every game in the lobby
// catalog through one room over real websockets, once with 2 players and once with 5.
// Exits 0 when everything held and 1 on the first failed expectation. Run: node test/smoke.mjs
// Set SMOKE_URL (for example http://127.0.0.1:8971 under `wrangler dev`) to aim the same run at a
// server that is already up, such as the Worker.
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WAIT_MS = 10000;
const EXPECTED_GAMES = ["ghost-mansion", "sweet-day", "mario-chase"];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const log = (...parts) => console.log("[smoke]", ...parts);

function startServer() {
  const child = spawn(process.execPath, ["local-server.mjs", "--port", "0"], { cwd: root, stdio: ["ignore", "pipe", "inherit"] });
  const ready = new Promise((done, fail) => {
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
      const m = out.match(/http:\/\/localhost:(\d+)/);
      if (m) done(`http://127.0.0.1:${m[1]}`);
    });
    child.on("exit", (code) => fail(new Error(`local-server exited early with code ${code}`)));
    setTimeout(() => fail(new Error("local-server did not report a port")), WAIT_MS);
  });
  return { child, ready };
}

async function post(base, path, body, headers = {}) {
  const res = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}

/** One browser tab: a seat's credentials and its socket, with everything it was sent. */
class Player {
  constructor(base, name, creds) {
    Object.assign(this, { base, name, creds, id: creds.id, frame: null, snaps: [], errors: [], closeCode: null, waiters: new Set() });
  }
  async open() {
    const ws = new WebSocket(`${this.base.replace("http", "ws")}/api/${this.creds.code}/socket?token=${this.creds.token}`);
    Object.assign(this, { ws, frame: null, snaps: [], closeCode: null });
    ws.addEventListener("message", (event) => {
      if (this.ws !== ws) return;
      const msg = JSON.parse(event.data);
      if (msg.t === "room") this.frame = msg;
      else if (msg.t === "snap") this.snaps.push(msg);
      else if (msg.t === "err") this.errors.push(msg.message);
      for (const check of this.waiters) check();
    });
    ws.addEventListener("close", (event) => {
      if (this.ws === ws) this.closeCode = event.code;
      for (const check of this.waiters) check();
    });
    await new Promise((done, fail) => {
      ws.addEventListener("open", done, { once: true });
      ws.addEventListener("error", () => fail(new Error(`${this.name}: socket refused`)), { once: true });
    });
    return ws;
  }
  /** Resolves with the predicate's first truthy value, checked on every frame this player receives. */
  until(what, predicate) {
    return new Promise((done, fail) => {
      const check = () => {
        const value = predicate();
        if (!value) return;
        clearTimeout(timer);
        this.waiters.delete(check);
        done(value);
      };
      const timer = setTimeout(() => {
        this.waiters.delete(check);
        fail(new Error(`${this.name}: timed out waiting for ${what} (phase ${this.frame?.room.phase.kind}, errors ${JSON.stringify(this.errors)})`));
      }, WAIT_MS);
      this.waiters.add(check);
      check();
    });
  }
  phase(kind) {
    return this.until(`phase ${kind}`, () => this.frame?.room.phase.kind === kind && this.frame);
  }
  send(msg) {
    this.ws.send(JSON.stringify(msg));
  }
  cmd(op, fields = {}) {
    this.send({ t: "cmd", op, ...fields });
  }
  get view() {
    return this.snaps.at(-1)?.game;
  }
  /** Waits for `count` more snapshots and returns them. */
  async moreSnaps(count) {
    const from = this.snaps.length;
    await this.until(`${count} more snapshots`, () => this.snaps.length >= from + count);
    return this.snaps.slice(from, from + count);
  }
}

/** Every numeric leaf of a view, by path. */
function numericLeaves(node, path = "", out = new Map()) {
  if (typeof node === "number") out.set(path, node);
  else if (node && typeof node === "object") for (const [key, child] of Object.entries(node)) numericLeaves(child, `${path}/${key}`, out);
  return out;
}
function changedPaths(before, after) {
  const a = numericLeaves(before), b = numericLeaves(after), changed = new Set();
  for (const path of new Set([...a.keys(), ...b.keys()])) if (a.get(path) !== b.get(path)) changed.add(path);
  return changed;
}

/**
 * Input reaches the sim: numbers in the player's own view change under held input that did not
 * change while everyone idled. Views differ per game, so this reads no field by name.
 */
async function assertInputMoves(player, slug) {
  const idle = [player.view, ...(await player.moreSnaps(8)).map((s) => s.game)];
  const ambient = new Set();
  for (let i = 1; i < idle.length; i++) for (const path of changedPaths(idle[i - 1], idle[i])) ambient.add(path);
  let seq = player.seq ?? 0;
  for (const axis of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
    const before = player.view, errors = player.errors.length, snaps = player.snaps.length;
    for (let i = 0; i < 30; i++) {
      player.send({ t: "in", seq: ++seq, axes: [axis, axis], aim: 0, held: 0, taps: [0, 0] });
      await sleep(33);
    }
    player.seq = seq;
    assert.equal(player.errors.length, errors, `${slug}: 30 input frames a second drew errors ${JSON.stringify(player.errors.slice(errors))}`);
    assert.ok(player.snaps.length - snaps >= 12, `${slug}: ${player.name} got only ${player.snaps.length - snaps} snapshots in a second`);
    const moved = [...changedPaths(before, player.view)].filter((path) => !ambient.has(path));
    if (moved.length) return moved;
  }
  assert.fail(`${slug}: ${player.name}'s input changed nothing in its own view`);
}

async function scenario(base, count) {
  const tag = `${count}p`;
  const created = await post(base, "/api/create", { name: `${tag} host` });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const code = created.body.code;
  const players = [new Player(base, `${tag}-1`, created.body)];
  for (let i = 2; i <= count; i++) {
    const joined = await post(base, `/api/${code}/join`, { name: `${tag} guest ${i}` });
    assert.equal(joined.status, 200, JSON.stringify(joined.body));
    assert.equal(joined.body.code, code);
    players.push(new Player(base, `${tag}-${i}`, joined.body));
  }
  if (count === 5) {
    const sixth = await post(base, `/api/${code}/join`, { name: "one too many" });
    assert.deepEqual([sixth.status, sixth.body.error], [400, "This room is full."]);
  }
  await Promise.all(players.map((p) => p.open()));
  const host = players[0], guests = players.slice(1), seatIds = players.map((p) => p.id);
  const lobby = await host.until("everyone online", () => host.frame?.room.seats.filter((s) => s.online).length === count && host.frame);
  assert.deepEqual(lobby.room.seats.map((s) => s.id), seatIds);
  assert.equal(lobby.room.hostSeat, host.id);
  const games = lobby.room.catalog.map((g) => g.slug);
  assert.deepEqual(games, EXPECTED_GAMES, "the lobby catalog lists the three games");

  for (const slug of games) {
    host.cmd("pickGame", { game: slug });
    await host.until(`${slug} selected in the lobby`, () => host.frame.room.game === slug && host.frame.room.phase.kind === "lobby");
    for (const guest of guests) guest.cmd("ready", { value: true });
    await host.until(`${slug} lobby check`, () => host.frame.room.check.ok);
    host.cmd("start");
    await Promise.all(players.map((p) => p.phase("countdown")));
    const live = await Promise.all(players.map((p) => p.phase("playing")));
    assert.ok(live.every((f) => f.room.phase.match.game === slug && f.room.code === code));
    const roles = live.map((f) => f.role);
    assert.deepEqual([roles.filter((r) => r === "special").length, roles.filter((r) => r === "crew").length], [1, count - 1], `${slug}: roles ${roles}`);

    for (const p of players) p.snaps = [];
    const firstSnaps = await Promise.all(players.map((p) => p.moreSnaps(3)));
    for (const snaps of firstSnaps) assert.ok(snaps[2].tick > snaps[0].tick && snaps[2].serverMs > snaps[0].serverMs, `${slug}: snapshots advance`);

    const crew = players[roles.indexOf("crew")], special = players[roles.indexOf("special")];
    const moved = await assertInputMoves(crew, slug);
    await assertInputMoves(special, slug);

    const role = crew.frame.role;
    crew.ws.close();
    const watcher = players.find((p) => p !== crew);
    await watcher.until(`${crew.name} shown offline`, () => watcher.frame.room.seats.find((s) => s.id === crew.id).online === false);
    const resumed = await post(base, `/api/${code}/resume`, { token: crew.creds.token });
    assert.deepEqual(resumed, { status: 200, body: { code, id: crew.id, token: crew.creds.token } });
    await crew.open();
    const back = await crew.until("room frame after reconnect", () => crew.frame);
    assert.deepEqual([back.you, back.role, back.room.phase.kind], [crew.id, role, "playing"], `${slug}: reconnect restores the seat and role`);
    await crew.moreSnaps(2);
    crew.seq = 0;
    await assertInputMoves(crew, slug);

    host.cmd("endMatch");
    const ended = await Promise.all(players.map((p) => p.phase("matchEnd")));
    assert.ok(ended.every((f) => f.room.phase.reason === "hostEnded"));
    assert.deepEqual(ended[0].room.seats.map((s) => s.id), seatIds, `${slug}: same seats after the match`);
    log(`${tag} ${slug}: started, input moved ${moved.length} view numbers, reconnect kept role ${role}, host ended`);
  }

  host.cmd("toLobby");
  const end = await host.phase("lobby");
  assert.deepEqual([end.room.code, end.room.seats.map((s) => s.id), end.room.hostSeat], [code, seatIds, host.id], "one room, same seats, same host across all games");

  const firstTabClosed = new Promise((done) => host.ws.addEventListener("close", (event) => done(event.code), { once: true }));
  await host.open();
  assert.equal(await firstTabClosed, 4001, "the older tab is closed with 4001");
  await host.until("room frame on the new tab", () => host.frame);
  log(`${tag}: a second tab took over the host seat`);

  for (const p of players) p.ws.close();
  return code;
}

const target = process.env.SMOKE_URL ? new URL(process.env.SMOKE_URL).origin : null;
const { child, ready } = target ? { child: null, ready: Promise.resolve(target) } : startServer();
let failed = false;
try {
  const base = await ready;
  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal((await post(base, "/api/create", { name: "x" }, { Origin: "http://evil.example" })).status, 403, "a foreign origin is rejected");
  assert.equal((await post(base, "/api/ZZZZ/join", { name: "x" })).status, 404);
  const registry = await fetch(`${base}/shared/registry.js`);
  assert.ok(registry.ok && registry.headers.get("content-type").includes("javascript"), "static files are served");
  const refused = new WebSocket(`${base.replace("http", "ws")}/api/ZZZZ/socket?token=nope`);
  await new Promise((done) => refused.addEventListener("error", done, { once: true }));
  log(`server up at ${base}`);
  const codes = await Promise.all([scenario(base, 2), scenario(base, 5)]);
  log(`PASS rooms ${codes.join(" and ")}: 3 games each with 2 and 5 players`);
} catch (err) {
  failed = true;
  console.error("[smoke] FAIL", err);
} finally {
  child?.kill();
}
process.exit(failed ? 1 : 0);
