-- V35. Expand-only. Question reads of signed-in members (07/12/2026): one row per member, question and Vietnam day,
-- written by a beacon from the question page (free and Pro) after ~10 s visible. Separate from question_view, which
-- is the Pro daily-limit / account-sharing log (one row per session, only full Pro answers): reads must never spend
-- the Pro limit nor raise sharing alerts. Feeds referral activation (server-recorded study). Kept 90 days.
create table question_read (
    user_id  bigint       not null references app_user (id) on delete cascade,
    day      date         not null,
    question varchar(200) not null constraint question_read_key_format check (question ~ '^[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*$'),
    first_at timestamptz  not null default now(),
    primary key (user_id, day, question)
);

-- Referral activation reads a member's rows in a time window; the purge drops old days.
create index question_read_user_first_ix on question_read (user_id, first_at);
create index question_read_day_ix on question_read (day);
