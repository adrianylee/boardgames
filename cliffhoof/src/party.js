import { verify, autoStart, trackResult, flushResults } from '../../shared/party/server.js';
import { CODE_ALPHABET, CODE_LENGTH, isBot, result } from './room-logic.js';

export { flushResults };

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-type': 'application/json' } });

// Lobby tickets carry a 4-letter code, but this table's codes are 5 characters of its own alphabet (the client and the
// routes check them), so the table code is derived from the match id. Every ticket of one match names the same table.
async function tableCode(match) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`cliffhoof:${match}`)));
  return [...bytes.slice(0, CODE_LENGTH)].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/** POST /api/party/seat: redeems a lobby ticket for this player's seat token, building the table on first use. */
export async function partySeat(request, env) {
  let ticket;
  try {
    ticket = await verify(env.PARTY_SECRET, (await request.json()).token);
  } catch (err) {
    return json(403, { error: /ticket/i.test(err?.message) ? err.message : 'Invalid ticket.' });
  }
  const code = await tableCode(ticket.m);
  const seat = await env.ROOMS.get(env.ROOMS.idFromName(code)).party(code, ticket);
  return seat.error ? json(seat.status, { error: seat.error }) : json(200, seat);
}

/**
 * Runs on every commit of a lobby table. Once every roster seat is connected, the lobby's Start presses this table's
 * Start (start() returns the started room), and a finished game queues its Result for the hub.
 */
export function partyCommit(room, online, start) {
  const view = { party: room.party, state: { phase: room.phase, host: room.hostSeat, players: room.seats.map((s) => ({ id: s.id, bot: isBot(s) })) } };
  autoStart(view, online, () => {
    room = start();
  });
  trackResult({ state: room, party: room.party }, result);
  return room;
}
