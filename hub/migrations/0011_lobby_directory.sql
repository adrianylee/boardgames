-- Build the waiting lobby directory from the Party Durable Objects.
CREATE TABLE IF NOT EXISTS lobby_directory (
  code TEXT PRIMARY KEY,
  host TEXT,
  game TEXT,
  players INTEGER
);

-- A blank host marks a pre-upgrade candidate that the Party will check.
INSERT OR IGNORE INTO lobby_directory (code)
SELECT DISTINCT party FROM users WHERE party GLOB '[A-Z][A-Z][A-Z][A-Z]';
