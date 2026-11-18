import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";

const origin = "http://127.0.0.1:8787";
const password = "local-smoke";

async function request(path, body) {
  const response = await fetch(new URL(path, origin), {
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    signal: AbortSignal.timeout(5000),
  }).catch((error) => {
    throw new Error(`Could not reach ${path}. Start npm run dev -- --ip 127.0.0.1 --port 8787.`, {
      cause: error,
    });
  });
  return response;
}

async function seat(path, body) {
  const response = await request(path, body);
  assert.equal(response.status, 200, `${path} should return a seat`);
  const cookie = response.headers.get("Set-Cookie")?.split(";")[0];
  assert.ok(cookie, `${path} should set a seat cookie`);
  return { ...(await response.json()), cookie };
}

function connect(t, player) {
  const url = new URL(`/api/${player.code}/socket`, origin);
  url.protocol = "ws:";
  const socket = new WebSocket(url, {
    headers: { Cookie: player.cookie, Origin: origin },
    handshakeTimeout: 5000,
  });
  const client = { ...player, socket, state: null, error: null, strokes: [] };
  t.after(() => socket.terminate());
  socket.on("error", (error) => { client.error = error; });
  socket.on("message", (data) => {
    try {
      const message = JSON.parse(data);
      if (message.type === "state") client.state = message.state;
      if (message.type === "laser") client.strokes.push(message.strokeId);
      if (message.type === "error") client.error = new Error(message.message);
    } catch (error) {
      client.error = error;
    }
  });
  return client;
}

async function waitForState(client, matches, description) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (client.error) throw client.error;
    if (client.state && matches(client.state)) return client.state;
    assert.notEqual(client.socket.readyState, WebSocket.CLOSED, description);
    await delay(25);
  }
  assert.fail(`Timed out waiting for ${description}`);
}

test("four local seats can start, resume, draw, time clues, and submit guesses", async (t) => {
  const home = await request("/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /<title>[^<]*Cryptobreak/i);
  const app = await request("/app.js");
  assert.equal(app.status, 200);
  await app.text();

  const owner = await seat("/api/create", { name: "Smoke Host", password });
  const room = `/api/${owner.code}`;
  const denied = await request(`${room}/join`, { name: "Smoke Guest", password: "wrong" });
  assert.equal(denied.status, 403);
  await denied.json();

  const players = [owner];
  for (const name of ["Smoke Guest 1", "Smoke Guest 2", "Smoke Guest 3"]) {
    players.push(await seat(`${room}/join`, { name, password }));
  }
  const clients = players.map((player) => connect(t, player));
  for (const client of clients) {
    const lobby = await waitForState(client, (state) => state.phase === "lobby", "lobby state");
    assert.equal(lobby.me, client.id);
    assert.equal(lobby.players.length, 4);
    client.socket.send(JSON.stringify({ type: "ready" }));
  }

  const host = clients[0];
  await waitForState(host, (state) => state.players.every((player) => player.ready), "all seats ready");
  host.socket.send(JSON.stringify({ type: "start" }));
  for (const client of clients) {
    const game = await waitForState(client, (state) => state.phase === "words", "word replacement phase");
    const team = game.players.find((player) => player.id === client.id).team;
    assert.equal(game.teams[team].words.length, 4);
    assert.equal(game.teams[1 - team].words, undefined);
  }

  const guest = clients[1];
  guest.socket.terminate();
  const resumed = await seat(`${room}/resume`, { token: guest.token });
  assert.equal(resumed.id, guest.id);
  const reconnect = connect(t, resumed);
  const restored = await waitForState(reconnect, (state) => state.phase === "words", "resumed game");
  assert.equal(restored.me, guest.id);
  clients[1] = reconnect;
  const send = (client, action) => client.socket.send(JSON.stringify(action));
  for (const client of clients) send(client, { type: "wordVote", word: -1 });
  const clues = await waitForState(host, (state) => state.phase === "clues", "clue writing phase");
  const team = (client) => clues.players.find((p) => p.id === client.id).team;

  const strokes = Array.from({ length: 8 }, (_, i) => `smoke-${i}`);
  for (const strokeId of strokes)
    send(host, { type: "laser", surface: "sheet-0", strokeId, points: [[0.1, 0.2], [0.3, 0.4]] });
  send(host, { type: "chat", text: "Pen packet check" });
  for (const client of clients) {
    await waitForState(client, (state) => state.chat.at(-1)?.text === "Pen packet check", "pen packet check");
    assert.deepEqual(client.strokes, team(client) === team(host) ? strokes : []);
  }

  const encryptors = clues.current.map((r) => clients.find((client) => client.id === r.giver));
  const finish = (client) => send(client, { type: "clues", clues: ["Signal", "Quiet", "Clock"] });
  finish(encryptors[0]);
  await waitForState(encryptors[0], (state) => state.firstDone === encryptors[0].id, "first encryptor finished");
  send(encryptors[0], { type: "timer" });
  const running = await waitForState(host, (state) => state.deadline, "running hourglass");
  assert.ok(running.deadline - running.serverNow > 34000);
  for (const client of clients)
    await waitForState(client, (state) => state.deadline === running.deadline, "shared deadline");
  finish(encryptors[1]);
  for (const client of clients)
    await waitForState(client, (state) => state.phase === "own" && !state.deadline, "early timer stop");
  const guessers = clients.filter((client) => !encryptors.includes(client));
  for (const client of guessers) send(client, { type: "lock", kind: "own", code: [1, 2, 3] });
  await waitForState(host, (state) => state.phase === "review", "both solo guesses submitted");
});
