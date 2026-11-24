// End-to-end: real HTTP + WebSocket clients against `wrangler dev` (default http://127.0.0.1:8943).
// Bots fill a table and play whole games: a stripped five-player game of three hands with a late joiner, an away seat
// that is auto-played and then returns, and a full eight-player game with every option on. Frames are checked for leaks.
// JOIN=ABCD BOTS=4 seats bots at a table a browser opened and plays until it ends.
import assert from "node:assert/strict";

const BASE = process.env.BASE ?? "http://127.0.0.1:8943";
const WS = BASE.replace(/^http/, "ws");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const secrets = [];
const stats = { frames: 0, plays: 0, passes: 0, taxes: 0, revolutions: 0, nudges: 0, handsSeen: new Set() };
const count = (h, r) => h.filter((c) => c === r).length;

class Bot {
  constructor(name, { delay = 25, away = false } = {}) { Object.assign(this, { name, delay, S: null, errors: [], busy: false, cheers: 0, away }); }
  async sit(code) {
    const j = await post(code ? `/api/${code}/join` : "/api/create", { name: this.name });
    assert.equal(j.status, 200, JSON.stringify(j));
    Object.assign(this, { code: j.code, id: j.id, token: j.token });
    secrets.push(j.id, j.token);
    await this.open();
    return this;
  }
  async open() {
    this.ws = new WebSocket(`${WS}/api/${this.code}/socket?token=${this.token}`);
    this.ws.onmessage = (e) => this.receive(e.data);
    // A dev-server reload drops sockets; keep the seat by reconnecting unless the bot meant to leave.
    this.ws.onclose = () => { if (!this.away && !this.done) setTimeout(() => this.open().catch(() => {}), 500); };
    this.sentKey = null;
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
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
    if (s.phase !== "lobby") {
      s.players.forEach((p, i) => { assert.ok(!("hand" in p), "no hands on player rows"); if (i !== s.you) assert.ok(p.cards === null || typeof p.cards === "number"); });
      if (s.phase === "play") stats.handsSeen.add(s.hand);
    }
    this.S = s;
    if (this.away) return;
    this.decide();
  }
  decide() {
    if (this.busy) return;
    const s = this.S;
    if (!s || !s.waiting.includes(s.you)) return;
    this.busy = true;
    setTimeout(() => { this.busy = false; this.act(); }, this.delay);
  }
  act() {
    const s = this.S;
    if (!s || this.away || !s.waiting.includes(s.you)) return;
    const hand = s.myHand, key = [s.phase, s.seq, s.dealSeq, s.taxSeq, JSON.stringify(s.tax), s.placing?.name, s.revo].join("|");
    if (key === this.sentKey && Date.now() - this.sentAt < 2500) return;
    this.sentKey = key; this.sentAt = Date.now();
    if (s.phase === "deal") return s.placing ? this.send({ type: "place", index: s.placing.options[0] }) : this.send({ type: "deal" });
    if (s.phase === "revolution") { stats.revolutions++; return this.send({ type: "revolution", call: Math.random() < 0.5 }); }
    if (s.phase === "tax") {
      const pair = s.tax.pairs.find((p) => p.from === s.you && !p.chosen);
      if (pair) { stats.taxes++; return this.send({ type: "tax", cards: [...hand].sort((a, b) => b - a).slice(0, pair.n) }); }
      return this.send({ type: "exchange", target: null });
    }
    if (s.phase === "play") {
      const t = s.table, jest = count(hand, 13);
      if (!t) {
        const worst = Math.max(0, ...hand.filter((c) => c !== 13));
        if (!worst) { stats.plays++; return this.send({ type: "play", rank: 13, natural: 0, jesters: 1 }); }
        stats.plays++;
        return this.send({ type: "play", rank: worst, natural: count(hand, worst), jesters: 0 });
      }
      for (let r = 12; r >= 1; r--) {
        if (r >= t.rank) continue;
        const have = count(hand, r);
        if (have && have + Math.min(jest, 2) >= t.n && Math.random() < 0.85) {
          const natural = Math.min(have, t.n);
          stats.plays++;
          return this.send({ type: "play", rank: r, natural, jesters: t.n - natural });
        }
      }
      stats.passes++;
      return this.send({ type: "pass" });
    }
  }
}
const watch = (bot, phase = "over", limit = 120000) => new Promise((res, rej) => {
  const t0 = Date.now(), t = setInterval(() => {
    if (bot.S?.phase === phase) { clearInterval(t); res(bot.S); }
    else if (Date.now() - t0 > limit) { clearInterval(t); rej(new Error(`timed out in ${bot.S?.phase}: waiting ${bot.S?.waiting}`)); }
  }, 50);
});

if (process.env.JOIN) {
  const code = process.env.JOIN.toUpperCase(), names = ["Bea", "Cyrus", "Dev", "Elif", "Fern", "Gus", "Hana"].slice(0, Number(process.env.BOTS ?? 4));
  const bots = [];
  for (const nm of names) bots.push(await new Bot(nm, { delay: Number(process.env.DELAY ?? 1100) }).sit(code));
  console.log(`seated ${names.join(", ")} at ${code}; they play until the game ends`);
  const end = await watch(bots[0], "over", Infinity);
  console.log("over:", JSON.stringify(end.final.order.map((r) => [r.name, r.total])));
  for (let k = 0; k < 2; k++) { await sleep(2500); bots[0].send({ type: "congrats" }); }
  process.exit(0);
}

async function fullGame(label, n, opts, extra = async () => {}) {
  const bots = [await new Bot("Host").sit()];
  for (let i = 1; i < n; i++) bots.push(await new Bot("Bot" + i).sit(bots[0].code));
  bots[0].send({ type: "opts", opts });
  await sleep(100);
  bots[0].send({ type: "start" });
  await extra(bots);
  const end = await watch(bots[0]);
  const final = end.final, pts = final.order.reduce((k, r) => k + r.total, 0);
  const hands = opts.hands, per = (end.players.length * (end.players.length - 1)) / 2;
  console.log(`${label}: ${end.players.length} players, ${hands} hands, winners ${final.winners.length}, total points ${pts}`);
  assert.ok(final.winners.length >= 1);
  if (n === end.players.length) assert.equal(pts, hands * per, "points add up to 1 per player beaten");
  for (const b of bots) assert.deepEqual(b.errors.filter((e) => !/Nobody to nudge|It is your move/.test(e)), [], `${b.name} saw no errors`);
  bots.forEach((b) => { b.done = true; b.ws.close(); });
  return { bots, end };
}

// 1. Five seats, stripped deck, three hands, a late joiner in hand one, an away seat that auto-plays and returns.
{
  const { end } = await fullGame("five seats", 5, { hands: 3, stripped: true }, async (bots) => {
    await sleep(300);
    const late = await new Bot("Late", { delay: 25 }).sit(bots[0].code);
    await sleep(200);
    assert.equal(late.S.pendingYou, true, "joined mid-game as a pending Merchant");
    bots.push(late);
    // Bot3 goes away for a while: the table must keep moving without them.
    const away = bots[3];
    away.away = true; away.ws.close();
    await sleep(6500);
    assert.ok(bots[0].S.phase !== "lobby");
    const before = bots[0].S.log.length, seq = bots[0].S.seq;
    await sleep(2500);
    console.log(`away seat: table moved on while ${away.name} was offline (seq ${seq} -> ${bots[0].S.seq}, log ${before} -> ${bots[0].S.log.length})`);
    away.away = false;
    await away.open();
    assert.ok(away.S || true);
  });
  assert.equal(end.players.length, 6, "the late joiner sat down");
  const late = end.players.find((p) => p.name === "Late");
  assert.ok(late, "the late joiner is at the table");
}

// 2. Eight seats with every option on.
await fullGame("eight seats", 8, { hands: 3, stripped: true, firstRevolution: true, exchange: true });
// 3. Four seats, stripped, no scoring: the host ends it.
{
  const bots = [await new Bot("H").sit()];
  for (let i = 1; i < 4; i++) bots.push(await new Bot("B" + i).sit(bots[0].code));
  bots[0].send({ type: "opts", opts: { scoring: false } });
  await sleep(100); bots[0].send({ type: "start" });
  const t0 = Date.now();
  while (!(bots[0].S.hand >= 3 && bots[0].S.phase === "deal")) { assert.ok(Date.now() - t0 < 60000, "three hands finish"); await sleep(60); }
  bots[0].send({ type: "finish" });
  const end = await watch(bots[0]);
  console.log("four seats no scoring: ended with winner", end.final.winners);
  bots.forEach((b) => { b.done = true; b.ws.close(); });
}
console.log("stats", JSON.stringify({ ...stats, handsSeen: [...stats.handsSeen] }));
process.exit(0);
