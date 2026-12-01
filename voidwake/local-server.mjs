// Local stand-in for src/worker.js: serves public/ and runs the rooms in memory with the same /api routes,
// so the table can be played without wrangler. Usage: node local-server.mjs --port 8951
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, randomInt, createHash } from 'node:crypto';
import { createRoom, join, leave, act, view, waitingOn, autoMove } from './src/engine.js';

const root = dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1]) || 8951;
const BOT_WAIT = 650, AWAY_WAIT = 2600;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const rooms = new Map();
const digest = (t) => createHash('sha256').update(String(t)).digest('hex');
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const reply = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
async function body(req) { let b = ''; for await (const chunk of req) { b += chunk; if (b.length > 4096) throw Error('Request too large.'); } return JSON.parse(b || '{}'); }
const named = (v) => { const name = clean(v); if (!name || name.length > 20) throw Error('Use a name of 1–20 characters.'); return name; };

function wsFrame(data, opcode = 1) {
  const buf = Buffer.from(data);
  let h;
  if (buf.length < 126) h = Buffer.from([128 | opcode, buf.length]);
  else if (buf.length < 65536) { h = Buffer.alloc(4); h[0] = 128 | opcode; h[1] = 126; h.writeUInt16BE(buf.length, 2); }
  else { h = Buffer.alloc(10); h[0] = 128 | opcode; h[1] = 127; h.writeBigUInt64BE(BigInt(buf.length), 2); }
  return Buffer.concat([h, buf]);
}
const closeFrame = (code) => { const b = Buffer.alloc(2); b.writeUInt16BE(code); return wsFrame(b, 8); };
const online = (room) => [...new Set([...room.clients].filter((c) => !c.socket.destroyed).map((c) => c.id))];
const seatIndex = (room, id) => room.state.players.findIndex((p) => p.id === id);
function send(c, data) { if (!c.socket.destroyed) c.socket.write(wsFrame(typeof data === 'string' ? data : JSON.stringify(data))); }
function stateFor(room, id) {
  const n = room.nudge;
  return { type: 'state', state: { ...view(room.state, id, online(room)), nudge: n ? { id: n.id, from: seatIndex(room, n.from), to: n.to.map((x) => seatIndex(room, x)), count: n.count } : null } };
}
function broadcast(room) { for (const c of room.clients) send(c, stateFor(room, c.id)); planAuto(room); }
function apply(room, id, a) { const next = structuredClone(room.state); act(next, id, a); room.state = next; }

// Bots move a beat after the last change; players who are away get the quietest legal move after a longer pause.
function planAuto(room) {
  clearTimeout(room.timer);
  const here = online(room), s = room.state;
  if (!here.length || s.phase !== 'play') return;
  const isBot = (id) => !!s.players.find((p) => p.id === id)?.bot;
  const away = waitingOn(s).filter((id) => !here.includes(id) || isBot(id));
  if (!away.length) return;
  room.timer = setTimeout(() => {
    try { apply(room, away[0], autoMove(room.state, away[0])); } catch { /* the next change replans */ }
    broadcast(room);
  }, away.every(isBot) ? BOT_WAIT : AWAY_WAIT);
}
function seat(room, id) { const token = randomUUID() + randomUUID(); room.sessions.set(digest(token), id); return { code: room.state.code, id, token }; }

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host);
    if (url.pathname.startsWith('/api/')) {
      if (req.headers.origin && req.headers.origin !== url.origin) return reply(res, 403, { error: 'Origin rejected' });
      if (url.pathname === '/api/create' && req.method === 'POST') {
        const name = named((await body(req)).name);
        let code; do { code = Array.from({ length: 4 }, () => String.fromCharCode(65 + randomInt(26))).join(''); } while (rooms.has(code));
        const id = randomUUID(), room = { state: createRoom(code, name, id), sessions: new Map(), clients: new Set(), nudge: null, timer: 0 };
        rooms.set(code, room);
        return reply(res, 200, seat(room, id));
      }
      const m = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume)$/);
      if (!m) return reply(res, 404, { error: 'Not found' });
      if (req.method !== 'POST') return reply(res, 405, { error: 'POST required' });
      const room = rooms.get(m[1]);
      if (!room) return reply(res, 404, { error: 'That table does not exist or has closed.' });
      const b = await body(req);
      if (m[2] === 'resume') {
        const id = room.sessions.get(digest(b.token));
        if (!id || seatIndex(room, id) < 0) return reply(res, 403, { error: 'This seat has expired.' });
        return reply(res, 200, { code: m[1], id, token: b.token });
      }
      const id = randomUUID(), next = structuredClone(room.state);
      join(next, named(b.name), id);
      room.state = next;
      const credentials = seat(room, id);
      broadcast(room);
      return reply(res, 200, credentials);
    }
    const publicRoot = resolve(root, 'public'), target = resolve(publicRoot, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!target.startsWith(publicRoot + sep)) return reply(res, 403, { error: 'Forbidden' });
    const data = await readFile(target);
    res.writeHead(200, { 'Content-Type': TYPES[extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'EISDIR') reply(res, 404, { error: 'Not found' }); else reply(res, 400, { error: e.message });
  }
});

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://' + req.headers.host), m = url.pathname.match(/^\/api\/([A-Z]{4})\/socket$/), room = m && rooms.get(m[1]);
  const id = room?.sessions.get(digest(url.searchParams.get('token')));
  if (!room || !id || seatIndex(room, id) < 0 || req.headers.upgrade?.toLowerCase() !== 'websocket' || !req.headers['sec-websocket-key']) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  for (const old of room.clients) if (old.id === id) old.socket.end(closeFrame(4001));
  const c = { socket, id, buffer: Buffer.alloc(0), parts: [] };
  room.clients.add(c);
  broadcast(room);

  function message(text) {
    try {
      if (text === 'ping') return send(c, 'pong');
      const a = JSON.parse(text);
      if (a?.type === 'sync') return send(c, stateFor(room, id));
      if (a?.type === 'congrats') { if (room.state.phase === 'over') for (const o of room.clients) send(o, { type: 'congrats', n: 1, from: seatIndex(room, id) }); return; }
      if (a?.type === 'nudge') {
        const here = online(room), waiting = waitingOn(room.state), to = waiting.filter((x) => x !== id && here.includes(x));
        if (!to.length) throw Error(waiting.includes(id) ? 'It is your move.' : 'Nobody to nudge right now.');
        const prev = room.nudge, now = Date.now();
        room.nudge = { id: (prev?.id ?? 0) + 1, from: id, to, at: now, count: prev && prev.from === id && prev.to.join() === to.join() && now - prev.at < 2000 ? prev.count + 1 : 1 };
        return broadcast(room);
      }
      if (a?.type === 'leave') {
        const next = structuredClone(room.state);
        if (!leave(next, id)) throw Error('You can only leave from the lobby.');
        room.state = next;
        socket.end(closeFrame(4002));
        return broadcast(room);
      }
      apply(room, id, a);
      for (const o of room.clients) if (seatIndex(room, o.id) < 0) o.socket.end(closeFrame(4002));
      broadcast(room);
    } catch (e) { send(c, { type: 'error', message: e.message }); }
  }
  function consume(data) {
    c.buffer = Buffer.concat([c.buffer, data]);
    while (c.buffer.length >= 2) {
      const b = c.buffer, fin = !!(b[0] & 128), opcode = b[0] & 15;
      let len = b[1] & 127, offset = 2;
      if (!(b[1] & 128)) return socket.destroy();
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); offset = 4; } else if (len === 127) return socket.destroy();
      if (len > 8192) return socket.destroy();
      if (b.length < offset + 4 + len) return;
      const mask = b.subarray(offset, offset + 4), payload = Buffer.from(b.subarray(offset + 4, offset + 4 + len));
      for (let i = 0; i < len; i++) payload[i] ^= mask[i % 4];
      c.buffer = b.subarray(offset + 4 + len);
      if (opcode === 8) return socket.end(wsFrame(payload, 8));
      if (opcode === 9) { socket.write(wsFrame(payload, 10)); continue; }
      if (opcode !== 0 && opcode !== 1) continue;
      c.parts.push(payload);
      if (fin) { message(Buffer.concat(c.parts).toString('utf8')); c.parts = []; }
    }
  }
  socket.on('data', consume);
  socket.on('error', () => {});
  socket.on('close', () => {
    room.clients.delete(c);
    const here = online(room);
    if (here.length && !here.includes(room.state.host)) room.state.host = here.find((x) => room.state.players.some((p) => p.id === x && !p.bot)) ?? room.state.host;
    broadcast(room);
  });
  if (head.length) consume(head);
});

server.listen(port, '0.0.0.0', () => console.log(`Voidwake local table at http://localhost:${port} (rooms live in memory).`));
