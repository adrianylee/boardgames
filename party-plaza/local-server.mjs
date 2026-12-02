// The node shell: static files, the same /api routes as src/worker.js, and hand-rolled websockets.
// Each room is a RoomHost over an in-memory HostPort, so local play runs the same host code as the
// Durable Object. Rooms live in memory and close when the server stops.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, dirname, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomInt, createHash } from "node:crypto";
import { RoomHost } from "./src/host.js";

const root = dirname(fileURLToPath(import.meta.url));
const publicRoot = resolve(root, "public");
const args = process.argv.slice(2);
const portArg = args.includes("--port") ? Number(args[args.indexOf("--port") + 1]) : NaN;
const port = Number.isInteger(portArg) && portArg >= 0 ? portArg : 8971;

const MAX_BODY_BYTES = 4096;
const MAX_FRAME_BYTES = 8192;
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
};

/** @typedef {{socket: import("node:net").Socket, seat: string, buffer: Buffer, fragments: Buffer[], fragmentBytes: number}} Client */
/** @type {Map<string, {host: RoomHost, clients: Set<Client>}>} */
const rooms = new Map();
/** @type {Set<import("node:net").Socket>} */
const sockets = new Set();

/** @param {string | Buffer} payload @param {number} [opcode] */
function frame(payload, opcode = 1) {
  const data = Buffer.from(payload);
  let head;
  if (data.length < 126) head = Buffer.from([128 | opcode, data.length]);
  else if (data.length < 65536) {
    head = Buffer.alloc(4);
    head[0] = 128 | opcode;
    head[1] = 126;
    head.writeUInt16BE(data.length, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 128 | opcode;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(data.length), 2);
  }
  return Buffer.concat([head, data]);
}

/** Sends a close frame and forgets the client now, so the seat reads as offline at once.
 * @param {Set<Client>} clients @param {Client} client @param {number} code @param {string} reason */
function closeClient(clients, client, code, reason) {
  clients.delete(client);
  const body = Buffer.concat([Buffer.from([code >> 8, code & 255]), Buffer.from(reason)]);
  if (!client.socket.destroyed) client.socket.end(frame(body, 8));
}

/** @param {string} code @param {Set<Client>} clients @returns {HostPort} */
function memoryPort(code, clients) {
  /** @type {NodeJS.Timeout | undefined} */
  let wakeTimer;
  return {
    now: () => Date.now(),
    connected: () => [...new Set([...clients].filter((c) => !c.socket.destroyed).map((c) => c.seat))],
    send(seat, data) {
      for (const c of clients) if (c.seat === seat && !c.socket.destroyed) c.socket.write(frame(data));
    },
    close(seat, closeCode, reason) {
      for (const c of [...clients]) if (c.seat === seat) closeClient(clients, c, closeCode, reason);
    },
    save(record) {
      if (record) return;
      clearTimeout(wakeTimer);
      rooms.delete(code);
    },
    wakeAt(at) {
      clearTimeout(wakeTimer);
      if (at !== null) wakeTimer = setTimeout(() => rooms.get(code)?.host.wake(), Math.max(0, at - Date.now()) + 5);
    },
    every(fn, ms) {
      const id = setInterval(fn, ms);
      return () => clearInterval(id);
    },
  };
}

/** @param {http.ServerResponse} res @param {number} status @param {object} data */
function reply(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

/** @param {http.IncomingMessage} req */
async function readJson(req) {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > MAX_BODY_BYTES) throw new Error("Request too large.");
  }
  try {
    return JSON.parse(text || "{}");
  } catch {
    return {};
  }
}

/** @param {http.IncomingMessage} req @param {URL} url */
const foreignOrigin = (req, url) => !!req.headers.origin && req.headers.origin !== url.origin;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://" + req.headers.host);
    if (url.pathname.startsWith("/api/")) {
      if (foreignOrigin(req, url)) return reply(res, 403, { error: "Origin rejected." });
      if (url.pathname === "/api/health") return reply(res, 200, { ok: true, game: "party-plaza", rooms: rooms.size });
      const m = url.pathname.match(/^\/api\/(?:(create)|([A-Z]{4})\/(join|resume))$/);
      if (!m) return reply(res, 404, { error: "Not found." });
      if (req.method !== "POST") return reply(res, 405, { error: "POST required." });
      const body = await readJson(req);
      if (m[1]) {
        let code;
        do code = Array.from({ length: 4 }, () => String.fromCharCode(65 + randomInt(26))).join("");
        while (rooms.has(code));
        const clients = new Set(), room = { host: RoomHost.restore(null, memoryPort(code, clients)), clients };
        rooms.set(code, room);
        const out = await room.host.http("create", code, body);
        if (out.status !== 200) rooms.delete(code);
        return reply(res, out.status, out.body);
      }
      const room = rooms.get(m[2]);
      if (!room) return reply(res, 404, { error: "That room does not exist or has closed. Local rooms close when the server restarts." });
      const out = await room.host.http(m[3], m[2], body);
      return reply(res, out.status, out.body);
    }
    const target = resolve(publicRoot, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    if (!target.startsWith(publicRoot + sep)) return reply(res, 403, { error: "Forbidden." });
    const data = await readFile(target);
    res.writeHead(200, { "Content-Type": CONTENT_TYPES[extname(target)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(data);
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "EISDIR") reply(res, 404, { error: "File not found." });
    else reply(res, 400, { error: err.message });
  }
});

server.on("upgrade", async (req, socket, head) => {
  const refuse = () => socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
  socket.on("error", () => {});
  try {
    const url = new URL(req.url ?? "/", "http://" + req.headers.host);
    const m = url.pathname.match(/^\/api\/([A-Z]{4})\/socket$/), room = m && rooms.get(m[1]);
    const key = req.headers["sec-websocket-key"];
    if (!room || !key || req.headers.upgrade?.toLowerCase() !== "websocket" || req.headers["sec-websocket-version"] !== "13" || foreignOrigin(req, url)) return refuse();
    const seat = await room.host.authorize(url.searchParams.get("token"));
    if (!seat || socket.destroyed) return refuse();
    const accept = createHash("sha1").update(key + WS_GUID).digest("base64");
    socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
    socket.setNoDelay(true);
    for (const old of [...room.clients]) if (old.seat === seat) closeClient(room.clients, old, 4001, "Seat opened in another tab");
    /** @type {Client} */
    const client = { socket, seat, buffer: Buffer.alloc(0), fragments: [], fragmentBytes: 0 };
    room.clients.add(client);
    sockets.add(socket);

    /** Unmasks and reassembles client frames, then hands each text message to the host. @param {Buffer} data */
    const consume = (data) => {
      client.buffer = Buffer.concat([client.buffer, data]);
      while (client.buffer.length >= 2) {
        const b = client.buffer, fin = !!(b[0] & 128), opcode = b[0] & 15, masked = !!(b[1] & 128);
        let len = b[1] & 127, offset = 2;
        if (!masked || b[0] & 112) return socket.destroy();
        if (len === 126) {
          if (b.length < 4) return;
          len = b.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (b.length < 10) return;
          const big = b.readBigUInt64BE(2);
          if (big > BigInt(MAX_FRAME_BYTES)) return socket.destroy();
          len = Number(big);
          offset = 10;
        }
        if (len > MAX_FRAME_BYTES) return socket.destroy();
        if (b.length < offset + 4 + len) return;
        const mask = b.subarray(offset, offset + 4), payload = Buffer.from(b.subarray(offset + 4, offset + 4 + len));
        for (let i = 0; i < len; i++) payload[i] ^= mask[i % 4];
        client.buffer = b.subarray(offset + 4 + len);
        if (opcode === 8) return socket.end(frame(payload, 8));
        if (opcode === 9) {
          socket.write(frame(payload, 10));
          continue;
        }
        if (opcode === 10) continue;
        if (opcode !== 1 && opcode !== 0) return socket.destroy();
        client.fragments.push(payload);
        client.fragmentBytes += len;
        if (client.fragmentBytes > MAX_FRAME_BYTES) return socket.destroy();
        if (!fin) continue;
        const text = Buffer.concat(client.fragments).toString("utf8");
        client.fragments = [];
        client.fragmentBytes = 0;
        // The Worker answers this keepalive with setWebSocketAutoResponse.
        if (text === "ping") socket.write(frame("pong"));
        else if (room.clients.has(client)) room.host.message(seat, text);
      }
    };
    socket.on("data", consume);
    socket.on("close", () => {
      room.clients.delete(client);
      sockets.delete(socket);
      room.host.disconnected(seat);
    });
    room.host.connected(seat);
    if (head.length) consume(head);
  } catch {
    socket.destroy();
  }
});

server.listen(port, "0.0.0.0", () => {
  const actual = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
  console.log(`Party Plaza listening at http://localhost:${actual} (same-LAN players use this computer's IP). Rooms are held in memory.`);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    for (const socket of sockets) socket.destroy();
    server.close();
    process.exit(0);
  });
}
