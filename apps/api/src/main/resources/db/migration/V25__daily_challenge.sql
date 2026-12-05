-- Daily challenge (05/12/2026): one free item a day for everyone, a challenge streak and a weekly ranking.
-- Expand-only: new tables and one new nullable column; nothing an older API image reads or writes changes, so
-- blue-green deploys can run both images side by side.

-- Question level from the frontmatter, pushed with the catalog (weekends pick an easy, junior question).
alter table content_item add column level varchar(8)
    constraint content_item_level_check check (level in ('junior', 'mid', 'senior'));

-- The item chosen for each Vietnam day, stored the first time the day is asked for: content added later never
-- changes a day that already has its challenge. item = question slug (quiz) or exercise slug (code).
create table daily_challenge (
    day        date         primary key,
    kind       varchar(8)   not null constraint daily_challenge_kind_check check (kind in ('quiz', 'code')),
    item       varchar(200) not null,
    created_at timestamptz  not null default now()
);

-- One row per member and day once they tried that day's challenge. correct: done correctly (quiz answered right,
-- code example run passed); first_correct: right on the first try (weekly bonus); correct_at: when it first became
-- correct (ranking tie-break). The primary key serves the streak (one member's days, newest first).
create table daily_challenge_done (
    user_id       bigint      not null references app_user (id) on delete cascade,
    day           date        not null,
    kind          varchar(8)  not null constraint daily_challenge_done_kind_check check (kind in ('quiz', 'code')),
    correct       boolean     not null,
    first_correct boolean     not null,
    attempts      int         not null default 1 constraint daily_challenge_done_attempts_check check (attempts >= 1),
    at            timestamptz not null default now(),
    correct_at    timestamptz,
    primary key (user_id, day)
);

-- Weekly ranking and admin counts: one range scan over a week of days, covering the scored columns.
create index daily_challenge_done_day_ix on daily_challenge_done (day) include (user_id, correct, first_correct, correct_at);
