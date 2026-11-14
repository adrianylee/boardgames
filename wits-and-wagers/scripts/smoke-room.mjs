import assert from 'node:assert/strict';

export async function inspect(base, path, body, wanted = 200) {
  const opts = { signal: AbortSignal.timeout(12_000) };
  if (body) Object.assign(opts, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const response = await fetch(new URL(path, base), opts);
  const payload = await response.json();
  assert.equal(response.status, wanted, payload.error || 'Unexpected HTTP response');
  return payload;
}

export function connectSeat(base, { code, token }) {
  const url = new URL('/api/rooms/' + code + '/live', base);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(url, ['wits.v1', 'seat.' + token]);
  let state = null;
  let sequence = 0;
  let closed = false;
  const requests = new Map();
  const listeners = new Set();
  const stop = () => {
    closed = true;
    for (const pending of requests.values()) pending.reject(new Error('Seat disconnected.'));
    for (const update of listeners) update();
  };
  socket.addEventListener('close', stop);
  socket.addEventListener('error', stop);
  socket.addEventListener('message', ({ data }) => {
    const packet = JSON.parse(data);
    if (packet.type === 'state') {
      state = packet.state;
      for (const update of listeners) update();
    }
    const pending = requests.get(packet.id);
    if (!pending) return;
    if (packet.type === 'ack') pending.resolve();
    else if (packet.type === 'error') pending.reject(new Error(packet.message));
  });
  return {
    socket,
    state: (check = () => true, limit = 25_000) => new Promise((resolve, reject) => {
      const finish = (error) => {
        clearTimeout(timer);
        listeners.delete(update);
        if (error) reject(error);
        else resolve(state);
      };
      const update = () => {
        if (closed) finish(new Error('Seat disconnected before state was received.'));
        else if (state && check(state)) finish();
      };
      const timer = setTimeout(() => finish(new Error('Timed out waiting for room state.')), limit);
      listeners.add(update);
      update();
    }),
    act(action) {
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => finish(reject, new Error('No action response.')), 12_000);
        const finish = (next, value) => {
          requests.delete(id);
          clearTimeout(timer);
          next(value);
        };
        requests.set(id, { resolve: () => finish(resolve), reject: (e) => finish(reject, e) });
        try { socket.send(JSON.stringify({ id, action })); }
        catch (error) { finish(reject, error); }
      });
    },
  };
}

export async function smokeRoom(base) {
  const roster = [];
  try {
    const host = await inspect(base, '/api/rooms', { name: 'Smoke host', color: 0 }, 201);
    assert.match(host.code, /^[A-Z]{4}$/);
    const joinPath = '/api/rooms/' + host.code + '/join';
    roster.push(connectSeat(base, host));
    const [leader] = roster;
    await leader.state();
    await assert.rejects(leader.act({ type: 'start' }), /Two players/);
    await inspect(base, joinPath, { name: 'Occupied color', color: 0 }, 409);
    const peers = await Promise.all([1, 2, 3].map((color) =>
      inspect(base, joinPath, { name: 'Smoke ' + color, color }, 201)));
    roster.push(...peers.map((entry) => connectSeat(base, entry)));
    await Promise.all(roster.map((seat) => seat.state((s) => s.players.filter((p) => p.online).length === 4)));
    await leader.act({ type: 'settings', settings: { rounds: 1, guessSeconds: 15, betSeconds: 15 } });
    await leader.act({ type: 'start' });
    const picking = await leader.state((s) => s.phase === 'choose');
    assert.equal(picking.choices.length, 2);
    await leader.act({ type: 'choose', round: 1, index: 0 });
    const round = await leader.state((s) => s.phase === 'guess');
    assert.ok(round.question.prompt && round.question.unit);
    assert.ok(!('answer' in round.question));
    assert.equal(round.result, null);
    const high = 10 ** 15;
    await Promise.all(roster.map((seat, i) => seat.act({ type: 'guess', round: 1, value: high - i })));
    const board = await leader.state((s) => s.phase === 'bet');
    assert.equal(board.board.length, 5);
    const late = await inspect(base, joinPath, { name: 'Late arrival', color: 4 }, 201);
    const observer = connectSeat(base, late);
    roster.push(observer);
    const waiting = await observer.state();
    assert.equal(waiting.players.find((p) => p.id === waiting.me).active, false);
    const both = [{ slotId: 'all-too-high', extra: 0 }, { slotId: 'all-too-high', extra: 0 }];
    await leader.act({ type: 'wagers', round: 1, chips: both });
    await roster[1].act({ type: 'wagers', round: 1, chips: [{ slotId: 'guess-0', extra: 0 }, { slotId: 'guess-0', extra: 0 }] });
    roster[2].socket.close();
    roster[2] = connectSeat(base, peers[1]);
    await roster[2].state((s) => s.phase === 'bet' && s.myWagers.length === 2);
    const reveal = await leader.state((s) => s.phase === 'finished');
    assert.equal(reveal.result.winningSlotId, 'all-too-high');
    assert.equal(reveal.result.results.find((p) => p.id === reveal.me).bank, 1000);
    assert.ok(reveal.result.source.url);
    assert.deepEqual(reveal.winners, [reveal.me]);
    await Promise.all(roster.map((seat) => seat.act({ type: 'replay', round: 1 })));
    await leader.state((s) => s.phase === 'lobby');
    await Promise.all(roster.slice(1).map((seat) => seat.act({ type: 'leave' })));
    await leader.act({ type: 'leave' });
  } finally {
    for (const seat of roster) seat.socket.close();
  }
}

if (process.argv[1]?.endsWith('/smoke-room.mjs')) {
  const target = new URL(process.argv[2] ?? 'http://127.0.0.1:8787');
  await smokeRoom(target);
  console.log('Live room verified at ' + target.origin);
}
