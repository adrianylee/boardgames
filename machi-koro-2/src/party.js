// Party lobby glue for this table (shared/party/README.md): seats a room from a hub ticket, starts it on the lobby's
// single Start and reports each finished match to the hub.
import { verify, seatRoom, autoStart, trackResult, flushResults } from '../../shared/party/server.js';
import { addBot } from '../../shared/party/bots.js';
import { result } from './game/match.ts';
import { gameCommand } from './worker/game-commands.ts';
import { SEAT_LIMIT } from './worker/lobby.js';
import { json, ROOM_ID, tokenHash } from './worker/protocol.js';

export const PARTY_SEAT = '/api/party/seat';

export class SeatError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// The same ticket always yields the same credential, so a reloaded lobby page resumes its seat.
async function seatToken(secret, ticket) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(`seat:${ticket.m}:${ticket.you}`));
  return Array.from(new Uint8Array(mac), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function partySeat(request, env) {
  let ticket;
  try {
    ticket = await verify(env.PARTY_SECRET, (await request.json()).token);
  } catch (error) {
    return json({ error: error instanceof SyntaxError ? 'Invalid ticket.' : error.message }, 403);
  }
  const code = String(ticket.c).toLowerCase();
  if (!ROOM_ID.test(code)) return json({ error: 'Invalid ticket.' }, 400);
  const token = await seatToken(env.PARTY_SECRET, ticket);
  const seated = await env.ROOMS.getByName(code).fetch(new Request(new URL('/party', request.url), {
    method: 'POST', body: JSON.stringify({ ticket, hash: await tokenHash(token) }),
  }));
  return seated.ok ? json({ code, token }) : seated;
}

const seat = (name, id, color) => ({ id, name: String(name ?? '').trim().slice(0, 32) || 'Player', tokenHash: null, color });

/** Returns the room this ticket seats, built from the roster the first time, with the ticket holder's credential set. */
export function seatTicket(room, ticket, hash) {
  if (!room) {
    if (ticket.r.length + (ticket.b ?? 0) > SEAT_LIMIT) throw new SeatError(`This game seats up to ${SEAT_LIMIT} players.`, 400);
    const join = (table, name, id) => table.players.push(seat(name, id, table.players.length));
    room = seatRoom(ticket, {
      createRoom: (_code, name, id) => ({ players: [seat(name, id, 0)], chat: [], game: null, password: null }),
      join,
      // The lobby's bots sit down like everyone else and play from the room's alarm (worker/index.js).
      addBot: table => addBot(table, join, ticket.bl),
    });
    room.party = { m: ticket.m, g: ticket.g, auto: ticket.a !== false, seq: 0, reported: false, outbox: [] };
  }
  if (room.party?.m !== ticket.m) throw new SeatError('That room code is busy. Return to the lobby and start again.', 409);
  const player = room.players.find(candidate => candidate.id === ticket.you);
  if (!player) throw new SeatError('You are not seated in this game.', 403);
  player.tokenHash = hash;
  return room;
}

/** Call after every room change. Returns true when the lobby's Start began a game. */
export function partyStep(room, online, delay) {
  if (!room.party) return false;
  const state = { ...room, phase: room.game ? 'game' : 'lobby', host: room.players[0].id };
  const record = { party: room.party, state };
  autoStart(record, [...online], (next, host, action) => gameCommand(next, host, action, Math.random, delay, online));
  const started = record.state !== state;
  if (started) {
    room.game = record.state.game;
    room.players = record.state.players;
  }
  trackResult({ party: room.party, state: room.game }, game => game && result(game));
  return started;
}

/** Sends queued reports. Other messages may save the room while a report is in flight, so only the delivered entries are removed from the stored room. */
export async function reportResults(storage, env) {
  const queued = storage.get('room')?.party?.outbox ?? [];
  if (!queued.length) return;
  const record = { party: { outbox: [...queued] } };
  await flushResults(record, env);
  const delivered = new Set(queued.filter(report => !record.party.outbox.includes(report)).map(report => report.seq));
  const room = storage.get('room');
  if (!delivered.size || !room?.party) return;
  room.party.outbox = room.party.outbox.filter(report => !delivered.has(report.seq));
  storage.put('room', room);
}
