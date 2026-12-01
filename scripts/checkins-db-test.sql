\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE person UUID:=gen_random_uuid(); other_person UUID:=gen_random_uuid(); first_id UUID; second_id UUID; p JSONB; n BIGINT;
BEGIN
  INSERT INTO users(id,timezone) VALUES(person,'UTC'),(other_person,'UTC');
  SELECT id INTO first_id FROM city_checkin_save(person,'test-city','calm');
  SELECT id INTO second_id FROM city_checkin_save(person,'test-city','happy');
  ASSERT first_id=second_id, 'Same slot must update the original row';
  SELECT city_checkin_progress(person) INTO p;
  ASSERT (p->>'total')::int=1, 'Retry must not award extra participation';
  ASSERT (p->>'days')::int=1, 'Distinct days are counted once';
  SELECT sum(count) INTO n FROM city_checkin_map() WHERE city_id='test-city' AND period='now';
  ASSERT n=1, 'Map must count one person';
  INSERT INTO city_checkins(user_id,city_id,mood,day,slot,created_at) VALUES(person,'test-city','low',current_date-1,0,now()-interval '20 hours');
  SELECT sum(count) INTO n FROM city_checkin_map() WHERE city_id='test-city' AND period='now';
  ASSERT n=1, 'Multiple slots from one person are not multiple public votes';
  INSERT INTO city_checkins(user_id,city_id,mood,day,slot,created_at) VALUES(other_person,'test-city','low',current_date-1,0,now()-interval '30 hours');
  SELECT sum(count) INTO n FROM city_checkin_map() WHERE city_id='test-city' AND period='before';
  ASSERT n=1, 'Previous-day comparison is separate';
  DELETE FROM users WHERE id=person;
  ASSERT NOT EXISTS(SELECT 1 FROM city_checkins WHERE user_id=person), 'Account deletion must remove public contributions';
END $$;
ROLLBACK;
