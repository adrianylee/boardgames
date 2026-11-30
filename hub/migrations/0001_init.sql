CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT,
  pw_hash TEXT NOT NULL,
  pw_salt TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
-- One match per game started from a party. status: live until the party returns to the lobby or closes.
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  party TEXT NOT NULL,
  game TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('live', 'closed')),
  started_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE TABLE IF NOT EXISTS match_players (
  match_id TEXT NOT NULL REFERENCES matches(id),
  seat TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (match_id, seat)
);
-- One row per account per finished game. seq numbers the games played inside one match ("play again").
CREATE TABLE IF NOT EXISTS results (
  match_id TEXT NOT NULL REFERENCES matches(id),
  seq INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  mode TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('versus', 'coop')),
  won INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (match_id, seq, user_id)
);
CREATE INDEX IF NOT EXISTS results_board ON results (game, mode, user_id);
CREATE INDEX IF NOT EXISTS results_user ON results (user_id, game, mode);
