// Party lobby glue for this table (shared/party/README.md): seats a room from a hub ticket, starts it on the lobby's
// single Start and reports each finished game to the hub.
import { verify, seatRoom, seatLate, autoStart, trackResult, flushResults } from '../../shared/party/server.js';
import { BET_SECONDS } from './game/rules.mjs';
import { CATEGORY_WEIGHTS, DIFFICULTY_WEIGHTS } from './game/deck.mjs';
import { COLOR_COUNT, DEFAULT_SETTINGS, GameError, MAX_PLAYERS, addPlayer, applyAction, newRoom, result } from './game/room.mjs';
import { ROOM_CODE, cleanName, tokenHash } from './worker/identity.mjs';

export const PARTY_SEAT = '/api/party/seat';

const DEFAULT_ROUNDS = DEFAULT_SETTINGS.rounds;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

// The same ticket always yields the same credential, so a reloaded lobby page resumes its seat.
async function seatToken(secret, ticket) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(`seat:${ticket.m}:${ticket.you}`));
  return Array.from(new Uint8Array(mac), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function partySeat(request, env) {
  let ticket;
  try {
    ticket = await verify(env.PARTY_SECRET, (await request.json()).token);
  } catch (error) {
    return json({ error: error instanceof SyntaxError ? 'Invalid ticket.' : error.message }, 403);
  }
  const code = String(ticket.c).toUpperCase();
  if (!ROOM_CODE.test(code)) return json({ error: 'Invalid ticket.' }, 400);
  const token = await seatToken(env.PARTY_SECRET, ticket);
  const seated = await env.ROOMS.getByName(code).fetch('https://room.internal/party', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket, auth: await tokenHash(token) }),
  });
  return seated.ok ? json({ code, token }) : seated;
}

// The table needs a short, unique name for every seat, which the hub does not promise.
function seatPlayer(room, name, id, now) {
  const base = cleanName([...String(name ?? '')].slice(0, 20).join('')) ?? 'Player';
  const taken = (candidate) => room.players.some((p) => p.name.toLocaleLowerCase() === candidate.toLocaleLowerCase());
  let unique = base;
  for (let n = 2; taken(unique); n += 1) unique = `${base} ${n}`;
  addPlayer(room, { id, auth: null, name: unique }, now);
  return room;
}

const mix = (defaults, options, prefix, name) => Object.fromEntries(Object.keys(defaults).map((key) => [key, options[prefix + name(key)] ?? defaults[key]]));

// Applies the hub lobby's settings and chip colours through the table's own settings action, so its validation runs.
export function configureRoom(room, options, roster, now, deps) {
  const settings = {
    rounds: options.rounds ?? DEFAULT_ROUNDS, autoRounds: options.autoRounds !== false, guessSeconds: options.guessSeconds ?? DEFAULT_SETTINGS.guessSeconds,
    pvp: options.pvp === true, questionChoices: options.questionChoices ?? DEFAULT_SETTINGS.questionChoices,
    betSeconds: (options.pvp === true ? options.pvpBetSeconds : options.betSeconds) ?? BET_SECONDS[options.pvp === true ? 'pvp' : 'classic'],
    categories: mix(CATEGORY_WEIGHTS, options, 'cat', (key) => key), difficulties: mix(DIFFICULTY_WEIGHTS, options, 'diff', (key) => key[0].toUpperCase() + key.slice(1)),
  };
  const host = room.players.find((p) => p.id === room.hostId);
  try {
    applyAction(room, host, { type: 'settings', settings }, now, deps);
  } catch (error) {
    if (!(error instanceof GameError)) throw error;
    // A mix with every weight at zero (or no matching question) must not stop the table opening.
    applyAction(room, host, { type: 'settings', settings: { ...settings, categories: undefined, difficulties: undefined } }, now, deps);
  }
  const picked = new Map(roster.filter((r) => Number.isInteger(r.c?.color)).map((r) => [r.p, r.c.color]));
  for (const player of room.players) if (picked.has(player.id)) player.color = picked.get(player.id);
  for (const player of room.players) {
    if (picked.has(player.id) || !room.players.some((other) => other !== player && other.color === player.color && picked.has(other.id))) continue;
    player.color = Array.from({ length: COLOR_COUNT }, (_, index) => index).find((index) => !room.players.some((other) => other !== player && other.color === index));
  }
}

/** Returns the room this ticket seats, built from the roster the first time, with the ticket holder's credential set. */
export function seatTicket(room, ticket, auth, now, deps = {}) {
  if (!room) {
    if (ticket.r.length > MAX_PLAYERS) throw new GameError(`This game seats up to ${MAX_PLAYERS} players.`);
    room = seatRoom(ticket, {
      createRoom: (code, name, id) => seatPlayer(newRoom(code.toUpperCase(), now), name, id, now),
      join: (table, name, id) => seatPlayer(table, name, id, now),
      configure: (table, options, roster) => configureRoom(table, options, roster, now, deps),
    });
    room.party = { m: ticket.m, g: ticket.g, auto: ticket.a !== false, seq: 0, reported: false, outbox: [] };
  }
  if (room.party?.m !== ticket.m) throw new GameError('That room code is busy. Return to the lobby and start again.', 409);
  if (!room.players.some((p) => p.id === ticket.you && !p.left)) {
    const no = seatLate({ party: room.party, state: room }, ticket, { join: (table, name, id) => seatPlayer(table, name, id, now) });
    if (no) throw new GameError(no, 403);
    const color = ticket.r.find((r) => r.p === ticket.you)?.c?.color;
    const mine = room.players.at(-1);
    if (Number.isInteger(color) && !room.players.some((p) => !p.left && p.color === color)) mine.color = color;
  }
  const player = room.players.find((p) => p.id === ticket.you && !p.left);
  player.auth = auth;
  return room;
}

const progress = (party) => `${party.reported}:${party.seq}:${party.outbox.length}`;

/** Call after every room change. Returns true when it started a game or queued a report, so the caller saves. */
export function partyStep(room, online, now, deps) {
  if (!room.party) return false;
  const before = progress(room.party);
  const record = { party: room.party, state: room };
  autoStart(record, [...online], (next, _host, action) =>
    applyAction(next, next.players.find((p) => p.id === next.hostId), action, now, deps, online));
  const started = record.state !== room;
  // autoStart works on a copy; callers keep broadcasting this room object.
  if (started) Object.assign(room, record.state);
  trackResult({ party: room.party, state: room }, result, { join: (table, name, id) => seatPlayer(table, name, id, now) });
  return started || progress(room.party) !== before;
}

/** Sends queued reports. Other messages may save the room while a report is in flight, so only the delivered entries are removed from the stored room. */
export async function reportResults(storage, key, env) {
  const queued = storage.get(key)?.party?.outbox ?? [];
  if (!queued.length) return;
  const record = { party: { outbox: [...queued] } };
  await flushResults(record, env);
  const delivered = new Set(queued.filter((report) => !record.party.outbox.includes(report)).map((report) => report.seq));
  const room = storage.get(key);
  if (!delivered.size || !room?.party) return;
  room.party.outbox = room.party.outbox.filter((report) => !delivered.has(report.seq));
  storage.put(key, room);
}
