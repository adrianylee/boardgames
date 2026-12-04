import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room } = await import('../src/worker.js');

function fakeRoom(env = {}) {
  const data = new Map(), sockets = [];
  const ctx = {
    storage: { get: async (k) => structuredClone(data.get(k)), put: async (k, v) => { data.set(k, structuredClone(v)); }, setAlarm: async () => {}, getAlarm: async () => null, deleteAlarm: async () => {}, deleteAll: async () => data.clear() },
    blockConcurrencyWhile: (fn) => fn(),
    setWebSocketAutoResponse: () => {},
    getWebSockets: () => sockets,
  };
  const room = new Room(ctx, env);
  const call = async (action, body, code = 'ABCD') => {
    const res = await room.fetch(new Request(`http://x/api/${code}/${action}`, { method: 'POST', body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  const connect = (id) => {
    const ws = { readyState: 1, sent: [], deserializeAttachment: () => ({ id }), send(m) { this.sent.push(JSON.parse(m)); }, close() { this.readyState = 3; } };
    sockets.push(ws);
    return { ws, say: (a) => room.webSocketMessage(ws, JSON.stringify(a)), last: () => ws.sent.filter((m) => m.type === 'state').at(-1)?.state, errors: () => ws.sent.filter((m) => m.type === 'error').map((m) => m.message) };
  };
  return { room, call, connect };
}

test('create, join, resume and the lobby rules for joining', async () => {
  const { room, call } = fakeRoom();
  const host = await call('create', { name: 'Ana' });
  assert.equal(host.status, 200);
  assert.equal(host.body.code, 'ABCD');
  assert.equal((await call('create', { name: 'Ben' })).status, 409, 'a code is never reused');
  assert.equal((await call('join', { name: '  ' })).status, 400);
  assert.match((await call('join', { name: 'ana' })).body.error, /name is taken/);
  const ben = await call('join', { name: 'Ben' });
  assert.equal(ben.status, 200);
  assert.notEqual(ben.body.token, host.body.token);
  assert.equal((await call('resume', { token: ben.body.token })).body.id, ben.body.id);
  assert.equal((await call('resume', { token: 'nope' })).status, 403);
  for (const name of ['Cai', 'Dee', 'Eve']) assert.equal((await call('join', { name })).status, 200);
  assert.equal(room.record.lobby.opts.seats, 5, 'the table grows to fit everyone who joins');
  assert.match((await call('join', { name: 'Fay' })).body.error, /full/);
});

test('sockets get seat views that hide other hands, a bot plays from the alarm, and joining closes at start', async () => {
  const { room, call, connect } = fakeRoom();
  const ana = await call('create', { name: 'Ana' }), ben = await call('join', { name: 'Ben' });
  const a = connect(ana.body.id), b = connect(ben.body.id);
  await b.say({ type: 'start' });
  assert.match(b.errors()[0], /Only the host/);
  await a.say({ type: 'opts', opts: { seats: 3 } });
  await a.say({ type: 'start' });
  assert.match((await call('join', { name: 'Late' })).body.error, /already started/);
  const fa = a.last().game, fb = b.last().game;
  assert.equal(fa.me, 'p1');
  assert.equal(fb.me, 'p2');
  assert.deepEqual(fa.seats.map((s) => s.bot), [false, false, true]);
  assert.deepEqual(Object.keys(fa.view.draftHands), ['p1']);
  assert.deepEqual(Object.keys(fb.view.draftHands), ['p2']);
  assert.equal(fa.view.pack, undefined);
  assert.ok(fb.legal.length > 0 && fb.legal.every((v) => room.record.game.state.draftHands.p2.includes(v.cmd.cardId)));
  for (const id of room.record.game.state.draftHands.p1) assert.ok(!JSON.stringify(b.ws.sent.at(-1)).includes(id), 'Ben never receives Ana\'s draft cards');

  await a.say({ type: 'act', cmd: fa.legal[0].cmd });
  await b.say({ type: 'act', cmd: fb.legal[0].cmd });
  assert.equal(room.record.game.seq, 2);
  room.record.autoAt = 1;
  await room.alarm();
  assert.equal(room.record.game.state.draftRound, 1, 'the bot drafted from the alarm, closing the round');
  assert.equal(a.last().game.seq, 3);

  await a.say({ type: 'act', cmd: a.last().game.legal[0].cmd });
  await b.say({ type: 'nudge' });
  assert.match(b.errors().at(-1), /your move/);
  await a.say({ type: 'nudge' });
  assert.deepEqual(b.last().nudge.to, ['p2']);
  assert.equal(b.last().nudge.from, 'p1');
  await a.say({ type: 'congratulate' });
  assert.match(a.errors().at(-1), /end/);
});

test('a lobby ticket seats the roster in order, refuses ordinary joins and kicks, and reports the finished game once', async () => {
  const reports = [];
  const { room, call, connect } = fakeRoom({ PARTY_SECRET: 'k', PLATFORM: { fetch: async (url, init) => { reports.push(JSON.parse(init.body).token); return new Response('{}'); } } });
  const roster = [{ p: 'u-ana', n: 'Ana' }, { p: 'u-ben', n: 'Ben' }];
  const ticket = (you) => ({ c: 'ABCD', m: 'match-1', g: 'architects', a: false, r: roster, you });
  const ana = await call('party', ticket('u-ana')), ben = await call('party', ticket('u-ben'));
  assert.deepEqual([ana.status, ben.status], [200, 200]);
  assert.equal(ana.body.id, 'u-ana');
  assert.equal(room.record.lobby.host, 'u-ana');
  assert.equal((await call('party', { ...ticket('u-ana'), m: 'match-2' })).status, 409);
  assert.equal((await call('party', ticket('u-eve'))).status, 403);
  assert.equal((await call('join', { name: 'Eve' })).status, 403);
  const a = connect('u-ana');
  await a.say({ type: 'kick', seat: 1 });
  assert.match(a.errors().at(-1), /come from the lobby/);
  await a.say({ type: 'opts', opts: { seats: 3 } });
  await a.say({ type: 'start' });
  assert.deepEqual(room.record.game.seats.map((s) => s.id), ['u-ana', 'u-ben', null]);
  for (const s of room.record.game.seats) s.auto = !s.bot || undefined;
  for (let i = 0; i < 5000 && room.record.game.state.phase !== 'finished'; i++) { room.record.autoAt = 1; await room.alarm(); }
  assert.equal(room.record.game.state.phase, 'finished');
  assert.equal(reports.length, 1);
  const { verify } = await import('../../shared/party/server.js');
  const report = await verify('k', reports[0]);
  assert.equal(report.match, 'match-1');
  assert.deepEqual(report.result.sides.map((x) => x.players[0]), ['u-ana', 'u-ben', 'bot-p3']);
  room.record.autoAt = 1; await room.alarm();
  assert.equal(reports.length, 1, 'reported once');
  await a.say({ type: 'rematch' });
  assert.equal(room.record.party.seq, 1, 'a rematch re-arms the next report');
});

test("the lobby's bots set the table size, and the table starts by itself once everyone is in", async () => {
  const { room, call, connect } = fakeRoom();
  const roster = [{ p: 'u-ana', n: 'Ana', c: {} }, { p: 'u-ben', n: 'Ben', c: {} }];
  const ticket = (you) => ({ c: 'ABCD', m: 'match-1', g: 'architects', a: true, b: 2, bl: 'hard', o: {}, r: roster, you });
  await call('party', ticket('u-ana')); await call('party', ticket('u-ben'));
  assert.equal(room.record.lobby.opts.seats, 4, 'two people and two lobby bots make a four-seat table');
  connect('u-ana'); await room.persist();
  assert.equal(room.record.game, null, 'waits for everyone on the roster');
  connect('u-ben'); await room.persist();
  assert.deepEqual(room.record.game.seats.map((s) => s.id), ['u-ana', 'u-ben', null, null]);
  assert.equal(room.record.game.state.players.length, 4, 'the engine deals four players');
  assert.equal(room.record.game.seats.filter((s) => s.bot).length, 2);
});
