import { verify, seatLate, trackResult, flushResults } from "../../shared/party/server.js";
import { act, join, newGame, cleanName, result } from "./rules.js";

// Party lobbies (shared/party/README.md). Seats here are the hub's roster ids, which are not valid Cactus player ids,
// so each seat gets a minted Cactus pid that the client keeps as its own; the Durable Object maps it back to the seat.

export async function seatRoute(req, env) {
  const ticket = await verify(env.PARTY_SECRET, (await req.json()).token);
  return env.GAMES.get(env.GAMES.idFromName(ticket.c)).fetch(new Request(`https://cactus/party/${ticket.c}`, { method: "POST", body: JSON.stringify(ticket) }));
}

export function seatTable(t) {
  const [host, ...rest] = t.r;
  const s = newGame({ code: t.c, hostId: host.p, name: cleanName(host.n) || "Host" });
  for (const p of rest) join(s, p.p, cleanName(p.n) || "Player");
  // The hub's peek count (party.json) is the first round's choice; later rounds are chosen by the round's winner.
  if (Number.isInteger(t.o?.peek)) act(s, host.p, { type: "setPeek", n: t.o.peek });
  return { s, party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [], pids: {} } };
}

const mintPid = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => (b % 36).toString(36)).join("");

// The table is in setup until its first round is dealt; there is no seat limit.
const setupOpen = (s) => s.status === "lobby";
const partyJoin = (s, name, id) => {
  const no = join(s, id, cleanName(name) || "Player");
  if (no) throw Error(no);
};

// The ticket's seat gets one Cactus pid, reused if the player opens the table again.
export function claimSeat(s, party, t) {
  if (party?.m !== t.m) return { status: 409, error: "That room code is busy. Return to the lobby and start again." };
  if (!s.players.some((p) => p.id === t.you)) {
    const no = seatLate({ party, state: s }, t, { join: partyJoin, open: setupOpen });
    if (no) return { status: 403, error: no };
  }
  return { pid: (party.pids[t.you] ??= mintPid()) };
}

// A pid with no seat behind it stays itself and can only watch. Roster ids are UUIDs, which the hello check's pid
// pattern rejects, so nobody can claim a seat by sending its roster id directly.
export const seatOf = (party, pid) => Object.keys(party?.pids ?? {}).find((seat) => party.pids[seat] === pid) ?? pid;

// Cactus has no "phase: lobby" or host-only Start, so the shared autoStart does not fit: the table's host deals the
// first round once everyone on the roster is connected. Later rounds stay with the round winner, as in standalone play.
export function autoStart(s, party, online) {
  if (party.auto && s.status === "lobby" && s.players.every((p) => online.has(p.id))) act(s, s.hostId, { type: "start" }, online);
}

// Call after every state change, then persist, then flush.
export function settle(s, party, online) {
  autoStart(s, party, online);
  trackResult({ state: s, party }, result, { join: partyJoin, open: setupOpen });
}

export const flush = (party, env) => flushResults({ party }, env);
