-- Internal aggregate report. No mood, city, note, token or individual identity output.
WITH first_checkin AS (
 SELECT user_id,min(day) first_day FROM mood_events WHERE event='checkin' GROUP BY user_id
), eligible AS (
 SELECT * FROM first_checkin WHERE first_day<=current_date-7 AND first_day>=current_date-23
)
SELECT count(*) eligible_accounts,
 count(*) FILTER(WHERE EXISTS(SELECT 1 FROM mood_events e WHERE e.user_id=f.user_id AND e.event='visit' AND e.day=f.first_day+7)) returned_day_7
FROM eligible f;
SELECT event,count(DISTINCT user_id) accounts_last_7_days FROM mood_events WHERE day>=current_date-6 GROUP BY event ORDER BY event;
SELECT count(*) circles_with_three_contributors FROM (
 SELECT circle_id FROM mood_contributions WHERE day>=current_date-7 GROUP BY circle_id HAVING count(DISTINCT user_id)>=3
) active;
