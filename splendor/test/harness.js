// Runs the real Room Durable Object from src/worker.js in Node: a fake ctx with storage and sockets,
// plus the three Workers globals it needs. Shared by room.test.js.
const NodeResponse = globalThis.Response;
globalThis.WebSocketRequestResponsePair ??= class {};
globalThis.Response = class extends NodeResponse {
  constructor(body, init) {
    if (init?.status === 101) return { status: 101, webSocket: init.webSocket };
    super(body, init);
  }
};
class FakeSocket {
  constructor() { this.readyState = 1; this.inbox = []; this.closed = null; this.attachment = null; }
  serializeAttachment(v) { this.attachment = JSON.stringify(v); }
  deserializeAttachment() { return this.attachment && JSON.parse(this.attachment); }
  send(m) { if (this.readyState !== 1) throw Error('socket closed'); this.peer.inbox.push(m); }
  close(code) { if (this.readyState === 3) return; this.readyState = 3; this.closed = code ?? 1000; this.peer.readyState = 3; this.peer.closed = this.closed; }
}
globalThis.WebSocketPair = class {
  constructor() { const a = new FakeSocket(), b = new FakeSocket(); a.peer = b; b.peer = a; return { 0: a, 1: b }; }
};

const { Room } = await import('../src/worker.js');

export async function openRoom(env = {}) {
  const store = new Map(), sockets = [];
  const ctx = {
    storage: {
      get: async (k) => structuredClone(store.get(k)),
      put: async (k, v) => { store.set(k, structuredClone(v)); },
      setAlarm: async () => {}, getAlarm: async () => null, deleteAlarm: async () => {},
      deleteAll: async () => store.clear(),
    },
    blockConcurrencyWhile: (fn) => fn(),
    setWebSocketAutoResponse() {},
    getWebSockets: () => sockets.filter((s) => s.readyState !== 3),
    acceptWebSocket: (ws) => sockets.push(ws),
  };
  const room = new Room(ctx, env);
  await new Promise((r) => setTimeout(r, 0));
  return room;
}

export async function post(room, path, body) {
  const res = await room.fetch(new Request('http://bar.test' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: res.status, ...(await res.json()) };
}

// One seat at the table, reading frames the way the browser does.
export class Seat {
  constructor(room, code, token, name) { Object.assign(this, { room, code, token, name }); }
  static async create(room, name, code = 'BARS') {
    const j = await post(room, `/api/${code}/create`, { name });
    if (j.status !== 200) throw Error(j.error);
    return new Seat(room, j.code, j.token, name).connect();
  }
  static async join(room, code, name) {
    const j = await post(room, `/api/${code}/join`, { name });
    if (j.status !== 200) throw Error(j.error);
    return new Seat(room, j.code, j.token, name).connect();
  }
  async connect() {
    const res = await this.room.fetch(new Request(`http://bar.test/api/${this.code}/socket?token=${encodeURIComponent(this.token)}`, { headers: { Upgrade: 'websocket' } }));
    if (res.status !== 101) throw Error('socket refused: ' + res.status);
    this.client = res.webSocket;
    this.server = this.client.peer;
    return this;
  }
  get raw() { return this.client.inbox; }
  get frames() { return this.raw.map((m) => JSON.parse(m)); }
  get S() {
    for (let i = this.raw.length - 1; i >= 0; i--) if (this.raw[i].startsWith('{"type":"state"')) return JSON.parse(this.raw[i]).state;
  }
  get errors() { return this.frames.filter((m) => m.type === 'error').map((m) => m.message); }
  send(a) { return this.room.webSocketMessage(this.server, JSON.stringify(a)); }
  move(action) { return this.send({ type: 'move', action }); }
}
