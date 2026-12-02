// The stats rules, kept pure so they can be tested without a database.
// A game reports one Result when it ends (shared/party/README.md has the shape). Only seats on the match roster are
// people; any other seat is a bot. Guests are on the roster with no account, so they count as opponents but get no row.

const ids = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string");
const numbers = (o) => (o && typeof o === "object" ? Object.fromEntries(Object.entries(o).filter(([, v]) => Number.isFinite(v))) : {});

export function parseResult(r) {
  const mode = r?.mode == null ? "standard" : String(r.mode).slice(0, 40);
  if (r?.kind === "versus" && Array.isArray(r.sides) && r.sides.length >= 2 && r.sides.every((s) => ids(s.players) && Number.isInteger(s.place) && s.place >= 1))
    return { kind: "versus", mode, sides: r.sides.map((s) => ({ players: s.players, place: s.place })), scores: numbers(r.scores) };
  if (r?.kind === "coop" && ids(r.players) && typeof r.success === "boolean")
    return { kind: "coop", mode, players: r.players, success: r.success, reached: Math.max(0, Math.round(Number(r.reached) || 0)), unit: String(r.unit ?? "points").slice(0, 20), goal: Number(r.goal) || 0, of: Number(r.of) || 0 };
  if (r?.kind === "solo" && ids(r.players) && r.players.length === 1) {
    if (Number.isFinite(r.seconds) && r.seconds >= 0)
      return { kind: "solo", mode, players: r.players, score: Math.round(r.seconds * 10) / 10, unit: "seconds" };
    if (Number.isFinite(r.score)) return { kind: "solo", mode, players: r.players, score: r.score, unit: "points" };
  }
  throw Error("Malformed result.");
}

// roster: Map of seat id -> account id (null for a guest). Returns one { userId, won, score, unit } per account that
// counts. score is the team's progress in a co-op game, the player's final money or points in a versus game that
// reports them, and the score or time in a solo run.
// A game with any bot in it never counts, whether the bot came from the hub lobby or was added at the table.
// Versus: a seat counts only if at least one person (account or guest) sits on another side. First place, shared or
// not, is a win. Co-op: counts when at least two people played together. Solo: a completed run counts as a win for its one player.
export function outcomes(result, roster) {
  const person = (id) => roster.has(id);
  const seats = result.kind === "versus" ? result.sides.flatMap((s) => s.players) : result.players;
  if (!seats.every(person)) return [];
  if (result.kind === "solo") {
    const userId = roster.get(result.players[0]);
    return userId ? [{ userId, won: true, score: result.score, unit: result.unit }] : [];
  }
  if (result.kind === "coop") {
    const people = result.players.filter(person);
    if (people.length < 2) return [];
    return people.filter((id) => roster.get(id)).map((id) => ({ userId: roster.get(id), won: result.success, score: result.reached, unit: result.unit }));
  }
  const out = [];
  result.sides.forEach((side, i) => {
    const opponents = result.sides.some((other, j) => j !== i && other.players.some(person));
    if (!opponents) return;
    for (const id of side.players) if (roster.get(id)) out.push({ userId: roster.get(id), won: side.place === 1, score: result.scores?.[id] ?? null, unit: null });
  });
  return out;
}

// How a game's per-player score shows on its board, from "score" (or "scoreModes"[mode]) on its games.json card:
// { label, agg: "max" | "min" | "sum", format?, resettable? }. Co-op boards always show the furthest reached.
export function scoreDef(game, mode) {
  return game?.scoreModes?.[mode] ?? game?.score ?? null;
}

// The figure for one leaderboard row, from the row's aggregates: high (MAX), low (MIN) and since (SUM after the
// player's own reset, for resettable totals).
export function pickBest(row, def) {
  if (row.kind === "coop") return row.high;
  if (!def) return row.kind === "solo" && row.unit === "seconds" ? row.low : null;
  return { max: row.high, min: row.low, sum: row.since ?? 0 }[def.agg] ?? null;
}

// The rows behind one game's leaderboard. scope narrows it: "friends" keeps the asking player and their friends,
// "month" keeps results after since (the start of the asker's month, in their own time zone). Anything else is all time.
export function boardQuery(game, { scope, userId, since } = {}) {
  const where = ["r.game = ?"], binds = [game];
  if (scope === "friends") { where.push("(r.user_id = ? OR r.user_id IN (SELECT friend_id FROM friends WHERE user_id = ?))"); binds.push(userId, userId); }
  if (scope === "month") { where.push("r.at > ?"); binds.push(Number.isFinite(since) && since > 0 ? since : 0); }
  return {
    sql: `SELECT r.mode, r.kind, COALESCE(u.display_name, u.username) AS username, SUM(r.won) AS wins, COUNT(*) AS played, MAX(r.score) AS high, MIN(r.score) AS low, SUM(CASE WHEN r.at > COALESCE(x.reset_at, 0) THEN r.score END) AS since, MAX(r.unit) AS unit FROM results r LEFT JOIN stat_resets x ON x.user_id = r.user_id AND x.game = r.game JOIN users u ON u.id = r.user_id WHERE ${where.join(" AND ")} GROUP BY r.mode, r.kind, r.user_id`,
    binds,
  };
}

// Places are local to a mode. Names order tied rows without breaking the tie.
export function rank(rows, game) {
  const modes = Map.groupBy(rows, (row) => row.mode);
  return [...modes].flatMap(([mode, board]) => {
    const def = scoreDef(game, mode);
    const lowerIsBetter = def?.agg === "min" || def?.lowerIsBetter || board[0].unit === "seconds";
    const compare = (a, b) => {
      const record = b.wins * (a.played || 1) - a.wins * (b.played || 1)
        || b.wins - a.wins || b.played - a.played;
      if (record || a.best === b.best) return record;
      if (a.best == null) return 1;
      if (b.best == null) return -1;
      return lowerIsBetter ? a.best - b.best : b.best - a.best;
    };
    board.sort((a, b) => compare(a, b) || a.username.localeCompare(b.username));
    let place = 0;
    return board.map((row, i) => {
      if (i === 0 || compare(board[i - 1], row) !== 0) place = i + 1;
      return { ...row, place };
    });
  });
}

// A game may report extra per-player numbers in result.stats ({ seatId: { key: number } }). Only keys the game
// declares in games.json are kept, and only for accounts whose game counted (an outcome row), so a bot-only win
// adds nothing here either.
export function statRows(raw, roster, counted, defs = []) {
  const keys = new Set(defs.map((d) => d.key)), rows = [];
  if (!raw || typeof raw !== "object" || !keys.size) return rows;
  for (const [seat, values] of Object.entries(raw)) {
    const userId = roster.get(seat);
    if (!userId || !counted.has(userId) || !values || typeof values !== "object") continue;
    for (const [key, value] of Object.entries(values)) if (keys.has(key) && Number.isFinite(value)) rows.push({ userId, key, value });
  }
  return rows;
}

// Folds per-game stat rows into one figure per player per stat, by each stat's declared total.
export function foldStats(rows, defs = []) {
  const agg = Object.fromEntries(defs.map((d) => [d.key, d.agg]));
  const out = {};
  for (const r of rows) {
    const pick = { sum: r.total, max: r.high, min: r.low, avg: r.mean }[agg[r.key]];
    if (pick == null) continue;
    (out[r.username] ??= {})[r.key] = agg[r.key] === "avg" ? Math.round(pick * 10) / 10 : pick;
  }
  return out;
}

// Leaderboards per way of playing. A game lists its boards in games.json ("boards": [{ id, label, modes }]); the first
// is its main board. A reported mode named in a board's modes goes to that board; any other mode (an expansion, a
// variant rule) folds into the main board. Without "boards" a game has one board. Results keep their reported mode,
// so regrouping boards never rewrites stored data.
export function boardOf(game, mode) {
  const boards = game?.boards;
  if (!boards?.length) return "standard";
  return (boards.find((b) => b.modes?.includes(mode)) ?? boards[0]).id;
}

// Merges stored aggregate rows (one per reported mode) into one row per board, kind and player.
export function foldBoards(rows, game, who = (r) => r.username) {
  const out = new Map();
  for (const r of rows) {
    const board = boardOf(game ?? null, r.mode), key = `${board}\u0000${r.kind}\u0000${who(r)}`, prev = out.get(key);
    if (!prev) { out.set(key, { ...r, mode: board }); continue; }
    prev.wins += r.wins; prev.played += r.played;
    prev.high = r.high == null ? prev.high : prev.high == null ? r.high : Math.max(prev.high, r.high);
    prev.low = r.low == null ? prev.low : prev.low == null ? r.low : Math.min(prev.low, r.low);
    if (r.since != null) prev.since = (prev.since ?? 0) + r.since;
  }
  return [...out.values()];
}

// Each seat's own outcome in one game: won, place (versus only), whether that place was dead last, and its score in
// the game's unit (versus points or money, co-op progress, solo seconds).
export function seatOutcomes(result) {
  const out = new Map();
  if (result.kind === "versus") {
    const worst = Math.max(...result.sides.map((s) => s.place));
    for (const s of result.sides) for (const id of s.players) out.set(id, { won: s.place === 1, place: s.place, last: worst > 1 && s.place === worst, score: result.scores?.[id] ?? null });
  } else if (result.kind === "coop") for (const id of result.players) out.set(id, { won: result.success, place: null, last: false, score: result.reached });
  else for (const id of result.players) out.set(id, { won: true, place: null, last: false, score: result.score });
  return out;
}

// Who won, as seats: first place in versus (shared places too), the whole team after a co-op success, nobody after a
// co-op loss, and the runner in solo. Seats, not names, so a guest's name is never stored.
export function winnerSeats(result) {
  if (result.kind === "versus") return result.sides.filter((s) => s.place === 1).flatMap((s) => s.players);
  if (result.kind === "coop") return result.success ? [...result.players] : [];
  return [...result.players];
}
