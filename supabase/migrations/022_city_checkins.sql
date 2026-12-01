-- Public city contributions are separate from the private journal.
CREATE TABLE city_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  city_id TEXT NOT NULL,
  mood TEXT NOT NULL CHECK (mood IN ('happy','calm','focused','tired','overwhelmed','low')),
  day DATE NOT NULL,
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, day, slot)
);
CREATE INDEX city_checkins_recent ON city_checkins(created_at DESC);
CREATE INDEX city_checkins_owner ON city_checkins(user_id, day DESC);
ALTER TABLE city_checkins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON city_checkins FROM PUBLIC, anon, authenticated;
GRANT ALL ON city_checkins TO service_role;
CREATE POLICY service_checkins ON city_checkins TO service_role USING (true) WITH CHECK (true);

CREATE FUNCTION city_checkin_save(p_user UUID, p_city TEXT, p_mood TEXT)
RETURNS city_checkins LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tz TEXT; local_now TIMESTAMP; result city_checkins;
BEGIN
  SELECT timezone INTO STRICT tz FROM users WHERE id=p_user FOR UPDATE;
  local_now := now() AT TIME ZONE tz;
  INSERT INTO city_checkins(user_id,city_id,mood,day,slot)
  VALUES(p_user,p_city,p_mood,local_now::date,floor(extract(hour FROM local_now)/8)::int)
  ON CONFLICT(user_id,day,slot) DO UPDATE SET city_id=excluded.city_id,mood=excluded.mood
  RETURNING * INTO result;
  UPDATE users SET city_id=p_city WHERE id=p_user;
  RETURN result;
END $$;

CREATE FUNCTION city_checkin_map()
RETURNS TABLE(city_id TEXT,mood TEXT,period TEXT,count BIGINT)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH recent AS (
    SELECT DISTINCT ON(user_id, bucket) city_id,mood,
      CASE WHEN created_at>=now()-interval '24 hours' THEN 'now' ELSE 'before' END AS bucket
    FROM city_checkins
    WHERE created_at>=now()-interval '48 hours'
    ORDER BY user_id,bucket,created_at DESC
  ) SELECT city_id,mood,bucket,count(*) FROM recent GROUP BY city_id,mood,bucket;
$$;

CREATE FUNCTION city_checkin_progress(p_user UUID)
RETURNS JSONB LANGUAGE SQL STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object(
   'total',count(*),'days',count(DISTINCT day),'cities',count(DISTINCT city_id),
   'slots',count(DISTINCT slot),
   'recentDays',coalesce((SELECT jsonb_agg(d ORDER BY d DESC) FROM (
     SELECT DISTINCT day AS d FROM city_checkins WHERE user_id=p_user ORDER BY day DESC LIMIT 366
   ) days),'[]'::jsonb)
 ) FROM city_checkins WHERE user_id=p_user;
$$;
REVOKE ALL ON FUNCTION city_checkin_save(UUID,TEXT,TEXT),city_checkin_map(),city_checkin_progress(UUID) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION city_checkin_save(UUID,TEXT,TEXT),city_checkin_map(),city_checkin_progress(UUID) TO service_role;
NOTIFY pgrst, 'reload schema';
