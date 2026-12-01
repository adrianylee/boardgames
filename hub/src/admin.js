// The site owner's admin page. Every route here runs only for an account with the admin flag, checked on the server.
import { sign, gameKey } from "../../shared/party/server.js";
import { GAMES } from "./games.js";
import { historyOf } from "./history.js";

const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
// Games with long-term saves (The Crew's campaigns) are reached through a service binding named SAVES_<GAME_ID>.
export const savesBinding = (id) => `SAVES_${id.toUpperCase().replace(/-/g, "_")}`;
const saveGames = (env) => [...GAMES.values()].filter((g) => g.saves && env[savesBinding(g.id)]);

async function callSaves(env, game, action, ids) {
  const token = await sign(await gameKey(env.PARTY_SECRET, game), { game, action, ids, exp: Date.now() + 60000 });
  const res = await env[savesBinding(game)].fetch("https://game/api/admin/saves", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || `The game answered ${res.status}.`);
  return data;
}

// The forgot-password question and its answer, as the admin last saved them (or the site's original pair).
const RESET_DEFAULTS = { question: "What is the Discord username of this site's creator?", answer: "Twimposter" };
export async function resetPrompt(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('reset_question', 'reset_answer')").all();
  const saved = Object.fromEntries(results.map((r) => [r.key, r.value]));
  return { question: saved.reset_question ?? RESET_DEFAULTS.question, answer: saved.reset_answer ?? env.RESET_ANSWER ?? RESET_DEFAULTS.answer };
}

export async function adminRoutes(p, req, env, user, url) {
  if (!user?.admin) return json({ error: "Admins only." }, 403);
  const body = () => req.json();

  if (p === "/api/admin/overview") {
    const { results: users } = await env.DB.prepare("SELECT u.id, u.username, COALESCE(u.display_name, u.username) AS name, u.email, u.created_at, u.last_seen, u.is_admin, (SELECT COUNT(*) FROM results r WHERE r.user_id = u.id) AS games FROM users u ORDER BY COALESCE(u.last_seen, u.created_at) DESC").all();
    const { question, answer } = await resetPrompt(env);
    return json({ users, resetQuestion: question, resetAnswer: answer, saveGames: saveGames(env).map((g) => ({ id: g.id, name: g.name })) });
  }

  // The games a player has finished, and nothing more: no tablemates, places or scores.
  if (p === "/api/admin/history") {
    const target = await env.DB.prepare("SELECT id, COALESCE(display_name, username) AS name FROM users WHERE id = ?").bind(String(url.searchParams.get("user") ?? "")).first();
    if (!target) return json({ error: "No such player." }, 404);
    return json({ name: target.name, games: (await historyOf(env, target.id)).map(({ game, mode, kind, at }) => ({ game, mode, kind, at })) });
  }

  if (p === "/api/admin/reset-prompt" && req.method === "POST") {
    const b = await body(), question = String(b.question ?? "").trim(), answer = String(b.answer ?? "").trim();
    if (!question || question.length > 140) return json({ error: "Use a question of 1 to 140 characters." }, 400);
    if (!answer || answer.length > 60) return json({ error: "Use an answer of 1 to 60 characters." }, 400);
    const upsert = "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value";
    await env.DB.batch([env.DB.prepare(upsert).bind("reset_question", question), env.DB.prepare(upsert).bind("reset_answer", answer)]);
    return json({ ok: true });
  }

  if (p === "/api/admin/users/delete" && req.method === "POST") {
    const id = String((await body()).id ?? "");
    if (id === user.id) return json({ error: "You can't delete your own account here." }, 400);
    const target = await env.DB.prepare("SELECT username FROM users WHERE id = ?").bind(id).first();
    if (!target) return json({ error: "No such player." }, 404);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
      env.DB.prepare("DELETE FROM result_stats WHERE user_id = ?").bind(id),
      env.DB.prepare("DELETE FROM stat_resets WHERE user_id = ?").bind(id),
      env.DB.prepare("DELETE FROM results WHERE user_id = ?").bind(id),
      env.DB.prepare("UPDATE match_players SET user_id = NULL WHERE user_id = ?").bind(id),
      env.DB.prepare("DELETE FROM friends WHERE user_id = ?1 OR friend_id = ?1").bind(id),
      env.DB.prepare("DELETE FROM invites WHERE from_id = ?1 OR to_id = ?1").bind(id),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id),
    ]);
    return json({ ok: true, deleted: target.username });
  }

  // Deletes leaderboard rows: a whole game, one mode of it, or one player's rows (in one game or everywhere).
  if (p === "/api/admin/scores/delete" && req.method === "POST") {
    const b = await body(), game = b.game ? String(b.game) : null, mode = b.mode ? String(b.mode) : null, userId = b.userId ? String(b.userId) : null;
    if (!game && !userId) return json({ error: "Choose a game, a player, or both." }, 400);
    if (game && !GAMES.get(game)) return json({ error: "Unknown game." }, 400);
    const where = [], args = [];
    if (game) { where.push("game = ?"); args.push(game); }
    if (mode) { where.push("mode = ?"); args.push(mode); }
    if (userId) { where.push("user_id = ?"); args.push(userId); }
    const clause = where.join(" AND ");
    const statsClause = where.filter((w) => !w.startsWith("mode")).join(" AND ");
    const statsArgs = args.filter((_, i) => !where[i].startsWith("mode"));
    const [removed] = await env.DB.batch([
      env.DB.prepare(`DELETE FROM results WHERE ${clause}`).bind(...args),
      env.DB.prepare(`DELETE FROM result_stats WHERE ${statsClause}`).bind(...statsArgs),
      env.DB.prepare(`DELETE FROM stat_resets WHERE ${statsClause}`).bind(...statsArgs),
    ]);
    return json({ ok: true, removed: removed.meta?.changes ?? 0 });
  }

  if (p === "/api/admin/saves" && req.method === "POST") {
    const b = await body(), game = String(b.game ?? "");
    if (!saveGames(env).some((g) => g.id === game)) return json({ error: "That game has no long-term saves the hub can reach." }, 400);
    if (b.action === "list") return json(await callSaves(env, game, "list"));
    if (b.action === "wipe") return json(await callSaves(env, game, "wipe", Array.isArray(b.ids) ? b.ids.map(String) : undefined));
    return json({ error: "Unknown action." }, 400);
  }

  return json({ error: "Not found" }, 404);
}
