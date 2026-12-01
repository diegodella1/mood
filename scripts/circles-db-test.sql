\set ON_ERROR_STOP on
BEGIN;
UPDATE mood_features SET enabled=true WHERE name='circles';
DO $$
DECLARE a UUID:=gen_random_uuid(); b UUID:=gen_random_uuid(); c UUID:=gen_random_uuid(); stranger UUID:=gen_random_uuid();
 cid UUID; source UUID; payload JSONB; result JSONB; d DATE; failed BOOLEAN; i INTEGER; extra UUID;
BEGIN
 INSERT INTO users(id,timezone) VALUES(a,'UTC'),(b,'UTC'),(c,'UTC'),(stranger,'UTC');
 payload:=mood_circle_action(a,'create','Test circle','hash-test');cid:=(payload->>'id')::uuid;
 PERFORM mood_circle_action(b,'join',NULL,'hash-test');PERFORM mood_circle_action(c,'join',NULL,'hash-test');
 IF mood_circle_state(stranger) IS NOT NULL THEN RAISE EXCEPTION 'Nonmember state leaked'; END IF;
 payload:=mood_checkin_save(a,NULL,'calm',false,true);source:=(payload->>'id')::uuid;
 IF (SELECT city_id IS NOT NULL OR public_map FROM city_checkins WHERE id=source) THEN RAISE EXCEPTION 'Private contribution became public'; END IF;
 IF EXISTS(SELECT 1 FROM city_checkin_map()) THEN RAISE EXCEPTION 'Private mood leaked into map'; END IF;
 PERFORM mood_checkin_save(a,NULL,'happy',false,true);
 IF (SELECT count(*) FROM mood_contributions WHERE circle_id=cid)<>1 THEN RAISE EXCEPTION 'Duplicate contribution'; END IF;
 PERFORM mood_checkin_save(b,NULL,'calm',false,true);
 PERFORM mood_checkin_save(c,NULL,'low',false,true);
 IF jsonb_array_length(mood_circle_state(a)->'rounds')<>0 THEN RAISE EXCEPTION 'Open round exposed'; END IF;
 d:=current_date;
 result:=mood_circle_state(a,(d+1)::timestamp AT TIME ZONE 'UTC');
 IF result->'rounds'->0->>'revealed'<>'true' THEN RAISE EXCEPTION 'Closed round not revealed: %',result; END IF;
 IF jsonb_array_length(result->'rounds'->0->'counts')<>3 THEN RAISE EXCEPTION 'Wrong aggregate'; END IF;
 PERFORM mood_circle_action(c,'leave');
 result:=mood_circle_state(a,(d+1)::timestamp AT TIME ZONE 'UTC');
 IF result->'rounds'->0->>'revealed'<>'false' OR result->'rounds'->0->'counts'<>'[]'::jsonb THEN RAISE EXCEPTION 'Small round leaked'; END IF;
 PERFORM mood_circle_action(a,'invite',NULL,'rotated-hash');
 failed:=false;BEGIN PERFORM mood_circle_action(c,'join',NULL,'hash-test');EXCEPTION WHEN SQLSTATE 'P0001' THEN failed:=true;END;
 IF NOT failed THEN RAISE EXCEPTION 'Revoked invitation worked'; END IF;
 PERFORM mood_circle_action(c,'join',NULL,'rotated-hash');
 FOR i IN 1..9 LOOP
   extra:=gen_random_uuid();INSERT INTO users(id,timezone) VALUES(extra,'UTC');PERFORM mood_circle_action(extra,'join',NULL,'rotated-hash');
 END LOOP;
 failed:=false;BEGIN PERFORM mood_circle_action(stranger,'join',NULL,'rotated-hash');EXCEPTION WHEN SQLSTATE 'P0001' THEN failed:=true;END;
 IF NOT failed THEN RAISE EXCEPTION 'Capacity exceeded'; END IF;
 failed:=false;BEGIN PERFORM mood_circle_action(b,'close');EXCEPTION WHEN SQLSTATE 'P0001' THEN failed:=true;END;
 IF NOT failed THEN RAISE EXCEPTION 'Nonowner closed circle'; END IF;
 payload:=mood_checkin_save(a,'buenos-aires','calm',true,true);
 IF (SELECT sum(count) FROM city_checkin_map() WHERE period='now')<>1 THEN RAISE EXCEPTION 'Both destinations missing'; END IF;
 DELETE FROM city_checkins WHERE id=(payload->>'id')::uuid;
 IF EXISTS(SELECT 1 FROM mood_contributions WHERE user_id=a) THEN RAISE EXCEPTION 'Withdrawal left contribution'; END IF;
 PERFORM mood_follow(b,'buenos-aires',false);
 IF (mood_follow(b,'buenos-aires',true)->>'completed')::boolean THEN RAISE EXCEPTION 'Same day completed mission'; END IF;
 UPDATE mood_city_follows SET first_day=current_date-1 WHERE user_id=b;
 IF NOT (mood_follow(b,'buenos-aires',true)->>'completed')::boolean THEN RAISE EXCEPTION 'Second day incomplete'; END IF;
 -- Reveal honors circle time, including a 23-hour daylight-saving day.
 UPDATE mood_circles SET timezone='America/New_York',created_at='2026-03-07T00:00:00Z' WHERE id=cid;
 result:=mood_circle_state(b,'2026-03-08T05:00:00Z');
 IF (result->>'closesAt')::timestamptz<>'2026-03-09T04:00:00Z'::timestamptz THEN RAISE EXCEPTION 'DST close incorrect'; END IF;
 DELETE FROM users WHERE id=a;
 IF EXISTS(SELECT 1 FROM mood_circles WHERE id=cid) OR EXISTS(SELECT 1 FROM mood_members WHERE circle_id=cid) THEN RAISE EXCEPTION 'Owner deletion did not close circle'; END IF;
 IF NOT EXISTS(SELECT 1 FROM city_checkins WHERE user_id=b) THEN RAISE EXCEPTION 'Closure deleted personal history'; END IF;
END $$;
ROLLBACK;
