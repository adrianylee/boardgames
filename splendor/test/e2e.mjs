// End-to-end over real HTTP and WebSockets against `wrangler dev` (default http://127.0.0.1:8991).
// Bots fill tables of 2, 3 and 4 and play whole games, then a rematch. Every frame is checked for leaks.
// JOIN=ABCD seats BOTS (default 2) bots at an existing table, for example one a browser opened, and plays until it ends.
import assert from 'node:assert/strict';
import { choose } from './bot.js';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8991';
const WS = BASE.replace(/^http/, 'ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const tokens = [];

class Bot {
  constructor(name, delay = 15) { Object.assign(this, { name, delay, S: null, errors: [], cheers: 0, sentSeq: -1, blind: new Set() }); }
  async sit(code) {
    const j = await post(code ? `/api/${code}/join` : '/api/create', { name: this.name });
    assert.equal(j.status, 200, JSON.stringify(j));
    assert.equal(j.id, undefined, 'seat ids stay on the server');
    Object.assign(this, { code: j.code, token: j.token });
    tokens.push(j.token);
    this.ws = new WebSocket(`${WS}/api/${j.code}/socket?token=${j.token}`);
    this.ws.onmessage = (e) => this.receive(e.data);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    return this;
  }
  send(a) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(a)); }
  receive(raw) {
    const m = JSON.parse(raw);
    if (m.type === 'error') return this.errors.push(m.message);
    if (m.type === 'congrats') { this.cheers = m.n; return; }
    if (m.type !== 'state') return;
    for (const t of tokens) if (t !== this.token) assert.ok(!raw.includes(t), `${this.name} was sent another seat's token`);
    const s = (this.S = m.state), table = `${s.code}:${s.games}`;
    if (Bot.table !== table) { Bot.checked += Bot.blindIds.size; Bot.table = table; Bot.blindIds = new Set(); Bot.public = new Set(); }
    if (this.table !== table) { this.table = table; this.blind = new Set(); }
    if (s.game) {
      for (const p of s.game.players) p.purchased.forEach((id) => Bot.public.add(id));
      const me = s.game.players.find((p) => p.seat === s.you);
      if (s.last?.type === 'reserve' && s.last.by === s.you && s.last.cardId === undefined) {
        const id = me.reserved[s.last.slot];
        this.blind.add(id); Bot.blindIds.add(id);
      }
    }
    for (const id of Bot.blindIds) if (!this.blind.has(id) && !Bot.public.has(id)) assert.ok(!raw.includes(id), `${this.name} saw a blind reserve ${id}`);
    if (s.phase === 'play' && s.game.current === s.you && s.seq !== this.sentSeq) {
      this.sentSeq = s.seq;
      setTimeout(() => { const a = choose(s, Math.random, 0.15); if (a) this.send({ type: 'move', action: a }); }, this.delay);
    }
  }
}
Object.assign(Bot, { table: null, checked: 0, blindIds: new Set(), public: new Set() });
const until = (bot, pred) => new Promise((res) => { const t = setInterval(() => { if (bot.S && pred(bot.S)) { clearInterval(t); res(bot.S); } }, 30); });

if (process.env.JOIN) {
  const code = process.env.JOIN.toUpperCase(), names = ['Vesper', 'Old Tom', 'Marguerite'].slice(0, Number(process.env.BOTS ?? 2));
  const bots = [];
  for (const nm of names) bots.push(await new Bot(nm, Number(process.env.DELAY ?? 700)).sit(code));
  console.log(`seated ${names.join(', ')} at ${code}; they play until the game ends`);
  await until(bots[0], (s) => s.phase === 'over');
  console.log('over:', JSON.stringify(bots[0].S.game.result.standings));
  await sleep(Number(process.env.LINGER ?? 1500));
  bots[0].send({ type: 'congrats' });
  await sleep(500);
  process.exit(0);
}

const stats = [];
for (const n of [2, 3, 4]) {
  const host = await new Bot('Host').sit();
  const bots = [host];
  for (let i = 1; i < n; i++) bots.push(await new Bot('Bot' + i).sit(host.code));
  assert.equal((await post(`/api/${host.code}/join`, { name: 'host' })).status, 400, 'duplicate names are refused');
  await until(host, (s) => s.players.length === n && s.players.every((p) => p.online));
  bots[1].send({ type: 'start' });
  await sleep(150);
  assert.match(bots[1].errors.at(-1), /Only the host/);
  host.send({ type: 'start' });
  const t0 = Date.now();
  const end = await until(host, (s) => s.phase === 'over');
  await sleep(200);
  for (const b of bots) {
    assert.equal(b.S.phase, 'over');
    const top = Math.max(...b.S.game.players.map((p) => p.score));
    assert.ok(top >= 15);
    for (const w of b.S.game.result.winners) assert.equal(b.S.game.players.find((p) => p.seat === w).score, top);
  }
  host.send({ type: 'congrats' }); bots[1].send({ type: 'congrats' });
  await sleep(300);
  assert.ok(bots.every((b) => b.cheers >= 1), 'every seat hears the congratulations');
  host.send({ type: 'start' });
  await until(host, (s) => s.games === 2 && s.phase === 'play');
  const errs = bots.flatMap((b) => b.errors).filter((m) => !/Only the host/.test(m));
  assert.deepEqual(errs, [], 'no unexpected errors');
  bots.forEach((b) => b.ws.close());
  stats.push({ players: n, moves: end.log.length, turns: end.game.turn, winners: end.game.result.winners.map((w) => end.players[w].name), scores: end.game.players.map((p) => p.score), ms: Date.now() - t0 });
}
console.log(JSON.stringify(stats, null, 1));
Bot.checked += Bot.blindIds.size;
console.log(`blind reserves checked: ${Bot.checked}`);
assert.ok(Bot.checked > 0, 'some blind reserves were made and checked');
process.exit(0);
