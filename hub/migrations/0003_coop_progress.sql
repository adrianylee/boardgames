-- Co-op leaderboards show games played and the furthest each player got (levels, cards, points, mission), so each
-- co-op result keeps its progress number and unit. Versus rows leave both empty.
ALTER TABLE results ADD COLUMN score INTEGER;
ALTER TABLE results ADD COLUMN unit TEXT;
