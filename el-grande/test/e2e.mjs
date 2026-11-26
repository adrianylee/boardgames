// End to end: real HTTP and WebSocket clients against `wrangler dev` (default http://127.0.0.1:8941).
// One socket player answers with a random command from the legal list it is sent; server bots fill the other seats.
// Every frame is checked for leaks. JOIN=ABCD seats socket players at an existing table and plays until it ends.
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8941';
const WS = BASE.replace(/^http/, 'ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const tokens = [];
const stats = { frames: 0, actions: 0, games: 0, phases: new Set(), events: new Set(), specials: new Set() };

class Player {
  constructor(name, { delay = 5, quick = true } = {}) { Object.assign(this, { name, delay, quick, F: null, errors: [], sentAt: -1, frames: 0, cheers: 0 }); }
  async sit(code) {
    const j = await post(code ? `/api/${code}/join` : '/api/create', { name: this.name, quickBots: this.quick });
    assert.equal(j.status, 200, JSON.stringify(j));
    Object.assign(this, { code: j.code, id: j.id, token: j.token });
    tokens.push(j.token);
    return this.open();
  }
  async open() {
    this.ws = new WebSocket(`${WS}/api/${this.code}/socket?token=${this.token}`);
    this.ws.onmessage = (e) => this.receive(e.data);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    return this;
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  receive(raw) {
    if (raw === 'pong') return;
    const m = JSON.parse(raw);
    if (m.type === 'error') return this.errors.push(m.message);
    if (m.type === 'congrats') { this.cheers = m.n; return; }
    for (const t of tokens) assert.ok(!raw.includes(t), `${this.name} was sent a seat token`);
    assert.ok(!raw.includes('"decks"') && !raw.includes('"secret":{'), 'deck order and redaction markers stay on the server');
    stats.frames++; this.frames++;
    assert.equal(m.room.you, this.id, 'each seat sees itself');
    const v = m.view;
    if (v) {
      stats.phases.add(v.phase);
      assert.deepEqual(Object.keys(v.castillo), [this.id], "another seat's Castillo count is never sent");
      for (const p of v.players) if (p.id !== this.id) assert.ok(p.powers === undefined && p.discardedPowers === undefined, "another seat's Power cards stay hidden");
      if (v.pending?.choices) assert.ok(Object.keys(v.pending.choices).every((id) => id === this.id), 'secret discs stay hidden');
      assert.equal(m.legal.length > 0, v.awaiting.includes(this.id) && m.room.phase === 'play', 'only a seat being asked gets options');
    }
    for (const e of m.events) {
      stats.events.add(e.t);
      if (e.t === 'special') stats.specials.add(e.kind);
      if (e.kind === 'recover-power' && e.player !== this.id) assert.equal(e.command, undefined, 'a recovered Power value is private');
    }
    this.F = m;
    if (m.legal.length && !this.idle && this.sentAt !== m.seq) {
      const seq = m.seq;
      setTimeout(() => {
        if (this.F.seq !== seq || this.sentAt === seq || !this.F.legal.length) return;
        this.sentAt = seq;
        const v = this.F.view;
        // Everyone sets a disc at once, so another seat's disc can arrive before the server has taken this one.
        if (v.phase === 'secret') { const k = `${this.F.room.games}|${v.round}|${v.turn?.cardId}|${v.pending.kind}`; if (this.discFor === k) return; this.discFor = k; }
        const options = this.F.legal;
        const command = options[Math.floor(Math.random() * options.length)];
        stats.actions++;
        this.send({ type: 'act', command });
      }, this.delay);
    }
  }
}
const until = async (f, what, ms = 240000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw Error('timed out waiting for ' + what); await sleep(20); } };
const over = (p) => until(() => p.F?.room.phase === 'over', 'the game to end');

if (process.env.JOIN) {
  const code = process.env.JOIN.toUpperCase();
  const names = ['Bea', 'Cyrus', 'Dev', 'Elif'].slice(0, Number(process.env.PLAYERS ?? 1));
  const players = [];
  for (const nm of names) players.push(await new Player(nm, { delay: Number(process.env.DELAY ?? 1200), quick: false }).sit(code));
  console.log(`seated ${names.join(', ')} at ${code}; they play until the game ends`);
  await until(() => players[0].F?.room.phase === 'over', 'the game to end', 3600000);
  console.log('over:', players[0].F.view.players.map((p) => `${p.id}:${p.score}`).join(' '));
  process.exit(0);
}

{
  const host = await new Player('Host').sit();
  const guest = await new Player('Guest').sit(host.code);
  assert.equal((await post(`/api/${host.code}/join`, { name: 'host' })).status, 400, 'duplicate names are refused');
  assert.equal((await post('/api/ZZZZ/join', { name: 'x' })).status, 404, 'unknown rooms are refused');
  assert.equal((await post(`/api/${host.code}/resume`, { token: 'nope' })).status, 403, 'a bad token gets no seat');
  guest.idle = true;
  host.send({ type: 'settings', seats: 3 });
  host.send({ type: 'start' });
  guest.send({ type: 'start' });
  await until(() => host.errors.length && guest.errors.length, 'start refusals');
  assert.match(host.errors.join(), /Fill all 3 seats/);
  assert.match(guest.errors.join(), /Only the host/);
  host.errors = []; guest.errors = [];
  host.send({ type: 'fill-bots' });
  await until(() => host.F.room.seats.length === 3, 'a bot to sit down');
  assert.ok(host.F.room.seats[2].bot);
  host.send({ type: 'start' });
  await until(() => host.F.room.phase === 'play', 'the game to start');
  guest.ws.close();
  await until(() => host.F.room.seats[1].online === false, 'the guest to show offline');
  host.send({ type: 'cover', seat: guest.id, on: true });
  await until(() => host.F.view.round >= 3, 'the covered seat to keep the game going');
  const again = await post(`/api/${host.code}/resume`, { token: guest.token });
  assert.equal(again.status, 200); assert.equal(again.id, guest.id, 'the token resumes the same seat');
  guest.idle = false; guest.frames = 0;
  await guest.open();
  await until(() => guest.frames > 0, "the guest's first frame back");
  assert.equal(guest.F.room.seats[1].away, false, 'coming back takes the seat back from the bot');
  await over(host); await sleep(200);
  assert.deepEqual(host.F.view.winners, guest.F.view.winners, 'everyone sees the same winners');
  stats.games++;
  host.send({ type: 'congrats' }); guest.send({ type: 'congrats' });
  await sleep(300);
  assert.ok(host.cheers >= 1 && guest.cheers >= 1, 'every seat hears the congratulations');
  host.send({ type: 'start' });
  await until(() => host.F.room.games === 2 && host.F.room.phase === 'play', 'the rematch');
  await over(host);
  stats.games++;
  assert.deepEqual([...host.errors, ...guest.errors], [], 'no unexpected errors');
  host.ws.close(); guest.ws.close();
  console.log(`3 seats (2 people, 1 bot): two games, scores ${host.F.view.players.map((p) => p.score).join(' ')}`);
}

for (const seats of [4, 5]) {
  const host = await new Player('Host').sit();
  host.send({ type: 'settings', seats, shortGame: seats === 5 });
  host.send({ type: 'fill-bots' });
  await until(() => host.F?.room.seats.length === seats, 'bots to fill the table');
  assert.equal((await post(`/api/${host.code}/join`, { name: 'Late' })).status, 400, 'a full table refuses newcomers');
  host.send({ type: 'start' });
  await over(host);
  stats.games++;
  assert.equal(host.F.view.roundSchedule.length, seats === 5 ? 6 : 9);
  assert.deepEqual(host.errors, [], 'no unexpected errors');
  host.ws.close();
  console.log(`${seats} seats (1 person, ${seats - 1} bots): scores ${host.F.view.players.map((p) => p.score).join(' ')}, winners ${host.F.view.winners}`);
}

console.log(JSON.stringify({ ...stats, phases: [...stats.phases], events: [...stats.events], specials: [...stats.specials] }));
for (const p of ['power', 'recruit', 'choose-action', 'place', 'special', 'secret', 'finished']) assert.ok(stats.phases.has(p), `phase ${p} was seen over the socket`);
process.exit(0);
