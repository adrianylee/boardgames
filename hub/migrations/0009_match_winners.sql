-- Who won each finished game, by lobby name (a JSON array), so your stats can say who won when it wasn't you.
-- Games played before this column existed fall back to the accounts that won them.
ALTER TABLE matches ADD COLUMN winners TEXT;
