-- Operational counts only; no emotional content, notes, identifiers or recovery keys.
SELECT
  (SELECT count(*) FROM users) AS accounts,
  (SELECT count(DISTINCT user_id) FROM journal_entries) AS activated_accounts,
  (SELECT count(DISTINCT user_id) FROM journal_entries WHERE created_at >= now() - interval '7 days') AS active_accounts_7d,
  (SELECT count(*) FROM journal_entries WHERE created_at >= now() - interval '7 days') AS entries_7d,
  (SELECT count(*) FROM journal_entries WHERE share_token IS NOT NULL) AS shared_entries;

-- Accounts that registered in both of the last two rolling seven-day periods.
WITH recent AS (
  SELECT DISTINCT user_id FROM journal_entries WHERE created_at >= now() - interval '7 days'
), previous AS (
  SELECT DISTINCT user_id FROM journal_entries
  WHERE created_at >= now() - interval '14 days' AND created_at < now() - interval '7 days'
)
SELECT count(*) AS returning_accounts FROM recent JOIN previous USING (user_id);
