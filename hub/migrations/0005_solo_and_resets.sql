-- Solo results (Spot It time trial) need a third kind, and SQLite cannot change a CHECK constraint in place, so the
-- results table is rebuilt with the same columns and data.
-- keeps-data: every row is copied into results_next before the old results table is dropped.
CREATE TABLE results_next (
  match_id TEXT NOT NULL REFERENCES matches(id),
  seq INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  mode TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('versus', 'coop', 'solo')),
  won INTEGER NOT NULL,
  at INTEGER NOT NULL,
  score REAL,
  unit TEXT,
  PRIMARY KEY (match_id, seq, user_id)
);
INSERT INTO results_next (match_id, seq, user_id, game, mode, kind, won, at, score, unit)
  SELECT match_id, seq, user_id, game, mode, kind, won, at, score, unit FROM results;
DROP TABLE results;
ALTER TABLE results_next RENAME TO results;
CREATE INDEX IF NOT EXISTS results_board ON results (game, mode, user_id);
CREATE INDEX IF NOT EXISTS results_user ON results (user_id, game, mode);

-- A player's own reset of a game's running total (Cactus lifetime points). Only results after reset_at add up.
CREATE TABLE IF NOT EXISTS stat_resets (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  reset_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, game)
);
