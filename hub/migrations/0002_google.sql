-- Google sign-in. An account signed up through Google has no password: pw_hash and pw_salt are '' and password login
-- refuses it until the player sets one in Settings.
ALTER TABLE users ADD COLUMN google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_google ON users (google_sub) WHERE google_sub IS NOT NULL;
