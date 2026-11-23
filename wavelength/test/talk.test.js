import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRoom, join, act } from '../src/engine.js';
import { newTalk, postChat, chatFor, nudge, cheer, PRESS_GAP, NUDGE_WINDOW } from '../src/talk.js';

function versus() {
  const s = createRoom('ABCD', 'L1', 'l1');
  join(s, 'R1', 'r1'); join(s, 'L2', 'l2'); join(s, 'R2', 'r2');
  act(s, 'l1', { type: 'start' });
  return s;
}

test('team chat reaches only the sender team; table chat reaches everyone', () => {
  const s = versus(), record = {};
  postChat(record, s, 'l1', { text: 'aim left of center', channel: 'team' });
  postChat(record, s, 'r1', { text: 'good luck all' });
  postChat(record, s, 'r2', { text: 'they always go left', channel: 'team' });
  const texts = (id) => chatFor(record, s, id).map((m) => m.channel + ':' + m.text);
  assert.deepEqual(texts('l2'), ['team:aim left of center', 'table:good luck all']);
  assert.deepEqual(texts('r1'), ['table:good luck all', 'team:they always go left']);
  assert.equal(chatFor(record, s, 'l1')[0].p, 0, 'messages name the sender by seat index');
});

test('cooperative mode refuses team chat and hides old team messages', () => {
  const s = createRoom('ABCD', 'A', 'a'), record = {};
  join(s, 'B', 'b');
  postChat(record, s, 'a', { text: 'lobby plan', channel: 'team' });
  act(s, 'a', { type: 'configure', mode: 'coop' });
  assert.throws(() => postChat(record, s, 'a', { text: 'x', channel: 'team' }), /cooperative/);
  assert.deepEqual(chatFor(record, s, 'a'), []);
  assert.deepEqual(chatFor(record, s, 'b'), []);
});

test('blank chat is ignored and history is capped', () => {
  const s = versus(), record = {};
  assert.equal(postChat(record, s, 'l1', { text: '   ' }), false);
  for (let i = 0; i < 130; i++) postChat(record, s, 'l1', { text: 'm' + i });
  const seen = chatFor(record, s, 'r1');
  assert.equal(seen.length, 120);
  assert.equal(seen.at(-1).text, 'm129');
});

test('a bare nudge targets whoever the game waits on, per phase', () => {
  const s = versus(), talk = newTalk();
  assert.equal(s.psychic, 'l1');
  assert.deepEqual(nudge(talk, s, 'r1', null, 0).to, [0], 'the Psychic for the spectrum and clue');
  act(s, 'l1', { type: 'spectrum', index: 0 });
  act(s, 'l1', { type: 'clue', text: 'toast' });
  assert.deepEqual(nudge(talk, s, 'r1', null, 1000).to, [2], 'the guessing teammates for the lock');
  act(s, 'l2', { type: 'lock' });
  assert.deepEqual(nudge(talk, s, 'l1', null, 2000).to, [1, 3], 'the other team for left or right');
  assert.throws(() => nudge(talk, s, 'r1', null, 3000), /your move/);
});

test('a chosen player can be nudged, but not yourself or a stranger', () => {
  const s = versus(), talk = newTalk();
  assert.deepEqual(nudge(talk, s, 'l1', 'r2', 0).to, [3]);
  assert.throws(() => nudge(talk, s, 'l1', 'l1', 1000), /another player/);
  assert.throws(() => nudge(talk, s, 'l1', 'ghost', 2000), /another player/);
});

test('nudge counts repeat presses within the window and rate-limits bursts', () => {
  const s = versus(), talk = newTalk();
  assert.equal(nudge(talk, s, 'r1', null, 0).count, 1);
  assert.equal(nudge(talk, s, 'r1', null, PRESS_GAP - 1), null, 'too fast');
  assert.equal(nudge(talk, s, 'r1', null, PRESS_GAP).count, 2);
  assert.equal(nudge(talk, s, 'r1', null, PRESS_GAP * 2 + NUDGE_WINDOW).count, 1, 'resets after a pause');
  assert.equal(nudge(talk, s, 'r1', 'r2', PRESS_GAP * 3 + NUDGE_WINDOW).count, 1, 'a new target starts over');
});

test('celebrate needs a revealed signal and shares one counter across players', () => {
  const s = versus(), talk = newTalk();
  assert.throws(() => cheer(talk, s, 'l1', 0), /after the reveal/);
  act(s, 'l1', { type: 'spectrum', index: 0 });
  act(s, 'l1', { type: 'clue', text: 'toast' });
  act(s, 'l2', { type: 'lock' });
  act(s, 'r1', { type: 'side', side: 'left' });
  act(s, 'l1', { type: 'reveal' });
  assert.deepEqual(cheer(talk, s, 'l1', 1000), { type: 'celebrate', from: 0, n: 1 });
  assert.equal(cheer(talk, s, 'r1', 1050).n, 2, 'another player adds to the same streak');
  assert.equal(cheer(talk, s, 'r1', 1100), null, 'one press per 150 ms per player');
  assert.equal(cheer(talk, s, 'l2', 5000).n, 1, 'the streak resets after two quiet seconds');
});

test('the local server filters team chat per socket and relays nudge and celebrate events', async () => {
  const port = 9600 + Math.floor(Math.random() * 300), base = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, [fileURLToPath(new URL('../local-server.mjs', import.meta.url)), '--port', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve) => server.stdout.once('data', resolve));
  const sockets = [];
  try {
    const post = async (route, b) => (await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
    const host = await post('/api/create', { name: 'L1' });
    const seats = [host, ...await Promise.all(['R1', 'L2', 'R2'].map((name) => post('/api/' + host.code + '/join', { name })))];
    const clients = await Promise.all(seats.map((seat) => new Promise((resolve) => {
      const c = { frames: [], events: [], ws: new WebSocket(base.replace('http', 'ws') + '/api/' + seat.code + '/socket?token=' + seat.token) };
      c.ws.onmessage = (e) => { const m = JSON.parse(e.data); (m.type === 'state' ? c.frames : c.events).push(m); };
      c.ws.onopen = () => resolve(c);
      sockets.push(c.ws);
    })));
    const settle = () => new Promise((r) => setTimeout(r, 150));
    const [l1, r1, l2, r2] = clients;
    l1.ws.send(JSON.stringify({ type: 'chat', channel: 'team', text: 'left team secret' }));
    r1.ws.send(JSON.stringify({ type: 'chat', text: 'hello table' }));
    await settle();
    const chat = (c) => c.frames.at(-1).state.chat.map((m) => m.text);
    assert.deepEqual(chat(l2), ['left team secret', 'hello table']);
    assert.deepEqual(chat(r2), ['hello table']);
    assert.ok(!r1.frames.some((f) => JSON.stringify(f).includes('left team secret')), 'no frame to the other team carries the secret');
    r1.ws.send(JSON.stringify({ type: 'nudge' }));
    await settle();
    for (const c of clients) assert.deepEqual(c.events.at(-1), { type: 'nudge', from: 1, to: [0], count: 1 });
    l1.ws.send(JSON.stringify({ type: 'celebrate' }));
    await settle();
    assert.match(l1.events.at(-1).message, /after the reveal/, 'celebrate is refused before a reveal');
    assert.ok(!r1.events.some((e) => e.type === 'celebrate'));
  } finally {
    sockets.forEach((ws) => ws.close());
    server.kill();
  }
});
