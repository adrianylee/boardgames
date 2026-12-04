// Friends, presence and lobby invites. Adding someone from a shared lobby makes you friends both ways at once (no
// request to accept). The heartbeat keeps presence up to date and returns pending invites and the roster.
const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const ONLINE_MS = 2 * 60000;
const INVITE_MS = 10 * 60000;
const CODE = /^[A-Z]{4}$/;

// The Party DO answers for its own roster: whether userId is a member, and (given a pid) that member's account id.
// Guests have no account, and ids never reach the browser, so the client names a member only by pid.
async function lobbyAccount(env, code, userId, pid) {
  if (!CODE.test(String(code))) throw Error("Join a lobby first.");
  const res = await env.PARTIES.get(env.PARTIES.idFromName(code)).fetch("https://party/account", { method: "POST", body: JSON.stringify({ userId, pid }) });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Join a lobby first.");
  return data.userId;
}
const areFriends = async (env, a, b) => !!(await env.DB.prepare("SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?").bind(a, b).first());

const friendQuery = (env, userId) => env.DB.prepare("SELECT u.id, COALESCE(u.display_name, u.username) AS name, u.last_seen, u.party FROM friends f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ? ORDER BY name COLLATE NOCASE").bind(userId);
function friendList(results, now) {
  return results.map((f) => {
    const online = !!f.last_seen && now - f.last_seen < ONLINE_MS;
    return { id: f.id, name: f.name, online, inLobby: online && !!f.party, lastSeen: f.last_seen };
  });
}

export async function friendRoutes(p, req, env, user) {
  const now = Date.now();
  if (p === "/api/presence" && req.method === "POST") {
    const b = await req.json(), code = String(b.party ?? "");
    const invites = env.DB.prepare("SELECT i.id, i.party, i.expires_at AS expires, COALESCE(u.display_name, u.username) AS name FROM invites i JOIN users u ON u.id = i.from_id WHERE i.to_id = ? AND i.expires_at > ? AND i.dismissed = 0 ORDER BY i.created_at DESC").bind(user.id, now);
    // Hidden and idle tabs collect alerts without changing presence or querying the roster.
    if (b.away) return json({ invites: (await invites.all()).results });
    const presence = env.DB.prepare("UPDATE users SET last_seen = ?, party = ? WHERE id = ?").bind(now, CODE.test(code) ? code : null, user.id);
    const queries = [presence, invites];
    if (b.includeFriends === true) queries.push(friendQuery(env, user.id));
    const [, waiting, roster] = await env.DB.batch(queries);
    return json({ invites: waiting.results, ...(roster && { friends: friendList(roster.results, now) }) });
  }
  if (p === "/api/friends") {
    const { results } = await friendQuery(env, user.id).all();
    return json({ friends: friendList(results, now) });
  }
  if (p === "/api/friends/add" && req.method === "POST") {
    const b = await req.json(), id = await lobbyAccount(env, b.party, user.id, String(b.pid ?? ""));
    if (!id) return json({ error: "Guests don't have an account to add." }, 400);
    if (id === user.id) return json({ error: "That's you." }, 400);
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)").bind(user.id, id, now),
      env.DB.prepare("INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)").bind(id, user.id, now),
    ]);
    const u = await env.DB.prepare("SELECT COALESCE(display_name, username) AS name FROM users WHERE id = ?").bind(id).first();
    return json({ friend: { id, name: u?.name } });
  }
  if (p === "/api/friends/remove" && req.method === "POST") {
    const id = String((await req.json()).id ?? "");
    await env.DB.batch([
      env.DB.prepare("DELETE FROM friends WHERE (user_id = ?1 AND friend_id = ?2) OR (user_id = ?2 AND friend_id = ?1)").bind(user.id, id),
      env.DB.prepare("DELETE FROM invites WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1)").bind(user.id, id),
    ]);
    return json({ ok: true });
  }
  if (p === "/api/friends/invite" && req.method === "POST") {
    const b = await req.json(), to = String(b.id ?? "");
    if (!(await areFriends(env, user.id, to))) return json({ error: "You can only invite friends." }, 403);
    await lobbyAccount(env, b.party, user.id);
    await env.DB.prepare("INSERT INTO invites (id, from_id, to_id, party, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (from_id, to_id) DO UPDATE SET id = excluded.id, party = excluded.party, created_at = excluded.created_at, expires_at = excluded.expires_at, dismissed = 0")
      .bind(crypto.randomUUID(), user.id, to, b.party, now, now + INVITE_MS).run();
    return json({ ok: true, expires: now + INVITE_MS });
  }
  if (p === "/api/invites/dismiss" && req.method === "POST") {
    await env.DB.prepare("UPDATE invites SET dismissed = 1 WHERE id = ? AND to_id = ?").bind(String((await req.json()).id ?? ""), user.id).run();
    return json({ ok: true });
  }
  return null;
}
