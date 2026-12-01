CREATE OR REPLACE FUNCTION journal_week(p_user_id UUID)
RETURNS TABLE (day TEXT, mood TEXT, count BIGINT, last_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT to_char(e.created_at AT TIME ZONE u.timezone, 'YYYY-MM-DD'),
         e.mood, count(*), max(e.created_at)
  FROM journal_entries e JOIN users u ON u.id = e.user_id
  WHERE e.user_id = p_user_id
    AND e.created_at >= (((now() AT TIME ZONE u.timezone)::date - 6)::timestamp AT TIME ZONE u.timezone)
    AND e.created_at <= now()
  GROUP BY 1, e.mood;
$$;
REVOKE ALL ON FUNCTION journal_week(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION journal_week(UUID) TO service_role;
