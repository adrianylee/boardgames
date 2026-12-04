import { DurableObject } from 'cloudflare:workers';
import { RuleError } from '../game/engine.ts';
import { matchView } from '../game/view.ts';
import { defaultRoomSettings, gameCommand } from './game-commands.ts';
import { controlsCommand, resolveRematch, resolveVote } from './controls.ts';
import { addBot, addChat, chooseColor, joinRoom, moveSeat, publicLobby, removeSeat } from './lobby.js';
import { botMove, botsToMove } from './bots.ts';
import { makeRoomPassword, verifyRoomPassword } from './password.ts';
import { PARTY_SEAT, partySeat, partyStep, SeatError, seatTicket } from '../party.js';
import { localRequest } from '../../../shared/party/server.js';
import { RoomStore } from '../../../shared/party/room-store.js';
import {
  displayName, InputError, json, parseMessage, randomRoomCode, requestMessage, ROOM_ID, tokenHash,
} from './protocol.js';

const BOT_DELAY = [700, 1500];
const withBots = (room, online) => new Set([...online, ...room.players.filter(seat => seat.bot).map(seat => seat.id)]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/api/health') return json({ ok: true });

    const [, , resource, rawRoomId, extra] = url.pathname.split('/');
    const roomId = rawRoomId?.toLowerCase();
    const origin = request.headers.get('Origin');
    if (url.pathname.startsWith('/api/') && origin && origin !== url.origin) {
      return json({ error: 'Cross-origin access is forbidden.' }, 403);
    }
    if (url.pathname === PARTY_SEAT && request.method === 'POST') return partySeat(request, env);
    const isCreate = url.pathname === '/api/rooms' && request.method === 'POST';
    const isConnect = resource === 'rooms' && ROOM_ID.test(roomId ?? '') && extra === undefined && request.method === 'GET';
    if ((isCreate || isConnect) && request.headers.has('CF-Connecting-IP') && env.ROOM_LIMIT) {
      const route = isCreate ? 'create' : 'connect';
      const key = `quacks:${route}:${request.headers.get('CF-Connecting-IP')}`;
      if (!(await env.ROOM_LIMIT.limit({ key })).success) return json({ error: 'Too many requests. Try again in a minute.' }, 429);
    }
    if (isCreate && !localRequest(request)) return json({ error: 'Play this game from the hub lobby.' }, 403);
    if (isCreate) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const id = randomRoomCode();
        const result = await env.ROOMS.getByName(id).fetch(new Request(new URL('/initialize', url), request.clone()));
        if (result.status !== 409) return result.ok ? json({ roomId: id }, 201) : result;
      }
      return json({ error: 'Could not reserve a room code. Try again.' }, 503);
    }
    if (isConnect) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'WebSocket upgrade required.' }, 426);
      return env.ROOMS.getByName(roomId).fetch(new Request(new URL('/socket', url), request));
    }
    return json({ error: 'Not found.' }, 404);
  },
};

export class Room extends DurableObject {
  authenticating = new WeakSet();

  constructor(ctx, env) {
    super(ctx, env);
    this.rooms = new RoomStore(ctx.storage, env);
    ctx.blockConcurrencyWhile(async () => {
      await this.rooms.restore();
      const room = this.rooms.record;
      if (room && room.emptyAt === undefined && !this.onlinePlayers().size) room.emptyAt = room.lastActivity;
    });
  }

  fetch(request) { return this.rooms.run(() => this.handleFetch(request)); }

  async handleFetch(request) {
    const { pathname } = new URL(request.url);
    await this.expireRoom();
    if (pathname === '/initialize' && request.method === 'POST') {
      try {
        const body = await requestMessage(request);
        const name = displayName(body.name);
        const hash = await tokenHash(body.token);
        const password = await makeRoomPassword(body.password);
        if (this.rooms.record) return json({ error: 'Room already exists.' }, 409);
        const room = { players: [], chat: [], game: null, password, settings: defaultRoomSettings() };
        joinRoom(room, hash, name);
        await this.save(room);
        return json({ ok: true }, 201);
      } catch (error) {
        if (!(error instanceof InputError)) throw error;
        return json({ error: error.message }, 400);
      }
    }
    if (pathname === '/party' && request.method === 'POST') {
      const { ticket, hash } = await request.json();
      if (this.rooms.rejects(ticket.m)) return json({ error: 'This room has expired.' }, 410);
      try {
        const room = seatTicket(this.rooms.record, ticket, hash);
        room.party.expiresAt = Math.max(room.party.expiresAt ?? 0, ticket.exp);
        partyStep(room, this.onlinePlayers());
        await this.save(room);
        return json({ ok: true });
      } catch (error) {
        if (!(error instanceof SeatError)) throw error;
        return json({ error: error.message }, error.status);
      }
    }
    if (!this.rooms.record) return json({ error: 'Room not found.' }, 404);
    if (this.ctx.getWebSockets().length >= 32) return json({ error: 'Too many open connections.' }, 429);
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, localRequest(request) ? ['local'] : []);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket, message) { return this.rooms.run(() => this.handleWebSocketMessage(socket, message)); }

  async handleWebSocketMessage(socket, message) {
    try {
      const data = parseMessage(message);
      const playerId = socket.deserializeAttachment();
      if (!playerId) {
        if (this.authenticating.has(socket)) return;
        this.authenticating.add(socket);
        if (data.type !== 'hello') throw new InputError('Connect to the room first.');
        const hash = await tokenHash(data.token);
        if (socket.readyState !== WebSocket.OPEN || socket.deserializeAttachment()) return;
        if (await this.expireRoom()) return;
        let room = this.rooms.record;
        if (!room) throw new InputError('This room has expired.');
        if (room.password && !room.players.some(entry => entry.tokenHash === hash)) {
          const permitted = await verifyRoomPassword(room.password, data.password);
          if (socket.readyState !== WebSocket.OPEN || socket.deserializeAttachment()) return;
          if (!permitted) throw new InputError('Enter the room password to join.');
          if (await this.expireRoom()) return;
          room = this.rooms.record;
          if (!room) throw new InputError('This room has expired.');
        }
        if (room.party && !room.players.some(entry => entry.tokenHash === hash)) {
          throw new InputError('This table belongs to a lobby. Ask the host for the lobby link.');
        }
        if (!this.ctx.getTags(socket).includes('local') && !room.players.some(entry => entry.tokenHash === hash)) {
          throw new InputError('Play this game from the hub lobby.');
        }
        const { player } = joinRoom(room, hash, data.name);
        socket.serializeAttachment(player.id);
        partyStep(room, this.onlinePlayers());
        this.planBot(room);
        await this.save(room);
        this.broadcast(room);
        return;
      }

      const room = this.rooms.record;
      if (!room) throw new InputError('This room has expired.');
      if (!room.players.some(entry => entry.id === playerId)) throw new InputError('This seat is no longer in the room.');
      const online = this.onlinePlayers();
      if (data.type === 'ping') return;
      if (data.type === 'remove') {
        removeSeat(room, playerId, data.playerId);
        for (const connection of this.ctx.getWebSockets()) {
          if (connection.deserializeAttachment() === data.playerId) connection.close(4003, 'The host removed your seat.');
        }
      } else if (data.type === 'seat') {
        moveSeat(room, playerId, data.playerId, data.direction);
      } else if (data.type === 'color') {
        chooseColor(room, playerId, data.color);
      } else if (data.type === 'addBot') {
        addBot(room, playerId, data.level);
      } else if (data.type === 'chat') {
        addChat(room, playerId, data.text, Date.now());
      } else if (['nudge', 'vote-start', 'vote-cast', 'rematch', 'cheer'].includes(data.type)) {
        controlsCommand(room, playerId, data, online);
      } else if (!gameCommand(room, playerId, data, Math.random, withBots(room, online))) {
        return;
      }
      partyStep(room, online);
      if (room.game && data.type !== 'chat') room.game.version = room.game.version ?? 0;
      this.planBot(room);
      await this.save(room);
      this.broadcast(room);
    } catch (error) {
      if (!(error instanceof InputError) && !(error instanceof RuleError)) throw error;
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'error', message: error.message }));
        if (!socket.deserializeAttachment()) socket.close(4001, 'Could not join the room.');
      }
    }
  }

  async save(room, online = this.onlinePlayers()) {
    this.rooms.record = room;
    await this.rooms.save([...online], Date.now(), room?.botAt ?? null);
  }

  async expireRoom(online = this.onlinePlayers()) {
    if (!this.rooms.retireIfEmpty([...online])) return false;
    for (const socket of this.ctx.getWebSockets()) socket.close(4004, 'This room has expired.');
    await this.save(null, online);
    return true;
  }

  alarm() { return this.rooms.run(() => this.handleAlarm()); }

  async handleAlarm() {
    if (await this.expireRoom()) return;
    const room = this.rooms.record;
    if (!room) return this.save(null);
    if (room.botAt && Date.now() >= room.botAt - 20) {
      room.botAt = null;
      let moved = false;
      if (this.onlinePlayers().size) {
        for (const seat of botsToMove(room)) {
          if (!botsToMove(room).some(entry => entry.id === seat.id)) continue;
          const command = botMove(room, seat.id);
          if (!command) continue;
          gameCommand(room, seat.id, command, Math.random);
          moved = true;
        }
      }
      if (moved) {
        partyStep(room, this.onlinePlayers());
        this.planBot(room);
        this.broadcast(room);
      }
    }
    await this.save(room);
  }

  /** Books the next bot move unless one is already booked. Bots only play while a person is connected. */
  planBot(room, closedSocket) {
    const due = botsToMove(room).length > 0 && this.onlinePlayers(closedSocket).size > 0;
    if (!due) room.botAt = null;
    else if (!room.botAt) room.botAt = Date.now() + BOT_DELAY[0] + Math.floor(Math.random() * (BOT_DELAY[1] - BOT_DELAY[0]));
  }

  onlinePlayers(closedSocket) {
    return new Set(this.ctx.getWebSockets().flatMap(socket => {
      const id = socket.deserializeAttachment();
      return id && socket !== closedSocket && socket.readyState === WebSocket.OPEN ? [id] : [];
    }));
  }

  webSocketClose(socket) { return this.rooms.run(() => this.handleWebSocketClose(socket)); }

  async handleWebSocketClose(socket) {
    if (!socket.deserializeAttachment()) return;
    const room = this.rooms.record;
    if (!room) return;
    const online = this.onlinePlayers(socket);
    resolveVote(room, online) || resolveRematch(room, online);
    this.planBot(room, socket);
    await this.save(room, online);
    this.broadcast(room, socket);
  }

  webSocketError(socket) {
    socket.close();
    return this.webSocketClose(socket);
  }

  broadcast(room, closedSocket) {
    if (!room) return;
    const connections = this.ctx.getWebSockets().flatMap(socket => {
      const id = socket.deserializeAttachment();
      return id && room.players.some(entry => entry.id === id) && socket !== closedSocket && socket.readyState === WebSocket.OPEN
        ? [{ socket, id }] : [];
    });
    const lobby = publicLobby(room, new Set(connections.map(({ id }) => id)));
    for (const { socket, id } of connections) {
      const game = room.game ? matchView(room.game, id) : undefined;
      socket.send(JSON.stringify({ type: 'room', self: id, ...lobby, game, controls: room.controls }));
    }
  }
}
