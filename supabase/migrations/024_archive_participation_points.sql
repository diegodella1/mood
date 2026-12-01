BEGIN;
-- Retain the former score without continuing to reward repeated daily visits.
ALTER TABLE mood_legacy_awards ADD COLUMN points INTEGER NOT NULL DEFAULT 0 CHECK(points>=0);
INSERT INTO mood_legacy_awards(user_id,hours,points)
SELECT user_id,false,(count(*)*10)::integer FROM city_checkins GROUP BY user_id
ON CONFLICT(user_id) DO UPDATE SET points=excluded.points;
NOTIFY pgrst,'reload schema';
COMMIT;
