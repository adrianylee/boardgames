// Room plumbing in the house pattern (catan/src/worker.js): one SQLite Durable Object per room, WebSocket play.
// The rules engine is ./engine.js; ./table.js holds the seats, the shared log and the bots for one game.
import { startTable, act, setAuto, autoDue, autoStep, seatFrame, waitingOn, pidOf, result } from './table.js';
import { verify, seatRoom, trackResult, flushResults, localRequest } from '../../shared/party/server.js';
import { MIN_SEATS, MAX_SEATS } from '../public/scenario.js';

const json = (v, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, '0')).join('');
const EMPTY_TTL = 30 * 60 * 1000, NUDGE_WINDOW = 1500, IDLE_ALARM = 60000;
const cleanName = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const fail = (m) => { throw Error(m); };
const normalizeOpts = (o = {}) => ({ seats: Math.min(MAX_SEATS, Math.max(MIN_SEATS, Number.isInteger(o.seats) ? o.seats : 3)) });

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

// The lobby is the room before and between games: people in join order and the host's options.
// The table size is the people plus the lobby's bots (empty seats are filled by bots when the game starts).
export const configure = (lobby, bots = 0) => { lobby.opts = normalizeOpts({ seats: lobby.players.length + bots }); };
export const newLobby = (code, id, name) => ({ code, host: id, opts: normalizeOpts(), players: [{ id, name }] });
export function joinLobby(lobby, id, name) {
  if (lobby.players.length >= MAX_SEATS) fail(`This table is full (${MAX_SEATS} players).`);
  if (lobby.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail('That name is taken at this table.');
  lobby.players.push({ id, name });
  lobby.opts.seats = Math.max(lobby.opts.seats, lobby.players.length);
}
const LOBBY = {
  opts(r, id, a) {
    if (r.lobby.host !== id) fail('Only the host sets the options.');
    const opts = normalizeOpts({ ...r.lobby.opts, ...a.opts });
    if (opts.seats < r.lobby.players.length) fail('There are more people than seats.');
    r.lobby.opts = opts;
  },
  kick(r, id, a) {
    if (r.lobby.host !== id) fail('Only the host removes players.');
    const target = r.lobby.players[a.seat];
    if (!target || target.id === id) fail('Pick another player to remove.');
    r.lobby.players = r.lobby.players.filter((p) => p !== target);
    return target.id;
  },
  leave(r, id) {
    if (r.lobby.players.length < 2) return;
    r.lobby.players = r.lobby.players.filter((p) => p.id !== id);
    if (r.lobby.host === id) r.lobby.host = r.lobby.players[0].id;
    return id;
  },
  start(r, id) {
    if (r.lobby.host !== id) fail('Only the host starts the game.');
    r.game = startTable(r.lobby.players, r.lobby.opts.seats, crypto.getRandomValues(new Uint32Array(1))[0] || 1);
    r.gameNo = (r.gameNo ?? 0) + 1;
    r.cheer = null;
  },
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rate = new Map();
    ctx.blockConcurrencyWhile(async () => { this.record = (await ctx.storage.get('room')) ?? null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  get players() { return this.record.lobby.players; }
  seatOf(id) { return this.players.findIndex((p) => p.id === id); }
  sockets() { return this.ctx.getWebSockets().filter((w) => w.readyState === 1); }
  online() { return [...new Set(this.sockets().map((w) => w.deserializeAttachment()?.id).filter(Boolean))]; }
  // The lobby's Start is the only Start: once every person on the roster has the table open, the host's game begins.
  autoStart() {
    const r = this.record, online = this.online();
    if (r.game || !r.party?.auto || !this.players.every((p) => online.includes(p.id))) return;
    LOBBY.start(r, r.lobby.host);
  }
  async persist() {
    if (!this.record) return;
    this.autoStart();
    const r = this.record, due = r.game && !r.stuck ? autoDue(r.game) : null, now = Date.now();
    r.autoAt = due === null ? null : r.autoAt ?? now + due;
    if (r.party) trackResult({ party: r.party, state: r.game }, result);
    await this.ctx.storage.put('room', r);
    if (r.party?.outbox.length) { await flushResults(r, this.env); await this.ctx.storage.put('room', r); }
    // Bots wait while nobody is connected, so a table left alone does not play itself out.
    await this.ctx.storage.setAlarm(r.autoAt && this.online().length ? Math.max(r.autoAt, now + 10) : now + IDLE_ALARM);
  }
  send(ws, message) { try { ws.send(JSON.stringify(message)); } catch {} }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) this.send(w, this.frame(w.deserializeAttachment().id, online));
  }
  frame(id, online = this.online()) {
    const r = this.record, g = r.game, seat = (uid) => this.seatOf(uid), n = r.nudge, c = r.cheer;
    const pidFor = (uid) => (g ? pidOf(g, uid) : null);
    return { type: 'state', state: {
      code: r.lobby.code, you: seat(id), host: seat(r.lobby.host), online: online.map(seat).filter((i) => i >= 0),
      onlinePids: g ? online.map(pidFor).filter(Boolean) : [],
      lobby: { players: this.players.map((p) => ({ name: p.name })), opts: r.lobby.opts, min: MIN_SEATS, max: MAX_SEATS },
      game: g ? { no: r.gameNo, ...seatFrame(g, pidOf(g, id)) } : null,
      error: r.stuck ?? null,
      nudge: n ? { id: n.id, from: n.from, to: n.to, count: n.count } : null,
      cheer: c ? { id: c.id, from: c.from, count: c.count } : null,
    } };
  }
  /* People the table is waiting on, as pids, who are online and not bots. */
  waitingPeople() {
    const g = this.record.game; if (!g) return [];
    const online = new Set(this.online().map((uid) => pidOf(g, uid)));
    return waitingOn(g).filter((pid) => online.has(pid));
  }
  seat(id, token) { return json({ code: this.record.lobby.code, id, token }); }
  async fetch(req) {
    try {
      const url = new URL(req.url), [, , code, action] = url.pathname.split('/');
      if (action === 'create') {
        if (this.record) return json({ error: 'Code occupied' }, 409);
        const name = cleanName((await req.json()).name);
        if (!name || name.length > 20) return json({ error: 'Use a name of 1–20 characters.' }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        this.record = { lobby: newLobby(code, id, name), game: null, gameNo: 0, sessions: { [await hash(token)]: id }, emptyAt: Date.now() };
        await this.persist();
        return this.seat(id, token);
      }
      if (action === 'party') {
        const t = await req.json();
        if (!this.record) {
          const lobby = seatRoom(t, { createRoom: (c, name, id) => newLobby(c, id, name), join: (l, name, id) => joinLobby(l, id, name), configure: (l) => configure(l, t.b) });
          this.record = { lobby, game: null, gameNo: 0, sessions: {}, emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        }
        if (this.record.party?.m !== t.m) return json({ error: 'That room code is busy. Return to the lobby and start again.' }, 409);
        if (this.seatOf(t.you) < 0) return json({ error: 'You are not seated in this game.' }, 403);
        const token = crypto.randomUUID() + crypto.randomUUID();
        this.record.sessions[await hash(token)] = t.you;
        await this.persist();
        return this.seat(t.you, token);
      }
      if (!this.record) return json({ error: 'That table does not exist or has closed.' }, 404);
      if (action === 'join' || action === 'resume') {
        if (req.method !== 'POST') return json({ error: 'POST required' }, 405);
        const b = await req.json();
        if (action === 'resume') {
          const id = this.record.sessions[await hash(String(b.token ?? ''))];
          if (!id || this.seatOf(id) < 0) return json({ error: 'This seat has expired.' }, 403);
          return this.seat(id, b.token);
        }
        if (this.record.party) return json({ error: 'This table belongs to a lobby. Ask the host for the lobby link.' }, 403);
        const name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: 'Use a name of 1–20 characters.' }, 400);
        if (this.record.game) return json({ error: 'This game has already started.' }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        joinLobby(this.record.lobby, id, name);
        this.record.sessions[await hash(token)] = id;
        await this.persist();
        this.broadcast();
        return this.seat(id, token);
      }
      if (action === 'socket') {
        if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'WebSocket required' }, 426);
        const id = this.record.sessions[await hash(url.searchParams.get('token') ?? '')];
        if (!id || this.seatOf(id) < 0) return json({ error: 'This seat has expired.' }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment().id === id) old.close(4001, 'Seat opened in another tab');
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ id });
        this.record.emptyAt = null;
        if (this.players[0]?.id === id) this.record.lobby.host = id;
        await this.persist();
        this.broadcast();
        return new Response(null, { status: 101, webSocket: pair[0] });
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) {
      return json({ error: e.message }, 400);
    }
  }
  // Table talk lives outside the rules. Each handler returns true when it changed the record, false to ignore, null if not talk.
  talk(a, id, now) {
    const r = this.record, g = r.game, me = g ? pidOf(g, id) : null;
    // A nudge goes to the seat named in `to`, or to everyone the table is waiting on; repeats within 1.5 s stack into a count.
    if (a.type === 'nudge') {
      if (!g) fail('The game has not started.');
      const waiting = this.waitingPeople().filter((pid) => pid !== me);
      const to = a.to == null ? waiting : waiting.includes(a.to) ? [a.to] : [];
      if (!to.length) fail(waitingOn(g).includes(me) ? 'It is your move.' : 'Nobody to nudge right now.');
      const prev = r.nudge, same = prev && prev.from === me && prev.to.join() === to.join() && now - prev.at < NUDGE_WINDOW;
      r.nudge = { id: (prev?.id ?? 0) + 1, from: me, to, at: now, count: same ? prev.count + 1 : 1 };
      return true;
    }
    if (a.type === 'congratulate') {
      if (g?.state.phase !== 'finished') fail('Save the cheering for the end.');
      if (now - (this.cheerAt?.get(id) ?? 0) < 150) return false;
      (this.cheerAt ??= new Map()).set(id, now);
      const prev = r.cheer;
      r.cheer = { id: (prev?.id ?? 0) + 1, from: me, at: now, count: prev && now - prev.at < 2000 ? prev.count + 1 : 1 };
      return true;
    }
    return null;
  }
  async webSocketMessage(ws, message) {
    try {
      if (typeof message !== 'string' || message.length > 4000) throw Error('Message too large.');
      if (!this.record) throw Error('Table closed.');
      const a = JSON.parse(message), id = ws.deserializeAttachment().id, now = Date.now(), r = this.record;
      if (this.seatOf(id) < 0) { ws.close(4003, 'Removed from the table'); return; }
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 80) throw Error('Please slow down.');
      if (a?.type === 'sync') return this.send(ws, this.frame(id));
      const talked = this.talk(a ?? {}, id, now);
      if (talked === false) return;
      let gone = null;
      if (talked === null) {
        if (a?.type === 'rematch') {
          if (r.lobby.host !== id) fail('Only the host can return to the lobby.');
          if (r.game?.state.phase !== 'finished') fail('The game is still going.');
          r.game = null; r.cheer = r.nudge = r.stuck = null;
        } else if (!r.game) {
          if (!LOBBY[a?.type]) fail('The game has not started.');
          if (r.party && (a.type === 'kick' || a.type === 'leave')) fail('Seats at a lobby table come from the lobby.');
          gone = LOBBY[a.type](r, id, a) ?? null;
        } else if (a?.type === 'auto') {
          setAuto(r.game, pidOf(r.game, id), a.on);
          r.autoAt = null;
        } else if (a?.type === 'act') {
          act(r.game, pidOf(r.game, id), a.cmd);
          r.autoAt = null;
        } else fail('Unknown request.');
      }
      await this.persist();
      this.broadcast();
      if (gone) for (const w of this.ctx.getWebSockets()) if (w.deserializeAttachment().id === gone) w.close(4003, 'Removed from the table');
    } catch (e) {
      this.send(ws, { type: 'error', message: e.message });
    }
  }
  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.record) return;
    const online = this.online(), lobby = this.record.lobby;
    if (!online.length) this.record.emptyAt ??= Date.now();
    else if (!online.includes(lobby.host)) lobby.host = online.find((uid) => this.seatOf(uid) >= 0) ?? lobby.host;
    await this.persist();
    this.broadcast();
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  // Bots and automatic resolutions run here, one step per alarm, so every screen sees each move land.
  async alarm() {
    if (!this.record) return;
    const now = Date.now(), r = this.record;
    if (!this.online().length) r.emptyAt ??= now;
    if (r.emptyAt && now - r.emptyAt >= EMPTY_TTL) {
      this.record = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    let moved = false;
    if (r.game && r.autoAt && now >= r.autoAt - 20 && this.online().length) {
      r.autoAt = null;
      try { moved = autoStep(r.game); } catch (e) { r.stuck = e.message; moved = true; }
    }
    await this.persist();
    if (moved) this.broadcast();
  }
}
