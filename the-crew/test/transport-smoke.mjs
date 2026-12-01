// End to end against `wrangler dev`: saved lobbies, PIN claims, the three-lobby cap, real play over sockets, persistence.
import assert from "node:assert/strict";
import { decide } from "./policy.mjs";

const base = process.env.BASE || "http://127.0.0.1:8963";
const stamp = Date.now().toString(36);
async function post(route, body) {
  const r = await fetch(base + route, { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
}
const lobbies = async () => (await fetch(base + "/api/lobbies")).json();

class Client {
  constructor(seat) { this.seat = seat; this.state = null; this.errors = []; this.waiters = []; this.auto = false; this.busy = false; }
  async open() {
    this.ws = new WebSocket(base.replace("http", "ws") + `/api/${this.seat.code}/socket?token=${this.seat.token}`);
    this.ws.onmessage = (e) => {
      if (e.data === "pong") return;
      const m = JSON.parse(e.data);
      if (m.type === "error") { this.errors.push(m.message); if (this.auto) this.later(250); }
      if (m.type !== "state") return;
      this.state = m.state;
      for (const w of [...this.waiters]) if (w.check(this.state)) { clearTimeout(w.timer); this.waiters.splice(this.waiters.indexOf(w), 1); w.resolve(this.state); }
      if (this.auto) this.later();
    };
    await this.wait((s) => !!s);
    return this;
  }
  later(ms = 40) {
    clearTimeout(this.t);
    this.t = setTimeout(() => this.step(), ms);
  }
  step() {
    const a = this.state && decide(this.state);
    if (a) this.ws.send(JSON.stringify(a));
  }
  wait(check, ms = 20000) {
    if (this.state && check(this.state)) return Promise.resolve(this.state);
    return new Promise((resolve, reject) => {
      const w = { check, resolve, timer: setTimeout(() => reject(Error("timeout; stage " + this.state?.game?.stage + " errors " + this.errors.slice(-3).join(" | "))), ms) };
      this.waiters.push(w);
    });
  }
  send(a) { this.ws.send(JSON.stringify(a)); }
  close() { this.ws.close(); }
}

const created = [];
try {
  const mk = async (name, pin = "1234") => {
    const r = await post("/api/create", { name: "Host", save: { name, pin } });
    if (r.status === 200) created.push(r.code);
    return r;
  };
  const before = (await lobbies()).lobbies.length;
  const free = 3 - before;
  assert.ok(free >= 1, "start from a server with a free saved-lobby slot");
  const a = await mk("Reef " + stamp);
  assert.equal(a.status, 200);
  assert.equal((await post("/api/create", { name: "Dup", save: { name: "Reef " + stamp, pin: "1111" } })).status, 409);
  assert.equal((await post("/api/create", { name: "Bad", save: { name: "x", pin: "12" } })).status, 400);
  for (let i = 1; i < free; i++) assert.equal((await mk(`Filler ${i} ${stamp}`)).status, 200);
  const full = await post("/api/create", { name: "Late", save: { name: "One too many " + stamp, pin: "1234" } });
  assert.equal(full.status, 409);
  assert.match(full.error, /Delete one/);
  const casual = await post("/api/create", { name: "Casual" });
  assert.equal(casual.status, 200, "unsaved tables are not capped");
  assert.equal((await lobbies()).lobbies.length, 3);

  assert.equal((await post(`/api/${a.code}/join`, { name: "Ana" })).status, 403);
  assert.equal((await post(`/api/${a.code}/claim`, { pin: "0000", name: "Ana" })).status, 403);
  const ana = await post(`/api/${a.code}/claim`, { pin: "1234", name: "Ana" });
  const bo = await post(`/api/${a.code}/claim`, { pin: "1234", name: "Bo" });
  assert.equal(ana.status, 200); assert.equal(bo.status, 200);

  const clients = await Promise.all([a, ana, bo].map((s) => new Client(s).open()));
  const host = clients[0];
  assert.equal(host.state.players.length, 3);
  assert.equal(host.state.lobby.persistent, true);
  assert.equal(host.state.lobby.name, "Reef " + stamp);
  clients.forEach((c) => (c.auto = true));
  host.send({ type: "start", mission: 1 });
  await host.wait((s) => s.progress.totalAttempts >= 2, 90000);
  assert.ok(host.state.progress.totalAttempts >= 1);
  host.send({ type: "toLobby" });
  clients.forEach((c) => (c.auto = false));
  await host.wait((s) => s.phase === "lobby");
  await new Promise((r) => setTimeout(r, 300));
  const attempts = host.state.progress.totalAttempts, completed = host.state.progress.completed, gameN = host.state.game.n;
  const listed = (await lobbies()).lobbies.find((l) => l.code === a.code);
  assert.equal(listed.completed, completed);
  assert.equal(listed.totalAttempts, attempts);
  assert.deepEqual(listed.players, ["Host", "Ana", "Bo"]);
  clients.forEach((c) => c.close());

  // the same group comes back later on fresh devices
  const back = await Promise.all([0, 1, 2].map(async (i) => new Client(await post(`/api/${a.code}/claim`, { pin: "1234", seat: i })).open()));
  assert.equal(back[1].state.you, 1);
  assert.equal(back[1].state.progress.totalAttempts, attempts);
  assert.equal(back[1].state.progress.missions[gameN].attempts >= 1, true);
  assert.equal(back[1].state.hasGame, true);
  back[0].send({ type: "start" });
  await back[0].wait((s) => s.phase === "game" && s.game.n === gameN);
  back[0].send({ type: "toLobby" });
  back[0].send({ type: "forget" });
  await back[0].wait((s) => !s.lobby.persistent);
  assert.equal((await lobbies()).lobbies.some((l) => l.code === a.code), false, "forgetting frees the slot");
  created.splice(created.indexOf(a.code), 1);
  const again = await mk("Reborn " + stamp);
  assert.equal(again.status, 200);
  back.forEach((c) => c.close());

  console.log(JSON.stringify({ result: "PASS", attempts, savedCap: 3, claimed: true, persisted: true, freedSlot: true }));
} finally {
  for (const code of created) {
    try {
      const seat = await post(`/api/${code}/claim`, { pin: "1234", seat: 0 });
      const c = await new Client(seat).open();
      c.send({ type: "forget" });
      await new Promise((r) => setTimeout(r, 300));
      c.close();
    } catch {}
  }
}
process.exit(0);
