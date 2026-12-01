// Playing from a hub party lobby (shared/party/README.md). The hub's ticket names the people at the table; they are
// seated before anyone connects, each with a resume token their lobby page hands to the client, and the table's
// finished game is reported once as the hub's standard Result.
import { cleanName, parseClientMessage, randomRoomCode } from './net/protocol.js';
import { verify, seatLate, trackResult, flushResults } from '../../shared/party/server.js';

/** Leaderboards keep each game apart; variants (Devil, Traditional) are house rules of the same game. */
export const MODE_SLUGS = Object.freeze({ deck: 'cards', dice: 'dice', auction: 'gilded-bid' });

/**
 * Seats every roster entry as an offline person, the first as host, and returns the roster id by seat. A seat is
 * reclaimed by its resume token, exactly like a reconnect.
 */
export function seatRoster(room, roster) {
  if (roster.length > room.seats.length) throw new Error(`Last Call seats at most ${room.seats.length} players.`);
  const ids = Array(room.seats.length).fill(null);
  for (const p of roster) {
    const s = room.openSeat();
    room.seats[s] = { kind: 'human', name: cleanName(p.n) || `Player ${s + 1}`, clientId: null, resumeToken: room.mint(), connected: false, ready: false, left: false };
    room.host ??= s;
    ids[s] = p.p;
  }
  return ids;
}

/**
 * Seats a lobby member who arrives while the table is still in setup: offline like the roster, with a resume token,
 * recording who holds the seat in `ids`. A table with no empty seat is full, since bots count as seated.
 */
export function seatLatecomer(room, ids, name, id) {
  if (!room.seats.some((x) => x.kind === 'empty')) throw new Error('This table is full.');
  const s = room.openSeat();
  room.seats[s] = { kind: 'human', name: cleanName(name) || `Player ${s + 1}`, clientId: null, resumeToken: room.mint(), connected: false, ready: false, left: false };
  ids[s] = id;
  room.broadcastLobby();
}

/** The same limit on a saved table, which is what the hub is told about. */
const hasEmptySeat = (saved) => {
  if (!saved.seats.some((x) => x.kind === 'empty')) throw new Error('This table is full.');
};

/** Seats `ticket.you` at a table still in setup. Returns null when seated, otherwise why not. */
export const seatLateTicket = (room, party, ticket) => seatLate({ party, state: room }, ticket, { join: (table, name, id) => seatLatecomer(table, party.ids, name, id) });

/**
 * The hub Result for a saved Room plus the roster id by seat (`ids`), or null until a game has finished. Uses the
 * `over` message the Room already built: in Cards and Dice the last one standing wins and everyone else shares
 * second; in the Gilded Bid the engine's places stand and the cast out share last. Bots get ids off the roster.
 */
export function result(state) {
  if (state.phase !== 'finished' || !state.result) return null;
  const seats = state.result.seats.map((x, s) => ({ ...x, s })).filter((x) => x.kind !== 'empty');
  const id = (x) => (x.kind === 'human' ? state.ids?.[x.s] ?? `seat:${x.s}` : `bot:${x.s}`);
  const auction = state.options.mode === 'auction';
  const place = (x) => (auction ? x.place ?? seats.length : x.s === state.result.winner ? 1 : 2);
  return { kind: 'versus', mode: MODE_SLUGS[state.options.mode] ?? state.options.mode, sides: seats.map((x) => ({ players: [id(x)], place: place(x) })) };
}


/**
 * The hub lobby's settings (ticket.o, declared in party.json) set the way the host's own lobby screen would, so the
 * table's checks still run. The table size never drops below the people and bots already seated, or the mode's minimum.
 */
export function configure(room, o) {
  const mode = ['deck', 'dice', 'auction'].includes(o.mode) ? o.mode : room.options.mode;
  const variant = o[`variant_${mode}`];
  room.setOptions({ mode, ...(variant ? { variant } : {}), turnSeconds: o.turnSeconds ?? room.options.turnSeconds, players: Math.max(o.players ?? room.options.players, room.seated(), room.engines[mode].minPlayers ?? 2) });
}

/**
 * The lobby's Start is the only Start: once every person on the roster has the table open, everyone is marked ready
 * and the table deals by itself. Returns true when it dealt.
 */
export function autoStart(room, party) {
  if (!party?.auto || room.phase !== 'lobby') return false;
  const people = room.seats.filter((x) => x.kind === 'human' && !x.left);
  if (!people.length || !people.every((x) => x.connected)) return false;
  room.seats = room.seats.map((x) => (x.kind === 'human' ? { ...x, ready: true } : x));
  try { room.start(); } catch { return false; }
  return true;
}

/** A Last Call table code for a hub match: the hub's codes use letters Last Call leaves out, so derive one. */
export async function tableCode(match, attempt) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${match}:${attempt}`)));
  let k = 0;
  return randomRoomCode((n) => bytes[k++] % n);
}

/** POST /api/party/seat: redeems a hub ticket for the seat its holder was given, as { code, token }. */
export async function partySeat(request, env) {
  try {
    const ticket = await verify(env.PARTY_SECRET, (await request.json()).token);
    for (let i = 0; i < 8; i++) {
      const code = await tableCode(ticket.m, i);
      const seat = await env.ROOMS.getByName(code).seatParty(ticket, code);
      if (seat) return Response.json(seat, { status: seat.error ? 403 : 200, headers: { 'cache-control': 'no-store' } });
    }
    return Response.json({ error: 'No free table. Return to the lobby and start again.' }, { status: 503 });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

/** A lobby's table seats only its roster: a hello that reclaims no seat is a stranger. */
export function isStranger(room, clientId, raw) {
  if (room.seatOf(clientId) != null) return false;
  const { msg } = parseClientMessage(raw);
  return msg?.type === 'hello' && !room.seats.some((x) => x.kind === 'human' && !x.left && x.resumeToken === msg.resumeToken);
}

/** Queues the finished game's Result and delivers it through the hub's service binding (shared/party/server.js). */
export function track(party, saved) {
  trackResult({ state: { ...saved, ids: party.ids }, party }, result, { join: hasEmptySeat });
}
export const flush = (party, env) => flushResults({ party }, env);
