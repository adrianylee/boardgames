// A local stand-in for the Cloudflare worker: serves public/ (and tools/ under /tools/) and keeps rooms in memory
// behind the same /api routes and WebSocket messages as src/worker.js. No dependencies.
//   node local-server.mjs [--port 8962] [--bot-ms 5]     --bot-ms makes bots answer after a fixed delay (tests)
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, dirname, extname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID, randomInt, createHash} from 'node:crypto';
import {createRoom, join, act, view, botToMove, waitingSeat, botMove, botDelay} from './src/engine.js';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = name => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : NaN);
const port = arg('--port') || 8962;
const botMs = arg('--bot-ms');
const rooms = new Map(), sockets = new Set();
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8'};

const digest = t => createHash('sha256').update(String(t)).digest('hex');
const clean = v => String(v ?? '').replace(/\s+/g, ' ').trim();
const reply = (res, status, data) => { res.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}); res.end(JSON.stringify(data)); };
async function body(req) {
  let text = '';
  for await (const chunk of req) { text += chunk; if (text.length > 4096) throw Error('Request too large.'); }
  return JSON.parse(text || '{}');
}

function frame(data, opcode = 1) {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(data);
  let head;
  if (payload.length < 126) head = Buffer.from([128 | opcode, payload.length]);
  else if (payload.length < 65536) { head = Buffer.alloc(4); head[0] = 128 | opcode; head[1] = 126; head.writeUInt16BE(payload.length, 2); }
  else { head = Buffer.alloc(10); head[0] = 128 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(payload.length), 2); }
  return Buffer.concat([head, payload]);
}
const closeFrame = code => { const b = Buffer.alloc(2); b.writeUInt16BE(code); return frame(b, 8); };
const online = room => [...new Set([...room.clients].filter(c => !c.socket.destroyed).map(c => c.id))];
const send = (c, data) => { if (!c.socket.destroyed) c.socket.write(frame(typeof data === 'string' ? data : JSON.stringify(data))); };
const stateFor = (room, id) => ({type: 'state', state: view(room.state, id, online(room))});
const broadcast = room => { for (const c of room.clients) send(c, stateFor(room, c.id)); };
function seat(room, id) {
  const token = randomUUID() + randomUUID();
  room.sessions.set(digest(token), id);
  return {code: room.state.code, id, token};
}

// Bots wait while nobody is watching, and for the last move to finish playing on screen.
function planBot(room, sinceSeq = room.state.seq) {
  clearTimeout(room.botTimer);
  room.botTimer = null;
  if (!botToMove(room.state) || !online(room).length) return;
  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (!botToMove(room.state)) return;
    const next = structuredClone(room.state), seq = next.seq, s = waitingSeat(next);
    try { act(next, next.players[s].id, botMove(next, s)); } catch (e) { console.error('bot move failed:', e.message); return; }
    room.state = next;
    broadcast(room);
    planBot(room, seq);
  }, Number.isFinite(botMs) ? botMs : botDelay(room.state, sinceSeq));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host);
    if (url.pathname.startsWith('/api/')) {
      if (req.headers.origin && req.headers.origin !== url.origin) return reply(res, 403, {error: 'Origin rejected.'});
      if (url.pathname === '/api/create' && req.method === 'POST') {
        const name = clean((await body(req)).name);
        if (!name || name.length > 20) throw Error('Use a name of 1 to 20 characters.');
        let code;
        do { code = Array.from({length: 4}, () => String.fromCharCode(65 + randomInt(26))).join(''); } while (rooms.has(code));
        const id = randomUUID();
        const room = {state: createRoom(code, name, id), sessions: new Map(), clients: new Set(), last: Date.now(), botTimer: null, cheer: {n: 0, at: 0, by: new Map()}};
        rooms.set(code, room);
        return reply(res, 200, seat(room, id));
      }
      const m = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume)$/);
      if (!m) return reply(res, 404, {error: 'Not found.'});
      if (req.method !== 'POST') return reply(res, 405, {error: 'POST required.'});
      const room = rooms.get(m[1]);
      if (!room) return reply(res, 404, {error: 'That table does not exist or has closed.'});
      const b = await body(req);
      if (m[2] === 'resume') {
        const id = room.sessions.get(digest(b.token));
        if (!id || !room.state.players.some(p => p.id === id)) return reply(res, 403, {error: 'This seat has expired.'});
        return reply(res, 200, {code: m[1], id, token: b.token});
      }
      const name = clean(b.name);
      if (!name || name.length > 20) throw Error('Use a name of 1 to 20 characters.');
      const id = randomUUID(), next = structuredClone(room.state);
      join(next, name, id);
      room.state = next;
      room.last = Date.now();
      const credentials = seat(room, id);
      broadcast(room);
      return reply(res, 200, credentials);
    }
    const tools = url.pathname.startsWith('/tools/');
    const base = tools ? resolve(root, 'tools') : resolve(root, 'public');
    const path = decodeURIComponent(tools ? url.pathname.slice(6) : url.pathname === '/' ? '/index.html' : url.pathname);
    const target = resolve(base, '.' + path);
    if (!target.startsWith(base + sep)) return reply(res, 403, {error: 'Forbidden.'});
    const data = await readFile(target);
    res.writeHead(200, {'Content-Type': TYPES[extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(data);
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'EISDIR') reply(res, 404, {error: 'File not found.'});
    else reply(res, 400, {error: e.message});
  }
});

server.on('upgrade', (req, socket, head) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host);
    const m = url.pathname.match(/^\/api\/([A-Z]{4})\/socket$/), room = m && rooms.get(m[1]);
    const id = room?.sessions.get(digest(url.searchParams.get('token')));
    const ok = room && id && room.state.players.some(p => p.id === id) && req.headers.upgrade?.toLowerCase() === 'websocket'
      && req.headers['sec-websocket-key'] && (!req.headers.origin || req.headers.origin === url.origin);
    if (!ok) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    for (const old of room.clients) if (old.id === id) old.socket.end(closeFrame(4001));
    const c = {socket, id, buffer: Buffer.alloc(0), fragments: [], rate: 0, rateAt: Date.now()};
    room.clients.add(c);
    sockets.add(socket);
    room.last = Date.now();
    const me = room.state.players.find(p => p.id === id);
    if (me) me.away = false;
    if (!room.botTimer) planBot(room);
    broadcast(room);

    function message(text) {
      try {
        if (text === 'ping') return send(c, 'pong');
        const now = Date.now();
        if (now - c.rateAt > 10000) { c.rate = 0; c.rateAt = now; }
        if (++c.rate > 80) throw Error('Please slow down.');
        const a = JSON.parse(text);
        room.last = now;
        if (a?.type === 'sync') return send(c, stateFor(room, id));
        if (a?.type === 'congrats') {
          const cheer = room.cheer;
          if (room.state.phase !== 'over' || now - (cheer.by.get(id) ?? 0) < 150) return;
          cheer.by.set(id, now);
          cheer.n = now - cheer.at < 2000 ? cheer.n + 1 : 1;
          cheer.at = now;
          const out = {type: 'congrats', n: cheer.n, from: room.state.players.findIndex(p => p.id === id)};
          for (const other of room.clients) send(other, out);
          return;
        }
        if (a?.type === 'away' && a.on && online(room).includes(room.state.players[a.seat]?.id)) throw Error('That player is here.');
        const next = structuredClone(room.state), seq = next.seq;
        act(next, id, a);
        room.state = next;
        for (const other of room.clients) if (!next.players.some(p => p.id === other.id)) other.socket.end(closeFrame(4002));
        broadcast(room);
        planBot(room, seq);
      } catch (e) {
        send(c, {type: 'error', message: e.message});
      }
    }
    function consume(data) {
      c.buffer = Buffer.concat([c.buffer, data]);
      while (c.buffer.length >= 2) {
        const b = c.buffer, fin = !!(b[0] & 128), opcode = b[0] & 15, masked = !!(b[1] & 128);
        let len = b[1] & 127, offset = 2;
        if (!masked) { socket.destroy(); return; }
        if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); offset = 4; }
        else if (len === 127) { socket.destroy(); return; }
        if (len > 8192) { socket.destroy(); return; }
        if (b.length < offset + 4 + len) return;
        const mask = b.subarray(offset, offset + 4), payload = Buffer.from(b.subarray(offset + 4, offset + 4 + len));
        for (let i = 0; i < len; i++) payload[i] ^= mask[i % 4];
        c.buffer = b.subarray(offset + 4 + len);
        if (opcode === 8) { socket.end(frame(payload, 8)); return; }
        if (opcode === 9) { socket.write(frame(payload, 10)); continue; }
        if (opcode === 10) continue;
        c.fragments.push(payload);
        if (fin) { message(Buffer.concat(c.fragments).toString('utf8')); c.fragments = []; }
      }
    }
    socket.on('data', consume);
    socket.on('error', () => {});
    socket.on('close', () => {
      room.clients.delete(c);
      sockets.delete(socket);
      const active = online(room);
      if (!active.length) { clearTimeout(room.botTimer); room.botTimer = null; }
      else if (!active.includes(room.state.host)) room.state.host = active.find(pid => room.state.players.some(p => p.id === pid && !p.bot)) ?? room.state.host;
      broadcast(room);
    });
    if (head.length) consume(head);
  } catch {
    socket.destroy();
  }
});

setInterval(() => { for (const [code, room] of rooms) if (!room.clients.size && Date.now() - room.last > 30 * 60 * 1000) rooms.delete(code); }, 60000).unref();
server.listen(port, '0.0.0.0', () => console.log(`Heat listening at http://localhost:${port} (rooms are held in memory)`));
process.on('SIGTERM', () => { for (const socket of sockets) socket.destroy(); server.close(); });
