-- Every finished game for every signed-in player at the table, whether or not it counts for rankings (bot games and
-- solo runs included), with that player's place and score. Rankings still read only `results`.
CREATE TABLE IF NOT EXISTS history (
  match_id TEXT NOT NULL REFERENCES matches(id),
  seq INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  mode TEXT NOT NULL,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL,
  won INTEGER NOT NULL,
  place INTEGER,
  last INTEGER NOT NULL DEFAULT 0,
  score REAL,
  unit TEXT,
  bots INTEGER NOT NULL DEFAULT 0,
  seats TEXT,
  winners TEXT,
  PRIMARY KEY (match_id, seq, user_id)
);
CREATE INDEX IF NOT EXISTS history_user_at ON history (user_id, at DESC);

-- Games already counted become history; their places beyond a win are unknown.
INSERT OR IGNORE INTO history (match_id, seq, user_id, game, mode, kind, at, won, place, score, unit)
  SELECT match_id, seq, user_id, game, mode, kind, at, won, CASE WHEN kind = 'versus' AND won = 1 THEN 1 END, score, unit FROM results;

-- Guests are never saved by name: earlier lobby names of guests become "Guest", and winners saved as names (0009)
-- are cleared, since winners now live in history as seats.
UPDATE match_players SET name = 'Guest' WHERE user_id IS NULL;
UPDATE matches SET winners = NULL;
