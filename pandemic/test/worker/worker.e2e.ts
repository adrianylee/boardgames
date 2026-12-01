// End-to-end: runs `wrangler dev` on 8963 (or reuses one already there), plays a real game over WebSockets.
// Run with `npm run test:worker`.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 8963;
const HTTP = `http://127.0.0.1:${PORT}`;
const WS = `ws://127.0.0.1:${PORT}`;
const root = fileURLToPath(new URL('../../', import.meta.url));
let server: ChildProcess | null = null;

const alive = () => fetch(`${HTTP}/api/nope`).then((r) => r.status === 404, () => false);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  if (await alive()) return;
  server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) {
    if (await alive()) return;
    await sleep(500);
  }
  throw new Error('wrangler dev did not start');
});

after(() => {
  if (!server?.pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F']);
  else server.kill();
});

const post = async (path: string, body: unknown) => {
  const res = await fetch(HTTP + path, { method: 'POST', body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as any };
};

type Frame = { type: string; [k: string]: any };
/** Paths where a hidden-deck, rng, seed or token key appears with anything but a bare deck count. */
function leaks(v: unknown, path = ''): string[] {
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v).flatMap(([k, x]) => {
    const bad = k === 'rng' || k === 'seed' || k === 'token' || ((k === 'playerDeck' || k === 'infectionDeck') && typeof x !== 'number');
    return bad ? [`${path}.${k}`] : leaks(x, `${path}.${k}`);
  });
}

class Client {
  frames: Frame[] = [];
  state: any = null;
  errors: string[] = [];
  closed: { code: number } | null = null;
  ws!: WebSocket;
  code: string;
  token: string;
  constructor(code: string, token: string) {
    this.code = code;
    this.token = token;
  }
  async open() {
    this.ws = new WebSocket(`${WS}/api/${this.code}/socket?token=${this.token}`);
    this.ws.onmessage = (ev) => {
      const text = String(ev.data);
      if (text === 'pong') return;
      const f = JSON.parse(text) as Frame;
      assert.deepEqual(leaks(f), [], 'frame leaks hidden state');
      this.frames.push(f);
      if (f.type === 'state') this.state = f.state;
      if (f.type === 'error') this.errors.push(f.message);
    };
    this.ws.onclose = (ev) => (this.closed = { code: ev.code });
    await new Promise<void>((res, rej) => {
      this.ws.onopen = () => res();
      this.ws.onerror = () => rej(new Error('socket error'));
    });
    await this.until(() => this.state);
    return this;
  }
  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }
  async until<T>(fn: () => T, ms = 8000): Promise<NonNullable<T>> {
    const end = Date.now() + ms;
    for (;;) {
      const v = fn();
      if (v) return v as NonNullable<T>;
      if (Date.now() > end) throw new Error('timeout waiting; errors: ' + this.errors.join('|'));
      await sleep(15);
    }
  }
  close() {
    this.ws.close();
  }
}

test('create, join, start, play to the end, resume, no deck leaks', { timeout: 240000 }, async () => {
  const created = await post('/api/create', { name: 'Ann' });
  assert.equal(created.status, 200);
  const code: string = created.body.code;
  assert.match(code, /^[A-Z]{4}$/);
  assert.equal((await post('/api/create', { name: '' })).status, 400);

  const joined = await post(`/api/${code}/join`, { name: 'Bo' });
  assert.equal(joined.status, 200);
  assert.equal((await post(`/api/${code}/join`, { name: 'Bo' })).status, 400, 'duplicate name');
  assert.equal((await post(`/api/ZZZZ/join`, { name: 'X' })).status, 404);
  assert.equal((await post(`/api/${code}/resume`, { token: 'bogus' })).status, 403);
  const again = await post(`/api/${code}/resume`, { token: created.body.token });
  assert.equal(again.body.id, created.body.id);

  const a = await new Client(code, created.body.token).open();
  let b = await new Client(code, joined.body.token).open();
  await a.until(() => a.state.players.length === 2 && a.state.players.every((p: any) => p.online));
  assert.equal(a.state.phase, 'lobby');
  assert.equal(a.state.you, 0);
  assert.equal(b.state.you, 1);
  assert.equal(a.state.host, 0);

  b.send({ type: 'opts', difficulty: 'heroic' });
  await b.until(() => b.errors.length);
  assert.match(b.errors[0]!, /host/);
  b.send({ type: 'start' });
  a.send({ type: 'opts', difficulty: 'heroic', roleMode: 'choose' });
  await b.until(() => b.state.opts.difficulty === 'heroic' && b.state.opts.roleMode === 'choose');
  a.send({ type: 'start' });
  await a.until(() => a.errors.some((e) => /choose a role/.test(e)));
  a.send({ type: 'pickRole', role: 'medic' });
  b.send({ type: 'pickRole', role: 'medic' });
  await b.until(() => b.errors.some((e) => /taken/.test(e)));
  b.send({ type: 'pickRole', role: 'scientist' });
  await a.until(() => a.state.players.every((p: any) => p.role));
  a.send({ type: 'start' });
  await b.until(() => b.state.phase === 'game');
  a.errors.length = 0;
  b.errors.length = 0;
  assert.deepEqual(a.state.players.map((p: any) => p.role), ['medic', 'scientist']);
  assert.equal(a.state.game.viewer, 'p0');
  assert.equal(b.state.game.viewer, 'p1');

  const sock = () => [a, b] as const;
  const clientAt = (seat: number) => sock()[seat]!;
  let steps = 0;
  let resumed = false;
  let nudged = false;
  while (steps < 200) {
    const s = a.state;
    if (s.game.status !== 'playing') break;
    const seat: number = s.waiting;
    const actor = clientAt(seat);
    const other = clientAt(1 - seat);

    if (!nudged) {
      nudged = true;
      other.send({ type: 'nudge' });
      await a.until(() => a.state.nudge?.count === 1 && b.state.nudge?.count === 1);
      assert.equal(a.state.nudge.to, seat);
      assert.equal(a.state.nudge.from, 1 - seat);
      other.send({ type: 'act', action: { t: 'endActions' } });
      await other.until(() => other.errors.length);
      other.errors.length = 0;
    }

    const options: any[] = actor.state.game.options;
    assert.ok(options.length > 0, 'waiting player has legal options');
    assert.deepEqual(other.state.game.options.filter((o: any) => !['playEvent', 'proceed', 'tableRuleDone'].includes(o.action.t)), [], 'only events are open to the other seat');
    const pick = options[Math.floor(Math.random() * options.length)];
    const seq0 = a.state.seq;
    const mark = actor.frames.length;
    actor.send({ type: 'act', action: pick.action });
    await a.until(() => a.state.seq > seq0 || actor.errors.length);
    assert.equal(actor.errors.length, 0, `legal action rejected: ${JSON.stringify(pick)} ${actor.errors}`);
    const f = actor.frames.slice(mark);
    const iEvents = f.findIndex((x) => x.type === 'events');
    const iState = f.findIndex((x) => x.type === 'state' && x.state.seq > seq0);
    assert.ok(iEvents >= 0 && iEvents < iState, 'events frame precedes state frame');
    assert.equal(f[iEvents]!.seq, f[iState]!.state.seq);
    await b.until(() => b.state.seq === a.state.seq);
    steps++;

    if (steps === 6 && !resumed) {
      resumed = true;
      const snapshot = JSON.stringify(b.state.game);
      b.close();
      await a.until(() => !a.state.players[1].online);
      const r = await post(`/api/${code}/resume`, { token: joined.body.token });
      assert.equal(r.status, 200);
      b = await new Client(code, r.body.token).open();
      assert.equal(JSON.stringify(b.state.game), snapshot, 'refreshed client sees the same game');
      assert.equal(b.state.you, 1);
      await a.until(() => a.state.players[1].online);
    }
  }
  assert.ok(steps > 10, `played ${steps} steps`);
  assert.ok(resumed);

  const end = a.state.game.status;
  console.log(`played ${steps} steps, game status: ${end}`);
  if (end !== 'playing') {
    assert.ok(['won', 'lost'].includes(end));
    a.send({ type: 'lobby' });
    await b.until(() => b.state.phase === 'lobby');
  }

  // a second tab for the same seat evicts the first
  const a2 = await new Client(code, created.body.token).open();
  await a.until(() => a.closed);
  assert.equal(a.closed!.code, 4001);
  a2.close();
  b.close();
});

async function table(touchMove: boolean) {
  const created = await post('/api/create', { name: 'Ann' });
  const joined = await post(`/api/${created.body.code}/join`, { name: 'Bo' });
  const a = await new Client(created.body.code, created.body.token).open();
  const b = await new Client(created.body.code, joined.body.token).open();
  await a.until(() => a.state.players.length === 2);
  if (touchMove) {
    b.send({ type: 'opts', touchMove: true });
    await b.until(() => b.errors.some((e) => /host/.test(e)));
    a.send({ type: 'opts', touchMove: true });
    await b.until(() => b.state.opts.touchMove === true);
  }
  a.send({ type: 'start' });
  await b.until(() => b.state.phase === 'game' && a.state.phase === 'game');
  a.errors.length = 0;
  b.errors.length = 0;
  const turnSeat = Number(a.state.game.turn.player.slice(1));
  const [mover, other] = turnSeat === 0 ? [a, b] : [b, a];
  return { mover, other, close: () => (a.close(), b.close()) };
}

async function drive(c: Client, others: Client[]) {
  const seq = c.state.seq;
  const opt = c.state.game.options.find((o: any) => o.action.t === 'drive');
  assert.ok(opt, 'the turn player can drive');
  c.send({ type: 'act', action: opt.action });
  await c.until(() => c.state.seq > seq || c.errors.length);
  assert.deepEqual(c.errors, []);
  for (const o of others) await o.until(() => o.state.seq === c.state.seq);
  return opt.label as string;
}

test('undo and confirm turn over the wire, then touch move', { timeout: 120000 }, async () => {
  const { mover, other, close } = await table(false);
  assert.equal(mover.state.opts.touchMove, false);
  assert.equal(mover.state.canUndo, false);
  const me = mover.state.game.turn.player;

  await drive(mover, [other]);
  const second = await drive(mover, [other]);
  assert.equal(mover.state.game.turn.actionsLeft, 2);
  assert.equal(mover.state.canUndo, true);
  assert.equal(mover.state.undoLabel, second);
  assert.equal(other.state.canUndo, false);

  other.send({ type: 'undo' });
  await other.until(() => other.errors.some((e) => /whose turn/.test(e)));

  const frames = mover.frames.length;
  mover.send({ type: 'undo' });
  await other.until(() => other.state.undone?.id === 1);
  await mover.until(() => mover.state.game.turn.actionsLeft === 3);
  assert.equal(other.state.undone.label, second);
  assert.ok(!mover.frames.slice(frames).some((f) => f.type === 'events'), 'undo sends no events frame');
  assert.match(other.state.log.at(-1).text, new RegExp(`undid ${second}`));

  for (let i = 0; i < 3; i++) await drive(mover, [other]);
  assert.equal(mover.state.game.turn.actionsLeft, 0);
  assert.equal(mover.state.game.turn.phase, 'actions', 'the turn waits for Confirm turn');
  assert.equal(mover.state.game.turn.player, me);
  assert.equal(mover.state.canUndo, true);

  const seq = mover.state.seq;
  mover.send({ type: 'act', action: { t: 'endActions' } });
  await mover.until(() => mover.state.seq > seq);
  assert.equal(mover.state.canUndo, false);
  assert.ok(!(mover.state.game.turn.player === me && mover.state.game.turn.phase === 'actions'), 'confirmed: the turn moved on');
  close();

  const tm = await table(true);
  assert.equal(tm.other.state.opts.touchMove, true);
  const tmMe = tm.mover.state.game.turn.player;
  await drive(tm.mover, [tm.other]);
  assert.equal(tm.mover.state.canUndo, false);
  tm.mover.send({ type: 'undo' });
  await tm.mover.until(() => tm.mover.errors.some((e) => /Touch move/.test(e)));
  tm.mover.errors.length = 0;
  for (let i = 0; i < 2; i++) await drive(tm.mover, [tm.other]);
  const mark = tm.mover.frames.length;
  await drive(tm.mover, [tm.other]);
  const g = tm.mover.state.game;
  assert.ok(!(g.turn.player === tmMe && g.turn.phase === 'actions'), 'the fourth action ended the actions phase by itself');
  const ev = tm.mover.frames.slice(mark).find((f) => f.type === 'events');
  assert.ok(ev && ev.events.length > 1, 'one events frame carries the drive and the draw that followed');
  tm.close();
});
