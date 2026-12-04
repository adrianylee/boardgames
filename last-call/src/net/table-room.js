// One Durable Object per room code. It owns the sockets and storage; the Room owns the table.
// Sockets use the Hibernation API: each carries its client id as a tag and an attachment, and the
// Room is saved after every change, so an idle lobby can sleep and wake up exactly where it was.
// While a game runs, the Room's pacing timer keeps the object awake (setTimeout blocks hibernation).
import { DurableObject } from 'cloudflare:workers';
import { Room } from './room.js';
import { CLOSE_FATAL, ERR, PING, PONG } from './protocol.js';
import { seatRoster, seatLateTicket, isStranger, track, flush, configure, autoStart } from '../party.js';
import { localRequest } from '../../../shared/party/server.js';

const KEY = 'room';
const PARTY = 'party';
import { ROOM_IDLE_MS, scheduleRoomAlarm } from '../../../shared/party/idle-room.js';

const EMPTY_SINCE = 'emptySince';

export class TableRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    this.party = null; // { m, g, seq, reported, outbox, ids }: set when a hub lobby opened this table
    this.flushing = false;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get(KEY);
      if (!saved) return;
      this.party = (await ctx.storage.get(PARTY)) ?? null;
      this.room = this.makeRoom(saved);
      // After an eviction (deploy, crash) some saved connections are gone; let bots cover them.
      for (const id of this.room.connectedClients()) if (!this.open(id).length) this.room.disconnect(id);
    });
  }

  makeRoom(saved, code = null) {
    return new Room({
      code,
      send: (id, msg) => { const data = JSON.stringify(msg); for (const ws of this.open(id)) ws.send(data); },
      close: (id) => { for (const ws of this.open(id)) ws.close(CLOSE_FATAL, 'closed by room'); },
      onChange: () => this.persist(),
    }, saved);
  }

  open(id) { return this.ctx.getWebSockets(id).filter((ws) => ws.readyState === 1); }

  persist() {
    if (!this.room) return;
    const saved = this.room.toJSON();
    if (this.party) this.report(saved);
    if (this.room.isAbandoned() && this.room.phase !== 'lobby') return this.discard();
    this.ctx.storage.put(KEY, saved);
    if (!this.room.connectedHumans()) {
      const since = this.ctx.storage.kv.get(EMPTY_SINCE) ?? Date.now();
      this.ctx.storage.kv.put(EMPTY_SINCE, since);
      this.ctx.waitUntil(scheduleRoomAlarm(this.ctx.storage, since + ROOM_IDLE_MS));
    } else if (this.ctx.storage.kv.get(EMPTY_SINCE) != null) {
      this.ctx.storage.kv.delete(EMPTY_SINCE);
      this.ctx.waitUntil(scheduleRoomAlarm(this.ctx.storage, null));
    }
  }

  async discard() {
    this.room?.disarm();
    this.room = null;
    this.party = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  /** Reserves this code for a new table. False if the code is already in use. */
  async claim(code) {
    if (this.room) return false;
    this.room = this.makeRoom(null, code);
    this.persist();
    return true;
  }

  /** Seats a hub lobby's roster on first use and hands `ticket.you` their seat. Null when another table holds the code. */
  async seatParty(ticket, code) {
    if (!this.room) {
      const room = this.makeRoom(null, code);
      this.party = { m: ticket.m, g: ticket.g, auto: ticket.a !== false, seq: 0, reported: false, outbox: [], ids: seatRoster(room, ticket.r) };
      for (let i = 0; i < (ticket.b ?? 0); i++) room.addBot();
      configure(room, ticket.o ?? {});
      this.room = room;
      this.ctx.storage.put(PARTY, this.party);
    }
    if (this.party?.m !== ticket.m) return null;
    if (!this.party.ids.includes(ticket.you)) {
      const no = seatLateTicket(this.room, this.party, ticket);
      if (no) return { error: no };
    }
    const seat = this.room.seats[this.party.ids.indexOf(ticket.you)];
    if (seat?.kind !== 'human' || seat.left) return { error: 'You are not seated in this game.' };
    this.persist();
    return { code: this.room.code, token: seat.resumeToken };
  }

  async report(saved) {
    const party = this.party;
    track(party, saved);
    this.ctx.storage.put(PARTY, party);
    if (this.flushing || !party.outbox.length) return;
    this.flushing = true;
    try { await flush(party, this.env); } finally { this.flushing = false; }
    if (this.party === party) this.ctx.storage.put(PARTY, party);
  }

  async fetch(request) {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const [client, server] = Object.values(new WebSocketPair());
    const id = crypto.randomUUID();
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, local: localRequest(request) });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string') return;
    if (data === PING) return ws.send(PONG);
    if (!this.room) {
      ws.send(JSON.stringify({ type: 'error', code: ERR.notFound, message: 'There is no table with that code.' }));
      return ws.close(CLOSE_FATAL, 'no such room');
    }
    const { id, local } = ws.deserializeAttachment();
    if (this.party && isStranger(this.room, id, data)) {
      ws.send(JSON.stringify({ type: 'error', code: ERR.roomFull, message: 'This table belongs to a lobby. Ask the host for the lobby link.' }));
      return ws.close(CLOSE_FATAL, 'lobby table');
    }
    if (!local && isStranger(this.room, id, data)) {
      ws.send(JSON.stringify({ type: 'error', code: ERR.roomFull, message: 'Play this game from the hub lobby.' }));
      return ws.close(CLOSE_FATAL, 'lobby only');
    }
    this.room.receive(id, data);
    autoStart(this.room, this.party);
  }

  async webSocketClose(ws, code, reason) {
    try { ws.close(code, reason); } catch { /* 1005/1006 cannot be echoed; the socket is gone anyway */ }
    this.room?.disconnect(ws.deserializeAttachment().id);
  }
  async webSocketError(ws) { this.room?.disconnect(ws.deserializeAttachment().id); }

  async alarm() {
    if (!this.room || this.room.connectedHumans()) return;
    const since = this.ctx.storage.kv.get(EMPTY_SINCE) ?? Date.now();
    if (Date.now() >= since + ROOM_IDLE_MS) await this.discard();
    else { this.ctx.storage.kv.put(EMPTY_SINCE, since); await scheduleRoomAlarm(this.ctx.storage, since + ROOM_IDLE_MS); }
  }
}
