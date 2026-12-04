import { DurableObject } from 'cloudflare:workers';
import { ROOM_CODE, cleanName, newToken, randomCode, tokenHash } from './identity.mjs';
import { GameError, addPlayer, applyAction, expirePhase, newRoom, roomView, updatePresence } from '../game/room.mjs';
import { deckSummary, dependencies } from './game-data.mjs';
import { POWERUPS, arenaFrame, parseInput, queueInput, tick } from '../game/arena.mjs';
import { PARTY_SEAT, partySeat, partyStep, reportResults, seatTicket } from '../party.mjs';
import { localRequest } from '../../../shared/party/server.js';

const TICK_MS = 50;
const ARENA_SAVE_MS = 2_000;
const INPUT_BURST = 60;
const INPUTS_PER_SECOND = 40;
const MAX_BODY = 4_096;
import { roomExpiry, scheduleRoomAlarm } from "../../../shared/party/idle-room.js";
const WS_PROTOCOL = 'wits.v1';
const ROOM_KEY = 'room';

/**
 * Test only: the e2e suite starts `wrangler dev --var ARENA_TEST_POWERUPS:<spec>` to replace the random power-ups.
 * The spec is a comma list of `kind/slot/rise`: that kind, `rise` units above the home of every bettor's worker
 * `slot`. Production never sets the variable.
 */
function seedPowerups(arena, spec) {
  arena.seeded = true;
  arena.powerups = [];
  for (const entry of spec.split(',')) {
    const [kind, slot, rise] = entry.split('/');
    if (!(kind in POWERUPS)) continue;
    for (const worker of Object.values(arena.workers).filter((candidate) => candidate.slot === Number(slot))) {
      arena.powerups.push({ id: arena.nextId++, kind, x: worker.home.x, y: worker.home.y - Number(rise) });
    }
  }
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

function failure(message, status) {
  return json({ error: message }, status);
}

function safeError(error) {
  if (error instanceof GameError) return failure(error.message, error.status);
  console.error('Room operation failed', error?.name);
  return failure('Something went wrong at the table. Please try again.', 500);
}

async function readJson(request) {
  if (!request.body) throw new GameError('Missing request body.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let raw = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY) {
        await reader.cancel();
        throw new GameError('Request is too large.', 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    return JSON.parse(raw);
  } catch (error) {
    if (error instanceof GameError) throw error;
    throw new GameError('Invalid request.');
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return failure('Cross-site requests are not accepted.', 403);

    if (request.method === 'GET' && url.pathname === '/api/deck') return json(deckSummary);
    if (request.method === 'POST' && url.pathname === PARTY_SEAT) return partySeat(request, env);

    if (request.method === 'POST' && (url.pathname === '/api/rooms' || /^\/api\/rooms\/[A-Z]{4}\/join$/.test(url.pathname))) {
      if (!localRequest(request)) return failure('Play this game from the hub lobby.', 403);
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      if (env.ENTRY_LIMIT && !(await env.ENTRY_LIMIT.limit({ key: ip })).success) {
        return failure('Too many attempts. Try again in a minute.', 429);
      }
      let body;
      try { body = await readJson(request); } catch (error) { return safeError(error); }
      const isCreate = url.pathname === '/api/rooms';
      const attempts = isCreate ? 10 : 1;
      for (let i = 0; i < attempts; i += 1) {
        const code = isCreate ? randomCode() : url.pathname.split('/')[3];
        const room = env.ROOMS.getByName(code);
        const response = await room.fetch('https://room.internal/' + (isCreate ? 'create' : 'join'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: body?.name, color: body?.color, code }),
        });
        if (!isCreate || response.status !== 412) return response;
      }
      return failure('Could not allocate a room code. Try again.', 503);
    }
    const [, api, rooms, code, route, ...extra] = url.pathname.split('/');
    if (request.method === 'GET' && api === 'api' && rooms === 'rooms' && ROOM_CODE.test(code) && !extra.length) {
      const room = env.ROOMS.getByName(code);
      if (route === undefined) return room.fetch('https://room.internal/info');
      if (route === 'live') return room.fetch(new Request('https://room.internal/live', request));
    }
    return failure('That room link does not exist.', 404);
  },
};

export class Room extends DurableObject {
  // While PVP betting runs, the arena lives here in memory and storage holds a recent copy of it.
  live = null;
  timer = null;
  revivedAt = 0;

  get state() {
    const room = this.ctx.storage.kv.get(ROOM_KEY);
    if (this.live && room?.phase === 'bet' && room.arena?.round === this.live.arena.round) room.arena = this.live.arena;
    return room;
  }

  // Runs the arena only while a PVP betting phase has someone connected to watch it.
  syncLoop(room) {
    if (room?.phase !== 'bet' || !room.arena || !this.online().size) {
      clearInterval(this.timer);
      this.timer = this.live = null;
      return;
    }
    if (this.live?.arena !== room.arena) {
      if (this.env.ARENA_TEST_POWERUPS && !room.arena.seeded) seedPowerups(room.arena, this.env.ARENA_TEST_POWERUPS);
      this.live = { arena: room.arena, inputs: {}, buckets: new Map(), at: Date.now(), saved: Date.now() };
    }
    this.live.deadline = room.deadline;
    this.timer ??= setInterval(() => this.step().catch((error) => console.error('Arena step failed', error?.name)), TICK_MS);
  }

  async step() {
    const live = this.live;
    const now = Date.now();
    if (!live) return;
    if (now >= live.deadline) {
      clearInterval(this.timer);
      this.timer = null;
      await this.expire(this.state, now);
      return;
    }
    tick(live.arena, live.inputs, Math.min(now - live.at, 1_000), now);
    live.inputs = {};
    live.at = now;
    const frame = JSON.stringify({ type: 'arena', frame: arenaFrame(live.arena, now, live.arena.events) });
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(frame); } catch { /* The client will reconnect. */ }
    }
    if (now - live.saved >= ARENA_SAVE_MS) {
      live.saved = now;
      this.ctx.storage.kv.put(ROOM_KEY, this.state);
    }
  }

  arenaInput(id, raw) {
    const now = Date.now();
    // After a restart mid-round the first input picks the arena back up from storage.
    if (!this.live && now - this.revivedAt >= 1_000) {
      this.revivedAt = now;
      this.syncLoop(this.state);
    }
    const live = this.live;
    if (!live || !(id in live.arena.players)) return;
    const bucket = live.buckets.get(id) ?? { tokens: INPUT_BURST, at: now };
    bucket.tokens = Math.min(INPUT_BURST, bucket.tokens + (now - bucket.at) * INPUTS_PER_SECOND / 1_000) - 1;
    bucket.at = now;
    live.buckets.set(id, bucket);
    if (bucket.tokens < 0) {
      bucket.tokens = 0;
      return;
    }
    const input = parseInput(raw);
    if (input) queueInput(live.inputs, id, input);
  }

  async expire(room, now) {
    if (!room) return false;
    const expiresAt = roomExpiry(room, [...this.online()], now);
    if (expiresAt !== null && now >= expiresAt) {
      this.syncLoop(null);
      this.ctx.storage.kv.delete(ROOM_KEY);
      for (const ws of this.ctx.getWebSockets()) ws.close(1008, 'Room expired');
      return true;
    }
    if (expirePhase(room, now, dependencies, this.online())) {
      await this.save(room);
      this.broadcast(room);
    }
    return false;
  }

  async save(room) {
    partyStep(room, this.online(), Date.now(), dependencies);
    const expiresAt = roomExpiry(room, [...this.online()]);
    this.ctx.storage.kv.put(ROOM_KEY, room);
    await scheduleRoomAlarm(this.ctx.storage, expiresAt, room.deadline ?? null);
    this.syncLoop(room);
    // Not awaited: the table should not wait on the hub before it hears the final scores.
    this.ctx.waitUntil(reportResults(this.ctx.storage.kv, ROOM_KEY, this.env));
  }

  online() {
    return new Set(this.ctx.getWebSockets().filter((ws) => ws.readyState === 1).map((ws) => ws.deserializeAttachment()?.id).filter(Boolean));
  }

  send(ws, payload) {
    try { ws.send(JSON.stringify(payload)); } catch { /* The client will reconnect. */ }
  }

  broadcast(room) {
    const online = this.online();
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const player = room.players.find((p) => p.id === ws.deserializeAttachment()?.id);
      if (player && !player.left) this.send(ws, { type: 'state', state: roomView(room, player, dependencies, online, now) });
    }
  }

  async fetch(request) {
    try {
      const path = new URL(request.url).pathname;
      if (path === '/live') return await this.connect(request);
      if (path === '/info') {
        const room = this.state;
        if (!room || await this.expire(room, Date.now())) return failure('Room not found.', 404);
        return json({ phase: room.phase, takenColors: room.players.filter((p) => !p.left).map((p) => p.color) });
      }
      if (path === '/party') {
        const { ticket, auth } = await request.json();
        const now = Date.now();
        const stored = this.state;
        const room = seatTicket(stored && !await this.expire(stored, now) ? this.state : null, ticket, auth, now, dependencies);
        await this.save(room);
        this.broadcast(room);
        return json({ ok: true });
      }
      if (path !== '/create' && path !== '/join') return failure('Unknown request.', 404);
      const { name, color, code } = await request.json();
      const token = newToken();
      const auth = await tokenHash(token);
      let room = this.state;
      const now = Date.now();
      if (room && await this.expire(room, now)) room = null;
      else room = this.state;
      if (path === '/create') {
        if (room) return failure('Room code in use.', 412);
        room = newRoom(code, now);
      } else if (!room) {
        return failure('Room not found.', 404);
      } else if (room.party) {
        return failure('This table belongs to a lobby. Ask the host for the lobby link.', 403);
      }
      const id = crypto.randomUUID();
      addPlayer(room, { id, auth, name: cleanName(name), color }, now);
      await this.save(room);
      this.broadcast(room);
      return json({ code, token }, 201);
    } catch (error) {
      return safeError(error);
    }
  }

  async connect(request) {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return failure('WebSocket required.', 426);
    const protocols = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((x) => x.trim());
    const token = protocols.find((x) => x.startsWith('seat.'))?.slice(5);
    const hash = protocols.includes(WS_PROTOCOL) ? await tokenHash(token) : null;
    const room = this.state;
    const now = Date.now();
    if (!room || await this.expire(room, now)) return failure('Room not found.', 404);
    const latest = this.state;
    const player = hash && latest.players.find((p) => !p.left && p.auth === hash);
    if (!player) return failure('This seat is no longer active.', 401);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    for (const previous of this.ctx.getWebSockets()) {
      if (previous.deserializeAttachment()?.id === player.id) previous.close(4001, 'Seat opened elsewhere');
    }
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id: player.id });
    const present = updatePresence(latest, this.online(), now, dependencies);
    if (partyStep(latest, this.online(), now, dependencies) || present || latest.emptyAt != null) await this.save(latest);
    else this.syncLoop(latest);
    this.broadcast(latest);
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': WS_PROTOCOL } });
  }

  async webSocketMessage(ws, message) {
    const id = ws.deserializeAttachment()?.id;
    if (!id || typeof message !== 'string' || new TextEncoder().encode(message).length > MAX_BODY) {
      ws.close(1008, 'Invalid message');
      return;
    }
    let requestId = null;
    try {
      let packet;
      try { packet = JSON.parse(message); } catch { throw new GameError('Invalid message.'); }
      if (packet?.arena !== undefined) {
        this.arenaInput(id, packet.arena);
        return;
      }
      if (!Number.isSafeInteger(packet?.id) || packet.id < 1) throw new GameError('Invalid request identifier.');
      requestId = packet.id;
      const now = Date.now();
      const initial = this.state;
      if (!initial || await this.expire(initial, now)) throw new GameError('Room expired.', 410);
      const room = this.state;
      const player = room.players.find((p) => p.id === id && !p.left);
      applyAction(room, player, packet.action, Date.now(), dependencies, this.online());
      await this.save(room);
      if (packet.action.type !== 'guessDraft') this.broadcast(room);
      this.send(ws, { type: 'ack', id: requestId });
      if (player.left) ws.close(1000, 'Left room');
    } catch (error) {
      if (!(error instanceof GameError)) console.error('Table action failed', error?.name);
      this.send(ws, {
        type: 'error', id: requestId,
        message: error instanceof GameError ? error.message : 'The table could not apply that action. Try again.',
      });
    }
  }

  async webSocketClose(ws) {
    try { ws.close(1000); } catch { /* Already closed. */ }
    const room = this.state;
    if (room) {
      const online = this.online();
      const id = ws.deserializeAttachment()?.id;
      if (this.live && !online.has(id)) queueInput(this.live.inputs, id, { dir: { x: 0, y: 0 } });
      if (updatePresence(room, online, Date.now(), dependencies) || !online.size) await this.save(room);
      this.broadcast(room);
    }
  }

  webSocketError(ws) {
    return this.webSocketClose(ws);
  }

  async alarm() {
    const room = this.state;
    if (room && !await this.expire(room, Date.now())) {
      const latest = this.state;
      await this.save(latest);
    }
  }
}
