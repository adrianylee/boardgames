// End-to-end: two scripted humans plus one server bot play whole games over real HTTP + WebSocket
// against `wrangler dev` (default http://127.0.0.1:8967). Every frame is checked for leaked secrets.
import assert from "node:assert/strict";
import { MAPS, paymentOptions, canTakeFace, handCount, stationOptions } from "../public/rules.js";

const BASE = process.env.BASE ?? "http://127.0.0.1:8967";
const WS = BASE.replace(/^http/, "ws");
const MAP = process.env.MAP ?? "europe";
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const secrets = [];
const stats = { frames: 0, claims: 0, tunnels: 0, draws: 0, tickets: 0, stations: 0 };

class Player {
  constructor(name) { Object.assign(this, { name, S: null, errors: [], busy: false, done: null }); this.over = new Promise((r) => (this.done = r)); }
  async sit(code) {
    const j = await post(code ? `/api/${code}/join` : "/api/create", { name: this.name });
    assert.equal(j.status, 200, JSON.stringify(j));
    Object.assign(this, { code: j.code, id: j.id, token: j.token });
    secrets.push(j.id, j.token);
    await this.connect();
    return this;
  }
  // Reconnects like the browser client does, so a dev-server reload does not strand the test.
  async connect() {
    this.ws = new WebSocket(`${WS}/api/${this.code}/socket?token=${this.token}`);
    this.ws.onmessage = (e) => this.receive(e.data);
    this.ws.onclose = () => { if (!this.finished) setTimeout(() => this.connect().catch(() => {}), 500); };
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.sent = null;
  }
  send(a) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(a)); }
  receive(raw) {
    if (raw === "pong") return;
    const m = JSON.parse(raw);
    if (m.type === "error") return this.errors.push(m.message);
    if (m.type !== "state") return;
    for (const x of secrets) if (x !== this.id && x !== this.token) assert.ok(!raw.includes(x), `${this.name} was sent another player's secret`);
    const s = m.state;
    stats.frames++;
    s.players.forEach((p, i) => {
      if (i === s.you) return;
      assert.equal(p.hand, null, "other hands stay hidden");
      if (s.phase !== "over") assert.equal(p.tickets, null, "other tickets stay hidden");
      assert.equal(p.offer, null, "other offers stay hidden");
    });
    for (const e of s.events) if (e.only !== undefined && e.only !== s.you) assert.ok(!("card" in e) && !("tickets" in e), "private event fields stay hidden");
    this.S = s;
    if (s.phase === "over") { this.finished = true; return this.done(s); }
    this.decide();
  }
  myMove(s) {
    if (s.phase === "setup") return !!s.players[s.you].offer;
    return ["idle", "tunnel", "tickets"].includes(s.phase) && s.turn === s.you;
  }
  decide() {
    if (this.busy || this.sent === this.S.seq || !this.myMove(this.S)) return;
    this.busy = true;
    const seq = this.S.seq;
    setTimeout(() => {
      this.busy = false;
      if (this.S.seq !== seq) return this.decide();
      if (this.myMove(this.S)) { this.sent = seq; this.move(this.S); }
    }, 15);
  }
  move(s) {
    const me = s.players[s.you], map = MAPS[s.map];
    if (s.phase === "setup") return this.send({ type: "keepSetup", ids: me.offer.map((t) => t.id) });
    if (s.phase === "tunnel") { stats.tunnels++; return this.send({ type: "tunnel", pay: Math.random() < 0.8 }); }
    if (s.phase === "tickets") { stats.tickets++; return this.send({ type: "keepTickets", ids: [me.offer[0].id] }); }
    if (s.drawn === 0) {
      const claimable = map.routes.filter((r) => paymentOptions(s, r, s.you).length);
      if (claimable.length && (Math.random() < 0.6 || handCount(me.hand) > 12)) {
        stats.claims++;
        const r = claimable.sort((a, b) => b.len - a.len)[0];
        return this.send({ type: "claim", route: r.id, opt: 0 });
      }
      if (stationOptions(s, s.you).length && Math.random() < 0.04) {
        const city = Object.keys(map.cities).find((c) => s.stations[c] === undefined);
        stats.stations++;
        return this.send({ type: "station", city, opt: 0 });
      }
      if (s.ticketDeck && Math.random() < 0.03) return this.send({ type: "drawTickets" });
    }
    stats.draws++;
    const slot = [0, 1, 2, 3, 4].find((i) => canTakeFace(s, i) && Math.random() < 0.3);
    if (slot !== undefined) return this.send({ type: "takeFace", slot });
    if (s.deck || s.discard) return this.send({ type: "takeDeck" });
    const any = [0, 1, 2, 3, 4].find((i) => canTakeFace(s, i));
    return this.send(any !== undefined ? { type: "takeFace", slot: any } : { type: "drawTickets" });
  }
}

const watchdog = setTimeout(() => {
  const s = ann.S;
  console.error("timed out", stats, { phase: s?.phase, turn: s?.turn, drawn: s?.drawn, seq: s?.seq, bots: s?.players.map((p) => p.bot), errors: [...ann.errors, ...bob.errors], last: s?.events.slice(-4) });
  process.exit(1);
}, +(process.env.TIMEOUT ?? 10 * 60 * 1000));
const ann = await new Player("Ann").sit();
const bob = await new Player("Bob").sit(ann.code);
ann.send({ type: "map", map: MAP });
ann.send({ type: "addBot" });
await new Promise((r) => setTimeout(r, 300));
assert.equal(ann.S.players.length, 3, "two humans and a bot seated");
ann.send({ type: "start" });
const [a, b] = await Promise.all([ann.over, bob.over]);
clearTimeout(watchdog);
assert.equal(a.scores.length, 3);
assert.deepEqual(a.scores, b.scores, "both players see the same final scores");
assert.ok(a.players.every((p) => Array.isArray(p.tickets)), "tickets are revealed at game over");
const unexpected = [...ann.errors, ...bob.errors].filter((e) => !/already chosen your tickets/.test(e));
assert.deepEqual(unexpected, [], "no rejected moves");
console.log(`${MAP} game over`, a.scores.map((r) => `${a.players[r.player].name}:${r.total}`).join(" "), stats);
ann.finished = bob.finished = true; ann.ws.close(); bob.ws.close();
