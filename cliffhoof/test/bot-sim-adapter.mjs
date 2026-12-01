// Presents a Cliffhoof room to shared/party/bot-sim.mjs, which expects the engine shape createRoom/join/act/botMoves/result.
//   node ../shared/party/bot-sim.mjs test/bot-sim-adapter.mjs 3 40
// The state is { room, players, phase } with `players` aliasing room.seats, so the sim sees each seat's bot level.
import { handle, partyRoom, result as roomResult, botMoves as seatMoves } from '../src/room-logic.js';

const wrap = (s, room) => { s.room = room; s.players = room.seats; s.phase = room.phase; return s; };
const ctx = (_room, token) => ({ token, now: 0, connected: () => true, skipAfterMs: 20_000, seed: Math.floor(Math.random() * 2 ** 32) });

export function createRoom(code, name, id) {
  return wrap({}, partyRoom(code, { m: 'sim', g: 'cliffhoof', r: [{ p: id, n: name }] }, 0));
}

export function join(s, name, id) {
  const room = structuredClone(s.room);
  room.seats.push({ id, token: crypto.randomUUID(), name, color: '#fff', disconnectedAt: null });
  wrap(s, room);
}

export function act(s, id, action) {
  const seat = s.room.seats.find((p) => p.id === id);
  const msg = action.type === 'start' ? { t: 'start' } : { t: 'act', action };
  const token = action.type === 'start' ? s.room.seats[s.room.hostSeat].token : seat.token;
  wrap(s, handle(s.room, msg, ctx(s.room, token)).room);
}

export const botMoves = (s, id, level, rng) => seatMoves(s.room, id, level, rng);
export const waitingOn = (s) => s.room.game && s.room.seats[s.room.game.turn].id;
export const result = (s) => roomResult(s.room);
