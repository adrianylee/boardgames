-- Optional per-game numbers (coins stolen, buildings built, fastest win) for games that declare "stats" in
-- hub/public/games.json. One row per account per finished game per stat, written with that game's result row.
CREATE TABLE IF NOT EXISTS result_stats (
  match_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  key TEXT NOT NULL,
  value REAL NOT NULL,
  PRIMARY KEY (match_id, seq, user_id, key)
);
CREATE INDEX IF NOT EXISTS result_stats_board ON result_stats (game, key, user_id);
