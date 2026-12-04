// The platform: the shelf (static assets), accounts, parties and stats. Games stay in their own Workers; they meet the
// platform only through signed tickets (party -> game) and signed results (game -> platform).
import { verify, peek, gameKey } from "../../shared/party/server.js";
import { parseResult, outcomes, rank, statRows, foldStats, scoreDef, pickBest, foldBoards, seatOutcomes, winnerSeats, boardQuery, afterLeaderboardReset } from "./stats.js";
import { GAMES } from "./games.js";
import * as google from "./google.js";
import { adminRoutes, resetPrompt } from "./admin.js";
import { friendRoutes } from "./friends.js";
import { historyOf } from "./history.js";
export { Party } from "./party.js";

const json = (v, status = 200, headers = {}) => Response.json(v, { status, headers: { "Cache-Control": "no-store", ...headers } });
const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const SESSION_DAYS = 30;
const USERNAME = /^[A-Za-z0-9_][A-Za-z0-9_ .-]{1,18}[A-Za-z0-9_]$/;

async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const salt = Uint8Array.from(saltHex.match(/../g), (h) => parseInt(h, 16));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256));
}
const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));

function checkPassword(pw) {
  if (typeof pw !== "string" || !pw || pw.length > 200) throw Error("Enter a password (up to 200 characters).");
}
function checkUsername(u) {
  const name = String(u ?? "").trim();
  if (!USERNAME.test(name)) throw Error("Names are 3 to 20 letters, numbers, spaces, dots, dashes or underscores.");
  return name;
}

function cookie(req, name) {
  return (req.headers.get("Cookie") ?? "").split(/;\s*/).map((c) => c.split("=")).find(([k]) => k === name)?.[1] ?? null;
}
function sessionCookie(req, token, maxAge) {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
async function startSession(env, req, userId) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha(token), userId, Date.now() + SESSION_DAYS * 86400000).run();
  return sessionCookie(req, token, SESSION_DAYS * 86400);
}
const nameTaken = async (env, name, exceptId = "") => !!(await env.DB.prepare("SELECT 1 FROM users WHERE (username = ?1 OR display_name = ?1 COLLATE NOCASE) AND id != ?2").bind(name, exceptId).first());
// Sign-ins are remembered for SESSION_DAYS after the player's last visit: each page load past a day renews the session.
async function renewSession(env, req) {
  const token = cookie(req, "sid");
  if (!token) return null;
  const expires = Date.now() + SESSION_DAYS * 86400000;
  const renewed = await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ? AND expires_at > ? AND expires_at < ?").bind(expires, await sha(token), Date.now(), expires - 86400000).run();
  return renewed.meta?.changes ? sessionCookie(req, token, SESSION_DAYS * 86400) : null;
}
async function currentUser(env, req, { touchPresence = true } = {}) {
  const token = cookie(req, "sid");
  if (!token) return null;
  const u = await env.DB.prepare("SELECT u.id, u.username, u.display_name, u.email, u.pw_hash != '' AS has_password, u.google_sub IS NOT NULL AS google, u.is_admin, u.last_seen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?").bind(await sha(token), Date.now()).first();
  if (!u) return null;
  if (touchPresence && (!u.last_seen || Date.now() - u.last_seen > 5 * 60000)) await env.DB.prepare("UPDATE users SET last_seen = ? WHERE id = ?").bind(Date.now(), u.id).run();
  return { id: u.id, username: u.username, name: u.display_name ?? u.username, email: u.email, hasPassword: !!u.has_password, google: !!u.google, admin: !!u.is_admin };
}

// Google identity -> account: an existing link signs in, a signed-in player links Google to their account, and anyone
// else gets a new account with a suggested username they can change in Settings.
async function googleAccount(env, req, identity) {
  const linked = await env.DB.prepare("SELECT id FROM users WHERE google_sub = ?").bind(identity.sub).first();
  if (linked) return { id: linked.id, created: false };
  const me = await currentUser(env, req);
  if (me) {
    await env.DB.prepare("UPDATE users SET google_sub = ?, email = COALESCE(email, ?) WHERE id = ?").bind(identity.sub, identity.email, me.id).run();
    return { id: me.id, created: false };
  }
  const id = crypto.randomUUID();
  const username = await google.suggestUsername(identity, (n) => nameTaken(env, n));
  await env.DB.prepare("INSERT INTO users (id, username, display_name, email, pw_hash, pw_salt, created_at, google_sub) VALUES (?, ?, ?, ?, '', '', ?, ?)").bind(id, username, username, identity.email, Date.now(), identity.sub).run();
  return { id, created: true };
}

function gameOrigins(env) {
  const dev = env.GAME_ORIGINS ? JSON.parse(env.GAME_ORIGINS) : {};
  return Object.fromEntries([...GAMES.values()].filter((g) => g.party).map((g) => [g.id, dev[g.id] ?? new URL(g.url).origin]));
}

const party = (env, code) => env.PARTIES.get(env.PARTIES.idFromName(code));
const letters = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => String.fromCharCode(65 + (v % 26))).join("");

async function routes(req, env, url) {
  const p = url.pathname, body = () => req.json();
  if (p === "/api/me") {
    const user = await currentUser(env, req), renewed = user && (await renewSession(env, req));
    return json({ user, games: gameOrigins(env), google: google.configured(env), resetQuestion: (await resetPrompt(env)).question }, 200, renewed ? { "Set-Cookie": renewed } : {});
  }

  if (p === "/api/auth/google") {
    if (!google.configured(env)) return json({ error: "Google sign-in is not set up yet." }, 501);
    return google.begin(env, url);
  }
  if (p === "/api/auth/google/callback") {
    try {
      const { identity, next, clear } = await google.finish(env, req, url);
      const { id, created } = await googleAccount(env, req, identity);
      const headers = new Headers({ Location: created ? `${next}${next.includes("?") ? "&" : "?"}welcome=1` : next });
      headers.append("Set-Cookie", await startSession(env, req, id));
      headers.append("Set-Cookie", clear);
      return new Response(null, { status: 302, headers });
    } catch (e) {
      return new Response(null, { status: 302, headers: { Location: `/?auth_error=${encodeURIComponent(e.message)}` } });
    }
  }

  if (p === "/api/signup" && req.method === "POST") {
    const b = await body(), username = checkUsername(b.username);
    checkPassword(b.password);
    const email = String(b.email ?? "").trim() || null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error("That email address does not look right.");
    if (await nameTaken(env, username)) return json({ error: "That username is taken." }, 409);
    const id = crypto.randomUUID(), salt = newSalt();
    await env.DB.prepare("INSERT INTO users (id, username, display_name, email, pw_hash, pw_salt, created_at, is_admin, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, username, username, email, await pbkdf2(b.password, salt), salt, Date.now(), 0, Date.now()).run();
    return json({ user: { id, username, email } }, 200, { "Set-Cookie": await startSession(env, req, id) });
  }
  if (p === "/api/login" && req.method === "POST") {
    const b = await body();
    const u = await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(String(b.username ?? "").trim()).first();
    if (u && !u.pw_hash) return json({ error: "This account signs in with Google." }, 401);
    if (!u || (await pbkdf2(String(b.password ?? ""), u.pw_salt)) !== u.pw_hash) return json({ error: "Wrong username or password." }, 401);
    return json({ user: { id: u.id, username: u.username, email: u.email } }, 200, { "Set-Cookie": await startSession(env, req, u.id) });
  }
  // Honor-system recovery for a site of private rooms: anyone who knows the answer to the admin's question can set a
  // new password for any account. RESET_ANSWER overrides the built-in answer.
  if (p === "/api/reset-password" && req.method === "POST") {
    const b = await body();
    const expected = String((await resetPrompt(env)).answer).trim().toLowerCase();
    if (String(b.answer ?? "").trim().toLowerCase() !== expected) return json({ error: "That isn't the right answer." }, 401);
    const u = await env.DB.prepare("SELECT id, username, email, is_admin FROM users WHERE username = ?").bind(String(b.username ?? "").trim()).first();
    if (!u) return json({ error: "No account has that username." }, 404);
    if (u.is_admin) return json({ error: "The admin account can't be reset this way." }, 403);
    checkPassword(b.password);
    const salt = newSalt();
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET pw_hash = ?, pw_salt = ? WHERE id = ?").bind(await pbkdf2(b.password, salt), salt, u.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.id),
    ]);
    return json({ user: { id: u.id, username: u.username, email: u.email } }, 200, { "Set-Cookie": await startSession(env, req, u.id) });
  }
  if (p === "/api/logout" && req.method === "POST") {
    const token = cookie(req, "sid");
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha(token)).run();
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, "", 0) });
  }

  if (p === "/api/internal/result" && req.method === "POST") {
    const token = (await body()).token, t = await verify(await gameKey(env.PARTY_SECRET, peek(token).game), token);
    // A table on its own setup screen says whether it is open to latecomers, full, or has begun.
    if (t.table) {
      const live = await env.DB.prepare("SELECT party FROM matches WHERE id = ? AND game = ? AND status = 'live'").bind(t.match, t.game).first();
      if (live) {
        const res = await party(env, live.party).fetch("https://party/table", { method: "POST", body: JSON.stringify({ match: t.match, table: t.table }) });
        if (!res.ok && res.status !== 404) return json({ error: "Could not update the lobby table." }, 503);
      }
      return json({ ok: true });
    }
    const match = await env.DB.prepare("SELECT * FROM matches WHERE id = ?").bind(t.match).first();
    if (!match || match.status !== "live" || match.game !== t.game) return json({ error: "Match is closed." }, 409);
    // Drain old Tiny Towns solo reports from the table outbox. They did not distinguish completion from abandonment.
    const raw = t.result;
    if (t.game === "tiny-towns" && raw?.kind === "versus" && raw.mode == null && raw.sides?.length === 1 && raw.sides[0]?.players?.length === 1)
      return json({ ok: true, counted: 0 });
    const result = parseResult(raw);
    const { results: seats } = await env.DB.prepare("SELECT seat, user_id, name FROM match_players WHERE match_id = ?").bind(t.match).all();
    const roster = new Map(seats.map((s) => [s.seat, s.user_id])), rows = outcomes(result, roster);
    const extra = statRows(t.result.stats, roster, new Set(rows.map((r) => r.userId)), GAMES.get(t.game)?.stats);
    const now = Date.now();
    if (rows.length) await env.DB.batch([
      ...rows.map((r) => env.DB.prepare("INSERT OR IGNORE INTO results (match_id, seq, user_id, game, mode, kind, won, at, score, unit) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(t.match, t.seq, r.userId, t.game, result.mode, result.kind, r.won ? 1 : 0, now, r.score, r.unit)),
      ...extra.map((s) => env.DB.prepare("INSERT OR IGNORE INTO result_stats (match_id, seq, user_id, game, key, value) VALUES (?, ?, ?, ?, ?, ?)").bind(t.match, t.seq, s.userId, t.game, s.key, s.value)),
    ]);
    // History keeps every finished game for every signed-in player, counted for rankings or not.
    const seatsOut = seatOutcomes(result), bots = [...seatsOut.keys()].filter((id) => !roster.has(id)).length, won = winnerSeats(result), winners = JSON.stringify(won), tableSeats = JSON.stringify([...seatsOut.keys()]);
    const unit = result.unit ?? null;
    const mine = seats.filter((s) => s.user_id && seatsOut.has(s.seat));
    if (mine.length) await env.DB.batch(mine.map((s) => { const o = seatsOut.get(s.seat); return env.DB.prepare("INSERT OR IGNORE INTO history (match_id, seq, user_id, game, mode, kind, at, won, place, last, score, unit, bots, seats, winners) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(t.match, t.seq, s.user_id, t.game, result.mode, result.kind, now, o.won ? 1 : 0, o.place, o.last ? 1 : 0, o.score, unit, bots, tableSeats, winners); }));
    await party(env, match.party).fetch("https://party/finished", { method: "POST", body: JSON.stringify({ match: t.match, seq: t.seq, winners: won, bots }) });
    return json({ ok: true, counted: rows.length });
  }

  const m = p.match(/^\/api\/party\/([A-Z]{4})\/(join|resume|socket)$/);
  if (m) {
    if (m[2] === "socket") return party(env, m[1]).fetch(req);
    if (m[2] === "resume" && req.method === "POST") return party(env, m[1]).fetch(req);
    if (m[2] !== "join" || req.method !== "POST") return json({ error: "POST required." }, 405);
    const b = await body(), user = await currentUser(env, req);
    const listed = b.listed === true;
    if (listed && !user) return json({ error: "Sign in to join an open lobby." }, 401);
    return party(env, m[1]).fetch("https://party/join", { method: "POST", body: JSON.stringify({ name: b.name, token: b.token, user, listed }) });
  }

  const user = await currentUser(env, req, { touchPresence: p !== "/api/presence" && p !== "/api/parties/open" });
  if (!user) return json({ error: "Sign in first." }, 401);
  if (p.startsWith("/api/admin/")) return adminRoutes(p, req, env, user, url);
  const social = await friendRoutes(p, req, env, user);
  if (social) return social;

  if (p === "/api/parties/open" && req.method === "GET") {
    // Resolve pre-upgrade codes through their owning objects. A stale presence
    // entry never supplies a display name or makes a lobby visible on its own.
    const { results: pending } = await env.DB.prepare("SELECT code FROM lobby_directory WHERE host IS NULL LIMIT 20").all();
    await Promise.allSettled(pending.map(async ({ code }) => {
      const res = await party(env, code).fetch("https://party/directory");
      if (res.status === 404) await env.DB.prepare("DELETE FROM lobby_directory WHERE code = ? AND host IS NULL").bind(code).run();
    }));
    const { results: lobbies } = await env.DB.prepare("SELECT code, host, game, players FROM lobby_directory WHERE host IS NOT NULL ORDER BY players DESC, host COLLATE NOCASE, code").all();
    return json({ lobbies });
  }
  if (p === "/api/party" && req.method === "POST") {
    for (let i = 0; i < 8; i++) {
      const code = letters(4), res = await party(env, code).fetch("https://party/create", { method: "POST", body: JSON.stringify({ code, user }) });
      if (res.status !== 409) return res;
    }
    return json({ error: "Please try again." }, 503);
  }
  if (p === "/api/account" && req.method === "POST") {
    const b = await body(), u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
    if (b.password && u.pw_hash && (await pbkdf2(String(b.current ?? ""), u.pw_salt)) !== u.pw_hash) return json({ error: "Your current password is wrong." }, 401);
    // The login username is fixed once the account exists; only the display name others see can change.
    if (b.username != null && b.username !== u.username) return json({ error: "Login usernames can't be changed. Change your display name instead." }, 400);
    if (b.name != null && b.name !== (u.display_name ?? u.username)) {
      const name = checkUsername(b.name);
      if (await nameTaken(env, name, user.id)) return json({ error: "That name is taken." }, 409);
      await env.DB.prepare("UPDATE users SET display_name = ? WHERE id = ?").bind(name, user.id).run();
    }
    if (b.email !== undefined) await env.DB.prepare("UPDATE users SET email = ? WHERE id = ?").bind(String(b.email).trim() || null, user.id).run();
    if (b.password) {
      checkPassword(b.password);
      const salt = newSalt();
      await env.DB.prepare("UPDATE users SET pw_hash = ?, pw_salt = ? WHERE id = ?").bind(await pbkdf2(b.password, salt), salt, user.id).run();
    }
    return json({ user: await currentUser(env, req) });
  }
  if (p === "/api/stats/me") {
    const { results } = await env.DB.prepare(`SELECT r.game, r.mode, r.kind, SUM(r.won) AS wins, COUNT(*) AS played, MAX(r.score) AS high, MIN(r.score) AS low, SUM(CASE WHEN r.at > COALESCE(x.reset_at, 0) THEN r.score END) AS since, MAX(r.unit) AS unit FROM results r LEFT JOIN stat_resets x ON x.user_id = r.user_id AND x.game = r.game WHERE r.user_id = ? AND ${afterLeaderboardReset("r")} GROUP BY r.game, r.mode, r.kind ORDER BY r.game, r.mode`).bind(user.id).all();
    const boards = [...new Set(results.map((r) => r.game))].flatMap((g) => foldBoards(results.filter((r) => r.game === g), GAMES.get(g), () => g));
    for (const r of boards) r.best = pickBest(r, scoreDef(GAMES.get(r.game), r.mode));
    const { results: extra } = await env.DB.prepare(`SELECT s.game, COALESCE(u.display_name, u.username) AS username, s.key, SUM(s.value) AS total, MAX(s.value) AS high, MIN(s.value) AS low, AVG(s.value) AS mean FROM result_stats s JOIN users u ON u.id = s.user_id WHERE s.user_id = ? AND ${afterLeaderboardReset("s")} GROUP BY s.game, s.key`).bind(user.id).all();
    const mine = {};
    for (const game of new Set(extra.map((r) => r.game))) mine[game] = foldStats(extra.filter((r) => r.game === game), GAMES.get(game)?.stats)[user.name] ?? {};
    return json({ stats: boards, extras: mine, history: await historyOf(env, user.id) });
  }
  if (p === "/api/stats/reset" && req.method === "POST") {
    const { game, confirmed } = await body();
    if (!GAMES.has(game)) return json({ error: "Unknown game." }, 400);
    if (confirmed !== true) return json({ error: "Confirm the leaderboard reset first." }, 400);
    await env.DB.prepare("INSERT INTO leaderboard_resets (user_id, game, reset_at) VALUES (?, ?, ?) ON CONFLICT (user_id, game) DO UPDATE SET reset_at = MAX(leaderboard_resets.reset_at, excluded.reset_at)").bind(user.id, game, Date.now()).run();
    return json({ ok: true });
  }
  if (p === "/api/leaderboard" && req.method === "GET") {
    const game = url.searchParams.get("game");
    const q = boardQuery(game);
    const { results } = await env.DB.prepare(q.sql).bind(...q.binds).all();
    const boards = foldBoards(results, GAMES.get(game));
    for (const r of boards) r.best = pickBest(r, scoreDef(GAMES.get(game), r.mode));
    const defs = GAMES.get(game)?.stats;
    const extras = defs ? foldStats((await env.DB.prepare(`SELECT COALESCE(u.display_name, u.username) AS username, s.key, SUM(s.value) AS total, MAX(s.value) AS high, MIN(s.value) AS low, AVG(s.value) AS mean FROM result_stats s JOIN users u ON u.id = s.user_id WHERE s.game = ? AND ${afterLeaderboardReset("s")} GROUP BY s.user_id, s.key`).bind(game).all()).results, defs) : {};
    return json({ rows: rank(boards, GAMES.get(game)), extras });
  }
  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    const origin = req.headers.get("Origin");
    if (origin && origin !== url.origin && !url.pathname.startsWith("/api/internal/")) return json({ error: "Origin rejected" }, 403);
    try {
      return await routes(req, env, url);
    } catch (e) {
      return json({ error: e.message || "Something went wrong." }, 400);
    }
  },
};
