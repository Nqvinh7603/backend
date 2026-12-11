-- Admin level test page (11/12/2026): summary, per-topic results and the attempts list filter by start date
-- (7 / 30 days); the conversion number finds a member's first finished attempt. V61: open PRs take V59 and V60.
create index level_test_attempt_started_ix on level_test_attempt (started_at);
create index level_test_attempt_done_ix on level_test_attempt (user_id, finished_at) where status = 'done';
