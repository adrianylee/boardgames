// One SQLite Durable Object per room. Table rules live in ./room.js, game rules in ./engine.js.
import { createRoom, joinRoom, partyRoom, partyJoin, handle, frame, botToMove, botMove } from './room.js';
import { result } from './engine.js';
import { verify, seatLate, trackResult, flushResults, localRequest } from '../../shared/party/server.js';

const json = (v, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, '0')).join('');
const newToken = () => crypto.randomUUID() + crypto.randomUUID();
const EMPTY_TTL = 30 * 60 * 1000;

// How long the table needs to show what just happened before a bot moves again.
const PACE = { score: 900, reveal: 1600, round: 1400, general: 1200, king: 700, place: 700, special: 600, castillo: 500, end: 0 };
const paceMs = (events) => Math.min(7000, 700 + events.reduce((t, e) => t + (PACE[e.t] ?? 150), 0));

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (req.headers.get('Origin') && req.headers.get('Origin') !== url.origin) return json({ error: 'Origin rejected' }, 403);
    try {
      if (url.pathname === '/api/party/seat' && req.method === 'POST') {
        const ticket = await verify(env.PARTY_SECRET, (await req.json()).token);
        return env.ROOMS.get(env.ROOMS.idFromName(ticket.c)).fetch(new Request(`${url.origin}/api/${ticket.c}/party`, { method: 'POST', body: JSON.stringify(ticket) }));
      }
      if (/^\/api\/(create|[A-Z]{4}\/join)$/.test(url.pathname) && !localRequest(req)) return json({ error: 'Play this game from the hub lobby.' }, 403);
      if (url.pathname === '/api/create' && req.method === 'POST') {
        for (let attempt = 0; attempt < 8; attempt++) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => String.fromCharCode(65 + (v % 26))).join('');
          const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`${url.origin}/api/${code}/create`, req.clone()));
          if (res.status !== 409) return res;
        }
        return json({ error: 'Please try again.' }, 503);
      }
      const m = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume|socket)$/);
      if (!m) return json({ error: 'Not found' }, 404);
      return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
    } catch {
      return json({ error: 'Unable to open the table. Please retry.' }, 500);
    }
  },
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rate = new Map();
    this.cheer = { n: 0, at: 0, by: new Map() };
    ctx.blockConcurrencyWhile(async () => { this.record = (await ctx.storage.get('room')) ?? null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  get room() { return this.record?.room; }
  // The shared party helpers read `.state`; this table keeps its state in `room`.
  setup() { return { party: this.record.party, state: this.room }; }
  online() {
    return new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id).filter(Boolean));
  }
  async persist(arriving = null) {
    if (!this.record) return;
    this.autoStart(arriving);
    trackResult(this.setup(), () => result(this.room.game), { join: partyJoin });
    await this.ctx.storage.put('room', this.record);
    await flushResults(this.record, this.env);
    await this.ctx.storage.put('room', this.record);
    await this.ctx.storage.setAlarm(Math.min(this.record.botAt ?? Infinity, Date.now() + 60000));
  }
  // The lobby's Start is the only Start: once every person on the roster has the table open, the host starts the game (a pair first gets a bot to fill the third seat).
  // `arriving` is a seat whose socket is being accepted right now and may not read as open yet.
  autoStart(arriving = null) {
    const room = this.room, party = this.record.party, online = this.online();
    if (arriving) online.add(arriving);
    if (!party?.auto || room.phase !== 'lobby' || !room.seats.every((s) => s.bot || online.has(s.id))) return;
    const next = structuredClone(room);
    try { handle(next, next.host, { type: 'fill-bots' }); handle(next, next.host, { type: 'start' }); } catch { return; }
    this.record.room = next;
    this.planBot(next.events);
  }
  // Bots wait while nobody watches, and for the last events to play out on screen.
  planBot(fresh = []) {
    if (!botToMove(this.room) || !this.online().size) { this.record.botAt = null; return; }
    this.record.botAt = Date.now() + (this.record.quick ? 30 : paceMs(fresh));
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      try { w.send(JSON.stringify(frame(this.room, w.deserializeAttachment().id, online))); } catch {}
    }
  }
  closeRemoved(ids = []) {
    for (const w of this.ctx.getWebSockets()) if (ids.includes(w.deserializeAttachment()?.id)) w.close(4002, 'Removed from the table');
  }
  async seat(id) {
    const token = newToken();
    this.record.sessions[await hash(token)] = id;
    return json({ code: this.room.code, id, token });
  }
  async fetch(req) {
    try {
      const url = new URL(req.url), [, , code, action] = url.pathname.split('/');
      if (action === 'create') {
        if (this.record) return json({ error: 'Code occupied' }, 409);
        const body = await req.json();
        const { room, id } = createRoom(code, body.name);
        this.record = { room, sessions: {}, emptyAt: Date.now(), botAt: null, quick: body.quickBots === true };
        const res = await this.seat(id);
        await this.persist();
        return res;
      }
      if (action === 'party') {
        const t = await req.json();
        if (!this.record) this.record = { room: partyRoom(t.c, t.r, t.b, t.o), sessions: {}, emptyAt: Date.now(), botAt: null, quick: false, party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        if (this.record.party?.m !== t.m) return json({ error: 'That room code is busy. Return to the lobby and start again.' }, 409);
        if (!this.room.seats.some((s) => s.id === t.you)) { const no = seatLate(this.setup(), t, { join: partyJoin }); if (no) return json({ error: no }, 403); }
        const res = await this.seat(t.you);
        await this.persist();
        return res;
      }
      if (!this.record) return json({ error: 'That table does not exist or has closed.' }, 404);
      if (action === 'join' || action === 'resume') {
        if (req.method !== 'POST') return json({ error: 'POST required' }, 405);
        const b = await req.json();
        if (action === 'resume') {
          const id = this.record.sessions[await hash(String(b.token ?? ''))];
          if (!id || !this.room.seats.some((s) => s.id === id)) return json({ error: 'This seat has expired.' }, 403);
          return json({ code: this.room.code, id, token: b.token });
        }
        if (this.record.party) return json({ error: 'This table belongs to a lobby. Ask the host for the lobby link.' }, 403);
        const id = joinRoom(this.room, b.name);
        const res = await this.seat(id);
        await this.persist();
        this.broadcast();
        return res;
      }
      if (action === 'socket') {
        if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'WebSocket required' }, 426);
        const id = this.record.sessions[await hash(url.searchParams.get('token') ?? '')];
        if (!id || !this.room.seats.some((s) => s.id === id)) return json({ error: 'This seat has expired.' }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment()?.id === id) old.close(4001, 'Seat opened in another tab');
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ id });
        this.record.emptyAt = null;
        const me = this.room.seats.find((s) => s.id === id);
        if (me) me.away = false;
        if (!this.record.botAt) this.planBot();
        await this.persist(id);
        this.broadcast();
        return new Response(null, { status: 101, webSocket: pair[0] });
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) {
      return json({ error: e.message }, 400);
    }
  }
  async webSocketMessage(ws, message) {
    try {
      if (typeof message !== 'string' || message.length > 4000) throw Error('Message too large.');
      if (!this.room) throw Error('Table closed.');
      const msg = JSON.parse(message), id = ws.deserializeAttachment().id, now = Date.now();
      if (msg?.type === 'congrats') {
        if (this.room.phase !== 'over' || now - (this.cheer.by.get(id) ?? 0) < 150) return;
        this.cheer.by.set(id, now);
        this.cheer.n = now - this.cheer.at < 2000 ? this.cheer.n + 1 : 1;
        this.cheer.at = now;
        const out = JSON.stringify({ type: 'congrats', n: this.cheer.n, from: id });
        for (const w of this.ctx.getWebSockets()) try { w.send(out); } catch {}
        return;
      }
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 120) throw Error('Please slow down.');
      if (msg?.type === 'sync') return ws.send(JSON.stringify(frame(this.room, id, this.online())));
      const next = structuredClone(this.room), seq = next.seq;
      const { removed } = handle(next, id, msg, { online: this.online() });
      this.record.room = next;
      this.planBot(next.events.filter((e) => e.seq > seq));
      await this.persist();
      this.closeRemoved(removed);
      this.broadcast();
    } catch (e) {
      try { ws.send(JSON.stringify({ type: 'error', message: e.message })); } catch {}
    }
  }
  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.record) return;
    const online = this.online();
    if (!online.size) { this.record.emptyAt ??= Date.now(); this.record.botAt = null; }
    else if (!online.has(this.room.host)) this.room.host = this.room.seats.find((s) => !s.bot && online.has(s.id))?.id ?? this.room.host;
    await this.persist();
    this.broadcast();
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  async alarm() {
    if (!this.record) return;
    const now = Date.now();
    if (!this.online().size) this.record.emptyAt ??= now;
    if (this.record.emptyAt && now - this.record.emptyAt >= EMPTY_TTL) {
      this.record = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    if (this.record.botAt && now >= this.record.botAt - 20) {
      this.record.botAt = null;
      const next = structuredClone(this.room), seq = next.seq;
      try {
        if (botMove(next)) {
          this.record.room = next;
          this.planBot(next.events.filter((e) => e.seq > seq));
          await this.persist();
          return this.broadcast();
        }
      } catch (e) {
        console.error('bot move failed', e);
      }
    }
    await this.persist();
  }
}
