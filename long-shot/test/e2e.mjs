// End-to-end: real HTTP + WebSocket clients against `wrangler dev` (default http://127.0.0.1:8937).
// Socket bots and server bots play whole races with the engine's own `botMove`. Every frame is checked for leaks.
// JOIN=ABCD seats socket bots at an existing table (for example one a browser opened) and plays until it ends.
import assert from "node:assert/strict";
import { botMove, TRACK } from "../src/engine.js";

const BASE = process.env.BASE ?? "http://127.0.0.1:8937";
const WS = BASE.replace(/^http/, "ws");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const secrets = [];
const stats = { frames: 0, races: 0, rounds: 0, reconnects: 0, covered: 0, nudges: 0, congrats: 0, kinds: {}, sets: new Set(), events: new Set(), setups: 0, hiddenLucky: 0 };

class Bot {
  constructor(name, { delay = 5 } = {}) { Object.assign(this, { name, delay, S: null, errors: [], sentAt: -1, cheers: 0, frames: 0 }); }
  async sit(code) {
    const j = await post(code ? `/api/${code}/join` : "/api/create", { name: this.name });
    assert.equal(j.status, 200, JSON.stringify(j));
    Object.assign(this, { code: j.code, id: j.id, token: j.token });
    secrets.push(j.id, j.token);
    return this.open();
  }
  async open() {
    this.ws = new WebSocket(`${WS}/api/${this.code}/socket?token=${this.token}`);
    this.ws.onmessage = (e) => this.receive(e.data);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    return this;
  }
  send(a) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(a)); }
  receive(raw) {
    const m = JSON.parse(raw);
    if (m.type === "error") return this.errors.push(m.message);
    if (m.type === "congrats") { this.cheers = m.n; return; }
    if (m.type !== "state") return;
    for (const x of secrets) assert.ok(!raw.includes(x), `${this.name} was sent a seat id or token`);
    assert.ok(!/"source"|generated|Generated/.test(raw), "where a card's text came from is never sent");
    const s = m.state;
    stats.frames++; this.frames++;
    assert.equal(s.players[s.you].name, this.name, "each seat sees itself");
    if (s.phase === "play") {
      // Lucky numbers are picked by everyone at once. Otherwise one seat moves at a time.
      if (s.step === "setup" && s.setup.k === "lucky") assert.equal(s.legal != null, s.setup.todo.includes(s.you));
      else assert.equal(s.legal != null, s.waiting === s.you, "only the seat to move is told its options");
      stats.sets.add(s.race.set); if (s.event) stats.events.add(s.event);
      s.players.forEach((p, i) => { if (i !== s.you) { assert.equal(p.lucky, null, "another seat's lucky number stays hidden"); assert.equal(p.luckyPot, 0); if (s.event === "lucky" && s.step !== "setup") stats.hiddenLucky++; } });
      assert.ok(!s.events.some((e) => e.t === "lucky" && e.by !== s.you), "another seat's lucky win is not sent");
      assert.ok(s.finish.length <= 3);
      for (const h of s.horses) assert.ok(h.pos >= 0 && h.pos <= TRACK);
      for (const p of s.players) assert.ok(p.money >= 0 && p.wilds <= 3);
    }
    this.S = s;
    clearTimeout(this.nt);
    if (this.nudger && s.phase === "play" && s.waiting !== s.you) { const seq = s.seq; this.nt = setTimeout(() => { if (this.S.seq === seq) this.send({ type: "nudge" }); }, 4000); }
    if (s.legal && !this.idle && this.sentAt !== s.seq) {
      const seq = s.seq;
      setTimeout(() => {
        if (this.S.seq !== seq || this.sentAt === seq || !this.S.legal) return;
        this.sentAt = seq;
        const a = botMove(this.S, this.S.you);
        if (a.type === "act") stats.kinds[a.kind] = (stats.kinds[a.kind] ?? 0) + 1;
        // Everyone picks a lucky number at once, so another seat's pick can arrive before the server has taken this one.
        if (a.type === "setup") { if (this.setupFor === this.S.games) return; this.setupFor = this.S.games; stats.setups++; }
        this.send(a);
      }, this.delay);
    }
  }
}
const until = async (f, what, ms = 120000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw Error("timed out waiting for " + what); await sleep(20); } };
const over = (b) => until(() => b.S?.phase === "over", "the race to end");
function checkResult(bots) {
  for (const b of bots) {
    const s = b.S;
    assert.equal(s.phase, "over");
    assert.equal(s.finish.length, 3, "three horses finished");
    assert.equal(s.result.rows.length, s.players.length);
    for (const r of s.result.rows) assert.equal(r.total, r.purse + r.bets + r.sets + r.money + r.bonus);
    assert.deepEqual(s.result, bots[0].S.result, "every seat sees the same result");
    if (s.race.event === "lucky") assert.ok(s.players.every((p) => p.lucky >= 1 && p.lucky <= 8), "lucky numbers are shown at scoring");
  }
  stats.races++; stats.rounds += bots[0].S.round;
}

if (process.env.JOIN) {
  const code = process.env.JOIN.toUpperCase(), names = ["Bea", "Cyrus", "Dev", "Elif", "Fern", "Gus", "Ines"].slice(0, Number(process.env.BOTS ?? 2));
  const bots = [];
  for (const nm of names) bots.push(await new Bot(nm, { delay: Number(process.env.DELAY ?? 1500) }).sit(code));
  if (process.env.NUDGE) bots[0].nudger = true;
  console.log(`seated ${names.join(", ")} at ${code}; they play until the race ends`);
  await until(() => bots[0].S?.phase === "over", "the race to end", 3600000);
  console.log("over:", JSON.stringify(bots[0].S.result.rows.map((r) => [r.seat, r.total])));
  for (let k = 0; k < 2; k++) { await sleep(2500); bots[0].send({ type: "congrats" }); }
  await sleep(Number(process.env.LINGER ?? 0));
  process.exit(0);
}

// Race 1: two people and two server bots. One person drops out, a bot covers the seat, and they come back.
{
  const host = await new Bot("Host").sit(), guest = await new Bot("Guest").sit(host.code);
  assert.equal((await post(`/api/${host.code}/join`, { name: "host" })).status, 400, "duplicate names are refused");
  assert.equal((await post(`/api/ZZZZ/join`, { name: "x" })).status, 404, "unknown rooms are refused");
  assert.equal((await post(`/api/${host.code}/resume`, { token: "nope" })).status, 403, "a bad token gets no seat");
  host.send({ type: "addBot" }); host.send({ type: "addBot" }); host.send({ type: "options", set: "mix", event: "lucky", quickBots: true });
  guest.send({ type: "start" });
  await until(() => host.S?.players.length === 4 && guest.errors.length, "bots to sit down");
  assert.match(guest.errors.join(), /Only the host/);
  guest.errors = [];
  assert.equal(host.S.phase, "lobby");
  assert.deepEqual([guest.S.options.set, guest.S.options.event], ["mix", "lucky"], "everyone sees the host's choice");
  host.send({ type: "start" });
  await until(() => guest.S.round >= 3, "round 3");
  guest.idle = true; guest.ws.close();
  await until(() => host.S.players[1].online === false, "the guest to show offline");
  await until(() => host.S.waiting === 1, "the race to wait on the missing guest");
  const stuck = host.S.round;
  await sleep(400);
  assert.equal(host.S.waiting, 1, "the race waits for an absent player");
  host.send({ type: "nudge" });
  await until(() => host.S.nudge, "the nudge");
  assert.deepEqual([host.S.nudge.from, host.S.nudge.to, host.S.nudge.count], [0, 1, 1], "a nudge names who is being waited on");
  stats.nudges++;
  host.send({ type: "away", seat: 1, on: true });
  await until(() => host.S.round >= stuck + 2, "the bot to cover the guest's seat");
  stats.covered++;
  const again = await post(`/api/${host.code}/resume`, { token: guest.token });
  assert.equal(again.status, 200); assert.equal(again.id, guest.id);
  guest.idle = false; guest.frames = 0;
  await guest.open();
  await until(() => guest.frames > 0, "the guest's first frame back");
  assert.equal(guest.S.you, 1, "the same seat after reconnecting");
  assert.equal(guest.S.players[1].away, false, "coming back takes the seat back from the bot");
  stats.reconnects++;
  await over(host); await sleep(200);
  checkResult([host, guest]);
  assert.equal(host.S.players.filter((p) => p.bot).length, 2);
  host.send({ type: "congrats" }); guest.send({ type: "congrats" });
  await sleep(300);
  assert.ok(host.cheers >= 1 && guest.cheers >= 1, "every seat hears the congratulations");
  stats.congrats++;
  host.send({ type: "start" });
  await until(() => host.S.phase === "play" && host.S.games === 2, "the rematch");
  await over(host); await sleep(200);
  checkResult([host, guest]);
  assert.deepEqual([...host.errors, ...guest.errors], [], "no unexpected errors");
  host.ws.close(); guest.ws.close();
  console.log(`2 people + 2 server bots: two races, ${host.S.round} rounds in the rematch, winners ${host.S.result.winners}`);
}
// Races with 2 and 8 people at the table, each followed by a rematch.
for (const n of [2, 8]) {
  const host = await new Bot("Host").sit(), bots = [host];
  for (let i = 1; i < n; i++) bots.push(await new Bot("Bot" + i).sit(host.code));
  if (n === 8) assert.equal((await post(`/api/${host.code}/join`, { name: "Ninth" })).status, 400, "a ninth player is refused");
  host.send({ type: "options", set: n === 2 ? "market" : "random", event: n === 2 ? "mud" : "random" });
  await sleep(100);
  host.send({ type: "start" });
  await over(host); await sleep(200);
  checkResult(bots);
  if (n === 2) { assert.deepEqual(host.S.race, { set: "market", event: "mud" }); assert.ok(host.S.mud >= 3, "the mud pit was placed"); }
  const end = host.S.result;
  assert.equal((await post(`/api/${host.code}/join`, { name: "Late" })).status, n === 8 ? 400 : 200, "joining is open between races while there is a seat");
  host.send({ type: "start" });
  await until(() => host.S.games === 2 && host.S.phase === "play", "the rematch");
  assert.deepEqual(bots.flatMap((b) => b.errors), [], "no unexpected errors");
  bots.forEach((b) => b.ws.close());
  console.log(`${n} people: ${end.rows.map((r) => r.total).join(" ")}, winners ${end.winners}`);
}
console.log(JSON.stringify({ ...stats, sets: [...stats.sets], events: [...stats.events] }));
assert.ok(stats.setups >= 5 && stats.hiddenLucky > 0, "track events were set up over the sockets, and lucky numbers stayed private");
for (const k of ["concession", "helmet", "jersey", "bet", "buy"]) assert.ok(stats.kinds[k] > 0, `socket bots used ${k}`);
process.exit(0);
