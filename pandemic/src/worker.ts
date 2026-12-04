// Cloudflare Worker plus one Durable Object (Room) per table. Rules live in ./room/room.ts and ./engine.
// Wire format: docs/PROTOCOL.md. Hub lobby seating and result reports: docs/PARTY.md.
import * as R from './room/room.ts';
import type { Room as RoomState } from './room/room.ts';
import { seatLate, seatRoom, trackResult, verify, localRequest } from '../../shared/party/server.js';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  ROOMS: DoNamespace;
  /** Both are absent on a standalone deploy; lobby seating then refuses every ticket and nothing is reported. */
  PARTY_SECRET?: string;
  PLATFORM?: { fetch(url: string, init: RequestInit): Promise<Response> };
}

/** Signed by the hub lobby: match id, game id, room code, roster (first entry hosts), this player's seat, expiry. */
interface Ticket {
  m: string;
  g: string;
  c: string;
  r: Array<{ p: string; n: string }>;
  you: string;
  exp: number;
  /** false when the table opens on its own setup screen (the game has settings). */
  a?: boolean;
}

/** The lobby match this table belongs to; shared/party/server.js queues and delivers its result reports. */
interface Party {
  m: string;
  g: string;
  auto: boolean;
  expiresAt?: number;
  table?: string;
  seq: number;
  reported: boolean;
  outbox: unknown[];
}

import { RoomStore } from "../../shared/party/room-store.js";
const REPORT_TIMEOUT_MS = 10_000;
const json = (v: unknown, status = 200): Response => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
const hash = async (s: string): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (x) => x.toString(16).padStart(2, '0')).join('');
const newToken = (): string => crypto.randomUUID() + crypto.randomUUID();
const newCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => String.fromCharCode(65 + (v % 26))).join('');
const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! | 0;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) return json({ error: 'Origin rejected' }, 403);
    try {
      if (url.pathname === '/api/party/seat' && req.method === 'POST') {
        let ticket: Ticket;
        try {
          ticket = await verify(env.PARTY_SECRET, ((await req.json()) as { token?: unknown }).token);
        } catch (e) {
          return json({ error: e instanceof Error ? e.message : 'Invalid ticket.' }, 403);
        }
        if (!/^[A-Z]{4}$/.test(ticket.c)) return json({ error: 'Invalid ticket.' }, 403);
        return env.ROOMS.get(env.ROOMS.idFromName(ticket.c)).fetch(
          new Request(`${url.origin}/api/${ticket.c}/party`, { method: 'POST', body: JSON.stringify(ticket) }),
        );
      }
      if (/^\/api\/(create|[A-Z]{4}\/join)$/.test(url.pathname) && !localRequest(req)) return json({ error: 'Play this game from the hub lobby.' }, 403);
      if (url.pathname === '/api/create' && req.method === 'POST') {
        const body = await req.text();
        for (let attempt = 0; attempt < 8; attempt++) {
          const code = newCode();
          const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(
            new Request(`${url.origin}/api/${code}/create`, { method: 'POST', body, headers: { 'Content-Type': 'application/json' } }),
          );
          if (res.status !== 409) return res;
        }
        return json({ error: 'Please try again.' }, 503);
      }
      const m = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume|socket)$/);
      if (!m) return json({ error: 'Not found' }, 404);
      return env.ROOMS.get(env.ROOMS.idFromName(m[1]!)).fetch(req);
    } catch {
      return json({ error: 'Unable to open the table. Please retry.' }, 500);
    }
  },
};

interface Saved {
  room: RoomState;
  /** sha256(token) to seat id */
  sessions: { [tokenHash: string]: string };
  lastActive: number;
  emptyAt?: number | null;
  /** present only on a table seated from a hub lobby ticket */
  party?: Party;
}

export class Room {
  ctx: DoState;
  env: Env;
  rooms: RoomStore<Saved>;
  get record(): Saved | null { return this.rooms.record; }
  set record(value: Saved | null) { this.rooms.record = value; }
  rate = new Map<string, { time: number; n: number }>();

  constructor(ctx: DoState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    this.rooms = new RoomStore(ctx.storage, this.reportEnv());
    ctx.blockConcurrencyWhile(async () => {
      await this.rooms.restore();
      if (this.record) {
        R.upgrade(this.record.room);
        if (this.record.emptyAt === undefined && !this.online().length) this.record.emptyAt = this.record.lastActive;
      }
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  online(exclude?: WebSocket): string[] {
    const ids = this.ctx
      .getWebSockets()
      .filter((w) => w !== exclude && w.readyState === 1)
      .map((w) => w.deserializeAttachment()?.id)
      .filter((id): id is string => !!id);
    return [...new Set(ids)];
  }

  async persist(): Promise<void> {
    const rec = this.record;
    if (!rec) return;
    if (rec.party) trackResult({ state: rec.room, party: rec.party }, R.result, { join: R.join });
    const online = this.online();
    const hostAt = online.length && rec.room.hostGoneAt !== null ? rec.room.hostGoneAt + R.HOST_GRACE_MS + 1000 : null;
    await this.rooms.save(online, Date.now(), hostAt);
  }

  /** A hub call that hangs would hold the flush guard; give up on it and let the next change or alarm retry. */
  reportEnv(): Env {
    const platform = this.env.PLATFORM;
    if (!platform) return this.env;
    return { ...this.env, PLATFORM: { fetch: (url, init) => platform.fetch(url, { ...init, signal: AbortSignal.timeout(REPORT_TIMEOUT_MS) }) } };
  }

  frame(id: string): string {
    return JSON.stringify({ type: 'state', state: { ...R.view(this.record!.room, id), serverNow: Date.now() } });
  }

  broadcast(exclude?: WebSocket): void {
    const rec = this.record;
    if (!rec) return;
    R.syncOnline(rec.room, this.online(exclude), Date.now());
    for (const w of this.ctx.getWebSockets()) {
      const id = w.deserializeAttachment()?.id;
      if (!id || w === exclude) continue;
      try {
        w.send(this.frame(id));
      } catch {}
    }
  }

  broadcastEvents(events: unknown[], seq: number): void {
    const msg = JSON.stringify({ type: 'events', events, seq });
    for (const w of this.ctx.getWebSockets()) {
      try {
        w.send(msg);
      } catch {}
    }
  }

  /** Drop sessions and sockets of seats that no longer exist. */
  prune(): void {
    const rec = this.record!;
    const seated = new Set(rec.room.seats.map((s) => s.id));
    for (const [h, id] of Object.entries(rec.sessions)) if (!seated.has(id)) delete rec.sessions[h];
    for (const w of this.ctx.getWebSockets()) {
      const id = w.deserializeAttachment()?.id;
      if (!id || !seated.has(id)) w.close(4002, 'Removed from the table');
    }
  }

  async mint(id: string): Promise<string> {
    const token = newToken();
    this.record!.sessions[await hash(token)] = id;
    return token;
  }

  seatResponse(id: string, token: string): Response {
    return json({ code: this.record!.room.code, id, token });
  }

  async seatFor(token: string): Promise<string | null> {
    const rec = this.record;
    const id = rec?.sessions[await hash(token)];
    return id && rec.room.seats.some((s) => s.id === id) ? id : null;
  }

  fetch(req: Request): Promise<Response> {
    return this.rooms.run(async () => {
      if (this.rooms.retireIfEmpty(this.online())) await this.rooms.save([]);
      return this.handleFetch(req);
    });
  }

  async handleFetch(req: Request): Promise<Response> {
    try {
      const url = new URL(req.url);
      const action = url.pathname.split('/')[3];
      if (action === 'create') {
        if (this.record) return json({ error: 'Code occupied' }, 409);
        const body = (await req.json().catch(() => ({}))) as { name?: unknown };
        const id = crypto.randomUUID();
        const code = url.pathname.split('/')[2]!;
        const token = newToken();
        const room = R.createRoom(code, String(body.name ?? ''), id);
        this.record = { room, sessions: { [await hash(token)]: id }, lastActive: Date.now() };
        await this.persist();
        return this.seatResponse(id, token);
      }
      if (action === 'party') {
        // The first ticket redeemed builds the table from the lobby roster; later ones only hand out seats.
        const t = (await req.json()) as Ticket;
        if (this.rooms.rejects(t.m)) return json({ error: "This table has closed." }, 410);
        if (!this.record) {
          const room = seatRoom(t, { createRoom: R.createRoom, join: R.join, addBot: undefined }) as RoomState;
          this.record = { room, sessions: {}, lastActive: Date.now(), party: { m: t.m, g: t.g, expiresAt: t.exp, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        }
        if (this.record.party?.m !== t.m) return json({ error: 'That room code is busy. Return to the lobby and start again.' }, 409);
        if (!this.record.room.seats.some((s) => s.id === t.you)) {
          // Someone who joined the lobby while the host is still on this setup screen.
          const no = seatLate({ state: this.record.room, party: this.record.party }, t, { join: R.join });
          if (no) return json({ error: no }, 403);
        }
        const token = await this.mint(t.you);
        await this.persist();
        return this.seatResponse(t.you, token);
      }
      const rec = this.record;
      if (!rec) return json({ error: 'That table does not exist or has closed.' }, 404);
      if (action === 'join' || action === 'resume') {
        if (req.method !== 'POST') return json({ error: 'POST required' }, 405);
        const body = (await req.json().catch(() => ({}))) as { name?: unknown; token?: unknown };
        if (action === 'resume') {
          const token = String(body.token ?? '');
          const id = await this.seatFor(token);
          return id ? this.seatResponse(id, token) : json({ error: 'This seat has expired.' }, 403);
        }
        if (rec.party) return json({ error: 'This table belongs to a lobby. Ask the host for the lobby link.' }, 403);
        const id = crypto.randomUUID();
        R.join(rec.room, String(body.name ?? ''), id);
        const token = await this.mint(id);
        rec.lastActive = Date.now();
        await this.persist();
        this.broadcast();
        return this.seatResponse(id, token);
      }
      if (action === 'socket') {
        if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'WebSocket required' }, 426);
        const id = await this.seatFor(url.searchParams.get('token') ?? '');
        if (!id) return json({ error: 'This seat has expired.' }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment()?.id === id) old.close(4001, 'Seat opened in another tab');
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        (pair[1] as DoSocket).serializeAttachment({ id });
        rec.lastActive = Date.now();
        R.syncOnline(rec.room, this.online(), rec.lastActive);
        R.promoteHost(rec.room, rec.lastActive);
        await this.persist();
        this.broadcast();
        return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) {
      return e instanceof R.RoomError ? json({ error: e.message }, 400) : json({ error: 'Unable to complete that request.' }, 500);
    }
  }

  webSocketMessage(ws: DoSocket, message: string | ArrayBuffer): Promise<void> {
    return this.rooms.run(() => this.handleMessage(ws, message));
  }

  async handleMessage(ws: DoSocket, message: string | ArrayBuffer): Promise<void> {
    try {
      if (typeof message !== 'string' || message.length > 4000) throw new R.RoomError('Message too large.');
      const rec = this.record;
      if (!rec) throw new R.RoomError('Table closed.');
      const id = ws.deserializeAttachment()?.id;
      if (!id) throw new R.RoomError('Unknown seat.');
      const now = Date.now();
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) {
        rate.time = now;
        rate.n = 0;
      }
      this.rate.set(id, rate);
      if (++rate.n > 120) throw new R.RoomError('Please slow down.');

      const m = JSON.parse(message) as { type?: string; [k: string]: unknown };
      if (m?.type === 'ping') return;
      if (m?.type === 'sync') {
        ws.send(this.frame(id));
        return;
      }
      const next = structuredClone(rec.room);
      let events: unknown[] | null = null;
      switch (m?.type) {
        case 'opts': R.setOpts(next, id, { difficulty: m.difficulty, roleMode: m.roleMode, touchMove: m.touchMove }); break;
        case 'pickRole': R.pickRole(next, id, m.role ?? null); break;
        case 'start': R.start(next, id, newSeed()); break;
        case 'act': events = R.act(next, id, m.action); break;
        case 'undo': R.undo(next, id); break;
        case 'nudge': R.nudge(next, id, now); break;
        case 'leave': R.leave(next, id); break;
        case 'remove': R.remove(next, id, Number(m.seat)); break;
        case 'makeHost': R.makeHost(next, id, Number(m.seat)); break;
        case 'lobby': R.toLobby(next, id); break;
        default: throw new R.RoomError('Unknown message.');
      }
      rec.room = next;
      rec.lastActive = now;
      if (next.seats.length === 0) {
        await this.close();
        return;
      }
      this.prune();
      await this.persist();
      if (events) this.broadcastEvents(events, next.seq);
      this.broadcast();
    } catch (e) {
      const text = e instanceof R.RoomError ? e.message : 'That did not work.';
      try {
        ws.send(JSON.stringify({ type: 'error', message: text }));
      } catch {}
    }
  }

  async close(): Promise<void> {
    for (const w of this.ctx.getWebSockets()) w.close(4003, 'Table closed');
    this.rooms.retire();
    await this.rooms.save([]);
  }

  webSocketClose(ws: DoSocket): Promise<void> {
    return this.rooms.run(() => this.handleClose(ws));
  }

  async handleClose(ws: DoSocket): Promise<void> {
    try {
      ws.close();
    } catch {}
    if (!this.record) return;
    this.broadcast(ws);
    await this.persist();
  }

  async webSocketError(ws: DoSocket): Promise<void> {
    return this.webSocketClose(ws);
  }

  alarm(): Promise<void> {
    return this.rooms.run(async () => {
      if (this.rooms.retireIfEmpty(this.online()) || !this.record) {
        await this.rooms.save([]);
        return;
      }
      const now = Date.now();
      R.syncOnline(this.record.room, this.online(), now);
      if (R.promoteHost(this.record.room, now)) this.broadcast();
      await this.persist();
    });
  }
}
