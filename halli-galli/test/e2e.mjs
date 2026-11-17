// End-to-end: real HTTP + WebSocket clients against `wrangler dev` (default http://127.0.0.1:8922).
// Four bots play a whole classic game. Two of them sit behind simulated latency. Every frame is checked for
// leaked hidden cards, and the contested bells are checked for fairness: the laggy bot with the quicker
// reaction must beat the bot on a perfect wire whose rings arrive first. A second table checks Fruit Salad.
import assert from "node:assert/strict";
import { fiveOf as fiveOfIds, FRUITS } from "../src/engine.js";

const BASE = process.env.BASE ?? "http://127.0.0.1:8922";
const WS = BASE.replace(/^http/, "ws");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const fiveOf = (tops) => { const sum = {}; for (const t of tops) if (t) sum[t.f] = (sum[t.f] ?? 0) + t.n; return FRUITS.find((f) => sum[f] === 5) ?? null; };
assert.equal(fiveOfIds([13]), "banana");

const PLAYER_KEYS = ["color", "draw", "name", "online", "out", "pile", "top", "vote"];
const secrets = [];
const stats = { frames: 0, flips: 0, bells: 0, wrong: 0, contested: 0, staleProbes: 0, staleReplies: 0, refusedFlips: 0 };

class Bot {
  constructor(name, { lag = 0, react = 200, wrong = 0, flipAfter = 470, play = true } = {}) { Object.assign(this, { name, lag, react, wrong, flipAfter, play, S: null, seen: 0, rangV: -1, flipV: -1, replies: [], errors: [], rings: new Map(), sent: 0 }); }
  async sit(code) {
    const j = await post(code ? `/api/${code}/join` : "/api/create", { name: this.name });
    assert.equal(j.status, 200, JSON.stringify(j));
    Object.assign(this, { code: j.code, id: j.id, token: j.token });
    secrets.push(j.id, j.token);
    this.ws = new WebSocket(`${WS}/api/${j.code}/socket?token=${j.token}`);
    this.ws.onmessage = (e) => setTimeout(() => this.receive(e.data), this.lag);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.pinger = setInterval(() => this.send({ type: "rt" }), 400);
    return this;
  }
  send(a) { setTimeout(() => { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(a)); }, this.lag); }
  receive(raw) {
    const m = JSON.parse(raw);
    if (m.type === "rt") return this.send({ type: "rtack", k: m.k });
    if (m.type === "error") return this.errors.push(m.message);
    if (m.type === "ring") { this.replies.push(m.result); if (m.result === "stale") stats.staleReplies++; return; }
    if (m.type === "flip") { stats.refusedFlips++; this.flipV = -1; return setTimeout(() => this.act(), 120); }
    if (m.type !== "state") return;
    this.check(raw, m.state);
    this.S = m.state;
    this.act();
  }
  // Hidden information: only pile sizes and top cards may appear, and nobody else's id or seat token.
  check(raw, s) {
    stats.frames++;
    for (const x of secrets) if (x !== this.id && x !== this.token) assert.ok(!raw.includes(x), `${this.name} was sent another player's secret`);
    assert.ok(!raw.includes(this.token), "the seat token is never echoed");
    for (const p of s.players) {
      assert.deepEqual(Object.keys(p).sort(), PLAYER_KEYS);
      assert.equal(typeof p.draw, "number"); assert.equal(typeof p.pile, "number");
      assert.equal(p.top === null, p.pile === 0);
    }
    assert.ok(!/"(draw|pile|prevTops|deck)":\[/.test(raw), "no card arrays");
    const faces = [...raw.matchAll(/"f":"\w+","n":\d/g)].length;
    assert.equal(faces, s.players.filter((p) => p.top).length + s.events.filter((e) => e.t === "flip").length, "only top cards and flipped cards show a face");
    if (s.phase !== "lobby") assert.equal(s.players.reduce((n, p) => n + p.draw + p.pile, 0), 56, "56 cards on the table");
    if (s.phase === "play") { assert.equal(s.players[s.turn].out, false); for (const p of s.players) assert.equal(p.out, p.draw === 0); }
    for (const e of s.events) if (e.seq > this.seen) { this.seen = e.seq; this.onEvent?.(e, s); }
  }
  act() {
    const s = this.S;
    if (!this.play || !s || s.phase !== "play") return;
    const me = s.players[s.you], v = s.version;
    if (s.turn === s.you && !s.bell && this.flipV !== v) {
      this.flipV = v;
      setTimeout(() => { if (this.S.version === v && this.S.phase === "play") this.send({ type: "flip" }); else this.flipV = -1; }, this.flipAfter + s.lock);
    }
    if (me.out || this.rangV === v || s.lock > 0) return;
    const five = fiveOf(s.players.map((p) => p.top));
    if (five || Math.random() < this.wrong) {
      this.rangV = v;
      const seenAt = Date.now();
      setTimeout(() => { this.rings.set(v, { seenAt, pressedAt: Date.now(), five }); this.sent++; this.send({ type: "ring", v }); }, this.react);
    } else if (Math.random() < 0.03) {
      stats.staleProbes++; this.sent++;
      this.send({ type: "ring", v: v - 4 });
    }
  }
  close() { clearInterval(this.pinger); this.ws.close(); }
}

async function classicGame() {
  const laggy = new Bot("Laggy", { lag: 60, react: 110 });       // quickest reaction, 120 ms round trip
  const wired = new Bot("Wired", { lag: 0, react: 190 });        // slower reaction, perfect wire: arrives first
  const sloppy = new Bot("Sloppy", { lag: 25, react: 420, wrong: 0.1 });
  const hasty = new Bot("Hasty", { lag: 0, react: 460, wrong: 0.1 });
  const bots = [laggy, wired, sloppy, hasty];
  await laggy.sit();
  for (const b of bots.slice(1)) await b.sit(laggy.code);
  assert.equal((await post(`/api/${laggy.code}/join`, { name: "Laggy" })).status, 400, "duplicate names are refused");
  await sleep(2500); // let the server collect a few round trips per seat before the first bell
  const pings = wired.S.pings ?? [];
  laggy.send({ type: "sync" }); await sleep(300);
  const measured = laggy.S.pings;
  assert.ok(measured[0] >= 110 && measured[0] <= 190, `the laggy seat's measured round trip is about 120 ms, got ${measured[0]}`);
  assert.ok(measured[1] <= 40, `the wired seat's round trip is near zero, got ${measured[1]}`);

  const bellsSeen = [];
  laggy.onEvent = (e, s) => {
    if (e.t === "flip") stats.flips++;
    if (e.t !== "bell") return;
    bellsSeen.push(e); e.v = s.version - 1; e.pings = s.pings;
    stats.bells++; if (!e.ok) stats.wrong++;
  };
  laggy.send({ type: "start" });
  await sleep(400);
  assert.equal((await post(`/api/${laggy.code}/join`, { name: "Late" })).status, 400, "nobody joins mid-game");

  const deadline = Date.now() + 8 * 60_000;
  while (laggy.S.phase !== "over") { assert.ok(Date.now() < deadline, "the game finished in time"); await sleep(250); }
  await sleep(500);

  for (const e of bellsSeen) {
    assert.ok(e.rings.length >= 1 && e.rings.some((r) => r.p === e.by));
    assert.equal(new Set(e.rings.map((r) => r.p)).size, e.rings.length, "one ring per player per window");
    const a = e.rings.find((r) => r.p === 0), b = e.rings.find((r) => r.p === 1);
    if (e.ok && a?.ok && b?.ok) {
      stats.contested++;
      const la = laggy.rings.get(e.v), wi = wired.rings.get(e.v);
      if (process.env.VERBOSE || e.by !== 0) console.log(`  contested v${e.v} pings ${JSON.stringify(e.pings)}: ${JSON.stringify(e.rings)} laggy saw+${la ? la.seenAt - (wi?.seenAt ?? 0) : "?"} pressed after ${la ? la.pressedAt - la.seenAt : "?"} / wired pressed after ${wi ? wi.pressedAt - wi.seenAt : "?"}`);
      assert.equal(e.by, 0, `bell seq ${e.seq}: the quicker reaction wins although its ring arrived later (${JSON.stringify(e.rings)})`);
      assert.ok(b.ms > 20 && b.ms < 150, `the gap reflects the 80 ms reaction difference, got ${b.ms}`);
    }
    if (!e.ok) assert.ok(e.paid.length <= 3);
  }
  assert.ok(stats.contested >= 3, `at least three bells were contested by both test seats, got ${stats.contested}`);
  assert.ok(stats.wrong >= 1, "wrong rings happened");
  // Every ring is either judged in a bell window or refused without penalty; a ring on a long-gone table is always refused.
  bots.forEach((b, i) => assert.equal(b.sent, b.replies.length + bellsSeen.filter((e) => e.rings.some((r) => r.p === i)).length, `${b.name}: every ring is accounted for`));
  assert.ok(stats.staleProbes >= 1 && stats.staleReplies >= 1, "stale rings were tried and refused");
  assert.ok(bots.reduce((n, b) => n + b.replies.length, 0) >= stats.staleProbes);
  const r = laggy.S.result;
  assert.equal(r.reason, "last");
  assert.equal(r.ranking.length, 4);
  assert.equal(laggy.S.players.filter((p) => !p.out).length, 1);
  assert.deepEqual(r.winners, [laggy.S.players.findIndex((p) => !p.out)]);
  for (const b of bots) assert.deepEqual(b.errors, [], `${b.name} saw no error frames`);
  for (const b of bots) assert.equal(JSON.stringify(b.S.result), JSON.stringify(r), "every client ends on the same result");
  console.log(`classic: ${stats.flips} flips, ${stats.bells} bells (${stats.wrong} wrong), ${stats.contested} contested and all won by the laggy quick seat`);
  console.log(`         measured round trips ${JSON.stringify(measured)} ms, ${stats.staleProbes} stale probes refused, ${stats.refusedFlips} early flips deferred, ${stats.frames} frames checked`);
  console.log(`         winner ${laggy.S.players[r.winners[0]].name}, ranking ${r.ranking.map((x) => laggy.S.players[x.p].name).join(" > ")}`);

  laggy.send({ type: "again" });
  await sleep(400);
  assert.equal(wired.S.phase, "lobby");
  laggy.send({ type: "kick", seat: 3 });
  await sleep(400);
  assert.deepEqual(wired.S.players.map((p) => p.name), ["Laggy", "Wired", "Sloppy"]);
  assert.equal(hasty.ws.readyState, 3, "the removed player's socket is closed");
  assert.equal((await post(`/api/${laggy.code}/resume`, { token: hasty.token })).status, 403);
  bots.forEach((b) => b.close());
}

async function saladGame() {
  const a = new Bot("Ana", { play: false }), b = new Bot("Ben", { play: false }), c = new Bot("Cy", { play: false });
  await a.sit(); await b.sit(a.code); await c.sit(a.code);
  a.send({ type: "settings", variant: "salad" });
  b.send({ type: "settings", variant: "classic" });
  await sleep(300);
  assert.equal(b.S.settings.variant, "salad");
  assert.match(b.errors[0], /host/);
  a.send({ type: "start" }); await sleep(300);
  const turn = a.S.turn, first = [a, b, c][turn];
  first.send({ type: "flip" }); await sleep(600);
  assert.equal(a.S.players[turn].pile, 1);
  for (const x of [a, b]) x.send({ type: "voteEnd" });
  await sleep(300);
  assert.equal(c.S.phase, "play");
  c.send({ type: "voteEnd" }); await sleep(300);
  assert.equal(a.S.phase, "over");
  assert.equal(a.S.result.reason, "salad");
  const max = Math.max(...a.S.players.map((p) => p.draw));
  assert.deepEqual(a.S.result.winners, a.S.players.map((p, i) => (p.draw === max ? i : -1)).filter((i) => i >= 0));
  console.log(`salad:   ended by a 3 of 3 vote, winners ${a.S.result.winners.map((i) => a.S.players[i].name).join(" and ")}`);
  [a, b, c].forEach((x) => x.close());
}

await classicGame();
await saladGame();
console.log("e2e ok");
process.exit(0);
