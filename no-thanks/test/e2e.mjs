// End-to-end: real HTTP + WebSocket clients against `wrangler dev` (default http://127.0.0.1:8931).
// Bots fill a table and play whole games, some through auto No thanks orders. Every frame is checked for leaks.
// JOIN=ABCD seats the bots at an existing table (for example one a browser opened) and plays until it ends.
import assert from "node:assert/strict";
import { cardPoints } from "../src/engine.js";

const BASE = process.env.BASE ?? "http://127.0.0.1:8931";
const WS = BASE.replace(/^http/, "ws");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const secrets = [];
const stats = { frames: 0, passes: 0, autoPasses: 0, takes: 0, orders: 0, congrats: 0 };

class Bot {
  constructor(name, { delay = 40, autoRate = 0.3 } = {}) { Object.assign(this, { name, delay, autoRate, S: null, errors: [], busy: false, cheers: 0 }); }
  async sit(code) {
    const j = await post(code ? `/api/${code}/join` : "/api/create", { name: this.name });
    assert.equal(j.status, 200, JSON.stringify(j));
    Object.assign(this, { code: j.code, id: j.id, token: j.token });
    secrets.push(j.id, j.token);
    this.ws = new WebSocket(`${WS}/api/${j.code}/socket?token=${j.token}`);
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
    for (const x of secrets) if (x !== this.id && x !== this.token) assert.ok(!raw.includes(x), `${this.name} was sent another player's secret`);
    const s = m.state;
    stats.frames++;
    if (s.phase === "play") {
      assert.equal(s.removed, null, "the nine removed cards stay hidden during play");
      s.players.forEach((p, i) => { if (i !== s.you && !s.options.openChips) assert.equal(p.chips, null, "other players' chips stay hidden"); });
    }
    this.S = s;
    clearTimeout(this.nt);
    if (this.nudger && s.phase === "play" && s.turn !== s.you) { const seq = s.seq; this.nt = setTimeout(() => { if (this.S.seq === seq) this.send({ type: "nudge" }); }, 4000); }
    if (s.phase === "play" && s.turn === s.you) this.decide();
    else if (s.phase === "play" && s.auto == null && Math.random() < this.autoRate / 4) {
      const arr = s.arrivals, mine = s.players[s.you].chips, k = Math.min(arr.length, mine) - 1;
      if (k >= 0 && s.card >= 20) { stats.orders++; this.send({ type: "auto", upTo: arr[Math.floor(Math.random() * (k + 1))] }); }
    }
  }
  decide() {
    if (this.busy) return;
    this.busy = true;
    setTimeout(() => {
      this.busy = false;
      const s = this.S;
      if (s.phase !== "play" || s.turn !== s.you) return;
      const me = s.players[s.you];
      const fits = me.cards.some((c) => Math.abs(c - s.card) === 1);
      const take = me.chips === 0 || fits || s.pot >= s.card / 3 || s.card - s.pot < 8;
      this.send({ type: take ? "take" : "pass" });
    }, this.delay);
  }
}
const watch = (bot) => new Promise((res) => {
  const t = setInterval(() => { if (bot.S?.phase === "over") { clearInterval(t); res(bot.S); } }, 50);
});

if (process.env.JOIN) {
  const code = process.env.JOIN.toUpperCase(), names = ["Bea", "Cyrus", "Dev", "Elif", "Fern", "Gus"].slice(0, Number(process.env.BOTS ?? 2));
  const bots = [];
  for (const nm of names) bots.push(await new Bot(nm, { delay: Number(process.env.DELAY ?? 900), autoRate: 0.5 }).sit(code));
  bots[0].nudger = true;
  console.log(`seated ${names.join(", ")} at ${code}; they play until the game ends`);
  const end = await watch(bots[0]);
  console.log("over:", JSON.stringify(end.result.rows.map((r) => [r.seat, r.score])));
  for (let k = 0; k < 2; k++) { await sleep(2500); bots[0].send({ type: "congrats" }); }
  await sleep(Number(process.env.LINGER ?? 0));
  process.exit(0);
}

for (const n of [3, 5, 7]) {
  const host = await new Bot("Host").sit();
  const bots = [host];
  for (let i = 1; i < n; i++) bots.push(await new Bot("Bot" + i).sit(host.code));
  const late = await post(`/api/${host.code}/join`, { name: "Host" });
  assert.equal(late.status, 400, "duplicate names are refused");
  await sleep(150);
  host.send({ type: "start" });
  const end = await watch(host);
  await sleep(200);
  for (const b of bots) {
    const s = b.S;
    assert.equal(s.phase, "over");
    assert.equal(s.removed.length, 9);
    assert.equal(s.players.reduce((t, p) => t + p.cards.length, 0), 24, "all 24 cards were taken");
    assert.equal(s.players.reduce((t, p) => t + p.chips, 0), n * (n <= 5 ? 11 : n === 6 ? 9 : 7), "chips are conserved");
    s.result.rows.forEach((r) => assert.equal(r.score, cardPoints(r.cards) - r.chips));
  }
  for (const e of end.events) { if (e.t === "pass") { stats.passes++; if (e.auto) stats.autoPasses++; } if (e.t === "take") stats.takes++; }
  host.send({ type: "congrats" }); bots[1].send({ type: "congrats" });
  await sleep(300);
  assert.ok(bots.every((b) => b.cheers >= 1), "every seat hears the congratulations");
  stats.congrats++;
  host.send({ type: "start" });
  await sleep(300);
  assert.equal(host.S.phase, "play", "rematch deals a new game");
  assert.equal(host.S.games, 2);
  const errs = bots.flatMap((b) => b.errors).filter((m) => !/more chips than that|not your turn/.test(m));
  assert.deepEqual(errs, [], "no unexpected errors");
  bots.forEach((b) => b.ws.close());
  console.log(`${n} players: winners ${end.result.winners.join(",")}, scores ${end.result.rows.map((r) => r.score).join(" ")}`);
}
console.log(JSON.stringify(stats));
assert.ok(stats.autoPasses > 0, "some passes came from auto orders");
process.exit(0);
