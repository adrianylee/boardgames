-- Friends and lobby invites. Adding a friend is one click and mutual, so each friendship is two rows (one per side).
-- users.party is the lobby code the player's open page is in, refreshed with last_seen by the page's heartbeat.
CREATE TABLE IF NOT EXISTS friends (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, friend_id)
);
-- One live invite per inviter and friend; a new invite replaces the old one. Invites expire on their own.
CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  party TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  dismissed INTEGER NOT NULL DEFAULT 0,
  UNIQUE (from_id, to_id)
);
CREATE INDEX IF NOT EXISTS invites_to ON invites (to_id, expires_at);
ALTER TABLE users ADD COLUMN party TEXT;
