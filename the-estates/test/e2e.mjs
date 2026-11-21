// End-to-end: real HTTP + WebSocket clients against `wrangler dev` (default http://127.0.0.1:8962).
// Run the server with `npm run dev:fast` so the server-side bots move without their animation pauses.
// Socket players fill tables and play whole games; every frame is checked for leaked money and secrets.
// JOIN=ABCD BOTS=2 seats socket players at an existing table (for example one a browser opened) and plays it out.
import assert from "node:assert/strict";
import { offers, targets, pieceKey, canDiscard, buildingScores, requirement } from "../public/rules.js";

const BASE = process.env.BASE ?? "http://127.0.0.1:8962";
const WS = BASE.replace(/^http/, "ws");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const secrets = [], everyone = [];
const stats = { frames: 0, games: 0, picks: 0, bids: 0, sold: 0, kept: 0, free: 0, placed: 0, discards: 0, stashes: 0, permits: 0, reconnects: 0, covered: 0, congrats: 0 };
const waitingSeat = (s) => (s.phase !== "play" ? null : s.stage === "bid" ? s.auction.next : s.stage === "place" ? s.auction.winner : s.turn);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

class Player {
  constructor(name, { delay = 90 } = {}) { Object.assign(this, { name, delay, S: null, errors: [], busy: false, cheers: 0, paused: false, seen: 0, cash: null, stash: null }); }
  async sit(code) {
    const j = await post(code ? `/api/${code}/join` : "/api/create", { name: this.name });
    assert.equal(j.status, 200, JSON.stringify(j));
    Object.assign(this, { code: j.code, id: j.id, token: j.token });
    secrets.push(j.id, j.token);
    everyone.push(this);
    await this.open();
    return this;
  }
  async open() {
    this.ws = new WebSocket(`${WS}/api/${this.code}/socket?token=${this.token}`);
    this.ws.onmessage = (e) => this.receive(e.data);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
  }
  async reconnect() {
    this.ws.close();
    await sleep(60);
    const j = await post(`/api/${this.code}/resume`, { token: this.token });
    assert.equal(j.status, 200, "the seat resumes with its token");
    assert.equal(j.id, this.id);
    await this.open();
    stats.reconnects++;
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
    assert.ok(!("roofs" in s) && !raw.includes('"roofs":'), "the face-down rooftops are never sent");
    if (s.phase === "play") {
      s.players.forEach((p, i) => {
        if (i === s.you) { assert.equal(typeof p.cash, "number"); assert.equal(typeof p.stash, "number"); }
        else { assert.equal(p.cash, null, "other players' money stays hidden"); assert.equal(p.stash, null, "other players' cash boxes stay hidden"); }
      });
      // A seat can follow its own money from the public events alone, and it must match what the server says.
      for (const e of s.events) {
        if (e.seq <= this.seen) continue;
        if (e.t === "start") { this.cash = 12; this.stash = 0; }
        if (this.cash == null) continue;
        if (e.t === "stash" && e.by === s.you) { this.cash--; this.stash++; }
        if (e.t === "sold") { if (e.to === s.you) this.cash -= e.amount; if (e.by === s.you) this.cash += e.amount; }
        if (e.t === "kept") { if (e.by === s.you) this.cash -= e.amount; if (e.to === s.you) this.cash += e.amount; }
      }
      if (this.cash != null) { assert.equal(s.players[s.you].cash, this.cash, `${this.name}'s cash follows the public payments`); assert.equal(s.players[s.you].stash, this.stash); }
    }
    if (this.tally) for (const e of s.events) if (e.seq > this.seen) tally(e);
    this.seen = s.seq;
    this.S = s;
    if (waitingSeat(s) === s.you && !this.paused) this.decide();
  }
  decide() {
    if (this.busy) return;
    this.busy = true;
    setTimeout(() => {
      this.busy = false;
      const s = this.S;
      if (waitingSeat(s) !== s.you || this.paused) return;
      const me = s.players[s.you];
      if (s.stage === "choose") {
        if (!s.stashed && me.cash > 0 && Math.random() < 0.2) return this.send({ type: "stash" });
        return this.send({ type: "pick", key: pieceKey(pick(offers(s.board))) });
      }
      if (s.stage === "bid") {
        const min = (s.auction.high?.amount ?? 0) + 1;
        return this.send(me.cash >= min && Math.random() < 0.5 ? { type: "bid", amount: Math.min(me.cash, min + Math.floor(Math.random() * 3)) } : { type: "pass" });
      }
      if (s.stage === "decide") return this.send({ type: me.cash >= s.auction.high.amount && Math.random() < 0.4 ? "keep" : "sell" });
      const t = targets(s.board, s.auction.piece);
      this.send(canDiscard(s.auction.piece) && Math.random() < 0.15 ? { type: "discard" } : { type: "place", target: pick(t) });
    }, this.delay);
  }
}
const until = async (fn, what, ms = 120000) => {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(25)) if (fn()) return;
  console.error(everyone.filter((p) => p.ws.readyState === 1).map((p) => `${p.name}: ${p.S?.phase} ${p.S?.stage} seq ${p.S?.seq}, waiting on seat ${p.S && waitingSeat(p.S)}, errors ${JSON.stringify(p.errors.slice(-3))}`).join(" | "));
  assert.fail(`timed out waiting for ${what}`);
};
function tally(e) {
  if (e.t === "pick") stats.picks++;
  if (e.t === "bid") stats.bids++;
  if (e.t === "stash") stats.stashes++;
  if (e.t === "discard") stats.discards++;
  if (e.t === "sold" || e.t === "kept" || e.t === "free") stats[e.t]++;
  if (e.t === "place") { stats.placed++; if (e.piece.k === "permit") stats.permits++; }
}
function checkEnd(seats, n) {
  for (const b of seats) {
    const s = b.S;
    assert.equal(s.phase, "over");
    assert.ok(s.players.every((p) => typeof p.cash === "number" && typeof p.stash === "number"), "money is revealed at the end");
    assert.equal(s.players.reduce((t, p) => t + p.cash + p.stash, 0), 12 * n, "money is conserved");
    const built = buildingScores(s.board, n);
    s.result.rows.forEach((r, i) => { assert.equal(r.score, built[i] + s.players[i].stash); assert.equal(r.checks, s.players[i].cash + s.players[i].stash); });
    const best = Math.max(...s.result.rows.map((r) => r.score));
    assert.ok(s.result.winners.every((w) => s.result.rows[w].score === best));
    s.board.rows.forEach((row) => assert.ok(row.lots.length <= requirement(row)));
  }
  assert.deepEqual(seats.map((b) => JSON.stringify(b.S.result)), seats.map(() => JSON.stringify(seats[0].S.result)), "every seat sees the same result");
}

if (process.env.JOIN) {
  const code = process.env.JOIN.toUpperCase(), names = ["Bea", "Cyrus", "Dev", "Elif"].slice(0, Number(process.env.BOTS ?? 2));
  const seats = [];
  for (const nm of names) seats.push(await new Player(nm, { delay: Number(process.env.DELAY ?? 1500) }).sit(code));
  console.log(`seated ${names.join(", ")} at ${code}; they play until the game ends`);
  await until(() => seats[0].S?.phase === "over", "the game to end", 3600000);
  console.log("over:", JSON.stringify(seats[0].S.result.rows.map((r) => [r.seat, r.score])));
  for (let k = 0; k < 2; k++) { await sleep(2500); seats[0].send({ type: "congrats" }); }
  await sleep(Number(process.env.LINGER ?? 0));
  process.exit(0);
}

// 1. Socket players only, at 2, 3 and 5 seats, with a reconnect in the middle of each game.
for (const n of [2, 3, 5]) {
  const host = await new Player("Host").sit();
  host.tally = true;
  const seats = [host];
  for (let i = 1; i < n; i++) seats.push(await new Player("P" + i).sit(host.code));
  assert.equal((await post(`/api/${host.code}/join`, { name: "host" })).status, 400, "duplicate names are refused");
  await sleep(100);
  seats[1].send({ type: "start" });
  await sleep(100);
  assert.ok(seats[1].errors.some((m) => /host/.test(m)), "only the host can start");
  host.send({ type: "start" });
  await until(() => host.S?.phase === "play", "the game to start");
  assert.equal((await post(`/api/${host.code}/join`, { name: "Late" })).status, 400, "nobody joins a game in progress");
  await until(() => host.S.seq > 25 || host.S.phase === "over", "some play");
  const back = seats[n - 1];
  await back.reconnect();
  await until(() => seats.every((b) => b.S?.phase === "over"), `the ${n} player game to end`);
  await sleep(150);
  checkEnd(seats, n);
  const why = host.S.result.why;
  host.send({ type: "congrats" }); seats[1].send({ type: "congrats" });
  await sleep(250);
  assert.ok(seats.every((b) => b.cheers >= 1), "every seat hears the congratulations");
  stats.congrats++;
  host.send({ type: "start" });
  await until(() => host.S.phase === "play" && host.S.games === 2, "the rematch");
  assert.equal(host.S.board.roofsLeft, 12);
  assert.ok(host.S.players.every((p, i) => i === host.S.you || p.cash === null), "the rematch hides money again");
  const errs = seats.flatMap((b) => b.errors).filter((m) => !/Only the host|not your move/.test(m));
  assert.deepEqual(errs, [], "no unexpected errors");
  seats.forEach((b) => { b.paused = true; b.ws.close(); });
  stats.games++;
  console.log(`${n} players: ended by "${why}" after ${host.S.seq} events, then a rematch`);
}

// 2. One person and three server bots: the bots use the same engine moves, on the server's clock.
{
  const host = await new Player("Solo").sit();
  host.tally = true;
  for (let i = 0; i < 3; i++) host.send({ type: "addBot" });
  await until(() => host.S?.players.length === 4, "three bots to sit down");
  host.send({ type: "addBot" });
  await until(() => host.S.players.length === 5, "a fourth bot");
  host.send({ type: "addBot" });
  await sleep(150);
  assert.ok(host.errors.some((m) => /full/.test(m)), "five seats is the limit");
  host.send({ type: "kick", seat: 4 });
  await until(() => host.S.players.length === 4, "a bot to be removed");
  assert.deepEqual(host.S.players.map((p) => p.bot), [false, true, true, true]);
  host.send({ type: "start" });
  await until(() => host.S.phase === "over", "the bot game to end", 240000);
  checkEnd([host], 4);
  host.send({ type: "start" });
  await until(() => host.S.phase === "play" && host.S.games === 2, "the rematch against bots");
  await until(() => host.S.phase === "over", "the second bot game to end", 240000);
  checkEnd([host], 4);
  assert.deepEqual(host.errors.filter((m) => !/full/.test(m)), []);
  host.ws.close();
  stats.games += 2;
  console.log(`1 player + 3 server bots: two games, ${host.S.seq} events`);
}

// 3. A player walks away mid-game: the host lets a bot cover the seat, and the seat is theirs again on return.
{
  const host = await new Player("Host").sit(), away = await new Player("Wanderer").sit(host.code);
  await sleep(100);
  host.send({ type: "start" });
  await until(() => host.S?.phase === "play" && host.S.seq > 8, "some play");
  away.paused = true; away.ws.close();
  await until(() => host.S.players[1].online === false, "the seat to show as away");
  await until(() => waitingSeat(host.S) === 1, "the game to wait on the absent seat");
  const stuck = host.S.seq;
  await sleep(400);
  assert.equal(host.S.seq, stuck, "nothing moves while the seat is empty");
  host.send({ type: "nudge" });
  host.send({ type: "cover", seat: 1, on: true });
  await until(() => host.S.seq > stuck + 6, "the covering bot to play");
  assert.equal(host.S.players[1].auto, true);
  stats.covered++;
  away.paused = false;
  await away.reconnect();
  await until(() => host.S.players[1].auto === false && host.S.players[1].online, "the seat to go back to its player");
  await until(() => host.S.phase === "over" && away.S.phase === "over", "the covered game to end");
  checkEnd([host, away], 2);
  assert.deepEqual([...host.errors, ...away.errors].filter((m) => !/not your move/.test(m)), []);
  host.ws.close(); away.ws.close();
  stats.games++;
  console.log("bot cover and return: ok");
}

console.log(JSON.stringify(stats));
assert.ok(stats.sold > 0 && stats.kept > 0 && stats.free > 0 && stats.stashes > 0 && stats.permits > 0, "every kind of auction ending happened");
process.exit(0);
