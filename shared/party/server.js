// Party plumbing for game Workers. The platform (hub/) signs a ticket naming the match, the room code and the
// roster; the game seats players from it and reports one standard Result when a game ends. See shared/party/README.md.

const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const key = (secret) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function sign(secret, payload) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${b64url(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(body)))}`;
}

// Each game Worker holds only its own key, derived from the hub's secret, so a leaked game key cannot forge tickets
// or results for any other game. The hub derives the same key to sign that game's tickets and check its reports.
export async function gameKey(master, game) {
  if (!master) throw Error("The hub has no PARTY_SECRET, so it can't launch games. Run hub/scripts/set-game-keys.mjs.");
  return b64url(await crypto.subtle.sign("HMAC", await key(master), enc.encode(`game:${game}`)));
}

// The hub is the only way to play, so a game Worker serves standalone create and join (tables without a lobby ticket)
// only to local development. Everything else seats players through /api/party/seat.
export const localRequest = (req) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(req.url).hostname);

// Reads a token's payload without checking it, only to learn which game's key to verify it with.
export function peek(token) {
  try { return JSON.parse(new TextDecoder().decode(unb64url(String(token).split(".")[0]))); } catch { throw Error("Invalid ticket."); }
}

export async function verify(secret, token) {
  const [body, mac] = String(token ?? "").split(".");
  if (!body || !mac || !secret) throw Error("Invalid ticket.");
  if (!(await crypto.subtle.verify("HMAC", await key(secret), unb64url(mac), enc.encode(body)))) throw Error("Invalid ticket.");
  const payload = JSON.parse(new TextDecoder().decode(unb64url(body)));
  if (!(payload.exp > Date.now())) throw Error("This ticket has expired. Return to the lobby.");
  return payload;
}

// Builds a fresh room from a ticket roster: the first roster entry is the party host and therefore the table host.
export function seatRoom(ticket, { createRoom, join, addBot, configure }) {
  const [host, ...rest] = ticket.r;
  const s = createRoom(ticket.c, host.n, host.p);
  for (const p of rest) join(s, p.n, p.p);
  // Bots the host added in the hub lobby: games that support bots seat them with their own add-bot action.
  for (let i = 0; addBot && i < (ticket.b ?? 0); i++) addBot(s);
  // Settings chosen in the hub lobby: the host's options (ticket.o) and each player's own picks (ticket.r[i].c), applied
  // by the game before it starts, so the table opens already set up. See shared/party/README.md, "Lobby settings".
  configure?.(s, ticket.o ?? {}, ticket.r);
  return s;
}

// The lobby's Start is the only Start: once every person on the roster has the table open, the table host starts the
// game, and "play again" inside the game starts the next one the same way. A game that needs setup first (bots,
// options) is flagged "setup" in hub/public/games.json; its ticket has a: false and its own Start stays in charge.
export function autoStart(record, online, act) {
  const s = record.state;
  if (!record.party?.auto || s.phase !== "lobby" || !s.players.every((p) => p.bot || online.includes(p.id))) return;
  const next = structuredClone(s);
  try { act(next, s.host, { type: "start" }); } catch { return; }
  record.state = next;
}

// A game with settings opens on its own setup screen (ticket a: false). While the table is still there the hub sends
// tickets to lobby members who arrive late, and the table seats them until it starts or fills. `open(state)` says the
// table is still in setup; most games call that phase "lobby".
export const inSetup = (s) => s.phase === "lobby";
// Seats a late ticket's holder at a table still in setup. Returns null when seated, otherwise why not.
export function seatLate(record, ticket, { join, open = inSetup }) {
  if (record.party?.auto !== false || !open(record.state)) return "This game has already started. You'll join the next one from the lobby.";
  const me = ticket.r.find((x) => x.p === ticket.you);
  if (!me) return "You are not seated in this game.";
  try { join(record.state, me.n, me.p); } catch (e) { return e.message || "The table is full."; }
  return null;
}

// Whether one more person could sit down: a trial seat on a copy, so the game's own limits (which may depend on the
// mode the host picked) decide.
function hasRoom(state, join) {
  try { join(structuredClone(state), "Probe", "party-probe"); return true; } catch { return false; }
}

// Call after every state change. Queues a signed report the first time `result(state)` is non-null for this game,
// and re-arms when the table starts another game (result becomes null again). Delivery retries until it succeeds.
// A table that opened on its setup screen also tells the hub whenever it changes between "open" (seating latecomers),
// "full" and "begun", so the hub knows whom to send. Pass the table's { join, open } for that.
export function trackResult(record, result, { join, open = inSetup } = {}) {
  const party = record.party;
  if (!party) return;
  if (party.auto === false && join) {
    const table = !open(record.state) ? "begun" : hasRoom(record.state, join) ? "open" : "full";
    if (party.table !== table) { party.table = table; (party.outbox ??= []).push({ match: party.m, game: party.g, seq: party.seq, table }); }
  }
  const r = result(record.state);
  if (!r) { if (party.reported) { party.reported = false; party.seq++; } return; }
  if (party.reported) return;
  party.reported = true;
  (party.outbox ??= []).push({ match: party.m, game: party.g, seq: party.seq, result: r });
}

export async function flushResults(record, env) {
  const box = record.party?.outbox;
  if (!box?.length || !env.PLATFORM || !env.PARTY_SECRET) return;
  while (box.length) {
    const token = await sign(env.PARTY_SECRET, { ...box[0], exp: Date.now() + 5 * 60000 });
    try {
      const res = await env.PLATFORM.fetch("https://platform/api/internal/result", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      if (!res.ok && res.status !== 409) return;
    } catch { return; }
    box.shift();
  }
}
