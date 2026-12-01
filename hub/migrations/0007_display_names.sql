-- Players see a display name they can change; the login username stays fixed once the account exists.
-- Every existing account starts with its display name equal to its login username.
ALTER TABLE users ADD COLUMN display_name TEXT;
UPDATE users SET display_name = username WHERE display_name IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_display_name ON users (display_name COLLATE NOCASE);
