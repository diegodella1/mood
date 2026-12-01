BEGIN;
CREATE TABLE mood_features (name TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT false);
INSERT INTO mood_features VALUES ('circles',false);
ALTER TABLE city_checkins ALTER COLUMN city_id DROP NOT NULL;
ALTER TABLE city_checkins ADD COLUMN public_map BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE city_checkins ADD CONSTRAINT public_city_required CHECK (NOT public_map OR city_id IS NOT NULL);

CREATE TABLE mood_legacy_awards (user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, hours BOOLEAN NOT NULL);
INSERT INTO mood_legacy_awards SELECT user_id,true FROM city_checkins GROUP BY user_id HAVING count(DISTINCT slot)=3;
CREATE TABLE mood_circles (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40), timezone TEXT NOT NULL,
 invite_hash TEXT UNIQUE NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE mood_members (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 circle_id UUID NOT NULL REFERENCES mood_circles(id) ON DELETE CASCADE,
 joined_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(circle_id,user_id)
);
CREATE INDEX mood_members_circle ON mood_members(circle_id);
CREATE TABLE mood_contributions (
 circle_id UUID NOT NULL, user_id UUID NOT NULL, day DATE NOT NULL,
 mood TEXT NOT NULL CHECK (mood IN ('happy','calm','focused','tired','overwhelmed','low')),
 source_id UUID NOT NULL REFERENCES city_checkins(id) ON DELETE CASCADE,
 PRIMARY KEY(circle_id,user_id,day),
 FOREIGN KEY(circle_id,user_id) REFERENCES mood_members(circle_id,user_id) ON DELETE CASCADE
);
CREATE TABLE mood_city_follows (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 city_id TEXT NOT NULL, first_day DATE NOT NULL, last_day DATE NOT NULL, completed BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE mood_events (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 event TEXT NOT NULL CHECK(event IN ('checkin','reward','join','reveal','visit')),
 day DATE NOT NULL DEFAULT current_date, PRIMARY KEY(user_id,event,day)
);
CREATE FUNCTION mood_event(p_user UUID,p_event TEXT) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 DELETE FROM mood_events WHERE day < current_date-30;
 INSERT INTO mood_events(user_id,event) VALUES(p_user,p_event) ON CONFLICT DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION city_checkin_map()
RETURNS TABLE(city_id TEXT,mood TEXT,period TEXT,count BIGINT)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH recent AS (
 SELECT DISTINCT ON(user_id,bucket) city_id,mood,
 CASE WHEN created_at>=now()-interval '24 hours' THEN 'now' ELSE 'before' END bucket
 FROM city_checkins WHERE public_map AND created_at>=now()-interval '48 hours'
 ORDER BY user_id,bucket,created_at DESC
 ) SELECT city_id,mood,bucket,count(*) FROM recent GROUP BY city_id,mood,bucket;
$$;

CREATE FUNCTION mood_circle_state(p_user UUID,p_now TIMESTAMPTZ DEFAULT now()) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE c mood_circles; d DATE; rounds JSONB;
BEGIN
 SELECT x.* INTO c FROM mood_circles x JOIN mood_members m ON m.circle_id=x.id WHERE m.user_id=p_user;
 IF c.id IS NULL THEN RETURN NULL; END IF;
 d:=(p_now AT TIME ZONE c.timezone)::date;
 SELECT coalesce(jsonb_agg(jsonb_build_object('day',q.day,'revealed',q.n>=3,
 'counts',CASE WHEN q.n>=3 THEN q.counts ELSE '[]'::jsonb END) ORDER BY q.day DESC),'[]'::jsonb)
 INTO rounds FROM (
   SELECT days.day,coalesce(sum(v.n),0) n,
     coalesce(jsonb_agg(jsonb_build_object('mood',v.mood,'count',v.n) ORDER BY v.mood) FILTER(WHERE v.mood IS NOT NULL),'[]'::jsonb) counts
   FROM (SELECT d-i AS day FROM generate_series(1,7) i WHERE d-i >= (c.created_at AT TIME ZONE c.timezone)::date) days
   LEFT JOIN (SELECT day,mood,count(*) n FROM mood_contributions WHERE circle_id=c.id AND day<d AND day>=d-7 GROUP BY day,mood) v USING(day)
   GROUP BY days.day
 ) q;
 RETURN jsonb_build_object('id',c.id,'name',c.name,'timezone',c.timezone,'owner',c.owner_id=p_user,
 'members',(SELECT count(*) FROM mood_members WHERE circle_id=c.id),'day',d,
 'closesAt',((d+1)::timestamp AT TIME ZONE c.timezone),
 'mine',(SELECT jsonb_build_object('mood',mood,'sourceId',source_id) FROM mood_contributions WHERE circle_id=c.id AND user_id=p_user AND day=d),
 'rounds',rounds);
END $$;

CREATE FUNCTION mood_circle_action(p_user UUID,p_action TEXT,p_name TEXT DEFAULT NULL,p_hash TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c mood_circles; existing UUID; tz TEXT;
BEGIN
 IF NOT (SELECT enabled FROM mood_features WHERE name='circles') THEN RAISE EXCEPTION 'Círculos está en mantenimiento.' USING ERRCODE='P0001'; END IF;
 SELECT timezone INTO STRICT tz FROM users WHERE id=p_user FOR UPDATE;
 SELECT circle_id INTO existing FROM mood_members WHERE user_id=p_user;
 IF p_action='create' THEN
   IF existing IS NOT NULL THEN RAISE EXCEPTION 'Ya tenés un círculo. Salí antes de crear otro.'; END IF;
   INSERT INTO mood_circles(owner_id,name,timezone,invite_hash) VALUES(p_user,p_name,tz,p_hash) RETURNING * INTO c;
   INSERT INTO mood_members(user_id,circle_id) VALUES(p_user,c.id);
 ELSIF p_action='join' THEN
   SELECT * INTO c FROM mood_circles WHERE invite_hash=p_hash FOR UPDATE;
   IF c.id IS NULL THEN RAISE EXCEPTION 'Este enlace ya no está disponible.'; END IF;
   IF existing=c.id THEN RETURN mood_circle_state(p_user); END IF;
   IF existing IS NOT NULL THEN RAISE EXCEPTION 'Ya tenés un círculo. Salí antes de entrar a otro.'; END IF;
   IF (SELECT count(*) FROM mood_members WHERE circle_id=c.id)>=12 THEN RAISE EXCEPTION 'Este círculo ya tiene doce integrantes.'; END IF;
   INSERT INTO mood_members(user_id,circle_id) VALUES(p_user,c.id);
   PERFORM mood_event(p_user,'join');
 ELSE
   SELECT * INTO c FROM mood_circles WHERE id=existing FOR UPDATE;
   IF c.id IS NULL THEN RAISE EXCEPTION 'No tenés un círculo activo.'; END IF;
   IF p_action='leave' THEN
     IF c.owner_id=p_user THEN DELETE FROM mood_circles WHERE id=c.id;
     ELSE DELETE FROM mood_members WHERE user_id=p_user; END IF;
   ELSIF p_action='close' AND c.owner_id=p_user THEN DELETE FROM mood_circles WHERE id=c.id;
   ELSIF p_action='invite' AND c.owner_id=p_user THEN UPDATE mood_circles SET invite_hash=p_hash WHERE id=c.id;
   ELSE RAISE EXCEPTION 'No podés realizar esta operación.'; END IF;
 END IF;
 RETURN mood_circle_state(p_user);
END $$;

CREATE FUNCTION mood_checkin_save(p_user UUID,p_city TEXT,p_mood TEXT,p_map BOOLEAN,p_circle BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tz TEXT; local_now TIMESTAMP; result city_checkins; c mood_circles; circle_day DATE;
BEGIN
 IF NOT p_map AND NOT p_circle THEN RAISE EXCEPTION 'Elegí al menos un destino.'; END IF;
 SELECT timezone INTO STRICT tz FROM users WHERE id=p_user FOR UPDATE;
 local_now:=now() AT TIME ZONE tz;
 IF p_circle THEN
   IF NOT (SELECT enabled FROM mood_features WHERE name='circles') THEN RAISE EXCEPTION 'Círculos está en mantenimiento.'; END IF;
   SELECT x.* INTO c FROM mood_circles x JOIN mood_members m ON m.circle_id=x.id WHERE m.user_id=p_user FOR UPDATE OF x;
   IF c.id IS NULL THEN RAISE EXCEPTION 'Primero sumate a un círculo.'; END IF;
   circle_day:=(now() AT TIME ZONE c.timezone)::date;
 END IF;
 INSERT INTO city_checkins(user_id,city_id,mood,day,slot,public_map)
 VALUES(p_user,CASE WHEN p_map THEN p_city END,p_mood,local_now::date,floor(extract(hour FROM local_now)/8)::int,p_map)
 ON CONFLICT(user_id,day,slot) DO UPDATE SET city_id=excluded.city_id,mood=excluded.mood,public_map=excluded.public_map
 RETURNING * INTO result;
 -- A source may belong to a closed circle round across timezone boundaries. Never rewrite it.
 DELETE FROM mood_contributions a USING mood_circles b WHERE a.source_id=result.id AND a.circle_id=b.id AND a.day=(now() AT TIME ZONE b.timezone)::date;
 IF p_circle THEN
   INSERT INTO mood_contributions(circle_id,user_id,day,mood,source_id) VALUES(c.id,p_user,circle_day,p_mood,result.id)
   ON CONFLICT(circle_id,user_id,day) DO UPDATE SET mood=excluded.mood,source_id=excluded.source_id;
 END IF;
 IF p_map THEN UPDATE users SET city_id=p_city WHERE id=p_user; END IF;
 PERFORM mood_event(p_user,'checkin');
 RETURN to_jsonb(result)||jsonb_build_object('circle',mood_circle_state(p_user),'progress',city_checkin_progress(p_user));
END $$;

-- Keep legacy clients safe: existing consent means public map only.
CREATE OR REPLACE FUNCTION city_checkin_save(p_user UUID,p_city TEXT,p_mood TEXT)
RETURNS city_checkins LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result city_checkins; payload JSONB;
BEGIN
 payload:=mood_checkin_save(p_user,p_city,p_mood,true,false);
 SELECT * INTO result FROM city_checkins WHERE id=(payload->>'id')::uuid;
 RETURN result;
END $$;

CREATE FUNCTION mood_follow(p_user UUID,p_city TEXT,p_visit BOOLEAN) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d DATE; result mood_city_follows;
BEGIN
 SELECT (now() AT TIME ZONE timezone)::date INTO STRICT d FROM users WHERE id=p_user FOR UPDATE;
 IF p_visit THEN
 UPDATE mood_city_follows SET last_day=d,completed=completed OR first_day<d WHERE user_id=p_user AND city_id=p_city RETURNING * INTO result;
 ELSE
 INSERT INTO mood_city_follows(user_id,city_id,first_day,last_day) VALUES(p_user,p_city,d,d)
 ON CONFLICT(user_id) DO UPDATE SET city_id=excluded.city_id,first_day=CASE WHEN mood_city_follows.city_id=excluded.city_id THEN mood_city_follows.first_day ELSE d END,last_day=d
 RETURNING * INTO result;
 END IF;
 RETURN to_jsonb(result)-'user_id';
END $$;

-- New data is accessible only through authenticated server routes.
DO $$ DECLARE t TEXT; f RECORD; BEGIN
 FOREACH t IN ARRAY ARRAY['mood_features','mood_legacy_awards','mood_circles','mood_members','mood_contributions','mood_city_follows','mood_events'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON %I FROM PUBLIC,anon,authenticated',t);
 EXECUTE format('GRANT ALL ON %I TO service_role',t);
 EXECUTE format('CREATE POLICY service_access ON %I TO service_role USING(true) WITH CHECK(true)',t);
 END LOOP;
 FOR f IN SELECT oid::regprocedure signature FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('mood_event','mood_circle_state','mood_circle_action','mood_checkin_save','mood_follow') LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.signature);
 EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.signature);
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
