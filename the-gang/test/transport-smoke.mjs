import assert from 'node:assert/strict';

// Exercise the actual served room boundary with independent seat credentials.
const origin = process.argv[2];
const count = Number(process.argv[3]);
assert(origin && Number.isInteger(count) && count >= 2, 'Usage: node transport-smoke.mjs http://localhost:PORT PLAYER_COUNT');
async function post(path, body) {
  const response = await fetch(origin + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  return {status: response.status, data: await response.json()};
}
const health = await fetch(origin + '/api/health');
assert.equal(health.status, 200);
assert.equal((await health.json()).ok, true);
const html = await fetch(origin + '/');
assert.equal(html.status, 200);
assert.match(await html.text(), /<html/i);
const created = await post('/api/create', {name: 'Host <script>'});
assert.equal(created.status, 200);
const credentials = [created.data];
assert.match(created.data.code, /^[A-Z]{4}$/);
for (let i = 1; i < count; i++) {
  const joined = await post(`/api/${created.data.code}/join`, {name: `Player ${i + 1}`});
  assert.equal(joined.status, 200);
  credentials.push(joined.data);
}
assert.equal(new Set(credentials.map(c => c.token)).size, count);
const badResume = await post(`/api/${created.data.code}/resume`, {token: 'invalid-token'});
assert.equal(badResume.status, 403);
const resumed = await post(`/api/${created.data.code}/resume`, {token: credentials[0].token});
assert.equal(resumed.status, 200);
assert.equal(resumed.data.id, credentials[0].id);
const sockets = [];
async function connect(c) {
  const socket = new WebSocket(origin.replace(/^http/, 'ws') + `/api/${c.code}/socket?token=${encodeURIComponent(c.token)}`);
  const messages = [];
  socket.addEventListener('message', event => messages.push(JSON.parse(event.data)));
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, {once: true});
    socket.addEventListener('error', reject, {once: true});
    setTimeout(() => reject(Error('Socket open timeout')), 5000).unref();
  });
  const client = {socket, messages};
  sockets.push(client);
  return client;
}
async function until(client, predicate) {
  const end = Date.now() + 5000;
  while (Date.now() < end) {
    const found = client.messages.find(predicate);
    if (found) return found;
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  throw Error('Expected socket message not received: ' + JSON.stringify(client.messages));
}
try {
  const clients = [];
  for (const c of credentials) clients.push(await connect(c));
  for (const client of clients) {
    const message = await until(client, m => m.type === 'state' && m.state.players.length === count);
    assert.equal(message.state.phase, 'lobby');
    client.messages.length = 0;
  }
  clients[1].socket.send(JSON.stringify({type: 'start'}));
  await until(clients[1], m => m.type === 'error');
  clients[1].messages.length = 0;
  clients[0].socket.send(JSON.stringify({type: 'start'}));
  const started = [];
  for (const client of clients) started.push((await until(client, m => m.type === 'state' && m.state.phase !== 'lobby')).state);
  for (const state of started) {
    assert.equal(state.players.length, count);
    assert.equal(state.deck, undefined, 'The shuffled deck must remain server-only');
    assert.equal(state.sessions, undefined, 'Session credentials must remain server-only');
    assert.equal(state.tokens, undefined, 'Authentication token map must remain server-only');
  }
  clients[0].messages.length = 0;
  clients[0].socket.send(JSON.stringify({type: 'unknown-command'}));
  await until(clients[0], m => m.type === 'error');
  console.log(JSON.stringify({origin, players: count, passed: ['served table', 'health', 'distinct authenticated seats', 'invalid resume rejected', 'valid resume preserved', 'non-host start rejected', 'host start broadcast', 'server-only deck excluded', 'unknown action rejected']}, null, 2));
} finally {
  for (const {socket} of sockets) socket.close();
}
