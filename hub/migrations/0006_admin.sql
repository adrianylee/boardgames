-- The site owner's admin account and the admin page: who is an admin, when each player was last online, and site
-- settings the admin can change without a redeploy (the forgot-password answer).
ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN last_seen INTEGER;
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
