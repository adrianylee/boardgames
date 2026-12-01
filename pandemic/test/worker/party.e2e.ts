// End-to-end lobby seating: runs this Worker under `wrangler dev` with a test PARTY_SECRET, plus a fake hub Worker
// named "boardgames" that its PLATFORM binding reaches through wrangler's dev registry. Seats two players from signed
// tickets, plays a game to the end over the normal socket, and checks the signed result report and its retry.
// Run with `npm run test:party`.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, openSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sign, verify } from '../../../shared/party/server.js';

const KEY = 'party-e2e-test-key';
const GAME = 8964;
const PLATFORM = 8966;
const HTTP = `http://127.0.0.1:${GAME}`;
const root = fileURLToPath(new URL('../../', import.meta.url));
const wrangler = `${root}node_modules/wrangler/bin/wrangler.js`;
const servers: ChildProcess[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const up = (url: string) => fetch(url).then(() => true, () => false);

before(async () => {
  // Its own storage, so a table left by another dev server on this folder can't answer for this one.
  const state = mkdtempSync(join(tmpdir(), 'pandemic-party-'));
  const ready = async (url: string) => {
    for (let i = 0; i < 240; i++) {
      if (await up(url)) return;
      await sleep(500);
    }
    throw new Error(`wrangler dev did not start: ${url}`);
  };
  // The fake hub registers first, so the game's PLATFORM binding finds it in the dev registry from the start.
  const log = (name: string) => ['ignore', openSync(join(state, name), 'w'), openSync(join(state, name), 'a')] as const;
  console.log(`server logs in ${state}`);
  servers.push(spawn(process.execPath, [wrangler, 'dev', '--port', String(PLATFORM), '--ip', '127.0.0.1', '--inspector-port', '9266'], { cwd: `${root}test/worker/fake-platform`, stdio: [...log('platform.log')] }));
  await ready(`http://127.0.0.1:${PLATFORM}/state`);
  servers.push(spawn(process.execPath, [wrangler, 'dev', '--port', String(GAME), '--ip', '127.0.0.1', '--inspector-port', '9264', '--persist-to', state, '--var', `PARTY_SECRET:${KEY}`], { cwd: root, stdio: [...log('game.log')] }));
  await ready(`${HTTP}/api/nope`);
});

after(() => {
  for (const s of servers) {
    if (!s.pid) continue;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(s.pid), '/T', '/F']);
    else s.kill();
  }
});

const post = async (path: string, body: unknown) => {
  const res = await fetch(HTTP + path, { method: 'POST', body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as any };
};
const platform = async (): Promise<{ attempts: number; accepted: string[] }> => (await fetch(`http://127.0.0.1:${PLATFORM}/state`)).json() as any;
const until = async <T>(fn: () => T | Promise<T>, what: string, ms = 20000): Promise<NonNullable<T>> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v as NonNullable<T>;
    if (Date.now() > end) throw new Error(`timeout waiting for ${what}`);
    await sleep(25);
  }
};

class Client {
  state: any = null;
  errors: string[] = [];
  ws!: WebSocket;
  code: string;
  token: string;
  constructor(code: string, token: string) {
    this.code = code;
    this.token = token;
  }
  async open() {
    this.ws = new WebSocket(`ws://127.0.0.1:${GAME}/api/${this.code}/socket?token=${this.token}`);
    this.ws.onmessage = (ev) => {
      if (ev.data === 'pong') return;
      const f = JSON.parse(String(ev.data));
      if (f.type === 'state') this.state = f.state;
      if (f.type === 'error') this.errors.push(f.message);
    };
    await new Promise<void>((res, rej) => {
      this.ws.onopen = () => res();
      this.ws.onerror = () => rej(new Error('socket error'));
    });
    await until(() => this.state, 'first state frame');
    return this;
  }
  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }
}

const roster = [{ p: 'hub-ann', n: 'Ann' }, { p: 'hub-bo', n: 'Bo' }];
const ticket = (you: string, extra: Record<string, unknown> = {}, key = KEY) =>
  sign(key, { m: 'match-1', g: 'pandemic', c: 'PQRS', r: roster, b: 0, bl: 'normal', a: false, you, exp: Date.now() + 60_000, ...extra });

/** Ends each turn as soon as allowed and takes the first offer otherwise, so the deck or the outbreaks end the game fast. */
async function playToTheEnd(seats: Client[]): Promise<string> {
  for (let steps = 0; steps < 600; steps++) {
    const s = seats[0]!.state;
    if (s.game.status !== 'playing') return s.game.status;
    const actor = seats[s.waiting]!;
    const options: any[] = actor.state.game.options;
    const pick = options.find((o) => o.action.t === 'endActions') ?? options.find((o) => o.action.t === 'proceed') ?? options[0];
    assert.ok(pick, 'the waiting seat has a legal option');
    const seq = s.seq;
    actor.send({ type: 'act', action: pick.action });
    await until(() => seats.every((c) => c.state.seq > seq) || actor.errors.length, 'the move to land');
    assert.deepEqual(actor.errors, [], 'legal action accepted');
  }
  throw new Error('the game did not end in 600 moves');
}

test('a lobby ticket seats the roster, plays over the normal socket and reports a signed co-op result', { timeout: 240_000 }, async () => {
  assert.equal((await post('/api/party/seat', { token: await ticket('hub-ann', {}, 'wrong-key') })).status, 403, 'forged ticket');
  assert.equal((await post('/api/party/seat', { token: await ticket('hub-ann', { exp: Date.now() - 1 }) })).status, 403, 'expired ticket');
  const five = Array.from({ length: 5 }, (_, i) => ({ p: `x${i}`, n: `X${i}` }));
  assert.match((await post('/api/party/seat', { token: await ticket('x0', { c: 'WXYZ', m: 'match-5', r: five }) })).body.error, /full/);

  const ann = await post('/api/party/seat', { token: await ticket('hub-ann') });
  assert.equal(ann.status, 200);
  assert.deepEqual([ann.body.code, ann.body.id], ['PQRS', 'hub-ann']);
  const bo = await post('/api/party/seat', { token: await ticket('hub-bo') });
  assert.deepEqual([bo.status, bo.body.id], [200, 'hub-bo']);
  assert.equal((await post('/api/party/seat', { token: await ticket('hub-ann', { m: 'match-2' }) })).status, 409, 'another match cannot take the code');
  assert.equal((await post('/api/party/seat', { token: await ticket('stranger') })).status, 403, 'not on the roster');
  assert.equal((await post('/api/PQRS/join', { name: 'Eve' })).status, 403, 'ordinary joins are refused');
  assert.equal((await post('/api/PQRS/resume', { token: bo.body.token })).body.id, 'hub-bo', 'the seat token resumes like any other');

  const a = await new Client('PQRS', ann.body.token).open();
  const b = await new Client('PQRS', bo.body.token).open();
  await until(() => a.state.players.every((p: any) => p.online), 'both seats online');
  assert.deepEqual(a.state.players.map((p: any) => p.name), ['Ann', 'Bo']);
  assert.equal(a.state.host, 0, 'the party host hosts the table');
  assert.equal(a.state.phase, 'lobby', 'a set-up game waits for its own Start');
  assert.deepEqual(a.state.opts, { difficulty: 'standard', roleMode: 'random', touchMove: false });

  a.send({ type: 'opts', difficulty: 'introductory' });
  await until(() => b.state.opts.difficulty === 'introductory', 'the host to change difficulty');
  a.send({ type: 'start' });
  await until(() => b.state.phase === 'game', 'the game to start');
  assert.equal((await platform()).attempts, 0, 'nothing is reported mid-game');

  const status = await playToTheEnd([a, b]);
  // The fake hub refuses the first report. Any change at the table retries it, so keep re-selecting the host until it lands.
  const delivered = (n: number) => until(async () => {
    a.send({ type: 'makeHost', seat: 0 });
    await sleep(300);
    const got = (await platform()).accepted;
    return got.length >= n ? got : null;
  }, `report ${n}`, 60_000);
  const [token] = await delivered(1);
  const report = await verify(KEY, token);
  assert.deepEqual({ ...report, exp: 0 }, {
    match: 'match-1', game: 'pandemic', seq: 0, exp: 0,
    result: { kind: 'coop', mode: null, players: ['hub-ann', 'hub-bo'], success: status === 'won', reached: report.result.reached, unit: 'cures', goal: 4, of: 4 },
  });

  a.send({ type: 'lobby' });
  await until(() => b.state.phase === 'lobby', 'play again from the setup screen');
  a.send({ type: 'start' });
  await until(() => b.state.phase === 'game', 'the second game');
  await playToTheEnd([a, b]);
  const second = (await delivered(2))[1];
  assert.equal((await verify(KEY, second)).seq, 1, 'play again reports with the next seq');
  await sleep(1000);
  assert.deepEqual(await platform().then((p) => [p.attempts, p.accepted.length]), [3, 2], 'one refused attempt, then each game delivered exactly once');
  a.ws.close();
  b.ws.close();
});

test('standalone tables still create and join with the party wiring in place', { timeout: 60_000 }, async () => {
  const created = await post('/api/create', { name: 'Solo' });
  assert.equal(created.status, 200);
  assert.equal((await post(`/api/${created.body.code}/join`, { name: 'Friend' })).status, 200);
});
