#!/usr/bin/env bash
set -euo pipefail
# Isolated database only. Never point this script at the live database.
db=mood_circles_test
sql() { docker exec -i mood-db-1 psql -qAt -U mood_owner -d "$db" -v ON_ERROR_STOP=1; }
cleanup() { printf '%s\n' "DELETE FROM users WHERE id::text LIKE '81000000-0000-0000-0000-%';" | sql; }
trap cleanup EXIT
cat <<'SQL' | sql
UPDATE mood_features SET enabled=true WHERE name='circles';
INSERT INTO users(id,timezone) SELECT ('81000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,'UTC' FROM generate_series(0,13) i;
SELECT mood_circle_action('81000000-0000-0000-0000-000000000000','create','Concurrent test','concurrency-hash')->>'name';
SQL
tmp=$(mktemp -d /tmp/mood-concurrency.XXXXXX)
for i in $(seq 1 13); do
  uid=$(printf '81000000-0000-0000-0000-%012d' "$i")
  (printf "SELECT mood_circle_action('%s','join',NULL,'concurrency-hash')->>'id';\n" "$uid" | sql > "$tmp/$i.log" 2>&1 || true) &
done
wait
cat <<'SQL' | sql
DO $$ BEGIN
 IF (SELECT count(*) FROM mood_members WHERE circle_id=(SELECT id FROM mood_circles WHERE invite_hash='concurrency-hash'))<>12 THEN
 RAISE EXCEPTION 'Concurrent capacity failed'; END IF;
END $$;
SQL
printf '%s\n' 'PASS: 13 concurrent joins, exactly 12 members including owner.'
