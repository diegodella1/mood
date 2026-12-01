-- Personal entries deliberately do not use pulses or its public aggregates/triggers.
CREATE TABLE IF NOT EXISTS journal_entries (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood TEXT NOT NULL CHECK (mood IN ('happy','calm','focused','tired','overwhelmed','low')),
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  share_token TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS journal_entries_owner_date ON journal_entries(user_id, created_at DESC);
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON journal_entries FROM PUBLIC, anon, authenticated;
GRANT ALL ON journal_entries TO service_role;
CREATE POLICY "Service manages journal" ON journal_entries TO service_role USING (true) WITH CHECK (true);

ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_key_hash TEXT UNIQUE;

-- Serialize rate-limit updates, including concurrent requests. No user FK: allow IP keys.
CREATE TABLE IF NOT EXISTS journal_rate_limits (
  key TEXT PRIMARY KEY,
  started_at TIMESTAMPTZ NOT NULL,
  requests INTEGER NOT NULL
);
ALTER TABLE journal_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON journal_rate_limits FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION journal_rate_limit(p_key TEXT, p_max INTEGER, p_seconds INTEGER)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INTEGER;
BEGIN
  INSERT INTO journal_rate_limits VALUES (p_key, now(), 1)
  ON CONFLICT (key) DO UPDATE SET
    started_at = CASE WHEN journal_rate_limits.started_at < now() - make_interval(secs => p_seconds)
      THEN now() ELSE journal_rate_limits.started_at END,
    requests = CASE WHEN journal_rate_limits.started_at < now() - make_interval(secs => p_seconds)
      THEN 1 ELSE journal_rate_limits.requests + 1 END
  RETURNING requests INTO n;
  RETURN n <= p_max;
END;
$$;
REVOKE ALL ON FUNCTION journal_rate_limit(TEXT,INTEGER,INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION journal_rate_limit(TEXT,INTEGER,INTEGER) TO service_role;

-- Old SECURITY DEFINER RPCs must not expose personal data through PostgREST.
DO $$ DECLARE f RECORD; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.signature);
  END LOOP;
END $$;
