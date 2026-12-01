// A player's finished games, newest first: the other players at the table, who won, and the player's own place and
// score. Account names are read at request time, so renames show; guests are always "Guest" and bots "Bot", since
// neither is stored by name.
import { GAMES } from "./games.js";
import { boardOf } from "./stats.js";

export async function historyOf(env, userId) {
  const { results: rows } = await env.DB.prepare("SELECT match_id, seq, game, mode, kind, at, won, place, last, score, unit, bots, seats, winners FROM history WHERE user_id = ? ORDER BY at DESC LIMIT 2000").bind(userId).all();
  if (!rows.length) return [];
  const { results: seats } = await env.DB.prepare("SELECT mp.match_id, mp.seat, mp.user_id, COALESCE(u.display_name, u.username) AS name FROM match_players mp LEFT JOIN users u ON u.id = mp.user_id WHERE mp.match_id IN (SELECT match_id FROM history WHERE user_id = ?)").bind(userId).all();
  const tables = new Map();
  for (const s of seats) {
    if (!tables.has(s.match_id)) tables.set(s.match_id, new Map());
    tables.get(s.match_id).set(s.seat, s);
  }
  // Games recorded before history kept winners know only which account holders won.
  const { results: legacy } = await env.DB.prepare("SELECT r.match_id, r.seq, r.user_id, COALESCE(u.display_name, u.username) AS name FROM results r JOIN users u ON u.id = r.user_id WHERE r.won = 1 AND r.match_id IN (SELECT match_id FROM history WHERE user_id = ? AND winners IS NULL)").bind(userId).all();
  const label = (s) => (s?.user_id === userId ? "You" : !s ? "Bot" : s.user_id ? s.name ?? "Former player" : "Guest");
  return rows.map((h) => {
    const table = tables.get(h.match_id) ?? new Map();
    // The people in this game itself (a solo run has nobody else); games from before seats were kept list the lobby.
    const inGame = h.seats ? JSON.parse(h.seats).map((seat) => table.get(seat)).filter(Boolean) : [...table.values()];
    const others = inGame.filter((s) => s.user_id !== userId).map(label);
    const winners = h.winners
      ? JSON.parse(h.winners).map((seat) => label(table.get(seat)))
      : legacy.filter((l) => l.match_id === h.match_id && l.seq === h.seq).map((l) => (l.user_id === userId ? "You" : l.name));
    return { game: h.game, mode: boardOf(GAMES.get(h.game), h.mode), kind: h.kind, at: h.at, won: !!h.won, place: h.place, last: !!h.last, score: h.score, unit: h.unit, bots: h.bots, players: [...others, ...Array(h.bots).fill("Bot")], winners };
  });
}
