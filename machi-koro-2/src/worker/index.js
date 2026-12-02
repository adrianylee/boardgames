import { DurableObject } from 'cloudflare:workers';
import { gameCommand } from './game-commands.ts';
import { advanceResolution, playerStats, RuleError } from '../game/match.ts';
import { controlsCommand, postgameCommand, resolveRematch, resolveVote, syncControls } from './controls.ts';
import { matchView } from '../game/view.ts';
import { addBot, addChat, joinRoom, publicLobby, removeSeat } from './lobby.js';
import { botMove, botToMove } from '../game/bot.ts';
import { makeRoomPassword, verifyRoomPassword } from './password.ts';
import { PARTY_SEAT, partySeat, partyStep, reportResults, SeatError, seatTicket } from '../party.js';
import { localRequest } from '../../../shared/party/server.js';

const ROOM_LIFETIME = 30 * 24 * 60 * 60 * 1000;
import {
  displayName, InputError, json, parseMessage, randomRoomCode, requestMessage, ROOM_ID, tokenHash,
} from './protocol.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json({ ok: true });
    }

    const [, , resource, rawRoomId, extra] = url.pathname.split('/');
    const roomId = rawRoomId?.toLowerCase();
    const origin = request.headers.get('Origin');
    if (url.pathname.startsWith('/api/') && origin && origin !== url.origin) {
      return json({ error: 'Cross-origin access is forbidden.' }, 403);
    }

    if (url.pathname === PARTY_SEAT && request.method === 'POST') return partySeat(request, env);

    const isCreate = url.pathname === '/api/rooms' && request.method === 'POST';
    const isConnect = resource === 'rooms' && ROOM_ID.test(roomId) && extra === undefined && request.method === 'GET';
    if ((isCreate || isConnect) && request.headers.has('CF-Connecting-IP')) {
      const route = isCreate ? 'create' : 'connect';
      const key = `machikoro2:${route}:${request.headers.get('CF-Connecting-IP')}`;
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
    if (url.pathname.startsWith('/api/') && resource === 'rooms' && ROOM_ID.test(roomId) &&
        extra === undefined && request.method === 'GET') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return json({ error: 'WebSocket upgrade required.' }, 426);
      }
      return env.ROOMS.getByName(roomId).fetch(new Request(new URL('/socket', url), request));
    }
    return json({ error: 'Not found.' }, 404);
  },
};

export class Room extends DurableObject {
  authenticating = new WeakSet();

  async fetch(request) {
    const { pathname } = new URL(request.url);
    const storage = this.ctx.storage.kv;
    if (pathname === '/initialize' && request.method === 'POST') {
      try {
        const body = await requestMessage(request);
        const name = displayName(body.name);
        const hash = await tokenHash(body.token);
        const password = await makeRoomPassword(body.password);
        if (storage.get('room')) return json({ error: 'Room already exists.' }, 409);
        const room = { players: [], chat: [], game: null, password, lastActivity: Date.now() };
        joinRoom(room, hash, name);
        storage.put('room', room);
        await this.ctx.storage.setAlarm(room.lastActivity + ROOM_LIFETIME);
        return json({ ok: true }, 201);
      } catch (error) {
        if (!(error instanceof InputError)) throw error;
        return json({ error: error.message }, 400);
      }
    }

    if (pathname === '/party' && request.method === 'POST') {
      const { ticket, hash } = await request.json();
      try {
        const room = seatTicket(storage.get('room'), ticket, hash);
        this.save(room);
        await this.scheduleAlarm(room);
        return json({ ok: true });
      } catch (error) {
        if (!(error instanceof SeatError)) throw error;
        return json({ error: error.message }, error.status);
      }
    }

    if (!storage.get('room')) return json({ error: 'Room not found.' }, 404);
    if (this.ctx.getWebSockets().length >= 20) {
      return json({ error: 'Too many open connections.' }, 429);
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, localRequest(request) ? ['local'] : []);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket, message) {
    try {
      const data = parseMessage(message);
      const playerId = socket.deserializeAttachment();
      const storage = this.ctx.storage.kv;
      if (!playerId) {
        if (this.authenticating.has(socket)) return;
        this.authenticating.add(socket);
        if (data.type !== 'hello') throw new InputError('Connect to the room first.');
        const hash = await tokenHash(data.token);
        if (socket.readyState !== WebSocket.OPEN || socket.deserializeAttachment()) return;
        let room = storage.get('room');
        if (!room) throw new InputError('This room has expired.');
        if (room.password && !room.players.some(player => player.tokenHash === hash)) {
          const permitted = await verifyRoomPassword(room.password, data.password);
          if (socket.readyState !== WebSocket.OPEN || socket.deserializeAttachment()) return;
          if (!permitted) throw new InputError('Enter the room password to join.');
          room = storage.get('room');
          if (!room) throw new InputError('This room has expired.');
        }
        if (room.party && !room.players.some(player => player.tokenHash === hash)) {
          throw new InputError('This table belongs to a lobby. Ask the host for the lobby link.');
        }
        if (!this.ctx.getTags(socket).includes('local') && !room.players.some(player => player.tokenHash === hash)) {
          throw new InputError('Play this game from the hub lobby.');
        }
        const { player, joined } = joinRoom(room, hash, data.name);
        socket.serializeAttachment(player.id);
        const started = partyStep(room, this.onlinePlayers(), this.resolutionDelay());
        const botAt = room.botAt;
        this.planBot(room);
        if (joined || started || room.botAt !== botAt) this.save(room);
        await this.scheduleAlarm(room);
        this.broadcast(room);
        await reportResults(storage, this.env);
        return;
      }

      const room = storage.get('room');
      if (!room) throw new InputError('This room has expired.');
      if (!room.players.some(player => player.id === playerId)) throw new InputError('This seat is no longer in the room.');
      const online = this.onlinePlayers();
      if (data.type === 'remove') {
        removeSeat(room, playerId, data.playerId);
        for (const connection of this.ctx.getWebSockets()) {
          if (connection.deserializeAttachment() === data.playerId) connection.close(4003, 'The host removed your seat.');
        }
      } else if (data.type === 'addBot') {
        addBot(room, playerId, data.level);
      } else if (data.type === 'chat') {
        addChat(room, playerId, data.text, Date.now());
        if (room.game && room.game.phase !== 'finished') playerStats(room.game, playerId).chats++;
      } else if (data.type === 'rematch' || data.type === 'congratulate') {
        postgameCommand(room, playerId, data, online);
      } else if (data.type === 'nudge' || data.type === 'vote-start' || data.type === 'vote-cast') {
        controlsCommand(room, playerId, data, online);
      } else if (!gameCommand(room, playerId, data, Math.random, this.resolutionDelay(), online)) {
        return;
      }
      partyStep(room, online, this.resolutionDelay());
      syncControls(room);
      this.planBot(room);
      this.save(room);
      await this.scheduleAlarm(room);
      this.broadcast(room);
      await reportResults(storage, this.env);
    } catch (error) {
      if (!(error instanceof InputError) && !(error instanceof RuleError)) throw error;
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'error', message: error.message }));
        if (!socket.deserializeAttachment()) socket.close(4001, 'Could not join the room.');
      }
    }
  }

  save(room) {
    room.lastActivity = Date.now();
    this.ctx.storage.kv.put('room', room);
  }

  resolutionDelay() {
    return this.env.FAST_TEST_RESOLUTION === '1' ? 20 : 500;
  }

  scheduleAlarm(room) {
    return this.ctx.storage.setAlarm(Math.min(
      room.lastActivity + ROOM_LIFETIME, room.game?.phase === 'resolve' ? room.game.resolution.at : Infinity,
      room.botAt ?? Infinity,
    ));
  }

  // Bots wait while nobody is watching, and pause 0.7 to 1.5 seconds so people can follow each move.
  planBot(room) {
    if (!room.game || botToMove(room.game) === null || this.onlinePlayers().size === 0) room.botAt = null;
    else room.botAt ??= Date.now() + 700 + Math.floor(Math.random() * 800);
  }

  botTurn(room) {
    const game = room.game;
    const seat = game && botToMove(game);
    if (seat === null || seat === undefined) return false;
    const online = this.onlinePlayers();
    if (online.size === 0) return false;
    try {
      const action = botMove(game, seat);
      gameCommand(room, game.players[seat].id, { ...action, version: game.version }, Math.random, this.resolutionDelay(), online);
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
      console.error('Bot move rejected:', error.message);
      return false;
    }
    syncControls(room);
    return true;
  }

  async alarm() {
    const room = this.ctx.storage.kv.get('room');
    if (!room) return;
    if (room.lastActivity + ROOM_LIFETIME <= Date.now()) {
      this.ctx.storage.kv.delete('room');
      for (const socket of this.ctx.getWebSockets()) socket.close(4004, 'This room has expired.');
      return;
    }
    let changed = !!room.game && advanceResolution(room.game, this.resolutionDelay());
    if (room.botAt && Date.now() >= room.botAt - 20) {
      room.botAt = null;
      if (this.botTurn(room)) {
        changed = true;
        room.lastActivity = Date.now();
        partyStep(room, this.onlinePlayers(), this.resolutionDelay());
      }
    }
    this.planBot(room);
    if (changed) this.broadcast(room);
    this.ctx.storage.kv.put('room', room);
    await this.scheduleAlarm(room);
    await reportResults(this.ctx.storage.kv, this.env);
  }

  onlinePlayers(closedSocket) {
    return new Set(this.ctx.getWebSockets().flatMap(socket => {
      const id = socket.deserializeAttachment();
      return id && socket !== closedSocket && socket.readyState === WebSocket.OPEN ? [id] : [];
    }));
  }

  async webSocketClose(socket) {
    if (!socket.deserializeAttachment()) return;
    const room = this.ctx.storage.kv.get('room');
    if (!room) return;
    const online = this.onlinePlayers(socket);
    if (online.size === 0 && room.botAt) {
      room.botAt = null;
      this.ctx.storage.kv.put('room', room);
    }
    if (resolveVote(room, online) || resolveRematch(room, online)) {
      this.planBot(room);
      this.save(room);
      await this.scheduleAlarm(room);
    }
    this.broadcast(room, socket);
  }

  broadcast(room, closedSocket) {
    if (!room) return;
    const connections = this.ctx.getWebSockets().flatMap(socket => {
      const id = socket.deserializeAttachment();
      return id && room.players.some(player => player.id === id) && socket !== closedSocket && socket.readyState === WebSocket.OPEN
        ? [{ socket, id }]
        : [];
    });
    const lobby = publicLobby(room, new Set(connections.map(({ id }) => id)));
    const views = new Map();
    for (const { socket, id } of connections) {
      if (room.game && !views.has(id)) views.set(id, matchView(room.game, room.players, id));
      socket.send(JSON.stringify({ type: 'room', self: id, ...lobby, game: views.get(id), controls: room.controls }));
    }
  }
}
