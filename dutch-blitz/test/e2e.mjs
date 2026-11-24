// Bots race through whole games over real sockets against a running worker (npm run dev), then check the scores.
// BASE=http://localhost:8942 SEATS=4 TARGET=50 node test/e2e.mjs      a fresh table of bots
// JOIN=ABCD BOTS=3 node test/e2e.mjs                                   bots join a table opened in the browser
import assert from "node:assert/strict";
import { moveError, dutchTarget, fitsPost } from "../public/rules.js";

const BASE = process.env.BASE ?? "http://localhost:8942";
const SEATS = +(process.env.SEATS ?? 4), BOTS = +(process.env.BOTS ?? SEATS), JOIN = process.env.JOIN;
const TARGET = +(process.env.TARGET ?? 50), PACE = +(process.env.PACE ?? 40), GAMES = +(process.env.GAMES ?? 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw Error(j.error); return j;
};

class Bot {
  constructor(seat, name) { this.seat = seat; this.name = name; this.n = 0; this.stuck = 0; this.rejects = 0; this.plays = 0; }
  async open() {
    this.ws = new WebSocket(`${BASE.replace("http", "ws")}/api/${this.seat.code}/socket?token=${this.seat.token}`);
    this.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === "state") { this.S = m.state; this.ack = m.ack; } if (m.type === "error" && /slow|top/i.test(m.message)) this.rejects++; };
    // A dropped socket (a dev-server reload, a deploy) reconnects like the browser does; nothing in flight is retried.
    this.ws.onclose = () => { if (!this.done) setTimeout(() => { this.ack = this.n; this.open(); }, 300); };
    await new Promise((r) => (this.ws.onopen = r));
  }
  send(a) { this.ws.send(JSON.stringify({ ...a, n: ++this.n })); }
  me() {
    const p = this.S.players[this.S.you];
    const stack = (x) => (x.top == null ? [] : x.next == null ? [x.top] : [x.next, x.top]);
    return { blitz: stack(p.blitz), posts: p.posts.map((q) => [...q]), wood: stack(p.wood), hand: p.hand };
  }
  // Greedy: Blitz first, then Posts, then Wood onto the Dutch piles; then build Posts from Blitz and Wood; else turn cards.
  pick() {
    const me = this.me(), piles = this.S.piles;
    const srcs = [["blitz", null, me.blitz.at(-1)], ...me.posts.map((p, i) => ["post", i, p.at(-1)]), ["wood", null, me.wood.at(-1)]];
    for (const [from, fi, card] of srcs) {
      if (card == null) continue;
      const t = dutchTarget(card, piles);
      if (t) return { type: "play", card, from, fi, to: "dutch", ti: t.ti };
    }
    for (const [from, fi, card] of [srcs[0], srcs.at(-1)]) {
      if (card == null) continue;
      const ti = me.posts.findIndex((p) => fitsPost(card, p.at(-1)));
      if (ti >= 0 && !moveError(me, piles, { card, from, fi, to: "post", ti })) return { type: "play", card, from, fi, to: "post", ti };
    }
    if (me.hand === 0 && this.stuck > 14) { this.stuck = 0; return { type: "shift" }; }
    return { type: "flip" };
  }
  async loop(until) {
    while (!until()) {
      await sleep(PACE + Math.random() * PACE);
      const S = this.S; if (!S) continue;
      if ((S.phase === "lobby" || S.phase === "scored") && !S.players[S.you].ready) this.send({ type: "ready", on: true });
      if (S.phase !== "play" || this.ack < this.n) continue;
      const a = this.pick();
      if (a.type === "play") { this.stuck = 0; this.plays++; } else this.stuck++;
      this.send(a);
    }
  }
}

const bots = [];
let code = JOIN;
if (!JOIN) {
  const host = new Bot(await post("/api/create", { name: "Bot 1" }), "Bot 1");
  code = host.seat.code; bots.push(host);
}
for (let i = bots.length; i < BOTS; i++) bots.push(new Bot(await post(`/api/${code}/join`, { name: `Bot ${i + 1}` }), `Bot ${i + 1}`));
for (const b of bots) await b.open();
if (process.env.DEBUG) setInterval(() => console.log(bots.map((b) => `${b.name} ${b.S?.phase} ack ${b.ack}/${b.n}`).join(" | ")), 2000);
console.log(`table ${code}: ${BOTS} bots, ${BASE}/?room=${code}`);
if (!JOIN) { await sleep(200); bots[0].send({ type: "opts", target: TARGET }); }

for (let g = 0; g < GAMES; g++) {
  const t0 = Date.now();
  let round = 0;
  const watch = setInterval(() => { const S = bots[0].S; if (S && S.round !== round) { round = S.round; console.log(`  round ${round}`); } }, 100);
  await Promise.all(bots.map((b) => b.loop(() => bots[0].S?.phase === "over")));
  clearInterval(watch);
  await sleep(300);
  const S = bots[0].S;
  const totals = S.players.map((_, i) => S.rounds.reduce((t, r) => t + (r.rows[i]?.pts ?? 0), 0));
  for (const r of S.rounds) for (const row of r.rows) assert.equal(row.pts, row.dutch - 2 * row.left, "round points are Dutch cards minus twice the Blitz cards left");
  for (const r of S.rounds) assert.equal(r.rows[r.by].left, 0, "whoever called Blitz has no Blitz cards left");
  assert.deepEqual(S.players.map((p) => p.total), totals, "running totals add up the rounds");
  const best = Math.max(...totals);
  assert.ok(best >= S.options.target, "the game ends only once someone reaches the target");
  assert.deepEqual(S.winners, totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0));
  console.log(`game ${g + 1}: ${S.rounds.length} rounds in ${((Date.now() - t0) / 1000).toFixed(1)}s, totals ${totals.join(", ")}, winners ${S.winners.map((i) => S.players[i].name).join(" & ")}`);
  console.log(`  plays ${bots.reduce((t, b) => t + b.plays, 0)}, refused by the server ${bots.reduce((t, b) => t + b.rejects, 0)}`);
  if (g + 1 < GAMES && !JOIN) { bots[0].send({ type: "again" }); await sleep(500); }
}
for (const b of bots) { b.done = true; b.ws.close(); }
console.log("ok");
process.exit(0);
