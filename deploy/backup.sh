#!/usr/bin/env bash
set -euo pipefail
umask 077
mkdir -p /backups
while true; do
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  if pg_dump --format=custom --file="/backups/mood-$stamp.partial"; then
    mv "/backups/mood-$stamp.partial" "/backups/mood-$stamp.dump"
    find /backups -name 'mood-*.dump' -mmin +8640 -delete
    psql -v ON_ERROR_STOP=1 -c "DELETE FROM journal_rate_limits WHERE started_at < now() - interval '1 day';"
    if [ "$(psql -tAc "SELECT to_regclass('public.mood_events') IS NOT NULL")" = "t" ]; then
      psql -v ON_ERROR_STOP=1 -c "DELETE FROM mood_events WHERE day < current_date - 30;"
    fi
    echo "Backup completed: $stamp"
  else
    echo "Backup failed: $stamp" >&2
    rm -f "/backups/mood-$stamp.partial"
  fi
  sleep 86400
done
