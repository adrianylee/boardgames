-- Older scores stay in match history. A self-reset excludes them from this player's leaderboard stats.
CREATE TABLE IF NOT EXISTS leaderboard_resets (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  reset_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, game)
);
