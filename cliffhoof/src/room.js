import { DurableObject } from 'cloudflare:workers';
import { publicView } from './rules.js';
import {
  BOT_DELAY_MS, IllegalAction, RoomError, SKIP_AFTER_MS,
  botOwes, botStep, handle, isBot, markDisconnected, newRoom, partyRoom, parseMessage, roomInfo, seatOf, viewFor,
} from './room-logic.js';
import { flushResults, partyCommit } from './party.js';
import { localRequest } from '../../shared/party/server.js';
import { roomExpiry, scheduleRoomAlarm } from '../../shared/party/idle-room.js';

const MAX_SOCKETS = 40;

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const skip = env.SKIP_AFTER_MS ? Number(env.SKIP_AFTER_MS) : NaN;
    this.skipAfterMs = skip >= 0 ? skip : SKIP_AFTER_MS;
    // Answered by the runtime without waking a hibernated object; clients use it as a heartbeat.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get('room')) ?? null;
      if (!this.room) return;
      // After a restart, seats whose sockets are gone never got a close event; start their away clock now.
      const now = Date.now();
      let stale = false;
      for (const seat of this.room.seats) {
        if (!isBot(seat) && seat.disconnectedAt == null && !this.connected(seat.token)) {
          seat.disconnectedAt = now;
          stale = true;
        }
      }
      if (stale) await ctx.storage.put('room', this.room);
    });
  }

  connected = (token, except = null) =>
    token != null && this.ctx.getWebSockets().some((ws) => ws !== except && ws.readyState === WebSocket.OPEN && ws.deserializeAttachment()?.token === token);

  async create(code) {
    if (this.room) return false;
    await this.commit(newRoom(code, Date.now()), { bump: false });
    return true;
  }

  async party(code, ticket) {
    if (!this.room) await this.commit(partyRoom(code, ticket, Date.now()), { bump: false });
    if (this.room.party?.m !== ticket.m) return { status: 409, error: 'That room code is busy. Return to the lobby and start again.' };
    const seat = this.room.seats.find((s) => s.id === ticket.you);
    if (!seat) return { status: 403, error: 'You are not seated in this game.' };
    return { code: this.room.code, token: seat.token };
  }

  // A person is at the table: bots wait for people, never the other way round.
  watched = (room = this.room) => room.seats.some((s) => !isBot(s) && this.connected(s.token));

  info() {
    return this.room ? roomInfo(this.room, this.connected) : null;
  }

  async fetch(request) {
    if (!this.room) return new Response('No such room', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426, headers: { upgrade: 'websocket' } });
    }
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Room is busy', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ token: null, hello: false, local: localRequest(request) });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const attachment = ws.deserializeAttachment() ?? { token: null, hello: false };
    try {
      if (!this.room) throw new RoomError('This room has closed.');
      const msg = parseMessage(typeof raw === 'string' ? raw : null);
      const now = Date.now();
      const result = handle(this.room, msg, {
        token: attachment.token, now, connected: this.connected, skipAfterMs: this.skipAfterMs,
        seed: crypto.getRandomValues(new Uint32Array(1))[0], nudgedAt: attachment.nudgedAt, lobbyOnly: !attachment.local,
      });
      if (result.welcome) {
        ws.serializeAttachment({ ...attachment, token: result.welcome.token, hello: true });
        ws.send(JSON.stringify({ t: 'welcome', ...result.welcome }));
      }
      if (result.left) ws.serializeAttachment({ ...attachment, token: null, hello: true });
      if (result.room) await this.commit(result.room);
      if (result.nudge) {
        ws.serializeAttachment({ ...attachment, nudgedAt: now });
        for (const other of this.ctx.getWebSockets()) this.send(other, { t: 'nudge', ...result.nudge });
      }
    } catch (err) {
      const known = err instanceof RoomError || err instanceof IllegalAction;
      if (!known) console.error(JSON.stringify({ message: 'room message failed', code: this.room?.code, error: String(err?.stack ?? err) }));
      this.send(ws, { t: 'error', message: known ? err.message : 'Something went wrong on the server.' });
    }
  }

  async webSocketClose(ws, code) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'Bye');
    } catch {
      // Already closed by the runtime.
    }
    await this.dropSocket(ws);
  }

  async webSocketError(ws) {
    await this.dropSocket(ws);
  }

  async dropSocket(ws) {
    if (!this.room) return;
    const { token, hello } = ws.deserializeAttachment() ?? {};
    if (token && seatOf(this.room, token) !== -1 && !this.connected(token, ws)) {
      await this.commit(markDisconnected(this.room, token, Date.now()) ?? this.room, { except: ws });
    } else if (hello) {
      await this.commit(this.room, { except: ws });
    }
  }

  async commit(next, { bump = true, except = null } = {}) {
    const now = Date.now();
    let room = { ...next, version: next.version + (bump ? 1 : 0), lastActivity: now };
    if (room.party) {
      const online = room.seats.filter((s) => this.connected(s.token)).map((s) => s.id);
      const start = () => handle(room, { t: 'start' }, {
        token: room.seats[room.hostSeat].token, now, connected: this.connected, skipAfterMs: this.skipAfterMs,
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
      }).room;
      room = partyCommit(room, online, start);
    }
    // A bot owes a move: book it, unless nobody is watching.
    room.botAt = botOwes(room) && this.watched(room) ? (room.botAt ?? now + BOT_DELAY_MS) : null;
    const expiresAt = roomExpiry(room, room.seats.filter((seat) => !isBot(seat) && this.connected(seat.token, except)), now);
    await this.ctx.storage.put('room', room);
    await scheduleRoomAlarm(this.ctx.storage, expiresAt, room.botAt);
    this.room = room;
    if (bump) this.broadcast(except);
    if (room.party?.outbox.length) {
      await flushResults(room, this.env);
      await this.ctx.storage.put('room', room);
    }
  }

  broadcast(except) {
    const sockets = this.ctx.getWebSockets().filter((ws) => ws !== except);
    const attachments = sockets.map((ws) => ws.deserializeAttachment() ?? {});
    const connected = (token) => token != null && attachments.some((a) => a.token === token);
    const spectators = attachments.filter((a) => a.hello && seatOf(this.room, a.token) === -1).length;
    const game = this.room.game && publicView(this.room.game);
    const shared = { connected, now: Date.now(), skipAfterMs: this.skipAfterMs, spectators, game };
    sockets.forEach((ws, i) => this.send(ws, { t: 'state', room: viewFor(this.room, attachments[i].token, shared) }));
  }

  send(ws, msg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // The socket closed between listing and sending; its close handler cleans up.
    }
  }

  async alarm() {
    if (!this.room) return;
    const now = Date.now();
    if (this.room.botAt && now >= this.room.botAt - 20) {
      const idle = { ...this.room, botAt: null };
      const next = this.watched(idle) ? botStep(idle, {
        now, connected: this.connected, skipAfterMs: this.skipAfterMs, seed: crypto.getRandomValues(new Uint32Array(1))[0],
      }) : null;
      await this.commit(next ?? idle, { bump: next != null });
      return;
    }
    const expires = roomExpiry(this.room, this.room.seats.filter((seat) => !isBot(seat) && this.connected(seat.token)), now);
    if (expires === null || now < expires) {
      await this.ctx.storage.put('room', this.room);
      await scheduleRoomAlarm(this.ctx.storage, expires, this.room.botAt);
      return;
    }
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(4000, 'Room expired');
      } catch {
        // Already closed.
      }
    }
    this.room = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}
